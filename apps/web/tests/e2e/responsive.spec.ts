import { expect, test } from '@playwright/test';

// No sideways scroll at 320, 375, 390 and 430 px, and no tap target under 44 px on the pages people use on a phone.
const pages = ['/en/', '/en/journeys/', '/en/journeys/tangier-merzouga/', '/en/gallery/', '/en/prints/', '/en/prints/kasbah-road/', '/en/the-bus/', '/en/contact/', '/en/cart/', '/en/account/sign-in/', '/fr/', '/fr/journeys/'];

test.describe('phone widths', () => {
  test.skip(({ isMobile }) => !isMobile, 'runs in the iPhone project');
  for (const width of [320, 375, 390, 430]) {
    for (const url of pages) {
      test(`${url} at ${width}px has no sideways scroll`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(url);
        await page.waitForLoadState('networkidle');
        const over = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
        expect(over.doc, `scrollWidth ${over.doc} > ${over.win}`).toBeLessThanOrEqual(over.win);
      });
    }
  }
  for (const url of ['/en/', '/en/journeys/', '/en/contact/']) {
    test(`${url} buttons and links are at least 44 px tall and 32 px wide`, async ({ page }) => {
      await page.goto(url);
      const small = await page.evaluate(() => {
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary')) {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || el.closest('[aria-hidden="true"]')) continue;
          if (el.matches('input[type="checkbox"], input[type="radio"]')) continue; // the whole label is the tap target
          if (el.matches('a') && getComputedStyle(el).display === 'inline' && el.closest('p, li')) continue; // links inside a sentence are exempt (WCAG 2.5.8)
          if (r.height < 43.5 || r.width < 32) out.push(`${el.tagName} "${(el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
        return out;
      });
      expect(small).toEqual([]);
    });
  }
  test('form fields use at least 16 px text so iOS does not zoom in', async ({ page }) => {
    await page.goto('/en/contact/');
    const sizes = await page.locator('input:visible, textarea:visible, select:visible').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  });
});
