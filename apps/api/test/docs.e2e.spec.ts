import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('API docs (e2e, non-production)', () => {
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

  it('serves Swagger UI and its assets under the security headers', async () => {
    const page = await request(app.getHttpServer()).get('/api/docs').redirects(1).expect(200);
    expect(page.text).toContain('swagger-ui');
    // Helmet's CSP blocks inline scripts: the UI must load its init script as a file.
    const init = page.text.match(/src="([^"]*swagger-ui-init\.js)"/)?.[1];
    expect(init).toBeDefined();
    await request(app.getHttpServer()).get(`/api/docs/${init!.replace(/^\.?\/?/, '')}`).expect(200);
  });

  it('serves the JSON document with bearer auth and public routes marked', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs/openapi.json').expect(200);
    expect(res.body.components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(res.body.paths['/api/v1/health'].get.security).toEqual([]);
    expect(res.body.paths['/api/v1/users/me'].get.security).toBeUndefined();
  });
});
