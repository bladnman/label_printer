import { test, expect } from '@playwright/test';

/**
 * Zoom Controls Tests
 *
 * Tests zoom in, zoom out, reset, and zoom-to-fit behavior.
 * ZOOM constants from constants.js: MIN=0.25 (25%), MAX=6 (600%), STEP=0.25 (25%)
 */

test.describe('Zoom controls', () => {

  test.beforeEach(async ({ page }) => {
    // Navigate and clear storage for a clean slate
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.clear();
      // Mark the info dialog as seen so it doesn't block interactions
      localStorage.setItem('phomymo_info_seen', 'true');
    });
    await page.reload();
    await page.waitForLoadState('networkidle');

    // If the app lands on the "My Labels" dashboard (history view),
    // click "+ New Label" to enter the editor.
    const historyView = page.locator('#view-history');
    const isHistoryVisible = await historyView.evaluate(
      el => !el.classList.contains('hidden')
    );
    if (isHistoryVisible) {
      await page.locator('#history-new-label').click();
    }

    // Wait for the editor to be visible
    await expect(page.locator('#view-editor')).toBeVisible();
  });

  test('Initial zoom level is displayed', async ({ page }) => {
    const zoomLevel = page.locator('#zoom-level');
    await expect(zoomLevel).toBeVisible();

    // The zoom level should show a percentage value (e.g., "100%" or a zoom-to-fit value)
    const text = await zoomLevel.textContent();
    expect(text).toMatch(/^\d+%$/);
  });

  test('Zoom in button increases zoom level', async ({ page }) => {
    const zoomLevel = page.locator('#zoom-level');
    const zoomInBtn = page.locator('#zoom-in');

    // First reset to a known state (100%)
    await page.locator('#zoom-reset').click();
    await expect(zoomLevel).toHaveText('100%');

    // Click zoom in
    await zoomInBtn.click();

    // Zoom should increase by STEP (25%) to 125%
    await expect(zoomLevel).toHaveText('125%');
  });

  test('Zoom out button decreases zoom level', async ({ page }) => {
    const zoomLevel = page.locator('#zoom-level');
    const zoomOutBtn = page.locator('#zoom-out');

    // First reset to 100%
    await page.locator('#zoom-reset').click();
    await expect(zoomLevel).toHaveText('100%');

    // Click zoom out
    await zoomOutBtn.click();

    // Zoom should decrease by STEP (25%) to 75%
    await expect(zoomLevel).toHaveText('75%');
  });

  test('Zoom reset returns to 100%', async ({ page }) => {
    const zoomLevel = page.locator('#zoom-level');
    const zoomResetBtn = page.locator('#zoom-reset');

    // Zoom in twice to get to a non-100% value
    await zoomResetBtn.click();
    await expect(zoomLevel).toHaveText('100%');

    await page.locator('#zoom-in').click();
    await page.locator('#zoom-in').click();

    // Should be at 150%
    await expect(zoomLevel).toHaveText('150%');

    // Click reset
    await zoomResetBtn.click();

    // Should be back at 100%
    await expect(zoomLevel).toHaveText('100%');
  });

  test('Zoom to fit adjusts to label dimensions', async ({ page }) => {
    const zoomLevel = page.locator('#zoom-level');

    // Reset to 100% first
    await page.locator('#zoom-reset').click();
    await expect(zoomLevel).toHaveText('100%');

    // Change to a very different label size that would likely require zoom adjustment.
    // Switch to device tab to access label size dropdown.
    await page.locator('#tab-device').click();

    // Select a larger label size that is likely to need zoom-to-fit
    const labelSize = page.locator('#label-size');
    await labelSize.selectOption('60x20');

    // The app calls zoomToFitIfNeeded() after label size change.
    // The zoom level should be updated (may or may not change from 100% depending
    // on viewport, but the display should show a valid percentage).
    const text = await zoomLevel.textContent();
    expect(text).toMatch(/^\d+%$/);
    const zoomValue = parseInt(text, 10);
    // Zoom should be within the valid range (25% - 600%)
    expect(zoomValue).toBeGreaterThanOrEqual(25);
    expect(zoomValue).toBeLessThanOrEqual(600);
  });

  test('Zoom level display updates after zoom actions', async ({ page }) => {
    const zoomLevel = page.locator('#zoom-level');
    const zoomInBtn = page.locator('#zoom-in');

    // Reset first
    await page.locator('#zoom-reset').click();
    await expect(zoomLevel).toHaveText('100%');

    // Each click should immediately update the display
    await zoomInBtn.click();
    await expect(zoomLevel).toHaveText('125%');

    await zoomInBtn.click();
    await expect(zoomLevel).toHaveText('150%');

    await zoomInBtn.click();
    await expect(zoomLevel).toHaveText('175%');

    // Now zoom out
    const zoomOutBtn = page.locator('#zoom-out');
    await zoomOutBtn.click();
    await expect(zoomLevel).toHaveText('150%');

    await zoomOutBtn.click();
    await expect(zoomLevel).toHaveText('125%');
  });

  test('Zoom does not go below minimum (25%)', async ({ page }) => {
    const zoomLevel = page.locator('#zoom-level');
    const zoomOutBtn = page.locator('#zoom-out');

    // Reset to 100%
    await page.locator('#zoom-reset').click();
    await expect(zoomLevel).toHaveText('100%');

    // Click zoom out enough times to reach and attempt to go below the minimum
    // From 100%, 3 clicks => 25%. A 4th click should stay at 25%.
    for (let i = 0; i < 3; i++) {
      await zoomOutBtn.click();
    }
    await expect(zoomLevel).toHaveText('25%');

    // One more click should not go below 25%
    await zoomOutBtn.click();
    await expect(zoomLevel).toHaveText('25%');

    // Additional clicks should still stay at 25%
    await zoomOutBtn.click();
    await expect(zoomLevel).toHaveText('25%');
  });

  test('Zoom does not go above maximum (600%)', async ({ page }) => {
    const zoomLevel = page.locator('#zoom-level');
    const zoomInBtn = page.locator('#zoom-in');

    // Reset to 100%
    await page.locator('#zoom-reset').click();
    await expect(zoomLevel).toHaveText('100%');

    // Click zoom in enough times to reach and attempt to exceed the maximum
    // From 100%, 20 clicks => 600%. A 21st click should stay at 600%.
    for (let i = 0; i < 20; i++) {
      await zoomInBtn.click();
    }
    await expect(zoomLevel).toHaveText('600%');

    // One more click should not go above 600%
    await zoomInBtn.click();
    await expect(zoomLevel).toHaveText('600%');

    // Additional clicks should still stay at 600%
    await zoomInBtn.click();
    await expect(zoomLevel).toHaveText('600%');
  });
});
