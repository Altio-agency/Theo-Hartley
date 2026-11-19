# Testing

How this project follows the testing layers of the Altio template playbook (part 8). Everything runs from `npm run check`, `npm run test:e2e` and `npm run audit:prod`.

| Layer | Tool | Where | Result at 1.0.0 |
|---|---|---|---|
| Types | `tsc --noEmit` | web and API | clean |
| Lint | ESLint | `apps/web` | clean |
| Unit | vitest | `apps/web/tests/booking.test.ts` (booking limit, hold expiry, pricing, formatting) | 14 tests |
| i18n | vitest | `apps/web/tests/i18n.test.ts` (EN and FR have the same keys) | 4 tests |
| Content safety | `scripts/check-leaks.mjs` | web source, built site, API source | clean (the built-site scan fails on purpose while example business details remain) |
| API | vitest + supertest | `apps/api/test/api.test.ts` | 44 tests |
| Race conditions | parallel requests in the API suite | last seat with 3 buyers, 5 rounds; 8 buyers for 5 seats; hold expiry | pass |
| Security | vitest + supertest | `apps/api/test/security.test.ts` (access-control sweep, injection, abuse limits, headers, production guards) | 26 tests |
| Static security | vitest | `apps/web/tests/security.test.ts` (.htaccess headers and CSP, injection patterns in source) | 8 tests |
| End to end | Playwright | `apps/web/tests/e2e/flows.spec.ts` (sign in, hold a seat, cancel, order a photo, contact, owner area, language and theme) | 18 runs (9 flows, desktop and iPhone) |
| SEO | Playwright | `seo.spec.ts`: every sitemap URL (78): title, description, canonical, hreflang, Open Graph, one h1, heading order, JSON-LD parses, images have alt and size, no console errors; noindex on private pages; robots.txt; 404 | 78 runs |
| Accessibility | Playwright + axe | `a11y.spec.ts`: 0 serious or critical issues on 21 pages in light and dark, desktop and iPhone; skip link; visible focus; theme toggle by keyboard; reduced motion; zoom allowed | desktop and iPhone |
| Responsive | Playwright | `responsive.spec.ts`: no sideways scroll at 320, 375, 390, 430 px; tap targets at least 44 by 32 px; 16 px form text | iPhone project |
| Coverage | vitest + v8 | critical path (services, auth, routes) must stay at 80% lines | 95% of lines overall |
| Dependencies | `npm audit --omit=dev --audit-level=high` | root | 0 vulnerabilities |
| Performance | Lighthouse (mobile, lab) | run by hand on three pages | Accessibility, Best Practices, SEO 100; Performance 81 to 86 (see below) |

The browser suite is 241 tests that run, plus 131 that skip on purpose (a check that belongs to the other viewport project).

## Commands

```bash
npm run check          # types, lint, i18n, unit, leak scan, API types, API tests
npm run test:e2e       # builds the preview site and runs the browser suite (uses the Chrome that is installed)
npm run audit:prod
npm run check:all      # all of the above
npm run test:coverage -w @theo/api
```

Playwright uses the installed Chrome (`channel: "chrome"`). On a machine without Chrome run `npx playwright install chromium` and set `PW_CHANNEL=chromium`.

Rate limits are off in the API tests so they can send many requests; the security suite switches them on only inside its "abuse limits" block.

## What the browser suite found and fixed

- Prefetch requests for page files that a plain static host cannot serve (404 in the console on every page): link prefetch is now off.
- Colour contrast below 4.5:1 in several places (language links in the footer, text on the blue blocks, the dark-theme blue): fixed through tokens, including a new `on-accent-muted` token.
- Footer links, the language switch and the top bar link below 44 px tall: a `touch-target` mixin now sizes them.
- Meta descriptions under 100 characters, and the same description on all twelve print pages: descriptions are now fitted to 110 to 155 characters and print pages describe their own photo.
- The static `.htaccess` had no Content-Security-Policy and did not block dotfiles: both added.

## Known gaps

- **Performance.** Lighthouse mobile (throttled, lab): home 82, journey 86, print 81; LCP 4 to 5 s, CLS 0.098 on the home page. The LCP element is the headline; the cause is the render-blocking CSS chunks. Target is 95 and under 2 s. No Lighthouse CI is wired up yet.
- No visual snapshot tests, no real iOS or Android run, no PostgreSQL run.
- The e2e suite covers the demo (browser-stored) site. Once the site is connected to the API, add flows that run against the API.
