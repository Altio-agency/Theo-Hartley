import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { env } from '../src/env.js';
import { totpAt } from '../src/auth.js';
import { outbox } from '../src/lib/mailer.js';
import { runMaintenance } from '../src/lib/maintenance.js';
import { clearSettingsCache } from '../src/lib/settings.js';

sharp.cache(false); // Windows keeps cached files locked otherwise
const app = createApp();
const pub = (p: string) => `/api/public${p}`;
const acc = (p: string) => `/api/account${p}`;
const adm = (p: string) => `/api/admin${p}`;

type Client = { agent: ReturnType<typeof request.agent>; csrf: string; email: string; id?: string };
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const post = (c: Client, url: string, body: unknown = {}, headers: Record<string, string> = {}) => c.agent.post(url).set('X-CSRF-Token', c.csrf).set(headers).send(body as object);
const put = (c: Client, url: string, body: unknown) => c.agent.put(url).set('X-CSRF-Token', c.csrf).send(body as object);
const patch = (c: Client, url: string, body: unknown) => c.agent.patch(url).set('X-CSRF-Token', c.csrf).send(body as object);
const del = (c: Client, url: string, body: unknown = {}) => c.agent.delete(url).set('X-CSRF-Token', c.csrf).send(body as object);

const PASSWORD = 'Traveller-Pass1';
let seq = 0;
const lastMail = (to: string, kind: string) => [...outbox].reverse().find((m) => m.to === to && m.kind === kind);
const tokenFrom = (to: string, kind: string) => /token=([\w-]+)/.exec(lastMail(to, kind)?.text ?? '')?.[1] ?? '';

async function newTraveller(verify = true): Promise<Client> {
  const email = `trav${++seq}-${Date.now()}@test.example`;
  await request(app).post(acc('/signup')).send({ firstName: 'Test', lastName: `Traveller${seq}`, email, password: PASSWORD, acceptTerms: true }).expect(201);
  if (verify) await request(app).post(acc('/verify-email')).send({ token: tokenFrom(email, 'verify-email') }).expect(200);
  const agent = request.agent(app);
  const r = await agent.post(acc('/login')).send({ email, password: PASSWORD }).expect(200);
  return { agent, csrf: r.body.csrf, email, id: r.body.user.id };
}
async function staffLogin(email: string, password: string, code?: string): Promise<Client> {
  const agent = request.agent(app);
  const r = await agent.post(adm('/auth/login')).send({ email, password, code }).expect(200);
  return { agent, csrf: r.body.csrf, email };
}
const owner = () => staffLogin('owner@test.example', 'Owner-Passw0rd-Test');

const traveller = (email: string) => ({ firstName: 'Test', lastName: 'Traveller', email, whatsapp: '+212 6 12 34 56 78', nationality: 'France', emergencyName: 'Jo Doe', emergencyPhone: '+33 6 00 00 00 00', dietary: '', notes: '' });
const holdBody = (slug: string, c: Client, over: Record<string, unknown> = {}) => ({ slug, kind: 'seat', party: 1, traveller: traveller(c.email), acceptTerms: true, ...over });

let journeyN = 0;
async function newJourney(o: Client, over: Record<string, unknown> = {}) {
  const slug = `test-run-${Date.now().toString(36)}-${++journeyN}`;
  await post(o, adm('/journeys'), { slug, start: day(40 + journeyN), end: day(48 + journeyN), days: 9, km: 800, seats: 12, offlineSeats: 0, ownCap: 4, offlineOwn: 0, price: 80000, ownPrice: 30000, status: 'open', towns: ['Tangier'], stops: [], plates: [], ...over }).expect(201);
  return slug;
}

