# Theo Hartley bus tours

A website and backend for a small-group tour operator: journeys, seat booking, a photo shop with automatic watermarks, a gallery, a journal, traveller accounts and an owner area. English and French, light and dark, installable on a phone.

Version 1.0.0. Two parts that ship together:

| Part | What it is | Where |
|---|---|---|
| **Website** | Static Next.js 16 site (React 19, SCSS modules, no third-party scripts). Runs on any static host, or from the backend. | `apps/web` |
| **Backend** | Express + Prisma API: accounts, booking engine, photo shop, owner area. SQLite for development, PostgreSQL for production. | `apps/api` |

The website still runs in **demo mode** (all data kept in the visitor's browser) until it is connected to the API. See [Status](#status).

## Quick start

```bash
npm install

# website (demo mode, no server needed)
npm run dev                 # http://localhost:3200/en/

# backend
cp apps/api/.env.example apps/api/.env
npm run api:setup           # database + owner account + journeys, gallery, shop photos, demo travellers
npm run api:dev             # http://localhost:4200
```

Demo sign-ins (website demo mode, set in `apps/web/src/data/brand.config.ts`): traveller `imane@example.test` / `TravelPass-2026`; owner area `/admin/login/` with `theo@example.test` / `OwnerPass-2026` / code `482913`. The backend writes a random owner password to `apps/api/.first-login.txt` (ignored by git); change it after the first sign-in.

## Checks and tests

| Command | What it runs |
|---|---|
| `npm run check` | types, lint, translation keys, website unit and static-security tests, leak scan, API types, 70 API tests |
| `npm run test:e2e` | builds a preview and runs the browser suite (241 tests, Chrome): SEO on every sitemap URL, axe accessibility in light and dark at desktop and iPhone width, no sideways scroll at 320 to 430 px, 44 px tap targets, keyboard and reduced motion, main user flows |
| `npm run audit:prod` | `npm audit` for production dependencies, must report 0 high |
| `npm run api:test` / `npm run test:coverage -w @theo/api` | API tests, with the 80% critical-path coverage gate (currently 95% of lines) |
| `npm run check:all` | all of the above |
| `npm run leaks:built` | scans the built site for placeholder business details (fails by design until the real ones are set) |

Details and results: [docs/TESTING.md](docs/TESTING.md). Security controls, injection and flood protection: [docs/SECURITY.md](docs/SECURITY.md). Backend map: [docs/BACKEND.md](docs/BACKEND.md).

## Put your own details in (required before a real build)

1. Copy `apps/web/.env.example` to `apps/web/.env.production` and set the real site address, WhatsApp number, phone and email. **The production build refuses to run while these are still the example values.** For a private preview use `npm run build:preview`.
2. Edit `apps/web/src/data/brand.config.ts`: name, base town, rules (seats, hold hours, deposit, booking limit), licence prices. The backend reads the same file for its defaults; the owner can change them later in the admin.
3. Replace the demo photographs and the bracketed fields in the legal pages (`src/i18n/*/legal.ts`). The legal text is template text: have it reviewed by a professional for your country.
4. Edit journeys in `src/data/journeys.ts` (or create them in the owner area once the backend is live).
5. Colours and fonts: `src/styles/base/_root.scss`. Run `npm run icons` after changing the monogram colours.

## Deploy

**Website only (static):** `npm run build`, upload everything in `apps/web/out/` (including the hidden `.htaccess`) to `public_html`. The `.htaccess` forces HTTPS, sends the security headers and Content-Security-Policy, blocks dotfiles and sets caching. No server code runs, so the cheapest plan works.

**With the backend:** needs a small VPS or a Node host (a static-only plan cannot run it). Set `NODE_ENV=production`, `SITE_ORIGIN`, `SESSION_SECRET`, `IP_HASH_SALT`, `OWNER_PASSWORD`, `DB_PROVIDER=postgresql` and `DATABASE_URL`; the server refuses to start with weak or missing values. Put nginx (`deploy/nginx.conf`) and Cloudflare in front, run `npm run setup -w @theo/api`, then `npm start -w @theo/api`. The process also serves `apps/web/out` when it exists, so the site and the API share one origin (no CORS, no cookie tricks). Back up with `tsx scripts/backup.ts` (SQLite) or `pg_dump` plus a copy of `uploads/`.

## What the backend does

- **Accounts:** sign-up with email verification, sign-in with lockout, password reset, export and delete.
- **Booking engine:** no overbooking (row lock inside one transaction, tested with parallel requests), 48-hour holds that release the seat, price snapshot, own-vehicle spots, idempotent requests, the 3-active-bookings limit with a 3-month break after 3 journeys in a row (owner can waive it, logged).
- **Photo shop:** originals stored privately, public previews are WebP, at most 1600 px, EXIF and GPS removed, with the TH watermark drawn into the pixels (re-renderable). Paid orders get emailed links that work 5 times for 14 days and stream the original from private storage.
- **Owner area:** journeys, bookings, passenger lists (CSV), customers, gallery manager (first 40 photos pinned to slots), shop, orders, journal, messages, privacy requests, settings, activity log. Roles owner and staff (staff cannot touch money or settings). Optional two-step sign-in.
- **SEO files from the database:** `sitemap.xml` with hreflang and `robots.txt`.

## Structure

```
apps/web/src
  app/(site)/[locale]/   public pages and account pages
  app/(admin)/admin/     owner area (never indexed)
  components/            pages, home, journeys, account, admin, layout, ui
  data/                  brand config, journeys, gallery layout, photo manifest
  i18n/                  en and fr copy (same keys, checked by tests)
  lib/                   booking rules, pricing, formatting, demo store
apps/web/tests           unit tests, static security tests, e2e (Playwright + axe)
apps/api/src
  routes/                public, account, admin
  services/              booking engine, shop and delivery
  lib/                   images (watermark), settings, mailer, logging, utilities
  auth.ts security.ts    sessions, argon2, 2FA, CSRF, headers, rate limits
apps/api/prisma          schema template (SQLite or PostgreSQL) and seed
apps/api/test            API and security tests
deploy/                  nginx config
docs/                    BACKEND, SECURITY, TESTING
```

## Photos

Photos live in `apps/web/public/images` as WebP in three widths and are described in `apps/web/scripts/photos.json`. To add or swap photos, put the originals (2400 px or more on the long edge) in `assets-src/originals/`, edit `photos.json`, and run `npm run images`. Only WebP ships, plus the home-screen icons and the social card. Photos uploaded in the owner area go through the backend pipeline instead.

**The demo photographs are free-licence placeholders.** Replace them with your own photographs, or with images whose licence you have read, before launch. Free stock photos may not be sold as prints: the shop is a working demo of the pipeline, not a licence to resell them. See `CREDITS.md`.

## Status

Done and tested: the website (demo mode), the whole backend, security and SEO checks.

Not done yet:
- **Connecting the site to the API.** `apps/web/src/lib/store.ts` still keeps accounts, bookings and orders in the browser. Replace its actions with calls to the API (map in [docs/BACKEND.md](docs/BACKEND.md)), add the email-verification and password-reset pages, then set `NEXT_PUBLIC_DEMO_MODE=false`. Until then do not announce real bookings.
- **Performance.** Lighthouse mobile (lab, throttled): Accessibility, Best Practices and SEO score 100; Performance scores 81 to 86 with LCP of 4 to 5 s against a target of 95 and 2 s. The LCP element is the headline text, delayed by render-blocking CSS; this is the next thing to work on.
- PostgreSQL has not been run against a real server; no real-device (iOS, Android) run; no WhatsApp or SMS sending; the nginx config is untested on a live host.
- Owner-only tasks: real phone, email, domain, photographs and a legal and native-language review.

## Quality notes

Mobile first (no sideways scroll from 320 px), 44 px tap targets, visible focus, reduced motion respected, hover effects only on devices that hover, dark theme with checked contrast, JSON-LD for the business, journeys, FAQ, articles and photos, sitemap and robots (account, cart and admin are not indexed), hreflang for every page, titles up to 60 and descriptions 110 to 155 characters.
