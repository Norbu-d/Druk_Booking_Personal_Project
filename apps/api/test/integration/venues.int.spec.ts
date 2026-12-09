import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AuthTokens, ownVenueSchema, publicVenueSchema, type UploadContentType, type VenueDocumentKind } from '@druk/shared';
import request from 'supertest';
import { MailService } from '../../src/modules/mail/mail.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { MemoryStorageService, StorageService } from '../../src/storage/storage.service';
import { IMAGE_SAMPLES } from '../fixtures/images';
import { claims, createTestApp, refresh, signUp, signUpSuperAdmin } from './helpers';

const venueInput = (name: string) => ({
  venueType: 'FUTSAL',
  name,
  location: 'Changlimithang, Thimphu',
  city: 'Thimphu',
  phone: '+97517123456',
  email: 'desk@venue.bt',
});

describe('venues (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let storage: MemoryStorageService;
  let mail: MailService;
  let admin: AuthTokens;
  const http = () => request(app.getHttpServer());
  const auth = (t: AuthTokens) => ({ Authorization: `Bearer ${t.accessToken}` });

  /** Upload-url -> "PUT" to storage -> confirm, as a client would. */
  async function addDocument(owner: AuthTokens, kind: VenueDocumentKind, type: UploadContentType = 'image/png') {
    const body = IMAGE_SAMPLES[type];
    const url = await http()
      .post('/api/v1/venues/mine/documents/upload-url')
      .set(auth(owner))
      .send({ kind, contentType: type, sizeBytes: body.length })
      .expect(200);
    storage.put(url.body.key, body, type);
    return http().post('/api/v1/venues/mine/documents').set(auth(owner)).send({ kind, key: url.body.key });
  }

  /** A signed-up owner with a submitted venue. */
  async function submittedVenue(email: string, name: string) {
    const owner = await signUp(app, email);
    const reg = await http().post('/api/v1/venues').set(auth(owner)).send(venueInput(name)).expect(201);
    await addDocument(owner, 'BUSINESS_LICENSE').then((r) => expect(r.status).toBe(201));
    await addDocument(owner, 'OWNER_ID', 'image/jpeg').then((r) => expect(r.status).toBe(201));
    await http().post('/api/v1/venues/mine/submit').set(auth(owner)).expect(200);
    return { owner, venueId: reg.body.id as string };
  }

  async function approvedVenue(email: string, name: string) {
    const { owner, venueId } = await submittedVenue(email, name);
    await http().patch(`/api/v1/admin/venues/${venueId}/approve`).set(auth(admin)).expect(200);
    return { owner: await refresh(app, owner), venueId };
  }

  const mailsTo = (to: string) => mail.outbox.filter((m) => m.to === to);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    storage = app.get(StorageService) as MemoryStorageService;
    mail = app.get(MailService);
    admin = await signUpSuperAdmin(app, 'root@venues.test');
  });

  afterAll(async () => {
    await app?.close();
  });

  it('register -> documents -> submit -> approve: owner becomes VENUE_ADMIN of that venue and it goes live', async () => {
    const owner = await signUp(app, 'pema@venues.test');
    const reg = await http().post('/api/v1/venues').set(auth(owner)).send(venueInput('Pema Futsal')).expect(201);
    const draft = ownVenueSchema.parse(reg.body);
    expect(draft).toMatchObject({ status: 'PENDING', submittedAt: null, commissionRateBps: 800, country: 'BT', currency: 'BTN' });

    // Not visible to the public while pending.
    await http().get(`/api/v1/venues/${draft.id}`).expect(404);

    await http().post('/api/v1/venues/mine/submit').set(auth(owner)).expect(409).expect((r) => {
      expect(r.body.errorCode).toBe('VENUE_DOCUMENTS_MISSING');
    });
    expect((await addDocument(owner, 'BUSINESS_LICENSE')).status).toBe(201);
    expect((await addDocument(owner, 'OWNER_ID', 'image/webp')).status).toBe(201);

    const submitted = await http().post('/api/v1/venues/mine/submit').set(auth(owner)).expect(200);
    expect(submitted.body.submittedAt).not.toBeNull();
    expect(mailsTo('root@venues.test').some((m) => m.template === 'venue-submitted' && m.venueName === 'Pema Futsal')).toBe(true);

    // Under review: no more edits.
    await http().patch('/api/v1/venues/mine').set(auth(owner)).send({ name: 'Changed' }).expect(409);

    const queue = await http().get('/api/v1/admin/venues').set(auth(admin)).expect(200);
    expect(queue.body.items.map((v: { id: string }) => v.id)).toContain(draft.id);

    const approved = await http().patch(`/api/v1/admin/venues/${draft.id}/approve`).set(auth(admin)).expect(200);
    expect(approved.body).toMatchObject({ status: 'APPROVED', owner: { email: 'pema@venues.test' } });
    expect(mailsTo('pema@venues.test').some((m) => m.template === 'venue-approved')).toBe(true);

    const after = await refresh(app, owner);
    expect(claims(after.accessToken)).toMatchObject({ role: 'VENUE_ADMIN', vid: draft.id });

    const pub = await http().get(`/api/v1/venues/${draft.id}`).expect(200);
    const publicVenue = publicVenueSchema.strict().parse(pub.body);
    expect(publicVenue.name).toBe('Pema Futsal');

    const audit = await prisma.auditLog.findMany({ where: { targetId: draft.id }, orderBy: { id: 'asc' }, select: { action: true } });
    expect(audit.map((a) => a.action)).toEqual(['venue.register', 'venue.submit', 'venue.approve']);

    // Approving twice is a state error, not a second approval.
    await http().patch(`/api/v1/admin/venues/${draft.id}/approve`).set(auth(admin)).expect(409);
  });

  it('one venue per account; admins cannot register', async () => {
    const owner = await signUp(app, 'dorji@venues.test');
    await http().post('/api/v1/venues').set(auth(owner)).send(venueInput('Dorji Cinema')).expect(201);
    const again = await http().post('/api/v1/venues').set(auth(owner)).send(venueInput('Second')).expect(409);
    expect(again.body.errorCode).toBe('VENUE_ALREADY_REGISTERED');
    await http().post('/api/v1/venues').set(auth(admin)).send(venueInput('Admin venue')).expect(403);
  });

  it('ignores status, commission and owner fields in the registration body', async () => {
    const owner = await signUp(app, 'sonam@venues.test');
    const other = await signUp(app, 'other@venues.test');
    const res = await http()
      .post('/api/v1/venues')
      .set(auth(owner))
      .send({ ...venueInput('Sneaky'), status: 'APPROVED', commissionRateBps: 0, adminUserId: claims(other.accessToken).sub })
      .expect(201);
    const row = await prisma.venue.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row).toMatchObject({ status: 'PENDING', commissionRateBps: 800, adminUserId: claims(owner.accessToken).sub });
  });

  it('confirm rejects foreign keys, missing uploads and files that are not really images', async () => {
    const a = await signUp(app, 'karma@venues.test');
    const b = await signUp(app, 'tashi@venues.test');
    await http().post('/api/v1/venues').set(auth(a)).send(venueInput('Karma Archery')).expect(201);
    await http().post('/api/v1/venues').set(auth(b)).send(venueInput('Tashi Archery')).expect(201);

    // B's upload key cannot be claimed by A.
    const bUrl = await http()
      .post('/api/v1/venues/mine/documents/upload-url')
      .set(auth(b))
      .send({ kind: 'OWNER_ID', contentType: 'image/png', sizeBytes: 16 })
      .expect(200);
    storage.put(bUrl.body.key, IMAGE_SAMPLES['image/png'], 'image/png');
    const stolen = await http().post('/api/v1/venues/mine/documents').set(auth(a)).send({ kind: 'OWNER_ID', key: bUrl.body.key }).expect(400);
    expect(stolen.body.errorCode).toBe('DOCUMENT_INVALID');

    // Confirm before uploading.
    const aUrl = await http()
      .post('/api/v1/venues/mine/documents/upload-url')
      .set(auth(a))
      .send({ kind: 'OWNER_ID', contentType: 'image/png', sizeBytes: 16 })
      .expect(200);
    await http().post('/api/v1/venues/mine/documents').set(auth(a)).send({ kind: 'OWNER_ID', key: aUrl.body.key }).expect(400);

    // A PDF uploaded with an image content type is rejected and removed.
    storage.put(aUrl.body.key, Buffer.from('%PDF-1.7 not an image'), 'image/png');
    await http().post('/api/v1/venues/mine/documents').set(auth(a)).send({ kind: 'OWNER_ID', key: aUrl.body.key }).expect(400);
    expect(storage.has(aUrl.body.key)).toBe(false);

    // Declared type is validated up front.
    await http()
      .post('/api/v1/venues/mine/documents/upload-url')
      .set(auth(a))
      .send({ kind: 'OWNER_ID', contentType: 'application/pdf', sizeBytes: 16 })
      .expect(400);
  });

  it('reject with reason -> owner edits and resubmits', async () => {
    const { owner, venueId } = await submittedVenue('ugyen@venues.test', 'Ugyen Hall');
    await http().patch(`/api/v1/admin/venues/${venueId}/reject`).set(auth(admin)).send({}).expect(400);
    const rejected = await http()
      .patch(`/api/v1/admin/venues/${venueId}/reject`)
      .set(auth(admin))
      .send({ reason: 'License photo is blurry' })
      .expect(200);
    expect(rejected.body).toMatchObject({ status: 'REJECTED', rejectionReason: 'License photo is blurry' });
    expect(mailsTo('ugyen@venues.test').some((m) => m.template === 'venue-rejected' && m.reason === 'License photo is blurry')).toBe(true);

    // Owner role unchanged.
    expect(claims((await refresh(app, owner)).accessToken).role).toBe('USER');

    const mine = await http().get('/api/v1/venues/mine').set(auth(owner)).expect(200);
    const license = mine.body.documents.find((d: { kind: string }) => d.kind === 'BUSINESS_LICENSE');
    await http().delete(`/api/v1/venues/mine/documents/${license.id}`).set(auth(owner)).expect(204);
    expect((await addDocument(owner, 'BUSINESS_LICENSE')).status).toBe(201);
    await http().patch('/api/v1/venues/mine').set(auth(owner)).send({ description: 'Main hall' }).expect(200);

    const resubmitted = await http().post('/api/v1/venues/mine/submit').set(auth(owner)).expect(200);
    expect(resubmitted.body).toMatchObject({ status: 'PENDING', rejectionReason: null, description: 'Main hall' });
  });

  it('suspend hides the venue; reinstate brings it back', async () => {
    const { venueId } = await approvedVenue('chimi@venues.test', 'Chimi Courts');
    await http().patch(`/api/v1/admin/venues/${venueId}/suspend`).set(auth(admin)).send({ reason: 'Repeated no-shows' }).expect(200);
    await http().get(`/api/v1/venues/${venueId}`).expect(404);
    const list = await http().get('/api/v1/venues?type=FUTSAL&city=thimphu&limit=50').expect(200);
    expect(list.body.items.map((v: { id: string }) => v.id)).not.toContain(venueId);

    await http().patch(`/api/v1/admin/venues/${venueId}/reinstate`).set(auth(admin)).expect(200);
    await http().get(`/api/v1/venues/${venueId}`).expect(200);
    const actions = await prisma.auditLog.findMany({ where: { targetId: venueId, action: { in: ['venue.suspend', 'venue.reinstate'] } } });
    expect(actions).toHaveLength(2);
  });

  it('venue isolation: a VENUE_ADMIN can update only the venue in their JWT', async () => {
    const a = await approvedVenue('nima@venues.test', 'Nima Futsal');
    const b = await approvedVenue('yeshi@venues.test', 'Yeshi Futsal');

    await http().patch(`/api/v1/venues/${a.venueId}`).set(auth(a.owner)).send({ phone: '+97517999999' }).expect(200);
    const denied = await http().patch(`/api/v1/venues/${b.venueId}`).set(auth(a.owner)).send({ phone: '+97517000000' }).expect(403);
    expect(denied.body.errorCode).toBe('FORBIDDEN');
    expect((await prisma.venue.findUniqueOrThrow({ where: { id: b.venueId } })).phone).toBe('+97517123456');

    // A plain user cannot either; a super admin can.
    const user = await signUp(app, 'customer@venues.test');
    await http().patch(`/api/v1/venues/${a.venueId}`).set(auth(user)).send({ phone: '+97517000000' }).expect(403);
    await http().patch(`/api/v1/venues/${b.venueId}`).set(auth(admin)).send({ description: 'Fixed by support' }).expect(200);
  });

  it('only super admins reach /admin/venues and document links', async () => {
    const { owner, venueId } = await submittedVenue('wangmo@venues.test', 'Wangmo Hall');
    await http().get('/api/v1/admin/venues').set(auth(owner)).expect(403);
    await http().patch(`/api/v1/admin/venues/${venueId}/approve`).set(auth(owner)).expect(403);
    await http().get('/api/v1/admin/venues').expect(401);

    const detail = await http().get(`/api/v1/admin/venues/${venueId}`).set(auth(admin)).expect(200);
    const docId = detail.body.documents[0].id;
    await http().get(`/api/v1/admin/venues/${venueId}/documents/${docId}/url`).set(auth(owner)).expect(403);
    const link = await http().get(`/api/v1/admin/venues/${venueId}/documents/${docId}/url`).set(auth(admin)).expect(200);
    expect(link.body.url).toMatch(/^https:\/\//);
    expect(await prisma.auditLog.count({ where: { targetId: venueId, action: 'venue.document.view' } })).toBe(1);
  });

  it('withdraw: drafts can be withdrawn (files deleted, can register again); approved venues cannot', async () => {
    const owner = await signUp(app, 'phurba@venues.test');
    await http().post('/api/v1/venues').set(auth(owner)).send(venueInput('Phurba Draft')).expect(201);
    expect((await addDocument(owner, 'PHOTO')).status).toBe(201);
    const key = (await prisma.venueDocument.findFirstOrThrow({ where: { venue: { name: 'Phurba Draft' } } })).s3Key;

    await http().delete('/api/v1/venues/mine').set(auth(owner)).expect(204);
    expect(storage.has(key)).toBe(false);
    await http().get('/api/v1/venues/mine').set(auth(owner)).expect(404);
    await http().post('/api/v1/venues').set(auth(owner)).send(venueInput('Phurba Again')).expect(201);

    const live = await approvedVenue('lhamo@venues.test', 'Lhamo Futsal');
    await http().delete('/api/v1/venues/mine').set(auth(live.owner)).expect(409);
  });

  it('public list paginates with a cursor', async () => {
    await approvedVenue('p1@venues.test', 'Paro Archery 1');
    await approvedVenue('p2@venues.test', 'Paro Archery 2');
    const first = await http().get('/api/v1/venues?limit=1').expect(200);
    expect(first.body.items).toHaveLength(1);
    expect(first.body.nextCursor).toBe(first.body.items[0].id);
    const second = await http().get(`/api/v1/venues?limit=1&cursor=${first.body.nextCursor}`).expect(200);
    expect(second.body.items[0].id).not.toBe(first.body.items[0].id);
    await http().get('/api/v1/venues?limit=999').expect(400);
  });
});
