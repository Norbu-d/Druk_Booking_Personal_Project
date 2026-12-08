import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { errorResponseSchema } from '@druk/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Public } from '../src/common/decorators/public.decorator';

/** Test-only route: the global ThrottlerGuard applies to every matched route not marked @SkipThrottle. */
@Controller('ping')
@Public() // routes are private by default since the auth guard landed
class PingController {
  @Get()
  ping(): { pong: true } {
    return { pong: true };
  }
}

describe('global rate limit (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule], controllers: [PingController] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('returns 429 RATE_LIMITED after 100 requests per minute', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 100; i++) await request(server).get('/api/v1/ping').expect(200);
    const res = await request(server).get('/api/v1/ping').expect(429);
    expect(errorResponseSchema.parse(res.body).errorCode).toBe('RATE_LIMITED');
  });

  it('never rate limits the health probe', async () => {
    for (let i = 0; i < 105; i++) await request(app.getHttpServer()).get('/api/v1/health').expect(200);
  });
});
