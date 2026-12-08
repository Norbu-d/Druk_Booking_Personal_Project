import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { authTokensSchema, errorResponseSchema, publicUserSchema } from '@druk/shared';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { MailService } from '../../src/modules/mail/mail.service';
import { PrismaService } from '../../src/prisma/prisma.service';

const PASSWORD = 'correct-horse-battery';

describe('auth (integration: real Postgres + Redis)', () => {
  let app: NestExpressApplication;
  let mail: MailService;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  /** Pulls the token out of the newest mail of a template sent to an address. */
  const lastToken = (to: string, template: 'verify-email' | 'reset-password'): string => {
    const found = [...mail.outbox].reverse().find((m) => m.to === to && m.template === template);
    const token = found?.link && new URL(found.link.replace('drukbooking://', 'https://app/')).searchParams.get('token');
    if (!token) throw new Error(`no ${template} mail for ${to}`);
    return token;
  };

  const registerAndVerify = async (email: string) => {
    await http().post('/api/v1/auth/register').send({ fullName: 'Test User', email, password: PASSWORD }).expect(202);
    await http().post('/api/v1/auth/verify-email').send({ token: lastToken(email, 'verify-email') }).expect(204);
  };

  const login = async (email: string, password = PASSWORD) => {
    const res = await http().post('/api/v1/auth/login').send({ email, password }).expect(200);
    return authTokensSchema.parse(res.body);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    configureApp(app);
    await app.init();
    mail = app.get(MailService);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('register -> verify -> login -> /users/me, never exposing the password hash', async () => {
    const email = 'pema@example.bt';
    const res = await http()
      .post('/api/v1/auth/register')
      .send({ fullName: 'Pema Dorji', email: 'Pema@Example.BT', password: PASSWORD, role: 'SUPER_ADMIN' })
      .expect(202);
    expect(res.body.message).toMatch(/email/);

    // Unverified: right password still cannot sign in.
    const blocked = await http().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(403);
    expect(blocked.body.errorCode).toBe('EMAIL_NOT_VERIFIED');

    await http().post('/api/v1/auth/verify-email').send({ token: lastToken(email, 'verify-email') }).expect(204);
    const tokens = await login(email);
    expect(tokens.user.role).toBe('USER'); // role in the body was ignored
    expect(JSON.stringify(tokens)).not.toMatch(/password/i);

    const me = await http().get('/api/v1/users/me').set('Authorization', `Bearer ${tokens.accessToken}`).expect(200);
    expect(publicUserSchema.strict().parse(me.body).email).toBe(email);
  });

  it('does not reveal whether an email is registered', async () => {
    await registerAndVerify('karma@example.bt');
    const again = await http()
      .post('/api/v1/auth/register')
      .send({ fullName: 'Someone Else', email: 'karma@example.bt', password: PASSWORD })
      .expect(202);
    const fresh = await http()
      .post('/api/v1/auth/register')
      .send({ fullName: 'Someone New', email: 'new-person@example.bt', password: PASSWORD })
      .expect(202);
    expect(again.body).toEqual(fresh.body);
    expect(mail.outbox.some((m) => m.to === 'karma@example.bt' && m.template === 'account-exists')).toBe(true);

    const wrongPassword = await http().post('/api/v1/auth/login').send({ email: 'karma@example.bt', password: 'nope-nope' }).expect(401);
    const noAccount = await http().post('/api/v1/auth/login').send({ email: 'ghost@example.bt', password: 'nope-nope' }).expect(401);
    expect(wrongPassword.body.message).toBe(noAccount.body.message);
    expect(noAccount.body.errorCode).toBe('INVALID_CREDENTIALS');

    const forgotKnown = await http().post('/api/v1/auth/forgot-password').send({ email: 'karma@example.bt' }).expect(202);
    const forgotUnknown = await http().post('/api/v1/auth/forgot-password').send({ email: 'ghost@example.bt' }).expect(202);
    expect(forgotKnown.body).toEqual(forgotUnknown.body);
  });

  it('rotates refresh tokens and revokes the whole session on reuse', async () => {
    await registerAndVerify('tashi@example.bt');
    const first = await login('tashi@example.bt');

    const second = authTokensSchema.parse(
      (await http().post('/api/v1/auth/refresh').send({ refreshToken: first.refreshToken }).expect(200)).body,
    );
    expect(second.refreshToken).not.toBe(first.refreshToken);

    // Replaying the old token = theft signal: it fails AND the newer token in the same family dies too.
    const reuse = await http().post('/api/v1/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);
    expect(reuse.body.errorCode).toBe('INVALID_TOKEN');
    await http().post('/api/v1/auth/refresh').send({ refreshToken: second.refreshToken }).expect(401);

    // Other sessions of the same user are untouched.
    const other = await login('tashi@example.bt');
    await http().post('/api/v1/auth/refresh').send({ refreshToken: other.refreshToken }).expect(200);
  });

  it('logout ends the session', async () => {
    await registerAndVerify('sonam@example.bt');
    const tokens = await login('sonam@example.bt');
    await http().post('/api/v1/auth/logout').send({ refreshToken: tokens.refreshToken }).expect(204);
    await http().post('/api/v1/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(401);
  });

  it('password reset changes the password, ends all sessions, and the link works once', async () => {
    await registerAndVerify('dawa@example.bt');
    const session = await login('dawa@example.bt');

    await http().post('/api/v1/auth/forgot-password').send({ email: 'dawa@example.bt' }).expect(202);
    const token = lastToken('dawa@example.bt', 'reset-password');
    await http().post('/api/v1/auth/reset-password').send({ token, password: 'a-brand-new-passphrase' }).expect(204);

    await http().post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken }).expect(401);
    await http().post('/api/v1/auth/login').send({ email: 'dawa@example.bt', password: PASSWORD }).expect(401);
    await login('dawa@example.bt', 'a-brand-new-passphrase');

    const reused = await http().post('/api/v1/auth/reset-password').send({ token, password: 'another-passphrase-1' }).expect(400);
    expect(reused.body.errorCode).toBe('INVALID_TOKEN');
  });

  it('locks an account after 10 failed logins (per account, independent of IP limits)', async () => {
    await registerAndVerify('ugyen@example.bt');
    for (let i = 0; i < 10; i++) {
      await http().post('/api/v1/auth/login').send({ email: 'ugyen@example.bt', password: 'wrong-password' }).expect(401);
    }
    const locked = await http().post('/api/v1/auth/login').send({ email: 'ugyen@example.bt', password: PASSWORD }).expect(429);
    expect(locked.body.errorCode).toBe('RATE_LIMITED');
  });

  it('rejects weak passwords and malformed bodies with the standard error shape', async () => {
    const weak = await http()
      .post('/api/v1/auth/register')
      .send({ fullName: 'Weak Pass', email: 'weak@example.bt', password: 'password123' })
      .expect(400);
    expect(weak.body.errorCode).toBe('WEAK_PASSWORD');

    const bad = await http().post('/api/v1/auth/register').send({ email: 'not-an-email' }).expect(400);
    const body = errorResponseSchema.parse(bad.body);
    expect(body.errorCode).toBe('VALIDATION_FAILED');
    expect(body.details?.map((d) => d.path)).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('protects routes by default', async () => {
    await http().get('/api/v1/users/me').expect(401);
    const garbage = await http().get('/api/v1/users/me').set('Authorization', 'Bearer not.a.jwt').expect(401);
    expect(garbage.body.errorCode).toBe('UNAUTHENTICATED');
    await http().get('/api/v1/health').expect(200);
  });

  it('stores emails lowercased and never stores plain passwords', async () => {
    const row = await prisma.user.findFirstOrThrow({ where: { email: 'pema@example.bt' } });
    expect(row.passwordHash).toMatch(/^[$]argon2id[$]/);
  });
});
