import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { ROLES, attemptLogin, audit, checkPassword, createSession, endSession, hashPassword, passwordProblems, requireAuth } from '../auth.js';
import { limits } from '../security.js';
import { sendMail, siteLink } from '../lib/mailer.js';
import { HttpError, bad, botSuspected, emailSchema, h, hashIp, notFound, parse, randomToken, sha256 } from '../lib/util.js';
import { bookingDto, cancelBooking, createHold, expireStaleHolds, limitFor } from '../services/booking.js';
import { orderDto, resendLinks } from '../services/shop.js';
import { getSettings } from '../lib/settings.js';

export const account = Router();

const passwordSchema = z.string().max(200).superRefine((v, ctx) => { const p = passwordProblems(v); if (p) ctx.addIssue({ code: 'custom', message: p }); });

const userDto = (u: { id: string; email: string; firstName: string; lastName: string; country: string; whatsapp: string; locale: string; newsletter: boolean; emailVerified: boolean; createdAt: Date }) => ({
  id: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, name: `${u.firstName} ${u.lastName}`.trim(), country: u.country, whatsapp: u.whatsapp,
  locale: u.locale, newsletter: u.newsletter, emailVerified: u.emailVerified, createdAt: u.createdAt.toISOString(),
});

async function sendVerification(user: { id: string; email: string; firstName: string; locale: string }) {
  const token = randomToken(32);
  await prisma.user.update({ where: { id: user.id }, data: { verifyHash: sha256(token), verifyExpires: new Date(Date.now() + 48 * 3_600_000) } });
  await sendMail({ to: user.email, kind: 'verify-email', subject: 'Confirm your email address', text: `Hello ${user.firstName},\n\nConfirm your email address to book a journey:\n${siteLink(`/${user.locale}/account/verify/?token=${token}`)}\n\nThe link works for 48 hours. If you did not create an account, ignore this message.` });
}

/* ---------------------------------------------------------------- sign up, verify, sign in */
const signUpSchema = z.object({
  firstName: z.string().trim().min(1).max(60), lastName: z.string().trim().min(1).max(60), email: emailSchema, password: passwordSchema,
  newsletter: z.boolean().default(false), locale: z.enum(['en', 'fr']).default('en'), acceptTerms: z.literal(true), website: z.string().optional(), startedAt: z.number().optional(),
});

account.post('/signup', limits.signup, h(async (req, res) => {
  if (botSuspected(req.body)) return void res.status(201).json({ ok: true, verify: true });
  const b = parse(signUpSchema, req.body);
  const existing = await prisma.user.findUnique({ where: { email: b.email } });
  if (existing) {
    // Same answer as a new sign-up: the page cannot be used to find out who has an account.
    await sendMail({ to: b.email, kind: 'signup-again', subject: 'You already have an account', text: `Someone (probably you) tried to create an account with this address, but one exists already. Sign in or reset your password: ${siteLink(`/${existing.locale}/account/sign-in/`)}` });
    return void res.status(201).json({ ok: true, verify: true });
  }
  const user = await prisma.user.create({ data: { email: b.email, firstName: b.firstName, lastName: b.lastName, passwordHash: await hashPassword(b.password), newsletter: b.newsletter, locale: b.locale } });
  const ip = hashIp(req.ip ?? '');
  const s = await getSettings();
  await prisma.consentLog.createMany({ data: [{ userId: user.id, what: s.booking.termsVersion, ipHash: ip }, { userId: user.id, what: 'Privacy policy v1.0', ipHash: ip }, ...(b.newsletter ? [{ userId: user.id, what: 'Newsletter', ipHash: ip }] : [])] });
  await sendVerification(user);
  res.status(201).json({ ok: true, verify: true });
}));

account.post('/verify-email', limits.auth, h(async (req, res) => {
  const { token } = parse(z.object({ token: z.string().min(10).max(100) }), req.body);
  const u = await prisma.user.findFirst({ where: { verifyHash: sha256(token), verifyExpires: { gt: new Date() } } });
  if (!u) throw bad('This link is not valid any more. Ask for a new one.', 'bad_token');
  await prisma.user.update({ where: { id: u.id }, data: { emailVerified: true, verifyHash: null, verifyExpires: null } });
  res.json({ ok: true });
}));

