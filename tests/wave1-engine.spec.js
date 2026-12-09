import { test, expect } from '@playwright/test';

const OVERFLOW_PADDING = 120;

async function navigateToEditor(page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('phomymo_info_seen', 'true');
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const historyVisible = await page.locator('#view-history').evaluate(
    el => !el.classList.contains('hidden')
  );
  if (historyVisible) {
    await page.locator('#history-new-label').click();
  }
  await expect(page.locator('#view-editor')).toBeVisible();
  await expect(page.locator('#preview-canvas')).toBeVisible();
}

async function openLayoutSection(page) {
  const details = page.locator('#props-content details').first();
  const isOpen = await details.getAttribute('open');
  if (isOpen === null) {
    await details.locator('summary').click();
  }
}

async function readLayoutBox(page) {
  await openLayoutSection(page);
  return {
    x: Number(await page.locator('#prop-x').inputValue()),
    y: Number(await page.locator('#prop-y').inputValue()),
    width: Number(await page.locator('#prop-width').inputValue()),
    height: Number(await page.locator('#prop-height').inputValue()),
  };
}

async function getZoom(page) {
  const text = await page.locator('#zoom-level').textContent();
  return parseInt(text, 10) / 100;
}

test.describe('Wave 1 Core Engine', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await navigateToEditor(page);
    // Normalize zoom to 100% for predictable geometry calculations
    await page.locator('#zoom-reset').click();
    await expect(page.locator('#zoom-level')).toHaveText('100%');
  });

  test('1. Typing into a text element auto-expands width & height cleanly', async ({ page }) => {
    await page.click('#add-text');
    const inlineEditor = page.locator('#inline-text-editor');
    await expect(inlineEditor).toBeVisible();

    // Type short text first
    await page.keyboard.type('Hi');
    const shortEditorBox = await inlineEditor.boundingBox();
    expect(shortEditorBox).not.toBeNull();

    // Type much longer text and confirm inline editor expands live without clipping
    await page.keyboard.type(' — Extraordinary Wide Label Text');
    const longEditorBox = await inlineEditor.boundingBox();
    expect(longEditorBox.width).toBeGreaterThan(shortEditorBox.width + 100);

    // Commit with Enter and verify element dimensions updated
    await page.keyboard.press('Enter');
    await expect(inlineEditor).toHaveClass(/hidden/);

    const committedBox = await readLayoutBox(page);
    expect(committedBox.width).toBeGreaterThan(220);

    // Changing fontSize in auto mode also auto-expands width & height
    const fontSizeInput = page.locator('#prop-font-size');
    await fontSizeInput.fill('48');
    await fontSizeInput.dispatchEvent('input');
    const largerBox = await readLayoutBox(page);
    expect(largerBox.width).toBeGreaterThan(committedBox.width * 1.5);
    expect(largerBox.height).toBeGreaterThan(committedBox.height * 1.5);
  });

  test('2. Dragging corner handle scales fontSize proportionally & allows >200px without low cap', async ({ page }) => {
    await page.click('#add-text');
    await expect(page.locator('#inline-text-editor')).toBeVisible();
    await page.keyboard.type('BIG');
    await page.keyboard.press('Enter');
    await expect(page.locator('#inline-text-editor')).toHaveClass(/hidden/);

    const initialBox = await readLayoutBox(page);
    const initialFontSize = Number(await page.locator('#prop-font-size').inputValue());
    expect(initialFontSize).toBe(24);

    const canvasBox = await page.locator('#preview-canvas').boundingBox();
    const zoom = await getZoom(page);

    // Verify N handle is hidden / not hit-tested on text elements (cursor should not be ns-resize)
    const nHandleX = canvasBox.x + (OVERFLOW_PADDING + initialBox.x + initialBox.width / 2) * zoom;
    const nHandleY = canvasBox.y + (OVERFLOW_PADDING + initialBox.y) * zoom;
    await page.mouse.move(nHandleX, nHandleY);
    const northCursor = await page.locator('#preview-canvas').evaluate(el => el.style.cursor);
    expect(northCursor).not.toBe('ns-resize');

    // Drag SE corner handle outward to roughly double size
    const seX = canvasBox.x + (OVERFLOW_PADDING + initialBox.x + initialBox.width) * zoom;
    const seY = canvasBox.y + (OVERFLOW_PADDING + initialBox.y + initialBox.height) * zoom;

    await page.mouse.move(seX, seY);
    const seCursor = await page.locator('#preview-canvas').evaluate(el => el.style.cursor);
    expect(seCursor).toBe('nwse-resize');

    await page.mouse.down();
    await page.mouse.move(seX + initialBox.width * zoom, seY + initialBox.height * zoom, { steps: 8 });
    await page.mouse.up();

    const scaledFontSize = Number(await page.locator('#prop-font-size').inputValue());
    expect(scaledFontSize).toBeGreaterThanOrEqual(42);
    expect(scaledFontSize).toBeLessThanOrEqual(56);

    // Verify >200px font sizes are supported without artificial 200px cap
    const fontSizeInput = page.locator('#prop-font-size');
    await fontSizeInput.fill('260');
    await fontSizeInput.dispatchEvent('input');
    await expect(fontSizeInput).toHaveValue('260');

    // Drag NW corner slightly outward (up-left) from 260px — NW stays inside canvas bounds even for huge text
    const bigBox = await readLayoutBox(page);
    const bigNwX = canvasBox.x + (OVERFLOW_PADDING + bigBox.x) * zoom;
    const bigNwY = canvasBox.y + (OVERFLOW_PADDING + bigBox.y) * zoom;
    await page.mouse.move(bigNwX, bigNwY);
    await page.mouse.down();
    await page.mouse.move(bigNwX - 50, bigNwY - 50, { steps: 6 });
    await page.mouse.up();

    const hugeFontSize = Number(await page.locator('#prop-font-size').inputValue());
    expect(hugeFontSize).toBeGreaterThan(260);
  });

  test('3. Dragging E handle sets persistent fixed-width wrap mode; double-clicking E handle resets to auto-fit', async ({ page }) => {
    await page.click('#add-text');
    await expect(page.locator('#inline-text-editor')).toBeVisible();
    await page.keyboard.type('Alpha Beta Gamma Delta');
    await page.keyboard.press('Enter');
    await expect(page.locator('#inline-text-editor')).toHaveClass(/hidden/);

    const autoBox = await readLayoutBox(page);
    expect(autoBox.width).toBeGreaterThan(180);

    const canvasBox = await page.locator('#preview-canvas').boundingBox();
    const zoom = await getZoom(page);

    // Drag E handle inward to force wrapping onto multiple lines
    const eX = canvasBox.x + (OVERFLOW_PADDING + autoBox.x + autoBox.width) * zoom;
    const eY = canvasBox.y + (OVERFLOW_PADDING + autoBox.y + autoBox.height / 2) * zoom;

    await page.mouse.move(eX, eY);
    const eCursor = await page.locator('#preview-canvas').evaluate(el => el.style.cursor);
    expect(eCursor).toBe('ew-resize');

    const shrinkBy = Math.round(autoBox.width * 0.55);
    await page.mouse.down();
    await page.mouse.move(eX - shrinkBy * zoom, eY, { steps: 8 });
    await page.mouse.up();

    const wrappedBox = await readLayoutBox(page);
    expect(wrappedBox.width).toBeLessThan(autoBox.width - 60);
    expect(wrappedBox.height).toBeGreaterThan(autoBox.height + 15);

    // Change font size: fixed width must persist while height adjusts
    const fontSizeInput = page.locator('#prop-font-size');
    await fontSizeInput.fill('20');
    await fontSizeInput.dispatchEvent('input');
    const afterFontEditBox = await readLayoutBox(page);
    expect(Math.abs(afterFontEditBox.width - wrappedBox.width)).toBeLessThanOrEqual(2);

    // Double-click the E handle to reset back to auto-fit
    const nextEX = canvasBox.x + (OVERFLOW_PADDING + afterFontEditBox.x + afterFontEditBox.width) * zoom;
    const nextEY = canvasBox.y + (OVERFLOW_PADDING + afterFontEditBox.y + afterFontEditBox.height / 2) * zoom;
    await page.mouse.dblclick(nextEX, nextEY);

    await expect(page.locator('#status-message')).toHaveText('Text box fit to content');
    const resetBox = await readLayoutBox(page);
    expect(resetBox.width).toBeGreaterThan(afterFontEditBox.width + 40);
    expect(resetBox.height).toBeLessThan(afterFontEditBox.height);
  });

  test('4. Ctrl+wheel on #canvas-workspace prevents default page zoom and zooms canvas', async ({ page }) => {
    const workspace = page.locator('#canvas-workspace');
    await expect(workspace).toBeVisible();

    const result = await page.evaluate(() => {
      const ws = document.getElementById('canvas-workspace');
      const evt = new WheelEvent('wheel', {
        deltaY: -60,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      ws.dispatchEvent(evt);
      return { defaultPrevented: evt.defaultPrevented };
    });

    expect(result.defaultPrevented).toBe(true);

    // Wait a frame for RAF zoom render
    await page.waitForTimeout(50);
    const zoomAfterWheel = await getZoom(page);
    expect(zoomAfterWheel).toBeGreaterThan(1);

    // Verify Fit button scales small 44x16mm label comfortably above 100%
    await page.locator('#zoom-reset').click();
    await expect(page.locator('#zoom-level')).toHaveText('100%');
    await page.locator('#zoom-fit').click();
    const fitZoom = await getZoom(page);
    expect(fitZoom).toBeGreaterThanOrEqual(1.25);
    expect(fitZoom).toBeLessThanOrEqual(6);
  });

  test('5. Zooming a round label preserves isRound === true', async ({ page }) => {
    // Unit-level verification on CanvasRenderer.setZoom
    const unitIsRound = await page.evaluate(async () => {
      const { CanvasRenderer } = await import('/canvas.js');
      const offscreen = document.createElement('canvas');
      const renderer = new CanvasRenderer(offscreen);
      renderer.setDimensions(20, 20, 1, true);
      renderer.setZoom(2);
      return renderer.isRound;
    });
    expect(unitIsRound).toBe(true);

    // UI integration verification: select 14mm Round, zoom in, verify corner stays checkerboard (circular clip)
    await page.locator('#tab-device').click();
    await page.locator('#label-size').selectOption('14mm Round');
    await expect(page.locator('#print-size')).toContainText(/round/i);

    await page.locator('#zoom-reset').click();
    await page.locator('#zoom-in').click();
    await page.locator('#zoom-in').click();
    await expect(page.locator('#zoom-level')).toHaveText('150%');

    const pixelCheck = await page.evaluate(() => {
      const canvas = document.getElementById('preview-canvas');
      const ctx = canvas.getContext('2d');
      const zoom = 1.5;
      const offset = Math.round(120 * zoom);
      const labelPx = Math.round(14 * 8 * zoom);
      // Corner of bounding box (outside circle): must NOT be pure white (255,255,255)
      const corner = ctx.getImageData(offset + 2, offset + 2, 1, 1).data;
      // Center of circle: must be pure white (255,255,255)
      const center = ctx.getImageData(offset + Math.floor(labelPx / 2), offset + Math.floor(labelPx / 2), 1, 1).data;
      return {
        cornerIsWhite: corner[0] === 255 && corner[1] === 255 && corner[2] === 255,
        centerIsWhite: center[0] === 255 && center[1] === 255 && center[2] === 255,
      };
    });

    expect(pixelCheck.centerIsWhite).toBe(true);
    expect(pixelCheck.cornerIsWhite).toBe(false);
  });

  test('6. Auto-saving/updating a renamed label preserves its custom name', async ({ page }) => {
    // Create a text element so the label has content and gets saved
    await page.click('#add-text');
    await expect(page.locator('#inline-text-editor')).toBeVisible();
    await page.keyboard.type('Spice Jar');
    await page.keyboard.press('Enter');

    // Go to My Labels dashboard (persists current label)
    await page.locator('#back-to-history').click();
    await expect(page.locator('#view-history')).toBeVisible();

    // Rename the label via context menu
    page.once('dialog', async (dialog) => {
      await dialog.accept('Custom Kitchen Jar');
    });
    await page.locator('.history-tile-overflow').first().click();
    await page.locator('#hctx-rename').click();
    await expect(page.locator('#view-history')).toContainText('Custom Kitchen Jar');

    // Re-open the renamed label in the editor
    await page.locator('.history-tile').first().click();
    await expect(page.locator('#view-editor')).toBeVisible();

    // Modify the text element & trigger auto-save / persist
    await page.click('#add-text');
    await expect(page.locator('#inline-text-editor')).toBeVisible();
    await page.keyboard.type('Completely Different Text');
    await page.keyboard.press('Enter');

    // Navigate back to My Labels (triggers persistCurrentLabel)
    await page.locator('#back-to-history').click();
    await expect(page.locator('#view-history')).toBeVisible();

    const storedDoc = await page.evaluate(() => {
      const labels = JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
      return Object.values(labels)[0];
    });
    expect(storedDoc.name).toBe('Custom Kitchen Jar');
    expect(storedDoc.isCustomName).toBe(true);
  });

  test('7. D50 continuous presets (60x16, 80x16, 100x16) and custom width up to 300mm work cleanly', async ({ page }) => {
    await page.locator('#tab-device').click();
    const select = page.locator('#label-size');

    // Verify 60x16, 80x16, 100x16 exist right after 44x16
    const optionValues = await select.locator('option').evaluateAll(opts => opts.map(o => o.value));
    expect(optionValues.slice(0, 4)).toEqual(['44x16', '60x16', '80x16', '100x16']);

    // Select 80x16 preset
    await select.selectOption('80x16');
    await expect(page.locator('#print-size')).toContainText('80 x 16 mm');

    // Select 100x16 preset
    await select.selectOption('100x16');
    await expect(page.locator('#print-size')).toContainText('100 x 16 mm');

    // Select custom width 250mm and 300mm (exceeding old 100mm cap)
    await select.selectOption('custom');
    await expect(page.locator('#custom-size')).toBeVisible();

    await page.locator('#custom-width').fill('250');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('16');
    await page.locator('#custom-height').dispatchEvent('change');
    await expect(page.locator('#print-size')).toContainText('250 x 16 mm');

    await page.locator('#custom-width').fill('300');
    await page.locator('#custom-width').dispatchEvent('change');
    await expect(page.locator('#print-size')).toContainText('300 x 16 mm');
  });

  test('8. Double-clicking E handle on text wider than physical label fits cleanly to label width', async ({ page }) => {
    // 44mm label = 352px width
    await page.click('#add-text');
    await expect(page.locator('#inline-text-editor')).toBeVisible();
    await page.keyboard.type('This is a very long continuous label text that definitely exceeds forty four millimeters');
    await page.keyboard.press('Enter');

    const initialBox = await readLayoutBox(page);
    expect(initialBox.width).toBeGreaterThan(352);

    const canvasBox = await page.locator('#preview-canvas').boundingBox();
    const zoom = await getZoom(page);

    // Narrow via W handle first (since E handle may be off-canvas for very wide auto text, W handle is inside or let's set width via #prop-width then dblclick E)
    await page.locator('#prop-width').fill('140');
    await page.locator('#prop-width').dispatchEvent('change');
    const narrowBox = await readLayoutBox(page);
    expect(narrowBox.width).toBe(140);

    // Move element inside label if needed and double-click its E handle
    const eX = canvasBox.x + (OVERFLOW_PADDING + narrowBox.x + narrowBox.width) * zoom;
    const eY = canvasBox.y + (OVERFLOW_PADDING + narrowBox.y + narrowBox.height / 2) * zoom;
    await page.mouse.dblclick(eX, eY);

    await expect(page.locator('#status-message')).toHaveText('Text box fit to content');
    const clampedBox = await readLayoutBox(page);
    expect(clampedBox.width).toBe(352);
    expect(clampedBox.x).toBe(0);
    expect(clampedBox.height).toBeGreaterThan(40);
  });
});
