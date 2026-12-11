import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, ErrorCode, subscriptionRecordSchema, venueSubscriptionDetailSchema } from '@druk/shared';
import request from 'supertest';
import { addMonths } from '../../src/modules/payments/months';
import { SubscriptionsService } from '../../src/modules/payments/subscriptions.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp, liveVenueAdmin, signUpSuperAdmin } from './helpers';

describe('venue subscriptions (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let superAdmin: AuthTokens;
  let venueA: { tokens: AuthTokens; venueId: string };
  let venueB: { tokens: AuthTokens; venueId: string };
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const pay = (venueId: string, body: object, who: AuthTokens = superAdmin) =>
    http().post(`/api/v1/admin/venues/${venueId}/subscription/payments`).set(bearer(who)).send(body);
  const state = async (venueId: string, who: AuthTokens) =>
    venueSubscriptionDetailSchema.parse((await http().get(`/api/v1/venues/${venueId}/subscription`).set(bearer(who)).expect(200)).body);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    superAdmin = await signUpSuperAdmin(app, 'root@subs.test');
    venueA = await liveVenueAdmin(app, 'a@subs.test', 'Subs Cinema');
    venueB = await liveVenueAdmin(app, 'b@subs.test', 'Subs Futsal');
  });

  afterAll(async () => {
    await app?.close();
  });

  it('starts with no subscription and the default Nu 200 fee', async () => {
    expect(await state(venueA.venueId, venueA.tokens)).toMatchObject({ state: 'NONE', paidUntil: null, monthlyFee: 20_000, records: [] });
    await http().get(`/api/v1/venues/${venueA.venueId}/subscription`).set(bearer(venueB.tokens)).expect(403);
  });

  it('records paid months back to back and refuses overlaps', async () => {
    await pay(venueA.venueId, { months: 1, reference: 'CASH-1' }, venueA.tokens).expect(403);
    await pay(venueA.venueId, { months: 13, reference: 'X' }).expect(400);
    await pay(randomUUID(), { months: 1, reference: 'X' }).expect(404);

    const first = subscriptionRecordSchema.parse((await pay(venueA.venueId, { months: 3, reference: 'BOB-001' }).expect(201)).body);
    expect(first).toMatchObject({ amount: 60_000, currency: 'BTN', reference: 'BOB-001', status: 'ACTIVE' });
    expect(Math.abs(Date.parse(first.periodStart) - Date.now())).toBeLessThan(60_000);
    expect(first.periodEnd).toBe(addMonths(new Date(first.periodStart), 3).toISOString());

    const next = (await pay(venueA.venueId, { months: 1, reference: 'BOB-002', amount: 0 }).expect(201)).body;
    expect(next).toMatchObject({ periodStart: first.periodEnd, amount: 0 });

    const overlap = await pay(venueA.venueId, { months: 1, reference: 'DUP', periodStart: first.periodStart }).expect(409);
    expect(overlap.body.errorCode).toBe(ErrorCode.SUBSCRIPTION_OVERLAP);

    expect(await state(venueA.venueId, venueA.tokens)).toMatchObject({ state: 'ACTIVE', paidUntil: next.periodEnd });
    expect((await state(venueA.venueId, venueA.tokens)).records.map((r) => r.reference)).toEqual(['BOB-002', 'BOB-001']);
  });

  it('shows past-due venues to the super admin and voids mistaken records', async () => {
    const old = (await pay(venueB.venueId, { months: 1, reference: 'OLD', periodStart: '2020-01-01T00:00:00Z' }).expect(201)).body;
    expect(await state(venueB.venueId, venueB.tokens)).toMatchObject({ state: 'PAST_DUE', paidUntil: '2020-02-01T00:00:00.000Z' });

    const pastDue = await http().get('/api/v1/admin/subscriptions').query({ state: 'PAST_DUE', limit: 100 }).set(bearer(superAdmin)).expect(200);
    expect(pastDue.body.items.map((v: { venueId: string }) => v.venueId)).toContain(venueB.venueId);
    expect(pastDue.body.items.map((v: { venueId: string }) => v.venueId)).not.toContain(venueA.venueId);
    const active = await http().get('/api/v1/admin/subscriptions').query({ state: 'ACTIVE', limit: 100 }).set(bearer(superAdmin)).expect(200);
    expect(active.body.items.map((v: { venueId: string }) => v.venueId)).toContain(venueA.venueId);
    await http().get('/api/v1/admin/subscriptions').set(bearer(venueA.tokens)).expect(403);

    const voided = await http().patch(`/api/v1/admin/subscriptions/${old.id}/void`).set(bearer(superAdmin)).send({ reason: 'Wrong venue' }).expect(200);
    expect(voided.body.status).toBe('CANCELLED');
    const again = await http().patch(`/api/v1/admin/subscriptions/${old.id}/void`).set(bearer(superAdmin)).send({ reason: 'x' }).expect(409);
    expect(again.body.errorCode).toBe(ErrorCode.SUBSCRIPTION_INVALID_STATE);
    await http().patch(`/api/v1/admin/subscriptions/${randomUUID()}/void`).set(bearer(superAdmin)).send({ reason: 'x' }).expect(404);
    expect(await state(venueB.venueId, superAdmin)).toMatchObject({ state: 'NONE', paidUntil: null });

    // A voided period no longer blocks a correct one.
    await pay(venueB.venueId, { months: 1, reference: 'OLD-FIXED', periodStart: '2020-01-01T00:00:00Z' }).expect(201);
    const audit = await prisma.auditLog.count({ where: { targetId: venueB.venueId, action: { startsWith: 'subscription.' } } });
    expect(audit).toBe(3);
  });

  it('reminds venue admins once before the end and once when past due', async () => {
    const DAY = 86_400_000;
    const soon = await liveVenueAdmin(app, 'c@subs.test', 'Soon Archery');
    const late = await liveVenueAdmin(app, 'd@subs.test', 'Late Court');
    const setPeriod = async (venueId: string, endInMs: number) => {
      const r = (await pay(venueId, { months: 1, reference: 'R' }).expect(201)).body;
      await prisma.subscription.update({ where: { id: r.id }, data: { currentPeriodStart: new Date(Date.now() + endInMs - 30 * DAY), currentPeriodEnd: new Date(Date.now() + endInMs) } });
    };
    await setPeriod(soon.venueId, 2 * DAY);
    await setPeriod(late.venueId, -5 * DAY);

    const reminders = app.get(SubscriptionsService);
    expect(await reminders.sendReminders()).toBe(2);
    expect(await reminders.sendReminders()).toBe(0);
    const titles = async (email: string) =>
      (await prisma.notification.findMany({ where: { user: { email }, type: 'SYSTEM' }, select: { title: true } })).map((n) => n.title);
    expect(await titles('c@subs.test')).toEqual(['Subscription ends soon']);
    expect(await titles('d@subs.test')).toEqual(['Subscription payment due']);
    // Venue A is paid for months ahead and venue B ended long ago: neither is reminded.
    expect(await titles('a@subs.test')).toEqual([]);
    expect(await titles('b@subs.test')).toEqual([]);
  });
});
