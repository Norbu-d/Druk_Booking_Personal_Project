import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, adminUserSchema, ErrorCode, pageSchema } from '@druk/shared';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createTestApp, liveVenueAdmin, PASSWORD, signUp, signUpSuperAdmin } from './helpers';

describe('super admin users (integration)', () => {
  let app: NestExpressApplication;
  let superAdmin: AuthTokens;
  let otherSuper: AuthTokens;
  let customer: AuthTokens;
  let venue: { tokens: AuthTokens; venueId: string };
  const http = () => request(app.getHttpServer());
  const bearer = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const list = async (query: Record<string, string | number>) =>
    pageSchema(adminUserSchema).parse((await http().get('/api/v1/admin/users').query(query).set(bearer(superAdmin)).expect(200)).body);

  beforeAll(async () => {
    app = await createTestApp();
    superAdmin = await signUpSuperAdmin(app, 'root@users-admin.test');
    otherSuper = await signUpSuperAdmin(app, 'root2@users-admin.test');
    customer = await signUp(app, 'pema.wangmo@users-admin.test');
    await app.get(PrismaService).user.updateMany({ where: { email: 'pema.wangmo@users-admin.test' }, data: { fullName: 'Pema Wangmo', phone: '+97517112233' } });
    venue = await liveVenueAdmin(app, 'owner@users-admin.test', 'Admin Users Cinema');
  });

  afterAll(async () => {
    await app?.close();
  });

  it('finds accounts by name, email or phone and by role, for super admins only', async () => {
    expect((await list({ q: 'pema wang' })).items.map((u) => u.email)).toEqual(['pema.wangmo@users-admin.test']);
    expect((await list({ q: 'PEMA.WANGMO@USERS' })).items).toHaveLength(1);
    expect((await list({ q: '17112233' })).items[0]).toMatchObject({ fullName: 'Pema Wangmo', role: 'USER', suspendedAt: null, venueName: null });
    const admins = await list({ role: 'VENUE_ADMIN', q: 'users-admin.test' });
    expect(admins.items).toEqual([expect.objectContaining({ email: 'owner@users-admin.test', venueName: 'Admin Users Cinema' })]);

    const first = await list({ q: 'users-admin.test', limit: 2 });
    expect(first.items).toHaveLength(2);
    const second = await list({ q: 'users-admin.test', limit: 2, cursor: first.nextCursor! });
    expect(second.items.map((u) => u.id)).not.toContain(first.items[0]!.id);

    await http().get('/api/v1/admin/users').query({ q: 'x' }).set(bearer(superAdmin)).expect(400);
    await http().get('/api/v1/admin/users').set(bearer(venue.tokens)).expect(403);
    await http().get('/api/v1/admin/users').set(bearer(customer)).expect(403);
  });

  it('suspends an account: no sign-in, no refresh, until reactivated', async () => {
    const [target] = (await list({ q: 'pema.wangmo' })).items;
    const path = `/api/v1/admin/users/${target!.id}`;
    await http().post(`${path}/suspend`).set(bearer(superAdmin)).send({ reason: 'no' }).expect(400);
    await http().post(`${path}/suspend`).set(bearer(venue.tokens)).send({ reason: 'Fraudulent chargebacks' }).expect(403);

    const suspended = adminUserSchema.parse((await http().post(`${path}/suspend`).set(bearer(superAdmin)).send({ reason: 'Fraudulent chargebacks' }).expect(200)).body);
    expect(suspended.suspendedAt).not.toBeNull();
    const again = await http().post(`${path}/suspend`).set(bearer(superAdmin)).send({ reason: 'Fraudulent chargebacks' }).expect(409);
    expect(again.body.errorCode).toBe(ErrorCode.CONFLICT);

    await http().post('/api/v1/auth/refresh').send({ refreshToken: customer.refreshToken }).expect(401);
    const login = await http().post('/api/v1/auth/login').send({ email: 'pema.wangmo@users-admin.test', password: PASSWORD }).expect(403);
    expect(login.body.errorCode).toBe(ErrorCode.ACCOUNT_SUSPENDED);
    const wrong = await http().post('/api/v1/auth/login').send({ email: 'pema.wangmo@users-admin.test', password: 'not-the-password-1' }).expect(401);
    expect(wrong.body.errorCode).toBe(ErrorCode.INVALID_CREDENTIALS);

    const audit = await app.get(PrismaService).auditLog.findFirst({ where: { targetId: target!.id, action: 'user.suspend' } });
    expect(audit?.metadata).toEqual({ reason: 'Fraudulent chargebacks' });

    expect((await http().post(`${path}/reactivate`).set(bearer(superAdmin)).expect(200)).body.suspendedAt).toBeNull();
    await http().post(`${path}/reactivate`).set(bearer(superAdmin)).expect(409);
    await http().post('/api/v1/auth/login').send({ email: 'pema.wangmo@users-admin.test', password: PASSWORD }).expect(200);
  });

  it('never suspends a super admin or the acting account', async () => {
    const [other] = (await list({ q: 'root2@users-admin' })).items;
    const res = await http().post(`/api/v1/admin/users/${other!.id}/suspend`).set(bearer(superAdmin)).send({ reason: 'Testing protection' }).expect(403);
    expect(res.body.errorCode).toBe(ErrorCode.USER_PROTECTED);
    const [self] = (await list({ q: 'root@users-admin' })).items;
    await http().post(`/api/v1/admin/users/${self!.id}/suspend`).set(bearer(superAdmin)).send({ reason: 'Testing protection' }).expect(409);
    await http().post(`/api/v1/admin/users/${randomUUID()}/suspend`).set(bearer(superAdmin)).send({ reason: 'Testing protection' }).expect(404);
    await http().get('/api/v1/users/me').set(bearer(otherSuper)).expect(200);
  });
});
