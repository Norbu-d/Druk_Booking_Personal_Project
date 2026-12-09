import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, notificationSchema } from '@druk/shared';
import request from 'supertest';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { MemoryStorageService, StorageService } from '../../src/storage/storage.service';
import { IMAGE_SAMPLES } from '../fixtures/images';
import { claims, createTestApp, signUp, signUpSuperAdmin } from './helpers';

describe('notifications (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let notifications: NotificationsService;
  const http = () => request(app.getHttpServer());
  const auth = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });
  const userId = (t: AuthTokens) => claims(t.accessToken).sub;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    notifications = app.get(NotificationsService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('inbox: list newest first, unread count, mark some then all as read', async () => {
    const me = await signUp(app, 'inbox@notif.test');
    for (const n of [1, 2, 3]) {
      await notifications.notify([userId(me)], { type: 'SYSTEM', title: `Hello ${n}`, body: 'Body', data: { screen: 'home' } });
    }
    const list = await http().get('/api/v1/users/me/notifications?limit=2').set(auth(me)).expect(200);
    expect(list.body.items.map((n: { title: string }) => n.title)).toEqual(['Hello 3', 'Hello 2']);
    expect(notificationSchema.parse(list.body.items[0]).data).toEqual({ screen: 'home' });
    expect(list.body.nextCursor).not.toBeNull();

    await http().get('/api/v1/users/me/notifications/unread-count').set(auth(me)).expect(200, { unread: 3 });
    await http().patch('/api/v1/users/me/notifications/read').set(auth(me)).send({ ids: [list.body.items[0].id] }).expect(200, { updated: 1 });
    const unread = await http().get('/api/v1/users/me/notifications?unreadOnly=true').set(auth(me)).expect(200);
    expect(unread.body.items).toHaveLength(2);

    await http().patch('/api/v1/users/me/notifications/read').set(auth(me)).send({ all: true }).expect(200, { updated: 2 });
    await http().get('/api/v1/users/me/notifications/unread-count').set(auth(me)).expect(200, { unread: 0 });
    await http().patch('/api/v1/users/me/notifications/read').set(auth(me)).send({}).expect(400);
  });

  it("cannot read or mark another user's notifications", async () => {
    const a = await signUp(app, 'owner-a@notif.test');
    const b = await signUp(app, 'owner-b@notif.test');
    await notifications.notify([userId(a)], { type: 'SYSTEM', title: 'For A only', body: 'Private' });
    const aId = (await prisma.notification.findFirstOrThrow({ where: { userId: userId(a) } })).id;

    const bList = await http().get('/api/v1/users/me/notifications').set(auth(b)).expect(200);
    expect(bList.body.items).toHaveLength(0);
    await http().patch('/api/v1/users/me/notifications/read').set(auth(b)).send({ ids: [aId] }).expect(200, { updated: 0 });
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: aId } })).isRead).toBe(false);
  });

  it('preferences: optional types can be switched off; transactional ones cannot', async () => {
    const me = await signUp(app, 'prefs@notif.test');
    const initial = await http().get('/api/v1/users/me/notification-preferences').set(auth(me)).expect(200);
    expect(initial.body.every((p: { enabled: boolean }) => p.enabled)).toBe(true);

    const updated = await http()
      .patch('/api/v1/users/me/notification-preferences')
      .set(auth(me))
      .send({ preferences: [{ type: 'PROMOTION', enabled: false }] })
      .expect(200);
    expect(updated.body).toContainEqual({ type: 'PROMOTION', enabled: false });
    await http()
      .patch('/api/v1/users/me/notification-preferences')
      .set(auth(me))
      .send({ preferences: [{ type: 'SYSTEM', enabled: false }] })
      .expect(400);

    const before = notifications.pushOutbox.length;
    await notifications.notify([userId(me)], { type: 'PROMOTION', title: 'Deal', body: '50% off' });
    await notifications.notify([userId(me)], { type: 'BOOKING_CONFIRMED', title: 'Booked', body: 'See you' });
    const rows = await prisma.notification.findMany({ where: { userId: userId(me) }, select: { type: true } });
    expect(rows.map((r) => r.type)).toEqual(['BOOKING_CONFIRMED']);
    expect(notifications.pushOutbox.slice(before).map((j) => j.title)).toEqual(['Booked']);
  });

  it('venue decisions notify the owner in-app and by push', async () => {
    const admin = await signUpSuperAdmin(app, 'root@notif.test');
    const owner = await signUp(app, 'venue-owner@notif.test');
    const storage = app.get(StorageService) as MemoryStorageService;
    const reg = await http()
      .post('/api/v1/venues')
      .set(auth(owner))
      .send({ venueType: 'CINEMA', name: 'Notif Cinema', location: 'Main street', city: 'Thimphu', phone: '+97517123456', email: 'c@x.bt' })
      .expect(201);
    for (const kind of ['BUSINESS_LICENSE', 'OWNER_ID']) {
      const url = await http()
        .post('/api/v1/venues/mine/documents/upload-url')
        .set(auth(owner))
        .send({ kind, contentType: 'image/png', sizeBytes: 16 })
        .expect(200);
      storage.put(url.body.key, IMAGE_SAMPLES['image/png'], 'image/png');
      await http().post('/api/v1/venues/mine/documents').set(auth(owner)).send({ kind, key: url.body.key }).expect(201);
    }
    await http().post('/api/v1/venues/mine/submit').set(auth(owner)).expect(200);

    const before = notifications.pushOutbox.length;
    await http().patch(`/api/v1/admin/venues/${reg.body.id}/approve`).set(auth(admin)).expect(200);

    const inbox = await http().get('/api/v1/users/me/notifications').set(auth(owner)).expect(200);
    expect(inbox.body.items[0]).toMatchObject({ type: 'SYSTEM', title: 'Your venue is approved', data: { screen: 'my-venue', venueId: reg.body.id } });
    expect(notifications.pushOutbox.slice(before)).toEqual([
      expect.objectContaining({ userIds: [userId(owner)], title: 'Your venue is approved', data: expect.objectContaining({ type: 'SYSTEM' }) }),
    ]);
  });

  it('deleted accounts get nothing', async () => {
    const me = await signUp(app, 'gone@notif.test');
    await prisma.user.update({ where: { id: userId(me) }, data: { deletedAt: new Date() } });
    await notifications.notify([userId(me)], { type: 'SYSTEM', title: 'Hi', body: 'x' });
    expect(await prisma.notification.count({ where: { userId: userId(me) } })).toBe(0);
  });
});
