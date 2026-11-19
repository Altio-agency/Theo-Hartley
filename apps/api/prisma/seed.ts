// Seeds the database from the site's own data files so the API and the pages agree.
//   tsx prisma/seed.ts --catalog   owner account, journeys, shop photos, gallery (no people): used by the tests and by a real launch
//   tsx prisma/seed.ts             the same plus a demo set of travellers, bookings, orders and messages (never in production)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../src/db.js';
import { env } from '../src/env.js';
import { hashPassword } from '../src/auth.js';
import { journeys } from '@/data/journeys';
import { shopMeta, shopPhotos } from '@/data/site';
import { chapters } from '@/data/gallery';
import images from '@/data/images.json';
import { brand } from '@/data/brand.config';
import { bookingRef, priceBooking } from '@/lib/booking/pricing';
import { decode, ensureDirs, newId, savePrivate, writeDerivatives } from '../src/lib/images.js';
import { defaultSettings } from '../src/lib/settings.js';

const catalogOnly = process.argv.includes('--catalog');
const webImages = path.resolve(env.root, '../web/public/images');
type Img = { w: number; h: number; alt: { en: string; fr: string }; cap: { en: string; fr: string } };
const manifest = images as unknown as Record<string, Img>;

const H = 3600_000;
const ago = (ms: number) => new Date(Date.now() - ms);

