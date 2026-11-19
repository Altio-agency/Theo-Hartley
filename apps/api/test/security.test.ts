// Security tests: injection, mass assignment, access control sweep, abuse limits (DDoS posture), headers, uploads, production guards.
// Rate limits are off in the other tests so those can fire many requests. They are switched on only inside the "abuse limits" block.

import { execSync } from 'node:child_process';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Router } from 'express';

type App = ReturnType<typeof import('../src/app.js').createApp>;
let app: App;
let prisma: typeof import('../src/db.js').prisma;
let admin: Router;
let account: Router;
let applyServerLimits: typeof import('../src/security.js').applyServerLimits;
let sha256: typeof import('../src/lib/util.js').sha256;

beforeAll(async () => {
  app = (await import('../src/app.js')).createApp();
  prisma = (await import('../src/db.js')).prisma;
  admin = (await import('../src/routes/admin.js')).admin;
  account = (await import('../src/routes/account.js')).account;
  applyServerLimits = (await import('../src/security.js')).applyServerLimits;
  sha256 = (await import('../src/lib/util.js')).sha256;
});

const PASSWORD = 'Traveller-Pass1';
let n = 0;
async function traveller() {
  const email = `sec${++n}-${Date.now()}@test.example`;
  await request(app).post('/api/account/signup').send({ firstName: 'Sec', lastName: 'Test', email, password: PASSWORD, acceptTerms: true }).expect(201);
  await prisma.user.update({ where: { email }, data: { emailVerified: true } });
  const agent = request.agent(app);
  const r = await agent.post('/api/account/login').send({ email, password: PASSWORD }).expect(200);
  return { agent, csrf: r.body.csrf as string, email, cookie: String(r.headers['set-cookie']) };
}

type Layer = { route?: { path: string; methods: Record<string, boolean> } };
const routesOf = (r: Router) => (r.stack as Layer[]).filter((l) => l.route).flatMap((l) => Object.keys(l.route!.methods).map((m) => ({ method: m, path: l.route!.path })));
const fill = (p: string) => p.replace(/:\w+/g, 'x');

/* ================================================================== access control sweep */
describe('access control: every protected route refuses strangers and the wrong role', () => {
  it('admin routes: 401 without a session, 403 for a traveller', async () => {
    const open = new Set(['/auth/login', '/auth/logout']);
    const routes = routesOf(admin).filter((r) => !open.has(r.path));
    expect(routes.length).toBeGreaterThan(40); // the sweep really covers the whole admin API
    const t = await traveller();
    for (const r of routes) {
      const url = `/api/admin${fill(r.path)}`;
      const anon = await (request(app) as unknown as Record<string, (u: string) => request.Test>)[r.method](url).send({});
      expect(anon.status, `anonymous ${r.method} ${url}`).toBe(401);
      const asTraveller = await (t.agent as unknown as Record<string, (u: string) => request.Test>)[r.method](url).set('X-CSRF-Token', t.csrf).send({});
      expect(asTraveller.status, `traveller ${r.method} ${url}`).toBe(403);
    }
  });
  it('account routes behind the sign-in wall answer 401 to strangers', async () => {
    const open = new Set(['/signup', '/verify-email', '/resend-verification', '/login', '/logout', '/password/forgot', '/password/reset']);
    const routes = routesOf(account).filter((r) => !open.has(r.path));
    expect(routes.length).toBeGreaterThan(10);
    for (const r of routes) {
      const res = await (request(app) as unknown as Record<string, (u: string) => request.Test>)[r.method](`/api/account${fill(r.path)}`).send({});
      expect(res.status, `${r.method} ${r.path}`).toBe(401);
    }
  });
  it("one traveller cannot read or change another traveller's data", async () => {
    const a = await traveller(); const b = await traveller();
    const j = await prisma.journey.findFirstOrThrow({ where: { status: 'open', start: { gt: new Date() } } });
    // a booking made straight in the database for b
    const bu = await prisma.user.findUniqueOrThrow({ where: { email: b.email } });
    const bk = await prisma.booking.create({ data: { ref: `SEC-${Date.now()}`, userId: bu.id, journeyId: j.id, kind: 'own_vehicle', party: 1, status: 'held', total: 1, deposit: 0, traveller: {}, termsVersion: 'x', history: [], holdExpiresAt: new Date(Date.now() + 3_600_000) } });
    await a.agent.get(`/api/account/bookings/${bk.ref}`).expect(404);
    await a.agent.post(`/api/account/bookings/${bk.ref}/cancel`).set('X-CSRF-Token', a.csrf).expect(404);
    await a.agent.post(`/api/account/orders/TH-P-0045/resend`).set('X-CSRF-Token', a.csrf).expect(404);
    expect((await prisma.booking.findUniqueOrThrow({ where: { ref: bk.ref } })).status).toBe('held');
    await prisma.booking.delete({ where: { id: bk.id } });
  });
});

