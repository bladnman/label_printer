import { test, expect } from '@playwright/test';

const isMac = process.platform === 'darwin';
const mod = isMac ? 'Meta' : 'Control';

async function navigateToEditor(page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('phomymo_info_seen', 'true');
  });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#canvas-container')).toBeVisible();
}

async function getElementCount(page) {
  await page.locator('#elements-btn').click();
  await expect(page.locator('#elements-dropdown')).toBeVisible();
  const count = await page.locator('#elements-list .element-list-item').count();
  await page.locator('#canvas-container').click({ position: { x: 1, y: 1 } });
  await expect(page.locator('#elements-dropdown')).toBeHidden();
  return count;
}

async function expectElementListToContain(page, text) {
  await page.locator('#elements-btn').click();
  await expect(page.locator('#elements-dropdown')).toBeVisible();
  await expect(page.locator('#elements-list')).toContainText(text);
  await page.locator('#canvas-container').click({ position: { x: 1, y: 1 } });
  await expect(page.locator('#elements-dropdown')).toBeHidden();
}

async function addTestImage(page) {
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAAAGklEQVR42mP8z8AARLJgwiBFI1E1hQ0AAGrTAh2V6WqJAAAAAElFTkSuQmCC';

  await page.setInputFiles('#image-file-input', {
    name: 'sticker.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pngBase64, 'base64'),
  });

  await expect(page.locator('#props-image')).not.toHaveClass(/hidden/);
}

test.describe('Editor interactions', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await navigateToEditor(page);
  });

  test('Escape commits inline text instead of reverting it', async ({ page }) => {
    await page.click('#add-text');
    await expect(page.locator('#inline-text-editor')).toBeVisible();

    await page.keyboard.type('Hello label');
    await page.keyboard.press('Escape');

    await expect(page.locator('#inline-text-editor')).toHaveClass(/hidden/);
    await expectElementListToContain(page, 'Hello label');
  });

  test('Enter commits inline text and returns to selection mode', async ({ page }) => {
    await page.click('#add-text');
    await expect(page.locator('#inline-text-editor')).toBeVisible();

    await page.keyboard.type('Commit me');
    await page.keyboard.press('Enter');

    await expect(page.locator('#inline-text-editor')).toHaveClass(/hidden/);
    await expectElementListToContain(page, 'Commit me');
    await page.keyboard.press(`${mod}+d`);
    await expect(page.locator('#status-message')).toContainText('duplicated');
  });

  test('clicking a selected image does not create a no-op undo state', async ({ page }) => {
    await addTestImage(page);

    const canvasBox = await page.locator('#preview-canvas').boundingBox();
    await page.mouse.click(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2);

    await page.keyboard.press(`${mod}+z`);
    await expect(page.locator('#status-message')).toHaveText('Undo');
    expect(await getElementCount(page)).toBe(0);
  });
});