const jpeg = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 120, g: 150, b: 90 } } })
  .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><rect x="${w / 4}" y="${h / 4}" width="${w / 2}" height="${h / 2}" fill="#c0392b"/><circle cx="${w / 2}" cy="${h / 2}" r="${h / 5}" fill="#f1c40f"/></svg>`) }])
  .withExif({ IFD0: { Copyright: 'Secret Photographer' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '35/1 46/1 12/1' } })
  .jpeg({ quality: 90 }).toBuffer();

beforeAll(() => { clearSettingsCache(); });

/* ================================================================== public content, SEO, headers, private files */
describe('public content, SEO and headers', () => {
  it('lists journeys with live availability and never shows drafts', async () => {
    const r = await request(app).get(pub('/journeys')).expect(200);
    const j = r.body.find((x: { slug: string }) => x.slug === 'tangier-merzouga');
    expect(j.seatsLeft).toBe(9); // 12 seats, 3 sold offline
    expect(j.takenSeats).toEqual([1, 2, 3]);
    expect(j.ownLeft).toBe(8);
    expect(r.body.find((x: { slug: string }) => x.slug === 'sahara-south')).toBeUndefined(); // draft
    await request(app).get(pub('/journeys/sahara-south')).expect(404);
  });
  it('serves site facts without secrets', async () => {
    const r = await request(app).get(pub('/site')).expect(200);
    expect(r.body.booking.holdHours).toBe(48);
    expect(JSON.stringify(r.body)).not.toMatch(/password|secret|originalPath/i);
  });
  it('serves the gallery in order with the first 40 pinned to slots', async () => {
    const r = await request(app).get(pub('/gallery')).expect(200);
    expect(r.body.length).toBeGreaterThan(20);
    expect(r.body[0].slot).toBe(1);
    expect(r.body[0].files[0].url).toMatch(/^\/images\/.+-480\.webp$/);
  });
  it('generates a sitemap with hreflang alternates and keeps private pages out', async () => {
    const x = (await request(app).get('/sitemap.xml').expect(200)).text;
    expect(x).toContain('hreflang="fr"'); expect(x).toContain('/en/journeys/tangier-merzouga/'); expect(x).not.toContain('/account'); expect(x).not.toContain('sahara-south');
    const r = (await request(app).get('/robots.txt').expect(200)).text;
    expect(r).toContain('Disallow: /admin/'); expect(r).toContain('Sitemap:');
  });
  it('sets security headers and hides the framework', async () => {
    const r = await request(app).get('/api/health').expect(200);
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['cache-control']).toBe('no-store');
  });
  it('answers unknown API paths and bad JSON with the uniform error shape', async () => {
    expect((await request(app).get('/api/nope').expect(404)).body.error.code).toBe('not_found');
    expect((await request(app).post(pub('/messages')).set('Content-Type', 'application/json').send('{bad').expect(400)).body.error.code).toBe('bad_json');
    expect((await request(app).post(pub('/messages')).set('Content-Type', 'text/plain').send('hello').expect(415)).body.error.code).toBe('unsupported_media');
  });
});

/* ================================================================== accounts */
describe('accounts', () => {
  it('signs up, verifies the email, signs in and out', async () => {
    const email = `acc${Date.now()}@test.example`;
    await request(app).post(acc('/signup')).send({ firstName: 'Ana', lastName: 'Diaz', email, password: PASSWORD, acceptTerms: true }).expect(201);
    const mail = lastMail(email, 'verify-email');
    expect(mail?.text).toContain('/en/account/verify/?token=');
    const agent = request.agent(app);
    const login = await agent.post(acc('/login')).send({ email, password: PASSWORD }).expect(200);
    expect((await agent.get(acc('/me')).expect(200)).body.user.emailVerified).toBe(false);
    await request(app).post(acc('/verify-email')).send({ token: tokenFrom(email, 'verify-email') }).expect(200);
    await request(app).post(acc('/verify-email')).send({ token: tokenFrom(email, 'verify-email') }).expect(400); // single use
    expect((await agent.get(acc('/me')).expect(200)).body.user.emailVerified).toBe(true);
    await agent.post(acc('/logout')).expect(200);
    await agent.get(acc('/me')).expect(401);
    expect(String(login.headers['set-cookie'])).toMatch(/HttpOnly/i);
  });
  it('stores only a hash of the password and refuses weak ones', async () => {
    await request(app).post(acc('/signup')).send({ firstName: 'A', lastName: 'B', email: 'weak@test.example', password: 'short', acceptTerms: true }).expect(400);
    await request(app).post(acc('/signup')).send({ firstName: 'A', lastName: 'B', email: 'weak@test.example', password: 'alllowercase123', acceptTerms: true }).expect(400);
    const c = await newTraveller(false);
    const u = await prisma.user.findUniqueOrThrow({ where: { email: c.email } });
    expect(u.passwordHash).toMatch(/^\$argon2id\$/);
    expect(u.passwordHash).not.toContain(PASSWORD);
  });
  it('does not reveal whether an email is registered', async () => {
    const c = await newTraveller();
    const again = await request(app).post(acc('/signup')).send({ firstName: 'X', lastName: 'Y', email: c.email, password: PASSWORD, acceptTerms: true }).expect(201);
    expect(again.body).toEqual({ ok: true, verify: true });
    expect(lastMail(c.email, 'signup-again')).toBeTruthy();
    const unknown = await request(app).post(acc('/password/forgot')).send({ email: 'nobody@test.example' }).expect(200);
    const known = await request(app).post(acc('/password/forgot')).send({ email: c.email }).expect(200);
    expect(unknown.body).toEqual(known.body);
    const bad1 = await request(app).post(acc('/login')).send({ email: 'nobody@test.example', password: PASSWORD }).expect(401);
    const bad2 = await request(app).post(acc('/login')).send({ email: c.email, password: 'Wrong-Pass1234' }).expect(401);
    expect(bad1.body.error).toEqual(bad2.body.error);
  });
  it('locks the account after repeated wrong passwords', async () => {
    const c = await newTraveller();
    for (let i = 0; i < 5; i += 1) await request(app).post(acc('/login')).send({ email: c.email, password: 'Wrong-Pass1234' }).expect(401);
    expect((await request(app).post(acc('/login')).send({ email: c.email, password: PASSWORD }).expect(423)).body.error.code).toBe('locked');
  });
  it('resets a password with a one-hour single-use link and signs every device out', async () => {
    const c = await newTraveller();
    await request(app).post(acc('/password/forgot')).send({ email: c.email }).expect(200);
    const token = tokenFrom(c.email, 'password-reset');
    await request(app).post(acc('/password/reset')).send({ token, password: 'weak' }).expect(400);
    await request(app).post(acc('/password/reset')).send({ token, password: 'Brand-New-Pass9' }).expect(200);
    await request(app).post(acc('/password/reset')).send({ token, password: 'Another-New-Pass9' }).expect(400);
    await c.agent.get(acc('/me')).expect(401);
    await request(app).post(acc('/login')).send({ email: c.email, password: 'Brand-New-Pass9' }).expect(200);
  });
  it('needs the CSRF token and a trusted origin for every write', async () => {
    const c = await newTraveller();
    await c.agent.patch(acc('/me')).send({ firstName: 'Hack' }).expect(403);
    await c.agent.patch(acc('/me')).set('X-CSRF-Token', 'wrong').send({ firstName: 'Hack' }).expect(403);
    await c.agent.patch(acc('/me')).set('X-CSRF-Token', c.csrf).set('Origin', 'https://evil.example').send({ firstName: 'Hack' }).expect(403);
    expect((await patch(c, acc('/me'), { firstName: 'Fine' }).expect(200)).body.user.firstName).toBe('Fine');
  });
  it('deletes an account with its bookings and keeps orders without the link', async () => {
    const o = await owner(); const slug = await newJourney(o);
    const c = await newTraveller();
    await post(c, acc('/bookings'), holdBody(slug, c)).expect(201);
    await del(c, acc('/me'), { password: 'Wrong-Pass1234' }).expect(401);
    await del(c, acc('/me'), { password: PASSWORD }).expect(200);
    expect(await prisma.booking.count({ where: { userId: c.id } })).toBe(0);
    expect((await request(app).get(pub(`/journeys/${slug}`)).expect(200)).body.seatsLeft).toBe(12); // the seat is free again
  });
  it('exports the account data', async () => {
    const c = await newTraveller();
    const r = await c.agent.get(acc('/export')).expect(200);
    expect(r.body.account.email).toBe(c.email); expect(r.body.consent.length).toBeGreaterThan(0);
    expect(JSON.stringify(r.body)).not.toMatch(/passwordHash|argon2/);
  });
});

/* ================================================================== booking engine */
describe('booking engine', () => {
  it('needs a verified email and a signed-in user', async () => {
    const o = await owner(); const slug = await newJourney(o);
    const c = await newTraveller(false);
    expect((await post(c, acc('/bookings'), holdBody(slug, c)).expect(403)).body.error.code).toBe('forbidden');
    await request(app).post(acc('/bookings')).send(holdBody(slug, c)).expect(401);
  });
  it('holds seats with a price snapshot, a 48 h countdown and a reference', async () => {
    const o = await owner(); const slug = await newJourney(o);
    const c = await newTraveller();
    const r = await post(c, acc('/bookings'), holdBody(slug, c, { party: 2, seat: 5 })).expect(201);
    expect(r.body.status).toBe('held'); expect(r.body.seats).toEqual([5, 6]); expect(r.body.total).toBe(160000); expect(r.body.deposit).toBe(48000);
    expect(r.body.ref).toMatch(/^TH-[A-Z]+-\d{4}-\d+$/);
    const left = new Date(r.body.holdExpiresAt).getTime() - Date.now();
    expect(left).toBeGreaterThan(47.9 * 3600_000); expect(left).toBeLessThanOrEqual(48 * 3600_000);
    expect(lastMail(c.email, 'booking-held')?.text).toContain(r.body.ref);
    // the price stays what the traveller saw even if the owner raises it afterwards
    await put(o, adm(`/journeys/${slug}`), { price: 99900 }).expect(200);
    expect((await c.agent.get(acc(`/bookings/${r.body.ref}`)).expect(200)).body.total).toBe(160000);
    const pubJ = (await request(app).get(pub(`/journeys/${slug}`))).body;
    expect(pubJ.takenSeats).toEqual([5, 6]); expect(pubJ.seatsLeft).toBe(10);
  });
  it('assigns the first free block of seats when none is chosen and refuses a taken seat', async () => {
    const o = await owner(); const slug = await newJourney(o, { offlineSeats: 2 });
    const a = await newTraveller(); const b = await newTraveller(); const d = await newTraveller();
    expect((await post(a, acc('/bookings'), holdBody(slug, a, { party: 3 })).expect(201)).body.seats).toEqual([3, 4, 5]);
    expect((await post(b, acc('/bookings'), holdBody(slug, b, { seat: 4 })).expect(409)).body.error.code).toBe('seat_taken');
    expect((await post(d, acc('/bookings'), holdBody(slug, d, { seat: 13 })).expect(409)).body.error.code).toBe('seat_taken');
  });
  it('books the convoy bucket separately and enforces its cap', async () => {
    const o = await owner(); const slug = await newJourney(o, { ownCap: 3 });
    const a = await newTraveller(); const b = await newTraveller();
    const r = await post(a, acc('/bookings'), holdBody(slug, a, { kind: 'own_vehicle', party: 2 })).expect(201);
    expect(r.body.total).toBe(60000); expect(r.body.seats).toEqual([]);
    expect((await post(b, acc('/bookings'), holdBody(slug, b, { kind: 'own_vehicle', party: 2 })).expect(409)).body.error.code).toBe('no_seats');
    const j = (await request(app).get(pub(`/journeys/${slug}`))).body;
    expect(j.ownLeft).toBe(1); expect(j.seatsLeft).toBe(12);
  });
  it('refuses a second booking on the same journey, a party over the limit and a closed journey', async () => {
    const o = await owner(); const slug = await newJourney(o);
    const c = await newTraveller();
    await post(c, acc('/bookings'), holdBody(slug, c)).expect(201);
    expect((await post(c, acc('/bookings'), holdBody(slug, c)).expect(409)).body.error.code).toBe('already_booked');
    const d = await newTraveller();
    expect((await post(d, acc('/bookings'), holdBody(slug, d, { party: 5 })).expect(400)).body.error.code).toBe('party');
    await put(o, adm(`/journeys/${slug}`), { status: 'closed' }).expect(200);
    expect((await post(d, acc('/bookings'), holdBody(slug, d)).expect(409)).body.error.code).toBe('closed');
  });
  it('replays a repeated request with the same idempotency key instead of booking twice', async () => {
    const o = await owner(); const slug = await newJourney(o);
    const c = await newTraveller();
    const key = { 'Idempotency-Key': `key-${Date.now()}` };
    const first = await post(c, acc('/bookings'), holdBody(slug, c, { party: 2 }), key).expect(201);
    const second = await post(c, acc('/bookings'), holdBody(slug, c, { party: 2 }), key).expect(200);
    expect(second.body.ref).toBe(first.body.ref);
    expect((await request(app).get(pub(`/journeys/${slug}`))).body.seatsLeft).toBe(10);
  });
  it('gives the last seat to exactly one of two simultaneous requests', async () => {
    const o = await owner();
    for (let round = 0; round < 5; round += 1) {
      const slug = await newJourney(o, { seats: 3, offlineSeats: 2 }); // one seat left
      const [a, b, c] = await Promise.all([newTraveller(), newTraveller(), newTraveller()]);
      const results = await Promise.all([a, b, c].map((u) => post(u, acc('/bookings'), holdBody(slug, u))));
      const ok = results.filter((r) => r.status === 201); const lost = results.filter((r) => r.status === 409);
      expect(ok).toHaveLength(1); expect(lost).toHaveLength(2);
      expect(lost.every((r) => ['no_seats', 'seat_taken'].includes(r.body.error.code))).toBe(true);
      expect(await prisma.booking.count({ where: { journey: { slug }, status: 'held' } })).toBe(1);
    }
  });
  it('never oversells under a burst of parallel requests', async () => {
    const o = await owner(); const slug = await newJourney(o, { seats: 5, offlineSeats: 0 });
    const users = await Promise.all(Array.from({ length: 8 }, () => newTraveller()));
    const results = await Promise.all(users.map((u) => post(u, acc('/bookings'), holdBody(slug, u))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    const seats = (await prisma.booking.findMany({ where: { journey: { slug } } })).flatMap((b) => b.seatNumbers.split(','));
    expect(new Set(seats).size).toBe(5); // no seat number given twice
  });
  it('releases the seat when a hold runs out and lets the owner bring it back', async () => {
    const o = await owner(); const slug = await newJourney(o, { seats: 2 });
    const a = await newTraveller(); const b = await newTraveller();
    const held = (await post(a, acc('/bookings'), holdBody(slug, a, { party: 2 })).expect(201)).body;
    expect((await post(b, acc('/bookings'), holdBody(slug, b)).expect(409)).body.error.code).toBe('no_seats');
    await prisma.booking.update({ where: { ref: held.ref }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).get(pub(`/journeys/${slug}`))).body.seatsLeft).toBe(2); // free before any job ran
    await runMaintenance();
    expect((await a.agent.get(acc(`/bookings/${held.ref}`))).body.status).toBe('expired');
    await post(b, acc('/bookings'), holdBody(slug, b)).expect(201); // b takes a seat
    // owner tries to revive a's two-seat hold: only one seat is left now
    expect((await post(o, adm(`/bookings/${held.ref}/extend`), { hours: 24 }).expect(409)).body.error.code).toBe('no_seats');
  });
  it('confirms a deposit, completes finished journeys and cancels with refund wording', async () => {
    const o = await owner(); const slug = await newJourney(o);
    const c = await newTraveller();
    const ref = (await post(c, acc('/bookings'), holdBody(slug, c)).expect(201)).body.ref;
    const conf = await post(o, adm(`/bookings/${ref}/confirm`)).expect(200);
    expect(conf.body.status).toBe('confirmed'); expect(conf.body.holdExpiresAt).toBeUndefined(); expect(conf.body.depositPaidAt).toBeTruthy();
    expect(lastMail(c.email, 'booking-confirmed')).toBeTruthy();
    const cancelled = await post(c, acc(`/bookings/${ref}/cancel`)).expect(200);
    expect(cancelled.body.booking.status).toBe('cancelled'); expect(cancelled.body.refundEligible).toBe(true);
    await post(c, acc(`/bookings/${ref}/cancel`)).expect(409);
    expect((await request(app).get(pub(`/journeys/${slug}`))).body.seatsLeft).toBe(12);
    // someone else's booking is invisible
    const d = await newTraveller();
    await d.agent.get(acc(`/bookings/${ref}`)).expect(404);
    await post(d, acc(`/bookings/${ref}/cancel`)).expect(404);
  });
  it('enforces the booking limit: 3 active, then a 3-month break after 3 journeys in a row, unless the owner waives it', async () => {
    const o = await owner();
    const c = await newTraveller();
    const slugs = [await newJourney(o), await newJourney(o), await newJourney(o), await newJourney(o)];
    for (const s of slugs.slice(0, 3)) await post(c, acc('/bookings'), holdBody(s, c)).expect(201);
    const blocked = await post(c, acc('/bookings'), holdBody(slugs[3], c)).expect(409);
    expect(blocked.body.error.code).toBe('at_limit'); expect(blocked.body.error.max).toBe(3);
    expect((await c.agent.get(acc('/me'))).body.limit).toMatchObject({ state: 'at_limit', active: 3 });
    await put(o, adm(`/customers/${c.id}/limit-override`), { note: 'Returning guest' }).expect(200);
    await post(c, acc('/bookings'), holdBody(slugs[3], c)).expect(201);

    // three completed journeys in a row start a break that ends 3 months after the last one
    const d = await newTraveller();
    const past = [['2026-08-01', '2026-08-08'], ['2026-09-01', '2026-09-08'], ['2026-10-01', '2026-10-08']];
    for (const [i, [s, e]] of past.entries()) {
      const j = await prisma.journey.create({ data: { slug: `past-${Date.now()}-${i}-${seq}`, start: new Date(s), end: new Date(e), days: 8, price: 1, ownPrice: 1, status: 'done', towns: [], stops: [], plates: [] } });
      await prisma.booking.create({ data: { ref: `X-${Date.now()}-${i}-${seq}`, userId: d.id!, journeyId: j.id, kind: 'seat', party: 1, status: 'completed', total: 1, deposit: 0, traveller: {}, termsVersion: 'x', history: [] } });
    }
    const cool = await post(d, acc('/bookings'), holdBody(slugs[0], d)).expect(409);
    expect(cool.body.error.code).toBe('cool_off'); expect(cool.body.error.canBookAfter).toMatch(/^2027-01-08/);
  });
});

/* ================================================================== owner area: roles, journeys, passengers, audit, 2FA */
describe('owner area', () => {
  async function staff(): Promise<Client> {
    const email = `staff${Date.now()}@test.example`;
    const { hashPassword } = await import('../src/auth.js');
    await prisma.user.create({ data: { email, firstName: 'Stan', lastName: 'Staff', role: 'staff', passwordHash: await hashPassword('Staff-Passw0rd-1'), emailVerified: true } });
    return staffLogin(email, 'Staff-Passw0rd-1');
  }
  it('keeps travellers out of the admin and staff out of money and settings', async () => {
    const c = await newTraveller();
    await c.agent.get(adm('/overview')).expect(403);
    await request(app).get(adm('/overview')).expect(401);
    await request(app).post(adm('/auth/login')).send({ email: c.email, password: PASSWORD }).expect(401);
    const s = await staff();
    await s.agent.get(adm('/overview')).expect(200);
    for (const [method, url] of [['get', '/orders'], ['get', '/settings'], ['post', '/shop/regenerate'], ['put', '/settings'], ['post', '/orders/TH-P-0001/paid']] as const) {
      const r = method === 'get' ? await s.agent.get(adm(url)) : await (method === 'put' ? put(s, adm(url), {}) : post(s, adm(url), {}));
      expect(r.status, `${method} ${url}`).toBe(403);
    }
    expect((await s.agent.get(adm('/overview'))).body.revenue).toBeUndefined();
    expect((await (await owner()).agent.get(adm('/overview'))).body.revenue).toBeDefined();
  });
  it('lets staff manage bookings but only the owner confirm a deposit or change a price', async () => {
    const o = await owner(); const slug = await newJourney(o); const s = await staff();
    const c = await newTraveller();
    const ref = (await post(c, acc('/bookings'), holdBody(slug, c)).expect(201)).body.ref;
    await post(s, adm(`/bookings/${ref}/confirm`)).expect(403);
    await put(s, adm(`/bookings/${ref}/note`), { note: 'Vegetarian' }).expect(200);
    await post(s, adm(`/bookings/${ref}/extend`), { hours: 12 }).expect(200);
    await put(s, adm(`/journeys/${slug}`), { price: 1 }).expect(403);
    await put(s, adm(`/journeys/${slug}`), { km: 900 }).expect(200);
    const list = (await s.agent.get(adm('/bookings?q=' + ref)).expect(200)).body;
    expect(list[0].adminNote).toBe('Vegetarian'); expect(list[0].customer.email).toBe(c.email);
    expect((await c.agent.get(acc(`/bookings/${ref}`))).body.adminNote).toBeUndefined(); // the traveller never sees the note
    await post(o, adm(`/bookings/${ref}/confirm`)).expect(200);
    await post(s, adm(`/bookings/${ref}/status`), { status: 'no_show' }).expect(200);
  });
  it('creates, edits, protects and deletes journeys', async () => {
    const o = await owner(); const slug = await newJourney(o);
    await post(o, adm('/journeys'), { slug, start: day(50), end: day(55), days: 6, km: 1, seats: 12, ownCap: 1, price: 1, ownPrice: 1, status: 'open' }).expect(409);
    await post(o, adm('/journeys'), { slug: 'bad-dates', start: day(50), end: day(40), days: 6, km: 1, seats: 12, ownCap: 1, price: 1, ownPrice: 1, status: 'open' }).expect(400);
    await post(o, adm('/journeys'), { slug: 'Bad Slug', start: day(50), end: day(55), days: 6, km: 1, seats: 12, ownCap: 1, price: 1, ownPrice: 1, status: 'open' }).expect(400);
    const c = await newTraveller();
    await post(c, acc('/bookings'), holdBody(slug, c, { party: 3, seat: 8 })).expect(201);
    expect((await put(o, adm(`/journeys/${slug}`), { seats: 9 }).expect(409)).body.error.code).toBe('capacity'); // seat 10 is booked
    await put(o, adm(`/journeys/${slug}`), { seats: 10 }).expect(200);
    expect((await del(o, adm(`/journeys/${slug}`)).expect(409)).body.error.code).toBe('has_bookings');
    const empty = await newJourney(o);
    await del(o, adm(`/journeys/${empty}`)).expect(200);
  });
  it('lists passengers per journey as JSON and as a CSV that cannot run formulas', async () => {
    const o = await owner(); const slug = await newJourney(o);
    const c = await newTraveller();
    await post(c, acc('/bookings'), holdBody(slug, c, { traveller: { ...traveller(c.email), firstName: '=HYPERLINK("http://evil")' } })).expect(201);
    expect((await o.agent.get(adm(`/journeys/${slug}/passengers`)).expect(200)).body).toHaveLength(1);
    const csv = (await o.agent.get(adm(`/journeys/${slug}/passengers?format=csv`)).expect(200));
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(`"'=HYPERLINK`); expect(csv.text).not.toMatch(/,"=HYPERLINK/);
  });
  it('writes an activity log row for every change', async () => {
    const o = await owner(); const before = await prisma.auditLog.count();
    const slug = await newJourney(o);
    await put(o, adm(`/journeys/${slug}`), { km: 777 }).expect(200);
    expect(await prisma.auditLog.count()).toBe(before + 2);
    const rows = (await o.agent.get(adm('/activity?limit=3')).expect(200)).body;
    expect(rows[0]).toMatchObject({ action: 'Edited journey', object: slug, role: 'owner' });
  });
  it('turns on two-step sign-in that cannot be replayed', async () => {
    const email = `owner2fa${Date.now()}@test.example`;
    const { hashPassword } = await import('../src/auth.js');
    await prisma.user.create({ data: { email, firstName: 'Two', lastName: 'Factor', role: 'owner', passwordHash: await hashPassword('Factor-Passw0rd-1'), emailVerified: true } });
    const o = await staffLogin(email, 'Factor-Passw0rd-1');
    const setup = (await post(o, adm('/auth/totp/setup')).expect(200)).body;
    expect(setup.otpauth).toContain('otpauth://totp/');
    await post(o, adm('/auth/totp/enable'), { code: '000000' }).expect(400);
    await post(o, adm('/auth/totp/enable'), { code: totpAt(setup.secret) }).expect(200);
    await request(app).post(adm('/auth/login')).send({ email, password: 'Factor-Passw0rd-1' }).expect(401).then((r) => expect(r.body.error.code).toBe('totp_required'));
    await request(app).post(adm('/auth/login')).send({ email, password: 'Factor-Passw0rd-1', code: '123456' }).expect(401);
    // the code that enabled it was just used: replaying it fails, a code from the next window works
    await request(app).post(adm('/auth/login')).send({ email, password: 'Factor-Passw0rd-1', code: totpAt(setup.secret) }).expect(401);
    await request(app).post(adm('/auth/login')).send({ email, password: 'Factor-Passw0rd-1', code: totpAt(setup.secret, Date.now() + 30_000) }).expect(200);
  });
  it('changes settings and applies them to new holds', async () => {
    const o = await owner();
    await put(o, adm('/settings'), { booking: { holdHours: 1 } }).expect(200);
    await put(o, adm('/settings'), { watermark: { version: 9 } }).expect(400);
    await put(o, adm('/settings'), { booking: { holdHours: 0 } }).expect(400);
    const slug = await newJourney(o); const c = await newTraveller();
    const r = (await post(c, acc('/bookings'), holdBody(slug, c)).expect(201)).body;
    expect(new Date(r.holdExpiresAt).getTime() - Date.now()).toBeLessThanOrEqual(3600_000);
    await put(o, adm('/settings'), { booking: { holdHours: 48 } }).expect(200);
  });
});

