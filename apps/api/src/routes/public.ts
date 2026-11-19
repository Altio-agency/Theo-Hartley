import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { loadSession } from '../auth.js';
import { limits } from '../security.js';
import { getSettings } from '../lib/settings.js';
import { sendMail } from '../lib/mailer.js';
import { botSuspected, emailSchema, h, hashIp, notFound, parse } from '../lib/util.js';
import { availability, expireStaleHolds, journeyDto } from '../services/booking.js';
import { claimDownload, createOrder, orderDto, shopPhotoDto } from '../services/shop.js';

export const pub = Router();
// Public reads: 120 a minute per address. Downloads have their own, stricter limit.
pub.use((req, res, next) => (req.method === 'GET' && !req.path.startsWith('/download') ? limits.read(req, res, next) : next()));

/* ---------------------------------------------------------------- site facts (rules and prices the pages show) */
pub.get('/site', limits.lookup, h(async (_req, res) => {
  const s = await getSettings();
  res.json({ booking: { maxParty: s.booking.maxParty, holdHours: s.booking.holdHours, depositPercent: s.booking.depositPercent, balanceDueDays: s.booking.balanceDueDays, maxActive: s.booking.maxActive, breakAfter: s.booking.breakAfter, breakMonths: s.booking.breakMonths, freeCancelDays: s.booking.freeCancelDays, termsVersion: s.booking.termsVersion }, shop: s.shop, contact: s.contact });
}));

/* ---------------------------------------------------------------- journeys with live availability */
pub.get('/journeys', h(async (_req, res) => {
  await expireStaleHolds();
  const rows = await prisma.journey.findMany({ where: { status: { not: 'draft' } }, orderBy: { start: 'asc' } });
  res.json(await Promise.all(rows.map(async (j) => journeyDto(j, await availability(prisma, j)))));
}));

pub.get('/journeys/:slug', h(async (req, res) => {
  await expireStaleHolds();
  const j = await prisma.journey.findUnique({ where: { slug: String(req.params.slug) } });
  if (!j || j.status === 'draft') throw notFound('Journey not found');
  res.json(journeyDto(j, await availability(prisma, j)));
}));

/* ---------------------------------------------------------------- gallery and journal */
const galleryUrl = (g: { base: string; seeded: boolean; w: number }, w: number) => (g.seeded ? `/images/${g.base}-${w}.webp` : `/uploads/${g.base}-${w}.webp`);
pub.get('/gallery', h(async (_req, res) => {
  const rows = await prisma.galleryPhoto.findMany({ orderBy: { sortOrder: 'asc' } });
  res.json(rows.map((g, i) => ({
    id: g.id, order: i + 1, slot: g.slot ?? undefined, alt: g.alt, caption: g.caption, tags: g.tags ? g.tags.split(',') : [], orientation: g.orientation, w: g.w, h: g.h,
    focal: { x: g.focalX, y: g.focalY }, files: [480, 960, 1600].filter((w) => w <= Math.max(480, g.w)).map((w) => ({ width: w, url: galleryUrl(g, w) })),
  })));
}));

pub.get('/posts', h(async (_req, res) => {
  const rows = await prisma.post.findMany({ where: { published: true }, orderBy: { publishedAt: 'desc' } });
  res.json(rows.map((p) => ({ slug: p.slug, category: p.category, title: p.title, excerpt: p.excerpt, cover: p.cover, minutes: p.minutes, date: (p.publishedAt ?? p.createdAt).toISOString().slice(0, 10) })));
}));
pub.get('/posts/:slug', h(async (req, res) => {
  const p = await prisma.post.findUnique({ where: { slug: String(req.params.slug) } });
  if (!p || !p.published) throw notFound('Post not found');
  res.json({ slug: p.slug, category: p.category, title: p.title, excerpt: p.excerpt, body: p.body, cover: p.cover, minutes: p.minutes, date: (p.publishedAt ?? p.createdAt).toISOString().slice(0, 10) });
}));

