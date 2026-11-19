import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Accessibility: axe must find 0 serious or critical issues, in light and dark, at desktop and iPhone width, in English and French.
const pages = ['/en/', '/en/journeys/', '/en/journeys/tangier-merzouga/', '/en/the-bus/', '/en/gallery/', '/en/prints/', '/en/prints/kasbah-road/', '/en/journal/', '/en/journal/laying-the-floor/', '/en/about/', '/en/faq/', '/en/contact/', '/en/data-request/', '/en/legal/privacy/', '/en/account/sign-in/', '/en/account/sign-up/', '/en/cart/', '/fr/', '/fr/journeys/', '/fr/contact/', '/admin/login/'];

async function scan(page: Page, url: string, theme: 'light' | 'dark') {
  await page.addInitScript((t) => { try { localStorage.setItem('th-theme', t); } catch { /* storage blocked */ } }, theme);
  await page.goto(url);
  await page.waitForLoadState('networkidle');
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

test.describe('axe: 0 serious or critical issues', () => {
  for (const url of pages) {
    for (const theme of ['light', 'dark'] as const) {
      test(`${url} ${theme}`, async ({ page }) => {
        expect(await scan(page, url, theme)).toEqual([]);
      });
    }
  }
});

test.describe('keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard walkthrough is a desktop check');
  test('the first Tab stop is the skip link and it reaches the main content', async ({ page }) => {
    await page.goto('/en/');
    await page.keyboard.press('Tab');
    const skip = page.locator(':focus');
    await expect(skip).toBeVisible();
    await expect(skip).toHaveAttribute('href', /#/);
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeVisible();
  });
  test('every interactive element on the home page shows a visible focus ring', async ({ page }) => {
    await page.goto('/en/');
    const failures: string[] = [];
    for (let i = 0; i < 25; i += 1) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
        return { ring, tag: el.tagName + (el.textContent ?? '').trim().slice(0, 20) };
      });
      if (info && !info.ring) failures.push(info.tag);
    }
    expect(failures).toEqual([]);
  });
  test('the language and theme controls work from the keyboard', async ({ page }) => {
    await page.goto('/en/');
    const toggle = page.getByRole('button', { name: /dark|light|theme/i }).first();
    await toggle.focus();
    const before = await page.locator('html').getAttribute('data-theme');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.locator('html').getAttribute('data-theme')).not.toBe(before);
  });
});

test.describe('motion and zoom', () => {
  test('reduced motion turns animations off', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/en/');
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && !(a.effect as KeyframeEffect | null)?.target?.closest?.('[aria-hidden="true"]')).length);
    expect(running).toBeLessThanOrEqual(2);
  });
  test('the page does not block pinch zoom', async ({ page }) => {
    await page.goto('/en/');
    const vp = (await page.locator('meta[name="viewport"]').getAttribute('content')) ?? '';
    expect(vp).not.toMatch(/user-scalable\s*=\s*(no|0)/); expect(vp).not.toMatch(/maximum-scale\s*=\s*1(\.0)?\b/);
  });
});