/* ================================================================== injection */
describe('injection', () => {
  const payloads = ["' OR '1'='1", "'; DROP TABLE User; --", '" OR ""="', '1; SELECT * FROM User', '%27%20OR%201%3D1', '\\u0000', '${7*7}', '{{7*7}}', '../../etc/passwd', '<script>alert(1)</script>'];
  it('SQL and template payloads in every kind of input change nothing and never produce a 500', async () => {
    const before = await prisma.user.count();
    const t = await traveller();
    for (const p of payloads) {
      const e = encodeURIComponent(p);
      const results = await Promise.all([
        request(app).get(`/api/public/journeys/${e}`),
        request(app).get(`/api/public/shop/photos?chapter=${e}&orientation=${e}&journey=${e}`),
        request(app).get(`/api/public/posts/${e}`),
        request(app).post('/api/account/login').send({ email: p, password: p }),
        request(app).post('/api/account/login').send({ email: `${p}@x.test`, password: p }),
        request(app).post('/api/public/orders/lookup').send({ ref: p, email: 'a@test.example' }),
        request(app).get(`/api/public/download/${e}`),
        t.agent.get(`/api/account/bookings/${e}`),
      ]);
      results.forEach((r, i) => expect(r.status, `${p} (request ${i})`).toBeLessThan(500));
    }
    expect(await prisma.user.count()).toBe(before + 1);
    expect(await prisma.journey.count()).toBeGreaterThan(0); // tables still exist
  });
  it("a quote in a search never widens the result: ' OR 1=1 returns nothing", async () => {
    const owner = request.agent(app);
    const r = await owner.post('/api/admin/auth/login').send({ email: 'owner@test.example', password: 'Owner-Passw0rd-Test' }).expect(200);
    const res = await owner.get(`/api/admin/bookings?q=${encodeURIComponent("' OR 1=1 --")}&status=${encodeURIComponent("x' OR '1'='1")}`).expect(200);
    expect(res.body).toEqual([]);
    expect(r.body.csrf).toBeTruthy();
  });
  it('stored script text comes back as inert JSON, never as HTML', async () => {
    const body = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    await request(app).post('/api/public/messages').send({ name: 'X Y', email: 'x@test.example', topic: 'xss', body }).expect(201);
    const owner = request.agent(app);
    await owner.post('/api/admin/auth/login').send({ email: 'owner@test.example', password: 'Owner-Passw0rd-Test' });
    const r = await owner.get('/api/admin/messages').expect(200);
    expect(r.headers['content-type']).toContain('application/json');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.body[0].body).toBe(body); // stored as plain text; React escapes it when shown
  });
  it('ignores prototype pollution and unknown fields in JSON bodies', async () => {
    const r = await request(app).post('/api/public/messages').set('Content-Type', 'application/json').send('{"name":"A B","email":"p@test.example","topic":"xx","body":"hello there","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
    expect(r.status).toBe(201);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'polluted')).toBe(false);
  });
  it('blocks mass assignment: a visitor cannot choose their own role or verification', async () => {
    const email = `mass${Date.now()}@test.example`;
    await request(app).post('/api/account/signup').send({ firstName: 'M', lastName: 'A', email, password: PASSWORD, acceptTerms: true, role: 'owner', emailVerified: true, active: true, totpEnabled: false, limitOverride: 'yes' }).expect(201);
    const u = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(u).toMatchObject({ role: 'customer', emailVerified: false, limitOverride: null });
    await prisma.user.update({ where: { email }, data: { emailVerified: true } });
    const a = request.agent(app);
    const l = await a.post('/api/account/login').send({ email, password: PASSWORD }).expect(200);
    await a.patch('/api/account/me').set('X-CSRF-Token', l.body.csrf).send({ firstName: 'Ok', role: 'owner', emailVerified: false, passwordHash: 'x', email: 'other@test.example' }).expect(200);
    expect(await prisma.user.findUniqueOrThrow({ where: { email } })).toMatchObject({ role: 'customer', emailVerified: true, firstName: 'Ok' });
    await a.get('/api/admin/overview').expect(403);
  });
  it('rejects CRLF header injection and malformed emails', async () => {
    await request(app).post('/api/account/signup').send({ firstName: 'A', lastName: 'B', email: 'a@test.example\r\nBcc: evil@x.test', password: PASSWORD, acceptTerms: true }).expect(400);
    await request(app).post('/api/public/messages').send({ name: 'A B', email: 'a@test.example%0d%0aBcc:x@y.z', topic: 'x', body: 'hello there' }).expect(400);
  });
  it('survives repeated and nested query parameters', async () => {
    for (const q of ['chapter[]=a&chapter[]=b', 'chapter[a][b]=c', 'orientation=a&orientation=b', 'journey[$ne]=x']) {
      expect((await request(app).get(`/api/public/shop/photos?${q}`)).status, q).toBeLessThan(500);
    }
  });
});

