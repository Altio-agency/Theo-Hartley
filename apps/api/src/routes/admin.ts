import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { Prisma } from '../../prisma/client/index.js';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { ROLES, attemptLogin, audit, checkPassword, createSession, endSession, failSecondFactor, hashPassword, newTotpSecret, otpauthUrl, passwordProblems, requireAuth, verifyTotp, verifyTotpOnce } from '../auth.js';
import { limits } from '../security.js';
import { clearSettingsCache, getSettings, saveSettings, settingsSchema } from '../lib/settings.js';
import { HttpError, bad, conflict, csvCell, emailSchema, h, lt, notFound, parse, slugSchema } from '../lib/util.js';
import { decode, newId, removeDerivatives, savePrivate, writeDerivatives } from '../lib/images.js';
import { availability, bookingDto, cancelBooking, completeFinished, confirmDeposit, expireStaleHolds, extendHold, journeyDto, limitFor, pushHistory, setBookingStatus } from '../services/booking.js';
import { markPaid, orderDto, regeneratePreviews, resendLinks, shopPhotoDto } from '../services/shop.js';

export const admin = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 1, fields: 30 } });
const jsonInput = (v: unknown) => v as Prisma.InputJsonValue;
const who = (req: { user?: { name: string } }) => req.user?.name ?? 'Owner';
const log = (req: Parameters<typeof audit>[0], action: string, entity: string, id?: string, detail = '') => audit(req, action, entity, id, detail);

