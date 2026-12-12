import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, ErrorCode, movieDetailSchema, movieSchema, nowShowingSchema, scheduleSchema } from '@druk/shared';
import request from 'supertest';
import { z } from 'zod';
import { createTestApp, liveVenueAdmin, signUp } from './helpers';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const POSTER = 'https://img.example/chang.jpg';

describe('movies (integration)', () => {
  let app: NestExpressApplication;
  let venue: { tokens: AuthTokens; venueId: string };
  let customer: AuthTokens;
  let hall: string;
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const base = () => `/api/v1/venues/${venue.venueId}`;
  const addMovie = async (body: Record<string, unknown>) => movieSchema.parse((await http().post(`${base()}/movies`).set(bearer(venue.tokens)).send(body).expect(201)).body);
  const addShow = (body: Record<string, unknown>, inDays: number) => {
    const start = Date.now() + inDays * DAY;
    return http()
      .post(`${base()}/schedules`)
      .set(bearer(venue.tokens))
      .send({ resourceId: hall, startTime: new Date(start).toISOString(), endTime: new Date(start + 2 * HOUR).toISOString(), price: 25_000, ...body });
  };
  const nowShowing = async (query = '') => z.object({ items: z.array(nowShowingSchema) }).parse((await http().get(`/api/v1/movies${query}`).expect(200)).body).items;

  beforeAll(async () => {
    app = await createTestApp();
    venue = await liveVenueAdmin(app, 'owner@movies.test', 'Movies Cinema');
    customer = await signUp(app, 'customer@movies.test');
    hall = (await http().post(`${base()}/resources`).set(bearer(venue.tokens)).send({ name: 'Hall', seatLayout: { rows: [{ label: 'A', seats: 4 }] } }).expect(201)).body.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('copies a saved film onto showtimes and lists it as now showing', async () => {
    const film = await addMovie({ title: 'Chang Khorlo', synopsis: 'A wheel of fate.', posterUrl: POSTER, runtimeMinutes: 135, rating: 'PG', language: 'Dzongkha' });
    expect(film).toMatchObject({ title: 'Chang Khorlo', runtimeMinutes: 135, archivedAt: null, upcomingShows: 0 });

    const show = scheduleSchema.parse((await addShow({ movieId: film.id, title: 'ignored' }, 3).expect(201)).body);
    expect(show).toMatchObject({ movieId: film.id, title: 'Chang Khorlo', description: 'A wheel of fate.', posterUrl: POSTER });
    await addShow({ movieId: film.id }, 4).expect(201);

    const listed = (await nowShowing()).find((m) => m.id === film.id);
    expect(listed).toMatchObject({ title: 'Chang Khorlo', venueName: 'Movies Cinema', venueTimezone: 'Asia/Thimphu', nextShow: show.startTime });
    expect(await nowShowing('?city=Nowhere')).toEqual([]);

    const detail = movieDetailSchema.parse((await http().get(`/api/v1/movies/${film.id}`).expect(200)).body);
    expect(detail.schedules.map((s) => s.id)[0]).toBe(show.id);
    expect(detail.schedules).toHaveLength(2);
    expect(detail.venueTimezone).toBe('Asia/Thimphu');

    const catalogue = (await http().get(`${base()}/movies`).set(bearer(venue.tokens)).expect(200)).body.items;
    expect(catalogue.find((m: { id: string }) => m.id === film.id)).toMatchObject({ upcomingShows: 2 });
  });

  it('edits flow to showtimes that have not started; archived films leave the picker but keep their shows', async () => {
    const film = await addMovie({ title: 'Draft title', runtimeMinutes: 100 });
    const show = (await addShow({ movieId: film.id }, 5).expect(201)).body.id;

    const edited = movieSchema.parse((await http().patch(`${base()}/movies/${film.id}`).set(bearer(venue.tokens)).send({ title: 'Final title', posterUrl: POSTER }).expect(200)).body);
    expect(edited).toMatchObject({ title: 'Final title', posterUrl: POSTER });
    expect((await http().get(`/api/v1/schedules/${show}`).expect(200)).body).toMatchObject({ title: 'Final title', posterUrl: POSTER });

    const archived = await http().post(`${base()}/movies/${film.id}/archive`).set(bearer(venue.tokens)).expect(200);
    expect(archived.body.archivedAt).not.toBeNull();
    const refused = await addShow({ movieId: film.id }, 6).expect(409);
    expect(refused.body.errorCode).toBe(ErrorCode.MOVIE_ARCHIVED);
    await http().get(`/api/v1/movies/${film.id}`).expect(200); // still has a show

    await http().post(`${base()}/movies/${film.id}/restore`).set(bearer(venue.tokens)).expect(200);
    await addShow({ movieId: film.id }, 6).expect(201);
  });

  it('validates input and who may send it', async () => {
    await http().post(`${base()}/movies`).set(bearer(venue.tokens)).send({ title: 'No runtime' }).expect(400);
    await http().post(`${base()}/movies`).set(bearer(venue.tokens)).send({ title: 'Bad poster', runtimeMinutes: 90, posterUrl: 'http://insecure.example/p.jpg' }).expect(400);
    await http().patch(`${base()}/movies/${randomUUID()}`).set(bearer(venue.tokens)).send({}).expect(400);
    await http().patch(`${base()}/movies/${randomUUID()}`).set(bearer(venue.tokens)).send({ title: 'Ghost' }).expect(404);
    await http().post(`${base()}/movies`).set(bearer(customer)).send({ title: 'Nope', runtimeMinutes: 90 }).expect(403);
    await addShow({}, 7).expect(400); // neither title nor movie
    expect((await addShow({ movieId: randomUUID() }, 7).expect(404)).body.errorCode).toBe(ErrorCode.MOVIE_NOT_FOUND);
    await http().get(`/api/v1/movies/${randomUUID()}`).expect(404);
  });
});