/* ---------------------------------------------------------------- photo shop (previews only; originals are never reachable here) */
pub.get('/shop/photos', h(async (req, res) => {
  const s = await getSettings();
  const where = { active: true, ...(req.query.chapter ? { chapter: String(req.query.chapter) } : {}), ...(req.query.orientation ? { orientation: String(req.query.orientation) } : {}), ...(req.query.journey ? { journeySlug: String(req.query.journey) } : {}) };
  const rows = await prisma.shopPhoto.findMany({ where, orderBy: { createdAt: 'desc' } });
  res.json(rows.map((p) => shopPhotoDto(p, s)));
}));
pub.get('/shop/photos/:slug', h(async (req, res) => {
  const p = await prisma.shopPhoto.findUnique({ where: { slug: String(req.params.slug) } });
  if (!p || !p.active) throw notFound('Photo not found');
  res.json(shopPhotoDto(p, await getSettings()));
}));

const orderSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  items: z.array(z.object({ photo: z.string().min(1).max(80), licence: z.enum(['personal', 'commercial']) })).min(1).max(40),
  acceptTerms: z.literal(true),
  website: z.string().max(0).optional(), // honeypot: real visitors never fill this
});

pub.post('/orders', limits.order, h(async (req, res) => {
  const body = parse(orderSchema, req.body);
  const session = await loadSession(req).catch(() => null);
  const idem = req.get('idempotency-key')?.slice(0, 80);
  const { order, replay } = await createOrder({ name: body.name, email: body.email, items: body.items, userId: session?.userId, idemKey: idem });
  await prisma.consentLog.create({ data: { userId: session?.userId, email: body.email, what: 'Terms of sale accepted', ipHash: hashIp(req.ip ?? '') } });
  res.status(replay ? 200 : 201).json(await orderDto(order));
}));

/** Order lookup by reference and email: lets a guest buyer see the status without an account. */
pub.post('/orders/lookup', limits.lookup, h(async (req, res) => {
  const { ref, email } = parse(z.object({ ref: z.string().trim().max(30), email: emailSchema }), req.body);
  const o = await prisma.order.findUnique({ where: { ref }, include: { items: { include: { photo: { select: { slug: true } } } } } });
  if (!o || o.email !== email) throw notFound('No order found with these details');
  res.json(await orderDto(o));
}));

pub.get('/download/:token', limits.download, h(async (req, res) => {
  const { file, name } = await claimDownload(String(req.params.token).slice(0, 100), hashIp(req.ip ?? ''));
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' });
  res.download(file, name);
}));

/* ---------------------------------------------------------------- contact, privacy requests, consent */
const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  topic: z.string().trim().min(2).max(120),
  body: z.string().trim().min(5).max(4000),
  website: z.string().optional(), startedAt: z.number().optional(),
});
pub.post('/messages', limits.form, h(async (req, res) => {
  if (botSuspected(req.body)) return void res.status(201).json({ ok: true }); // bots get a normal answer and nothing is stored
  const m = parse(contactSchema, req.body);
  await prisma.message.create({ data: { name: m.name, email: m.email, topic: m.topic, body: m.body, ipHash: hashIp(req.ip ?? '') } });
  const s = await getSettings();
  await sendMail({ to: s.contact.email, kind: 'contact', subject: `New message: ${m.topic}`, text: `From ${m.name} <${m.email}>\n\n${m.body}` });
  res.status(201).json({ ok: true });
}));

const requestSchema = z.object({ email: emailSchema, kind: z.enum(['access', 'export', 'delete', 'correct', 'object']), details: z.string().trim().max(2000).default(''), website: z.string().optional(), startedAt: z.number().optional() });
pub.post('/data-requests', limits.form, h(async (req, res) => {
  if (botSuspected(req.body)) return void res.status(201).json({ ok: true });
  const r = parse(requestSchema, req.body);
  await prisma.dataRequest.create({ data: { email: r.email, kind: r.kind, details: r.details, dueAt: new Date(Date.now() + 30 * 86_400_000) } }); // answer within 30 days
  res.status(201).json({ ok: true });
}));

pub.post('/consent', limits.form, h(async (req, res) => {
  const { what } = parse(z.object({ what: z.string().trim().min(2).max(120) }), req.body);
  await prisma.consentLog.create({ data: { what, ipHash: hashIp(req.ip ?? '') } });
  res.status(201).json({ ok: true });
}));
