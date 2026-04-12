import { test, expect } from '@playwright/test';

test.describe('Label size defaults (D50 44x16mm)', () => {

  test.beforeEach(async ({ page, context }) => {
    // Clear localStorage so we test clean-slate behavior
    await context.clearCookies();
    await page.goto('/');
    // Clear storage after navigation so the domain matches
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForLoadState('networkidle');
  });

  test('dropdown defaults to 44x16mm on fresh load', async ({ page }) => {
    const select = page.locator('#label-size');
    await expect(select).toHaveValue('44x16');
  });

  test('44x16mm option exists in dropdown', async ({ page }) => {
    const option = page.locator('#label-size option[value="44x16"]');
    await expect(option).toBeAttached();
    await expect(option).toHaveText('44x16mm');
  });

  test('first dropdown option is 44x16mm', async ({ page }) => {
    const firstOption = page.locator('#label-size option:first-child');
    await expect(firstOption).toHaveAttribute('value', '44x16');
  });

  test('dropdown contains D-series sizes, not M-series', async ({ page }) => {
    // D-series sizes that MUST be present
    const dSeriesSizes = ['44x16', '40x16', '30x16', '60x20', '50x20'];
    for (const size of dSeriesSizes) {
      const option = page.locator(`#label-size option[value="${size}"]`);
      await expect(option, `D-series size ${size} should exist`).toBeAttached();
    }

    // M-series sizes that should NOT be present on fresh load
    const mSeriesSizes = ['12x40', '15x30', '25x50', '40x30', '50x80', '60x40'];
    for (const size of mSeriesSizes) {
      const option = page.locator(`#label-size option[value="${size}"]`);
      await expect(option, `M-series size ${size} should not exist`).not.toBeAttached();
    }
  });

  test('mobile dropdown also defaults to 44x16mm', async ({ page }) => {
    const mobileSelect = page.locator('#mobile-label-size');
    await expect(mobileSelect).toHaveValue('44x16');
  });

  test('mobile dropdown contains D-series sizes', async ({ page }) => {
    const dSeriesSizes = ['44x16', '40x16', '30x16'];
    for (const size of dSeriesSizes) {
      const option = page.locator(`#mobile-label-size option[value="${size}"]`);
      await expect(option, `Mobile D-series size ${size} should exist`).toBeAttached();
    }
  });

  test('canvas renders at 44x16 dimensions', async ({ page }) => {
    // Check the print size display shows 44x16
    const printSize = page.locator('#print-size');
    await expect(printSize).toContainText('44');
    await expect(printSize).toContainText('16');
  });
});

test.describe('Favicon', () => {

  test('favicon link tag exists in head', async ({ page }) => {
    await page.goto('/');
    const favicon = page.locator('link[rel="icon"]');
    await expect(favicon).toBeAttached();
    await expect(favicon).toHaveAttribute('type', 'image/svg+xml');
    await expect(favicon).toHaveAttribute('href', '/favicon.svg');
  });

  test('favicon.svg is served and valid', async ({ page }) => {
    const response = await page.goto('/favicon.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
  });
});

test.describe('App loads correctly', () => {

  test('page title is set', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Label Printer/);
  });

  test('main UI elements are present', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Canvas area should exist
    await expect(page.locator('canvas').first()).toBeAttached();

    // Label size dropdown should exist and be functional
    await expect(page.locator('#label-size')).toBeAttached();
  });
});