/* ================================================================== photo shop: watermark, private originals, delivery */
describe('photo shop', () => {
  const originalsDir = () => env.privateDir;
  it('lists photos with watermarked previews only and never exposes an original', async () => {
    const r = await request(app).get(pub('/shop/photos')).expect(200);
    expect(r.body).toHaveLength(12);
    const json = JSON.stringify(r.body);
    expect(json).not.toMatch(/originalPath|private|"original"/);
    const p = r.body[0];
    expect(p.personal).toBe(1400); expect(p.commercial).toBe(5900);
    const file = await request(app).get(p.previews[0].url).expect(200);
    expect(file.headers['content-type']).toBe('image/webp');
    expect(file.headers['cache-control']).toContain('immutable');
  });
  it('serves the private folder to nobody', async () => {
    const names = fs.readdirSync(originalsDir());
    expect(names.length).toBeGreaterThan(0);
    for (const n of names.slice(0, 3)) {
      for (const url of [`/uploads/${n}`, `/uploads/private/${n}`, `/uploads/../private/${n}`, `/uploads/%2e%2e/private/${n}`, `/private/${n}`, `/api/public/${n}`]) {
        const r = await request(app).get(url);
        expect(r.status, url).not.toBe(200);
      }
    }
  });
  it('uploads a 24 MP photo: original private and untouched, preview watermarked, small and free of EXIF and GPS', async () => {
    const o = await owner();
    const buf = await jpeg(6000, 4000);
    expect((await sharp(buf).metadata()).exif).toBeDefined(); // the test file really carries EXIF
    const noAuth = await request(app).post(adm('/shop/photos')).attach('file', buf, 'a.jpg').field('title_en', 'x').expect(401);
    expect(noAuth.status).toBe(401);
    const res = await o.agent.post(adm('/shop/photos')).set('X-CSRF-Token', o.csrf).field('title_en', 'Upload test').field('alt_en', 'Red square on green').field('place', 'Skoura').attach('file', buf, 'IMG_0001.jpg').expect(201);
    expect(res.body.id).toBe('upload-test');
    expect(JSON.stringify(res.body)).not.toMatch(/IMG_0001|private|original/i);
    const row = await prisma.shopPhoto.findUniqueOrThrow({ where: { slug: 'upload-test' } });
    // original: byte-identical, in the private folder, random name
    const stored = fs.readFileSync(path.join(originalsDir(), row.originalPath!));
    expect(stored.equals(buf)).toBe(true);
    expect(row.originalPath).not.toMatch(/upload|IMG/);
    // previews: capped at 1600 px, WebP, no metadata, watermark pixels present
    for (const pv of res.body.previews as { width: number; url: string }[]) {
      const file = path.join(env.publicDir, path.basename(pv.url.split('?')[0]));
      const m = await sharp(file).metadata();
      expect(m.format).toBe('webp'); expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(1600); expect(m.exif).toBeUndefined(); expect(m.icc).toBeUndefined();
      expect(fs.readFileSync(file).includes(Buffer.from('Secret Photographer'))).toBe(false);
    }
    const preview = path.join(env.publicDir, `${row.previewBase}-1600.webp`);
    const plain = await sharp(buf).resize({ width: 1600 }).webp({ quality: 80 }).toBuffer();
    const a = await sharp(preview).raw().toBuffer({ resolveWithObject: true });
    const b = await sharp(plain).raw().toBuffer({ resolveWithObject: true });
    let diff = 0; for (let i = 0; i < a.data.length; i += 3) diff += Math.abs(a.data[i] - b.data[i]);
    expect(diff / (a.data.length / 3)).toBeGreaterThan(2); // pixels were changed by the watermark
    expect(a.info.width).toBe(1600);
  });
  it('rejects files that are not photos, too small, or not decodable, even with an image name', async () => {
    const o = await owner();
    const up = (buf: Buffer, name: string) => o.agent.post(adm('/shop/photos')).set('X-CSRF-Token', o.csrf).field('title_en', 'Bad file').field('alt_en', 'bad file').attach('file', buf, name);
    expect((await up(Buffer.from('<?php echo 1; ?>'), 'shell.jpg').expect(400)).body.error.code).toBe('bad_image');
    expect((await up(await sharp({ create: { width: 100, height: 100, channels: 3, background: '#fff' } }).png().toBuffer(), 'tiny.png').expect(400)).body.error.code).toBe('image_small');
    expect((await up((await jpeg(1200, 800)).subarray(0, 800), 'cut.jpg').expect(400)).body.error.code).toBe('bad_image');
    expect(await prisma.shopPhoto.count({ where: { slug: 'bad-file' } })).toBe(0);
  });
  it('takes an order, waits for payment, then delivers the original through a limited expiring link', async () => {
    const o = await owner(); const email = `buyer${Date.now()}@test.example`;
    const order = await request(app).post(pub('/orders')).send({ name: 'Buyer One', email, items: [{ photo: 'kasbah-road', licence: 'personal' }, { photo: 'blue-alley', licence: 'commercial' }, { photo: 'kasbah-road', licence: 'commercial' }], acceptTerms: true }).expect(201);
    expect(order.body.status).toBe('waiting'); expect(order.body.items).toHaveLength(2);
    expect(order.body.total).toBe(5900 * 2); // one licence per photo: the last choice wins
    expect(order.body.ref).toMatch(/^TH-P-\d{4}$/);
    expect(lastMail(email, 'order-received')?.text).toContain(order.body.ref);
    expect(lastMail(email, 'order-links')).toBeUndefined(); // nothing is delivered before payment
    await request(app).post(pub('/orders/lookup')).send({ ref: order.body.ref, email: 'other@test.example' }).expect(404);
    expect((await request(app).post(pub('/orders/lookup')).send({ ref: order.body.ref, email }).expect(200)).body.status).toBe('waiting');
    await post(o, adm(`/orders/${order.body.ref}/paid`)).expect(200);
    const links = [...(lastMail(email, 'order-links')?.text.matchAll(/\/api\/public\/download\/([\w-]+)/g) ?? [])].map((m) => m[1]);
    expect(links).toHaveLength(2);
    const dl = await request(app).get(pub(`/download/${links[0]}`)).expect(200);
    expect(dl.headers['content-disposition']).toMatch(/attachment; filename="theo-hartley-(kasbah-road|blue-alley)-(personal|commercial)\.webp"/);
    expect(dl.headers['cache-control']).toContain('no-store');
    expect(Buffer.from(dl.body).length).toBeGreaterThan(1000);
    // each link works the allowed number of times (5), is logged, then stops
    for (let i = 1; i < 5; i += 1) await request(app).get(pub(`/download/${links[0]}`)).expect(200);
    expect((await request(app).get(pub(`/download/${links[0]}`)).expect(410)).body.error.code).toBe('link_used');
    expect(await prisma.downloadLog.count({ where: { token: { item: { order: { ref: order.body.ref } } } } })).toBe(5);
    expect((await request(app).post(pub('/orders/lookup')).send({ ref: order.body.ref, email })).body.downloadsUsed).toBe(5);
    // expiry and guessing
    await prisma.downloadToken.updateMany({ where: { item: { order: { ref: order.body.ref } } }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await request(app).get(pub(`/download/${links[1]}`)).expect(404);
    await request(app).get(pub('/download/not-a-real-token')).expect(404);
    // the owner can send fresh links; the old ones stay dead
    await post(o, adm(`/orders/${order.body.ref}/resend`)).expect(200);
    const fresh = /\/download\/([\w-]+)/.exec(lastMail(email, 'order-links')!.text)![1];
    await request(app).get(pub(`/download/${fresh}`)).expect(200);
    await request(app).get(pub(`/download/${links[0]}`)).expect(404);
  });
  it('does not deliver for an order that is cancelled or unpaid and keeps replays idempotent', async () => {
    const o = await owner(); const email = `buyer${Date.now()}@test.example`;
    const body = { name: 'Buyer Two', email, items: [{ photo: 'spice-stall', licence: 'personal' }], acceptTerms: true };
    const key = { 'Idempotency-Key': `order-${Date.now()}` };
    const first = await request(app).post(pub('/orders')).set(key).send(body).expect(201);
    const again = await request(app).post(pub('/orders')).set(key).send(body).expect(200);
    expect(again.body.ref).toBe(first.body.ref);
    await post(o, adm(`/orders/${first.body.ref}/cancel`)).expect(200);
    await post(o, adm(`/orders/${first.body.ref}/paid`)).expect(409);
    await request(app).post(pub('/orders')).send({ ...body, items: [{ photo: 'does-not-exist', licence: 'personal' }] }).expect(400);
    await request(app).post(pub('/orders')).send({ ...body, acceptTerms: false }).expect(400);
  });
  it('regenerates every preview with a new watermark version', async () => {
    const o = await owner();
    const before = (await request(app).get(pub('/shop/photos'))).body[0];
    const r = await post(o, adm('/shop/regenerate'), { opacity: 0.5 }).expect(200);
    expect(r.body.photos).toBeGreaterThanOrEqual(13); expect(r.body.version).toBeGreaterThan(1);
    const after = (await request(app).get(pub(`/shop/photos/${before.id}`))).body;
    expect(after.previews[0].url).not.toBe(before.previews[0].url); // new ?v= so caches refresh
    await request(app).get(after.previews[0].url).expect(200);
  });
  it('hides instead of deleting a photo that was ordered', async () => {
    const o = await owner();
    expect((await del(o, adm('/shop/photos/kasbah-road')).expect(409)).body.error.code).toBe('has_orders');
    await patch(o, adm('/shop/photos/kasbah-road'), { active: false }).expect(200);
    await request(app).get(pub('/shop/photos/kasbah-road')).expect(404);
    await patch(o, adm('/shop/photos/kasbah-road'), { active: true }).expect(200);
  });
});

/* ================================================================== gallery manager */
describe('gallery manager', () => {
  it('uploads, pins to a slot, reorders and deletes without any watermark', async () => {
    const o = await owner();
    const buf = await jpeg(3000, 2000);
    const up = await o.agent.post(adm('/gallery')).set('X-CSRF-Token', o.csrf).field('alt_en', 'A road in the Atlas').attach('file', buf, 'x.jpg').expect(201);
    expect(up.body.orientation).toBe('landscape'); expect(up.body.files.length).toBe(3);
    await o.agent.post(adm('/gallery')).set('X-CSRF-Token', o.csrf).attach('file', buf, 'x.jpg').expect(400); // alt text is required
    const id = up.body.id;
    const taken = (await o.agent.get(adm('/gallery'))).body.find((g: { slot: number }) => g.slot === 3);
    await patch(o, adm(`/gallery/${id}`), { slot: 3, focal: { x: 20, y: 70 } }).expect(200);
    expect((await prisma.galleryPhoto.findUniqueOrThrow({ where: { id: taken.id } })).slot).toBeNull(); // one photo per slot
    await patch(o, adm(`/gallery/${id}`), { slot: 41 }).expect(400);
    const all = (await o.agent.get(adm('/gallery'))).body.map((g: { id: string }) => g.id) as string[];
    await put(o, adm('/gallery/order'), { ids: [id, ...all.filter((x) => x !== id)] }).expect(200);
    expect((await request(app).get(pub('/gallery'))).body[0].id).toBe(id);
    const plain = await sharp(buf).resize({ width: 960 }).webp({ quality: 80 }).toBuffer();
    const stored = await sharp(path.join(env.publicDir, `${(await prisma.galleryPhoto.findUniqueOrThrow({ where: { id } })).base}-960.webp`)).raw().toBuffer();
    const ref = await sharp(plain).raw().toBuffer();
    let diff = 0; for (let i = 0; i < ref.length; i += 3) diff += Math.abs(ref[i] - stored[i]);
    expect(diff / (ref.length / 3)).toBeLessThan(2); // gallery photos are not watermarked
    await del(o, adm(`/gallery/${id}`)).expect(200);
    expect((await request(app).get(pub('/gallery'))).body.find((g: { id: string }) => g.id === id)).toBeUndefined();
  });
});

/* ================================================================== messages, privacy, journal */
describe('messages, privacy requests and journal', () => {
  it('stores a contact message, mails the owner and ignores bots', async () => {
    const r = await request(app).post(pub('/messages')).send({ name: 'Visitor', email: 'v@test.example', topic: 'Hello', body: 'Is there a journey in March?' }).expect(201);
    expect(r.body.ok).toBe(true);
    expect(outbox.some((m) => m.kind === 'contact' && m.text.includes('March'))).toBe(true);
    const before = await prisma.message.count();
    await request(app).post(pub('/messages')).send({ name: 'Bot', email: 'bot@test.example', topic: 'Spam', body: 'buy now please', website: 'http://spam' }).expect(201);
    expect(await prisma.message.count()).toBe(before); // honeypot: answered like normal, stored nowhere
    await request(app).post(pub('/messages')).send({ name: 'V', email: 'not-an-email', topic: 'x', body: 'hi' }).expect(400);
    const o = await owner();
    const list = (await o.agent.get(adm('/messages')).expect(200)).body;
    await patch(o, adm(`/messages/${list[0].id}`), { read: true, replied: true }).expect(200);
  });
  it('records a data request and a consent entry for the owner to process', async () => {
    await request(app).post(pub('/data-requests')).send({ email: 'p@test.example', kind: 'delete', details: 'Please delete my data' }).expect(201);
    await request(app).post(pub('/data-requests')).send({ email: 'p@test.example', kind: 'sell' }).expect(400);
    await request(app).post(pub('/consent')).send({ what: 'Analytics cookies' }).expect(201);
    const o = await owner();
    const list = (await o.agent.get(adm('/data-requests')).expect(200)).body;
    expect(list[0].status).toBe('open');
    expect((await patch(o, adm(`/data-requests/${list[0].id}`), { status: 'done' }).expect(200)).body.doneAt).toBeTruthy();
  });
  it('publishes journal posts only when asked', async () => {
    const o = await owner();
    const body = { slug: `post-${Date.now()}`, category: 'build', title: { en: 'Floor', fr: 'Plancher' }, excerpt: { en: 'e' }, body: { en: 'one\n\ntwo' }, published: false };
    await post(o, adm('/posts'), body).expect(201);
    await request(app).get(pub(`/posts/${body.slug}`)).expect(404);
    await put(o, adm(`/posts/${body.slug}`), { published: true }).expect(200);
    expect((await request(app).get(pub(`/posts/${body.slug}`)).expect(200)).body.title.fr).toBe('Plancher');
    expect((await request(app).get(pub('/posts'))).body.some((p: { slug: string }) => p.slug === body.slug)).toBe(true);
    expect((await request(app).get('/sitemap.xml')).text).toContain(`/en/journal/${body.slug}/`);
  });
});
