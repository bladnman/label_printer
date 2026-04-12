import { test, expect } from '@playwright/test';

/**
 * Helper: seed a label document directly into localStorage via the storage key
 * used by the app (phomymo_labels). Returns the doc for assertion purposes.
 */
function makeLabelDoc(overrides = {}) {
  const id = overrides.id || 'doc_test_' + Math.random().toString(36).substr(2, 9);
  const now = Date.now();
  return {
    id,
    name: overrides.name || 'Test Label',
    createdAt: overrides.createdAt || now,
    updatedAt: overrides.updatedAt || now,
    lastPrintedAt: overrides.lastPrintedAt || null,
    printCount: overrides.printCount || 0,
    isFavorite: overrides.isFavorite || false,
    elements: overrides.elements || [
      {
        id: 'el_' + Math.random().toString(36).substr(2, 6),
        type: 'text',
        text: overrides.text || 'Hello',
        x: 5,
        y: 5,
        fontSize: 10,
        fontFamily: 'Inter',
        color: '#000000',
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        rotation: 0,
      },
    ],
    labelSize: overrides.labelSize || { width: 44, height: 16 },
    thumbnail: overrides.thumbnail || '',
    ...(overrides.extra || {}),
  };
}

/**
 * Seed one or more label documents into localStorage before the app reads them.
 */
async function seedLabels(page, docs) {
  const labelsMap = {};
  for (const doc of docs) {
    labelsMap[doc.id] = doc;
  }
  await page.evaluate((map) => {
    localStorage.setItem('phomymo_labels', JSON.stringify(map));
    // Ensure the info dialog stays dismissed after reload
    localStorage.setItem('phomymo_info_seen', 'true');
  }, labelsMap);
}

