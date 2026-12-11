import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, bookingSchema, ErrorCode, scheduleDetailSchema } from '@druk/shared';
import type Redis from 'ioredis';
import request from 'supertest';
import { BookingHoldsService } from '../../src/modules/bookings/booking-holds.service';
import { ScheduleLifecycleService } from '../../src/modules/bookings/schedule-lifecycle.service';
import { SeatLockService } from '../../src/modules/bookings/seat-lock.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { REDIS } from '../../src/redis/redis.module';
import { createTestApp, liveVenueAdmin, signUp } from './helpers';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const LAYOUT = { rows: [{ label: 'A', seats: 3 }, { label: 'B', seats: 3, seatType: 'VIP' }] };

describe('booking engine (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let redis: Redis;
  let admin: { tokens: AuthTokens; venueId: string };
  let customers: AuthTokens[];
  let slotDay = 3; // each test that needs a fresh time window takes the next day
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const key = () => ({ 'Idempotency-Key': randomUUID() });
  const at = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    redis = app.get(REDIS);
    admin = await liveVenueAdmin(app, 'owner@book.test', 'Lugar Cinema');
    customers = [];
    for (let i = 0; i < 8; i++) customers.push(await signUp(app, `c${i}@book.test`));
  });

  afterAll(async () => {
    await app?.close();
  });

  async function hall(name: string): Promise<string> {
    const res = await http().post(`/api/v1/venues/${admin.venueId}/resources`).set(bearer(admin.tokens)).send({ name, seatLayout: LAYOUT }).expect(201);
    return res.body.id;
  }

  async function showtime(resourceId: string, title = 'Hema Hema'): Promise<{ id: string; seats: Record<string, string> }> {
    const start = (slotDay++) * DAY;
    const created = await http()
      .post(`/api/v1/venues/${admin.venueId}/schedules`)
      .set(bearer(admin.tokens))
      .send({ resourceId, title, startTime: at(start), endTime: at(start + 2 * HOUR), price: 30_000, seatTypePrices: { VIP: 50_000 } })
      .expect(201);
    const detail = scheduleDetailSchema.parse((await http().get(`/api/v1/schedules/${created.body.id}`).expect(200)).body);
    return { id: detail.id, seats: Object.fromEntries(detail.seats.map((s) => [s.identifier, s.id])) };
  }

  const hold = (who: AuthTokens, scheduleId: string, seatIds: string[], headers = key()) =>
    http().post('/api/v1/bookings').set(bearer(who)).set(headers).send({ scheduleId, seatIds });

  /** Pays with the mock provider (initiate + fake provider webhook) and returns the booking afterwards. */
  async function pay(who: AuthTokens, bookingId: string): Promise<request.Response> {
    const p = await http().post('/api/v1/payments/initiate').set(bearer(who)).set(key()).send({ bookingId, method: 'MOCK' }).expect(201);
    await http().post(`/api/v1/payments/${p.body.id}/mock-complete`).set(bearer(who)).send({}).expect(200);
    return http().get(`/api/v1/bookings/${bookingId}`).set(bearer(who)).expect(200);
  }

  async function seatStates(scheduleId: string): Promise<Record<string, string>> {
    const detail = scheduleDetailSchema.parse((await http().get(`/api/v1/schedules/${scheduleId}`).expect(200)).body);
    return Object.fromEntries(detail.seats.map((s) => [s.identifier, s.state]));
  }

  describe('halls, courts and schedules', () => {
    it('creates a hall and a showtime with typed seat prices, listed publicly', async () => {
      const resourceId = await hall('Hall 1');
      const show = await showtime(resourceId, 'Hema Hema');
      const detail = scheduleDetailSchema.parse((await http().get(`/api/v1/schedules/${show.id}`).expect(200)).body);
      expect(detail.seats.map((s) => `${s.identifier}:${s.price}:${s.state}`)).toEqual([
        'A1:30000:AVAILABLE',
        'A2:30000:AVAILABLE',
        'A3:30000:AVAILABLE',
        'B1:50000:AVAILABLE',
        'B2:50000:AVAILABLE',
        'B3:50000:AVAILABLE',
      ]);
      expect(detail).toMatchObject({ totalCapacity: 6, availableCount: 6, resourceName: 'Hall 1', currency: 'BTN' });

      const list = await http().get(`/api/v1/venues/${admin.venueId}/schedules`).query({ from: at(0) }).expect(200);
      expect(list.body.items.map((s: { id: string }) => s.id)).toContain(show.id);
    });

    it('refuses overlapping schedules on one resource but allows back-to-back', async () => {
      const resourceId = await hall('Hall 2');
      const start = 40 * DAY;
      const make = (from: number, to: number) =>
        http()
          .post(`/api/v1/venues/${admin.venueId}/schedules`)
          .set(bearer(admin.tokens))
          .send({ resourceId, title: 'Show', startTime: at(from), endTime: at(to), price: 100 });
      await make(start, start + 2 * HOUR).expect(201);
      const clash = await make(start + HOUR, start + 3 * HOUR).expect(409);
      expect(clash.body.errorCode).toBe(ErrorCode.SCHEDULE_OVERLAP);
      await make(start + 2 * HOUR, start + 4 * HOUR).expect(201);
    });

    it('generates court slots in the venue timezone, all or nothing', async () => {
      const court = await http().post(`/api/v1/venues/${admin.venueId}/resources`).set(bearer(admin.tokens)).send({ name: 'Court A' }).expect(201);
      expect(court.body).toMatchObject({ seatLayout: null, seatCount: 1 });
      const day = new Date(Date.now() + 50 * DAY).toISOString().slice(0, 10);
      const next = new Date(Date.now() + 51 * DAY).toISOString().slice(0, 10);
      const body = { resourceId: court.body.id, title: 'Futsal', fromDate: day, toDate: next, dailyStart: '06:00', dailyEnd: '09:00', slotMinutes: 60, price: 80_000 };
      const res = await http().post(`/api/v1/venues/${admin.venueId}/schedules/slots`).set(bearer(admin.tokens)).send(body).expect(201);
      expect(res.body).toEqual({ created: 6 });

      const first = await prisma.schedule.findFirstOrThrow({ where: { resourceId: court.body.id }, orderBy: { startTime: 'asc' } });
      expect(first.startTime.toISOString()).toBe(`${day}T00:00:00.000Z`); // 06:00 in Thimphu (UTC+6)

      const again = await http().post(`/api/v1/venues/${admin.venueId}/schedules/slots`).set(bearer(admin.tokens)).send(body).expect(409);
      expect(again.body.errorCode).toBe(ErrorCode.SCHEDULE_OVERLAP);
      expect(await prisma.schedule.count({ where: { resourceId: court.body.id } })).toBe(6);

      const hallId = await hall('Hall 3');
      await http().post(`/api/v1/venues/${admin.venueId}/schedules/slots`).set(bearer(admin.tokens)).send({ ...body, resourceId: hallId }).expect(400);
    });

    it('keeps management to the venue admin of that venue', async () => {
      const other = await liveVenueAdmin(app, 'other@book.test', 'Other Cinema');
      await http().post(`/api/v1/venues/${admin.venueId}/resources`).set(bearer(other.tokens)).send({ name: 'Mine now' }).expect(403);
      await http().post(`/api/v1/venues/${admin.venueId}/resources`).set(bearer(customers[0]!)).send({ name: 'Nope' }).expect(403);
      const names = await prisma.resource.findMany({ where: { venueId: admin.venueId }, select: { name: true } });
      expect(names.map((n) => n.name)).not.toContain('Mine now');
    });
  });

  describe('holds and confirmation', () => {
    it('holds seats with the 8% split, shows them LOCKED and replays an idempotent retry', async () => {
      const show = await showtime(await hall('Hall H1'));
      const headers = key();
      const res = await hold(customers[0]!, show.id, [show.seats.A1!, show.seats.B1!], headers).expect(201);
      const booking = bookingSchema.parse(res.body);
      expect(booking).toMatchObject({ bookingStatus: 'PENDING', totalAmount: 80_000, platformFee: 6_400, venueAmount: 73_600, qrToken: null });
      expect(Date.parse(booking.expiresAt ?? '') - Date.now()).toBeGreaterThan(9 * 60_000);

      const replay = await hold(customers[0]!, show.id, [show.seats.A1!, show.seats.B1!], headers).expect(201);
      expect(replay.headers['idempotent-replayed']).toBe('true');
      expect(replay.body.id).toBe(booking.id);
      const reused = await hold(customers[0]!, show.id, [show.seats.A2!], headers).expect(422);
      expect(reused.body.errorCode).toBe(ErrorCode.IDEMPOTENCY_KEY_REUSED);
      expect(await prisma.booking.count({ where: { scheduleId: show.id } })).toBe(1);

      expect(await seatStates(show.id)).toMatchObject({ A1: 'LOCKED', B1: 'LOCKED', A2: 'AVAILABLE' });
      const schedule = await prisma.schedule.findUniqueOrThrow({ where: { id: show.id } });
      expect(schedule.availableCount).toBe(4);
    });

    it('requires an Idempotency-Key', async () => {
      const show = await showtime(await hall('Hall H2'));
      const res = await http().post('/api/v1/bookings').set(bearer(customers[0]!)).send({ scheduleId: show.id, seatIds: [show.seats.A1] }).expect(400);
      expect(res.body.errorCode).toBe(ErrorCode.IDEMPOTENCY_KEY_REQUIRED);
    });

    it('rejects a held seat, and still rejects it when Redis forgot the lock', async () => {
      const show = await showtime(await hall('Hall H3'));
      await hold(customers[0]!, show.id, [show.seats.A1!]).expect(201);
      const taken = await hold(customers[1]!, show.id, [show.seats.A1!, show.seats.A2!]).expect(409);
      expect(taken.body.errorCode).toBe(ErrorCode.SEAT_LOCKED);

      await redis.flushall(); // Postgres decides: the partial unique index still holds
      await hold(customers[1]!, show.id, [show.seats.A1!]).expect(409);
      expect((await prisma.schedule.findUniqueOrThrow({ where: { id: show.id } })).availableCount).toBe(5);
      expect(await seatStates(show.id)).toMatchObject({ A1: 'LOCKED', A2: 'AVAILABLE' });
    });

    it('lets exactly one of many simultaneous customers win a seat, even without Redis locks', async () => {
      for (const withRedis of [true, false]) {
        const show = await showtime(await hall(`Hall race ${withRedis}`));
        const spy = withRedis ? null : jest.spyOn(app.get(SeatLockService), 'acquire').mockResolvedValue(true);
        const results = await Promise.all(customers.map((c) => hold(c, show.id, [show.seats.B2!])));
        spy?.mockRestore();
        expect(results.filter((r) => r.status === 201)).toHaveLength(1);
        expect(results.filter((r) => r.status === 409)).toHaveLength(customers.length - 1);
        expect(await prisma.bookingSeat.count({ where: { seatId: show.seats.B2!, isActive: true } })).toBe(1);
        expect((await prisma.schedule.findUniqueOrThrow({ where: { id: show.id } })).availableCount).toBe(5);
      }
    });

    it('confirms through a mock payment: QR ticket, payment row, BOOKED seats, notification', async () => {
      const show = await showtime(await hall('Hall C1'));
      const held = await hold(customers[2]!, show.id, [show.seats.A3!]).expect(201);
      const res = await pay(customers[2]!, held.body.id);
      const booking = bookingSchema.parse(res.body);
      expect(booking).toMatchObject({ bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCEEDED', expiresAt: null });
      expect(booking.qrToken).toMatch(/^v1\./);
      expect(await prisma.payment.count({ where: { bookingId: booking.id, method: 'MOCK', status: 'SUCCEEDED', amount: 30_000 } })).toBe(1);
      expect(await seatStates(show.id)).toMatchObject({ A3: 'BOOKED' });
      expect(await prisma.notification.count({ where: { userId: customers[2]!.user.id, type: 'BOOKING_CONFIRMED' } })).toBe(1);

      const again = await http().post('/api/v1/payments/initiate').set(bearer(customers[2]!)).set(key()).send({ bookingId: booking.id, method: 'MOCK' }).expect(409);
      expect(again.body.errorCode).toBe(ErrorCode.BOOKING_INVALID_STATE);
      await http().get(`/api/v1/bookings/${booking.id}`).set(bearer(customers[3]!)).expect(404);
      await http().post('/api/v1/payments/initiate').set(bearer(customers[3]!)).set(key()).send({ bookingId: booking.id, method: 'MOCK' }).expect(404);

      const mine = await http().get('/api/v1/users/me/bookings').set(bearer(customers[2]!)).query({ status: 'CONFIRMED' }).expect(200);
      expect(mine.body.items.map((b: { id: string }) => b.id)).toContain(booking.id);
    });

    it('cancels a hold and frees the seats at once', async () => {
      const show = await showtime(await hall('Hall X1'));
      const held = await hold(customers[4]!, show.id, [show.seats.A1!, show.seats.A2!]).expect(201);
      const res = await http().post(`/api/v1/bookings/${held.body.id}/cancel`).set(bearer(customers[4]!)).set(key()).expect(200);
      expect(res.body).toMatchObject({ bookingStatus: 'CANCELLED', expiresAt: null });
      expect(await seatStates(show.id)).toMatchObject({ A1: 'AVAILABLE', A2: 'AVAILABLE' });
      expect((await prisma.schedule.findUniqueOrThrow({ where: { id: show.id } })).availableCount).toBe(6);
      await hold(customers[5]!, show.id, [show.seats.A1!]).expect(201);
    });

    it('expires overdue holds (sweep, and lazily on the next booking)', async () => {
      const show = await showtime(await hall('Hall E1'));
      const a = await hold(customers[0]!, show.id, [show.seats.A1!]).expect(201);
      const b = await hold(customers[1]!, show.id, [show.seats.A2!]).expect(201);
      await prisma.booking.updateMany({ where: { id: { in: [a.body.id, b.body.id] } }, data: { expiresAt: new Date(Date.now() - 1_000) } });
      await redis.flushall(); // the Redis TTL would have run out too

      // Lazy: booking A2 expires b inside the same transaction, no sweep needed.
      await hold(customers[2]!, show.id, [show.seats.A2!]).expect(201);
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: b.body.id } })).bookingStatus).toBe('EXPIRED');

      expect(await app.get(BookingHoldsService).sweep()).toBeGreaterThanOrEqual(1);
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: a.body.id } })).bookingStatus).toBe('EXPIRED');
      const late = await http().post('/api/v1/payments/initiate').set(bearer(customers[0]!)).set(key()).send({ bookingId: a.body.id, method: 'MOCK' }).expect(409);
      expect(late.body.errorCode).toBe(ErrorCode.BOOKING_EXPIRED);
      expect(await seatStates(show.id)).toMatchObject({ A1: 'AVAILABLE', A2: 'LOCKED' });
      expect((await prisma.schedule.findUniqueOrThrow({ where: { id: show.id } })).availableCount).toBe(5);
    });

    it('lets the venue cancel a schedule: holds end, the seats free up, new holds are refused', async () => {
      const resourceId = await hall('Hall S1');
      const busy = await showtime(resourceId);
      const held = await hold(customers[6]!, busy.id, [show(busy, 'A1')]).expect(201);
      const ok = await http().post(`/api/v1/venues/${admin.venueId}/schedules/${busy.id}/cancel`).set(bearer(admin.tokens)).expect(200);
      expect(ok.body).toMatchObject({ status: 'CANCELLED', availableCount: 6 });
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.body.id } })).bookingStatus).toBe('CANCELLED');
      const again = await http().post(`/api/v1/venues/${admin.venueId}/schedules/${busy.id}/cancel`).set(bearer(admin.tokens)).expect(409);
      expect(again.body.errorCode).toBe(ErrorCode.SCHEDULE_NOT_BOOKABLE);
      const late = await hold(customers[6]!, busy.id, [show(busy, 'A2')]).expect(404);
      expect(late.body.errorCode).toBe(ErrorCode.SCHEDULE_NOT_FOUND);
    });
  });

  describe('lifecycle', () => {
    it('activates started schedules and completes ended ones with their confirmed bookings', async () => {
      const resourceId = await hall('Hall L1');
      const ended = await showtime(resourceId);
      const running = await showtime(resourceId);
      const cancelled = await showtime(resourceId);
      const held = await hold(customers[7]!, ended.id, [show(ended, 'A1')]).expect(201);
      await pay(customers[7]!, held.body.id);
      await http().post(`/api/v1/venues/${admin.venueId}/schedules/${cancelled.id}/cancel`).set(bearer(admin.tokens)).expect(200);

      const ago = (h: number) => new Date(Date.now() - h * HOUR);
      await prisma.schedule.update({ where: { id: ended.id }, data: { startTime: ago(30), endTime: ago(28) } });
      await prisma.schedule.update({ where: { id: running.id }, data: { startTime: ago(1), endTime: new Date(Date.now() + HOUR) } });
      await prisma.schedule.update({ where: { id: cancelled.id }, data: { startTime: ago(20), endTime: ago(18) } });

      await app.get(ScheduleLifecycleService).advance();
      const status = async (id: string) => (await prisma.schedule.findUniqueOrThrow({ where: { id } })).status;
      expect(await status(ended.id)).toBe('COMPLETED');
      expect(await status(running.id)).toBe('ACTIVE');
      expect(await status(cancelled.id)).toBe('CANCELLED');
      const booking = await http().get(`/api/v1/bookings/${held.body.id}`).set(bearer(customers[7]!)).expect(200);
      expect(booking.body).toMatchObject({ bookingStatus: 'COMPLETED' });
      expect(booking.body.qrToken).toMatch(/^v1\./); // still shown in history

      const again = await app.get(ScheduleLifecycleService).advance();
      expect(again.bookingsCompleted).toBe(0); // idempotent
    });
  });

  describe('QR tickets', () => {
    async function confirmedTicket(who: AuthTokens): Promise<string> {
      const s = await showtime(await hall(`Hall T${slotDay}`));
      const held = await hold(who, s.id, [s.seats.B3!]).expect(201);
      const res = await pay(who, held.body.id);
      return res.body.qrToken;
    }
    const scan = (who: AuthTokens, token: string) => http().post('/api/v1/tickets/scan').set(bearer(who)).send({ token });

    it('scans once, then reports it used', async () => {
      const token = await confirmedTicket(customers[3]!);
      const ok = await scan(admin.tokens, token).expect(200);
      expect(ok.body).toMatchObject({ seats: ['B3'], customerName: 'Test User' });
      const used = await scan(admin.tokens, token).expect(409);
      expect(used.body.errorCode).toBe(ErrorCode.TICKET_ALREADY_USED);
    });

    it('lets only one of two simultaneous scans through', async () => {
      const token = await confirmedTicket(customers[4]!);
      const [x, y] = await Promise.all([scan(admin.tokens, token), scan(admin.tokens, token)]);
      expect([x.status, y.status].sort()).toEqual([200, 409]);
    });

    it('rejects forged, edited and other-venue tickets', async () => {
      const token = await confirmedTicket(customers[5]!);
      const parts = token.split('.');
      const otherBooking = [parts[0], parts[1], randomUUID(), parts[3], parts[4]].join('.');
      const badSig = [...parts.slice(0, 4), `${parts[4]!.slice(0, -2)}AA`].join('.');
      for (const forged of [otherBooking, badSig, 'v1.k9.00000000-0000-7000-8000-000000000000.abcdefghijklmnopqrstuv.sig']) {
        const res = await scan(admin.tokens, forged).expect(404);
        expect(res.body.errorCode).toBe(ErrorCode.TICKET_INVALID);
      }
      const other = await liveVenueAdmin(app, 'scanner@book.test', 'Scanner Cinema');
      await scan(other.tokens, token).expect(404);
      await scan(customers[5]!, token).expect(403);
      await scan(admin.tokens, token).expect(200); // still unused after all that
    });
  });

  function show(s: { seats: Record<string, string> }, id: string): string {
    const seat = s.seats[id];
    if (!seat) throw new Error(`no seat ${id}`);
    return seat;
  }
});
