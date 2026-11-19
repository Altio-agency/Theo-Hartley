import { defineConfig } from '@playwright/test';

// End-to-end tests run against the BUILT static site (npm run build, then npm run e2e).
// They use the Chrome that is already installed (channel "chrome"): no browser download. On CI without Chrome, run `npx playwright install chromium` and remove the channel.
const channel = process.env.PW_CHANNEL ?? 'chrome';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:3200', channel, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'iphone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } },
  ],
  webServer: { command: 'npx serve out -l 3200', url: 'http://localhost:3200/en/', reuseExistingServer: true, timeout: 60_000 },
});