/* ---------------------------------------------------------------- sign in (staff and owner only) */
admin.post('/auth/login', limits.auth, h(async (req, res) => {
  const { email, password, code } = parse(z.object({ email: emailSchema, password: z.string().max(200), code: z.string().max(10).optional() }), req.body);
  const user = await attemptLogin(email, password);
  if (!ROLES.ops.includes(user.role as never)) throw new HttpError(401, 'Wrong email or password', 'bad_credentials');
  if (user.totpEnabled && user.totpSecret) {
    if (!code) throw new HttpError(401, 'Enter the code from your authenticator app', 'totp_required');
    if (!verifyTotpOnce(user.id, user.totpSecret, code)) { await failSecondFactor(user.id); throw new HttpError(401, 'That code is not valid', 'bad_code'); }
  }
  await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastSeenAt: new Date() } });
  const csrf = await createSession(res, user.id, req, user.role);
  await audit(null, 'Signed in', 'session', user.id, '', { id: user.id, name: `${user.firstName} ${user.lastName}`.trim(), role: user.role });
  res.json({ user: { id: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`.trim(), role: user.role, totpEnabled: user.totpEnabled }, csrf });
}));
admin.post('/auth/logout', h(async (req, res) => { await endSession(req, res); res.json({ ok: true }); }));

admin.use(requireAuth(ROLES.ops));
const owner = requireAuth(ROLES.money);

admin.get('/auth/me', h(async (req, res) => res.json({ user: req.user, csrf: req.csrf })));

admin.post('/auth/password', limits.auth, h(async (req, res) => {
  const b = parse(z.object({ current: z.string().max(200), next: z.string().max(200).superRefine((v, c) => { const p = passwordProblems(v); if (p) c.addIssue({ code: 'custom', message: p }); }) }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await checkPassword(u.passwordHash, b.current))) throw new HttpError(401, 'The current password is wrong', 'bad_credentials');
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(b.next) } });
  await prisma.session.deleteMany({ where: { userId: u.id, id: { not: req.sid! } } });
  await log(req, 'Changed password', 'user', u.id);
  res.json({ ok: true });
}));

/* second factor: setup returns the secret once, enabling needs a valid code, disabling needs the password and a code */
admin.post('/auth/totp/setup', h(async (req, res) => {
  const secret = newTotpSecret();
  await prisma.user.update({ where: { id: req.user!.id }, data: { totpSecret: secret, totpEnabled: false } });
  res.json({ secret, otpauth: otpauthUrl(req.user!.email, secret) });
}));
admin.post('/auth/totp/enable', limits.auth, h(async (req, res) => {
  const { code } = parse(z.object({ code: z.string().max(10) }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!u.totpSecret || !verifyTotpOnce(u.id, u.totpSecret, code)) throw bad('That code is not valid', 'bad_code');
  await prisma.user.update({ where: { id: u.id }, data: { totpEnabled: true } });
  await log(req, 'Turned on two-step sign-in', 'user', u.id);
  res.json({ ok: true });
}));
admin.post('/auth/totp/disable', limits.auth, h(async (req, res) => {
  const { password, code } = parse(z.object({ password: z.string().max(200), code: z.string().max(10) }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await checkPassword(u.passwordHash, password)) || !u.totpSecret || !verifyTotp(u.totpSecret, code)) throw new HttpError(401, 'Password or code is wrong', 'bad_credentials');
  await prisma.user.update({ where: { id: u.id }, data: { totpEnabled: false, totpSecret: null } });
  await log(req, 'Turned off two-step sign-in', 'user', u.id);
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- overview */
admin.get('/overview', h(async (req, res) => {
  await expireStaleHolds(); await completeFinished();
  const [held, confirmed, unpaid, unread, requests, next] = await Promise.all([
    prisma.booking.count({ where: { status: 'held' } }), prisma.booking.count({ where: { status: 'confirmed' } }),
    prisma.order.count({ where: { status: 'waiting' } }), prisma.message.count({ where: { read: false } }), prisma.dataRequest.count({ where: { status: 'open' } }),
    prisma.journey.findFirst({ where: { status: 'open', start: { gt: new Date() } }, orderBy: { start: 'asc' } }),
  ]);
  const base = { held, confirmed, unpaidOrders: unpaid, unreadMessages: unread, openDataRequests: requests, nextJourney: next ? journeyDto(next, await availability(prisma, next)) : null };
  if (req.user!.role !== 'owner') return void res.json(base);
  const [paid, deposits] = await Promise.all([prisma.order.aggregate({ where: { status: 'paid' }, _sum: { total: true } }), prisma.booking.aggregate({ where: { status: { in: ['confirmed', 'completed'] } }, _sum: { deposit: true, total: true } })]);
  res.json({ ...base, revenue: { photos: paid._sum.total ?? 0, deposits: deposits._sum.deposit ?? 0, bookedTotal: deposits._sum.total ?? 0 } });
}));

/* ---------------------------------------------------------------- journeys */
const stopSchema = z.object({ day: z.string().max(3), key: z.string().max(40), km: z.number().int().min(0).max(5000), photo: z.string().max(80), rest: z.boolean().optional() });
const journeySchema = z.object({
  slug: slugSchema, title: lt.optional(),
  start: z.iso.date(), end: z.iso.date(), days: z.number().int().min(1).max(60), km: z.number().int().min(0).max(20000),
  seats: z.number().int().min(1).max(30), offlineSeats: z.number().int().min(0).max(30).default(0), ownCap: z.number().int().min(0).max(60), offlineOwn: z.number().int().min(0).max(60).default(0),
  price: z.number().int().min(0).max(10_000_000), ownPrice: z.number().int().min(0).max(10_000_000),
  status: z.enum(['draft', 'open', 'full', 'closed', 'done']), cover: z.string().max(80).default(''),
  towns: z.array(z.string().max(60)).max(20).default([]), stops: z.array(stopSchema).max(60).default([]), plates: z.array(z.string().max(80)).max(20).default([]),
});
const checkJourney = (j: { start: string; end: string; seats: number; offlineSeats: number; ownCap: number; offlineOwn: number }) => {
  if (j.end < j.start) throw bad('The end date is before the start date', 'dates');
  if (j.offlineSeats > j.seats || j.offlineOwn > j.ownCap) throw bad('More places sold offline than the journey has', 'capacity');
};

admin.get('/journeys', h(async (_req, res) => {
  await expireStaleHolds();
  const rows = await prisma.journey.findMany({ orderBy: { start: 'asc' } });
  res.json(await Promise.all(rows.map(async (j) => ({ ...journeyDto(j, await availability(prisma, j)), offlineSeats: j.offlineSeats, offlineOwn: j.offlineOwn }))));
}));

admin.post('/journeys', h(async (req, res) => {
  const b = parse(journeySchema, req.body);
  checkJourney(b);
  if (await prisma.journey.findUnique({ where: { slug: b.slug } })) throw conflict('A journey with this address already exists', 'slug_taken');
  const j = await prisma.journey.create({ data: { ...b, title: b.title ? jsonInput(b.title) : undefined, start: new Date(b.start), end: new Date(b.end), towns: b.towns, stops: b.stops, plates: b.plates } });
  await log(req, 'Created journey', 'journey', j.slug);
  res.status(201).json(journeyDto(j, await availability(prisma, j)));
}));

admin.put('/journeys/:slug', h(async (req, res) => {
  const slug = String(req.params.slug);
  const cur = await prisma.journey.findUnique({ where: { slug } });
  if (!cur) throw notFound('Journey not found');
  const b = parse(journeySchema.partial(), req.body);
  const merged = { start: b.start ?? cur.start.toISOString().slice(0, 10), end: b.end ?? cur.end.toISOString().slice(0, 10), seats: b.seats ?? cur.seats, offlineSeats: b.offlineSeats ?? cur.offlineSeats, ownCap: b.ownCap ?? cur.ownCap, offlineOwn: b.offlineOwn ?? cur.offlineOwn };
  checkJourney(merged);
  if ((b.price !== undefined && b.price !== cur.price) || (b.ownPrice !== undefined && b.ownPrice !== cur.ownPrice)) {
    if (req.user!.role !== 'owner') throw new HttpError(403, 'Only the owner can change prices', 'forbidden');
  }
  const av = await availability(prisma, cur);
  if (merged.seats < Math.max(0, ...av.takenSeats) || merged.seats < cur.seats - av.seatsLeft) throw conflict('There are more seats booked than the new number of seats', 'capacity');
  if (merged.ownCap < cur.ownCap - av.ownLeft) throw conflict('There are more convoy spots booked than the new number', 'capacity');
  const { slug: newSlug, title, start, end, ...rest } = b;
  if (newSlug && newSlug !== cur.slug) throw bad('The address of a journey cannot change once it exists', 'slug_locked');
  const j = await prisma.journey.update({ where: { id: cur.id }, data: { ...rest, ...(title ? { title: jsonInput(title) } : {}), ...(start ? { start: new Date(start) } : {}), ...(end ? { end: new Date(end) } : {}) } });
  await log(req, 'Edited journey', 'journey', slug);
  res.json(journeyDto(j, await availability(prisma, j)));
}));

admin.delete('/journeys/:slug', owner, h(async (req, res) => {
  const j = await prisma.journey.findUnique({ where: { slug: String(req.params.slug) }, include: { _count: { select: { bookings: true } } } });
  if (!j) throw notFound('Journey not found');
  if (j._count.bookings > 0) throw conflict('This journey has bookings. Close it instead of deleting it.', 'has_bookings');
  await prisma.journey.delete({ where: { id: j.id } });
  await log(req, 'Deleted journey', 'journey', j.slug);
  res.json({ ok: true });
}));

admin.get('/journeys/:slug/passengers', h(async (req, res) => {
  await expireStaleHolds();
  const j = await prisma.journey.findUnique({ where: { slug: String(req.params.slug) } });
  if (!j) throw notFound('Journey not found');
  const rows = await prisma.booking.findMany({ where: { journeyId: j.id, status: { in: ['held', 'confirmed', 'completed'] } }, orderBy: { createdAt: 'asc' } });
  const list = rows.map((b) => { const t = b.traveller as Record<string, string>; return { ref: b.ref, status: b.status, kind: b.kind, party: b.party, seats: b.seatNumbers, name: `${t.firstName} ${t.lastName}`, whatsapp: t.whatsapp, email: t.email, nationality: t.nationality, emergency: `${t.emergencyName} ${t.emergencyPhone}`, dietary: t.dietary, notes: t.notes }; });
  if (req.query.format === 'csv') {
    const head = ['Reference', 'Status', 'Type', 'People', 'Seats', 'Name', 'WhatsApp', 'Email', 'Nationality', 'Emergency contact', 'Dietary', 'Notes'];
    const csv = [head.map(csvCell).join(','), ...list.map((r) => [r.ref, r.status, r.kind, r.party, r.seats, r.name, r.whatsapp, r.email, r.nationality, r.emergency, r.dietary, r.notes].map(csvCell).join(','))].join('\r\n');
    return void res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="passengers-${j.slug}.csv"` }).send(`﻿${csv}`);
  }
  res.json(list);
}));

