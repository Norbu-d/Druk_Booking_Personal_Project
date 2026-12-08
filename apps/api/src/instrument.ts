// Must be the first import in main.ts so Sentry can instrument modules as they load.
import * as Sentry from '@sentry/nestjs';

const dsn = process.env.SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: 0.1,
    // Privacy: no user info, cookies, bodies (passwords, payment data) or auth headers leave the server.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      httpHeaders: { request: { deny: ['authorization', 'cookie', 'idempotency-key'] }, response: { deny: ['set-cookie'] } },
      urlQueryParams: { deny: ['token', 'code', 'email'] },
    },
  });
}
