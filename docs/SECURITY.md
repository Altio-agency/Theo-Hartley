# Security

Controls in this project, grouped like the playbook (part 7), with the test that proves each one. `T:` names the test file.

## Secrets and configuration
- Every API variable is listed in `apps/api/.env.example` and validated with zod at startup (`src/env.ts`); a bad value stops the server with a clear message. T: security.test.ts "production refuses weak or default configuration".
- Demo mode needs no secrets. In production the server refuses a short or repeated-character `SESSION_SECRET`, a short `IP_HASH_SALT` or `OWNER_PASSWORD`, an example `SITE_ORIGIN`, and public and private upload folders that overlap.
- `.env`, databases, uploads, the private photo folder, backups and the first-login file are git-ignored. The demo seed refuses to run in production.

## Input and output (injection)
- zod validates every body, and unknown fields are dropped. Prisma is the only database access: no string-built SQL. T: "SQL and template payloads in every kind of input change nothing and never produce a 500".
- Mass assignment is blocked (a visitor cannot send `role` or `emailVerified`). Prototype pollution payloads are ignored. CRLF in emails is rejected. T: injection block.
- Responses are JSON with `nosniff`; stored scripts are returned as inert text and React escapes them when shown. JSON-LD escapes `<`. The website source is scanned for `eval`, `innerHTML =`, `document.write`, `javascript:` links and for any `dangerouslySetInnerHTML` that is not escaped JSON-LD or a fixed theme script. T: web `security.test.ts`.
- The query parser is the simple one (no nested objects from `?a[b]=c`).
- Public forms have a honeypot field and a minimum time (`startedAt`); bots get a normal answer and nothing is stored.
- CSV exports neutralise spreadsheet formulas.

## Authentication, sessions, access control
- argon2id passwords, lockout after 5 failures (HTTP 423), same answer and timing for unknown emails and wrong passwords, same answer when signing up with an existing address.
- Server sessions in an httpOnly, SameSite cookie (Secure in production). Only the SHA-256 of the session id is stored. Password change or reset signs the other devices out.
- CSRF token in `X-CSRF-Token` on every write, plus an Origin allowlist.
- Email verification and reset links are single use and expire (48 hours, 1 hour).
- Two-step sign-in (TOTP, 30 s, plus or minus one step, constant-time compare, a used code cannot be replayed) for the owner area.
- Roles are checked on the server for every route. T: "access control sweep" walks every admin and account route and expects 401 for a stranger and 403 for a traveller (46 admin routes), plus tests that one traveller cannot touch another's booking.

## Flooding and denial of service
Layers, from the outside in:
1. **Cloudflare** in front (proxy, WAF, bot protection, DDoS absorption) and `TRUST_PROXY_HOPS=2`.
2. **nginx** (`deploy/nginx.conf`): per-address request and connection limits, 45 MB body cap, header and body timeouts (slowloris), private folder and dotfiles denied. Not yet tested on a live server.
3. **The app**: global 400 requests a minute per address, public reads 120, admin 600, sign-in 20 per 15 minutes, sign-ups 10 an hour, forms 12 an hour, orders 12 per 10 minutes, bookings 15 per 10 minutes, lookups 12 a minute, downloads 30 per 10 minutes. A forged `X-Forwarded-For` does not dodge them. T: "abuse limits" (a burst of 140 reads gives only 200 and 429, never a 5xx).
4. **Resource caps**: JSON bodies 100 KB (413), uploads 40 MB, photos over 80 megapixels rejected before decoding (decompression bomb test), at most 2 photos processed at once with a short queue (503 beyond it), header timeout 15 s, request timeout 60 s, 1000 connections.

## Files and privacy
- Originals live in a private folder that is never mounted; public files are re-encoded WebP with EXIF and GPS removed; names are random. Type is checked by decoding, not by file name. T: "serves the private folder to nobody" (traversal, encoded traversal, direct paths) and the 24 MP upload test.
- Downloads need a signed token (hash stored), expire, have a use limit and are logged. T: "takes an order ... delivers the original through a limited expiring link".
- IPs are stored as salted hashes. Consent log, privacy requests with a 30-day due date, account export and delete. Logs (pino) hide cookies, auth headers and CSRF tokens and never contain bodies.
- No card data is handled: payment is by bank transfer; there is no payment code.

## Headers (API, and `.htaccess` for the static site)
Content-Security-Policy (`default-src 'self'`, no framing, no objects, `base-uri` and `form-action` self, upgrade-insecure-requests in production), HSTS, Referrer-Policy, Permissions-Policy, Cross-Origin-Resource-Policy, `X-Content-Type-Options`, no `X-Powered-By`; CORS only for listed origins with credentials. T: "sends the security headers on API, SEO and error responses", "answers CORS only for allowed origins", web `.htaccess` tests.
Inline scripts and styles are allowed in the CSP because the static export inlines its bootstrap code; everything else is same-origin only.

## Supply chain
`npm run audit:prod` reports 0 vulnerabilities. Prisma's command-line helper pulls two packages with known advisories (`effect`, `deepmerge-ts`); the root `package.json` pins patched versions through `overrides`. Re-check after every Prisma upgrade. The leak scan covers the website and API source.

## Before launch (owner)
Real domain and HTTPS, Cloudflare proxy on, `nginx -t` on the real config, strong secrets in the environment, 2FA turned on for the owner, backup and a tested restore, security headers checked on the live URL, legal pages reviewed.
