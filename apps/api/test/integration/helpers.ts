import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { type AuthTokens, authTokensSchema } from '@druk/shared';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { MailService } from '../../src/modules/mail/mail.service';
import { PrismaService } from '../../src/prisma/prisma.service';

export const PASSWORD = 'correct-horse-battery';

/** Boots the real app (all modules, guards, filters) against the Testcontainers DB and Redis. */
export async function createTestApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true, rawBody: true });
  configureApp(app);
  await app.init();
  return app;
}

/** Registers, verifies via the captured email link, logs in, and returns the tokens. */
export async function signUp(app: NestExpressApplication, email: string, password = PASSWORD): Promise<AuthTokens> {
  const http = () => request(app.getHttpServer());
  await http().post('/api/v1/auth/register').send({ fullName: 'Test User', email, password }).expect(202);
  const mail = [...app.get(MailService).outbox].reverse().find((m) => m.to === email && m.template === 'verify-email');
  const token = mail?.link && new URL(mail.link).searchParams.get('token');
  if (!token) throw new Error(`no verify-email mail for ${email}`);
  await http().post('/api/v1/auth/verify-email').send({ token }).expect(204);
  const res = await http().post('/api/v1/auth/login').send({ email, password }).expect(200);
  return authTokensSchema.parse(res.body);
}

/** A SUPER_ADMIN account (promoted directly in the DB, as the seed script will do), signed in. */
export async function signUpSuperAdmin(app: NestExpressApplication, email: string): Promise<AuthTokens> {
  await signUp(app, email);
  await app.get(PrismaService).user.updateMany({ where: { email }, data: { role: 'SUPER_ADMIN' } });
  const res = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(200);
  return authTokensSchema.parse(res.body);
}

/** Rotates the refresh token: picks up role and venueId changes. */
export async function refresh(app: NestExpressApplication, tokens: AuthTokens): Promise<AuthTokens> {
  const res = await request(app.getHttpServer()).post('/api/v1/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(200);
  return authTokensSchema.parse(res.body);
}

/** Reads (without verifying) the access token's claims. */
export function claims(accessToken: string): { sub: string; role: string; vid: string | null } {
  return JSON.parse(Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString('utf8'));
}

/** An APPROVED venue whose owner is signed in as its VENUE_ADMIN (token carries vid). Built directly in the DB. */
export async function liveVenueAdmin(
  app: NestExpressApplication,
  email: string,
  name: string,
  venueType: 'CINEMA' | 'FUTSAL' = 'CINEMA',
): Promise<{ tokens: AuthTokens; venueId: string }> {
  const owner = await signUp(app, email);
  const prisma = app.get(PrismaService);
  const venue = await prisma.venue.create({
    data: {
      adminUserId: owner.user.id,
      venueType,
      name,
      location: 'Norzin Lam',
      city: 'Thimphu',
      phone: '+97517000000',
      email,
      status: 'APPROVED',
      submittedAt: new Date(),
      approvedAt: new Date(),
    },
    select: { id: true },
  });
  await prisma.user.update({ where: { id: owner.user.id }, data: { role: 'VENUE_ADMIN' } });
  const res = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(200);
  return { tokens: authTokensSchema.parse(res.body), venueId: venue.id };
}
