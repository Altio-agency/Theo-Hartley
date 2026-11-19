import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { ZodError } from 'zod';
import { pinoHttp } from 'pino-http';
import { log } from './lib/log.js';
import { env } from './env.js';
import { prisma } from './db.js';
import { applySecurity, jsonOnly, limits } from './security.js';
import { HttpError } from './lib/util.js';
import { ensureDirs } from './lib/images.js';
import { pub } from './routes/public.js';
import { account } from './routes/account.js';
import { admin } from './routes/admin.js';
import { buildRobots, buildSitemap } from './seo.js';

export function createApp() {
  ensureDirs();
  const app = express();
  applySecurity(app);
  // The simple query parser never builds nested objects from ?a[b]=c, which closes a class of parser abuse and keeps values plain strings.
  app.set('query parser', 'simple');
  app.use(compression());
  app.use(pinoHttp({ logger: log, autoLogging: env.isProd, serializers: { req: (r) => ({ id: r.id, method: r.method, url: String(r.url).split('?')[0] }), res: (r) => ({ statusCode: r.statusCode }) } }));
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));
  app.use(limits.global);

  /* ---------- API: never cached, never indexed */
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('X-Robots-Tag', 'noindex'); next(); });
  app.get('/api/health', (_req, res) => { res.json({ ok: true }); });
  app.use('/api/public', jsonOnly, pub);
  app.use('/api/account', jsonOnly, account);
  app.use('/api/admin', jsonOnly, limits.admin, admin);
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found', 'not_found')));

  /* ---------- SEO files generated from the database */
  app.get('/sitemap.xml', async (_req, res, next) => { try { res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(await buildSitemap()); } catch (e) { next(e); } });
  app.get('/robots.txt', (_req, res) => { res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(buildRobots()); });

  /* ---------- public photo files only. The private folder (originals) is a sibling folder and is never mounted. */
  app.use('/uploads', (_req, res, next) => { res.set('Cross-Origin-Resource-Policy', 'cross-origin'); next(); });
  app.use('/uploads', express.static(env.publicDir, { maxAge: '365d', immutable: true, index: false, dotfiles: 'deny', redirect: false, setHeaders: (r) => r.setHeader('X-Content-Type-Options', 'nosniff') }));

  /* ---------- the static website (optional: the site can also be hosted elsewhere) */
  if (fs.existsSync(env.webOut)) {
    app.use((req, res, next) => { if (req.path.startsWith('/admin')) { res.set('X-Robots-Tag', 'noindex, nofollow'); res.set('Cache-Control', 'no-store'); } next(); });
    app.use(express.static(env.webOut, {
      extensions: ['html'], index: 'index.html', dotfiles: 'deny',
      setHeaders: (res, file) => {
        if (file.includes(`${path.sep}_next${path.sep}static${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else if (/[\\/]images[\\/]/.test(file) || /\.(woff2?|svg|ico)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=2592000');
        else if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }));
    app.use((_req, res) => {
      const f = path.join(env.webOut, '404.html');
      res.status(404).set('Cache-Control', 'no-cache');
      fs.existsSync(f) ? res.sendFile(f) : res.type('text').send('Not found');
    });
  }

  /* ---------- errors: never leak stack traces or SQL */
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ error: { code: err.code, message: err.message, ...err.extra } });
    if (err instanceof ZodError) return void res.status(400).json({ error: { code: 'validation', message: 'Invalid input' } });
    if (err instanceof multer.MulterError) return void res.status(400).json({ error: { code: 'bad_file', message: err.code === 'LIMIT_FILE_SIZE' ? 'The file is larger than 40 MB' : 'Upload failed' } });
    const e = err as { type?: string };
    if (e?.type === 'entity.parse.failed') return void res.status(400).json({ error: { code: 'bad_json', message: 'Malformed JSON' } });
    if (e?.type === 'entity.too.large') return void res.status(413).json({ error: { code: 'too_large', message: 'Request too large' } });
    log.error({ method: req.method, path: req.path, msg: (err as Error)?.message }, 'unhandled error'); // never the body or cookies
    res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong on our side' } });
  });
  return app;
}

export { prisma };
