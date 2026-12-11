import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';
import { runSeed, SAMPLE_CUSTOMERS } from '../../src/scripts/seed';
import { createTestApp, signUp } from './helpers';

describe('seed script (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const quiet = () => undefined;
  const base = { sampleData: false, production: false };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates a verified SUPER_ADMIN who can sign in and reach /admin/venues; rerun is a no-op', async () => {
    const opts = { ...base, superAdminEmail: 'Boss@Seed.Test', superAdminPassword: 'a-long-admin-passphrase' };
    await runSeed(prisma, opts, quiet);
    await runSeed(prisma, opts, quiet);
    expect(await prisma.user.count({ where: { email: 'boss@seed.test' } })).toBe(1);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'boss@seed.test', password: 'a-long-admin-passphrase' })
      .expect(200);
    await request(app.getHttpServer()).get('/api/v1/admin/venues').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
  });

  it('promotes an existing account without needing its password', async () => {
    await signUp(app, 'promote@seed.test');
    await runSeed(prisma, { ...base, superAdminEmail: 'promote@seed.test' }, quiet);
    expect((await prisma.user.findFirstOrThrow({ where: { email: 'promote@seed.test' } })).role).toBe('SUPER_ADMIN');
  });

  it('refuses weak passwords, a missing password, and sample data in production', async () => {
    await expect(runSeed(prisma, { ...base, superAdminEmail: 'new@seed.test' }, quiet)).rejects.toThrow(/PASSWORD/);
    await expect(runSeed(prisma, { ...base, superAdminEmail: 'new@seed.test', superAdminPassword: 'short-pass' }, quiet)).rejects.toThrow();
    await expect(runSeed(prisma, { sampleData: true, production: true }, quiet)).rejects.toThrow(/production/);
  });

  it('sample data: approved venues visible publicly, idempotent', async () => {
    await runSeed(prisma, { ...base, sampleData: true }, quiet);
    await runSeed(prisma, { ...base, sampleData: true }, quiet);
    expect(await prisma.venue.count({ where: { name: { startsWith: 'Sample ' } } })).toBe(3);
    const res = await request(app.getHttpServer()).get('/api/v1/venues?limit=100').expect(200);
    expect(res.body.items.map((v: { name: string }) => v.name)).toContain('Sample Futsal Arena');

    // Schedules and customers for app development and the k6 contention script, also created once.
    const hall = await prisma.resource.findFirstOrThrow({ where: { name: 'Hall 1', venue: { name: 'Sample Cinema Thimphu' } } });
    expect(await prisma.schedule.count({ where: { resourceId: hall.id } })).toBe(3);
    const court = await prisma.resource.findFirstOrThrow({ where: { name: 'Court 1', venue: { name: 'Sample Futsal Arena' } } });
    expect(await prisma.schedule.count({ where: { resourceId: court.id } })).toBe(32);
    const show = await prisma.schedule.findFirstOrThrow({ where: { resourceId: hall.id }, include: { seats: true } });
    expect(show.seats).toHaveLength(58);
    expect(await prisma.user.count({ where: { email: { endsWith: '@sample.invalid' }, role: 'USER', isVerified: true } })).toBe(SAMPLE_CUSTOMERS);
    await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: 'customer1@sample.invalid', password: 'sample-owner-password' }).expect(200);
  });
});