/* ---------------------------------------------------------------- bookings */
admin.get('/bookings', h(async (req, res) => {
  await expireStaleHolds(); await completeFinished();
  const q = String(req.query.q ?? '').trim().slice(0, 80);
  const where: Prisma.BookingWhereInput = {
    ...(req.query.status ? { status: String(req.query.status) } : {}),
    ...(req.query.journey ? { journey: { slug: String(req.query.journey) } } : {}),
    ...(q ? { OR: [{ ref: { contains: q } }, { user: { email: { contains: q.toLowerCase() } } }, { user: { lastName: { contains: q } } }] } : {}),
  };
  const rows = await prisma.booking.findMany({ where, include: { journey: { select: { slug: true } }, user: { select: { firstName: true, lastName: true, email: true } } }, orderBy: { createdAt: 'desc' }, take: 300 });
  res.json(rows.map((b) => ({ ...bookingDto(b, true), customer: { name: `${b.user.firstName} ${b.user.lastName}`.trim(), email: b.user.email } })));
}));

const bookingByRef = async (ref: string) => {
  const b = await prisma.booking.findUnique({ where: { ref }, include: { journey: { select: { slug: true } }, user: { select: { id: true, firstName: true, lastName: true, email: true } } } });
  if (!b) throw notFound('Booking not found');
  return b;
};
const sendBooking = async (ref: string) => { const b = await bookingByRef(ref); return { ...bookingDto(b, true), customer: { id: b.user.id, name: `${b.user.firstName} ${b.user.lastName}`.trim(), email: b.user.email } }; };

