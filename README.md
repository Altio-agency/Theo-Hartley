# Theo Hartley bus tours: front end

A static, ready-to-host website for a small-group tour operator: journeys, seat booking flow, photo shop, gallery, journal, traveller account and an owner area. English and French, light and dark, installable on a phone.

This is the **front end only**. Accounts, bookings, orders and messages are kept in the visitor's browser (demo mode). A backend is the next stage: see `docs/BACKEND.md`.

## Quick start

```bash
npm install
npm run dev          # http://localhost:3200/en/
```

Demo sign-in (traveller): `imane@example.test` / `DemoPass-2026`.
Owner area: `/admin/login/` with `theo@example.test` / `DemoAdmin-2026` / code `482913`.
Both are set in `apps/web/src/data/brand.config.ts`. Use "Reset demo data" in the footer or in Settings to start again.

## Checks

```bash
npm run check        # types, lint, translations, unit tests, leak scan
npm run build        # static export into apps/web/out
```

`npm run check` must be green before every release.

## Put your own details in (required before a real build)

1. Copy `apps/web/.env.example` to `apps/web/.env.production` and set the real site address, WhatsApp number, phone and email. **The production build refuses to run while these are still the example values.** For a private preview build use `ALLOW_PLACEHOLDER_BUILD=1 npm run build`.
2. Edit `apps/web/src/data/brand.config.ts`: name, base town, rules (seats, hold hours, deposit, booking limit), licence prices.
3. Replace the demo photographs (see Photos below) and the bracketed fields in the legal pages (`src/i18n/*/legal.ts`). The legal text is template text: have it reviewed by a professional for your country.
4. Edit journeys in `src/data/journeys.ts` (dates, prices, seats) and their words in `src/i18n/*/journeys.ts`.
5. Colours and fonts: `src/styles/base/_root.scss`. Run `npm run icons` after changing the monogram colours.

## Deploy (Hostinger or any static host)

1. `npm run build`
2. Upload **everything inside `apps/web/out/`** (including the hidden `.htaccess`) to `public_html`.
3. Check `/`, `/en/`, `/fr/`, a journey page and a wrong address (it should show the friendly 404).

The `.htaccess` forces HTTPS, sets security headers, caching and the 404 page. Nginx or other hosts: copy the same rules in their own format. No server code runs, so the cheapest plan works.

## Photos

Photos live in `apps/web/public/images` as WebP in three widths (480, 960, 1600) and are described in `apps/web/scripts/photos.json` (alt text in English and French, credit). To add or swap photos, put the originals (2400 px or more on the long edge) in `assets-src/originals/`, edit `photos.json`, and run `npm run images`. Only WebP ships, plus the home-screen icons and the social card.

**The demo photographs are free-licence placeholders.** Replace them with your own photographs, or with images whose licence you have read, before launch. Free stock photos may not be sold as prints: the shop is a working demo of the pipeline, not a licence to resell them. See `CREDITS.md`.

## What works without a backend

Browsing everything; the journey, seat and traveller flow with the 48-hour hold and countdown; the booking-limit rule and cool-off; cart and checkout; account pages; the owner area (confirm deposit, extend or cancel holds, mark orders paid, read messages). All of it is stored in the browser, so it is a complete walkthrough but **not a live booking system**: two visitors do not see each other's seats. Do not announce real bookings on this build until the backend is connected.

## Structure

```
apps/web/src
  app/(site)/[locale]/   public pages and account pages
  app/(admin)/admin/     owner area (English, never indexed)
  components/            pages, home, journeys, account, admin, layout, ui
  data/                  brand config, journeys, gallery layout, photo manifest
  i18n/                  en and fr copy (same keys, checked by tests)
  lib/                   booking rules, pricing, formatting, demo store
```

## Quality notes

Mobile-first (checked at 375 px with no sideways scroll), 44 px touch targets, visible focus, reduced-motion respected, hover effects only on devices that hover, dark theme, JSON-LD for the business, journeys, FAQ, articles and photos, sitemap and robots (account, cart and admin are not indexed), hreflang for every page.
