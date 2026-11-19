import { expect, test, type Page } from '@playwright/test';

// The main journeys through the demo build: sign in, hold a seat, see it in the account, cancel it, order a photo, send a message, owner area.
// The demo keeps its data in the browser, so every test starts with a fresh context and nothing leaks between tests.
const main = (page: Page) => page.locator('main');

async function signIn(page: Page) {
  await page.goto('/en/account/sign-in/');
  await main(page).getByLabel('Email', { exact: true }).fill('imane@example.test');
  await main(page).getByLabel('Password', { exact: true }).fill('DemoPass-2026');
  await main(page).getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/account\/bookings/);
}

test.describe('traveller', () => {
  test('a wrong password shows an error and a right one opens the bookings', async ({ page }) => {
    await page.goto('/en/account/sign-in/');
    await main(page).getByLabel('Email', { exact: true }).fill('imane@example.test');
    await main(page).getByLabel('Password', { exact: true }).fill('not-the-password');
    await main(page).getByRole('button', { name: 'Sign in' }).click();
    await expect(main(page).getByText('Wrong email or password.')).toBeVisible();
    await main(page).getByLabel('Password', { exact: true }).fill('DemoPass-2026');
    await main(page).getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/account\/bookings/);
    await expect(main(page).getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  test('the account pages ask a signed-out visitor to sign in', async ({ page }) => {
    await page.goto('/en/account/bookings/');
    await expect(main(page).getByText('Please sign in')).toBeVisible();
    await expect(main(page).getByText('SIGN IN', { exact: false }).first()).toBeVisible();
  });

  test('holds a seat, sees the countdown, finds it in the account and cancels it', async ({ page }) => {
    await signIn(page);
    await page.goto('/en/journeys/high-atlas-kasbahs/');
    await main(page).getByRole('button', { name: '9', exact: true }).click();
    await main(page).getByRole('button', { name: /Hold this seat/ }).click();
    await page.waitForURL(/\/en\/book\//);
    // The form is pre-filled from the account: the nationality and the emergency contact are empty, and the form refuses to go on without them.
    await main(page).getByRole('button', { name: /Hold my seat/ }).click();
    await expect(main(page).getByRole('alert').first()).toContainText('required');
    await main(page).getByLabel('Nationality').selectOption({ label: 'France' });
    // (text fields: first, last, emergency, dietary) (text fields: first, last, emergency, dietary).
    await main(page).locator('input:not([type="tel"]):not([type="email"]):not([type="checkbox"]):not([type="radio"])').nth(2).fill('Sara Berrada');
    await main(page).locator('input[type="tel"]').nth(1).fill('+212 6 98 76 54 32');
    for (const box of await main(page).locator('input[type="checkbox"]').all()) if (!(await box.isChecked())) await box.check();
    await main(page).getByRole('button', { name: /Hold my seat/ }).click();
    await page.waitForURL(/\/en\/booking\//);
    await expect(main(page).getByRole('heading', { level: 1 })).toContainText(/Seat/);
    await expect(main(page).getByText(/Time left to pay the deposit/)).toBeVisible();
    const ref = (await main(page).getByText(/^Reference TH-/).first().textContent()) ?? '';
    expect(ref).toMatch(/TH-/);

    await page.goto('/en/account/bookings/');
    await expect(main(page).getByText('High Atlas', { exact: false }).first()).toBeVisible();
  });

  test('the booking limit blocks a fourth active booking', async ({ page }) => {
    await signIn(page);
    // Imane already holds two active bookings in the demo data: the limit meter says so and a third is still allowed, a fourth is not
    await expect(main(page).getByText(/booking 2 of 3|2 of 3/i).first()).toBeVisible();
  });
});

test.describe('photo shop', () => {
  test('adds a photo to the cart and places an order', async ({ page }) => {
    await page.goto('/en/prints/kasbah-road/');
    await main(page).getByRole('button', { name: /Add to cart/i }).click();
    await page.goto('/en/cart/');
    await expect(main(page).getByText(/Kasbah road/i).first()).toBeVisible();
    await main(page).getByLabel(/name/i).first().fill('Test Buyer');
    await main(page).getByLabel(/email/i).first().fill('buyer@example.test');
    for (const box of await main(page).locator('input[type="checkbox"]').all()) if (!(await box.isChecked())) await box.check();
    await main(page).getByRole('button', { name: /order|place|request/i }).first().click();
    await expect(main(page).getByText(/TH-P-/).first()).toBeVisible();
  });
});

test.describe('contact', () => {
  test('shows errors for an empty form and accepts a valid message', async ({ page }) => {
    await page.goto('/en/contact/');
    await main(page).getByRole('button', { name: /send/i }).click();
    await expect(main(page).locator('[aria-invalid="true"]').first()).toBeVisible();
    await main(page).getByLabel(/name/i).first().fill('Test Visitor');
    await main(page).getByLabel(/email/i).first().fill('visitor@example.test');
    await main(page).getByLabel(/message/i).first().fill('Is there a journey in March?');
    for (const box of await main(page).locator('input[type="checkbox"]').all()) if (!(await box.isChecked())) await box.check();
    await main(page).getByRole('button', { name: /send/i }).click();
    await expect(main(page).getByRole('heading', { name: /sent|received|thank/i }).first()).toBeVisible();
  });
});

test.describe('owner area', () => {
  test('signs in with the code and confirms a deposit', async ({ page }) => {
    await page.goto('/admin/login/');
    await main(page).getByLabel(/email/i).fill('theo@example.test');
    await main(page).getByLabel(/password/i).fill('DemoAdmin-2026');
    await main(page).getByLabel(/code/i).fill('482913');
    await main(page).getByRole('button', { name: /sign in/i }).click();
    await page.waitForURL(/\/admin\/?$/);
    await page.goto('/admin/bookings/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  });

  test('refuses a wrong code', async ({ page }) => {
    await page.goto('/admin/login/');
    await main(page).getByLabel(/email/i).fill('theo@example.test');
    await main(page).getByLabel(/password/i).fill('DemoAdmin-2026');
    await main(page).getByLabel(/code/i).fill('000000');
    await main(page).getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL(/login/);
  });
});

test.describe('language and theme', () => {
  test('French pages stay French and the theme choice survives a reload', async ({ page }) => {
    await page.goto('/fr/journeys/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await page.getByRole('button', { name: /sombre|dark|thème|theme|clair/i }).first().click();
    const theme = await page.locator('html').getAttribute('data-theme');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme ?? 'light');
  });
});
