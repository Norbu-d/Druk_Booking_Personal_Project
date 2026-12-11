import type { NestExpressApplication } from '@nestjs/platform-express';
import { ErrorCode, publicUserSchema, WEB_SESSION } from '@druk/shared';
import request from 'supertest';
import { createTestApp, PASSWORD, signUp } from './helpers';

/** One browser's cookie jar: name -> value, plus the raw Set-Cookie lines of the last response. */
type Jar = Map<string, string>;

function setCookies(res: request.Response): string[] {
  const raw = res.headers['set-cookie'] as unknown;
  return Array.isArray(raw) ? (raw as string[]) : typeof raw === 'string' ? [raw] : [];
}

function absorb(jar: Jar, res: request.Response): void {
  for (const line of setCookies(res)) {
    const [pair = ''] = line.split(';');
    const eq = pair.indexOf('=');
    const name = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    if (value === '' || /Expires=Thu, 01 Jan 1970/i.test(line)) jar.delete(name);
    else jar.set(name, value);
  }
}

const cookieHeader = (jar: Jar, names: string[]) =>
  names
    .filter((n) => jar.has(n))
    .map((n) => `${n}=${jar.get(n)}`)
    .join('; ');

/** What the browser would send to a path under /api/v1 (not the refresh path). */
const apiCookies = (jar: Jar) => cookieHeader(jar, [WEB_SESSION.accessCookie, WEB_SESSION.csrfCookie]);
/** What the browser would send to /api/v1/auth/web/* (the refresh cookie is scoped there). */
const authCookies = (jar: Jar) => cookieHeader(jar, [WEB_SESSION.accessCookie, WEB_SESSION.csrfCookie, WEB_SESSION.refreshCookie]);