admin.get('/bookings/:ref', h(async (req, res) => { await expireStaleHolds(); res.json(await sendBooking(String(req.params.ref))); }));
admin.post('/bookings/:ref/confirm', owner, h(async (req, res) => { const ref = String(req.params.ref); await confirmDeposit(ref, who(req)); await log(req, 'Confirmed booking', 'booking', ref, 'Deposit received'); res.json(await sendBooking(ref)); }));
admin.post('/bookings/:ref/cancel', h(async (req, res) => { const ref = String(req.params.ref); const r = await cancelBooking(ref, who(req)); await log(req, 'Cancelled booking', 'booking', ref); res.json({ ...(await sendBooking(ref)), refundEligible: r.refundEligible }); }));
admin.post('/bookings/:ref/extend', h(async (req, res) => { const ref = String(req.params.ref); const { hours } = parse(z.object({ hours: z.number().int().min(1).max(168).default(24) }), req.body); await extendHold(ref, hours, who(req)); await log(req, 'Extended hold', 'booking', ref, `${hours} h`); res.json(await sendBooking(ref)); }));
admin.post('/bookings/:ref/status', h(async (req, res) => { const ref = String(req.params.ref); const { status } = parse(z.object({ status: z.enum(['completed', 'no_show']) }), req.body); await setBookingStatus(ref, status, who(req)); await log(req, `Marked ${status}`, 'booking', ref); res.json(await sendBooking(ref)); }));
admin.put('/bookings/:ref/note', h(async (req, res) => {
  const ref = String(req.params.ref); const { note } = parse(z.object({ note: z.string().max(1000) }), req.body);
  const b = await bookingByRef(ref);
  await prisma.booking.update({ where: { id: b.id }, data: { adminNote: note || null, history: jsonInput(pushHistory(b.history, `Note edited by ${who(req)}`)) } });
  await log(req, 'Edited booking note', 'booking', ref);
  res.json(await sendBooking(ref));
}));

