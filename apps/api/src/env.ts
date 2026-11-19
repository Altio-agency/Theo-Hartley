import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(root, '.env')); } catch { /* no .env: rely on the real environment */ }

const list = (v: string | undefined, d: string[]) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : d);

// Every variable is validated once at startup. A typo or a bad number stops the server with a clear message.
const parsed = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4200),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).optional(),
  SITE_ORIGIN: z.string().url().default('http://localhost:4200'),
  CORS_ORIGINS: z.string().optional(),
  COOKIE_SAMESITE: z.enum(['lax', 'none']).default('lax'),
  SESSION_SECRET: z.string().default(''),
  IP_HASH_SALT: z.string().default(''),
  OWNER_EMAIL: z.string().email().default('owner@theo-hartley.example'),
  OWNER_PASSWORD: z.string().default(''),
  OWNER_NAME: z.string().min(1).default('Theo Hartley'),
  RESEND_API_KEY: z.string().default(''),
  MAIL_FROM: z.string().default('Theo Hartley <hello@theo-hartley.example>'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required (see .env.example)'),
  PUBLIC_UPLOAD_DIR: z.string().default('uploads/public'),
  PRIVATE_UPLOAD_DIR: z.string().default('uploads/private'),
  MAX_CONNECTIONS: z.coerce.number().int().min(10).default(1000),
}).safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment:\n${parsed.error.issues.map((i) => ` - ${i.path.join('.')}: ${i.message}`).join('\n')}`);
}
const e = parsed.data;
const isProd = e.NODE_ENV === 'production';

export const env = {
  root,
  nodeEnv: e.NODE_ENV,
  isProd,
  isTest: e.NODE_ENV === 'test',
  port: e.PORT,
  // How many reverse proxies sit in front of the app (nginx = 1, Cloudflare + nginx = 2). Wrong values break rate limiting.
  trustProxy: e.TRUST_PROXY_HOPS ?? (isProd ? 1 : 0),
  siteOrigin: e.SITE_ORIGIN.replace(/\/$/, ''),
  corsOrigins: list(e.CORS_ORIGINS, ['http://localhost:3200']),
  // 'none' is needed when the site and the API are on different domains; it requires HTTPS.
  cookieSameSite: e.COOKIE_SAMESITE,
  sessionSecret: e.SESSION_SECRET,
  ipSalt: e.IP_HASH_SALT,
  ownerEmail: e.OWNER_EMAIL,
  ownerPassword: e.OWNER_PASSWORD,
  ownerName: e.OWNER_NAME,
  resendKey: e.RESEND_API_KEY,
  mailFrom: e.MAIL_FROM,
  maxConnections: e.MAX_CONNECTIONS,
  webOut: path.resolve(root, '../web/out'),
  publicDir: path.resolve(root, e.PUBLIC_UPLOAD_DIR), // watermarked previews and gallery files: safe to serve
  privateDir: path.resolve(root, e.PRIVATE_UPLOAD_DIR), // original photos: NEVER served as static files
};

if (isProd) {
  const weak = env.sessionSecret.length < 32 || env.ipSalt.length < 16 || /change-me/i.test(env.sessionSecret) || env.ownerPassword.length < 12 || /^(.)\1+$/.test(env.sessionSecret);
  if (weak) throw new Error('Production needs a strong SESSION_SECRET (32+ chars), IP_HASH_SALT (16+ chars) and OWNER_PASSWORD (12+ chars) in the environment.');
  if (/example\.(com|test)$|\.example$/.test(new URL(env.siteOrigin).hostname)) throw new Error('Set SITE_ORIGIN to the real public address before running in production.');
  if (env.privateDir.startsWith(env.publicDir) || env.publicDir.startsWith(env.privateDir)) throw new Error('PRIVATE_UPLOAD_DIR and PUBLIC_UPLOAD_DIR must be separate folders, neither inside the other.');
}