describe('admin web session (integration)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function webLogin(email: string): Promise<{ jar: Jar; res: request.Response }> {
    await signUp(app, email);
    const res = await http().post('/api/v1/auth/web/login').send({ email, password: PASSWORD }).expect(200);
    const jar: Jar = new Map();
    absorb(jar, res);
    return { jar, res };
  }

  it('logs in with cookies only: no token in the body, hardened attributes', async () => {
    const { jar, res } = await webLogin('pema@web.test');
    expect(publicUserSchema.parse(res.body).email).toBe('pema@web.test');
    expect(JSON.stringify(res.body)).not.toMatch(/accessToken|refreshToken/);

    const lines = setCookies(res);
    const line = (name: string) => lines.find((l) => l.startsWith(`${name}=`)) ?? '';
    for (const name of [WEB_SESSION.accessCookie, WEB_SESSION.refreshCookie, WEB_SESSION.csrfCookie]) {
      expect(line(name)).toMatch(/; Secure/);
      expect(line(name)).toMatch(/; SameSite=Strict/);
    }
    expect(line(WEB_SESSION.accessCookie)).toMatch(/; HttpOnly/);
    expect(line(WEB_SESSION.accessCookie)).toMatch(/; Path=\/(;|$)/);
    expect(line(WEB_SESSION.refreshCookie)).toMatch(/; HttpOnly/);
    expect(line(WEB_SESSION.refreshCookie)).toContain(`; Path=${WEB_SESSION.refreshCookiePath}`);
    expect(line(WEB_SESSION.csrfCookie)).not.toMatch(/HttpOnly/);
    expect(jar.get(WEB_SESSION.csrfCookie)?.length).toBeGreaterThanOrEqual(40);
  });

  it('reads with the cookie alone, but writes need the CSRF header', async () => {
    const { jar } = await webLogin('karma@web.test');
    const me = await http().get('/api/v1/users/me').set('Cookie', apiCookies(jar)).expect(200);
    expect(me.body.email).toBe('karma@web.test');

    const noCsrf = await http().patch('/api/v1/users/me').set('Cookie', apiCookies(jar)).send({ fullName: 'Karma D' }).expect(403);
    expect(noCsrf.body.errorCode).toBe(ErrorCode.CSRF_INVALID);
    await http()
      .patch('/api/v1/users/me')
      .set('Cookie', apiCookies(jar))
      .set(WEB_SESSION.csrfHeader, 'x'.repeat(43))
      .send({ fullName: 'Karma D' })
      .expect(403);

    const ok = await http()
      .patch('/api/v1/users/me')
      .set('Cookie', apiCookies(jar))
      .set(WEB_SESSION.csrfHeader, jar.get(WEB_SESSION.csrfCookie) ?? '')
      .send({ fullName: 'Karma D' })
      .expect(200);
    expect(ok.body.fullName).toBe('Karma D');
  });

  it('keeps Bearer clients (mobile) free of CSRF', async () => {
    const { accessToken } = await signUp(app, 'dawa@web.test');
    await http().patch('/api/v1/users/me').set('Authorization', `Bearer ${accessToken}`).send({ fullName: 'Dawa T' }).expect(200);
  });

  it('rejects requests with no session', async () => {
    const res = await http().get('/api/v1/users/me').expect(401);
    expect(res.body.errorCode).toBe(ErrorCode.UNAUTHENTICATED);
  });

  it('refreshes by rotating cookies; a reused refresh cookie is refused and cleared', async () => {
    const { jar } = await webLogin('sonam@web.test');
    const old = new Map(jar);

    await http().post('/api/v1/auth/web/refresh').set('Cookie', authCookies(jar)).expect(403); // no CSRF header

    const res = await http()
      .post('/api/v1/auth/web/refresh')
      .set('Cookie', authCookies(jar))
      .set(WEB_SESSION.csrfHeader, jar.get(WEB_SESSION.csrfCookie) ?? '')
      .expect(200);
    expect(res.body.email).toBe('sonam@web.test');
    absorb(jar, res);
    expect(jar.get(WEB_SESSION.refreshCookie)).not.toBe(old.get(WEB_SESSION.refreshCookie));
    expect(jar.get(WEB_SESSION.csrfCookie)).not.toBe(old.get(WEB_SESSION.csrfCookie));
    await http().get('/api/v1/users/me').set('Cookie', apiCookies(jar)).expect(200);

    const reuse = await http()
      .post('/api/v1/auth/web/refresh')
      .set('Cookie', authCookies(old))
      .set(WEB_SESSION.csrfHeader, old.get(WEB_SESSION.csrfCookie) ?? '')
      .expect(401);
    const cleared = setCookies(reuse).filter((l) => /Expires=Thu, 01 Jan 1970/i.test(l));
    expect(cleared).toHaveLength(3);
  });

  it('refresh without a session cookie is 401', async () => {
    await http().post('/api/v1/auth/web/refresh').set('Cookie', `${WEB_SESSION.csrfCookie}=a`).set(WEB_SESSION.csrfHeader, 'a').expect(401);
  });

  it('logs out: clears cookies and revokes the refresh token', async () => {
    const { jar } = await webLogin('tashi@web.test');
    const before = new Map(jar);
    const res = await http()
      .post('/api/v1/auth/web/logout')
      .set('Cookie', authCookies(jar))
      .set(WEB_SESSION.csrfHeader, jar.get(WEB_SESSION.csrfCookie) ?? '')
      .expect(204);
    absorb(jar, res);
    expect(jar.size).toBe(0);

    await http()
      .post('/api/v1/auth/web/refresh')
      .set('Cookie', authCookies(before))
      .set(WEB_SESSION.csrfHeader, before.get(WEB_SESSION.csrfCookie) ?? '')
      .expect(401);
  });

  it('sets no cookies on a wrong password', async () => {
    await signUp(app, 'yeshi@web.test');
    const res = await http().post('/api/v1/auth/web/login').send({ email: 'yeshi@web.test', password: 'wrong-password-1' }).expect(401);
    expect(setCookies(res)).toHaveLength(0);
  });
});
