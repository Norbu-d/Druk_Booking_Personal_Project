import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { errorResponseSchema, healthResponseSchema } from '@druk/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

const ALLOWED_ORIGIN = 'http://localhost:5173'; // set in test/setup-env.ts

describe('HTTP foundation (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/v1/health returns 200 and the shared health shape', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(healthResponseSchema.parse(res.body).status).toBe('ok');
  });

  it('unknown routes return the standard error body with the request id', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/nope').set('X-Request-Id', 'test-req-1').expect(404);
    expect(errorResponseSchema.parse(res.body)).toMatchObject({ errorCode: 'NOT_FOUND', requestId: 'test-req-1' });
    expect(res.headers['x-request-id']).toBe('test-req-1');
  });

  it('replaces unsafe incoming request ids', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').set('X-Request-Id', 'has spaces {"json":1} ' + 'x'.repeat(80));
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sets security headers via Helmet', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows whitelisted CORS origins only', async () => {
    const ok = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', ALLOWED_ORIGIN);
    expect(ok.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    const evil = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });
});