account.post('/resend-verification', limits.auth, h(async (req, res) => {
  const { email } = parse(z.object({ email: emailSchema }), req.body);
  const u = await prisma.user.findUnique({ where: { email } });
  if (u && !u.emailVerified && u.role === 'customer') await sendVerification(u);
  res.json({ ok: true }); // the same answer whether or not the address exists
}));

account.post('/login', limits.auth, h(async (req, res) => {
  const { email, password } = parse(z.object({ email: emailSchema, password: z.string().max(200) }), req.body);
  const user = await attemptLogin(email, password);
  if (user.role !== 'customer') throw new HttpError(401, 'Wrong email or password', 'bad_credentials');
  await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastSeenAt: new Date() } });
  const csrf = await createSession(res, user.id, req, user.role);
  res.json({ user: userDto(user), csrf });
}));

account.post('/logout', h(async (req, res) => { await endSession(req, res); res.json({ ok: true }); }));

/* ---------------------------------------------------------------- password reset */
account.post('/password/forgot', limits.auth, h(async (req, res) => {
  const { email } = parse(z.object({ email: emailSchema }), req.body);
  const u = await prisma.user.findUnique({ where: { email } });
  if (u && u.active) {
    const token = randomToken(32);
    await prisma.user.update({ where: { id: u.id }, data: { resetHash: sha256(token), resetExpires: new Date(Date.now() + 3_600_000) } });
    await sendMail({ to: u.email, kind: 'password-reset', subject: 'Reset your password', text: `Choose a new password here (valid for one hour):\n${siteLink(`/${u.locale}/account/reset/?token=${token}`)}\n\nIf you did not ask for this, ignore this message: your password has not changed.` });
  }
  res.json({ ok: true });
}));

account.post('/password/reset', limits.auth, h(async (req, res) => {
  const { token, password } = parse(z.object({ token: z.string().min(10).max(100), password: passwordSchema }), req.body);
  const u = await prisma.user.findFirst({ where: { resetHash: sha256(token), resetExpires: { gt: new Date() } } });
  if (!u) throw bad('This link is not valid any more. Ask for a new one.', 'bad_token');
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(password), resetHash: null, resetExpires: null, failedLogins: 0, lockedUntil: null, emailVerified: true } });
  await prisma.session.deleteMany({ where: { userId: u.id } }); // every signed-in device is signed out
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- everything below needs a signed-in user */
account.use(requireAuth(ROLES.customer));

account.get('/me', h(async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  res.json({ user: userDto(u), csrf: req.csrf, limit: await limitFor(prisma, u.id) });
}));

account.patch('/me', h(async (req, res) => {
  const b = parse(z.object({ firstName: z.string().trim().min(1).max(60), lastName: z.string().trim().min(1).max(60), country: z.string().trim().max(60), whatsapp: z.string().trim().max(30), newsletter: z.boolean(), locale: z.enum(['en', 'fr']) }).partial(), req.body);
  const u = await prisma.user.update({ where: { id: req.user!.id }, data: b });
  res.json({ user: userDto(u) });
}));

account.post('/password/change', limits.auth, h(async (req, res) => {
  const b = parse(z.object({ current: z.string().max(200), next: passwordSchema }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await checkPassword(u.passwordHash, b.current))) throw new HttpError(401, 'The current password is wrong', 'bad_credentials');
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(b.next) } });
  await prisma.session.deleteMany({ where: { userId: u.id, id: { not: req.sid! } } }); // other devices are signed out
  res.json({ ok: true });
}));

/** Deletes the account and its bookings (seats are released). Orders stay as anonymous sales records without the link to the account. */
account.delete('/me', limits.auth, h(async (req, res) => {
  const { password } = parse(z.object({ password: z.string().max(200) }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await checkPassword(u.passwordHash, password))) throw new HttpError(401, 'The password is wrong', 'bad_credentials');
  await prisma.user.delete({ where: { id: u.id } });
  await audit(null, 'Deleted account', 'user', u.id, '', { name: 'Customer', role: 'customer' });
  res.clearCookie('th_sid', { path: '/' });
  res.json({ ok: true });
}));

