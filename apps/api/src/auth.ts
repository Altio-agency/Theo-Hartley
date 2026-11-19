import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { hash, verify } from '@node-rs/argon2';
import { prisma } from './db.js';
import { env } from './env.js';
import { HttpError, forbidden, randomToken, safeEqual, sha256 } from './lib/util.js';

export const COOKIE = 'th_sid';
const SESSION_HOURS = 24 * 7; // travellers stay signed in a week
const STAFF_SESSION_HOURS = 12;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

/* ------------------------------------------------------------------ passwords */
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 }; // argon2id (the library default algorithm)
export const hashPassword = (pw: string) => hash(pw, ARGON);
export const checkPassword = (h: string, pw: string) => verify(h, pw).catch(() => false);
let dummyHash: string | null = null;

export function passwordProblems(pw: string): string | null {
  if (pw.length < 10) return 'Use at least 10 characters';
  if (pw.length > 200) return 'That password is too long';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return 'Mix upper case, lower case and a number';
  if (/(password|theo|hartley|123456|qwerty)/i.test(pw)) return 'That password is too easy to guess';
  return null;
}

/* ------------------------------------------------------------------ TOTP (RFC 6238, SHA-1, 30 s, 6 digits) */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function b32encode(buf: Buffer) { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; }
export function b32decode(s: string) { let bits = ''; for (const c of s.replace(/=+$/, '').toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, '0'); const bytes: number[] = []; for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(bytes); }
export const newTotpSecret = () => b32encode(crypto.randomBytes(20));
export function totpAt(secret: string, t = Date.now()) {
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(t / 30_000)));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String(((h[o] & 0x7f) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1_000_000).padStart(6, '0');
}
export function verifyTotp(secret: string, code: string, t = Date.now()) {
  if (!/^\d{6}$/.test(code)) return false;
  return [-1, 0, 1].some((w) => safeEqual(totpAt(secret, t + w * 30_000), code));
}
// A code that was just accepted cannot be used again inside its window (stops replay of a shoulder-surfed code).
const usedCodes = new Map<string, number>();
export function verifyTotpOnce(userId: string, secret: string, code: string, t = Date.now()) {
  for (const [k, at] of usedCodes) if (t - at > 120_000) usedCodes.delete(k);
  const key = `${userId}:${code}`;
  if (usedCodes.has(key)) return false;
  if (!verifyTotp(secret, code, t)) return false;
  usedCodes.set(key, t);
  return true;
}
export const otpauthUrl = (email: string, secret: string) => `otpauth://totp/Theo%20Hartley:${encodeURIComponent(email)}?secret=${secret}&issuer=Theo%20Hartley&digits=6&period=30`;

/* ------------------------------------------------------------------ sessions */
export async function createSession(res: Response, userId: string, req: Request, role: string) {
  const token = randomToken(32);
  const csrf = randomToken(24);
  const hours = role === 'customer' ? SESSION_HOURS : STAFF_SESSION_HOURS;
  await prisma.session.create({ data: { id: sha256(token), userId, csrf, ip: req.ip, ua: (req.get('user-agent') ?? '').slice(0, 200), expiresAt: new Date(Date.now() + hours * 3600_000) } });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: env.cookieSameSite, secure: env.isProd || env.cookieSameSite === 'none', path: '/', maxAge: hours * 3600_000 });
  return csrf;
}

export async function endSession(req: Request, res: Response) {
  const token = req.cookies?.[COOKIE];
  if (typeof token === 'string') await prisma.session.deleteMany({ where: { id: sha256(token) } });
  res.clearCookie(COOKIE, { path: '/' });
}

/** Throws the same error for an unknown email and a wrong password, with the same timing, and locks the account after repeated failures. */
export async function attemptLogin(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !user.active) {
    dummyHash ??= await hashPassword('dummy-password-for-timing');
    await checkPassword(dummyHash, password);
    throw new HttpError(401, 'Wrong email or password', 'bad_credentials');
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) throw new HttpError(423, 'Too many attempts. Try again in a few minutes.', 'locked');
  const ok = await checkPassword(user.passwordHash, password);
  if (!ok) {
    const fails = user.failedLogins + 1;
    await prisma.user.update({ where: { id: user.id }, data: fails >= MAX_FAILS ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } : { failedLogins: fails } });
    throw new HttpError(401, 'Wrong email or password', 'bad_credentials');
  }
  return user;
}

export async function failSecondFactor(userId: string) {
  const u = await prisma.user.update({ where: { id: userId }, data: { failedLogins: { increment: 1 } } });
  if (u.failedLogins >= MAX_FAILS) await prisma.user.update({ where: { id: userId }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } });
}

/* ------------------------------------------------------------------ middleware */
export type AuthUser = { id: string; email: string; name: string; role: string; totpEnabled: boolean; emailVerified: boolean };
declare module 'express-serve-static-core' {
  interface Request { user?: AuthUser; csrf?: string; sid?: string }
}

const allowedOrigins = () => new Set([env.siteOrigin, ...env.corsOrigins]);

export async function loadSession(req: Request) {
  const token = req.cookies?.[COOKIE];
  if (!token || typeof token !== 'string') return null;
  const s = await prisma.session.findUnique({ where: { id: sha256(token) }, include: { user: true } });
  if (!s || s.expiresAt < new Date() || !s.user.active) return null;
  return s;
}

/** roles undefined = any signed-in user. Writes need the CSRF header and an allowed Origin. */
export const requireAuth = (roles?: readonly string[]) => async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const s = await loadSession(req);
    if (!s) throw new HttpError(401, 'Please sign in', 'unauthenticated');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin');
      if (origin && !allowedOrigins().has(origin)) throw forbidden('Bad origin');
      if (!safeEqual(String(req.get('x-csrf-token') ?? ''), s.csrf)) throw forbidden('Missing or wrong CSRF token');
    }
    if (roles && !roles.includes(s.user.role)) throw forbidden('Your role cannot do this');
    req.user = { id: s.user.id, email: s.user.email, name: `${s.user.firstName} ${s.user.lastName}`.trim(), role: s.user.role, totpEnabled: s.user.totpEnabled, emailVerified: s.user.emailVerified };
    req.csrf = s.csrf; req.sid = s.id;
    if (Date.now() - s.lastSeen.getTime() > 60_000) prisma.session.update({ where: { id: s.id }, data: { lastSeen: new Date() } }).catch(() => undefined);
    next();
  } catch (e) { next(e); }
};

/** Who may do what in the owner area. The owner can do everything; staff manage bookings and messages but never settings or money. */
export const ROLES = {
  customer: ['customer', 'staff', 'owner'],
  ops: ['owner', 'staff'],
  money: ['owner'],
  settings: ['owner'],
} as const;

export async function audit(req: Request | null, action: string, entity: string, entityId?: string, detail = '', actor?: { id?: string; name: string; role: string }) {
  const a = actor ?? { id: req?.user?.id, name: req?.user?.name ?? 'System', role: req?.user?.role ?? 'job' };
  await prisma.auditLog.create({ data: { actorId: a.id, actorName: a.name, actorRole: a.role, action, entity, entityId, detail: detail.slice(0, 400), ip: req?.ip } }).catch(() => undefined);
}
