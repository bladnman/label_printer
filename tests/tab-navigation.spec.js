import { test, expect } from '@playwright/test';

/**
 * Tab Navigation Tests
 *
 * Tests sidebar tab switching between Properties and Device tabs
 * in the right-hand properties panel of the label editor.
 */

test.describe('Sidebar tab navigation', () => {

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

  test('Design (Properties) tab is active by default in editor', async ({ page }) => {
    const propsTab = page.locator('#tab-properties');
    const deviceTab = page.locator('#tab-device');

    // Properties tab should have the active styling (text-gray-900 and border-gray-900)
    await expect(propsTab).toHaveClass(/text-gray-900/);
    await expect(propsTab).toHaveClass(/border-gray-900/);

    // Device tab should have the inactive styling (text-gray-400)
    await expect(deviceTab).toHaveClass(/text-gray-400/);

    // Properties empty state or content should be visible; device content should be hidden
    const deviceContent = page.locator('#device-content');
    await expect(deviceContent).toBeHidden();
  });

  test('Clicking Device tab shows device content and hides design content', async ({ page }) => {
    const deviceTab = page.locator('#tab-device');
    const deviceContent = page.locator('#device-content');
    const propsContent = page.locator('#props-content');
    const propsEmpty = page.locator('#props-empty');

    // Click Device tab
    await deviceTab.click();

    // Device content should now be visible
    await expect(deviceContent).toBeVisible();

    // Properties content and empty state should both be hidden
    await expect(propsContent).toBeHidden();
    await expect(propsEmpty).toBeHidden();

    // Device tab should have active styling
    await expect(deviceTab).toHaveClass(/text-gray-900/);
    await expect(deviceTab).toHaveClass(/border-gray-900/);

    // Properties tab should have inactive styling
    const propsTab = page.locator('#tab-properties');
    await expect(propsTab).toHaveClass(/text-gray-400/);
  });

  test('Switching back to Design tab restores design content', async ({ page }) => {
    const propsTab = page.locator('#tab-properties');
    const deviceTab = page.locator('#tab-device');
    const deviceContent = page.locator('#device-content');

    // Switch to Device tab first
    await deviceTab.click();
    await expect(deviceContent).toBeVisible();

    // Switch back to Properties tab
    await propsTab.click();

    // Device content should be hidden again
    await expect(deviceContent).toBeHidden();

    // Properties tab should be active again
    await expect(propsTab).toHaveClass(/text-gray-900/);
    await expect(propsTab).toHaveClass(/border-gray-900/);

    // Either props-empty or props-content should be visible (depending on selection state)
    const propsEmpty = page.locator('#props-empty');
    const propsContent = page.locator('#props-content');
    const emptyVisible = await propsEmpty.isVisible();
    const contentVisible = await propsContent.isVisible();
    expect(emptyVisible || contentVisible).toBe(true);
  });

  test('Properties panel content persists when switching tabs and back', async ({ page }) => {
    // Add a text element so the properties panel shows content
    const addTextBtn = page.locator('#add-text');
    await addTextBtn.click();

    // Wait for properties content to appear (element is selected after adding)
    const propsContent = page.locator('#props-content');
    await expect(propsContent).toBeVisible();

    // Read a stable property value — the font size input for the text element
    const fontSizeInput = page.locator('#prop-font-size');
    await expect(fontSizeInput).toBeVisible();
    const fontSizeBefore = await fontSizeInput.inputValue();

    // Also capture the element position (X)
    const propX = page.locator('#prop-x');
    const xBefore = await propX.inputValue();

    // Switch to Device tab
    const deviceTab = page.locator('#tab-device');
    await deviceTab.click();
    await expect(page.locator('#device-content')).toBeVisible();
    await expect(propsContent).toBeHidden();

    // Switch back to Properties tab
    const propsTab = page.locator('#tab-properties');
    await propsTab.click();

    // Properties content should be visible again with the same content
    await expect(propsContent).toBeVisible();
    await expect(fontSizeInput).toBeVisible();
    const fontSizeAfter = await fontSizeInput.inputValue();
    const xAfter = await propX.inputValue();

    // Values should be preserved
    expect(fontSizeAfter).toBe(fontSizeBefore);
    expect(xAfter).toBe(xBefore);
  });

  test('Device tab shows connection controls (connect button)', async ({ page }) => {
    const deviceTab = page.locator('#tab-device');
    const deviceContent = page.locator('#device-content');

    // Switch to Device tab
    await deviceTab.click();
    await expect(deviceContent).toBeVisible();

    // Device content should show the label size dropdown
    const labelSizeSelect = page.locator('#label-size');
    await expect(labelSizeSelect).toBeVisible();

    // Device content should show printer model selector
    const printerModel = page.locator('#printer-model');
    await expect(printerModel).toBeVisible();

    // Device content should show print density control
    const printDensity = page.locator('#print-density');
    await expect(printDensity).toBeVisible();

    // The top-bar connect button should be present in the editor view
    const connectBtn = page.locator('#connect-btn');
    await expect(connectBtn).toBeVisible();
    await expect(connectBtn).toContainText('Connect');
  });
});
