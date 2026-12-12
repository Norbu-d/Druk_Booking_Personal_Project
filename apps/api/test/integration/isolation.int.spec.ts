import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, ErrorCode } from '@druk/shared';
import request from 'supertest';
import { createTestApp, liveVenueAdmin, signUp } from './helpers';

const DAY = 86_400_000;
const HOUR = 3_600_000;

/**
 * Gate A: venue isolation. Every venue-scoped route answers 403 to another venue's admin and to customers, and ids of
 * another venue's halls, schedules and tickets never work under one's own venue. New venue routes belong in ROUTES.
 */
describe('venue isolation (integration)', () => {
  let app: NestExpressApplication;
  let a: { tokens: AuthTokens; venueId: string };
  let b: { tokens: AuthTokens; venueId: string };
  let customer: AuthTokens;
  let resourceA: string;
  let scheduleA: string;
  let seatA2: string;
  let movieA: string;
  let qrTokenA: string;
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const key = () => ({ 'Idempotency-Key': randomUUID() });

  beforeAll(async () => {
    app = await createTestApp();
    a = await liveVenueAdmin(app, 'a@iso.test', 'Iso Cinema');
    b = await liveVenueAdmin(app, 'b@iso.test', 'Iso Court');
    customer = await signUp(app, 'customer@iso.test');

    resourceA = (
      await http().post(`/api/v1/venues/${a.venueId}/resources`).set(bearer(a.tokens)).send({ name: 'Hall', seatLayout: { rows: [{ label: 'A', seats: 2 }] } }).expect(201)
    ).body.id;
    movieA = (await http().post(`/api/v1/venues/${a.venueId}/movies`).set(bearer(a.tokens)).send({ title: 'Iso film', runtimeMinutes: 120 }).expect(201)).body.id;
    const start = Date.now() + 3 * DAY;
    scheduleA = (
      await http()
        .post(`/api/v1/venues/${a.venueId}/schedules`)
        .set(bearer(a.tokens))
        .send({ resourceId: resourceA, title: 'Iso show', startTime: new Date(start).toISOString(), endTime: new Date(start + 2 * HOUR).toISOString(), price: 10_000 })
        .expect(201)
    ).body.id;
    const seat = (await http().get(`/api/v1/schedules/${scheduleA}`).expect(200)).body.seats[0].id;
    seatA2 = (await http().get(`/api/v1/schedules/${scheduleA}`).expect(200)).body.seats[1].id;
    const held = await http().post('/api/v1/bookings').set(bearer(customer)).set(key()).send({ scheduleId: scheduleA, seatIds: [seat] }).expect(201);
    const p = await http().post('/api/v1/payments/initiate').set(bearer(customer)).set(key()).send({ bookingId: held.body.id, method: 'MOCK' }).expect(201);
    await http().post(`/api/v1/payments/${p.body.id}/mock-complete`).set(bearer(customer)).send({}).expect(200);
    qrTokenA = (await http().get(`/api/v1/bookings/${held.body.id}`).set(bearer(customer)).expect(200)).body.qrToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  const window = () => ({ from: new Date(Date.now() - DAY).toISOString(), to: new Date().toISOString() });
  const ROUTES: { name: string; send: (venueId: string) => request.Test }[] = [
    { name: 'GET resources', send: (v) => http().get(`/api/v1/venues/${v}/resources`) },
    { name: 'POST resources', send: (v) => http().post(`/api/v1/venues/${v}/resources`).send({ name: 'Intruder hall' }) },
    { name: 'PATCH resource', send: (v) => http().patch(`/api/v1/venues/${v}/resources/${resourceA}`).send({ name: 'Renamed' }) },
    { name: 'DELETE resource', send: (v) => http().delete(`/api/v1/venues/${v}/resources/${resourceA}`) },
    {
      name: 'POST schedules',
      send: (v) =>
        http()
          .post(`/api/v1/venues/${v}/schedules`)
          .send({ resourceId: resourceA, title: 'X', startTime: new Date(Date.now() + 9 * DAY).toISOString(), endTime: new Date(Date.now() + 9 * DAY + HOUR).toISOString(), price: 1 }),
    },
    {
      name: 'POST schedules/slots',
      send: (v) => http().post(`/api/v1/venues/${v}/schedules/slots`).send({ resourceId: resourceA, title: 'Slots', fromDate: '2027-01-10', toDate: '2027-01-10', dailyStart: '09:00', dailyEnd: '10:00', slotMinutes: 60, price: 1 }),
    },
    { name: 'POST schedule cancel', send: (v) => http().post(`/api/v1/venues/${v}/schedules/${scheduleA}/cancel`) },
    { name: 'PATCH venue', send: (v) => http().patch(`/api/v1/venues/${v}`).send({ phone: '+97517999999' }) },
    { name: 'GET revenue', send: (v) => http().get(`/api/v1/venues/${v}/revenue`).query(window()) },
    { name: 'GET payouts', send: (v) => http().get(`/api/v1/venues/${v}/payouts`) },
    { name: 'GET subscription', send: (v) => http().get(`/api/v1/venues/${v}/subscription`) },
    { name: 'GET bookings', send: (v) => http().get(`/api/v1/venues/${v}/bookings`) },
    { name: 'GET movies', send: (v) => http().get(`/api/v1/venues/${v}/movies`) },
    { name: 'POST movie', send: (v) => http().post(`/api/v1/venues/${v}/movies`).send({ title: 'Stolen', runtimeMinutes: 90 }) },
    { name: 'PATCH movie', send: (v) => http().patch(`/api/v1/venues/${v}/movies/${movieA}`).send({ title: 'Stolen' }) },
    { name: 'POST movie archive', send: (v) => http().post(`/api/v1/venues/${v}/movies/${movieA}/archive`) },
    { name: 'POST movie restore', send: (v) => http().post(`/api/v1/venues/${v}/movies/${movieA}/restore`) },
    { name: 'PATCH seats', send: (v) => http().patch(`/api/v1/venues/${v}/schedules/${scheduleA}/seats`).send({ seatIds: [seatA2], blocked: true }) },
  ];

  it.each(ROUTES.map((r) => [r.name, r] as const))('%s: 403 for another venue admin and for customers', async (_name, route) => {
    await route.send(a.venueId).set(bearer(b.tokens)).expect(403);
    await route.send(a.venueId).set(bearer(customer)).expect(403);
  });

  it('venue A still owns everything after the attempts', async () => {
    const resources = await http().get(`/api/v1/venues/${a.venueId}/resources`).set(bearer(a.tokens)).expect(200);
    expect(resources.body.items).toEqual([expect.objectContaining({ id: resourceA, name: 'Hall' })]);
    expect((await http().get(`/api/v1/schedules/${scheduleA}`).expect(200)).body.status).not.toBe('CANCELLED');
  });

  it('ids of another venue never work under its own venue id', async () => {
    const own = (path: string) => `/api/v1/venues/${b.venueId}${path}`;
    await http().patch(own(`/resources/${resourceA}`)).set(bearer(b.tokens)).send({ name: 'Stolen' }).expect(404);
    await http().delete(own(`/resources/${resourceA}`)).set(bearer(b.tokens)).expect(404);
    await http().post(own(`/schedules/${scheduleA}/cancel`)).set(bearer(b.tokens)).expect(404);
    await http().patch(own(`/schedules/${scheduleA}/seats`)).set(bearer(b.tokens)).send({ seatIds: [seatA2], blocked: true }).expect(404);
    await http().patch(own(`/movies/${movieA}`)).set(bearer(b.tokens)).send({ title: 'Stolen' }).expect(404);
    await http().post(own(`/movies/${movieA}/archive`)).set(bearer(b.tokens)).expect(404);
    const courtB = (await http().post(own('/resources')).set(bearer(b.tokens)).send({ name: 'Court B' }).expect(201)).body.id;
    const later = Date.now() + 8 * DAY;
    await http()
      .post(own('/schedules'))
      .set(bearer(b.tokens))
      .send({ resourceId: courtB, movieId: movieA, startTime: new Date(later).toISOString(), endTime: new Date(later + HOUR).toISOString(), price: 1 })
      .expect(404);
    const start = Date.now() + 9 * DAY;
    await http()
      .post(own('/schedules'))
      .set(bearer(b.tokens))
      .send({ resourceId: resourceA, title: 'X', startTime: new Date(start).toISOString(), endTime: new Date(start + HOUR).toISOString(), price: 1 })
      .expect(404);
    await http().post(own('/schedules/slots')).set(bearer(b.tokens)).send({ resourceId: resourceA, title: 'Slots', fromDate: '2027-01-10', toDate: '2027-01-10', dailyStart: '09:00', dailyEnd: '10:00', slotMinutes: 60, price: 1 }).expect(404);
  });

  it('lists a venue its own bookings with the customer name and never a ticket', async () => {
    const own = await http().get(`/api/v1/venues/${a.venueId}/bookings`).query({ scheduleId: scheduleA }).set(bearer(a.tokens)).expect(200);
    expect(own.body.items).toHaveLength(1);
    expect(own.body.items[0]).toMatchObject({ scheduleId: scheduleA, title: 'Iso show', seats: ['A1'], bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCEEDED', totalAmount: 10_000 });
    expect(typeof own.body.items[0].customerName).toBe('string');
    expect(JSON.stringify(own.body)).not.toContain(qrTokenA);
    expect(own.body.items[0]).not.toHaveProperty('qrToken');
    expect((await http().get(`/api/v1/venues/${b.venueId}/bookings`).set(bearer(b.tokens)).expect(200)).body.items).toEqual([]);
    expect((await http().get(`/api/v1/venues/${a.venueId}/bookings`).query({ status: 'PENDING' }).set(bearer(a.tokens)).expect(200)).body.items).toEqual([]);
  });

  it('another venue cannot scan, and so cannot use up, a ticket', async () => {
    const res = await http().post('/api/v1/tickets/scan').set(bearer(b.tokens)).send({ token: qrTokenA });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body.errorCode).toBe(ErrorCode.TICKET_INVALID);
    await http().post('/api/v1/tickets/scan').set(bearer(customer)).send({ token: qrTokenA }).expect(403);
    const ok = await http().post('/api/v1/tickets/scan').set(bearer(a.tokens)).send({ token: qrTokenA }).expect(200);
    expect(ok.body.bookingId).toBeDefined();
  });
});
