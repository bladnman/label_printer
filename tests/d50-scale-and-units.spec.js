import { test, expect } from '@playwright/test';
import {
  getDeviceInfo,
  getPrinterDpi,
  getPrinterMaxPrintheadDots,
  rotateRaster90CW,
  print,
} from '../src/web/printer.js';

async function goToEditor(page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('phomymo_info_seen', 'true');
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const historyView = page.locator('#view-history');
  const isHistoryVisible = await historyView.evaluate(
    el => !el.classList.contains('hidden')
  );
  if (isHistoryVisible) {
    await page.locator('#history-new-label').click();
  }
  await expect(page.locator('#view-editor')).toBeVisible();
}

test.describe('Phomemo D50 180 DPI scaling, 128-dot safety cap, and Inches/mm toggle', () => {
  test('D50 getDeviceInfo returns 180 DPI and 128-dot (16-byte) printhead cap', async () => {
    const d50Auto = getDeviceInfo('D50', 'auto');
    expect(d50Auto.dpi).toBe(180);
    expect(d50Auto.protocol).toBe('d-series');
    expect(d50Auto.maxPrintheadDots).toBe(128);
    expect(d50Auto.maxWidthBytes).toBe(16);

    const d50Override = getDeviceInfo('UnknownPrinter', 'd50');
    expect(d50Override.dpi).toBe(180);
    expect(d50Override.maxPrintheadDots).toBe(128);
    expect(d50Override.maxWidthBytes).toBe(16);
    expect(getPrinterDpi('D50')).toBe(180);
    expect(getPrinterMaxPrintheadDots('D50')).toBe(128);

    // Other D-series models (D30/D35/Q30) remain 203 DPI
    const d30 = getDeviceInfo('D30', 'auto');
    expect(d30.dpi).toBe(203);
    expect(d30.maxPrintheadDots).toBeNull();

    const genericDSeries = getDeviceInfo('', 'd-series');
    expect(genericDSeries.dpi).toBe(203);
  });

  test('40x18mm label at 180 DPI rasterizes to 283x128 dots (widthBytes === 16 after rotation)', async ({ page }) => {
    await goToEditor(page);

    const result = await page.evaluate(async () => {
      const { CanvasRenderer } = await import('/canvas.js');
      const { rotateRaster90CW } = await import('/printer.js');

      const canvas = document.createElement('canvas');
      const renderer = new CanvasRenderer(canvas);
      renderer.setDimensions(40, 18, 1, false);

      const elements = [
        {
          id: 't1',
          type: 'text',
          x: 10,
          y: 10,
          width: 200,
          height: 40,
          rotation: 0,
          text: 'D50 180 DPI',
          fontSize: 24,
          fontFamily: 'Inter, sans-serif',
          fontWeight: 700,
          color: 'black',
        },
      ];

      const raw = renderer.getRasterDataRaw(elements, 'threshold', 180, { maxHeightDots: 128 });
      const rotated = rotateRaster90CW(raw.data, raw.widthBytes, raw.heightLines, raw.widthPx);

      return {
        widthPx: raw.widthPx,
        heightLines: raw.heightLines,
        uncroppedHeight: raw.uncroppedHeight,
        croppedVertically: raw.croppedVertically,
        rotatedWidthBytes: rotated.widthBytes,
        rotatedHeightLines: rotated.heightLines,
        hasInk: raw.data.some(b => b !== 0),
      };
    });

    expect(result.widthPx).toBe(283);
    expect(result.heightLines).toBe(128);
    expect(result.uncroppedHeight).toBe(128);
    expect(result.croppedVertically).toBe(false);
    expect(result.rotatedWidthBytes).toBe(16);
    expect(result.rotatedHeightLines).toBe(283);
    expect(result.hasInk).toBe(true);
  });

  test('40x20mm label at 180 DPI center-crops to 128 dots (widthBytes === 16, 0xB8-safe) with no >16mm error', async ({ page }) => {
    await goToEditor(page);

    const rasterResult = await page.evaluate(async () => {
      const { CanvasRenderer } = await import('/canvas.js');
      const { rotateRaster90CW } = await import('/printer.js');

      const canvas = document.createElement('canvas');
      const renderer = new CanvasRenderer(canvas);
      renderer.setDimensions(40, 20, 1, false);

      const elements = [
        {
          id: 'rect1',
          type: 'shape',
          shapeType: 'rectangle',
          x: 20,
          y: 20,
          width: 280,
          height: 120,
          rotation: 0,
          fill: 'black',
          stroke: 'black',
          strokeWidth: 2,
        },
      ];

      const raw = renderer.getRasterDataRaw(elements, 'threshold', 180, { maxHeightDots: 128 });
      const rotated = rotateRaster90CW(raw.data, raw.widthBytes, raw.heightLines, raw.widthPx);

      return {
        widthPx: raw.widthPx,
        heightLines: raw.heightLines,
        uncroppedHeight: raw.uncroppedHeight,
        croppedVertically: raw.croppedVertically,
        cropTopDots: raw.cropTopDots,
        rotatedWidthBytes: rotated.widthBytes,
        rotatedHeightLines: rotated.heightLines,
      };
    });

    // 40mm @ 180 DPI = 283 dots, 20mm @ 180 DPI = 142 dots -> center-cropped to 128 dots (7 trimmed top & bottom)
    expect(rasterResult.widthPx).toBe(283);
    expect(rasterResult.uncroppedHeight).toBe(142);
    expect(rasterResult.heightLines).toBe(128);
    expect(rasterResult.croppedVertically).toBe(true);
    expect(rasterResult.cropTopDots).toBe(7);
    expect(rasterResult.rotatedWidthBytes).toBe(16);
    expect(rasterResult.rotatedHeightLines).toBe(283);

    // Also verify print() D-series safety cap even if called with uncropped 142-row raster data
    const sentPackets = [];
    const mockTransport = {
      send: async (bytes) => { sentPackets.push(new Uint8Array(bytes)); },
      delay: async () => {},
    };
    const fakeUncropped = {
      data: new Uint8Array(36 * 142),
      widthBytes: 36,
      widthPx: 283,
      heightLines: 142,
    };
    await print(mockTransport, fakeUncropped, {
      isBLE: true,
      deviceName: 'D50',
      printerModel: 'auto',
      density: 6,
    });
    // D_CMD.HEADER is [0x1b, 0x40, 0x1d, 0x76, 0x30, 0x00, widthLow, widthHigh, rowsLow, rowsHigh]
    const headerPacket = sentPackets.find(
      p => p.length === 10 && p[0] === 0x1b && p[1] === 0x40 && p[2] === 0x1d && p[3] === 0x76
    );
    expect(headerPacket).toBeDefined();
    const headerWidthBytes = headerPacket[6] + headerPacket[7] * 256;
    const headerRows = headerPacket[8] + headerPacket[9] * 256;
    expect(headerWidthBytes).toBe(16);
    expect(headerRows).toBe(283);

    // UI verification: no "(>16mm, non-D50)" warning in dropdown, saving 40x20 custom size has no blocking confirm
    await page.locator('#tab-device').click();
    const option40x20 = page.locator('#label-size option[value="40x20"]');
    await expect(option40x20).toHaveText('40x20mm');

    await page.locator('#label-size').selectOption('40x20');
    await expect(page.locator('#d50-print-band-note')).toBeVisible();
    await expect(page.locator('#d50-print-band-note')).toContainText('18 mm');

    // Selecting 40x18 hides the taller-label note since 18mm fits the full 128-dot printhead
    await page.locator('#label-size').selectOption('40x18');
    await expect(page.locator('#d50-print-band-note')).toBeHidden();

    // Saving custom 40x20 should only trigger the name prompt — NOT a >16mm warning confirm
    const dialogTypes = [];
    page.on('dialog', async dialog => {
      dialogTypes.push(dialog.type());
      if (dialog.type() === 'prompt') {
        await dialog.accept('D50 40x20 Roll');
      } else {
        await dialog.accept();
      }
    });
    await page.locator('#label-size').selectOption('custom');
    await page.locator('#custom-width').fill('40');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('20');
    await page.locator('#custom-height').dispatchEvent('change');
    await page.locator('#save-custom-size').click();

    expect(dialogTypes).toEqual(['prompt']);
    await expect(page.locator('#label-size option[value="saved_D50 40x20 Roll"]')).toBeAttached();
  });

  test('Inches / mm unit toggle updates all UI surfaces, accepts custom inch input, and persists across reload', async ({ page }) => {
    await goToEditor(page);

    // Default unit is mm
    await expect(page.locator('#print-size')).toHaveText('44 x 16 mm');
    await expect(page.locator('#topbar-unit-toggle [data-unit="mm"]')).toHaveAttribute('aria-pressed', 'true');

    // Switch to inches via top bar toggle
    await page.locator('#topbar-unit-toggle [data-unit="in"]').click();
    await expect(page.locator('#topbar-unit-toggle [data-unit="in"]')).toHaveAttribute('aria-pressed', 'true');

    // Status bar, top pills, and Device dropdown all switch to inches
    await expect(page.locator('#print-size')).toHaveText('1.73" × 0.63"');
    await expect(page.locator('#d50-length-pills [data-size="44x16"]')).toHaveText('1.73"×0.63"');

    await page.locator('#tab-device').click();
    await expect(page.locator('#device-unit-toggle [data-unit="in"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#label-size option[value="44x16"]')).toHaveText('1.73" × 0.63"');
    await expect(page.locator('#label-size option[value="40x20"]')).toHaveText('1.57" × 0.79"');

    // Enter custom inch dimensions: 1.6" × 0.8"
    await page.locator('#label-size').selectOption('custom');
    await expect(page.locator('#custom-size-unit')).toHaveText('in');

    await page.locator('#custom-width').fill('1.6');
    await page.locator('#custom-width').dispatchEvent('change');
    await page.locator('#custom-height').fill('0.8');
    await page.locator('#custom-height').dispatchEvent('change');

    // Status bar and custom pill show clean 1.6" × 0.8"
    await expect(page.locator('#print-size')).toHaveText('1.6" × 0.8"');
    await expect(page.locator('#d50-len-custom')).toHaveText('1.6"×0.8"');

    // Reload page and confirm inches unit + custom size persist
    await page.reload();
    await page.waitForLoadState('networkidle');
    const isHistoryVisible = await page.locator('#view-history').evaluate(
      el => !el.classList.contains('hidden')
    );
    if (isHistoryVisible) {
      await page.locator('#history-new-label').click();
    }
    await expect(page.locator('#view-editor')).toBeVisible();
    await expect(page.locator('#topbar-unit-toggle [data-unit="in"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#print-size')).toHaveText('1.6" × 0.8"');

    // Switching back to mm shows canonical mm (~40.6 x 20.3 mm)
    await page.locator('#topbar-unit-toggle [data-unit="mm"]').click();
    await expect(page.locator('#print-size')).toHaveText('40.6 x 20.3 mm');
  });
});
