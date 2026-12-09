import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { type AuthTokens, authTokensSchema } from '@druk/shared';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { MailService } from '../../src/modules/mail/mail.service';

export const PASSWORD = 'correct-horse-battery';

/** Boots the real app (all modules, guards, filters) against the Testcontainers DB and Redis. */
export async function createTestApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
  configureApp(app);
  await app.init();
  return app;
}

/** Registers, verifies via the captured email link, logs in, and returns the tokens. */
export async function signUp(app: NestExpressApplication, email: string, password = PASSWORD): Promise<AuthTokens> {
  const http = () => request(app.getHttpServer());
  await http().post('/api/v1/auth/register').send({ fullName: 'Test User', email, password }).expect(202);
  const mail = [...app.get(MailService).outbox].reverse().find((m) => m.to === email && m.template === 'verify-email');
  const token = mail?.link && new URL(mail.link.replace('drukbooking://', 'https://app/')).searchParams.get('token');
  if (!token) throw new Error(`no verify-email mail for ${email}`);
  await http().post('/api/v1/auth/verify-email').send({ token }).expect(204);
  const res = await http().post('/api/v1/auth/login').send({ email, password }).expect(200);
  return authTokensSchema.parse(res.body);
}
