import type { Express, NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './env.js';
import { HttpError } from './lib/util.js';

export function applySecurity(app: Express) {
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy > 0 ? env.trustProxy : false);
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        // Next's static export inlines its bootstrap scripts, so inline scripts are allowed. Everything else is self-only.
        'script-src': ["'self'", "'unsafe-inline'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:'],
        'font-src': ["'self'", 'data:'],
        'connect-src': ["'self'", ...(env.isProd ? [] : env.corsOrigins)],
        'frame-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        ...(env.isProd ? { 'upgrade-insecure-requests': [] } : {}),
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: env.isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
  }));
  app.use((_req, res, next) => { res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'); next(); });
  app.use(cors({ origin: (o, cb) => cb(null, !o || env.corsOrigins.includes(o) || o === env.siteOrigin), credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type', 'X-CSRF-Token'], maxAge: 600 }));
}

const limiter = (windowMin: number, max: number, message: string) => rateLimit({
  windowMs: windowMin * 60_000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
  skip: () => env.isTest && !process.env.TEST_RATE_LIMIT,
  handler: (_req: Request, _res: Response, next: NextFunction) => next(new HttpError(429, message, 'rate_limited')),
});
export const limits = {
  global: limiter(1, 400, 'Too many requests. Please slow down.'),
  read: limiter(1, 120, 'Too many requests. Please slow down.'),
  auth: limiter(15, 20, 'Too many sign-in attempts. Try again later.'),
  signup: limiter(60, 10, 'Too many sign-ups from this connection. Try again later.'),
  form: limiter(60, 12, 'Too many messages. Please try again later.'),
  booking: limiter(10, 15, 'Too many booking attempts. Please wait a few minutes.'),
  order: limiter(10, 12, 'Too many orders from this connection. Please wait a few minutes.'),
  download: limiter(10, 30, 'Too many downloads. Please wait a few minutes.'),
  lookup: limiter(1, 12, 'Too many lookups. Please slow down.'),
  admin: limiter(1, 600, 'Too many requests.'),
};

/** Reject bodies that are not JSON on write routes. */
export const jsonOnly = (req: Request, _res: Response, next: NextFunction) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.headers['content-length'] !== '0' && req.headers['content-length'] !== undefined && !req.is('application/json') && !req.is('multipart/form-data')) return next(new HttpError(415, 'Send JSON', 'unsupported_media'));
  next();
};

/** Slow-connection (slowloris) protection and a cap on open sockets. Streams are not used, so a short request phase is safe. */
export function applyServerLimits(server: { headersTimeout: number; requestTimeout: number; keepAliveTimeout: number; maxConnections: number }) {
  server.headersTimeout = 15_000;
  server.requestTimeout = 60_000; // photo uploads can be large
  server.keepAliveTimeout = 5_000;
  server.maxConnections = env.maxConnections;
}
