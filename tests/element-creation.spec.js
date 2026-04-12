import { test, expect } from '@playwright/test';

/**
 * Element creation and basic operations tests for the label editor.
 *
 * The app stores element state in a module-scoped `state` object that is NOT
 * on `window`, so we rely on DOM indicators to verify actions:
 *   - #status-message  – shows confirmation text after operations
 *   - #props-content   – visible when an element is selected
 *   - #props-empty     – visible when nothing is selected
 *   - #elements-list .element-list-item – one per element (visible when the
 *     Elements dropdown is open)
 *
 * Navigation: With empty localStorage the app opens directly into the editor
 * (no "My Labels" dashboard to click through).
 */

test.describe('Element creation and basic operations', () => {

  test.beforeEach(async ({ page, context }) => {
    // Clear all storage so we get a clean editor on every test
    await context.clearCookies();
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.clear();
      // Suppress the first-visit info dialog that overlays the entire editor
      localStorage.setItem('phomymo_info_seen', 'true');
    });
    await page.reload();
    await page.waitForLoadState('networkidle');

    // With no saved labels, the app opens directly to the editor view.
    // Verify we're in the editor by checking the canvas container is visible.
    await expect(page.locator('#canvas-container')).toBeVisible();
  });

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /**
   * Open the Tools dropdown (barcode, QR, shapes live inside it).
   */
  async function openToolsDropdown(page) {
    await page.locator('#add-tools-btn').click();
    await expect(page.locator('#tools-dropdown')).toBeVisible();
  }

  /**
   * Open the Elements dropdown and return the count of element-list-items.
   * The dropdown must be opened for updateElementsList() to fire.
   */
  async function getElementCount(page) {
    await page.locator('#elements-btn').click();
    await expect(page.locator('#elements-dropdown')).toBeVisible();
    const count = await page.locator('#elements-list .element-list-item').count();
    // Close dropdown by clicking elsewhere
    await page.locator('#canvas-container').click({ position: { x: 1, y: 1 } });
    // Wait for dropdown to close
    await expect(page.locator('#elements-dropdown')).toBeHidden();
    return count;
  }

  /**
   * Add a text element by clicking the toolbar button.
   * Waits for the status message to confirm.
   */
  async function addText(page) {
    await page.locator('#add-text').click();
    await expect(page.locator('#status-message')).toHaveText('Text added');
  }

  /**
   * Add a barcode element via the Tools dropdown.
   */
  async function addBarcode(page) {
    await openToolsDropdown(page);
    await page.locator('#add-barcode').click();
    await expect(page.locator('#status-message')).toHaveText('Barcode added');
  }

  /**
   * Add a QR code element via the Tools dropdown.
   */
  async function addQR(page) {
    await openToolsDropdown(page);
    await page.locator('#add-qr').click();
    await expect(page.locator('#status-message')).toHaveText('QR code added');
  }

  /**
   * Add a rectangle shape via the Tools dropdown.
   */
  async function addShape(page) {
    await openToolsDropdown(page);
    await page.locator('.shape-option[data-shape="rectangle"]').click();
    await expect(page.locator('#status-message')).toHaveText('Rectangle added');
  }

  // ---------------------------------------------------------------------------
  // 1. Editor loads with empty canvas
  // ---------------------------------------------------------------------------

  test('editor loads with empty canvas after fresh start', async ({ page }) => {
    // Canvas should be present
    const canvas = page.locator('#canvas-container canvas');
    await expect(canvas.first()).toBeAttached();

    // Elements list should be empty
    const count = await getElementCount(page);
    expect(count).toBe(0);

    // Status bar should say Ready (initial state)
    // (It may have been updated by the time we reach here, so we just verify
    // no element-related status.)
    // Properties panel should show the empty state
    await expect(page.locator('#props-empty')).toBeVisible();
    await expect(page.locator('#props-content')).toBeHidden();
  });

  // ---------------------------------------------------------------------------
  // 2. Add text element
  // ---------------------------------------------------------------------------

  test('add text element appears and is selected', async ({ page }) => {
    await addText(page);

    // The newly added text element should be selected -> props-content visible
    // Note: addTextElement starts inline editing with a 50ms timeout, so the
    // props panel should be populated shortly after.
    await expect(page.locator('#props-content')).toBeVisible({ timeout: 2000 });
    await expect(page.locator('#props-empty')).toBeHidden();

    // Verify element exists in the elements list
    const count = await getElementCount(page);
    expect(count).toBe(1);
  });

  // ---------------------------------------------------------------------------
  // 3. Add barcode element
  // ---------------------------------------------------------------------------

  test('add barcode element appears and is selected', async ({ page }) => {
    await addBarcode(page);

    await expect(page.locator('#props-content')).toBeVisible();
    await expect(page.locator('#props-empty')).toBeHidden();

    const count = await getElementCount(page);
    expect(count).toBe(1);
  });

  // ---------------------------------------------------------------------------
  // 4. Add QR code element
  // ---------------------------------------------------------------------------

  test('add QR code element appears and is selected', async ({ page }) => {
    await addQR(page);

    await expect(page.locator('#props-content')).toBeVisible();
    await expect(page.locator('#props-empty')).toBeHidden();

    const count = await getElementCount(page);
    expect(count).toBe(1);
  });

  // ---------------------------------------------------------------------------
  // 5. Add shape element
  // ---------------------------------------------------------------------------

  test('add shape element appears and is selected', async ({ page }) => {
    await addShape(page);

    await expect(page.locator('#props-content')).toBeVisible();
    await expect(page.locator('#props-empty')).toBeHidden();

    const count = await getElementCount(page);
    expect(count).toBe(1);
  });

  // ---------------------------------------------------------------------------
  // 6. Select an element by clicking on canvas
  // ---------------------------------------------------------------------------

  test('selecting an element populates the properties panel', async ({ page }) => {
    // Use a barcode instead of text to avoid inline-editing complications.
    await addBarcode(page);
    await expect(page.locator('#props-content')).toBeVisible();

    // Deselect by pressing Escape
    await page.keyboard.press('Escape');
    await expect(page.locator('#props-empty')).toBeVisible();
    await expect(page.locator('#props-content')).toBeHidden();

    // Re-select by clicking the center of the canvas (where the element is)
    const canvasBox = await page.locator('#canvas-container canvas').first().boundingBox();
    await page.mouse.click(
      canvasBox.x + canvasBox.width / 2,
      canvasBox.y + canvasBox.height / 2,
    );

    // Properties panel should now show the element properties
    await expect(page.locator('#props-content')).toBeVisible({ timeout: 2000 });
    await expect(page.locator('#props-empty')).toBeHidden();
  });

  // ---------------------------------------------------------------------------
  // 7. Delete selected element
  // ---------------------------------------------------------------------------

  test('delete selected element removes it', async ({ page }) => {
    // Use barcode to avoid inline text editing complications
    await addBarcode(page);
    await expect(page.locator('#props-content')).toBeVisible();

    // The barcode is already selected after creation. Delete it.
    await page.keyboard.press('Delete');
    await expect(page.locator('#status-message')).toHaveText('Element deleted');

    // Properties panel should revert to empty
    await expect(page.locator('#props-empty')).toBeVisible();
    await expect(page.locator('#props-content')).toBeHidden();

    // Elements list should be empty
    const count = await getElementCount(page);
    expect(count).toBe(0);
  });

  // ---------------------------------------------------------------------------
  // 8. Duplicate element increases count
  // ---------------------------------------------------------------------------

  test('duplicate element increases element count', async ({ page }) => {
    await addBarcode(page);

    // Verify one element
    let count = await getElementCount(page);
    expect(count).toBe(1);

    // Re-select (clicking elements-btn/canvas may have deselected)
    const canvasBox = await page.locator('#canvas-container canvas').first().boundingBox();
    await page.mouse.click(
      canvasBox.x + canvasBox.width / 2,
      canvasBox.y + canvasBox.height / 2,
    );
    await expect(page.locator('#props-content')).toBeVisible({ timeout: 2000 });

    // Duplicate via Ctrl+D (Cmd+D on macOS)
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${modifier}+d`);
    await expect(page.locator('#status-message')).toHaveText('Element duplicated');

    // Now two elements
    count = await getElementCount(page);
    expect(count).toBe(2);
  });

  // ---------------------------------------------------------------------------
  // 9. Multiple elements can coexist on canvas
  // ---------------------------------------------------------------------------

  test('multiple elements coexist on canvas', async ({ page }) => {
    // Add one of each type
    await addText(page);
    // Dismiss inline text editing before adding more elements
    await page.keyboard.press('Escape');

    await addBarcode(page);
    await addQR(page);
    await addShape(page);

    // All four elements should be present
    const count = await getElementCount(page);
    expect(count).toBe(4);
  });

  // ---------------------------------------------------------------------------
  // 10. Undo after adding element removes it
  // ---------------------------------------------------------------------------

  test('undo after adding element removes it', async ({ page }) => {
    // Start with zero elements
    let count = await getElementCount(page);
    expect(count).toBe(0);

    // Add a barcode (this calls saveHistory() before adding)
    await addBarcode(page);
    count = await getElementCount(page);
    expect(count).toBe(1);

    // Undo with Ctrl+Z
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${modifier}+z`);
    await expect(page.locator('#status-message')).toHaveText('Undo');

    // Element should be gone
    count = await getElementCount(page);
    expect(count).toBe(0);
  });

  // ---------------------------------------------------------------------------
  // 11. Redo after undo restores element
  // ---------------------------------------------------------------------------

  test('redo after undo restores element', async ({ page }) => {
    // Add a QR code
    await addQR(page);
    let count = await getElementCount(page);
    expect(count).toBe(1);

    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';

    // Undo — element removed
    await page.keyboard.press(`${modifier}+z`);
    await expect(page.locator('#status-message')).toHaveText('Undo');
    count = await getElementCount(page);
    expect(count).toBe(0);

    // Redo — element restored (use Ctrl+Y as a reliable cross-platform redo shortcut)
    await page.keyboard.press(`${modifier}+y`);
    await expect(page.locator('#status-message')).toHaveText('Redo');
    count = await getElementCount(page);
    expect(count).toBe(1);
  });
});