async function main() {
  if (!catalogOnly && env.isProd) throw new Error('The demo data is never seeded in production. Run with --catalog.');
  ensureDirs();

  /* ---- owner */
  let ownerPassword = env.ownerPassword;
  let generated = false;
  if (!ownerPassword) { ownerPassword = `${crypto.randomBytes(9).toString('base64url')}-Aa1`; generated = true; }
  await prisma.user.upsert({
    where: { email: env.ownerEmail.toLowerCase() },
    create: { email: env.ownerEmail.toLowerCase(), firstName: env.ownerName.split(' ')[0] ?? 'Owner', lastName: env.ownerName.split(' ').slice(1).join(' ') || 'Owner', role: 'owner', passwordHash: await hashPassword(ownerPassword), emailVerified: true },
    update: {},
  });
  if (generated && !env.isTest) {
    fs.writeFileSync(path.join(env.root, '.first-login.txt'), `Owner sign-in\nEmail: ${env.ownerEmail}\nPassword: ${ownerPassword}\nChange it after the first sign-in.\n`, { mode: 0o600 });
    console.warn('Owner login written to apps/api/.first-login.txt (ignored by git)');
  }

  /* ---- settings */
  const d = defaultSettings();
  for (const key of Object.keys(d) as (keyof typeof d)[]) await prisma.setting.upsert({ where: { key }, create: { key, value: d[key] }, update: {} });

  /* ---- journeys */
  for (const j of journeys) {
    const data = { start: new Date(`${j.start}T08:00:00Z`), end: new Date(`${j.end}T18:00:00Z`), days: j.days, km: j.km, seats: j.seats, offlineSeats: j.taken, ownCap: j.ownCap, offlineOwn: j.ownTaken, price: j.price, ownPrice: j.ownPrice, status: j.status, cover: j.cover, towns: j.towns, stops: j.stops, plates: j.plates };
    await prisma.journey.upsert({ where: { slug: j.slug }, create: { slug: j.slug, ...data }, update: data });
  }

  /* ---- gallery: the order the site lays out (first 40 are the designed slots), then any remaining photos */
  if ((await prisma.galleryPhoto.count()) === 0) {
    const order = chapters.flatMap((c) => c.rows.flatMap((r) => r.items.map((i) => i.id)));
    let n = 0;
    for (const id of order) {
      const m = manifest[id]; if (!m) continue;
      n += 1;
      await prisma.galleryPhoto.create({ data: { base: id, w: m.w, h: m.h, orientation: m.w > m.h * 1.05 ? 'landscape' : m.h > m.w * 1.05 ? 'portrait' : 'square', alt: m.alt, caption: m.cap, tags: '', slot: n <= 40 ? n : null, sortOrder: n, seeded: true } });
    }
  }

  /* ---- shop photos: the 1600 px sample file of each is stored as the private "original"; previews get the real watermark */
  if ((await prisma.shopPhoto.count()) === 0) {
    const s = d;
    for (const id of shopPhotos) {
      const m = manifest[id]; const meta = shopMeta[id];
      const src = path.join(webImages, `${id}-1600.webp`);
      if (!m || !fs.existsSync(src)) continue;
      const buf = fs.readFileSync(src);
      const info = await decode(buf).catch(() => null);
      if (!info) continue;
      const previewBase = `s-${newId()}`;
      await writeDerivatives(buf, previewBase, env.publicDir, { watermark: { opacity: s.watermark.opacity } });
      await prisma.shopPhoto.create({ data: { slug: id, title: m.cap, alt: m.alt, place: meta.place, chapter: meta.chapter, takenAt: meta.time, orientation: info.orientation, w: info.w, h: info.h, previewBase, originalPath: savePrivate(buf, info.ext), watermarkVersion: s.watermark.version, seeded: true } });
    }
  }

  await prisma.counter.upsert({ where: { key: 'order' }, create: { key: 'order', value: 45 }, update: {} });
  if (catalogOnly) return;

  /* ---- demo people (never in production) */
  const mk = async (first: string, last: string, country: string, email: string, password = 'DemoPass-2026') =>
    prisma.user.upsert({ where: { email }, create: { email, firstName: first, lastName: last, country, whatsapp: '+212 6 00 00 00 00', passwordHash: await hashPassword(password), emailVerified: true, newsletter: true, createdAt: ago(60 * 24 * H) }, update: {} });
  const u1 = await mk('Imane', 'Berrada', 'Morocco', brand.demoUser.email, brand.demoUser.password);
  const u2 = await mk('Ahmed', 'Lahlou', 'Morocco', 'ahmed@example.test');
  const u3 = await mk('Sam', 'Whitfield', 'United Kingdom', 'sam@example.test');
  const u4 = await mk('Marie', 'Lefèvre', 'France', 'marie@example.test');
  const u5 = await mk('Jonas', 'Keller', 'Germany', 'jonas@example.test');
  await prisma.user.upsert({ where: { email: brand.demoAdmin.email }, create: { email: brand.demoAdmin.email, firstName: 'Staff', lastName: 'Member', role: 'staff', passwordHash: await hashPassword(brand.demoAdmin.password), emailVerified: true }, update: {} });

  if ((await prisma.booking.count()) === 0) {
    const jr = async (slug: string) => prisma.journey.findUniqueOrThrow({ where: { slug } });
    const add = async (user: typeof u1, slug: string, kind: 'seat' | 'own_vehicle', party: number, status: string, seats: number[], createdAgo: number, holdLeft?: number) => {
      const j = await jr(slug); const p = priceBooking(j, kind, party);
      const seq = await prisma.counter.upsert({ where: { key: 'booking' }, create: { key: 'booking', value: 1 }, update: { value: { increment: 1 } } });
      await prisma.booking.create({ data: { ref: bookingRef(slug, seq.value, new Date()), userId: user.id, journeyId: j.id, kind, party, seatNumbers: seats.join(','), status, total: p.total, deposit: p.deposit, createdAt: ago(createdAgo), holdExpiresAt: status === 'held' ? new Date(Date.now() + (holdLeft ?? 24 * H)) : null, depositPaidAt: ['confirmed', 'completed'].includes(status) ? ago(createdAgo - H) : null, traveller: { firstName: user.firstName, lastName: user.lastName, email: user.email, whatsapp: user.whatsapp, nationality: user.country, emergencyName: '[Full name]', emergencyPhone: '[Phone number]', dietary: '', notes: '' }, termsVersion: 'Terms of travel v1.2', history: [{ at: ago(createdAgo).toISOString(), text: 'Booking created' }] } });
    };
    await add(u1, 'tangier-merzouga', 'seat', 1, 'held', [4], 2 * H, 46 * H);
    await add(u2, 'tangier-merzouga', 'seat', 2, 'held', [5, 6], 43 * H, 5 * H);
    await add(u3, 'tangier-merzouga', 'seat', 1, 'confirmed', [7], 96 * H);
    await add(u4, 'tangier-merzouga', 'own_vehicle', 2, 'confirmed', [], 144 * H);
    await add(u1, 'blue-city-rif', 'seat', 1, 'confirmed', [9], 96 * H);
    await add(u5, 'blue-city-rif', 'seat', 1, 'confirmed', [8], 120 * H);
    await add(u1, 'anti-atlas-loop', 'seat', 1, 'completed', [2], 2400 * H);
  }
  await prisma.message.createMany({ data: [
    { name: 'Lea Dubois', email: 'lea@example.test', topic: 'A question about a journey', body: 'Hello, is the January route suitable for a first-time solo traveller?', read: false },
    { name: 'Studio Lune', email: 'studio@example.test', topic: 'A question about a photograph', body: 'Does the commercial licence cover a printed catalogue?', read: true },
  ] });
  console.warn('Demo data seeded. Travellers use the password from brand.config; do not run this seed in production.');
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
