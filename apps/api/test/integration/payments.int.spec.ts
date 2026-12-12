import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, ErrorCode, paymentSchema } from '@druk/shared';
import request from 'supertest';
import { BookingHoldsService } from '../../src/modules/bookings/booking-holds.service';
import { PaymentsService } from '../../src/modules/payments/payments.service';
import { MockPaymentProvider } from '../../src/modules/payments/providers/mock.provider';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp, liveVenueAdmin, signUp, signUpSuperAdmin } from './helpers';

const DAY = 86_400_000;

describe('payments (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let mock: MockPaymentProvider;
  let admin: { tokens: AuthTokens; venueId: string };
  let buyer: AuthTokens;
  let stranger: AuthTokens;
  let root: AuthTokens;
  let day = 3;
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const key = () => ({ 'Idempotency-Key': randomUUID() });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    mock = app.get(MockPaymentProvider);
    admin = await liveVenueAdmin(app, 'owner@pay.test', 'Pay Cinema');
    buyer = await signUp(app, 'buyer@pay.test');
    stranger = await signUp(app, 'stranger@pay.test');
    root = await signUpSuperAdmin(app, 'root@pay.test');
  });

  afterAll(async () => {
    await app?.close();
  });

  /** A fresh showtime and a PENDING hold on seat A1 (Nu 300). */
  async function heldBooking(): Promise<string> {
    const hall = await http()
      .post(`/api/v1/venues/${admin.venueId}/resources`)
      .set(bearer(admin.tokens))
      .send({ name: `Hall ${day}`, seatLayout: { rows: [{ label: 'A', seats: 2 }] } })
      .expect(201);
    const start = Date.now() + day++ * DAY;
    const s = await http()
      .post(`/api/v1/venues/${admin.venueId}/schedules`)
      .set(bearer(admin.tokens))
      .send({ resourceId: hall.body.id, title: 'Paid show', startTime: new Date(start).toISOString(), endTime: new Date(start + 7_200_000).toISOString(), price: 30_000 })
      .expect(201);
    const seats = (await http().get(`/api/v1/schedules/${s.body.id}`).expect(200)).body.seats;
    const held = await http().post('/api/v1/bookings').set(bearer(buyer)).set(key()).send({ scheduleId: s.body.id, seatIds: [seats[0].id] }).expect(201);
    return held.body.id;
  }

  const initiate = (bookingId: string, headers = key()) =>
    http().post('/api/v1/payments/initiate').set(bearer(buyer)).set(headers).send({ bookingId, method: 'MOCK' });
  const booking = async (id: string) => (await http().get(`/api/v1/bookings/${id}`).set(bearer(buyer)).expect(200)).body;
  const paymentRow = (id: string) => prisma.payment.findUniqueOrThrow({ where: { id } });
  const deliver = (w: { rawBody: Buffer; headers: Record<string, string> }) =>
    http().post('/api/v1/payments/webhooks/mock').set(w.headers).set('Content-Type', 'application/json').send(w.rawBody.toString('utf8'));
  const confirmations = (bookingId: string) =>
    prisma.notification.count({ where: { userId: buyer.user.id, type: 'BOOKING_CONFIRMED', data: { path: ['bookingId'], equals: bookingId } } });

  it('lists the enabled methods without sign-in', async () => {
    expect((await http().get('/api/v1/payments/methods').expect(200)).body).toEqual({ methods: ['MOCK'] });
  });

  it('pays with the mock provider end to end, and replays an idempotent initiate', async () => {
    const bookingId = await heldBooking();
    const headers = key();
    const started = paymentSchema.parse((await initiate(bookingId, headers).expect(201)).body);
    expect(started).toMatchObject({ status: 'PENDING', amount: 30_000, currency: 'BTN', method: 'MOCK', nextAction: { type: 'mock' } });
    expect((await initiate(bookingId, headers).expect(201)).body.id).toBe(started.id);

    const done = await http().post(`/api/v1/payments/${started.id}/mock-complete`).set(bearer(buyer)).send({ outcome: 'succeeded' }).expect(200);
    expect(done.body).toMatchObject({ status: 'SUCCEEDED', nextAction: { type: 'none' } });
    expect(await booking(bookingId)).toMatchObject({ bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCEEDED' });
    expect(await confirmations(bookingId)).toBe(1);
  });

  it('acknowledges duplicate and out-of-order webhooks without a second effect', async () => {
    const bookingId = await heldBooking();
    const p = (await initiate(bookingId).expect(201)).body;
    const ref = (await paymentRow(p.id)).transactionRef!;
    const success = await mock.settle(ref, 'succeeded');
    await deliver(success).expect(200);
    await deliver(success).expect(200); // same event id: silent ack
    const lateFailure = mock.signedEvent({ id: `evt_${randomUUID()}`, type: 'payment.failed', ref, amount: 30_000, currency: 'BTN' });
    await deliver(lateFailure).expect(200);

    expect((await paymentRow(p.id)).status).toBe('SUCCEEDED');
    expect(await booking(bookingId)).toMatchObject({ bookingStatus: 'CONFIRMED' });
    expect(await confirmations(bookingId)).toBe(1);
    expect(await prisma.webhookEvent.count({ where: { provider: 'mock', payload: { path: ['ref'], equals: ref } } })).toBe(2);
  });

  it('rejects forged and unknown webhooks and changes nothing', async () => {
    const bookingId = await heldBooking();
    const p = (await initiate(bookingId).expect(201)).body;
    const ref = (await paymentRow(p.id)).transactionRef!;
    const genuine = mock.signedEvent({ id: 'evt_forge', type: 'payment.succeeded', ref, amount: 30_000, currency: 'BTN' });
    const tampered = { rawBody: Buffer.from(genuine.rawBody.toString().replace('30000', '1')), headers: genuine.headers };
    expect((await deliver(tampered).expect(400)).body.errorCode).toBe(ErrorCode.WEBHOOK_INVALID);
    await deliver({ rawBody: genuine.rawBody, headers: {} }).expect(400);
    await http().post('/api/v1/payments/webhooks/nope').set('Content-Type', 'application/json').send('{}').expect(404);

    expect((await paymentRow(p.id)).status).toBe('PENDING');
    expect(await booking(bookingId)).toMatchObject({ bookingStatus: 'PENDING' });
  });

  it('never confirms on a different amount', async () => {
    const bookingId = await heldBooking();
    const p = (await initiate(bookingId).expect(201)).body;
    const ref = (await paymentRow(p.id)).transactionRef!;
    await deliver(mock.signedEvent({ id: `evt_${randomUUID()}`, type: 'payment.succeeded', ref, amount: 100, currency: 'BTN' })).expect(200);
    expect((await paymentRow(p.id)).status).toBe('PENDING');
    expect(await booking(bookingId)).toMatchObject({ bookingStatus: 'PENDING' });

    // Surfaced to the super admin once, however often the provider repeats it.
    await deliver(mock.signedEvent({ id: `evt_${randomUUID()}`, type: 'payment.succeeded', ref, amount: 100, currency: 'BTN' })).expect(200);
    await http().get('/api/v1/admin/payments/mismatches').set(bearer(buyer)).expect(403);
    const list = await http().get('/api/v1/admin/payments/mismatches').set(bearer(root)).expect(200);
    expect(list.body.items.find((m: { paymentId: string }) => m.paymentId === p.id)).toMatchObject({
      bookingId,
      venueId: admin.venueId,
      expectedCurrency: 'BTN',
      reportedAmount: 100,
      reportedCurrency: 'BTN',
      status: 'PENDING',
    });
    const rootId = (await prisma.user.findFirstOrThrow({ where: { email: 'root@pay.test' } })).id;
    expect(await prisma.notification.count({ where: { userId: rootId, type: 'SYSTEM', title: 'Payment amount mismatch' } })).toBe(1);
  });

  it('lets the customer retry after a failed payment', async () => {
    const bookingId = await heldBooking();
    const first = (await initiate(bookingId).expect(201)).body;
    await http().post(`/api/v1/payments/${first.id}/mock-complete`).set(bearer(buyer)).send({ outcome: 'failed' }).expect(200);
    expect((await paymentRow(first.id)).status).toBe('FAILED');
    expect(await booking(bookingId)).toMatchObject({ bookingStatus: 'PENDING' });

    const second = (await initiate(bookingId).expect(201)).body;
    await http().post(`/api/v1/payments/${second.id}/mock-complete`).set(bearer(buyer)).send({}).expect(200);
    expect(await booking(bookingId)).toMatchObject({ bookingStatus: 'CONFIRMED' });
  });

  it('refunds money that arrives after the hold ended', async () => {
    const bookingId = await heldBooking();
    const p = (await initiate(bookingId).expect(201)).body;
    await prisma.booking.update({ where: { id: bookingId }, data: { expiresAt: new Date(Date.now() - 1_000) } });
    await app.get(BookingHoldsService).sweep();

    await http().post(`/api/v1/payments/${p.id}/mock-complete`).set(bearer(buyer)).send({}).expect(200);
    expect((await paymentRow(p.id)).status).toBe('REFUNDED');
    expect(await booking(bookingId)).toMatchObject({ bookingStatus: 'EXPIRED' });
    expect((await mock.fetch((await paymentRow(p.id)).transactionRef!)).status).toBe('refunded');
    expect(await prisma.notification.count({ where: { userId: buyer.user.id, type: 'CANCELLATION', title: 'Payment refunded' } })).toBeGreaterThanOrEqual(1);
  });

  it('extends the hold once when the provider is down', async () => {
    const bookingId = await heldBooking();
    const before = (await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).expiresAt!.getTime();
    const spy = jest.spyOn(mock, 'create').mockRejectedValue(new Error('provider down'));
    try {
      const res = await initiate(bookingId).expect(503);
      expect(res.body.errorCode).toBe(ErrorCode.PAYMENT_PROVIDER_UNAVAILABLE);
      const extended = (await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).expiresAt!.getTime();
      expect(extended - before).toBe(5 * 60_000);
      await initiate(bookingId).expect(503);
      expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).expiresAt!.getTime()).toBe(extended); // only once
    } finally {
      spy.mockRestore();
    }
    const p = (await initiate(bookingId).expect(201)).body; // provider back
    await http().post(`/api/v1/payments/${p.id}/mock-complete`).set(bearer(buyer)).send({}).expect(200);
    expect(await booking(bookingId)).toMatchObject({ bookingStatus: 'CONFIRMED' });
  });

  it('settles a lost webhook via verify and via the reconcile job', async () => {
    const viaVerify = await heldBooking();
    const p1 = (await initiate(viaVerify).expect(201)).body;
    await mock.settle((await paymentRow(p1.id)).transactionRef!, 'succeeded'); // webhook never delivered
    const verified = await http().post(`/api/v1/payments/${p1.id}/verify`).set(bearer(buyer)).expect(200);
    expect(verified.body.status).toBe('SUCCEEDED');
    expect(await booking(viaVerify)).toMatchObject({ bookingStatus: 'CONFIRMED' });

    const viaJob = await heldBooking();
    const p2 = (await initiate(viaJob).expect(201)).body;
    await mock.settle((await paymentRow(p2.id)).transactionRef!, 'succeeded');
    await prisma.payment.update({ where: { id: p2.id }, data: { createdAt: new Date(Date.now() - 120_000) } });
    await app.get(PaymentsService).reconcile();
    expect(await booking(viaJob)).toMatchObject({ bookingStatus: 'CONFIRMED' });
  });

  it('keeps payments private to their owner', async () => {
    const bookingId = await heldBooking();
    const p = (await initiate(bookingId).expect(201)).body;
    await http().get(`/api/v1/payments/${p.id}`).set(bearer(stranger)).expect(404);
    await http().post(`/api/v1/payments/${p.id}/verify`).set(bearer(stranger)).expect(404);
    await http().post(`/api/v1/payments/${p.id}/mock-complete`).set(bearer(stranger)).send({}).expect(404);
    await http().post('/api/v1/payments/initiate').set(bearer(stranger)).set(key()).send({ bookingId, method: 'MOCK' }).expect(404);
    await http().post('/api/v1/payments/initiate').set(bearer(buyer)).set(key()).send({ bookingId, method: 'STRIPE' }).expect(400);
  });
});
