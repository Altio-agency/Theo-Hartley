import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../env.js';

export class HttpError extends Error {
  constructor(public status: number, message: string, public code = 'error', public extra?: Record<string, unknown>) { super(message); }
}
export const bad = (msg: string, code = 'bad_request', extra?: Record<string, unknown>) => new HttpError(400, msg, code, extra);
export const notFound = (msg = 'Not found') => new HttpError(404, msg, 'not_found');
export const forbidden = (msg = 'Forbidden') => new HttpError(403, msg, 'forbidden');
export const conflict = (msg: string, code = 'conflict', extra?: Record<string, unknown>) => new HttpError(409, msg, code, extra);

export const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
export const hashIp = (ip: string) => crypto.createHash('sha256').update(env.ipSalt + ip).digest('hex').slice(0, 32);
export const safeEqual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export const slugSchema = z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase letters, numbers and dashes');
export const emailSchema = z.string().trim().toLowerCase().email().max(200);
export const lt = z.object({ en: z.string().max(4000), fr: z.string().max(4000).optional() });

export function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw new HttpError(400, 'Invalid input', 'validation', { issues: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  return r.data;
}

/** Escape a cell for CSV exports and neutralise spreadsheet formula injection. */
export const csvCell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export const h = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

export const iso = (d: Date | null | undefined) => (d ? d.toISOString() : undefined);

/** Spam guard for public forms: a filled honeypot field, or a form submitted less than 2 seconds after it was shown. */
export const botSuspected = (body: unknown) => {
  const b = (body ?? {}) as { website?: unknown; startedAt?: unknown };
  if (typeof b.website === 'string' && b.website.length > 0) return true;
  return typeof b.startedAt === 'number' && Date.now() - b.startedAt < 2000;
};
