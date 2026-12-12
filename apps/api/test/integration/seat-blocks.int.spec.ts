import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, ErrorCode, scheduleDetailSchema } from '@druk/shared';
import request from 'supertest';
import { createTestApp, liveVenueAdmin, signUp } from './helpers';

const DAY = 86_400_000;
const HOUR = 3_600_000;

describe('seat blocking (integration)', () => {
  let app: NestExpressApplication;
  let venue: { tokens: AuthTokens; venueId: string };
  let customer: AuthTokens;
  let scheduleId: string;
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const key = () => ({ 'Idempotency-Key': randomUUID() });
  const detail = async () => scheduleDetailSchema.parse((await http().get(`/api/v1/schedules/${scheduleId}`).expect(200)).body);
  const seatId = async (identifier: string) => (await detail()).seats.find((s) => s.identifier === identifier)!.id;
  const block = (seatIds: string[], blocked: boolean, who: AuthTokens = venue.tokens) =>
    http().patch(`/api/v1/venues/${venue.venueId}/schedules/${scheduleId}/seats`).set(bearer(who)).send({ seatIds, blocked });

  beforeAll(async () => {
    app = await createTestApp();
    venue = await liveVenueAdmin(app, 'owner@blocks.test', 'Blocks Cinema');
    customer = await signUp(app, 'customer@blocks.test');
    const hall = (
      await http()
        .post(`/api/v1/venues/${venue.venueId}/resources`)
        .set(bearer(venue.tokens))
        .send({ name: 'Hall', seatLayout: { rows: [{ label: 'A', seats: 3 }, { label: 'B', seats: 2 }] } })
        .expect(201)
    ).body.id;
    const start = Date.now() + 2 * DAY;
    scheduleId = (
      await http()
        .post(`/api/v1/venues/${venue.venueId}/schedules`)
        .set(bearer(venue.tokens))
        .send({ resourceId: hall, title: 'Blocks show', startTime: new Date(start).toISOString(), endTime: new Date(start + 2 * HOUR).toISOString(), price: 10_000 })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('blocks a row except seats a customer holds, and customers then see them booked', async () => {
    const a1 = await seatId('A1');
    await http().post('/api/v1/bookings').set(bearer(customer)).set(key()).send({ scheduleId, seatIds: [a1] }).expect(201);
    const row = (await detail()).seats.filter((s) => s.identifier.startsWith('A')).map((s) => s.id);

    const res = await block(row, true).expect(200);
    expect(res.body).toEqual({ changed: 2, skipped: ['A1'] });
    const after = await detail();
    expect(after.availableCount).toBe(2);
    expect(after.seats.filter((s) => s.blocked).map((s) => s.identifier)).toEqual(['A2', 'A3']);
    expect(after.seats.find((s) => s.identifier === 'A2')).toMatchObject({ state: 'BOOKED', blocked: true });

    // Blocking again changes nothing.
    expect((await block(row, true).expect(200)).body).toEqual({ changed: 0, skipped: ['A1'] });
  });

  it('refuses bookings of blocked seats and sells them again once unblocked', async () => {
    const a2 = await seatId('A2');
    const refused = await http().post('/api/v1/bookings').set(bearer(customer)).set(key()).send({ scheduleId, seatIds: [a2] }).expect(409);
    expect(refused.body.errorCode).toBe(ErrorCode.SEAT_LOCKED);

    expect((await block([a2], false).expect(200)).body).toEqual({ changed: 1, skipped: [] });
    expect((await detail()).availableCount).toBe(3);
    await http().post('/api/v1/bookings').set(bearer(customer)).set(key()).send({ scheduleId, seatIds: [a2] }).expect(201);
  });

  it('validates the request and who may send it', async () => {
    const b1 = await seatId('B1');
    await block([], true).expect(400);
    await block([randomUUID()], true).expect(400);
    await block([b1], true, customer).expect(403);
    await http().patch(`/api/v1/venues/${venue.venueId}/schedules/${randomUUID()}/seats`).set(bearer(venue.tokens)).send({ seatIds: [b1], blocked: true }).expect(404);
  });
});
