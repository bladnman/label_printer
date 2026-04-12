import { test, expect } from '@playwright/test';

/**
 * Template system tests
 *
 * Tests the template functions from src/web/templates.js:
 * extractFields, hasTemplateFields, substituteFields, parseCSV,
 * hasExpressions, evaluateExpressions
 *
 * Since templates.js uses ES module exports (not attached to window),
 * we use page.evaluate to dynamically import the module and call functions.
 */

// Helper: evaluate a template function inside the browser context.
// Dynamically imports templates.js so we can call exported functions directly.
async function callTemplate(page, fnName, ...args) {
  return page.evaluate(
    async ({ fnName, args }) => {
      const mod = await import('/templates.js');
      const fn = mod[fnName];
      if (typeof fn !== 'function') {
        throw new Error(`templates.js does not export function "${fnName}"`);
      }
      return fn(...args);
    },
    { fnName, args },
  );
}

test.describe('Template system', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForLoadState('networkidle');
  });

  // -----------------------------------------------------------------------
  // extractFields
  // -----------------------------------------------------------------------

  test('extractFields detects {{fieldName}} in text', async ({ page }) => {
    const elements = [{ text: 'Hello {{Name}}' }];
    const fields = await callTemplate(page, 'extractFields', elements);
    expect(fields).toEqual(['Name']);
  });

  test('extractFields handles multiple fields', async ({ page }) => {
    const elements = [
      { text: '{{First}} {{Last}}' },
      { text: 'ID: {{Code}}' },
      { barcodeData: '{{Barcode}}' },
      { qrData: '{{QR}}' },
    ];
    const fields = await callTemplate(page, 'extractFields', elements);
    expect(fields).toContain('First');
    expect(fields).toContain('Last');
    expect(fields).toContain('Code');
    expect(fields).toContain('Barcode');
    expect(fields).toContain('QR');
    expect(fields).toHaveLength(5);
  });

  test('extractFields returns empty array when no fields present', async ({ page }) => {
    const elements = [{ text: 'No fields here' }];
    const fields = await callTemplate(page, 'extractFields', elements);
    expect(fields).toEqual([]);
  });

  test('extractFields deduplicates repeated field names', async ({ page }) => {
    const elements = [
      { text: '{{Name}} is {{Name}}' },
      { text: 'Also {{Name}}' },
    ];
    const fields = await callTemplate(page, 'extractFields', elements);
    expect(fields).toEqual(['Name']);
  });

  test('extractFields trims whitespace inside braces', async ({ page }) => {
    const elements = [{ text: '{{ Name }}' }];
    const fields = await callTemplate(page, 'extractFields', elements);
    expect(fields).toEqual(['Name']);
  });

  // -----------------------------------------------------------------------
  // hasTemplateFields
  // -----------------------------------------------------------------------

  test('hasTemplateFields returns true when fields exist', async ({ page }) => {
    const elements = [{ text: 'Hello {{World}}' }];
    const result = await callTemplate(page, 'hasTemplateFields', elements);
    expect(result).toBe(true);
  });

  test('hasTemplateFields returns false when no fields exist', async ({ page }) => {
    const elements = [{ text: 'Just plain text' }];
    const result = await callTemplate(page, 'hasTemplateFields', elements);
    expect(result).toBe(false);
  });

  test('hasTemplateFields returns false for empty elements array', async ({ page }) => {
    const result = await callTemplate(page, 'hasTemplateFields', []);
    expect(result).toBe(false);
  });

  test('hasTemplateFields detects fields in barcodeData', async ({ page }) => {
    const elements = [{ barcodeData: '{{SKU}}' }];
    const result = await callTemplate(page, 'hasTemplateFields', elements);
    expect(result).toBe(true);
  });

  test('hasTemplateFields detects fields in qrData', async ({ page }) => {
    const elements = [{ qrData: 'https://example.com/{{ID}}' }];
    const result = await callTemplate(page, 'hasTemplateFields', elements);
    expect(result).toBe(true);
  });

  // -----------------------------------------------------------------------
  // substituteFields
  // -----------------------------------------------------------------------

  test('substituteFields replaces fields with record data', async ({ page }) => {
    const elements = [
      { text: 'Hello {{Name}}, your code is {{Code}}' },
    ];
    const record = { Name: 'Alice', Code: 'ABC123' };
    const result = await callTemplate(page, 'substituteFields', elements, record);
    expect(result[0].text).toBe('Hello Alice, your code is ABC123');
  });

  test('substituteFields preserves placeholder when field is missing from record', async ({ page }) => {
    const elements = [{ text: '{{Present}} and {{Missing}}' }];
    const record = { Present: 'here' };
    const result = await callTemplate(page, 'substituteFields', elements, record);
    expect(result[0].text).toBe('here and {{Missing}}');
  });

  test('substituteFields handles barcodeData and qrData', async ({ page }) => {
    const elements = [
      { barcodeData: '{{SKU}}', qrData: 'https://example.com/{{ID}}' },
    ];
    const record = { SKU: '12345', ID: '99' };
    const result = await callTemplate(page, 'substituteFields', elements, record);
    expect(result[0].barcodeData).toBe('12345');
    expect(result[0].qrData).toBe('https://example.com/99');
  });

  test('substituteFields does not mutate original elements', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const mod = await import('/templates.js');
      const elements = [{ text: '{{Name}}' }];
      const record = { Name: 'Bob' };
      const substituted = mod.substituteFields(elements, record);
      return { original: elements[0].text, substituted: substituted[0].text };
    });
    expect(result.original).toBe('{{Name}}');
    expect(result.substituted).toBe('Bob');
  });

  test('substituteFields handles elements with no template fields', async ({ page }) => {
    const elements = [{ text: 'Static text' }];
    const record = { Name: 'Alice' };
    const result = await callTemplate(page, 'substituteFields', elements, record);
    expect(result[0].text).toBe('Static text');
  });

  // -----------------------------------------------------------------------
  // parseCSV
  // -----------------------------------------------------------------------

  test('parseCSV handles basic CSV correctly', async ({ page }) => {
    const csv = 'Name,Age,City\nAlice,30,NYC\nBob,25,LA';
    const result = await callTemplate(page, 'parseCSV', csv);

    expect(result.headers).toEqual(['Name', 'Age', 'City']);
    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toEqual({ Name: 'Alice', Age: '30', City: 'NYC' });
    expect(result.records[1]).toEqual({ Name: 'Bob', Age: '25', City: 'LA' });
    expect(result.errors).toHaveLength(0);
  });

  test('parseCSV handles quoted values with commas', async ({ page }) => {
    const csv = 'Name,Address\nAlice,"123 Main St, Apt 4"\nBob,"456 Oak Ave, Suite 7"';
    const result = await callTemplate(page, 'parseCSV', csv);

    expect(result.headers).toEqual(['Name', 'Address']);
    expect(result.records).toHaveLength(2);
    expect(result.records[0].Address).toBe('123 Main St, Apt 4');
    expect(result.records[1].Address).toBe('456 Oak Ave, Suite 7');
  });

  test('parseCSV handles empty fields', async ({ page }) => {
    const csv = 'Name,Middle,Last\nAlice,,Smith\n,Jane,Doe';
    const result = await callTemplate(page, 'parseCSV', csv);

    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toEqual({ Name: 'Alice', Middle: '', Last: 'Smith' });
    expect(result.records[1]).toEqual({ Name: '', Middle: 'Jane', Last: 'Doe' });
  });

  test('parseCSV handles escaped quotes inside quoted values', async ({ page }) => {
    const csv = 'Name,Desc\nAlice,"She said ""hello"""\nBob,"A ""big"" fish"';
    const result = await callTemplate(page, 'parseCSV', csv);

    expect(result.records[0].Desc).toBe('She said "hello"');
    expect(result.records[1].Desc).toBe('A "big" fish');
  });

  test('parseCSV skips empty lines', async ({ page }) => {
    const csv = 'Name\nAlice\n\nBob\n\n';
    const result = await callTemplate(page, 'parseCSV', csv);

    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toEqual({ Name: 'Alice' });
    expect(result.records[1]).toEqual({ Name: 'Bob' });
  });

  test('parseCSV reports error for mismatched column count', async ({ page }) => {
    const csv = 'Name,Age\nAlice,30\nBob';
    const result = await callTemplate(page, 'parseCSV', csv);

    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toEqual({ Name: 'Alice', Age: '30' });
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0]).toContain('Row 3');
  });

  test('parseCSV handles Windows-style line endings (CRLF)', async ({ page }) => {
    const csv = 'Name,Age\r\nAlice,30\r\nBob,25';
    const result = await callTemplate(page, 'parseCSV', csv);

    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toEqual({ Name: 'Alice', Age: '30' });
  });

  test('parseCSV returns error for empty input', async ({ page }) => {
    const result = await callTemplate(page, 'parseCSV', '');
    // An empty string split by newline yields [''], which parseCSVLine turns
    // into a single empty-string header. The key point: no usable data.
    expect(result.records).toEqual([]);
    // Headers will be [''] (single empty header from parsing the empty line)
    expect(result.headers).toEqual(['']);
  });

  // -----------------------------------------------------------------------
  // hasExpressions
  // -----------------------------------------------------------------------

  test('hasExpressions detects [[date]] patterns', async ({ page }) => {
    const elements = [{ text: 'Printed on [[date]]' }];
    const result = await callTemplate(page, 'hasExpressions', elements);
    expect(result).toBe(true);
  });

  test('hasExpressions detects [[time]] patterns', async ({ page }) => {
    const elements = [{ text: 'Time: [[time]]' }];
    const result = await callTemplate(page, 'hasExpressions', elements);
    expect(result).toBe(true);
  });

  test('hasExpressions detects [[datetime]] patterns', async ({ page }) => {
    const elements = [{ text: '[[datetime]]' }];
    const result = await callTemplate(page, 'hasExpressions', elements);
    expect(result).toBe(true);
  });

  test('hasExpressions returns false when no expressions present', async ({ page }) => {
    const elements = [{ text: 'No expressions here' }];
    const result = await callTemplate(page, 'hasExpressions', elements);
    expect(result).toBe(false);
  });

  test('hasExpressions detects expressions in barcodeData', async ({ page }) => {
    const elements = [{ barcodeData: '[[timestamp]]' }];
    const result = await callTemplate(page, 'hasExpressions', elements);
    expect(result).toBe(true);
  });

  test('hasExpressions returns false for empty elements', async ({ page }) => {
    const result = await callTemplate(page, 'hasExpressions', []);
    expect(result).toBe(false);
  });

  // -----------------------------------------------------------------------
  // evaluateExpressions
  // -----------------------------------------------------------------------

  test('evaluateExpressions replaces [[date]] with current date', async ({ page }) => {
    const elements = [{ text: 'Date: [[date]]' }];
    const result = await callTemplate(page, 'evaluateExpressions', elements);

    // Should be in YYYY-MM-DD format (default date format)
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    const dateValue = result[0].text.replace('Date: ', '');
    expect(dateValue).toMatch(datePattern);

    // Verify it is today's date
    const today = new Date();
    const expectedYear = today.getFullYear().toString();
    const expectedMonth = String(today.getMonth() + 1).padStart(2, '0');
    const expectedDay = String(today.getDate()).padStart(2, '0');
    expect(dateValue).toBe(`${expectedYear}-${expectedMonth}-${expectedDay}`);
  });

  test('evaluateExpressions replaces [[time]] with current time', async ({ page }) => {
    const elements = [{ text: 'Time: [[time]]' }];
    const result = await callTemplate(page, 'evaluateExpressions', elements);

    // Should be in HH:mm:ss format (default time format)
    const timePattern = /^\d{2}:\d{2}:\d{2}$/;
    const timeValue = result[0].text.replace('Time: ', '');
    expect(timeValue).toMatch(timePattern);

    // Verify hours are in 0-23 range, minutes/seconds in 0-59
    const [hours, minutes, seconds] = timeValue.split(':').map(Number);
    expect(hours).toBeGreaterThanOrEqual(0);
    expect(hours).toBeLessThanOrEqual(23);
    expect(minutes).toBeGreaterThanOrEqual(0);
    expect(minutes).toBeLessThanOrEqual(59);
    expect(seconds).toBeGreaterThanOrEqual(0);
    expect(seconds).toBeLessThanOrEqual(59);
  });

  test('evaluateExpressions replaces [[datetime]] with date and time', async ({ page }) => {
    const elements = [{ text: '[[datetime]]' }];
    const result = await callTemplate(page, 'evaluateExpressions', elements);

    // Default datetime format: YYYY-MM-DD HH:mm:ss
    const dtPattern = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
    expect(result[0].text).toMatch(dtPattern);
  });

  test('evaluateExpressions replaces [[timestamp]] with epoch millis', async ({ page }) => {
    const elements = [{ text: '[[timestamp]]' }];
    const beforeMs = Date.now();
    const result = await callTemplate(page, 'evaluateExpressions', elements);
    const afterMs = Date.now();

    const ts = Number(result[0].text);
    expect(ts).toBeGreaterThanOrEqual(beforeMs);
    expect(ts).toBeLessThanOrEqual(afterMs);
  });

  test('evaluateExpressions replaces [[year]], [[month]], [[day]]', async ({ page }) => {
    const elements = [{ text: '[[year]]/[[month]]/[[day]]' }];
    const result = await callTemplate(page, 'evaluateExpressions', elements);

    const today = new Date();
    const expected =
      `${today.getFullYear()}/` +
      `${String(today.getMonth() + 1).padStart(2, '0')}/` +
      `${String(today.getDate()).padStart(2, '0')}`;
    expect(result[0].text).toBe(expected);
  });

  test('evaluateExpressions handles custom date format via pipe', async ({ page }) => {
    const elements = [{ text: '[[date|DD/MM/YYYY]]' }];
    const result = await callTemplate(page, 'evaluateExpressions', elements);

    const today = new Date();
    const expected =
      `${String(today.getDate()).padStart(2, '0')}/` +
      `${String(today.getMonth() + 1).padStart(2, '0')}/` +
      `${today.getFullYear()}`;
    expect(result[0].text).toBe(expected);
  });

  test('evaluateExpressions keeps unknown expressions unchanged', async ({ page }) => {
    const elements = [{ text: '[[unknown_expression]]' }];
    const result = await callTemplate(page, 'evaluateExpressions', elements);
    expect(result[0].text).toBe('[[unknown_expression]]');
  });

  test('evaluateExpressions does not mutate original elements', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const mod = await import('/templates.js');
      const elements = [{ text: '[[date]]' }];
      const evaluated = mod.evaluateExpressions(elements);
      return { original: elements[0].text, evaluated: evaluated[0].text };
    });
    expect(result.original).toBe('[[date]]');
    expect(result.evaluated).not.toBe('[[date]]');
  });

  test('evaluateExpressions handles multiple expressions in one string', async ({ page }) => {
    const elements = [{ text: '[[date]] at [[time]]' }];
    const result = await callTemplate(page, 'evaluateExpressions', elements);

    // Neither [[date]] nor [[time]] should remain
    expect(result[0].text).not.toContain('[[');
    expect(result[0].text).not.toContain(']]');
    expect(result[0].text).toContain(' at ');
  });
});
