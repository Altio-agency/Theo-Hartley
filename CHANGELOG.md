# Changelog

## 1.0.0
- Public site: home, journeys, journey detail with seat map, booking details, hold and countdown, the bus, gallery with viewer, about, photo shop, photo detail, cart and checkout, journal, FAQ, contact, data request, legal set, 404.
- Traveller account: sign in, sign up, bookings with booking-limit meter, orders, profile and privacy.
- Owner area (demo): overview, journeys, bookings and detail, customers, gallery, photo shop, orders, journal, messages, settings, legal, activity.
- English and French, light and dark theme, sitemap, robots, structured data, manifest and icons, `.htaccess`.
- Backend (`apps/api`): accounts with email verification and password reset; booking engine with no overbooking, 48 hour holds and the booking-limit rule on the server; photo shop with automatic watermark, private originals and expiring download links; gallery and journal managers; owner and staff roles with optional two-step sign-in; activity log; sitemap and robots from the database; zod-validated environment, pino logging, rate limits, flood and upload caps, backup script, nginx config.
- Tests: 70 API tests (44 API, 26 security: access-control sweep, injection, abuse limits, headers, production guards), 26 website unit and static-security tests, 241 browser tests (SEO on every sitemap URL, axe accessibility in light and dark, phone widths, tap targets, keyboard, main flows), coverage gate, leak scan, production audit with 0 vulnerabilities.
- Fixes found by those tests: colour contrast in dark mode and on blue blocks, tap targets under 44 px, meta descriptions too short or duplicated, prefetch 404s in the console, no Content-Security-Policy in `.htaccess`.
- Checks: types, lint, translation parity, booking-rule tests, leak scan, build guard for placeholder business details.
- Known gaps: site not yet connected to the API, Lighthouse performance 81 to 86 on mobile (target 95), PostgreSQL and real-device runs pending.
