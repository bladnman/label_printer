import { test, expect } from '@playwright/test';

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

test.describe('Wave 2B UX — Concept B Batch Strip, Curated Fonts & Lazy Stickers', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await page.setViewportSize({ width: 1440, height: 900 });
    await navigateToEditor(page);
  });

  test('1. Concept B desktop layout renders rail, split New Duplicate button, D50 length pills, and Session Filmstrip', async ({ page }) => {
    // Left Vertical Labeled Tool Rail
    const rail = page.locator('#tool-rail');
    await expect(rail).toBeVisible();
    await expect(rail.locator('#add-text')).toContainText('Text');
    await expect(rail.locator('#add-icon')).toContainText('Stickers');
    await expect(rail.locator('#add-tools-btn')).toContainText('Shapes');
    await expect(rail.locator('#rail-codes-btn')).toContainText('QR / Bar');
    await expect(rail.locator('#rail-image-btn')).toContainText('Image');
    await expect(rail.locator('#elements-btn')).toContainText('Layers');
    await expect(rail.locator('#rail-undo-btn')).toBeVisible();
    await expect(rail.locator('#rail-redo-btn')).toBeVisible();

    // Top bar Split Button: New Duplicate | ⌄ -> New Blank Label
    const quickDup = page.locator('#quick-duplicate-btn');
    await expect(quickDup).toBeVisible();
    await expect(quickDup).toContainText('New Duplicate');

    await page.locator('#new-label-btn').click();
    await expect(page.locator('#new-label-dropdown')).toBeVisible();
    await expect(page.locator('#new-blank-label')).toContainText('New Blank Label');
    await expect(page.locator('#duplicate-current-label')).toContainText('Duplicate Current');
    // Close menu
    await page.locator('#new-label-btn').click();
    await expect(page.locator('#new-label-dropdown')).toBeHidden();

    // Inline D50 Quick Length Pills synced with label dimensions
    const lengthPills = page.locator('#d50-length-pills');
    await expect(lengthPills).toBeVisible();
    await lengthPills.locator('[data-size="80x16"]').click();
    await expect(page.locator('#print-size')).toContainText('80 x 16 mm');
    await expect(lengthPills.locator('[data-size="80x16"]')).toHaveClass(/active/);

    // Bottom Session Filmstrip + collapsible toggle
    const filmstrip = page.locator('#session-filmstrip');
    await expect(filmstrip).toBeVisible();
    await expect(page.locator('#filmstrip-duplicate-btn')).toContainText('+ Duplicate Current');

    await page.locator('#filmstrip-toggle-btn').click();
    await expect(page.locator('#session-filmstrip-rail')).toBeHidden();
    await page.locator('#filmstrip-toggle-btn').click();
    await expect(page.locator('#session-filmstrip-rail')).toBeVisible();

    // Inspector empty state shows Quick-Start Label Setup cards
    await expect(page.locator('#props-empty-quickstart')).toBeVisible();
    await expect(page.locator('.starter-layout-btn[data-starter="icon-title"]')).toBeVisible();
  });

  test('2. New Duplicate saves current label, creates duplicate with zero prompts, auto-selects text, and updates Session Filmstrip', async ({ page }) => {
    // Create a text element with content
    await page.locator('#add-text').click();
    await expect(page.locator('#inline-text-editor')).toBeVisible();
    await page.keyboard.type('SHORTS');
    await page.keyboard.press('Enter');
    await expect(page.locator('#inline-text-editor')).toHaveClass(/hidden/);

    // Rename document via top-bar editable title
    const titleInput = page.locator('#editor-doc-title');
    await titleInput.fill('Drawer — Shorts');
    await titleInput.press('Enter');

    // Click primary "New Duplicate" split button (zero dialogs/prompts)
    let dialogTriggered = false;
    page.on('dialog', () => { dialogTriggered = true; });
    await page.locator('#quick-duplicate-btn').click();

    expect(dialogTriggered).toBe(false);
    await expect(page.locator('#status-message')).toHaveText('Label duplicated');

    // Duplicate should auto-select the text element for rapid batch editing
    await expect(page.locator('#props-text')).toBeVisible();

    // Session Filmstrip should now list at least 2 label cards
    const stripCards = page.locator('#session-filmstrip-rail .strip-card');
    await expect(stripCards).toHaveCount(2);
    await expect(page.locator('#filmstrip-count')).toContainText('2 labels');

    // Stored documents in localStorage should have 2 separate IDs
    const docCount = await page.evaluate(() => {
      const labels = JSON.parse(localStorage.getItem('phomymo_labels') || '{}');
      return Object.keys(labels).length;
    });
    expect(docCount).toBe(2);
  });

  test('3. Curated title fonts render in picker and + Add Google Font validates, distinguishes errors & persists across reload', async ({ page }) => {
    let simulateOffline = false;
    const requestedUrls = [];

    // Mock Google Fonts CSS2 responses with realistic CORS behavior:
    // - Valid fonts return HTTP 200 WITH access-control-allow-origin: *
    // - Unknown fonts (or unsupported range syntax `..`) return HTTP 400 WITHOUT ACAO,
    //   matching real fonts.googleapis.com behavior that triggers a browser CORS TypeError.
    await page.route('https://fonts.googleapis.com/css2*', async (route) => {
      const url = route.request().url();
      requestedUrls.push(url);

      if (simulateOffline) {
        await route.abort('internetdisconnected');
        return;
      }

      // Real Google Fonts rejects range syntax (e.g. 400..900) on static single-weight fonts with 400 (no ACAO)
      const hasRangeSyntax = /@\d+\.\.\d+|,\d+\.\.\d+/.test(url);

      if (url.includes('family=Inter&text=a')) {
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'text/css; charset=utf-8',
          body: `@font-face { font-family: 'Inter'; font-style: normal; font-weight: 400; src: local('Arial'); }`,
        });
      } else if ((url.includes('Cherry+Bomb+One') || url.includes('Cherry%20Bomb%20One')) && !hasRangeSyntax) {
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'text/css; charset=utf-8',
          body: `@font-face { font-family: 'Cherry Bomb One'; font-style: normal; font-weight: 400; src: local('Arial'); }`,
        });
      } else if ((url.includes('Rubik+Bubbles') || url.includes('Rubik%20Bubbles')) && !hasRangeSyntax) {
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'text/css; charset=utf-8',
          body: `@font-face { font-family: 'Rubik Bubbles'; font-style: normal; font-weight: 400; src: local('Arial'); }`,
        });
      } else if (url.includes('Space+Grotesk') && !hasRangeSyntax) {
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'text/css; charset=utf-8',
          body: [
            `@font-face { font-family: 'Space Grotesk'; font-style: normal; font-weight: 300; src: local('Arial'); }`,
            `@font-face { font-family: 'Space Grotesk'; font-style: normal; font-weight: 700; src: local('Arial'); }`,
          ].join('\n'),
        });
      } else {
        // Deliberately omit access-control-allow-origin to mirror real Google Fonts 400 responses
        await route.fulfill({ status: 400, contentType: 'text/html; charset=utf-8', body: 'Bad Request' });
      }
    });

    // Add text to open Text Properties
    await page.locator('#add-text').click();
    await expect(page.locator('#inline-text-editor')).toBeVisible();
    await page.keyboard.type('SPICY RAMEN');
    await page.keyboard.press('Enter');
    await expect(page.locator('#inline-text-editor')).toHaveClass(/hidden/);

    const fontList = page.locator('#font-list-inline');
    await expect(fontList).toBeVisible();

    // Verify all key curated title fonts are present in the catalog
    for (const family of ['Bebas Neue', 'Dela Gothic One', 'Silkscreen', 'Bangers']) {
      await expect(fontList.locator(`button[data-family="${family}"]`)).toBeAttached();
    }

    // Open "+ Add Google Font" modal
    await page.locator('#add-google-font-btn').click();
    await expect(page.locator('#google-font-modal')).toBeVisible();
    await expect(page.locator('#open-google-fonts-link')).toHaveAttribute('href', 'https://fonts.google.com');

    // 1) Non-existent font (returns CORS-blocked 400) must report "not found", NOT offline
    await page.locator('#google-font-input').fill('DefinitelyNotARealFontXYZ');
    await page.locator('#google-font-submit').click();
    await expect(page.locator('#google-font-error')).toBeVisible();
    await expect(page.locator('#google-font-error')).toContainText('was not found on Google Fonts');

    // 2) Genuine network failure must report "Could not reach Google Fonts"
    simulateOffline = true;
    await page.locator('#google-font-input').fill('Cherry Bomb One');
    await page.locator('#google-font-submit').click();
    await expect(page.locator('#google-font-error')).toBeVisible();
    await expect(page.locator('#google-font-error')).toContainText('Could not reach Google Fonts');
    simulateOffline = false;

    // 3) Install single-weight font "Cherry Bomb One" by plain name
    await page.locator('#google-font-input').fill('Cherry Bomb One');
    await page.locator('#google-font-submit').click();
    await expect(page.locator('#google-font-modal')).toBeHidden();
    const cherryBtn = fontList.locator('button.font-item[data-family="Cherry Bomb One"]');
    await expect(cherryBtn).toBeAttached();
    await expect(cherryBtn).toHaveClass(/font-picker-selected/);

    // 4) Install a second font via specimen URL format
    await page.locator('#add-google-font-btn').click();
    await page.locator('#google-font-input').fill('https://fonts.google.com/specimen/Rubik+Bubbles');
    await page.locator('#google-font-submit').click();

    // Modal closes and font appears under My Google Fonts & is selected
    await expect(page.locator('#google-font-modal')).toBeHidden();
    const customBtn = fontList.locator('button.font-item[data-family="Rubik Bubbles"]');
    await expect(customBtn).toBeAttached();
    await expect(customBtn).toHaveClass(/font-picker-selected/);
    await expect(fontList.locator('button.remove-custom-font-btn[data-family="Rubik Bubbles"]')).toBeAttached();

    // Verify both fonts are persisted in localStorage with valid CSS2 URLs
    const savedCustom = await page.evaluate(() => {
      return JSON.parse(localStorage.getItem('phomymo_custom_google_fonts') || '[]');
    });
    expect(savedCustom.some(f => f.family === 'Cherry Bomb One')).toBe(true);
    expect(savedCustom.some(f => f.family === 'Rubik Bubbles')).toBe(true);

    // 5) Reload page and verify saved custom fonts reload cleanly into head & picker
    await page.reload();
    await page.waitForLoadState('networkidle');
    const historyVisibleAfterReload = await page.locator('#view-history').evaluate(
      el => !el.classList.contains('hidden')
    );
    if (historyVisibleAfterReload) {
      await page.locator('#history-new-label').click();
    }
    await expect(page.locator('#view-editor')).toBeVisible();
    await expect.poll(async () => {
      return page.evaluate(() => {
        const links = Array.from(document.head.querySelectorAll('link[rel="stylesheet"]'));
        return links.some(l => (l.href || '').includes('Cherry+Bomb+One'));
      });
    }, { timeout: 4000 }).toBe(true);
    await expect(page.locator('#font-list-inline button.font-item[data-family="Cherry Bomb One"]')).toBeAttached();
  });

  test('4. Lazy-loaded sticker packs load on demand, cross-pack search works, and Tabler bold stroke weights update cleanly', async ({ page }) => {
    // Open Stickers & Graphics drawer via left rail
    await page.locator('#add-icon').click();
    const drawer = page.locator('#sticker-drawer');
    await expect(drawer).toBeVisible();

    // Initially no pack is selected (empty selection = all packs)
    await expect(drawer.locator('.sticker-drawer-tile').first()).toBeVisible({ timeout: 5000 });
    await expect(drawer.locator('.pack-pill.active')).toHaveCount(0);
    await expect(drawer.locator('.pack-pill[aria-pressed="true"]')).toHaveCount(0);
    await expect(drawer.locator('#sticker-drawer-count')).toHaveText('(9,864)');

    // Cross-pack search across all 9,864 stickers when no pack is selected
    const searchInput = page.locator('#sticker-drawer-search');
    await searchInput.fill('heart');
    await expect.poll(async () => {
      return drawer.locator('.sticker-drawer-tile').evaluateAll(
        els => [...new Set(els.map(el => el.dataset.pack))].length
      );
    }).toBeGreaterThan(2);

    // Toggle Phosphor on: search stays active and filters strictly to Phosphor
    const phosphorPill = drawer.locator('.pack-pill[data-pack="phosphor"]');
    const fluentPill = drawer.locator('.pack-pill[data-pack="fluent-emoji"]');
    const tablerPill = drawer.locator('.pack-pill[data-pack="tabler"]');

    await phosphorPill.click();
    await expect(phosphorPill).toHaveClass(/active/);
    await expect(phosphorPill).toHaveAttribute('aria-pressed', 'true');
    await expect(searchInput).toHaveValue('heart');
    await expect(searchInput).toHaveAttribute('placeholder', 'Search Phosphor…');
    await expect.poll(async () => {
      return drawer.locator('.sticker-drawer-tile').evaluateAll(
        els => [...new Set(els.map(el => el.dataset.pack))]
      );
    }).toEqual(['phosphor']);

    // Toggle Fluent Emoji on as well: both packs are selected and search includes both
    await fluentPill.click();
    await expect(phosphorPill).toHaveAttribute('aria-pressed', 'true');
    await expect(fluentPill).toHaveAttribute('aria-pressed', 'true');
    await expect(searchInput).toHaveAttribute('placeholder', 'Search 2 selected packs…');
    await expect.poll(async () => {
      return drawer.locator('.sticker-drawer-tile').evaluateAll(
        els => [...new Set(els.map(el => el.dataset.pack))].sort()
      );
    }).toEqual(['fluent-emoji', 'phosphor']);

    // Toggle both off: returns to none selected (= all packs)
    await phosphorPill.click();
    await fluentPill.click();
    await expect(drawer.locator('.pack-pill.active')).toHaveCount(0);
    await expect(searchInput).toHaveAttribute('placeholder', 'Search all 9,864 stickers…');
    await expect.poll(async () => {
      return drawer.locator('.sticker-drawer-tile').evaluateAll(
        els => [...new Set(els.map(el => el.dataset.pack))].length
      );
    }).toBeGreaterThan(2);

    // Clear search, toggle Tabler pack on, verify sub-categories appear, and place first Tabler sticker
    await searchInput.fill('');
    await tablerPill.click();
    await expect(tablerPill).toHaveAttribute('aria-pressed', 'true');
    await expect(drawer.locator('.drawer-cat-chip').first()).toBeVisible({ timeout: 5000 });
    const firstTablerTile = drawer.locator('.sticker-drawer-tile[data-pack="tabler"]').first();
    await expect(firstTablerTile).toBeVisible({ timeout: 5000 });
    await firstTablerTile.click();

    // Sticker Properties panel should open with Tabler dynamic stroke presets (default Bold 2.75px)
    await expect(page.locator('#props-icon')).toBeVisible();
    await expect(page.locator('#prop-sticker-stroke-value')).toHaveText('2.75px');
    await expect(page.locator('#sticker-weight-presets button[data-weight-preset="bold"]')).toHaveClass(/active/);

    // Inline swap browser also starts with no pack selected (all packs) and toggles cleanly
    await expect(page.locator('#inline-icon-categories .inline-icon-cat-tab[aria-pressed="true"]')).toHaveCount(0);
    await page.locator('#inline-icon-categories .inline-icon-cat-tab[data-pack="health"]').click();
    await expect(page.locator('#inline-icon-categories .inline-icon-cat-tab[data-pack="health"]')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => {
      return page.locator('#inline-icon-grid .inline-icon-item').evaluateAll(
        els => [...new Set(els.map(el => el.dataset.pack))]
      );
    }).toEqual(['health']);

    // Change Stroke Weight from Bold (2.75) to Heavy (3.5)
    await page.locator('#sticker-weight-presets button[data-weight-preset="heavy"]').click();
    await expect(page.locator('#prop-sticker-stroke-value')).toHaveText('3.50px');
    await expect(page.locator('#sticker-weight-presets button[data-weight-preset="heavy"]')).toHaveClass(/active/);

    // Verify no global `svg *` style tag leaked into the document
    const hasGlobalSvgStarLeak = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('style')).some(s => /svg\s*\*\s*\{/.test(s.textContent || ''));
    });
    expect(hasGlobalSvgStarLeak).toBe(false);
  });
});
