import { test, expect } from '@playwright/test';

/**
 * Custom Label Size Tests
 *
 * Tests the custom label size save/load/delete functionality.
 * Custom sizes are stored under the CUSTOM_LABEL_SIZES key in localStorage
 * ('phomymo_custom_label_sizes') and appear in the label-size dropdown
 * with a "saved_" prefix on their value.
 */

test.describe('Custom label sizes', () => {

  /**
   * Helper: navigate to the editor and switch to the Device tab
   * where the label-size dropdown lives.
   */
  async function goToEditorDeviceTab(page) {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.clear();
      // Mark the info dialog as seen so it doesn't block interactions
      localStorage.setItem('phomymo_info_seen', 'true');
    });
    await page.reload();
    await page.waitForLoadState('networkidle');

    // If on dashboard, click "+ New Label" to enter editor
    const historyView = page.locator('#view-history');
    const isHistoryVisible = await historyView.evaluate(
      el => !el.classList.contains('hidden')
    );
    if (isHistoryVisible) {
      await page.locator('#history-new-label').click();
    }
    await expect(page.locator('#view-editor')).toBeVisible();

    // Switch to the Device tab to access label size controls
    await page.locator('#tab-device').click();
    await expect(page.locator('#device-content')).toBeVisible();
  }

  test.beforeEach(async ({ page }) => {
    await goToEditorDeviceTab(page);
  });

  test('Selecting "Custom..." from dropdown shows custom size inputs', async ({ page }) => {
    const labelSize = page.locator('#label-size');
    const customSizePanel = page.locator('#custom-size');

    // Custom size inputs should be hidden initially
    await expect(customSizePanel).toBeHidden();

    // Select "Custom..." option
    await labelSize.selectOption('custom');

    // Custom size inputs should now be visible
    await expect(customSizePanel).toBeVisible();

    // Width and height inputs should be present and visible
    await expect(page.locator('#custom-width')).toBeVisible();
    await expect(page.locator('#custom-height')).toBeVisible();

    // Save button should be visible
    await expect(page.locator('#save-custom-size')).toBeVisible();
  });

  test('Entering width and height updates canvas dimensions', async ({ page }) => {
    const labelSize = page.locator('#label-size');

    // Select "Custom..."
    await labelSize.selectOption('custom');
    await expect(page.locator('#custom-size')).toBeVisible();

    // Enter custom dimensions
    const widthInput = page.locator('#custom-width');
    const heightInput = page.locator('#custom-height');

    await widthInput.fill('35');
    await widthInput.dispatchEvent('change');
    await heightInput.fill('15');
    await heightInput.dispatchEvent('change');

    // The print-size display in the status bar should reflect the custom dimensions
    const printSize = page.locator('#print-size');
    await expect(printSize).toContainText('35');
    await expect(printSize).toContainText('15');
  });

  test('Save custom size -- appears in dropdown as saved size', async ({ page }) => {
    const labelSize = page.locator('#label-size');

    // Select "Custom..."
    await labelSize.selectOption('custom');

    // Enter dimensions
    await page.locator('#custom-width').fill('25');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('12');
    await page.locator('#custom-height').dispatchEvent('change');

    // Mock the prompt dialog to provide a name
    page.on('dialog', async dialog => {
      if (dialog.type() === 'prompt') {
        await dialog.accept('My Test Size');
      } else {
        await dialog.accept();
      }
    });

    // Click Save
    await page.locator('#save-custom-size').click();

    // The dropdown should now contain the saved size option
    const savedOption = page.locator('#label-size option[value="saved_My Test Size"]');
    await expect(savedOption).toBeAttached();

    // The saved option text should include the name and dimensions
    const optionText = await savedOption.textContent();
    expect(optionText).toContain('My Test Size');
    expect(optionText).toContain('25x12mm');

    // The dropdown should be set to the newly saved size
    await expect(labelSize).toHaveValue('saved_My Test Size');
  });

  test('Saved custom size persists after page reload', async ({ page }) => {
    const labelSize = page.locator('#label-size');

    // Select "Custom..." and enter dimensions
    await labelSize.selectOption('custom');
    await page.locator('#custom-width').fill('30');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('14');
    await page.locator('#custom-height').dispatchEvent('change');

    // Mock the prompt dialog
    page.on('dialog', async dialog => {
      if (dialog.type() === 'prompt') {
        await dialog.accept('Persistent Size');
      } else {
        await dialog.accept();
      }
    });

    // Save the custom size
    await page.locator('#save-custom-size').click();
    await expect(page.locator('#label-size option[value="saved_Persistent Size"]')).toBeAttached();

    // Reload the page (do NOT clear localStorage this time -- but ensure info dialog stays dismissed)
    await page.evaluate(() => {
      localStorage.setItem('phomymo_info_seen', 'true');
    });
    await page.reload();
    await page.waitForLoadState('networkidle');

    // Re-enter editor if on dashboard
    const historyView = page.locator('#view-history');
    const isHistoryVisible = await historyView.evaluate(
      el => !el.classList.contains('hidden')
    );
    if (isHistoryVisible) {
      await page.locator('#history-new-label').click();
    }
    await expect(page.locator('#view-editor')).toBeVisible();

    // Switch to Device tab
    await page.locator('#tab-device').click();
    await expect(page.locator('#device-content')).toBeVisible();

    // The saved size should still be in the dropdown
    const savedOption = page.locator('#label-size option[value="saved_Persistent Size"]');
    await expect(savedOption).toBeAttached();

    const optionText = await savedOption.textContent();
    expect(optionText).toContain('Persistent Size');
    expect(optionText).toContain('30x14mm');
  });

  test('Delete saved custom size removes it from dropdown', async ({ page }) => {
    const labelSize = page.locator('#label-size');

    // Create a custom size first
    await labelSize.selectOption('custom');
    await page.locator('#custom-width').fill('20');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('10');
    await page.locator('#custom-height').dispatchEvent('change');

    // Handle the save prompt dialog
    const dialogHandler = async (dialog) => {
      if (dialog.type() === 'prompt') {
        await dialog.accept('Delete Me');
      } else if (dialog.type() === 'confirm') {
        await dialog.accept();
      } else {
        await dialog.accept();
      }
    };
    page.on('dialog', dialogHandler);

    // Save
    await page.locator('#save-custom-size').click();

    // Verify it was saved
    const savedOption = page.locator('#label-size option[value="saved_Delete Me"]');
    await expect(savedOption).toBeAttached();

    // The dropdown should be set to the saved value
    await expect(labelSize).toHaveValue('saved_Delete Me');

    // The delete button should be visible for a saved size
    const deleteBtn = page.locator('#delete-custom-size');
    await expect(deleteBtn).toBeVisible();

    // Click delete (the confirm dialog will be accepted by our handler)
    await deleteBtn.click();

    // The saved option should be gone
    await expect(page.locator('#label-size option[value="saved_Delete Me"]')).not.toBeAttached();

    // The dropdown should fall back to a default size
    const currentValue = await labelSize.inputValue();
    expect(currentValue).not.toBe('saved_Delete Me');
  });

  test('Multiple custom sizes can be saved', async ({ page }) => {
    const labelSize = page.locator('#label-size');
    let promptCount = 0;
    const sizeNames = ['Size Alpha', 'Size Beta', 'Size Gamma'];

    // Set up dialog handler that provides different names sequentially
    page.on('dialog', async dialog => {
      if (dialog.type() === 'prompt') {
        await dialog.accept(sizeNames[promptCount]);
        promptCount++;
      } else {
        await dialog.accept();
      }
    });

    // Save first custom size: 22x11mm
    await labelSize.selectOption('custom');
    await page.locator('#custom-width').fill('22');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('11');
    await page.locator('#custom-height').dispatchEvent('change');
    await page.locator('#save-custom-size').click();
    await expect(page.locator('#label-size option[value="saved_Size Alpha"]')).toBeAttached();

    // Save second custom size: 28x13mm
    await labelSize.selectOption('custom');
    await page.locator('#custom-width').fill('28');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('13');
    await page.locator('#custom-height').dispatchEvent('change');
    await page.locator('#save-custom-size').click();
    await expect(page.locator('#label-size option[value="saved_Size Beta"]')).toBeAttached();

    // Save third custom size: 40x16mm
    await labelSize.selectOption('custom');
    await page.locator('#custom-width').fill('40');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('16');
    await page.locator('#custom-height').dispatchEvent('change');
    await page.locator('#save-custom-size').click();
    await expect(page.locator('#label-size option[value="saved_Size Gamma"]')).toBeAttached();

    // All three saved sizes should be present in the dropdown
    for (const name of sizeNames) {
      const option = page.locator(`#label-size option[value="saved_${name}"]`);
      await expect(option, `Saved size "${name}" should exist in dropdown`).toBeAttached();
    }

    // Verify the "Saved Sizes" separator is present
    const separatorOption = page.locator('#label-size option:disabled');
    const separatorTexts = await separatorOption.allTextContents();
    const hasSavedHeader = separatorTexts.some(text => text.includes('Saved Sizes'));
    expect(hasSavedHeader).toBe(true);

    // Each saved size should be selectable
    await labelSize.selectOption('saved_Size Alpha');
    await expect(labelSize).toHaveValue('saved_Size Alpha');

    await labelSize.selectOption('saved_Size Beta');
    await expect(labelSize).toHaveValue('saved_Size Beta');

    await labelSize.selectOption('saved_Size Gamma');
    await expect(labelSize).toHaveValue('saved_Size Gamma');
  });
});