account.get('/export', h(async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  const [bookings, orders, consent] = await Promise.all([
    prisma.booking.findMany({ where: { userId: u.id }, include: { journey: { select: { slug: true } } } }),
    prisma.order.findMany({ where: { userId: u.id }, include: { items: { include: { photo: { select: { slug: true } } } } } }),
    prisma.consentLog.findMany({ where: { userId: u.id } }),
  ]);
  res.set('Content-Disposition', 'attachment; filename="my-data.json"').json({ account: userDto(u), bookings: bookings.map((b) => bookingDto(b)), orders: await Promise.all(orders.map(orderDto)), consent });
}));

/* ---------------------------------------------------------------- bookings */
const travellerSchema = z.object({
  firstName: z.string().trim().min(1).max(60), lastName: z.string().trim().min(1).max(60), email: emailSchema, whatsapp: z.string().trim().min(5).max(30),
  nationality: z.string().trim().min(2).max(60), emergencyName: z.string().trim().min(2).max(100), emergencyPhone: z.string().trim().min(5).max(30),
  dietary: z.string().trim().max(300).default(''), notes: z.string().trim().max(1000).default(''),
});
const holdSchema = z.object({ slug: z.string().min(2).max(80), kind: z.enum(['seat', 'own_vehicle']), party: z.number().int().min(1).max(12), seat: z.number().int().min(1).max(60).optional(), traveller: travellerSchema, acceptTerms: z.literal(true) });

account.get('/bookings', h(async (req, res) => {
  await expireStaleHolds();
  const rows = await prisma.booking.findMany({ where: { userId: req.user!.id }, include: { journey: { select: { slug: true } } }, orderBy: { createdAt: 'desc' } });
  res.json({ bookings: rows.map((b) => bookingDto(b)), limit: await limitFor(prisma, req.user!.id) });
}));

account.get('/bookings/:ref', h(async (req, res) => {
  await expireStaleHolds();
  const b = await prisma.booking.findUnique({ where: { ref: String(req.params.ref) }, include: { journey: { select: { slug: true } } } });
  if (!b || b.userId !== req.user!.id) throw notFound('Booking not found');
  res.json(bookingDto(b));
}));

account.post('/bookings', limits.booking, h(async (req, res) => {
  const b = parse(holdSchema, req.body);
  const idem = req.get('idempotency-key')?.slice(0, 80);
  const { booking, replay } = await createHold(req.user!.id, { slug: b.slug, kind: b.kind, party: b.party, seat: b.seat, traveller: b.traveller, idemKey: idem });
  if (!replay) {
    const s = await getSettings();
    await sendMail({ to: req.user!.email, kind: 'booking-held', subject: `Your seat is held (${booking.ref})`, text: `Your place is held for ${s.booking.holdHours} hours (until ${booking.holdExpiresAt?.toISOString()}). To confirm it, send the deposit of ${(booking.deposit / 100).toFixed(2)} EUR by bank transfer using the reference ${booking.ref}; Theo will confirm once it arrives. If nothing arrives in time the seat is released automatically.` });
  }
  res.status(replay ? 200 : 201).json(bookingDto(booking));
}));

account.post('/bookings/:ref/cancel', h(async (req, res) => {
  const { booking, refundEligible } = await cancelBooking(String(req.params.ref), 'the traveller', { ownerId: req.user!.id });
  const full = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { journey: { select: { slug: true } } } });
  res.json({ booking: bookingDto(full), refundEligible });
}));

/* ---------------------------------------------------------------- photo orders of this account */
account.get('/orders', h(async (req, res) => {
  const rows = await prisma.order.findMany({ where: { OR: [{ userId: req.user!.id }, { email: req.user!.email }] }, include: { items: { include: { photo: { select: { slug: true } } } } }, orderBy: { createdAt: 'desc' } });
  res.json(await Promise.all(rows.map(orderDto)));
}));
/** Sends fresh download links to the buyer's own address. The links are never returned in the response. */
account.post('/orders/:ref/resend', limits.download, h(async (req, res) => {
  await resendLinks(String(req.params.ref), req.user!.email);
  res.json({ ok: true });
}));
