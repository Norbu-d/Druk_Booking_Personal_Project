import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, ErrorCode, payoutSchema, revenueReportSchema } from '@druk/shared';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp, liveVenueAdmin, signUp, signUpSuperAdmin } from './helpers';

const DAY = 86_400_000;
const HOUR = 3_600_000;
// Money is moved into 2020 so other suites' payments (dated now) never fall in these windows.
const JAN = { from: '2020-01-01T00:00:00.000Z', to: '2020-02-01T00:00:00.000Z' };
const FEB = { from: '2020-02-01T00:00:00.000Z', to: '2020-03-01T00:00:00.000Z' };

describe('revenue and payouts (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let superAdmin: AuthTokens;
  let venueA: { tokens: AuthTokens; venueId: string };
  let venueB: { tokens: AuthTokens; venueId: string };
  let buyer: AuthTokens;
  let fee: number;
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const key = () => ({ 'Idempotency-Key': randomUUID() });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    superAdmin = await signUpSuperAdmin(app, 'root@ledger.test');
    venueA = await liveVenueAdmin(app, 'a@ledger.test', 'Ledger Cinema');
    venueB = await liveVenueAdmin(app, 'b@ledger.test', 'Other Court');
    buyer = await signUp(app, 'buyer@ledger.test');

    // Two paid seats (30 000 each) in January; one is cancelled half-refunded, and the refund is sent in February.
    const hall = await http()
      .post(`/api/v1/venues/${venueA.venueId}/resources`)
      .set(bearer(venueA.tokens))
      .send({ name: 'Hall', seatLayout: { rows: [{ label: 'A', seats: 2 }] } })
      .expect(201);
    const start = Date.now() + 3 * DAY;
    const show = await http()
      .post(`/api/v1/venues/${venueA.venueId}/schedules`)
      .set(bearer(venueA.tokens))
      .send({ resourceId: hall.body.id, title: 'Ledger show', startTime: new Date(start).toISOString(), endTime: new Date(start + 2 * HOUR).toISOString(), price: 30_000 })
      .expect(201);
    const seats: string[] = (await http().get(`/api/v1/schedules/${show.body.id}`).expect(200)).body.seats.map((s: { id: string }) => s.id);
    const bookingIds: string[] = [];
    for (const seatId of seats) {
      const held = await http().post('/api/v1/bookings').set(bearer(buyer)).set(key()).send({ scheduleId: show.body.id, seatIds: [seatId] }).expect(201);
      const p = await http().post('/api/v1/payments/initiate').set(bearer(buyer)).set(key()).send({ bookingId: held.body.id, method: 'MOCK' }).expect(201);
      await http().post(`/api/v1/payments/${p.body.id}/mock-complete`).set(bearer(buyer)).send({}).expect(200);
      bookingIds.push(held.body.id);
    }
    await prisma.schedule.update({ where: { id: show.body.id }, data: { startTime: new Date(Date.now() + 5 * HOUR), endTime: new Date(Date.now() + 7 * HOUR) } });
    await http().post(`/api/v1/bookings/${bookingIds[1]}/cancel`).set(bearer(buyer)).set(key()).expect(200);

    await prisma.payment.updateMany({ where: { bookingId: { in: bookingIds } }, data: { paidAt: new Date('2020-01-10T10:00:00Z') } });
    await prisma.payment.updateMany({ where: { bookingId: bookingIds[1] }, data: { refundedAt: new Date('2020-02-10T10:00:00Z') } });
    fee = (await prisma.booking.findUniqueOrThrow({ where: { id: bookingIds[0] } })).platformFee;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('counts sales when paid and refunds when sent, with the refunded share of the fee given back', async () => {
    const jan = revenueReportSchema.parse((await http().get('/api/v1/admin/revenue').query(JAN).set(bearer(superAdmin)).expect(200)).body);
    expect(jan.venues).toEqual([
      { venueId: venueA.venueId, venueName: 'Ledger Cinema', currency: 'BTN', gross: 60_000, refunds: 0, platformFee: 2 * fee, venueNet: 60_000 - 2 * fee, paymentCount: 2 },
    ]);
    expect(jan.totals).toEqual([{ currency: 'BTN', gross: 60_000, refunds: 0, platformFee: 2 * fee, venueNet: 60_000 - 2 * fee, paymentCount: 2 }]);

    const feeBack = Math.round((fee * 15_000) / 30_000);
    const feb = revenueReportSchema.parse((await http().get('/api/v1/admin/revenue').query(FEB).set(bearer(superAdmin)).expect(200)).body);
    expect(feb.venues).toEqual([
      { venueId: venueA.venueId, venueName: 'Ledger Cinema', currency: 'BTN', gross: 0, refunds: 15_000, platformFee: -feeBack, venueNet: -15_000 + feeBack, paymentCount: 0 },
    ]);
  });

  it('shows a venue admin only their own revenue', async () => {
    const own = await http().get(`/api/v1/venues/${venueA.venueId}/revenue`).query(JAN).set(bearer(venueA.tokens)).expect(200);
    expect(own.body.totals[0]).toMatchObject({ gross: 60_000, paymentCount: 2 });
    await http().get(`/api/v1/venues/${venueA.venueId}/revenue`).query(JAN).set(bearer(venueB.tokens)).expect(403);
    const empty = await http().get(`/api/v1/venues/${venueB.venueId}/revenue`).query(JAN).set(bearer(venueB.tokens)).expect(200);
    expect(empty.body).toMatchObject({ totals: [], venues: [] });
    await http().get('/api/v1/admin/revenue').query(JAN).set(bearer(venueA.tokens)).expect(403);
  });

  it('rejects bad report windows', async () => {
    await http().get('/api/v1/admin/revenue').query({ from: JAN.to, to: JAN.from }).set(bearer(superAdmin)).expect(400);
    await http().get('/api/v1/admin/revenue').query({ from: '2020-01-01T00:00:00Z', to: '2021-06-01T00:00:00Z' }).set(bearer(superAdmin)).expect(400);
  });

  it('freezes a statement per period, refuses overlaps and records the transfer once', async () => {
    const body = { venueId: venueA.venueId, periodStart: JAN.from, periodEnd: JAN.to };
    await http().post('/api/v1/admin/payouts').set(bearer(venueA.tokens)).send(body).expect(403);
    const created = await http().post('/api/v1/admin/payouts').set(bearer(superAdmin)).send(body).expect(201);
    const payout = payoutSchema.parse(created.body);
    expect(payout).toMatchObject({ currency: 'BTN', gross: 60_000, refunds: 0, platformFee: 2 * fee, netAmount: 60_000 - 2 * fee, paymentCount: 2, status: 'PENDING', reference: null, paidAt: null });

    const overlap = await http()
      .post('/api/v1/admin/payouts')
      .set(bearer(superAdmin))
      .send({ venueId: venueA.venueId, periodStart: '2020-01-20T00:00:00Z', periodEnd: '2020-02-05T00:00:00Z' })
      .expect(409);
    expect(overlap.body.errorCode).toBe(ErrorCode.PAYOUT_OVERLAP);
    // Back to back is fine: periods are half-open.
    await http().post('/api/v1/admin/payouts').set(bearer(superAdmin)).send({ venueId: venueA.venueId, periodStart: FEB.from, periodEnd: FEB.to }).expect(201);
    const future = new Date(Date.now() + DAY).toISOString();
    await http().post('/api/v1/admin/payouts').set(bearer(superAdmin)).send({ venueId: venueB.venueId, periodStart: new Date().toISOString(), periodEnd: future }).expect(400);
    await http().post('/api/v1/admin/payouts').set(bearer(superAdmin)).send({ ...body, venueId: randomUUID() }).expect(404);

    const paid = await http().patch(`/api/v1/admin/payouts/${payout.id}/paid`).set(bearer(superAdmin)).send({ reference: 'BOB-TRX-0001' }).expect(200);
    expect(paid.body).toMatchObject({ status: 'PAID', reference: 'BOB-TRX-0001' });
    expect(paid.body.paidAt).not.toBeNull();
    const again = await http().patch(`/api/v1/admin/payouts/${payout.id}/paid`).set(bearer(superAdmin)).send({ reference: 'X' }).expect(409);
    expect(again.body.errorCode).toBe(ErrorCode.PAYOUT_ALREADY_PAID);
    await http().patch(`/api/v1/admin/payouts/${randomUUID()}/paid`).set(bearer(superAdmin)).send({ reference: 'X' }).expect(404);
    const audit = await prisma.auditLog.count({ where: { targetType: 'payout', targetId: payout.id } });
    expect(audit).toBe(2);
  });

  it('lists payouts to the super admin with filters and to each venue for itself', async () => {
    const paid = await http().get('/api/v1/admin/payouts').query({ venueId: venueA.venueId, status: 'PAID' }).set(bearer(superAdmin)).expect(200);
    expect(paid.body.items).toHaveLength(1);
    const own = await http().get(`/api/v1/venues/${venueA.venueId}/payouts`).set(bearer(venueA.tokens)).expect(200);
    expect(own.body.items).toHaveLength(2);
    await http().get(`/api/v1/venues/${venueA.venueId}/payouts`).set(bearer(venueB.tokens)).expect(403);
    expect((await http().get(`/api/v1/venues/${venueB.venueId}/payouts`).set(bearer(venueB.tokens)).expect(200)).body.items).toEqual([]);
  });
});
