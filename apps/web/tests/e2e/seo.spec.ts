import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

// Every public URL listed in the built sitemap is opened and checked for the SEO basics the playbook asks for.
const out = path.resolve(__dirname, '../../out');
const sitemap = fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8');
const paths = [...sitemap.matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);

test.describe('SEO on every page in the sitemap', () => {
  test('the sitemap lists the whole public site', () => {
    expect(paths.length).toBeGreaterThan(60);
    expect(paths.some((p) => p.startsWith('/admin') || p.includes('/account') || p.includes('/cart'))).toBe(false);
  });

  for (const p of paths) {
    test(`metadata ${p}`, async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop', 'metadata does not change with the viewport');
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      const res = await page.goto(p);
      expect(res?.status()).toBe(200);
      const locale = p.split('/')[1];
      await expect(page.locator('html')).toHaveAttribute('lang', locale);

      const title = await page.title();
      expect(title.length, `title "${title}"`).toBeGreaterThan(5);
      expect(title.length, `title "${title}" is over 60 characters`).toBeLessThanOrEqual(60);
      const desc = (await page.locator('meta[name="description"]').getAttribute('content')) ?? '';
      expect(desc.length, `description "${desc}"`).toBeGreaterThanOrEqual(80);
      expect(desc.length, `description is over 160 characters`).toBeLessThanOrEqual(160);

      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical).toMatch(new RegExp(`^https://[^/]+${p.replace(/[/.]/g, '\\$&')}$`));
      const hreflang = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((els) => els.map((e) => e.getAttribute('hreflang')));
      expect(hreflang.sort()).toEqual(['en', 'fr', 'x-default']);

      await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
      await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
      await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);

      await expect(page.locator('h1')).toHaveCount(1);
      const headings = await page.locator('h1, h2, h3, h4').evaluateAll((els) => els.map((e) => Number(e.tagName[1])));
      headings.forEach((lvl, i) => { if (i > 0) expect(lvl - headings[i - 1], `heading order on ${p}: ${headings.join(',')}`).toBeLessThanOrEqual(1); });

      const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
      expect(ld.length).toBeGreaterThan(0);
      for (const block of ld) { const data = JSON.parse(block); expect(JSON.stringify(data)).toContain('schema.org'); }

      const bad = await page.locator('img').evaluateAll((imgs) => imgs.filter((i) => !i.hasAttribute('alt') || !i.getAttribute('width') || !i.getAttribute('height')).map((i) => i.getAttribute('src')));
      expect(bad, 'images without alt, width or height').toEqual([]);
      const links = await page.locator('a[href]').evaluateAll((as) => as.filter((a) => a.getAttribute('target') === '_blank' && !/noopener/.test(a.getAttribute('rel') ?? '')).map((a) => a.getAttribute('href')));
      expect(links, 'target=_blank links without rel=noopener').toEqual([]);
      expect(errors, 'console or page errors').toEqual([]);
    });
  }

  test('private and transactional pages ask search engines to stay away', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop');
    for (const p of ['/en/account/sign-in/', '/en/account/bookings/', '/en/cart/', '/en/book/', '/en/booking/', '/admin/', '/admin/login/']) {
      await page.goto(p);
      await expect(page.locator('meta[name="robots"][content*="noindex"]'), p).toHaveCount(1);
    }
  });

  test('robots.txt blocks private areas and points to the sitemap', async ({ request }) => {
    const r = await request.get('/robots.txt');
    expect(r.status()).toBe(200);
    const t = await r.text();
    expect(t).toMatch(/Disallow: \/admin/); expect(t).toMatch(/Disallow: \/\*?\/?account|Disallow: \/(en|fr)?\/?account/); expect(t).toMatch(/Sitemap: https:\/\//);
  });

  test('a wrong address shows the friendly 404', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop');
    const res = await page.goto('/en/this-page-does-not-exist/');
    expect(res?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveCount(1);
  });
});
