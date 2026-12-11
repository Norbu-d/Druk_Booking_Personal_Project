import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, bookingSchema, DEFAULT_REFUND_POLICY, ErrorCode } from '@druk/shared';
import request from 'supertest';
import { PaymentsService } from '../../src/modules/payments/payments.service';
import { MockPaymentProvider } from '../../src/modules/payments/providers/mock.provider';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp, liveVenueAdmin, signUp } from './helpers';

const DAY = 86_400_000;
const HOUR = 3_600_000;

describe('refunds and cancellations (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: { tokens: AuthTokens; venueId: string };
  let buyer: AuthTokens;
  let other: AuthTokens;
  let day = 3;
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const key = () => ({ 'Idempotency-Key': randomUUID() });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    admin = await liveVenueAdmin(app, 'owner@refund.test', 'Refund Cinema');
    buyer = await signUp(app, 'buyer@refund.test');
    other = await signUp(app, 'other@refund.test');
  });

  afterAll(async () => {
    await app?.close();
  });

  async function showtime(): Promise<{ id: string; seats: string[] }> {
    const hall = await http()
      .post(`/api/v1/venues/${admin.venueId}/resources`)
      .set(bearer(admin.tokens))
      .send({ name: `Hall ${day}`, seatLayout: { rows: [{ label: 'A', seats: 3 }] } })
      .expect(201);
    const start = Date.now() + day++ * DAY;
    const s = await http()
      .post(`/api/v1/venues/${admin.venueId}/schedules`)
      .set(bearer(admin.tokens))
      .send({ resourceId: hall.body.id, title: 'Refund show', startTime: new Date(start).toISOString(), endTime: new Date(start + 2 * HOUR).toISOString(), price: 30_000 })
      .expect(201);
    const seats = (await http().get(`/api/v1/schedules/${s.body.id}`).expect(200)).body.seats.map((x: { id: string }) => x.id);
    return { id: s.body.id, seats };
  }

  /** Holds a seat and pays with the mock provider; returns the booking and payment ids. */
  async function paidBooking(who: AuthTokens, scheduleId: string, seatId: string): Promise<{ bookingId: string; paymentId: string }> {
    const held = await http().post('/api/v1/bookings').set(bearer(who)).set(key()).send({ scheduleId, seatIds: [seatId] }).expect(201);
    const p = await http().post('/api/v1/payments/initiate').set(bearer(who)).set(key()).send({ bookingId: held.body.id, method: 'MOCK' }).expect(201);
    await http().post(`/api/v1/payments/${p.body.id}/mock-complete`).set(bearer(who)).send({}).expect(200);
    return { bookingId: held.body.id, paymentId: p.body.id };
  }

  const cancel = (who: AuthTokens, bookingId: string) => http().post(`/api/v1/bookings/${bookingId}/cancel`).set(bearer(who)).set(key());
  const startIn = (scheduleId: string, ms: number) =>
    prisma.schedule.update({ where: { id: scheduleId }, data: { startTime: new Date(Date.now() + ms), endTime: new Date(Date.now() + ms + 2 * HOUR) } });

  it('refunds in full more than 24 h ahead and frees the seat', async () => {
    const show = await showtime();
    const { bookingId, paymentId } = await paidBooking(buyer, show.id, show.seats[0]!);
    const res = await cancel(buyer, bookingId).expect(200);
    expect(bookingSchema.parse(res.body)).toMatchObject({
      bookingStatus: 'CANCELLED',
      paymentStatus: 'REFUNDED',
      refundAmount: 30_000,
      refundPending: false,
      refundPolicy: DEFAULT_REFUND_POLICY,
      qrToken: null,
    });
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(payment).toMatchObject({ status: 'REFUNDED', refundAmount: 30_000 });
    expect(payment.refundedAt).not.toBeNull();
    expect((await prisma.schedule.findUniqueOrThrow({ where: { id: show.id } })).availableCount).toBe(3);
    await http().post('/api/v1/bookings').set(bearer(other)).set(key()).send({ scheduleId: show.id, seatIds: [show.seats[0]] }).expect(201);
  });

  it('refunds half between 2 and 24 h, nothing later, never after the start or a scan', async () => {
    const show = await showtime();
    const half = await paidBooking(buyer, show.id, show.seats[0]!);
    const none = await paidBooking(buyer, show.id, show.seats[1]!);
    const scanned = await paidBooking(buyer, show.id, show.seats[2]!);

    await startIn(show.id, 5 * HOUR);
    expect((await cancel(buyer, half.bookingId).expect(200)).body).toMatchObject({ refundAmount: 15_000, paymentStatus: 'REFUNDED' });

    await startIn(show.id, HOUR);
    const late = (await cancel(buyer, none.bookingId).expect(200)).body;
    expect(late).toMatchObject({ bookingStatus: 'CANCELLED', refundAmount: 0, paymentStatus: 'SUCCEEDED' });
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: none.paymentId } })).status).toBe('SUCCEEDED');

    const token = (await http().get(`/api/v1/bookings/${scanned.bookingId}`).set(bearer(buyer)).expect(200)).body.qrToken;
    await http().post('/api/v1/tickets/scan').set(bearer(admin.tokens)).send({ token }).expect(200);
    expect((await cancel(buyer, scanned.bookingId).expect(409)).body.errorCode).toBe(ErrorCode.BOOKING_INVALID_STATE);

    await cancel(other, half.bookingId).expect(404);
    await cancel(buyer, half.bookingId).expect(409); // already cancelled
  });

  it('keeps the policy the customer accepted when the venue changes it later', async () => {
    const show = await showtime();
    const booked = await paidBooking(buyer, show.id, show.seats[0]!);
    const generous = [{ hoursBefore: 0, percent: 100 }];
    await http().patch(`/api/v1/venues/${admin.venueId}`).set(bearer(admin.tokens)).send({ refundPolicy: generous }).expect(200);
    expect((await http().get(`/api/v1/venues/${admin.venueId}`).expect(200)).body.refundPolicy).toEqual(generous);
    await http()
      .patch(`/api/v1/venues/${admin.venueId}`)
      .set(bearer(admin.tokens))
      .send({ refundPolicy: [{ hoursBefore: 2, percent: 10 }, { hoursBefore: 5, percent: 50 }] })
      .expect(400);

    await startIn(show.id, HOUR);
    expect((await cancel(buyer, booked.bookingId).expect(200)).body).toMatchObject({ refundAmount: 0, refundPolicy: DEFAULT_REFUND_POLICY });

    const fresh = await paidBooking(buyer, show.id, show.seats[1]!); // new booking: new policy
    expect((await cancel(buyer, fresh.bookingId).expect(200)).body).toMatchObject({ refundAmount: 30_000, refundPolicy: generous });
    await http().patch(`/api/v1/venues/${admin.venueId}`).set(bearer(admin.tokens)).send({ refundPolicy: DEFAULT_REFUND_POLICY }).expect(200);
  });

  it('keeps a refund pending while the provider fails, then the reconcile job sends it', async () => {
    const show = await showtime();
    const { bookingId, paymentId } = await paidBooking(buyer, show.id, show.seats[0]!);
    const spy = jest.spyOn(app.get(MockPaymentProvider), 'refund').mockRejectedValue(new Error('provider down'));
    try {
      expect((await cancel(buyer, bookingId).expect(200)).body).toMatchObject({ bookingStatus: 'CANCELLED', refundAmount: 30_000, refundPending: true });
    } finally {
      spy.mockRestore();
    }
    await app.get(PaymentsService).reconcile();
    const after = (await http().get(`/api/v1/bookings/${bookingId}`).set(bearer(buyer)).expect(200)).body;
    expect(after).toMatchObject({ refundPending: false, refundAmount: 30_000 });
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('REFUNDED');
  });

  it('refunds everyone in full when the venue cancels the schedule', async () => {
    const show = await showtime();
    const a = await paidBooking(buyer, show.id, show.seats[0]!);
    const b = await paidBooking(other, show.id, show.seats[1]!);
    const held = await http().post('/api/v1/bookings').set(bearer(other)).set(key()).send({ scheduleId: show.id, seatIds: [show.seats[2]] }).expect(201);
    await startIn(show.id, HOUR); // even inside the no-refund window: the venue cancelled

    const res = await http().post(`/api/v1/venues/${admin.venueId}/schedules/${show.id}/cancel`).set(bearer(admin.tokens)).expect(200);
    expect(res.body).toMatchObject({ status: 'CANCELLED', availableCount: 3 });
    for (const [who, id] of [[buyer, a.bookingId], [other, b.bookingId]] as const) {
      expect((await http().get(`/api/v1/bookings/${id}`).set(bearer(who)).expect(200)).body).toMatchObject({
        bookingStatus: 'CANCELLED',
        refundAmount: 30_000,
        refundPending: false,
      });
    }
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: held.body.id } })).bookingStatus).toBe('CANCELLED');
    expect(await prisma.notification.count({ where: { userId: other.user.id, title: 'Cancelled by the venue' } })).toBe(1);
  });
});
