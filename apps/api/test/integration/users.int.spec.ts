import type { NestExpressApplication } from '@nestjs/platform-express';
import { publicUserSchema } from '@druk/shared';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp, PASSWORD, signUp } from './helpers';

describe('users/me (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('updates name and phone, and clears the phone', async () => {
    const { accessToken } = await signUp(app, 'jigme@example.bt');
    const updated = await http()
      .patch('/api/v1/users/me')
      .set(auth(accessToken))
      .send({ fullName: 'Jigme Wangchuk', phone: '+97517111111' })
      .expect(200);
    expect(publicUserSchema.parse(updated.body)).toMatchObject({ fullName: 'Jigme Wangchuk', phone: '+97517111111' });

    const cleared = await http().patch('/api/v1/users/me').set(auth(accessToken)).send({ phone: null }).expect(200);
    expect(cleared.body.phone).toBeNull();
  });

  it('cannot change email or role through PATCH', async () => {
    const { accessToken } = await signUp(app, 'kinley@example.bt');
    const res = await http()
      .patch('/api/v1/users/me')
      .set(auth(accessToken))
      .send({ fullName: 'Kinley', role: 'SUPER_ADMIN', email: 'admin@example.bt' })
      .expect(200);
    expect(res.body).toMatchObject({ role: 'USER', email: 'kinley@example.bt' });
  });

  it("rejects a phone already used by another account (409)", async () => {
    const a = await signUp(app, 'nima@example.bt');
    const b = await signUp(app, 'pelden@example.bt');
    await http().patch('/api/v1/users/me').set(auth(a.accessToken)).send({ phone: '+97517222222' }).expect(200);
    const res = await http().patch('/api/v1/users/me').set(auth(b.accessToken)).send({ phone: '+97517222222' }).expect(409);
    expect(res.body.errorCode).toBe('PHONE_IN_USE');
  });

  it('registers a push token and moves it when another account signs in on the device', async () => {
    const a = await signUp(app, 'chimi@example.bt');
    const b = await signUp(app, 'deki@example.bt');
    const token = { expoToken: 'ExponentPushToken[device-chimi-0001]', platform: 'ANDROID' };
    await http().post('/api/v1/users/me/push-token').set(auth(a.accessToken)).send(token).expect(204);
    await http().post('/api/v1/users/me/push-token').set(auth(b.accessToken)).send(token).expect(204);
    const row = await prisma.pushToken.findUniqueOrThrow({ where: { expoToken: token.expoToken } });
    expect(row.userId).toBe(b.user.id);

    // Signing out removes it, but only for the account that holds it.
    await http().delete('/api/v1/users/me/push-token').set(auth(a.accessToken)).send({ expoToken: token.expoToken }).expect(204);
    expect(await prisma.pushToken.count({ where: { expoToken: token.expoToken } })).toBe(1);
    await http().delete('/api/v1/users/me/push-token').set(auth(b.accessToken)).send({ expoToken: token.expoToken }).expect(204);
    expect(await prisma.pushToken.count({ where: { expoToken: token.expoToken } })).toBe(0);
    await http().delete('/api/v1/users/me/push-token').set(auth(b.accessToken)).send({ expoToken: 'not-a-token' }).expect(400);
  });

  it('deletes the account only with the right password, then ends all sessions', async () => {
    const session = await signUp(app, 'yeshi@example.bt');
    const wrong = await http().delete('/api/v1/users/me').set(auth(session.accessToken)).send({ password: 'nope-nope' }).expect(401);
    expect(wrong.body.errorCode).toBe('INVALID_CREDENTIALS');

    await http().delete('/api/v1/users/me').set(auth(session.accessToken)).send({ password: PASSWORD }).expect(204);
    await http().post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken }).expect(401);
    await http().post('/api/v1/auth/login').send({ email: 'yeshi@example.bt', password: PASSWORD }).expect(401);
    // The still-valid access token now hits a deleted account.
    await http().get('/api/v1/users/me').set(auth(session.accessToken)).expect(401);

    // The email is free again for a new account (partial unique index ignores soft-deleted rows).
    await signUp(app, 'yeshi@example.bt');
  });

  it('blocks a venue admin with a live venue from deleting their account', async () => {
    const owner = await signUp(app, 'venue-owner@example.bt');
    await prisma.user.update({ where: { id: owner.user.id }, data: { role: 'VENUE_ADMIN' } });
    await prisma.venue.create({
      data: {
        adminUserId: owner.user.id,
        venueType: 'FUTSAL',
        name: 'Changlimithang Futsal',
        location: 'Changlimithang',
        city: 'Thimphu',
        phone: '+97517333333',
        email: 'futsal@example.bt',
      },
    });
    const res = await http().delete('/api/v1/users/me').set(auth(owner.accessToken)).send({ password: PASSWORD }).expect(409);
    expect(res.body.errorCode).toBe('VENUE_ADMIN_HAS_VENUE');
  });
});