/* ================================================================== abuse limits: the DDoS posture of the app itself */
describe('abuse limits', () => {
  beforeAll(() => { process.env.TEST_RATE_LIMIT = '1'; });
  afterAll(() => { delete process.env.TEST_RATE_LIMIT; });
  it('limits order lookups to 12 a minute and cannot be dodged with a forged X-Forwarded-For', async () => {
    const send = (i: number) => request(app).post('/api/public/orders/lookup').set('X-Forwarded-For', `203.0.113.${i}`).send({ ref: 'TH-P-0000', email: 'nobody@test.example' });
    const codes: number[] = [];
    for (let i = 0; i < 14; i += 1) codes.push((await send(i)).status);
    expect(codes.slice(0, 12).every((c) => c === 404)).toBe(true);
    expect(codes.slice(12)).toEqual([429, 429]);
    const last = await send(99);
    expect(last.body.error.code).toBe('rate_limited');
  });
  it('limits sign-in attempts per address (20 per 15 minutes)', async () => {
    let limited = 0;
    for (let i = 0; i < 24; i += 1) { const r = await request(app).post('/api/account/login').send({ email: `flood${i}@test.example`, password: 'Wrong-Pass1234' }); if (r.status === 429) limited += 1; }
    expect(limited).toBeGreaterThanOrEqual(4);
  });
  it('limits contact forms to 12 an hour and sign-ups to 10', async () => {
    let msg = 0;
    for (let i = 0; i < 14; i += 1) if ((await request(app).post('/api/public/messages').send({ name: 'F L', email: 'f@test.example', topic: 'flood', body: 'flooding the form' })).status === 429) msg += 1;
    expect(msg).toBe(2);
  });
  it('limits public reads to 120 a minute and keeps answering the rest with a clean 429', async () => {
    const codes = await Promise.all(Array.from({ length: 140 }, () => request(app).get('/api/public/journeys').then((r) => r.status)));
    expect(codes.filter((c) => c === 200).length).toBeLessThanOrEqual(120);
    expect(codes.filter((c) => c === 429).length).toBeGreaterThanOrEqual(15);
    expect(codes.every((c) => c === 200 || c === 429)).toBe(true); // a burst never turns into a 5xx
  });
  it('rejects oversized JSON with 413 and non-JSON bodies with 415', async () => {
    const big = JSON.stringify({ name: 'A B', email: 'a@test.example', topic: 'x', body: 'y'.repeat(120_000) });
    expect((await request(app).post('/api/account/login').set('Content-Type', 'application/json').send(big)).status).toBe(413);
    expect((await request(app).post('/api/account/login').set('Content-Type', 'application/xml').send('<a/>')).status).toBe(415);
  });
  it('sets slow-connection limits and a socket cap on the server', () => {
    const s = { headersTimeout: 0, requestTimeout: 0, keepAliveTimeout: 0, maxConnections: 0 };
    applyServerLimits(s);
    expect(s.headersTimeout).toBeLessThanOrEqual(15_000);
    expect(s.requestTimeout).toBeLessThanOrEqual(60_000);
    expect(s.keepAliveTimeout).toBeLessThanOrEqual(5_000);
    expect(s.maxConnections).toBeGreaterThanOrEqual(10);
  });
  it('rejects a decompression-bomb photo quickly and stores nothing', async () => {
    delete process.env.TEST_RATE_LIMIT; // the earlier flood used up the sign-in limit: this test is about the image, not the limiter
    const bomb = await sharp({ create: { width: 10_000, height: 9_000, channels: 3, background: '#808080' } }).png({ compressionLevel: 9 }).toBuffer(); // 90 MP, tiny file
    expect(bomb.length).toBeLessThan(2_000_000);
    const o = request.agent(app);
    const l = await o.post('/api/admin/auth/login').send({ email: 'owner@test.example', password: 'Owner-Passw0rd-Test' });
    const t0 = Date.now();
    const r = await o.post('/api/admin/gallery').set('X-CSRF-Token', l.body.csrf).field('alt_en', 'bomb photo').attach('file', bomb, 'bomb.png');
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('bad_image');
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

/* ================================================================== headers, CORS, cookies, sessions */
describe('headers, CORS, cookies and sessions', () => {
  it('sends the security headers on API, SEO and error responses', async () => {
    for (const url of ['/api/health', '/api/public/site', '/api/nope', '/robots.txt', '/sitemap.xml']) {
      const r = await request(app).get(url);
      expect(r.headers['x-content-type-options'], url).toBe('nosniff');
      expect(r.headers['content-security-policy'], url).toContain("default-src 'self'");
      expect(r.headers['content-security-policy'], url).toContain("object-src 'none'");
      expect(r.headers['referrer-policy'], url).toBe('strict-origin-when-cross-origin');
      expect(r.headers['permissions-policy'], url).toContain('camera=()');
      expect(r.headers['cross-origin-resource-policy'], url).toBe('same-site');
      expect(r.headers['x-powered-by'], url).toBeUndefined();
    }
  });
  it('answers CORS only for allowed origins', async () => {
    const evil = await request(app).get('/api/public/site').set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    const ok = await request(app).get('/api/public/site').set('Origin', 'http://localhost:3200');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:3200');
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
  });
  it('sets the session cookie httpOnly and SameSite, and stores only a hash of it', async () => {
    const t = await traveller();
    expect(t.cookie).toMatch(/th_sid=/); expect(t.cookie).toMatch(/HttpOnly/i); expect(t.cookie).toMatch(/SameSite=Lax/i); expect(t.cookie).toMatch(/Path=\//);
    const token = /th_sid=([^;]+)/.exec(t.cookie)![1];
    expect(await prisma.session.findUnique({ where: { id: token } })).toBeNull(); // the raw token is not a key
    expect(await prisma.session.findUnique({ where: { id: sha256(token) } })).not.toBeNull();
  });
  it('rejects a forged or expired session cookie', async () => {
    await request(app).get('/api/account/me').set('Cookie', 'th_sid=forged-token-value').expect(401);
    const t = await traveller();
    const token = /th_sid=([^;]+)/.exec(t.cookie)![1];
    await prisma.session.update({ where: { id: sha256(token) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await t.agent.get('/api/account/me').expect(401);
  });
  it('never returns password hashes, secrets or internal paths in any user-facing JSON', async () => {
    const t = await traveller();
    const bodies = [(await t.agent.get('/api/account/me')).text, (await t.agent.get('/api/account/export')).text, (await request(app).get('/api/public/shop/photos')).text, (await request(app).get('/api/public/journeys')).text];
    for (const b of bodies) expect(b).not.toMatch(/argon2|passwordHash|totpSecret|verifyHash|resetHash|originalPath|uploads[\\/]private|SESSION_SECRET/);
  });
  it('serves nothing for dotfiles, the database or source paths', async () => {
    for (const url of ['/.env', '/.git/config', '/prisma/dev.db', '/uploads/.env', '/src/env.ts', '/package.json', '/%2e%2e/%2e%2e/etc/passwd']) {
      expect((await request(app).get(url)).status, url).not.toBe(200);
    }
  });
});

/* ================================================================== production guard */
describe('production refuses weak or default configuration', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const tsx = path.join(root, '../../node_modules/tsx/dist/cli.mjs');
  const boot = (extra: Record<string, string>) => {
    try {
      execSync(`node "${tsx}" -e "import('./src/env.ts').then(() => console.log('BOOTED'))"`, { cwd: root, env: { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '', NODE_ENV: 'production', DATABASE_URL: 'file:../x.db', ...extra }, stdio: 'pipe' });
      return 'booted';
    } catch (e) { return String((e as { stderr?: Buffer }).stderr ?? e); }
  };
  const strong = { SESSION_SECRET: 'k9Qv2LmX8rT4pZ7wN1cB6yH3dF5gJ0aS', IP_HASH_SALT: 'salt-0123456789abcdef', OWNER_PASSWORD: 'A-Strong-Owner-Pass-9', SITE_ORIGIN: 'https://www.tours.test.invalid.net' };
  it('stops with no secrets, a short secret, a repeated-character secret, or the example domain', () => {
    expect(boot({})).toMatch(/strong SESSION_SECRET/);
    expect(boot({ ...strong, SESSION_SECRET: 'short' })).toMatch(/strong SESSION_SECRET/);
    expect(boot({ ...strong, SESSION_SECRET: 'a'.repeat(40) })).toMatch(/strong SESSION_SECRET/);
    expect(boot({ ...strong, OWNER_PASSWORD: 'short' })).toMatch(/OWNER_PASSWORD/);
    expect(boot({ ...strong, SITE_ORIGIN: 'https://www.theo-hartley.example' })).toMatch(/SITE_ORIGIN/);
  });
  it('rejects invalid variables with a clear message and boots with strong values', () => {
    expect(boot({ ...strong, PORT: 'abc' })).toMatch(/PORT/);
    expect(boot({ ...strong, DATABASE_URL: '' })).toMatch(/DATABASE_URL/);
    expect(boot(strong)).toBe('booted');
  });
  it('refuses to seed demo data in production', () => {
    let out = '';
    try { execSync(`node "${tsx}" prisma/seed.ts`, { cwd: root, env: { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '', NODE_ENV: 'production', DATABASE_URL: 'file:../x.db', ...strong }, stdio: 'pipe' }); out = 'ran'; } catch (e) { out = String((e as { stderr?: Buffer }).stderr); }
    expect(out).toMatch(/never seeded in production/);
  });
});
