# Backend (apps/api)

Express + Prisma (see also SECURITY.md and TESTING.md). SQLite for development and the demo, PostgreSQL for production (`DB_PROVIDER=postgresql`). One process serves the API, the uploaded previews and, if `apps/web/out` exists, the static site, the sitemap and robots.txt. It needs a small VPS or a Node host: a static-only plan cannot run it.

## Run it

```bash
npm install
cp apps/api/.env.example apps/api/.env
npm run api:setup        # creates the database and seeds the owner, journeys, gallery, shop photos and demo travellers
npm run api:dev          # http://localhost:4200
npm run api:test         # 70 tests (44 API + 26 security), own database and upload folders
```

The owner password is generated into `apps/api/.first-login.txt` (ignored by git). In production, set `OWNER_PASSWORD`, `SESSION_SECRET`, `IP_HASH_SALT` and a real `SITE_ORIGIN`: the server refuses to start with weak or example values. Seed a live site with `tsx prisma/seed.ts --catalog` (no demo people); the demo seed refuses to run in production.

## What it enforces

- **No overbooking.** The booking transaction first bumps a counter on the journey row (the row lock), then checks capacity and inserts. Two people racing for the last seat are served one after the other; the loser gets `409 no_seats` or `seat_taken`. Tested with parallel requests.
- **Holds.** A booking starts `held` for 48 h (setting). The seat counts as taken until the hold ends; expired holds stop counting immediately (lazy check) and are marked `expired` by the minute job. The owner confirms after the deposit arrives (`confirmed`); journeys that ended turn `confirmed` into `completed`.
- **Booking limit.** The pure functions in `apps/web/src/lib/booking` run on the server unchanged: 3 active bookings, then after 3 journeys in a row a break of 3 months. The owner can waive it for one person with a written reason (logged).
- **Price snapshot.** Total and deposit are stored on the booking; later price changes do not touch it.
- **Photos.** Originals go to `PRIVATE_UPLOAD_DIR` untouched with a random name and are never mounted. Public files are re-encoded WebP (480, 960, 1600 px, never larger than 1600), with EXIF and GPS removed. Shop previews carry the TH watermark, composited into the pixels. Regenerating with a new watermark version re-renders every preview from the originals.
- **Delivery.** Marking an order paid emails one link per photo. A link stores only a hash, works 5 times for 14 days (settings), every use is logged, and the file is streamed from the private folder. Resending issues new links and kills the old ones.
- **Security.** argon2id passwords, lockout after 5 failures, httpOnly cookie sessions, CSRF token + Origin check on every write, roles checked on the server, same answer for known and unknown emails, rate limits, honeypots, CSP and other headers, CSV export that cannot run formulas, optional TOTP for the owner area that cannot be replayed.

## Roles

| | traveller | staff | owner |
|---|---|---|---|
| Own bookings, orders, profile | yes | | |
| Journeys, bookings (cancel, extend, notes, no-show), customers, gallery, journal, messages, privacy requests | | yes | yes |
| Confirm a deposit, change prices, shop, orders, settings, limit override, revenue | | no | yes |

## API map

Errors are always `{ "error": { "code", "message", ... } }`. Writes need the `X-CSRF-Token` returned at sign-in. Booking and order creation accept an `Idempotency-Key` header.

**Public** `/api/public`: `GET site`, `journeys`, `journeys/:slug` (with `seatsLeft`, `ownLeft`, `takenSeats`), `gallery`, `posts`, `posts/:slug`, `shop/photos`, `shop/photos/:slug` · `POST orders`, `orders/lookup`, `messages`, `data-requests`, `consent` · `GET download/:token`.

**Account** `/api/account`: `POST signup`, `verify-email`, `resend-verification`, `login`, `logout`, `password/forgot`, `password/reset` · signed in: `GET me` (user, csrf, booking limit), `PATCH me`, `DELETE me`, `POST password/change`, `GET export`, `GET/POST bookings`, `GET bookings/:ref`, `POST bookings/:ref/cancel`, `GET orders`, `POST orders/:ref/resend`.

**Admin** `/api/admin`: `auth/login` (+ `code` when 2FA is on), `auth/logout`, `auth/me`, `auth/password`, `auth/totp/{setup,enable,disable}` · `overview` · `journeys` (CRUD, `:slug/passengers[?format=csv]`) · `bookings` (list, `:ref`, `confirm`, `cancel`, `extend`, `status`, `note`) · `customers`, `customers/:id/limit-override` · `gallery` (upload, `order`, edit, delete) · `shop/photos` (upload, edit, delete), `shop/regenerate` · `orders` (`paid`, `resend`, `cancel`) · `messages` · `posts` · `data-requests` · `settings` · `activity`.

Shapes match `apps/web/src/lib/types.ts` (booking, journey, order, message, activity), plus `seats`, `seatsLeft` and similar fields.

## Connecting the site (next step)

The static site still runs on `apps/web/src/lib/store.ts` (demo mode, data in the browser). To go live: add a small API client next to the store, replace each store action with the call above (`signUp` → `POST /signup`, `createHold` → `POST /bookings`, `confirmDeposit` → `POST /bookings/:ref/confirm`, `placeOrder` → `POST /orders`, `sendMessage` → `POST /messages`, and so on), read journeys, seats and the shop from the public endpoints, build the missing pages (email verification, password reset) and set `NEXT_PUBLIC_DEMO_MODE=false`. Serve the site from the same origin (`apps/web/out` next to the API) to avoid CORS and cookie settings; otherwise set `CORS_ORIGINS` and, over HTTPS, `COOKIE_SAMESITE=none`.

## Not done yet

PostgreSQL has a schema variant but has not been run against a real server; no online card payments (manual bank transfer, as planned); no waitlist; emails go through Resend when `RESEND_API_KEY` is set and are otherwise printed to the console; legal text and the sample photos are templates and placeholders.