/* ---------------------------------------------------------------- customers */
admin.get('/customers', h(async (_req, res) => {
  const rows = await prisma.user.findMany({ where: { role: 'customer' }, include: { _count: { select: { bookings: true, orders: true } } }, orderBy: { createdAt: 'desc' }, take: 500 });
  res.json(await Promise.all(rows.map(async (u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`.trim(), email: u.email, country: u.country, emailVerified: u.emailVerified, createdAt: u.createdAt.toISOString(), lastSeenAt: u.lastSeenAt.toISOString(), bookings: u._count.bookings, orders: u._count.orders, limit: await limitFor(prisma, u.id), limitOverride: u.limitOverride ?? undefined }))));
}));
/** Waives the booking limit for one person. A written reason is required and the change is logged. */
admin.put('/customers/:id/limit-override', owner, h(async (req, res) => {
  const { note } = parse(z.object({ note: z.string().trim().min(3).max(300).nullable() }), req.body);
  const u = await prisma.user.findFirst({ where: { id: String(req.params.id), role: 'customer' } });
  if (!u) throw notFound('Customer not found');
  await prisma.user.update({ where: { id: u.id }, data: { limitOverride: note } });
  await log(req, note ? 'Overrode booking limit' : 'Removed limit override', 'user', u.id, note ?? '');
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- gallery (no watermark: these are the story photos) */
const galleryRow = (g: { id: string; base: string; seeded: boolean; w: number; h: number; orientation: string; alt: unknown; caption: unknown; tags: string; focalX: number; focalY: number; slot: number | null; sortOrder: number }) => ({
  id: g.id, order: g.sortOrder, slot: g.slot, alt: g.alt, caption: g.caption, tags: g.tags ? g.tags.split(',') : [], orientation: g.orientation, w: g.w, h: g.h, focal: { x: g.focalX, y: g.focalY }, seeded: g.seeded,
  files: [480, 960, 1600].filter((w) => w <= Math.max(480, g.w)).map((w) => ({ width: w, url: g.seeded ? `/images/${g.base}-${w}.webp` : `/uploads/${g.base}-${w}.webp` })),
});
const field = (b: Record<string, unknown>, k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '');

admin.get('/gallery', h(async (_req, res) => { res.json((await prisma.galleryPhoto.findMany({ orderBy: { sortOrder: 'asc' } })).map(galleryRow)); }));

admin.post('/gallery', upload.single('file'), h(async (req, res) => {
  if (!req.file) throw bad('Choose a photo to upload', 'no_file');
  const altEn = field(req.body, 'alt_en');
  if (altEn.length < 3) throw bad('Describe the photo in a short alt text (English)', 'alt_required');
  const meta = await decode(req.file.buffer);
  const base = `g-${newId()}`;
  await writeDerivatives(req.file.buffer, base, env.publicDir);
  const max = await prisma.galleryPhoto.aggregate({ _max: { sortOrder: true } });
  const g = await prisma.galleryPhoto.create({ data: { base, w: meta.w, h: meta.h, orientation: meta.orientation, alt: { en: altEn, fr: field(req.body, 'alt_fr') || altEn }, caption: { en: field(req.body, 'caption_en'), fr: field(req.body, 'caption_fr') || field(req.body, 'caption_en') }, tags: field(req.body, 'tags'), sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  await log(req, 'Uploaded gallery photo', 'gallery', g.id);
  res.status(201).json(galleryRow(g));
}));

admin.put('/gallery/order', h(async (req, res) => {
  const { ids } = parse(z.object({ ids: z.array(z.string()).min(1).max(2000) }), req.body);
  await prisma.$transaction(ids.map((id, i) => prisma.galleryPhoto.update({ where: { id }, data: { sortOrder: i + 1 } })));
  await log(req, 'Reordered gallery', 'gallery', undefined, `${ids.length} photos`);
  res.json({ ok: true });
}));

admin.patch('/gallery/:id', h(async (req, res) => {
  const b = parse(z.object({ alt: lt.refine((a) => a.en.trim().length >= 3, 'Alt text is required'), caption: lt, tags: z.array(z.string().trim().max(30)).max(10), focal: z.object({ x: z.number().int().min(0).max(100), y: z.number().int().min(0).max(100) }), slot: z.number().int().min(1).max(40).nullable() }).partial(), req.body);
  const id = String(req.params.id);
  if (b.slot) await prisma.galleryPhoto.updateMany({ where: { slot: b.slot, id: { not: id } }, data: { slot: null } }); // one photo per slot
  const g = await prisma.galleryPhoto.update({ where: { id }, data: { ...(b.alt ? { alt: jsonInput(b.alt) } : {}), ...(b.caption ? { caption: jsonInput(b.caption) } : {}), ...(b.tags ? { tags: b.tags.join(',') } : {}), ...(b.focal ? { focalX: b.focal.x, focalY: b.focal.y } : {}), ...(b.slot !== undefined ? { slot: b.slot } : {}) } }).catch(() => { throw notFound('Photo not found'); });
  await log(req, 'Edited gallery photo', 'gallery', id);
  res.json(galleryRow(g));
}));

admin.delete('/gallery/:id', h(async (req, res) => {
  const g = await prisma.galleryPhoto.findUnique({ where: { id: String(req.params.id) } });
  if (!g) throw notFound('Photo not found');
  await prisma.galleryPhoto.delete({ where: { id: g.id } });
  if (!g.seeded) removeDerivatives(g.base, env.publicDir);
  await log(req, 'Deleted gallery photo', 'gallery', g.id);
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- photo shop (money: owner only for changes) */
admin.get('/shop/photos', h(async (_req, res) => {
  const s = await getSettings();
  const rows = await prisma.shopPhoto.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { items: true } } } });
  res.json(rows.map((p) => ({ ...shopPhotoDto(p, s), sales: p._count.items, watermarkVersion: p.watermarkVersion })));
}));

const price = z.coerce.number().int().min(0).max(10_000_000);
admin.post('/shop/photos', owner, upload.single('file'), h(async (req, res) => {
  if (!req.file) throw bad('Choose a photo to upload', 'no_file');
  const b = req.body as Record<string, unknown>;
  const titleEn = field(b, 'title_en');
  const altEn = field(b, 'alt_en');
  if (titleEn.length < 2 || altEn.length < 3) throw bad('A title and an alt text are required', 'text_required');
  const meta = await decode(req.file.buffer);
  const s = await getSettings();
  const slug = slugSchema.safeParse(field(b, 'slug') || titleEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).data;
  if (!slug) throw bad('Could not make an address from the title', 'slug');
  if (await prisma.shopPhoto.findUnique({ where: { slug } })) throw conflict('A photo with this address exists already', 'slug_taken');
  const previewBase = `s-${newId()}`;
  await writeDerivatives(req.file.buffer, previewBase, env.publicDir, { watermark: { opacity: s.watermark.opacity } }); // first: a file that fails to decode leaves nothing behind
  const originalPath = savePrivate(req.file.buffer, meta.ext); // untouched original, private folder
  const p = await prisma.shopPhoto.create({
    data: {
      slug, title: { en: titleEn, fr: field(b, 'title_fr') || titleEn }, alt: { en: altEn, fr: field(b, 'alt_fr') || altEn }, place: field(b, 'place'), chapter: field(b, 'chapter'), takenAt: field(b, 'takenAt'),
      journeySlug: field(b, 'journeySlug') || null, orientation: meta.orientation, w: meta.w, h: meta.h, previewBase, originalPath, watermarkVersion: s.watermark.version,
      personalPrice: b.personalPrice ? price.parse(b.personalPrice) : null, commercialPrice: b.commercialPrice ? price.parse(b.commercialPrice) : null,
    },
  });
  await log(req, 'Uploaded photo for sale', 'shop', p.slug, `watermark v${s.watermark.version}`);
  res.status(201).json(shopPhotoDto(p, s));
}));

admin.post('/shop/regenerate', owner, h(async (req, res) => {
  const b = parse(z.object({ opacity: settingsSchema.shape.watermark.shape.opacity.optional() }), req.body);
  const s = await getSettings();
  const next = await saveSettings({ watermark: { version: s.watermark.version + 1, opacity: b.opacity ?? s.watermark.opacity } });
  const n = await regeneratePreviews(next.watermark.version, next.watermark.opacity);
  await log(req, 'Regenerated previews', 'shop', undefined, `${n} photos, watermark v${next.watermark.version}`);
  res.json({ photos: n, version: next.watermark.version });
}));

admin.patch('/shop/photos/:slug', owner, h(async (req, res) => {
  const b = parse(z.object({ title: lt, alt: lt, place: z.string().max(80), chapter: z.string().max(30), takenAt: z.string().max(20), journeySlug: z.string().max(80).nullable(), personalPrice: z.number().int().min(0).max(10_000_000).nullable(), commercialPrice: z.number().int().min(0).max(10_000_000).nullable(), active: z.boolean() }).partial(), req.body);
  const slug = String(req.params.slug);
  const { title, alt, ...rest } = b;
  const p = await prisma.shopPhoto.update({ where: { slug }, data: { ...rest, ...(title ? { title: jsonInput(title) } : {}), ...(alt ? { alt: jsonInput(alt) } : {}) } }).catch(() => { throw notFound('Photo not found'); });
  await log(req, 'Edited shop photo', 'shop', slug);
  res.json(shopPhotoDto(p, await getSettings()));
}));

admin.delete('/shop/photos/:slug', owner, h(async (req, res) => {
  const p = await prisma.shopPhoto.findUnique({ where: { slug: String(req.params.slug) }, include: { _count: { select: { items: true } } } });
  if (!p) throw notFound('Photo not found');
  if (p._count.items > 0) throw conflict('This photo has been ordered. Hide it instead of deleting it.', 'has_orders');
  await prisma.shopPhoto.delete({ where: { id: p.id } });
  removeDerivatives(p.previewBase, env.publicDir);
  if (p.originalPath) (await import('node:fs')).rmSync((await import('../lib/images.js')).privatePath(p.originalPath), { force: true });
  await log(req, 'Deleted shop photo', 'shop', p.slug);
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- photo orders (money: owner only) */
admin.get('/orders', owner, h(async (_req, res) => {
  const rows = await prisma.order.findMany({ include: { items: { include: { photo: { select: { slug: true } } } } }, orderBy: { createdAt: 'desc' }, take: 300 });
  res.json(await Promise.all(rows.map(orderDto)));
}));
admin.post('/orders/:ref/paid', owner, h(async (req, res) => { const ref = String(req.params.ref); await markPaid(ref); await log(req, 'Marked order paid', 'order', ref); const o = await prisma.order.findUniqueOrThrow({ where: { ref }, include: { items: { include: { photo: { select: { slug: true } } } } } }); res.json(await orderDto(o)); }));
admin.post('/orders/:ref/resend', owner, h(async (req, res) => { const ref = String(req.params.ref); await resendLinks(ref); await log(req, 'Resent download links', 'order', ref); res.json({ ok: true }); }));
admin.post('/orders/:ref/cancel', owner, h(async (req, res) => {
  const ref = String(req.params.ref);
  const o = await prisma.order.findUnique({ where: { ref } });
  if (!o) throw notFound('Order not found');
  if (o.status === 'paid') throw conflict('A paid order cannot be cancelled here', 'bad_state');
  await prisma.order.update({ where: { id: o.id }, data: { status: 'cancelled' } });
  await log(req, 'Cancelled order', 'order', ref);
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- messages, journal, privacy requests */
admin.get('/messages', h(async (_req, res) => { res.json((await prisma.message.findMany({ orderBy: { createdAt: 'desc' }, take: 300 })).map((m) => ({ id: m.id, name: m.name, email: m.email, topic: m.topic, body: m.body, at: m.createdAt.toISOString(), read: m.read, replied: m.replied }))); }));
admin.patch('/messages/:id', h(async (req, res) => {
  const b = parse(z.object({ read: z.boolean(), replied: z.boolean() }).partial(), req.body);
  const m = await prisma.message.update({ where: { id: String(req.params.id) }, data: b }).catch(() => { throw notFound('Message not found'); });
  res.json({ id: m.id, read: m.read, replied: m.replied });
}));
admin.delete('/messages/:id', h(async (req, res) => { await prisma.message.delete({ where: { id: String(req.params.id) } }).catch(() => { throw notFound('Message not found'); }); await log(req, 'Deleted message', 'message', String(req.params.id)); res.json({ ok: true }); }));

const postSchema = z.object({ slug: slugSchema, category: z.enum(['build', 'story', 'bus', 'photography']), title: lt, excerpt: lt, body: lt, cover: z.string().max(80).default(''), minutes: z.number().int().min(1).max(60).default(4), published: z.boolean().default(false) });
admin.get('/posts', h(async (_req, res) => { res.json(await prisma.post.findMany({ orderBy: { createdAt: 'desc' } })); }));
admin.post('/posts', h(async (req, res) => {
  const b = parse(postSchema, req.body);
  if (await prisma.post.findUnique({ where: { slug: b.slug } })) throw conflict('A post with this address exists already', 'slug_taken');
  const p = await prisma.post.create({ data: { ...b, title: jsonInput(b.title), excerpt: jsonInput(b.excerpt), body: jsonInput(b.body), publishedAt: b.published ? new Date() : null } });
  await log(req, 'Created post', 'post', p.slug);
  res.status(201).json(p);
}));
admin.put('/posts/:slug', h(async (req, res) => {
  const cur = await prisma.post.findUnique({ where: { slug: String(req.params.slug) } });
  if (!cur) throw notFound('Post not found');
  const { slug: _s, title, excerpt, body, ...rest } = parse(postSchema.partial(), req.body);
  const p = await prisma.post.update({ where: { id: cur.id }, data: { ...rest, ...(title ? { title: jsonInput(title) } : {}), ...(excerpt ? { excerpt: jsonInput(excerpt) } : {}), ...(body ? { body: jsonInput(body) } : {}), ...(rest.published && !cur.publishedAt ? { publishedAt: new Date() } : {}) } });
  await log(req, 'Edited post', 'post', p.slug);
  res.json(p);
}));
admin.delete('/posts/:slug', h(async (req, res) => { await prisma.post.delete({ where: { slug: String(req.params.slug) } }).catch(() => { throw notFound('Post not found'); }); await log(req, 'Deleted post', 'post', String(req.params.slug)); res.json({ ok: true }); }));

admin.get('/data-requests', h(async (_req, res) => { res.json(await prisma.dataRequest.findMany({ orderBy: { createdAt: 'desc' }, take: 200 })); }));
admin.patch('/data-requests/:id', h(async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['open', 'done']) }), req.body);
  const r = await prisma.dataRequest.update({ where: { id: String(req.params.id) }, data: { status, doneAt: status === 'done' ? new Date() : null } }).catch(() => { throw notFound('Request not found'); });
  await log(req, 'Updated data request', 'request', r.id, status);
  res.json(r);
}));

/* ---------------------------------------------------------------- settings and activity */
admin.get('/settings', owner, h(async (_req, res) => { res.json(await getSettings()); }));
admin.put('/settings', owner, h(async (req, res) => {
  const sh = settingsSchema.shape;
  const patch = parse(z.object({ booking: sh.booking.partial(), shop: sh.shop.partial(), watermark: sh.watermark.partial(), contact: sh.contact.partial() }).partial(), req.body);
  if (patch.watermark?.version !== undefined) throw bad('The watermark version changes only when previews are regenerated', 'watermark_version');
  const next = await saveSettings(patch as never);
  clearSettingsCache();
  await log(req, 'Changed settings', 'settings', undefined, Object.keys(patch).join(', '));
  res.json(next);
}));

admin.get('/activity', h(async (req, res) => {
  const take = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
  const rows = await prisma.auditLog.findMany({ orderBy: { at: 'desc' }, take });
  res.json(rows.map((a) => ({ id: a.id, at: a.at.toISOString(), who: a.actorName, role: a.actorRole, action: a.action, object: a.entityId ?? a.entity, detail: a.detail })));
}));