test.describe('Label Store — My Labels dashboard', () => {

  test.beforeEach(async ({ page }) => {
    // Navigate first so we have the correct origin for localStorage
    await page.goto('/');
    // Clear all storage for a clean slate, then mark info dialog as seen
    // so it does not block interactions on load.
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('phomymo_info_seen', 'true');
    });
    // Reload so the app initializes with clean storage (info dialog suppressed)
    await page.reload();
    await page.waitForLoadState('networkidle');
  });

  // =========================================================================
  // 1. My Labels dashboard is visible on load (when labels exist)
  // =========================================================================
  test('My Labels dashboard is visible on load when labels exist', async ({ page }) => {
    // Seed a label, then reload
    const doc = makeLabelDoc({ name: 'Dashboard Label' });
    await seedLabels(page, [doc]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    // The history view should be visible
    const historyView = page.locator('#view-history');
    await expect(historyView).toBeVisible();

    // The editor view should be hidden
    const editorView = page.locator('#view-editor');
    await expect(editorView).toBeHidden();

    // The header should say "My Labels"
    await expect(page.locator('#view-history header')).toContainText('My Labels');
  });

  // =========================================================================
  // 2. Empty state shows when no labels exist
  // =========================================================================
  test('empty state shows when no labels exist', async ({ page }) => {
    // With clean localStorage, the app should go straight to the editor on fresh load.
    // But if we navigate to history view programmatically, the empty state should show.
    // On a truly clean load the app shows the editor. Let's verify that behavior,
    // then show history view to check empty state.

    // The editor should be visible on clean load (no labels)
    const editorView = page.locator('#view-editor');
    await expect(editorView).toBeVisible();

    // Now simulate going to history view via the "My Labels" button
    await page.locator('#back-to-history').click();

    // History view should now be visible
    const historyView = page.locator('#view-history');
    await expect(historyView).toBeVisible();

    // Empty state should be displayed
    const emptyState = page.locator('#history-empty');
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText('No labels yet');

    // The "Create Your First Label" button should be visible
    const createBtn = page.locator('#history-empty-create');
    await expect(createBtn).toBeVisible();

    // Favorites and All sections should be hidden
    await expect(page.locator('#history-favorites-section')).toBeHidden();
    await expect(page.locator('#history-all-section')).toBeHidden();
  });

  // =========================================================================
  // 3. Creating a new label navigates to editor
  // =========================================================================
  test('clicking New Label navigates to editor', async ({ page }) => {
    // Seed a label so we start on the history view
    const doc = makeLabelDoc({ name: 'Existing Label' });
    await seedLabels(page, [doc]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    // We should be on history view
    await expect(page.locator('#view-history')).toBeVisible();

    // Click "New Label" in the history header
    await page.locator('#history-new-label').click();

    // Editor view should now be visible
    await expect(page.locator('#view-editor')).toBeVisible();
    await expect(page.locator('#view-history')).toBeHidden();

    // The canvas should exist
    await expect(page.locator('canvas').first()).toBeAttached();

    // The label size should default to 44x16 (D50 default)
    await expect(page.locator('#label-size')).toHaveValue('44x16');
  });

  test('clicking Create Your First Label in empty state navigates to editor', async ({ page }) => {
    // Go to history view (empty state)
    await page.locator('#back-to-history').click();
    await expect(page.locator('#history-empty')).toBeVisible();

    // Click the create button
    await page.locator('#history-empty-create').click();

    // Should navigate to editor
    await expect(page.locator('#view-editor')).toBeVisible();
    await expect(page.locator('#view-history')).toBeHidden();
  });

  // =========================================================================
  // 4. After adding an element and going back, label appears in My Labels
  // =========================================================================
  test('label with content appears in My Labels after going back', async ({ page }) => {
    // Start on a clean editor (no labels in storage, app opens editor)
    await expect(page.locator('#view-editor')).toBeVisible();

    // Add a text element by clicking the "Text" button
    await page.locator('#add-text').click();

    // Wait for an element to appear on the canvas (the app adds a text element)
    // Verify the element was added by checking localStorage state after we navigate back
    // Give the element a moment to render
    await page.waitForTimeout(300);

    // Click "My Labels" to go back to history (this triggers auto-save)
    await page.locator('#back-to-history').click();

    // History view should be visible
    await expect(page.locator('#view-history')).toBeVisible();

    // The label should appear in the "All Labels" grid
    const allGrid = page.locator('#history-all-grid');
    const tiles = allGrid.locator('.history-tile');
    await expect(tiles).toHaveCount(1);

    // The tile should contain the label name (auto-generated from text content)
    const tileName = tiles.first().locator('.history-tile-name');
    await expect(tileName).toBeVisible();
    // The auto-name should contain "New Text" (default text element content)
    await expect(tileName).toContainText('New Text');

    // Empty state should be hidden since we have a label
    await expect(page.locator('#history-empty')).toBeHidden();
  });

  // =========================================================================
  // 5. Duplicate label creates a copy
  // =========================================================================
  test('duplicate label creates a copy in the grid', async ({ page }) => {
    // Seed a label so we start on history view
    const doc = makeLabelDoc({ name: 'Original Label' });
    await seedLabels(page, [doc]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#view-history')).toBeVisible();

    // Right-click the tile to open context menu
    const tile = page.locator('#history-all-grid .history-tile').first();
    await expect(tile).toBeVisible();

    // Use the overflow (three-dot) button to open the context menu
    await tile.locator('.history-tile-overflow').click();

    // The context menu should appear
    const contextMenu = page.locator('#history-context-menu');
    await expect(contextMenu).toBeVisible();

    // Click "Duplicate"
    await page.locator('#hctx-duplicate').click();

    // Now we should have 2 tiles in the grid
    const tiles = page.locator('#history-all-grid .history-tile');
    await expect(tiles).toHaveCount(2);

    // One of the tiles should have "(copy)" in its name
    const tileNames = tiles.locator('.history-tile-name');
    const names = await tileNames.allTextContents();
    const hasCopy = names.some(n => n.includes('(copy)'));
    expect(hasCopy).toBe(true);

    // Verify in localStorage
    const labels = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
    });
    const labelValues = Object.values(labels);
    expect(labelValues).toHaveLength(2);
    const copyDoc = labelValues.find(l => l.name.includes('(copy)'));
    expect(copyDoc).toBeTruthy();
    expect(copyDoc.elements).toHaveLength(doc.elements.length);
  });

  // =========================================================================
  // 6. Rename label changes the displayed name
  // =========================================================================
  test('rename label changes the displayed name', async ({ page }) => {
    const doc = makeLabelDoc({ name: 'Before Rename' });
    await seedLabels(page, [doc]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#view-history')).toBeVisible();

    // Verify the original name is displayed
    const tileName = page.locator('#history-all-grid .history-tile .history-tile-name').first();
    await expect(tileName).toHaveText('Before Rename');

    // Override window.prompt to return the new name
    await page.evaluate(() => {
      window._originalPrompt = window.prompt;
      window.prompt = () => 'After Rename';
    });

    // Open context menu via overflow button
    const tile = page.locator('#history-all-grid .history-tile').first();
    await tile.locator('.history-tile-overflow').click();
    await expect(page.locator('#history-context-menu')).toBeVisible();

    // Click "Rename"
    await page.locator('#hctx-rename').click();

    // The tile name should now show the new name
    await expect(tileName).toHaveText('After Rename');

    // Verify in localStorage
    const labels = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
    });
    const renamedDoc = Object.values(labels)[0];
    expect(renamedDoc.name).toBe('After Rename');

    // Restore prompt
    await page.evaluate(() => {
      window.prompt = window._originalPrompt;
    });
  });

  // =========================================================================
  // 7. Delete label removes it from the list
  // =========================================================================
  test('delete label removes it from the list', async ({ page }) => {
    const doc1 = makeLabelDoc({ id: 'doc_keep', name: 'Keep Me' });
    const doc2 = makeLabelDoc({ id: 'doc_delete', name: 'Delete Me' });
    await seedLabels(page, [doc1, doc2]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#view-history')).toBeVisible();

    // Confirm we start with 2 tiles
    const allTiles = page.locator('#history-all-grid .history-tile');
    await expect(allTiles).toHaveCount(2);

    // Override window.confirm to auto-accept
    await page.evaluate(() => {
      window._originalConfirm = window.confirm;
      window.confirm = () => true;
    });

    // Find the tile with "Delete Me" and open its context menu
    // Tiles are sorted by updatedAt descending; both have same updatedAt so order may vary.
    // We need to find the right tile.
    const tiles = await allTiles.all();
    let targetTile = null;
    for (const t of tiles) {
      const name = await t.locator('.history-tile-name').textContent();
      if (name === 'Delete Me') {
        targetTile = t;
        break;
      }
    }
    expect(targetTile).not.toBeNull();

    // Open context menu and click delete
    await targetTile.locator('.history-tile-overflow').click();
    await expect(page.locator('#history-context-menu')).toBeVisible();
    await page.locator('#hctx-delete').click();

    // Should now have only 1 tile
    await expect(page.locator('#history-all-grid .history-tile')).toHaveCount(1);

    // The remaining tile should be "Keep Me"
    const remainingName = page.locator('#history-all-grid .history-tile .history-tile-name').first();
    await expect(remainingName).toHaveText('Keep Me');

    // Verify localStorage
    const labels = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
    });
    expect(Object.keys(labels)).toHaveLength(1);
    expect(labels['doc_keep']).toBeTruthy();
    expect(labels['doc_delete']).toBeUndefined();

    // Restore confirm
    await page.evaluate(() => {
      window.confirm = window._originalConfirm;
    });
  });

  // =========================================================================
  // 8. Favorite/unfavorite toggles star and moves label to favorites section
  // =========================================================================
  test('favorite toggles star and shows label in favorites section', async ({ page }) => {
    const doc = makeLabelDoc({ name: 'Fav Test Label', isFavorite: false });
    await seedLabels(page, [doc]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#view-history')).toBeVisible();

    // Favorites section should be hidden (no favorites yet)
    await expect(page.locator('#history-favorites-section')).toBeHidden();

    // Open context menu and click Favorite
    const tile = page.locator('#history-all-grid .history-tile').first();
    await tile.locator('.history-tile-overflow').click();
    await expect(page.locator('#history-context-menu')).toBeVisible();

    // The menu item should say "Favorite" (not "Unfavorite")
    await expect(page.locator('#hctx-favorite span')).toHaveText('Favorite');
    await page.locator('#hctx-favorite').click();

    // Favorites section should now be visible
    await expect(page.locator('#history-favorites-section')).toBeVisible();

    // The label should appear in the favorites grid
    const favTiles = page.locator('#history-favorites-grid .history-tile');
    await expect(favTiles).toHaveCount(1);
    await expect(favTiles.first().locator('.history-tile-name')).toHaveText('Fav Test Label');

    // The tile should have the favorite indicator
    await expect(favTiles.first().locator('.history-tile-fav-indicator')).toBeVisible();

    // Verify in localStorage
    let labels = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
    });
    let labelDoc = Object.values(labels)[0];
    expect(labelDoc.isFavorite).toBe(true);

    // Now unfavorite: open context menu on the favorites grid tile
    const favTile = page.locator('#history-favorites-grid .history-tile').first();
    await favTile.locator('.history-tile-overflow').click();
    await expect(page.locator('#history-context-menu')).toBeVisible();

    // The menu item should now say "Unfavorite"
    await expect(page.locator('#hctx-favorite span')).toHaveText('Unfavorite');
    await page.locator('#hctx-favorite').click();

    // Favorites section should be hidden again
    await expect(page.locator('#history-favorites-section')).toBeHidden();

    // Verify in localStorage
    labels = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
    });
    labelDoc = Object.values(labels)[0];
    expect(labelDoc.isFavorite).toBe(false);
  });

  // =========================================================================
  // 9. Import label from JSON works
  // =========================================================================
  test('import label from JSON file adds it to the grid', async ({ page }) => {
    // Start with one existing label so we're on history view
    const existing = makeLabelDoc({ name: 'Existing' });
    await seedLabels(page, [existing]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#view-history')).toBeVisible();

    // Prepare a valid label-printer JSON file
    const importData = {
      format: 'label-printer',
      version: 1,
      exportedAt: new Date().toISOString(),
      label: {
        name: 'Imported Label',
        elements: [
          {
            id: 'el_import1',
            type: 'text',
            text: 'Imported Text',
            x: 5,
            y: 5,
            fontSize: 10,
            fontFamily: 'Inter',
            color: '#000000',
            bold: false,
            italic: false,
            underline: false,
            align: 'left',
            rotation: 0,
          },
        ],
        labelSize: { width: 44, height: 16 },
      },
    };

    // Use the hidden file input to simulate file selection
    const fileInput = page.locator('#history-import-file-input');

    // Create a temporary file via the Playwright file chooser API
    // We set the input files directly
    const jsonContent = JSON.stringify(importData, null, 2);
    const buffer = Buffer.from(jsonContent, 'utf-8');

    await fileInput.setInputFiles({
      name: 'test-import.json',
      mimeType: 'application/json',
      buffer,
    });

    // Wait for the import to process and tiles to refresh
    await page.waitForTimeout(500);

    // The grid should now have 2 tiles
    const allTiles = page.locator('#history-all-grid .history-tile');
    await expect(allTiles).toHaveCount(2);

    // One of them should be the imported label
    const tileNames = allTiles.locator('.history-tile-name');
    const names = await tileNames.allTextContents();
    const hasImported = names.some(n => n.includes('Imported Label'));
    expect(hasImported).toBe(true);

    // Verify in localStorage that the imported doc has a fresh ID (not from the file)
    const labels = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
    });
    const labelValues = Object.values(labels);
    expect(labelValues).toHaveLength(2);

    const importedDoc = labelValues.find(l => l.name === 'Imported Label');
    expect(importedDoc).toBeTruthy();
    expect(importedDoc.id).toMatch(/^doc_/);
    expect(importedDoc.elements).toHaveLength(1);
    expect(importedDoc.elements[0].text).toBe('Imported Text');
    expect(importedDoc.labelSize.width).toBe(44);
    expect(importedDoc.labelSize.height).toBe(16);
  });

  // =========================================================================
  // 10. Export label produces valid JSON
  // =========================================================================
  test('export label produces valid JSON with correct structure', async ({ page }) => {
    // Seed a label
    const doc = makeLabelDoc({
      name: 'Export Test',
      text: 'Export Content',
    });
    await seedLabels(page, [doc]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#view-history')).toBeVisible();

    // Intercept the download triggered by the export action.
    // We override the download mechanism to capture the blob content.
    const exportDataPromise = page.evaluate(() => {
      return new Promise((resolve) => {
        // Intercept the click on the dynamically created <a> tag
        const origCreateElement = document.createElement.bind(document);
        document.createElement = function (tag) {
          const el = origCreateElement(tag);
          if (tag === 'a') {
            // Override the click to capture the href blob
            const origClick = el.click.bind(el);
            el.click = async function () {
              if (el.href && el.href.startsWith('blob:')) {
                try {
                  const resp = await fetch(el.href);
                  const text = await resp.text();
                  resolve(text);
                } catch {
                  resolve(null);
                }
              } else {
                origClick();
              }
            };
          }
          return el;
        };
      });
    });

    // Open context menu and click Export
    const tile = page.locator('#history-all-grid .history-tile').first();
    await tile.locator('.history-tile-overflow').click();
    await expect(page.locator('#history-context-menu')).toBeVisible();
    await page.locator('#hctx-export').click();

    // Wait for the intercepted export data
    const exportText = await exportDataPromise;
    expect(exportText).toBeTruthy();

    // Parse and validate the JSON structure
    const exportData = JSON.parse(exportText);
    expect(exportData.format).toBe('label-printer');
    expect(exportData.version).toBe(1);
    expect(exportData.exportedAt).toBeTruthy();

    // Validate the label payload
    expect(exportData.label).toBeTruthy();
    expect(exportData.label.name).toBe('Export Test');
    expect(exportData.label.elements).toBeInstanceOf(Array);
    expect(exportData.label.elements.length).toBeGreaterThan(0);
    expect(exportData.label.labelSize).toBeTruthy();
    expect(exportData.label.labelSize.width).toBe(44);
    expect(exportData.label.labelSize.height).toBe(16);

    // The first element should be the text element we seeded
    const textEl = exportData.label.elements.find(e => e.type === 'text');
    expect(textEl).toBeTruthy();
    expect(textEl.text).toBe('Export Content');
  });

  // =========================================================================
  // Additional edge case: round-trip import/export
  // =========================================================================
  test('export then import produces an equivalent label', async ({ page }) => {
    // Seed a label
    const doc = makeLabelDoc({
      name: 'Round Trip',
      text: 'Survives Export',
    });
    await seedLabels(page, [doc]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#view-history')).toBeVisible();

    // Capture the export JSON via blob interception
    const exportDataPromise = page.evaluate(() => {
      return new Promise((resolve) => {
        const origCreateElement = document.createElement.bind(document);
        document.createElement = function (tag) {
          const el = origCreateElement(tag);
          if (tag === 'a') {
            const origClick = el.click.bind(el);
            el.click = async function () {
              if (el.href && el.href.startsWith('blob:')) {
                try {
                  const resp = await fetch(el.href);
                  const text = await resp.text();
                  resolve(text);
                } catch {
                  resolve(null);
                }
              } else {
                origClick();
              }
            };
          }
          return el;
        };
      });
    });

    // Export
    const tile = page.locator('#history-all-grid .history-tile').first();
    await tile.locator('.history-tile-overflow').click();
    await page.locator('#hctx-export').click();

    const exportText = await exportDataPromise;
    expect(exportText).toBeTruthy();

    // Now import the same JSON back
    const fileInput = page.locator('#history-import-file-input');
    const buffer = Buffer.from(exportText, 'utf-8');
    await fileInput.setInputFiles({
      name: 'round-trip.json',
      mimeType: 'application/json',
      buffer,
    });

    await page.waitForTimeout(500);

    // Should now have 2 tiles: the original and the imported copy
    const allTiles = page.locator('#history-all-grid .history-tile');
    await expect(allTiles).toHaveCount(2);

    // Both should have the same label name
    const tileNames = allTiles.locator('.history-tile-name');
    const names = await tileNames.allTextContents();
    const roundTripLabels = names.filter(n => n.includes('Round Trip'));
    expect(roundTripLabels.length).toBe(2);

    // Verify in localStorage that the imported doc has a different ID
    const labels = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
    });
    const ids = Object.keys(labels);
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);

    // Both docs should have the same elements content
    const docs = Object.values(labels);
    expect(docs[0].elements[0].text).toBe('Survives Export');
    expect(docs[1].elements[0].text).toBe('Survives Export');
  });

  // =========================================================================
  // Edge case: multiple labels display in correct order
  // =========================================================================
  test('labels display in most-recently-updated-first order', async ({ page }) => {
    const now = Date.now();
    const doc1 = makeLabelDoc({ name: 'Oldest', updatedAt: now - 3000 });
    const doc2 = makeLabelDoc({ name: 'Middle', updatedAt: now - 2000 });
    const doc3 = makeLabelDoc({ name: 'Newest', updatedAt: now - 1000 });
    await seedLabels(page, [doc1, doc2, doc3]);
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#view-history')).toBeVisible();

    const tileNames = page.locator('#history-all-grid .history-tile .history-tile-name');
    const names = await tileNames.allTextContents();

    expect(names).toHaveLength(3);
    expect(names[0]).toBe('Newest');
    expect(names[1]).toBe('Middle');
    expect(names[2]).toBe('Oldest');
  });
});
