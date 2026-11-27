import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
};

const firstCountry = (page: Page) =>
  page.locator('tbody tr:not([hidden]) th').first().textContent();

test('loads under the base path without console errors', async ({ page }) => {
  const errors = collectErrors(page);
  const res = await page.goto('./');
  expect(res?.status()).toBe(200);
  expect(page.url()).toContain('/Starlink-Prices/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(38);
  expect(errors).toEqual([]);
});

test('never ships an API key or calls the rates API from the browser', async ({ page }) => {
  const apiCalls: string[] = [];
  page.on('request', (req) => req.url().includes('exchangerate-api') && apiCalls.push(req.url()));
  await page.goto('./');
  expect(await page.content()).not.toMatch(/v6\.exchangerate-api\.com\/v6\//);
  expect(apiCalls.filter((u) => u.includes('/v6/'))).toEqual([]);
});

for (const width of [375, 768, 1440]) {
  test(`no horizontal scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('./');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('has no serious or critical axe violations', async ({ page }) => {
  await page.goto('./');
  const { violations } = await new AxeBuilder({ page }).analyze();
  const severe = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(severe.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('search filters countries and shows an empty state', async ({ page }) => {
  await page.goto('./');
  const search = page.getByLabel('Search countries');
  await search.fill('pol');
  await expect(page.locator('tbody tr:not([hidden])')).toHaveCount(1);
  await expect(page.getByRole('status')).toContainText('Showing 1 of 38');

  await search.fill('atlantis');
  await expect(page.locator('tbody tr:not([hidden])')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.locator('tbody tr:not([hidden])')).toHaveCount(38);
  await expect(search).toBeFocused();
});

test('column headers sort by keyboard and keep the sort select in sync', async ({ page }) => {
  await page.goto('./');
  const header = page.getByRole('columnheader', { name: /Mini/ });
  await header.getByRole('button').focus();
  await page.keyboard.press('Enter');
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  expect(await firstCountry(page)).toBe('Romania');
  await expect(page.getByLabel('Sort by')).toHaveValue('mini-asc');

  await page.keyboard.press('Space');
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  expect(await firstCountry(page)).toBe('Svalbard & Jan Mayen');
  // Markets without a Mini stay at the bottom in both directions.
  await expect(page.locator('tbody tr').last().locator('td').first()).toHaveText('Not sold');

  await page.getByLabel('Sort by').selectOption('name-desc');
  expect(await firstCountry(page)).toBe('United Kingdom');
});

test('currency switch converts every price', async ({ page }) => {
  await page.goto('./');
  const germanyMini = page.locator('tr[data-name="Germany"] .price').first();
  await expect(germanyMini).toHaveText('€225');
  await page.getByLabel('Show prices in').selectOption('USD');
  await expect(germanyMini).toHaveText(/^\$\d+$/);
  await page.getByLabel('Show prices in').selectOption('PLN');
  await expect(germanyMini).toHaveText(/zł/);
  await page.getByLabel('Show prices in').selectOption('EUR');
  await expect(germanyMini).toHaveText('€225');
});
