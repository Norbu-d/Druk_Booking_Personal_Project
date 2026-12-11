import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, SEAT_SOCKET, type SeatUpdate } from '@druk/shared';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { createTestApp, liveVenueAdmin, signUp } from './helpers';

const DAY = 86_400_000;

describe('realtime seat map (integration)', () => {
  let app: NestExpressApplication;
  let url: string;
  let admin: { tokens: AuthTokens; venueId: string };
  let customer: AuthTokens;
  const sockets: Socket[] = [];
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}${SEAT_SOCKET.namespace}`;
    admin = await liveVenueAdmin(app, 'owner@rt.test', 'Realtime Cinema');
    customer = await signUp(app, 'fan@rt.test');
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await app?.close();
  });

  async function showtime(day: number): Promise<{ id: string; seatId: string }> {
    const hall = await http()
      .post(`/api/v1/venues/${admin.venueId}/resources`)
      .set(bearer(admin.tokens))
      .send({ name: `Hall ${day}`, seatLayout: { rows: [{ label: 'A', seats: 2 }] } })
      .expect(201);
    const start = Date.now() + day * DAY;
    const s = await http()
      .post(`/api/v1/venues/${admin.venueId}/schedules`)
      .set(bearer(admin.tokens))
      .send({ resourceId: hall.body.id, title: 'Live', startTime: new Date(start).toISOString(), endTime: new Date(start + 7_200_000).toISOString(), price: 100 })
      .expect(201);
    const detail = await http().get(`/api/v1/schedules/${s.body.id}`).expect(200);
    return { id: s.body.id, seatId: detail.body.seats[0].id };
  }

  async function connect(): Promise<Socket> {
    const socket = io(url, { transports: ['websocket'], forceNew: true });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    return socket;
  }

  const nextUpdate = (socket: Socket) =>
    new Promise<SeatUpdate>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no seat update within 5 s')), 5_000);
      socket.once(SEAT_SOCKET.update, (u: SeatUpdate) => {
        clearTimeout(timer);
        resolve(u);
      });
    });

  it('pushes LOCKED on hold and AVAILABLE on cancel to sockets in the schedule room', async () => {
    const show = await showtime(5);
    const socket = await connect();
    expect(await socket.emitWithAck(SEAT_SOCKET.join, { scheduleId: show.id })).toEqual({ ok: true });

    const locked = nextUpdate(socket);
    const held = await http()
      .post('/api/v1/bookings')
      .set(bearer(customer))
      .set('Idempotency-Key', randomUUID())
      .send({ scheduleId: show.id, seatIds: [show.seatId] })
      .expect(201);
    expect(await locked).toEqual({ scheduleId: show.id, seats: [{ seatId: show.seatId, state: 'LOCKED' }] });

    const freed = nextUpdate(socket);
    await http().post(`/api/v1/bookings/${held.body.id}/cancel`).set(bearer(customer)).set('Idempotency-Key', randomUUID()).expect(200);
    expect(await freed).toEqual({ scheduleId: show.id, seats: [{ seatId: show.seatId, state: 'AVAILABLE' }] });
  });

  it('sends a socket only the schedule it joined last, and rejects bad joins', async () => {
    const first = await showtime(6);
    const second = await showtime(7);
    const socket = await connect();
    expect(await socket.emitWithAck(SEAT_SOCKET.join, { scheduleId: 'not-a-uuid' })).toEqual({ ok: false });
    await socket.emitWithAck(SEAT_SOCKET.join, { scheduleId: first.id });
    await socket.emitWithAck(SEAT_SOCKET.join, { scheduleId: second.id }); // switching screens leaves the first room

    const seen: SeatUpdate[] = [];
    socket.on(SEAT_SOCKET.update, (u: SeatUpdate) => seen.push(u));
    const update = nextUpdate(socket);
    for (const s of [first, second]) {
      await http()
        .post('/api/v1/bookings')
        .set(bearer(customer))
        .set('Idempotency-Key', randomUUID())
        .send({ scheduleId: s.id, seatIds: [s.seatId] })
        .expect(201);
    }
    expect((await update).scheduleId).toBe(second.id);
    await new Promise((r) => setTimeout(r, 200));
    expect(seen.map((u) => u.scheduleId)).toEqual([second.id]);
  });
});
