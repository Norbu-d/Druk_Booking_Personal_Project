import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { adminSupportTicketDetailSchema, type AuthTokens, ErrorCode, supportTicketDetailSchema } from '@druk/shared';
import request from 'supertest';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { claims, createTestApp, liveVenueAdmin, signUp, signUpSuperAdmin } from './helpers';

describe('support tickets (integration)', () => {
  let app: NestExpressApplication;
  let superAdmin: AuthTokens;
  let customer: AuthTokens;
  let other: AuthTokens;
  let venue: { tokens: AuthTokens; venueId: string };
  let bookingId: string;
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const open = (who: AuthTokens, body: object) => http().post('/api/v1/support-tickets').set(bearer(who)).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    superAdmin = await signUpSuperAdmin(app, 'root@support.test');
    customer = await signUp(app, 'customer@support.test');
    other = await signUp(app, 'other@support.test');
    venue = await liveVenueAdmin(app, 'owner@support.test', 'Support Cinema');
    const owner = bearer(venue.tokens);
    const hall = (await http().post(`/api/v1/venues/${venue.venueId}/resources`).set(owner).send({ name: 'Hall', seatLayout: { rows: [{ label: 'A', seats: 2 }] } }).expect(201)).body.id;
    const start = Date.now() + 3 * 86_400_000;
    const show = (
      await http()
        .post(`/api/v1/venues/${venue.venueId}/schedules`)
        .set(owner)
        .send({ resourceId: hall, title: 'Support show', startTime: new Date(start).toISOString(), endTime: new Date(start + 7_200_000).toISOString(), price: 10_000 })
        .expect(201)
    ).body.id;
    const seat = (await http().get(`/api/v1/schedules/${show}`).expect(200)).body.seats[0].id;
    const held = await http().post('/api/v1/bookings').set(bearer(customer)).set({ 'Idempotency-Key': randomUUID() }).send({ scheduleId: show, seatIds: [seat] }).expect(201);
    bookingId = held.body.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('lets a customer open tickets about their own bookings only and keeps them private', async () => {
    await open(customer, { subject: 'Hi', body: 'too short' }).expect(400);
    const notMine = await open(other, { subject: 'Refund missing', body: 'My refund has not arrived yet.', bookingId }).expect(404);
    expect(notMine.body.errorCode).toBe(ErrorCode.BOOKING_NOT_FOUND);

    const ticket = supportTicketDetailSchema.parse(
      (await open(customer, { subject: 'Refund missing', body: 'My refund has not arrived yet.', bookingId }).expect(201)).body,
    );
    expect(ticket).toMatchObject({ status: 'OPEN', bookingId, bookingTitle: 'Support show', messages: [] });

    const mine = await http().get('/api/v1/support-tickets').set(bearer(customer)).expect(200);
    expect(mine.body.items.map((t: { id: string }) => t.id)).toEqual([ticket.id]);
    expect((await http().get('/api/v1/support-tickets').set(bearer(other)).expect(200)).body.items).toEqual([]);
    const hidden = await http().get(`/api/v1/support-tickets/${ticket.id}`).set(bearer(other)).expect(404);
    expect(hidden.body.errorCode).toBe(ErrorCode.SUPPORT_TICKET_NOT_FOUND);
    await http().post(`/api/v1/support-tickets/${ticket.id}/replies`).set(bearer(other)).send({ body: 'me too' }).expect(404);

    await http().get('/api/v1/admin/support-tickets').set(bearer(customer)).expect(403);
    await http().get('/api/v1/admin/support-tickets').set(bearer(venue.tokens)).expect(403);
  });

  it('runs the support queue: assign, reply with a notification, resolve, reopen by reply, close', async () => {
    const queue = await http().get('/api/v1/admin/support-tickets').set(bearer(superAdmin)).expect(200);
    const listed = queue.body.items.find((t: { subject: string }) => t.subject === 'Refund missing');
    expect(listed).toMatchObject({ venueName: 'Support Cinema', assignedToName: null, customer: { email: 'customer@support.test' } });
    const path = `/api/v1/admin/support-tickets/${listed.id}`;

    const taken = adminSupportTicketDetailSchema.parse((await http().post(`${path}/assign`).set(bearer(superAdmin)).expect(200)).body);
    expect(taken).toMatchObject({ status: 'IN_PROGRESS', assignedToName: 'Test User' });

    const pushes = app.get(NotificationsService).pushOutbox;
    const before = pushes.length;
    const replied = adminSupportTicketDetailSchema.parse(
      (await http().post(`${path}/replies`).set(bearer(superAdmin)).send({ body: 'The refund was sent today.', resolve: true }).expect(200)).body,
    );
    expect(replied.status).toBe('RESOLVED');
    expect(replied.messages).toEqual([expect.objectContaining({ fromSupport: true, body: 'The refund was sent today.', authorName: 'Test User' })]);
    expect(pushes.slice(before)).toEqual([expect.objectContaining({ userIds: [claims(customer.accessToken).sub], title: 'Your support request is resolved' })]);

    const seen = supportTicketDetailSchema.parse((await http().get(`/api/v1/support-tickets/${listed.id}`).set(bearer(customer)).expect(200)).body);
    expect(seen.messages[0]).toEqual({ id: expect.any(String), fromSupport: true, body: 'The refund was sent today.', createdAt: expect.any(String) });
    expect(seen.messages[0]).not.toHaveProperty('authorName');

    const reopened = await http().post(`/api/v1/support-tickets/${listed.id}/replies`).set(bearer(customer)).send({ body: 'Still not in my account.' }).expect(200);
    expect(reopened.body.status).toBe('OPEN');
    expect(reopened.body.messages.map((m: { fromSupport: boolean }) => m.fromSupport)).toEqual([true, false]);

    await http().patch(`${path}/status`).set(bearer(superAdmin)).send({ status: 'CLOSED' }).expect(200);
    const closed = await http().post(`/api/v1/support-tickets/${listed.id}/replies`).set(bearer(customer)).send({ body: 'Hello?' }).expect(409);
    expect(closed.body.errorCode).toBe(ErrorCode.SUPPORT_TICKET_CLOSED);
    await http().post(`${path}/replies`).set(bearer(superAdmin)).send({ body: 'x' }).expect(409);

    const active = await http().get('/api/v1/admin/support-tickets').set(bearer(superAdmin)).expect(200);
    expect(active.body.items.map((t: { id: string }) => t.id)).not.toContain(listed.id);
    const closedList = await http().get('/api/v1/admin/support-tickets').query({ status: 'CLOSED' }).set(bearer(superAdmin)).expect(200);
    expect(closedList.body.items.map((t: { id: string }) => t.id)).toContain(listed.id);
    await http().get(`/api/v1/admin/support-tickets/${randomUUID()}`).set(bearer(superAdmin)).expect(404);
  });
});
