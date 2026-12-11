/**
 * Label Printer Application
 * Multi-element label editor with drag, resize, and rotate
 * v116
 */

import './lib-setup.js';
import './styles.css';

import { CanvasRenderer, measureTextBox } from './canvas.js';
import { BLETransport } from './ble.js';
import { USBTransport } from './usb.js';
import { print, printDensityTest, isDSeriesPrinter, isD50Printer, isP12Printer, isA30Printer, isTapePrinter, isPM241Printer, isTSPLPrinter, isRotatedPrinter, getPrinterWidthBytes, getPrinterDpi, getDeviceInfo, getPrinterAlignment, getPrinterDescription, isDeviceRecognized, getMatchedPattern } from './printer.js';
import {
  generateId,
  createTextElement,
  createImageElement,
  createBarcodeElement,
  createQRElement,
  createShapeElement,
  createIconElement,
  createEmojiElement,
  getTextSizingMode,
  updateElement,
  deleteElement,
  moveUp,
  moveDown,
  getElementAtPoint,
  constrainSize,
  groupElements,
  ungroupElements,
  getGroupMembers,
  getElementGroupId,
  getMultiElementBounds,
  moveElements,
  scaleElements,
  rotateElements,
  flipElements,
  // Multi-label zone functions
  getElementsInZone,
  cloneElementsToZone,
  cloneElementsToAllZones,
  collapseToSingleZone,
  hasElementsInHigherZones,
  removeElementsInHigherZones,
} from './elements.js';
import {
  STICKER_PACKS,
  STROKE_WEIGHT_PRESETS,
  loadPack,
  getCachedPack,
  searchAllStickers,
  resolveSticker,
  getStickerSvg,
  getStickerMarkupForStorage,
  normalizePackId,
  getStrokePresetsForPack,
  stickerSupportsFill,
  stickerSupportsStrokeWidth,
} from './sticker-loader.js';
import {
  FONT_CATEGORIES,
  getAllFonts,
  getFontsByCategory,
  findFontByFamily,
  extractPrimaryFontFamily,
  getCustomGoogleFonts,
  removeCustomGoogleFont,
  validateAndInstallGoogleFont,
  preloadCuratedPreviewFonts,
  ensureFontLoaded,
  ensureAllElementFontsLoaded,
} from './fonts-catalog.js';
import {
  HandleType,
  getHandleAtPoint,
  getCursorForHandle,
  calculateResize,
  calculateRotation,
  snapRotation,
  getGroupHandleAtPoint,
  drawGroupHandles,
  calculateGroupResize,
  calculateGroupRotation,
} from './handles.js';
import {
  saveDesign,
  loadDesign,
  listDesigns,
  deleteDesign,
} from './storage.js';
import {
  generateDocId,
  persistCurrentLabel,
  listLabels,
  loadLabel,
  deleteLabel,
  duplicateLabel,
  renameLabel,
  setFavorite,
  importLabelDoc,
} from './label-store.js';
import {
  extractFields,
  hasTemplateFields,
  substituteFields,
  substituteFieldsByZone,
  parseCSV,
  createEmptyRecord,
  hasExpressions,
  evaluateExpressions,
} from './templates.js';
import {
  ZOOM,
  TEXT,
  IMAGE,
  ELEMENT,
  LABEL,
  MULTI_LABEL,
  PRINT,
  HISTORY,
  GUIDES,
  TOUCH,
  M_SERIES_LABEL_SIZES,
  M_SERIES_ROUND_LABELS,
  D_SERIES_LABEL_SIZES,
  D_SERIES_ROUND_LABELS,
  TAPE_LABEL_SIZES,
  PM241_LABEL_SIZES,
} from './constants.js';
import { getJSON, setJSON, getString, setString, getBoolean, setBoolean, KEYS } from './storage-provider.js';
import {
  bindCheckbox,
  bindToggleButton,
  bindButtonGroup,
  bindSelect,
  bindNumericInput,
  bindSlider,
  bindPositionInputs,
  bindAlignButtons,
  createBindingContext,
} from './utils/bindings.js';
import {
  configureErrorHandlers,
  safeAsync,
  trySafe,
  showError,
  logError,
  ErrorLevel,
  ErrorCodes,
  getErrorMessage,
} from './utils/errors.js';
import {
  clamp,
  validateFontSize,
  validateImageScale,
  validateWidth,
  validateHeight,
  validateLabelWidth,
  validateLabelHeight,
  validateCopies,
  validateRotation,
  validateStrokeWidth,
  validateCornerRadius,
  validateBarcodeData,
  validateQRData,
  validateTextContent,
  validateDesignName,
  validateImageFile,
  validateCSVFile,
  validateJSONFile,
  validatePosition,
} from './utils/validation.js';

// DOM helpers
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// Default to D-series sizes — D50 is the primary printer (44x16mm working size)
let LABEL_SIZES = { ...D_SERIES_LABEL_SIZES, ...D_SERIES_ROUND_LABELS };
const DRAG_HISTORY_MOVE_THRESHOLD = 2;

// App state
const state = {
  connectionType: 'ble',
  labelSize: { width: 44, height: 16 },
  displayUnit: getString(KEYS.DISPLAY_UNIT, 'mm') === 'in' ? 'in' : 'mm',
  tapeWidth: 12,  // Tape width in mm for tape printers (P12/A30), default 12mm
  elements: [],
  selectedIds: [],  // Array of selected element IDs (supports multi-select)
  transport: null,
  renderer: null,
  canPrint: true,   // Set to false if browser doesn't support Bluetooth/USB
  currentDesignName: null,  // Name of the currently loaded design
  currentDocId: null,       // Document ID for persistent label store
  // Drag state
  isDragging: false,
  dragType: null, // 'move', 'resize', 'rotate'
  dragHandle: null,
  dragStartX: 0,
  dragStartY: 0,
  dragStartElements: null,  // Array of elements being dragged
  dragStartBounds: null,    // Group bounds at drag start
  dragStartAngle: 0,        // For group rotation
  dragDuplicatePending: false,
  dragDuplicateStarted: false,
  dragHistorySaved: false,
  dragMoved: false,
  // Zoom state
  zoom: 1,
  // Dither preview mode (shows how images will look when printed)
  ditherPreview: false,
  // Print settings
  printSettings: {
    density: 6,       // 1-8 (darkness)
    copies: 1,        // Number of copies
    feed: 32,         // Feed after print in dots (8 dots = 1mm)
    printerModel: 'auto',  // 'auto', 'narrow-48', 'mini-54', 'wide-72', 'mid-76', 'wide-81', 'd-series'
  },
  lastPrintFailed: false,
  lastPrintError: null,
  // Template state
  templateFields: [],     // Detected field names from elements
  templateData: [],       // Array of data records for batch printing
  selectedRecords: [],    // Indices of selected records for printing
  currentPreviewIndex: 0, // Current label index in full preview
  // Inline text editing state
  editingTextId: null,    // ID of text element being inline-edited
  editingOriginalText: null,
  editingOriginalSnapshot: null,
  // Undo/Redo history
  history: [],            // Array of previous element states
  historyIndex: -1,       // Current position in history (-1 = no history)
  // Alignment guides (populated during drag)
  alignmentGuides: [],    // Array of { type: 'h'|'v', pos: number, label?: string }
  // Clipboard for copy/paste
  clipboard: [],          // Array of copied elements
  // Local fonts from system
  localFonts: [],         // Array of { family, fullName, style }
  localFontsEnabled: false, // Whether local fonts have been loaded
  // Multi-label roll configuration
  multiLabel: {
    enabled: false,
    labelWidth: 10,       // Individual label width in mm
    labelHeight: 20,      // Individual label height in mm
    labelsAcross: 4,      // Number of labels across
    gapMm: 2,             // Gap between labels in mm
    cloneMode: true,      // true = all zones identical, false = design individually
  },
  activeZone: 0,          // Currently selected zone for editing (0-based)
  activePropsTab: 'properties', // Active tab in properties panel ('properties' or 'device')
  // Pointer/touch state
  pointer: {
    pointers: new Map(),        // Track active pointers by pointerId
    longPressTimer: null,       // Timer for long-press detection
    longPressTriggered: false,  // Whether long-press was triggered
    longPressTarget: null,      // Element under long-press
    isPinching: false,          // Whether pinch gesture is active
    pinchStartDistance: 0,      // Initial distance between two fingers
    pinchStartZoom: 1,          // Zoom level when pinch started
    lastTapTime: 0,             // Timestamp of last tap (for double-tap detection)
    lastTapPos: { x: 0, y: 0 }, // Position of last tap
    usingTouch: false,          // Flag to prevent pointer/touch event conflicts
    // Two-finger gesture state
    isPanning: false,           // Whether two-finger pan is active
    panStartMidpoint: null,     // Starting midpoint of two fingers
    panStartOffset: { x: 0, y: 0 }, // Pan offset when gesture started
    gestureMode: null,          // null, 'zoom', or 'pan'
    lastDistance: 0,            // Last distance between fingers
    lastMidpoint: null,         // Last midpoint position
  },
  // Canvas pan offset (for viewing when zoomed in)
  panOffset: { x: 0, y: 0 },
  // Mobile UI state
  mobile: {
    isMobile: false,            // Whether viewport is mobile (<768px)
    menuOpen: false,            // Whether hamburger menu is open
    propsOpen: false,           // Whether properties panel is open
  },
};

// Note: GUIDES.SNAP_THRESHOLD, HISTORY.MAX_SIZE are imported from constants.js
// Storage keys (KEYS) and helpers are imported from storage-provider.js

/**
 * Get saved device-to-model mappings from localStorage
 * @returns {Object} Map of deviceName -> printerModel
 */
function getDeviceMappings() {
  return getJSON(KEYS.DEVICE_MAPPING, {});
}

/**
 * Save a device-to-model mapping
 * @param {string} deviceName - BLE device name
 * @param {string} printerModel - Selected printer model
 */
function saveDeviceMapping(deviceName, printerModel) {
  if (!deviceName) return;
  const mappings = getDeviceMappings();
  mappings[deviceName] = printerModel;
  setJSON(KEYS.DEVICE_MAPPING, mappings);
}

/**
 * Get saved model for a device
 * @param {string} deviceName - BLE device name
 * @returns {string|null} Saved printer model or null
 */
function getSavedDeviceModel(deviceName) {
  if (!deviceName) return null;
  const mappings = getDeviceMappings();
  return mappings[deviceName] || null;
}

/**
 * Update status message
 */
function setStatus(message) {
  $('#status-message').textContent = message;
}

/**
 * Check if Local Font Access API is available
 */
function isLocalFontAccessAvailable() {
  return 'queryLocalFonts' in window;
}

/**
 * Load locally installed system fonts using Local Font Access API
 * Requires user permission (Chrome/Edge 103+)
 */
async function loadLocalFonts() {
  if (!isLocalFontAccessAvailable()) {
    console.log('Local Font Access API not available');
    setStatus('System fonts not supported in this browser');
    return false;
  }

  try {
    setStatus('Requesting font access...');
    const fonts = await window.queryLocalFonts();

    // Deduplicate by family name, keep unique families
    const familyMap = new Map();
    for (const font of fonts) {
      if (!familyMap.has(font.family)) {
        familyMap.set(font.family, font);
      }
    }

    state.localFonts = Array.from(familyMap.values())
      .sort((a, b) => a.family.localeCompare(b.family));
    state.localFontsEnabled = true;

    // Persist preference
    setBoolean(KEYS.LOCAL_FONTS_ENABLED, true);

    // Update all font dropdowns
    updateFontDropdowns();

    setStatus(`Loaded ${state.localFonts.length} system fonts`);
    console.log(`Loaded ${state.localFonts.length} local fonts`);
    return true;
  } catch (err) {
    console.error('Failed to load local fonts:', err);
    if (err.name === 'NotAllowedError') {
      setStatus('Font access denied. Enable in browser settings.');
    } else {
      setStatus('Failed to load system fonts');
    }
    return false;
  }
}

/**
 * All possible font weights with their display names
 */
const FONT_WEIGHT_MAP = [
  { value: 100, name: 'Thin' },
  { value: 200, name: 'Extra Light' },
  { value: 300, name: 'Light' },
  { value: 400, name: 'Regular' },
  { value: 500, name: 'Medium' },
  { value: 600, name: 'Semi Bold' },
  { value: 700, name: 'Bold' },
  { value: 800, name: 'Extra Bold' },
  { value: 900, name: 'Black' },
];

/**
 * Normalize fontWeight for backward compatibility.
 * Converts legacy 'bold'/'normal' strings to numeric values.
 */
function normalizeFontWeight(fontWeight) {
  if (fontWeight === 'bold') return 700;
  if (fontWeight === 'normal' || !fontWeight) return 400;
  return Number(fontWeight) || 400;
}

/**
 * Detect which font weights a given font family actually supports.
 * Uses document.fonts.check() as primary method (checks if a specific weight
 * is loaded), with canvas measurement as fallback for system fonts.
 * Returns an array of supported weight values (e.g. [400, 700]).
 */
function detectAvailableFontWeights(fontFamily) {
  // Extract the primary font name (before any fallback like ", sans-serif")
  const primaryFont = fontFamily.split(',')[0].trim().replace(/['"]/g, '');

  // Primary method: use CSS Font Loading API
  if (document.fonts && document.fonts.check) {
    const supported = [];
    for (const { value } of FONT_WEIGHT_MAP) {
      if (document.fonts.check(`${value} 16px "${primaryFont}"`)) {
        supported.push(value);
      }
    }
    if (supported.length > 0) return supported;
  }

  // Fallback: canvas measurement for system fonts or when Font Loading API unavailable
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const testString = 'AaBbCcDdEeFfGgHhIiJjKkLlMmNnOoPpQqRrSsTtUuVvWwXxYyZz0123456789';
  const fontSize = 72;

  const measurements = FONT_WEIGHT_MAP.map(({ value }) => {
    ctx.font = `${value} ${fontSize}px ${fontFamily}`;
    return { value, width: ctx.measureText(testString).width };
  });

  const widthGroups = new Map();
  for (const m of measurements) {
    const key = Math.round(m.width * 100);
    if (!widthGroups.has(key)) {
      widthGroups.set(key, []);
    }
    widthGroups.get(key).push(m.value);
  }

  if (widthGroups.size === 1) {
    return [400];
  }

  const supported = [];
  for (const [, weights] of widthGroups) {
    if (weights.length === 1) {
      supported.push(weights[0]);
    } else {
      if (weights.includes(400)) supported.push(400);
      else if (weights.includes(700)) supported.push(700);
      else supported.push(weights[0]);
    }
  }

  return supported.sort((a, b) => a - b);
}

// Cache for detected font weights per font family
const fontWeightCache = new Map();

/**
 * Get available font weights for a font family (cached).
 * Prefers known catalog / custom Google Font weight metadata so newly loaded
 * web fonts immediately present accurate weights.
 */
function getAvailableFontWeights(fontFamily) {
  const known = findFontByFamily(fontFamily);
  if (known && Array.isArray(known.weights) && known.weights.length > 0) {
    return known.weights;
  }
  if (fontWeightCache.has(fontFamily)) {
    return fontWeightCache.get(fontFamily);
  }
  const weights = detectAvailableFontWeights(fontFamily);
  fontWeightCache.set(fontFamily, weights);
  return weights;
}

/**
 * Update the font weight dropdown to show only weights supported by the given font family.
 * Selects the current weight if supported, otherwise the closest supported weight.
 */
function updateFontWeightDropdown(fontFamily, currentWeight) {
  const select = $('#prop-font-weight');
  if (!select) return;

  const weights = getAvailableFontWeights(fontFamily);
  const normalizedWeight = normalizeFontWeight(currentWeight);

  // Clear existing options
  select.innerHTML = '';

  // Add only supported weights
  for (const w of weights) {
    const entry = FONT_WEIGHT_MAP.find(e => e.value === w);
    if (entry) {
      const option = document.createElement('option');
      option.value = entry.value;
      option.textContent = entry.name;
      select.appendChild(option);
    }
  }

  // Select current weight, or closest supported weight
  if (weights.includes(normalizedWeight)) {
    select.value = normalizedWeight;
  } else {
    // Find closest supported weight
    const closest = weights.reduce((prev, curr) =>
      Math.abs(curr - normalizedWeight) < Math.abs(prev - normalizedWeight) ? curr : prev
    );
    select.value = closest;
  }
}

// Font picker filter state
let activeFontCategory = 'All';
let fontSearchQuery = '';

const FONT_CATEGORY_SHORT_LABELS = {
  'All': 'All',
  'Tall & Condensed': 'Tall',
  'Short & Fat': 'Fat',
  'Funny & Playful': 'Playful',
  'Curious & Odd': 'Odd',
  'Clean Sans': 'Sans',
  'Classic Serif': 'Serif',
  'Monospace': 'Mono',
  'My Google Fonts': 'My Fonts',
  'System': 'System',
  'System Fonts': 'Local',
};

/**
 * Build category filter pills above the font list.
 */
function buildFontCategoryPills() {
  const container = $('#font-category-pills');
  if (!container) return;

  const grouped = getFontsByCategory();
  const categories = ['All', ...grouped.map(g => g.category)];
  if (state.localFonts.length > 0) {
    categories.push('System Fonts');
  }
  if (!categories.includes(activeFontCategory)) {
    activeFontCategory = 'All';
  }

  container.innerHTML = '';
  for (const cat of categories) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.fontCat = cat;
    btn.className = `font-cat-pill${cat === activeFontCategory ? ' active' : ''}`;
    btn.textContent = FONT_CATEGORY_SHORT_LABELS[cat] || cat;
    btn.title = cat;
    btn.addEventListener('click', () => {
      activeFontCategory = cat;
      buildFontCategoryPills();
      buildFontPickerDropdown();
    });
    container.appendChild(btn);
  }
}

/**
 * Build and populate the curated + custom + system font picker list.
 */
function buildFontPickerDropdown() {
  const container = $('#font-list-inline');
  if (!container) return;

  buildFontCategoryPills();
  container.innerHTML = '';

  const grouped = getFontsByCategory();
  const fontGroups = grouped.map(g => ({
    label: g.category,
    fonts: g.fonts.map(f => ({
      name: f.family,
      value: f.cssValue,
      vibe: f.vibe || '',
      source: f.source,
    })),
  }));

  // Add Chrome Local Fonts group if loaded
  if (state.localFonts.length > 0) {
    fontGroups.push({
      label: 'System Fonts',
      fonts: state.localFonts.map(f => ({
        name: f.family,
        value: f.family,
        vibe: 'Local system font',
        source: 'local',
      })),
    });
  }

  const query = fontSearchQuery.trim().toLowerCase();
  const selectedEl = getSelected();
  const activeFamilyLow = selectedEl?.type === 'text'
    ? extractPrimaryFontFamily(selectedEl.fontFamily || 'Inter, sans-serif').toLowerCase()
    : '';

  let renderedCount = 0;

  for (const group of fontGroups) {
    if (!query && activeFontCategory !== 'All' && group.label !== activeFontCategory) {
      continue;
    }

    const matchingFonts = query
      ? group.fonts.filter(f =>
          f.name.toLowerCase().includes(query) ||
          f.vibe.toLowerCase().includes(query) ||
          group.label.toLowerCase().includes(query)
        )
      : group.fonts;

    if (matchingFonts.length === 0) continue;

    const header = document.createElement('div');
    header.className = 'px-2.5 pb-0.5 pt-2 text-[9.5px] font-bold uppercase tracking-wider text-gray-400 bg-gray-50/70 border-b border-gray-100 sticky top-0';
    header.textContent = group.label;
    container.appendChild(header);

    for (const font of matchingFonts) {
      const isSelected = activeFamilyLow && font.name.toLowerCase() === activeFamilyLow;
      const row = document.createElement('div');
      row.className = 'flex items-center group border-b border-gray-50 last:border-b-0';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.value = font.value;
      btn.dataset.family = font.name;
      btn.style.fontFamily = font.value;
      btn.title = font.vibe ? `${font.name} — ${font.vibe}` : font.name;
      btn.className = `font-item flex-1 min-w-0 px-2.5 py-1.5 text-left text-[17px] leading-snug hover:bg-gray-100 cursor-pointer flex items-center justify-between gap-2${isSelected ? ' font-picker-selected' : ''}`;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'truncate';
      nameSpan.textContent = font.name;
      btn.appendChild(nameSpan);

      const metaSpan = document.createElement('span');
      metaSpan.className = 'text-[9.5px] text-gray-400 font-sans font-medium flex-shrink-0 truncate max-w-[78px]';
      metaSpan.textContent = FONT_CATEGORY_SHORT_LABELS[group.label] || group.label;
      btn.appendChild(metaSpan);

      row.appendChild(btn);

      if (font.source === 'google-custom') {
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'remove-custom-font-btn px-2 py-1.5 text-xs text-gray-400 hover:text-red-600 hover:bg-red-50 flex-shrink-0';
        removeBtn.dataset.family = font.name;
        removeBtn.title = `Remove ${font.name}`;
        removeBtn.setAttribute('aria-label', `Remove ${font.name}`);
        removeBtn.textContent = '×';
        row.appendChild(removeBtn);
      }

      container.appendChild(row);
      renderedCount++;
    }
  }

  if (renderedCount === 0) {
    const empty = document.createElement('div');
    empty.className = 'px-3 py-6 text-center text-xs text-gray-400';
    empty.innerHTML = 'No matching fonts.<br>Try <strong>+ Add Google Font</strong> above!';
    container.appendChild(empty);
  }
}

/**
 * Open the "+ Add Google Font" modal.
 */
function openGoogleFontModal() {
  const modal = $('#google-font-modal');
  const input = $('#google-font-input');
  const errEl = $('#google-font-error');
  if (!modal) return;
  if (errEl) {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  }
  if (input) input.value = '';
  modal.classList.remove('hidden');
  setTimeout(() => input?.focus(), 50);
}

/**
 * Close the "+ Add Google Font" modal.
 */
function closeGoogleFontModal() {
  $('#google-font-modal')?.classList.add('hidden');
}

/**
 * Validate, install, and apply a custom Google Font from modal input.
 */
async function submitGoogleFontModal() {
  const input = $('#google-font-input');
  const submitBtn = $('#google-font-submit');
  const errEl = $('#google-font-error');
  if (!input || !submitBtn) return;

  const rawValue = input.value.trim();
  if (!rawValue) {
    if (errEl) {
      errEl.textContent = 'Enter a Google Font name or paste a fonts.google.com URL.';
      errEl.classList.remove('hidden');
    }
    return;
  }

  const origLabel = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = 'Checking…';
  if (errEl) errEl.classList.add('hidden');

  try {
    const result = await validateAndInstallGoogleFont(rawValue);
    if (!result.ok || !result.font) {
      if (errEl) {
        errEl.textContent = result.error || 'Could not load that Google Font.';
        errEl.classList.remove('hidden');
      }
      return;
    }

    // Clear search so user sees the newly added font immediately
    fontSearchQuery = '';
    const searchInput = $('#font-search-input');
    if (searchInput) searchInput.value = '';
    activeFontCategory = 'All';
    buildFontPickerDropdown();

    // Apply immediately if a text element is selected
    const selected = getSelected();
    if (selected?.type === 'text') {
      const weights = result.font.weights || [400];
      const currentW = normalizeFontWeight(selected.fontWeight);
      const nextWeight = weights.includes(currentW) ? currentW : (result.font.defaultWeight || weights[0]);
      modifyElement(selected.id, { fontFamily: result.font.cssValue, fontWeight: nextWeight });
      await applyLoadedFontMetrics(selected.id, result.font.cssValue, nextWeight, selected.fontStyle || 'normal');
    }

    closeGoogleFontModal();
    showToast(
      result.alreadyInstalled
        ? `"${result.font.family}" is already installed`
        : `Added "${result.font.family}" to My Google Fonts`,
      'success'
    );
    setStatus(`Font "${result.font.family}" ready`);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = origLabel;
  }
}

/**
 * Ensure a chosen web font has loaded, then re-measure auto-sized text bounds
 * and re-render so canvas text boxes hug the actual webfont glyph metrics.
 */
async function applyLoadedFontMetrics(elementId, fontFamily, fontWeight = 400, fontStyle = 'normal') {
  try {
    await ensureFontLoaded(fontFamily, {
      weight: normalizeFontWeight(fontWeight),
      style: fontStyle === 'italic' ? 'italic' : 'normal',
    });
    const el = state.elements.find(item => item.id === elementId);
    if (!el || el.type !== 'text') return;
    if (getTextSizingMode(el) === 'auto' && !el.autoScale) {
      const bounds = computeAutoSizedTextBounds(el, el);
      state.elements = updateElement(state.elements, elementId, bounds);
    }
    state.renderer.clearCache(elementId);
    render();
    if (state.selectedIds[0] === elementId) {
      updatePropertiesPanel();
    }
    if (state.editingTextId === elementId) {
      const updated = state.elements.find(item => item.id === elementId);
      if (updated) syncInlineEditorLayout(updated);
    }
  } catch (err) {
    console.warn('[Fonts] Load wait failed:', err);
  }
}


/**
 * Update all font dropdowns with local fonts
 */
function updateFontDropdowns() {
  // Rebuild the font picker with system fonts included
  buildFontPickerDropdown();

  // Hide "Add System Fonts" button
  const btn = $('#add-system-fonts-btn');
  if (btn) btn.classList.add('hidden');
}

/**
 * Initialize local fonts UI - show button if API available, auto-load if previously enabled
 */
async function initLocalFonts() {
  const btn = $('#add-system-fonts-btn');
  if (!btn) return;

  if (!isLocalFontAccessAvailable()) {
    // API not available, keep button hidden
    return;
  }

  // Check if user previously enabled local fonts
  const wasEnabled = getBoolean(KEYS.LOCAL_FONTS_ENABLED, false);

  if (wasEnabled) {
    // Auto-load fonts (permission should be remembered)
    await loadLocalFonts();
  } else {
    // Show the button so user can opt-in
    btn.classList.remove('hidden');
  }
}

/**
 * Detect dither mode from elements
 * Uses first image element's dither setting, or 'auto' if none
 * @param {Array} elements - Array of label elements
 * @returns {string} Dither mode ('auto', 'none', 'threshold', 'floyd-steinberg', 'atkinson', 'ordered')
 */
function getDitherMode(elements) {
  for (const el of elements) {
    if (el.type === 'image' && el.dither) {
      return el.dither;
    }
  }
  return 'auto';
}

/**
 * Save current state to history (call before modifications)
 */
function saveHistory() {
  pushHistorySnapshot(cloneElementsForHistory(state.elements));
}

/**
 * Clone element state for undo/redo without serializing large image payloads.
 */
function cloneElementsForHistory(elements) {
  return elements.map(el => ({
    ...el,
    iconPaths: Array.isArray(el.iconPaths) ? [...el.iconPaths] : el.iconPaths,
    iconFilledPaths: Array.isArray(el.iconFilledPaths) ? [...el.iconFilledPaths] : el.iconFilledPaths,
    iconTags: Array.isArray(el.iconTags) ? [...el.iconTags] : el.iconTags,
    emojiTags: Array.isArray(el.emojiTags) ? [...el.emojiTags] : el.emojiTags,
  }));
}

/**
 * Push a prepared snapshot into undo history.
 */
function pushHistorySnapshot(snapshot) {
  // If we're not at the end of history, truncate future states
  if (state.historyIndex < state.history.length - 1) {
    state.history = state.history.slice(0, state.historyIndex + 1);
  }

  // Add new state
  state.history.push(cloneElementsForHistory(snapshot));

  // Limit history size
  if (state.history.length > HISTORY.MAX_SIZE) {
    state.history.shift();
  } else {
    state.historyIndex++;
  }

  updateUndoRedoButtons();
  scheduleAutoSave();
}

// =============================================================================
// AUTO-SAVE
// =============================================================================

let _autoSaveTimer = null;

/**
 * Schedule a debounced auto-save. Persists the current document to storage
 * after 2 seconds of inactivity, so changes survive page reloads.
 */
function scheduleAutoSave() {
  if (_autoSaveTimer) clearTimeout(_autoSaveTimer);
  _autoSaveTimer = setTimeout(() => {
    _autoSaveTimer = null;
    if (!state.currentDocId || state.elements.length === 0) return;
    try {
      const saved = persistCurrentLabel(state, { reason: 'manual', thumbnail: captureThumbnailDataURL() });
      setString(KEYS.LAST_ACTIVE_DOC, state.currentDocId);
      if (saved && !state.currentDesignName) {
        updateMobileLabelName();
      }
      renderSessionFilmstrip();
    } catch (e) {
      console.warn('[AutoSave] Failed:', e);
    }
  }, 2000);
}

// Track input values for change detection on blur
const _inputHistoryTracking = new WeakMap();

/**
 * Set up an input element to save history only if value changed
 * @param {string} selector - CSS selector for the input
 * @param {Function} getElementValue - Function to get the current element's value for comparison
 */
function trackInputForHistory(selector, getElementValue) {
  const el = $(selector);
  if (!el) return;

  el.addEventListener('focus', () => {
    if (!state.selectedIds[0]) return;
    // Store snapshot of current state when focus begins
    const snapshot = JSON.parse(JSON.stringify(state.elements));
    _inputHistoryTracking.set(el, { snapshot, elementId: state.selectedIds[0] });
  });

  el.addEventListener('blur', () => {
    const tracking = _inputHistoryTracking.get(el);
    if (!tracking) return;

    // Compare current state to snapshot - only save if different
    const currentState = JSON.stringify(state.elements);
    const snapshotState = JSON.stringify(tracking.snapshot);

    if (currentState !== snapshotState) {
      // Value changed - push the old state to history
      if (state.historyIndex < state.history.length - 1) {
        state.history = state.history.slice(0, state.historyIndex + 1);
      }
      state.history.push(tracking.snapshot);
      if (state.history.length > HISTORY.MAX_SIZE) {
        state.history.shift();
      } else {
        state.historyIndex++;
      }
      updateUndoRedoButtons();
    }

    _inputHistoryTracking.delete(el);
  });
}

/**
 * Undo last action
 */
function undo() {
  if (state.historyIndex < 0) return;

  // Save current state if we're at the end (so we can redo back to it)
  if (state.historyIndex === state.history.length - 1) {
    const current = cloneElementsForHistory(state.elements);
    state.history.push(current);
  }

  // Restore previous state
  state.elements = cloneElementsForHistory(state.history[state.historyIndex]);
  state.historyIndex--;

  // Clear selection if selected elements no longer exist
  state.selectedIds = state.selectedIds.filter(id =>
    state.elements.some(el => el.id === id)
  );

  state.renderer.clearCache();
  render();
  updatePropertiesPanel();
  updateToolbarState();
  updateUndoRedoButtons();
  detectTemplateFields();
  scheduleAutoSave();
  setStatus('Undo');
}

/**
 * Redo last undone action
 */
function redo() {
  if (state.historyIndex >= state.history.length - 2) return;

  state.historyIndex++;
  const nextState = state.history[state.historyIndex + 1];
  if (!nextState) return; // Safety check
  state.elements = cloneElementsForHistory(nextState);

  // Clear selection if selected elements no longer exist
  state.selectedIds = state.selectedIds.filter(id =>
    state.elements.some(el => el.id === id)
  );

  state.renderer.clearCache();
  render();
  updatePropertiesPanel();
  updateToolbarState();
  updateUndoRedoButtons();
  detectTemplateFields();
  scheduleAutoSave();
  setStatus('Redo');
}

/**
 * Update undo/redo button states
 */
function updateUndoRedoButtons() {
  const canUndo = state.historyIndex >= 0;
  const canRedo = state.historyIndex < state.history.length - 2;
  const undoBtn = $('#undo-btn');
  const redoBtn = $('#redo-btn');
  const railUndoBtn = $('#rail-undo-btn');
  const railRedoBtn = $('#rail-redo-btn');
  const mobileUndoBtn = $('#mobile-undo-btn');
  const mobileRedoBtn = $('#mobile-redo-btn');
  if (undoBtn) undoBtn.disabled = !canUndo;
  if (redoBtn) redoBtn.disabled = !canRedo;
  if (railUndoBtn) railUndoBtn.disabled = !canUndo;
  if (railRedoBtn) railRedoBtn.disabled = !canRedo;
  if (mobileUndoBtn) mobileUndoBtn.disabled = !canUndo;
  if (mobileRedoBtn) mobileRedoBtn.disabled = !canRedo;
}

/**
 * Reset history (call when loading a new design)
 */
function resetHistory() {
  state.history = [];
  state.historyIndex = -1;
  updateUndoRedoButtons();
}

/**
 * Show a toast notification
 * @param {string} message - Message to display
 * @param {string} type - 'success', 'error', 'info', or 'warning'
 * @param {number} duration - Duration in ms (default 2000)
 */
function showToast(message, type = 'info', duration = 2000) {
  const container = $('#toast-container');

  // Create toast element
  const toast = document.createElement('div');
  toast.className = 'px-4 py-2 rounded-lg shadow-lg text-sm font-medium transform transition-all duration-300 translate-y-2 opacity-0';

  // Set colors based on type
  switch (type) {
    case 'success':
      toast.classList.add('bg-green-600', 'text-white');
      break;
    case 'error':
      toast.classList.add('bg-red-600', 'text-white');
      break;
    case 'warning':
      toast.classList.add('bg-yellow-500', 'text-white');
      break;
    default:
      toast.classList.add('bg-gray-800', 'text-white');
  }

  toast.textContent = message;
  container.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });

  // Remove after duration
  setTimeout(() => {
    toast.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

/**
 * Print progress state
 */
let printProgressCancelled = false;

/**
 * Show print progress modal
 */
function showPrintProgress(title, total) {
  printProgressCancelled = false;
  const modal = $('#print-progress-modal');
  $('#progress-title').textContent = title;
  $('#progress-subtitle').textContent = 'Preparing...';
  $('#progress-bar').style.width = '0%';
  $('#progress-detail').textContent = `0 of ${total}`;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

/**
 * Update print progress
 */
function updatePrintProgress(current, total, sublabel = '') {
  const percent = Math.round((current / total) * 100);
  $('#progress-bar').style.width = `${percent}%`;
  $('#progress-detail').textContent = `${current} of ${total}`;
  $('#progress-subtitle').textContent = sublabel || `Printing label ${current}...`;
}

/**
 * Hide print progress modal
 */
function hidePrintProgress() {
  const modal = $('#print-progress-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

/**
 * Check if print was cancelled
 */
function isPrintCancelled() {
  return printProgressCancelled;
}

/**
 * Update connection status indicator
 */
function updateConnectionStatus(connected) {
  const dot = $('#status-dot');
  const dotStandalone = $('#status-dot-standalone');
  const printerInfoBtn = $('#printer-info-btn');
  const ditherPreviewBtn = $('#dither-preview-btn');
  const connectBtn = $('#connect-btn');
  const connType = $('#conn-type');
  const mobileDot = $('#mobile-status-dot');
  const mobileConnectBtn = $('#mobile-connect-btn');
  const mobileDisconnectBtn = $('#mobile-disconnect-btn');

  dot.classList.toggle('bg-green-500', connected);
  dot.classList.toggle('bg-gray-400', !connected);

  // Update mobile status dot
  if (mobileDot) {
    mobileDot.classList.toggle('bg-green-500', connected);
    mobileDot.classList.toggle('bg-gray-400', !connected);
  }

  // Hide/show desktop connect button and connection type selector
  if (connectBtn) {
    connectBtn.classList.toggle('hidden', connected);
  }
  if (connType) {
    connType.classList.toggle('hidden', connected);
    // On small screens conn-type is already hidden, so only toggle for larger screens
    if (!connected) {
      connType.classList.add('hidden', 'sm:block');
    }
  }

  // Hide/show mobile connect button
  if (mobileConnectBtn) {
    mobileConnectBtn.classList.toggle('hidden', connected);
  }
  if (mobileDisconnectBtn) {
    mobileDisconnectBtn.classList.toggle('hidden', !connected);
  }

  // Show/hide printer info button vs standalone dot
  if (connected) {
    printerInfoBtn.classList.remove('hidden');
    dotStandalone.classList.add('hidden');
    // When printer info button is visible, it has rounded-l-lg, so dither preview shouldn't
    ditherPreviewBtn.classList.remove('rounded-l-lg');
  } else {
    printerInfoBtn.classList.add('hidden');
    dotStandalone.classList.remove('hidden');
    // When printer info button is hidden, dither preview needs rounded-l-lg
    ditherPreviewBtn.classList.add('rounded-l-lg');
    // Hide popup if open
    $('#printer-info-popup').classList.add('hidden');
  }
}

// =============================================================================
// MEASUREMENT UNIT HELPERS (mm / in)
// =============================================================================
const MM_PER_INCH = 25.4;

/**
 * Format a millimeter measurement cleanly in inches (e.g., 50.8 -> 2", 40.6 -> 1.6", 19.05 -> 0.75").
 */
function formatInches(mm) {
  const inches = mm / MM_PER_INCH;
  return `${parseFloat(inches.toFixed(2))}"`;
}

/**
 * Convert a millimeter value to a numeric string suitable for an <input type="number"> in the active unit.
 */
function mmToDisplayInputValue(mm, unit = state.displayUnit) {
  if (!Number.isFinite(mm)) return '';
  if (unit === 'in') {
    return String(parseFloat((mm / MM_PER_INCH).toFixed(2)));
  }
  return String(Math.round(mm * 10) / 10);
}

/**
 * Parse a custom dimension input string in the active unit back to canonical millimeters.
 */
function parseCustomInputToMm(rawValue, unit = state.displayUnit) {
  const parsed = parseFloat(rawValue);
  if (!Number.isFinite(parsed)) return NaN;
  if (unit === 'in') {
    return Math.round(parsed * MM_PER_INCH * 10) / 10;
  }
  return Math.round(parsed * 10) / 10;
}

/**
 * Format a label's dimensions in either mm or inches.
 * @param {number} widthMm
 * @param {number} heightMm
 * @param {boolean} [round=false]
 * @param {'option'|'status'|'pill'|'badge'} [style='option']
 * @param {'mm'|'in'} [unit=state.displayUnit]
 */
function formatDimensionPair(widthMm, heightMm, round = false, style = 'option', unit = state.displayUnit) {
  if (unit === 'in') {
    const wIn = formatInches(widthMm);
    const hIn = formatInches(heightMm);
    if (round) {
      if (style === 'pill') return `${wIn} ○`;
      if (style === 'status') return `${wIn} round`;
      if (style === 'badge') return wIn;
      return `${wIn} Round`;
    }
    if (style === 'pill' || style === 'badge') return `${wIn}×${hIn}`;
    return `${wIn} × ${hIn}`;
  }

  // Metric (mm)
  if (round) {
    if (style === 'pill') return `${widthMm}mm ○`;
    if (style === 'status') return `${widthMm}mm round`;
    if (style === 'badge') return `${widthMm}mm`;
    return `${widthMm}mm Round`;
  }
  if (style === 'status') return `${widthMm} x ${heightMm} mm`;
  if (style === 'pill' || style === 'badge') return `${widthMm}×${heightMm}`;
  return `${widthMm}x${heightMm}mm`;
}

/**
 * Populate desktop & mobile custom size inputs from canonical mm values.
 */
function setCustomSizeInputsFromMm(widthMm, heightMm, isRound = false) {
  const wVal = mmToDisplayInputValue(widthMm);
  const hVal = mmToDisplayInputValue(isRound ? widthMm : heightMm);
  if ($('#custom-width')) $('#custom-width').value = wVal;
  if ($('#custom-height')) $('#custom-height').value = hVal;
  if ($('#custom-round')) $('#custom-round').checked = Boolean(isRound);
  if ($('#mobile-custom-width')) $('#mobile-custom-width').value = wVal;
  if ($('#mobile-custom-height')) $('#mobile-custom-height').value = hVal;
  if ($('#mobile-custom-round')) $('#mobile-custom-round').checked = Boolean(isRound);
}

/**
 * Sync custom size input min/max/step and unit suffix labels with state.displayUnit.
 */
function syncCustomSizeInputAttributes() {
  const isIn = state.displayUnit === 'in';
  const wMin = isIn ? '0.4' : String(LABEL.MIN_WIDTH);
  const wMax = isIn ? '11.8' : String(LABEL.MAX_WIDTH);
  const hMin = isIn ? '0.4' : String(LABEL.MIN_HEIGHT);
  const hMax = isIn ? '7.87' : String(LABEL.MAX_HEIGHT);
  const step = isIn ? '0.05' : '1';
  const unitText = isIn ? 'in' : 'mm';

  for (const id of ['#custom-width', '#mobile-custom-width']) {
    const el = $(id);
    if (!el) continue;
    el.min = wMin;
    el.max = wMax;
    el.step = step;
  }
  for (const id of ['#custom-height', '#mobile-custom-height']) {
    const el = $(id);
    if (!el) continue;
    el.min = hMin;
    el.max = hMax;
    el.step = step;
  }
  if ($('#custom-size-unit')) $('#custom-size-unit').textContent = unitText;
  if ($('#mobile-custom-size-unit')) $('#mobile-custom-size-unit').textContent = unitText;

  // Keep visible custom inputs synced to current canonical labelSize in the new unit
  setCustomSizeInputsFromMm(state.labelSize.width, state.labelSize.height, state.labelSize.round || false);
}

/**
 * Show/hide informational note when a label is taller than D50's 18mm (128-dot) printhead band.
 */
function updateD50PrintBandNote() {
  const note = $('#d50-print-band-note');
  if (!note) return;
  const labelHeightMm = state.labelSize.round ? state.labelSize.width : state.labelSize.height;
  const deviceName = state.transport?.getDeviceName?.() || '';
  const model = state.printSettings.printerModel;
  const isD50OrDefault = isD50Printer(deviceName, model) || (!deviceName && model === 'auto');
  const showNote = isD50OrDefault && labelHeightMm > 18;
  note.classList.toggle('hidden', !showNote);
}

/**
 * Refresh all unit toggle buttons and dimension displays across the app.
 */
function syncUnitToggleUI() {
  const unit = state.displayUnit;
  $$('.unit-toggle-btn').forEach(btn => {
    const isActive = btn.dataset.unit === unit;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });

  syncCustomSizeInputAttributes();

  const deviceName = state.transport?.getDeviceName?.() || '';
  const model = state.printSettings.printerModel || 'auto';
  const lastPrinter = (model === 'auto' && !deviceName) ? getString(KEYS.LAST_PRINTER, '') : deviceName;
  updateLabelSizeDropdown(lastPrinter, model);
  updatePrintSize();
  renderSessionFilmstrip();
}

/**
 * Switch display measurement unit ('mm' | 'in') and persist to storage.
 */
function setDisplayUnit(unit) {
  const nextUnit = unit === 'in' ? 'in' : 'mm';
  if (state.displayUnit === nextUnit) return;
  state.displayUnit = nextUnit;
  setString(KEYS.DISPLAY_UNIT, nextUnit);
  syncUnitToggleUI();
}

/**
 * Update printer info UI with current data
 */
function updatePrinterInfoUI(deviceName, printerModel) {
  const effectiveModel = printerModel || state.printSettings.printerModel;
  const deviceInfo = getDeviceInfo(deviceName, effectiveModel);
  const isDSeries = isDSeriesPrinter(deviceName, effectiveModel);
  const isP12 = isP12Printer(deviceName, effectiveModel);
  const width = getPrinterWidthBytes(deviceName, effectiveModel);

  // Update device info
  $('#pi-device-name').textContent = deviceName || '--';
  $('#pi-model').textContent = getMatchedPattern(deviceName) || effectiveModel || 'Unknown';
  // P12 uses M-series protocol but prints rotated like D-series
  $('#pi-protocol').textContent = isP12 ? 'P12 (rotated, M-series)' : isDSeries ? `D-series (rotated, ${deviceInfo.dpi} DPI)` : 'M-series (ESC/POS)';
  $('#pi-width').textContent = isDSeries
    ? (deviceInfo.maxPrintheadDots ? `${deviceInfo.maxPrintheadDots} dots (18mm @ ${deviceInfo.dpi} DPI)` : 'Variable')
    : `${width * 8}px (${Math.round(width * 8 / 8)}mm)`;

  // Update summary in button
  const battery = state.transport?.printerInfo?.battery;
  const summaryParts = [];
  if (getMatchedPattern(deviceName)) {
    summaryParts.push(getMatchedPattern(deviceName));
  }
  if (battery !== null && battery !== undefined) {
    summaryParts.push(`${battery}%`);
  }
  $('#printer-info-summary').textContent = summaryParts.length ? summaryParts.join(' | ') : deviceName?.substring(0, 8) || '--';
}

/**
 * Update the desktop and mobile label name displays
 */
function updateMobileLabelName() {
  let displayName = state.currentDesignName;
  if (!displayName) {
    const firstText = state.elements.find(el => el.type === 'text' && el.text?.trim());
    displayName = firstText ? firstText.text.trim().slice(0, 32) : 'Untitled Label';
  }
  const mobileLabelName = $('#mobile-label-name');
  if (mobileLabelName) {
    mobileLabelName.textContent = displayName;
  }
  const desktopTitleInput = $('#editor-doc-title');
  if (desktopTitleInput && document.activeElement !== desktopTitleInput) {
    desktopTitleInput.value = displayName;
  }
}

/**
 * Update printer info popup with live data from printer queries
 */
function updatePrinterInfoFromQuery(field, value, allInfo) {
  switch (field) {
    case 'battery':
      $('#pi-battery-text').textContent = value !== null ? `${value}%` : '--';
      // Update icon color based on level
      const icon = $('#pi-battery-icon');
      if (value !== null) {
        if (value <= 10) icon.classList.replace('text-gray-400', 'text-red-500');
        else if (value <= 30) icon.classList.replace('text-gray-400', 'text-yellow-500');
        else icon.classList.replace('text-gray-400', 'text-green-500');
      }
      // Update summary
      const deviceName = state.transport?.getDeviceName?.() || '';
      updatePrinterInfoUI(deviceName, state.printSettings.printerModel);
      break;
    case 'paper':
      // Use icon prefix for accessibility (not just color)
      $('#pi-paper').textContent = value === 'ok' ? '✓ OK' : (value === 'out' ? '⚠ Out!' : '--');
      if (value === 'out') {
        $('#pi-paper').classList.add('text-red-600', 'font-semibold');
      } else {
        $('#pi-paper').classList.remove('text-red-600', 'font-semibold');
      }
      break;
    case 'firmware':
      $('#pi-firmware').textContent = value || '--';
      break;
    case 'serial':
      $('#pi-serial').textContent = value || '--';
      break;
    case 'label': {
      const labelNames = { 0: 'None/Continuous', 2: 'Label', 3: 'Gap/Die-cut' };
      $('#pi-label').textContent = labelNames[value] ?? `Type ${value}`;
      break;
    }
    case 'cover':
      $('#pi-cover').textContent = value || '--';
      break;
    case 'version':
      $('#pi-version').textContent = value || '--';
      break;
    case 'mac':
      $('#pi-mac').textContent = value || '--';
      break;
    case 'power':
      $('#pi-power').textContent = value !== null ? `${value}` : '--';
      break;
    case 'print':
      if (value === -1) {
        const errMsg = 'Print failed on printer (check paper, cover, or printer status)';
        state.lastPrintFailed = true;
        state.lastPrintError = errMsg;
        setStatus(errMsg);
        showError(errMsg, ErrorLevel.ERROR);
      }
      break;
  }
}

/**
 * Update label size dropdown options based on connected printer type
 * @param {string} deviceName - BLE device name (optional)
 * @param {string} model - Printer model override (optional)
 */
function updateLabelSizeDropdown(deviceName = '', model = 'auto') {
  const select = $('#label-size');
  const currentValue = select.value;
  const currentSize = state.labelSize;

  // Determine printer type and appropriate sizes
  const isTape = isTapePrinter(deviceName, model);
  const isDSeries = isDSeriesPrinter(deviceName, model);
  const isPM241 = isPM241Printer(deviceName, model);

  // Show/hide tape width selector
  updateTapeWidthVisibility(isTape);

  let rectSizes, roundSizes, defaultKey;
  if (isTape) {
    // Tape printers (P12/A30) - filter by selected tape width
    rectSizes = Object.fromEntries(
      Object.entries(TAPE_LABEL_SIZES).filter(([key, size]) => size.tapeWidth === state.tapeWidth)
    );
    roundSizes = {}; // No round labels for tape printers
    defaultKey = `40x${state.tapeWidth}`;
  } else if (isDSeries) {
    // D-series uses fixed narrow label sizes
    rectSizes = D_SERIES_LABEL_SIZES;
    roundSizes = D_SERIES_ROUND_LABELS;
    defaultKey = '44x16';
  } else if (isPM241) {
    // PM-241 shipping label sizes (4-inch width)
    rectSizes = PM241_LABEL_SIZES;
    roundSizes = {}; // No round labels for shipping printer
    defaultKey = '102x152'; // 4x6" default
  } else {
    // Default to D-series (D50) — primary printer type
    rectSizes = D_SERIES_LABEL_SIZES;
    roundSizes = D_SERIES_ROUND_LABELS;
    defaultKey = '44x16';
  }

  LABEL_SIZES = { ...rectSizes, ...roundSizes };

  // Clear existing options (except custom)
  while (select.options.length > 0) {
    select.remove(0);
  }

  // Add rectangular label options
  for (const [key, size] of Object.entries(rectSizes)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = formatDimensionPair(size.width, size.height, false, 'option');
    select.appendChild(option);
  }

  // Add separator and round label options if available
  if (Object.keys(roundSizes).length > 0) {
    const separator = document.createElement('option');
    separator.disabled = true;
    separator.textContent = '── Round Labels ──';
    select.appendChild(separator);

    for (const [key, size] of Object.entries(roundSizes)) {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = formatDimensionPair(size.width, size.height, true, 'option');
      select.appendChild(option);
    }
  }

  // Add saved custom sizes from storage
  const savedCustomSizes = getJSON(KEYS.CUSTOM_LABEL_SIZES, []);
  if (savedCustomSizes.length > 0) {
    const savedSeparator = document.createElement('option');
    savedSeparator.disabled = true;
    savedSeparator.textContent = '── Saved Sizes ──';
    select.appendChild(savedSeparator);

    for (const saved of savedCustomSizes) {
      const option = document.createElement('option');
      option.value = `saved_${saved.name}`;
      const dims = formatDimensionPair(saved.width, saved.height, Boolean(saved.round), 'option');
      option.textContent = `\u2605 ${saved.name} (${dims})`;
      select.appendChild(option);
    }
  }

  // Add custom option
  const customOption = document.createElement('option');
  customOption.value = 'custom';
  customOption.textContent = 'Custom...';
  select.appendChild(customOption);

  // Add multi-label option
  const multiLabelOption = document.createElement('option');
  multiLabelOption.value = 'multi-label';
  multiLabelOption.textContent = 'Multi-Label Roll...';
  select.appendChild(multiLabelOption);

  // Try to restore current size or pick a sensible default
  const currentKey = currentSize.round
    ? `${currentSize.width}mm Round`
    : `${currentSize.width}x${currentSize.height}`;
  if (currentValue === 'multi-label') {
    // Keep multi-label mode if already in it
    select.value = 'multi-label';
  } else if (currentValue && currentValue.startsWith('saved_')) {
    // Restore saved custom size selection if it still exists
    const savedExists = [...select.options].some(o => o.value === currentValue);
    if (savedExists) {
      select.value = currentValue;
      $('#custom-size').classList.add('hidden');
    } else {
      select.value = defaultKey;
      state.labelSize = { ...LABEL_SIZES[defaultKey] };
      state.renderer.setDimensions(state.labelSize.width, state.labelSize.height, state.zoom, state.labelSize.round || false);
      state.renderer.clearCache();
      updatePrintSize();
      zoomToFitIfNeeded();
      render();
      $('#custom-size').classList.add('hidden');
    }
  } else if (LABEL_SIZES[currentKey]) {
    select.value = currentKey;
    $('#custom-size').classList.add('hidden');
  } else if (currentValue === 'custom') {
    select.value = 'custom';
    $('#custom-size').classList.remove('hidden');
  } else {
    // Pick default based on printer type
    select.value = defaultKey;
    state.labelSize = { ...LABEL_SIZES[defaultKey] };
    state.renderer.setDimensions(state.labelSize.width, state.labelSize.height, state.zoom, state.labelSize.round || false);
    state.renderer.clearCache();
    updatePrintSize();
    // Auto zoom-to-fit if label is too large at 100% zoom
    zoomToFitIfNeeded();
    render();
    $('#custom-size').classList.add('hidden');
  }

  // Also update mobile dropdown
  updateMobileLabelSizeDropdown(deviceName, model);
}

/**
 * Update mobile label size dropdown to match desktop
 * @param {string} deviceName - BLE device name (optional)
 * @param {string} model - Printer model override (optional)
 */
function updateMobileLabelSizeDropdown(deviceName = '', model = 'auto') {
  const mobileSelect = $('#mobile-label-size');
  const desktopSelect = $('#label-size');
  if (!mobileSelect) return;

  // Determine printer type and appropriate sizes
  const isTape = isTapePrinter(deviceName, model);
  const isDSeries = isDSeriesPrinter(deviceName, model);
  const isPM241 = isPM241Printer(deviceName, model);

  let rectSizes, roundSizes;
  if (isTape) {
    // Tape printers - filter by selected tape width
    rectSizes = Object.fromEntries(
      Object.entries(TAPE_LABEL_SIZES).filter(([key, size]) => size.tapeWidth === state.tapeWidth)
    );
    roundSizes = {};
  } else if (isDSeries) {
    rectSizes = D_SERIES_LABEL_SIZES;
    roundSizes = D_SERIES_ROUND_LABELS;
  } else if (isPM241) {
    rectSizes = PM241_LABEL_SIZES;
    roundSizes = {};
  } else {
    // Default to D-series (D50) — primary printer type
    rectSizes = D_SERIES_LABEL_SIZES;
    roundSizes = D_SERIES_ROUND_LABELS;
  }

  // Clear and rebuild mobile dropdown
  while (mobileSelect.options.length > 0) {
    mobileSelect.remove(0);
  }

  // Add rectangular labels
  for (const [key, size] of Object.entries(rectSizes)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = formatDimensionPair(size.width, size.height, false, 'option');
    mobileSelect.appendChild(option);
  }

  // Add round labels
  if (Object.keys(roundSizes).length > 0) {
    const separator = document.createElement('option');
    separator.disabled = true;
    separator.textContent = '── Round ──';
    mobileSelect.appendChild(separator);

    for (const [key, size] of Object.entries(roundSizes)) {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = formatDimensionPair(size.width, size.height, true, 'option');
      mobileSelect.appendChild(option);
    }
  }

  // Add saved custom sizes from storage
  const savedCustomSizes = getJSON(KEYS.CUSTOM_LABEL_SIZES, []);
  if (savedCustomSizes.length > 0) {
    const savedSeparator = document.createElement('option');
    savedSeparator.disabled = true;
    savedSeparator.textContent = '── Saved Sizes ──';
    mobileSelect.appendChild(savedSeparator);

    for (const saved of savedCustomSizes) {
      const option = document.createElement('option');
      option.value = `saved_${saved.name}`;
      const dims = formatDimensionPair(saved.width, saved.height, Boolean(saved.round), 'option');
      option.textContent = `\u2605 ${saved.name} (${dims})`;
      mobileSelect.appendChild(option);
    }
  }

  // Add custom option
  const customOption = document.createElement('option');
  customOption.value = 'custom';
  customOption.textContent = 'Custom...';
  mobileSelect.appendChild(customOption);

  // Add multi-label option
  const multiLabelOption = document.createElement('option');
  multiLabelOption.value = 'multi-label';
  multiLabelOption.textContent = 'Multi-Label...';
  mobileSelect.appendChild(multiLabelOption);

  // Sync with desktop selection
  mobileSelect.value = desktopSelect.value;
}

/**
 * Check if the currently connected printer is a continuous tape printer (P12/A30)
 * @returns {boolean} True if tape printer is connected
 */
function isContinuousTapePrinter() {
  const deviceName = state.transport?.getDeviceName?.() || '';
  const printerModel = state.printSettings.printerModel;
  return isTapePrinter(deviceName, printerModel);
}

/**
 * Show or hide the label length adjust buttons based on printer type
 * Only shown for tape printers (P12/A30)
 */
function updateLengthAdjustButtons() {
  const show = isContinuousTapePrinter();
  $('#label-length-adjust')?.classList.toggle('hidden', !show);
  $('#mobile-label-length-adjust')?.classList.toggle('hidden', !show);
}

/**
 * Show or hide the tape width selector based on printer type
 * @param {boolean} show - Whether to show the tape width selector
 */
function updateTapeWidthVisibility(show) {
  $('#tape-width-selector')?.classList.toggle('hidden', !show);
  $('#mobile-tape-width-selector')?.classList.toggle('hidden', !show);
}

/**
 * Handle tape width change from dropdown
 * @param {number} width - New tape width in mm
 */
function setTapeWidth(width) {
  state.tapeWidth = width;

  // Sync both dropdowns
  const desktopSelect = $('#tape-width');
  const mobileSelect = $('#mobile-tape-width');
  if (desktopSelect) desktopSelect.value = width;
  if (mobileSelect) mobileSelect.value = width;

  // Save tape width preference for this device
  saveTapeWidthForDevice();

  // Refresh label size options to match new tape width
  const deviceName = state.transport?.getDeviceName?.() || '';
  const printerModel = state.printSettings.printerModel;
  updateLabelSizeDropdown(deviceName, printerModel);
}

/**
 * Save tape width preference for the current device
 */
function saveTapeWidthForDevice() {
  const deviceName = state.transport?.getDeviceName?.();
  if (!deviceName) return;

  const mapping = getJSON(KEYS.DEVICE_MAPPING, {});

  if (!mapping[deviceName]) {
    mapping[deviceName] = {};
  }
  mapping[deviceName].tapeWidth = state.tapeWidth;

  setJSON(KEYS.DEVICE_MAPPING, mapping);
}

/**
 * Load tape width preference for a device
 * @param {string} deviceName - Device name
 * @returns {number} Tape width in mm (default 12)
 */
function loadTapeWidthForDevice(deviceName) {
  const mapping = getJSON(KEYS.DEVICE_MAPPING, {});
  return mapping[deviceName]?.tapeWidth || 12;
}

/**
 * Adjust the label length by a delta (for P12 continuous tape)
 * @param {number} delta - Amount to adjust in mm (positive or negative)
 */
function adjustLabelLength(delta) {
  const currentWidth = state.labelSize.width;
  const newWidth = Math.max(10, Math.min(100, currentWidth + delta));

  if (newWidth !== currentWidth) {
    // Update to custom size
    state.labelSize = { width: newWidth, height: 12 };
    $('#label-size').value = 'custom';
    $('#custom-size').classList.remove('hidden');
    $('#custom-width').value = newWidth;
    $('#custom-height').value = 12;

    // Update canvas
    state.renderer.setDimensions(newWidth, 12, state.zoom, false);
    state.renderer.clearCache();
    render();
    updatePrintSize();

    // Sync mobile
    $('#mobile-label-size').value = 'custom';
    $('#mobile-custom-size')?.classList.remove('hidden');
    $('#mobile-custom-width').value = newWidth;
    $('#mobile-custom-height').value = 12;
  }
}

/**
 * Sync the inline D50 length pills (top bar + empty-state quick size buttons)
 * with the current label size.
 */
function syncD50LengthPills() {
  const { width, height, round } = state.labelSize;
  const currentKey = round ? `${width}mm Round` : `${width}x${height}`;
  const presetKeys = new Set(['44x16', '60x16', '80x16', '100x16']);
  const activeKey = presetKeys.has(currentKey) ? currentKey : 'custom';

  $$('#d50-length-pills .d50-len-pill').forEach(btn => {
    const key = btn.dataset.size;
    btn.classList.toggle('active', key === activeKey);
    if (key && key !== 'custom' && D_SERIES_LABEL_SIZES[key]) {
      const s = D_SERIES_LABEL_SIZES[key];
      btn.textContent = formatDimensionPair(s.width, s.height, false, 'pill');
    }
  });

  const customPill = $('#d50-len-custom');
  if (customPill) {
    customPill.textContent = activeKey === 'custom'
      ? formatDimensionPair(width, height, Boolean(round), 'pill')
      : 'Custom…';
  }

  $$('.quick-size-btn').forEach(btn => {
    const key = btn.dataset.size;
    if (key && D_SERIES_LABEL_SIZES[key]) {
      const s = D_SERIES_LABEL_SIZES[key];
      btn.textContent = formatDimensionPair(s.width, s.height, false, 'pill');
    }
    const isMatch = key === currentKey;
    btn.classList.toggle('border-blue-500', isMatch);
    btn.classList.toggle('bg-blue-50', isMatch);
    btn.classList.toggle('text-blue-700', isMatch);
  });
}

/**
 * Update print size display
 */
function updatePrintSize() {
  const { width, height, round } = state.labelSize;
  $('#print-size').textContent = formatDimensionPair(width, height, Boolean(round), 'status');
  syncD50LengthPills();
  updateD50PrintBandNote();
}

let zoomRafId = null;

/**
 * Update zoom level display and re-render at new resolution
 */
function updateZoom() {
  $('#zoom-level').textContent = `${Math.round(state.zoom * 100)}%`;
  // Set zoom on renderer for high-resolution rendering (prevents pixelation)
  state.renderer.setZoom(state.zoom);
  render();
  if (state.editingTextId) {
    const editingEl = state.elements.find(el => el.id === state.editingTextId);
    if (editingEl) syncInlineEditorLayout(editingEl);
  }
}

/**
 * RAF-throttled zoom render for smooth trackpad pinch-to-zoom
 */
function scheduleZoomRender() {
  $('#zoom-level').textContent = `${Math.round(state.zoom * 100)}%`;
  if (zoomRafId !== null) return;
  zoomRafId = requestAnimationFrame(() => {
    zoomRafId = null;
    state.renderer.setZoom(state.zoom);
    render();
    if (state.editingTextId) {
      const editingEl = state.elements.find(el => el.id === state.editingTextId);
      if (editingEl) syncInlineEditorLayout(editingEl);
    }
  });
}

/**
 * Zoom in
 */
function zoomIn() {
  state.zoom = Math.min(state.zoom + ZOOM.STEP, ZOOM.MAX);
  updateZoom();
}

/**
 * Zoom out
 */
function zoomOut() {
  state.zoom = Math.max(state.zoom - ZOOM.STEP, ZOOM.MIN);
  updateZoom();
}

/**
 * Reset zoom to 100%
 */
function zoomReset() {
  state.zoom = 1;
  updateZoom();
  resetPanOffset();
}

/**
 * Smart fit-to-workspace zoom so small labels (e.g. 44x16mm) scale up comfortably
 * and large labels scale down cleanly within #canvas-workspace.
 */
function fitCanvasToWorkspace(options = {}) {
  const { maxZoom = ZOOM.MAX } = options;
  const canvasArea = $('#canvas-workspace') || $('#canvas-container')?.parentElement;
  if (!canvasArea) return;

  const padding = 48; // px padding on each side
  const availableWidth = Math.max(100, canvasArea.clientWidth - padding * 2);
  const availableHeight = Math.max(100, canvasArea.clientHeight - padding * 2);

  const dims = state.renderer.getDimensions();
  if (!dims.width || !dims.height) return;

  // Target ~80% of available workspace so label + selection handles breathe cleanly
  const zoomX = (availableWidth * 0.8) / dims.width;
  const zoomY = (availableHeight * 0.8) / dims.height;
  let fitZoom = Math.min(zoomX, zoomY);

  // Snap to ZOOM.STEP for clean parity with zoom buttons
  fitZoom = Math.round(fitZoom / ZOOM.STEP) * ZOOM.STEP;
  fitZoom = clamp(fitZoom, ZOOM.MIN, Math.min(ZOOM.MAX, maxZoom));

  state.zoom = fitZoom;
  updateZoom();
  resetPanOffset();
}

/**
 * Zoom to fit label within visible canvas area
 * Calculates optimal zoom level so the entire label is visible
 */
function zoomToFit() {
  fitCanvasToWorkspace();
}

/**
 * Zoom to fit only if current label doesn't fit at 100% zoom
 * Preserves zoom if label already fits, adjusts if too large
 */
function zoomToFitIfNeeded() {
  // Get the canvas area container (parent of canvas-container)
  const canvasArea = $('#canvas-container')?.parentElement;
  if (!canvasArea) return;

  // Get available space (with some padding)
  const padding = 48;
  const availableWidth = canvasArea.clientWidth - padding * 2;
  const availableHeight = canvasArea.clientHeight - padding * 2;

  // Get label dimensions in pixels
  const dims = state.renderer.getDimensions();
  if (!dims.width || !dims.height) return;

  // Check if label fits at 100% zoom
  const fitsAt100 = dims.width <= availableWidth && dims.height <= availableHeight;

  if (fitsAt100) {
    // Label fits at 100%, reset to default zoom
    state.zoom = 1;
    updateZoom();
    resetPanOffset();
  } else {
    // Label too large, zoom to fit
    zoomToFit();
  }
}

/**
 * Render the canvas
 */
function render() {
  // In print preview mode, evaluate expressions so users see actual values
  const elementsToRender = state.ditherPreview
    ? evaluateExpressions(state.elements)
    : state.elements;
  state.renderer.renderAll(elementsToRender, state.selectedIds, state.alignmentGuides);
}

/**
 * Detect template fields from current elements
 */
function detectTemplateFields() {
  const previousFields = [...state.templateFields];
  state.templateFields = extractFields(state.elements);

  // If fields changed significantly, clear template data
  const fieldsChanged = previousFields.length !== state.templateFields.length ||
    !previousFields.every(f => state.templateFields.includes(f));

  if (fieldsChanged && state.templateData.length > 0) {
    // Fields changed - keep data but user may need to re-map
    console.log('Template fields changed:', state.templateFields);
  }

  updateTemplateIndicator();
}

/**
 * Update template mode indicator in UI
 */
function updateTemplateIndicator() {
  const fieldCount = $('#template-field-count');
  const fieldTags = $('#template-field-tags');
  const dataCount = $('#template-data-count');
  const printCount = $('#template-print-count');
  const toolbarBtn = $('#template-toolbar-btn');
  const toolbarDivider = $('#template-toolbar-divider');
  const toolbarLabel = $('#template-toolbar-label');
  const templatePanel = $('#template-panel');

  const hasFields = state.templateFields.length > 0;

  if (hasFields) {
    fieldCount.textContent = state.templateFields.length;

    // Show field tags
    fieldTags.innerHTML = state.templateFields.map(f =>
      `<span class="px-2 py-1 bg-purple-100 text-purple-700 rounded-full font-medium">{{${escapeHtml(f)}}}</span>`
    ).join('');

    // Show toolbar button
    toolbarBtn.classList.remove('hidden');
    toolbarDivider.classList.remove('hidden');

    // Update toolbar label with record count
    if (state.templateData.length > 0) {
      toolbarLabel.textContent = `Template (${state.templateData.length})`;
    } else {
      toolbarLabel.textContent = 'Template';
    }
  } else {
    fieldTags.innerHTML = '<span class="text-purple-400 italic">None</span>';

    // Hide toolbar button and template panel
    toolbarBtn.classList.add('hidden');
    toolbarDivider.classList.add('hidden');
    templatePanel.classList.add('hidden');
  }

  // Update data count
  dataCount.textContent = state.templateData.length;
  printCount.textContent = state.templateData.length;

  // Update mobile template UI
  const mobileStatus = $('#mobile-template-status');
  const mobileFields = $('#mobile-template-fields');
  const mobileFieldTags = $('#mobile-template-field-tags');
  const mobileDataCount = $('#mobile-template-data-count');
  const mobilePrintCount = $('#mobile-template-print-count');

  if (mobileStatus) {
    if (hasFields) {
      mobileStatus.textContent = `${state.templateFields.length} field${state.templateFields.length > 1 ? 's' : ''}`;
      mobileStatus.classList.remove('hidden');
      mobileFields?.classList.remove('hidden');
      if (mobileFieldTags) {
        mobileFieldTags.innerHTML = state.templateFields.map(f =>
          `<span class="px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full text-xs font-medium">{{${escapeHtml(f)}}}</span>`
        ).join('');
      }
    } else {
      mobileStatus.classList.add('hidden');
      mobileFields?.classList.add('hidden');
    }
  }
  if (mobileDataCount) mobileDataCount.textContent = state.templateData.length;
  if (mobilePrintCount) mobilePrintCount.textContent = state.templateData.length;

  // Update field dropdowns for insert field buttons
  updateFieldDropdowns();
}

/**
 * Toggle template panel visibility
 */
function toggleTemplatePanel() {
  const templatePanel = $('#template-panel');
  templatePanel.classList.toggle('hidden');
}

/**
 * Escape HTML for safe insertion
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Update field dropdowns for insert field buttons
 */
function updateFieldDropdowns() {
  const types = ['text', 'barcode', 'qr'];

  for (const type of types) {
    const fieldList = $(`#field-list-${type}`);
    if (!fieldList) continue;

    if (state.templateFields.length > 0) {
      fieldList.innerHTML = state.templateFields.map(f =>
        `<button class="field-option w-full text-left px-3 py-1.5 text-sm hover:bg-purple-50 text-gray-700" data-field="${escapeHtml(f)}" data-type="${type}">{{${escapeHtml(f)}}}</button>`
      ).join('');
    } else {
      fieldList.innerHTML = '<div class="px-3 py-2 text-xs text-gray-400 italic">No fields yet</div>';
    }
  }
}

/**
 * Insert a field placeholder into an input
 */
function insertFieldIntoInput(type, fieldName) {
  let inputEl;
  let propKey;

  switch (type) {
    case 'text':
      inputEl = $('#prop-text-content');
      propKey = 'text';
      break;
    case 'barcode':
      inputEl = $('#prop-barcode-data');
      propKey = 'barcodeData';
      break;
    case 'qr':
      inputEl = $('#prop-qr-data');
      propKey = 'qrData';
      break;
  }

  if (!inputEl) return;

  const fieldPlaceholder = `{{${fieldName}}}`;
  const start = inputEl.selectionStart || 0;
  const end = inputEl.selectionEnd || 0;
  const value = inputEl.value;

  // Insert at cursor position
  const newValue = value.substring(0, start) + fieldPlaceholder + value.substring(end);
  inputEl.value = newValue;

  // Update the element
  const element = getSelected();
  if (element) {
    modifyElement(element.id, { [propKey]: newValue });
  }

  // Move cursor after inserted field
  const newCursorPos = start + fieldPlaceholder.length;
  inputEl.setSelectionRange(newCursorPos, newCursorPos);
  inputEl.focus();

  // Close dropdown
  $(`#field-dropdown-${type}`).classList.add('hidden');
}

/**
 * Create a new field and insert it
 */
function createAndInsertField(type, fieldName) {
  if (!fieldName.trim()) return;

  // Clean field name (remove invalid characters)
  const cleanName = fieldName.trim().replace(/[{}]/g, '');
  if (!cleanName) return;

  insertFieldIntoInput(type, cleanName);
}

/**
 * Toggle field dropdown visibility
 */
function toggleFieldDropdown(type) {
  const dropdown = $(`#field-dropdown-${type}`);
  const isHidden = dropdown.classList.contains('hidden');

  // Close all dropdowns first
  $$('[id^="field-dropdown-"]').forEach(d => d.classList.add('hidden'));

  if (isHidden) {
    dropdown.classList.remove('hidden');
    // Focus the new field input
    $(`#new-field-${type}`).value = '';
    $(`#new-field-${type}`).focus();
  }
}

/**
 * Add a template data record
 */
function addTemplateRecord(record = null) {
  if (!record) {
    record = createEmptyRecord(state.templateFields);
  }
  state.templateData.push(record);
  state.selectedRecords.push(state.templateData.length - 1);
  updateTemplateDataTable();
}

/**
 * Update a template data record
 */
function updateTemplateRecord(index, field, value) {
  if (index >= 0 && index < state.templateData.length) {
    state.templateData[index][field] = value;
  }
}

/**
 * Delete a template data record
 */
function deleteTemplateRecord(index) {
  if (index >= 0 && index < state.templateData.length) {
    state.templateData.splice(index, 1);
    // Update selected records indices
    state.selectedRecords = state.selectedRecords
      .filter(i => i !== index)
      .map(i => i > index ? i - 1 : i);
    updateTemplateDataTable();
  }
}

/**
 * Clear all template data
 */
function clearTemplateData() {
  state.templateData = [];
  state.selectedRecords = [];
  updateTemplateDataTable();
}

/**
 * Toggle record selection for printing
 */
function toggleRecordSelection(index) {
  const idx = state.selectedRecords.indexOf(index);
  if (idx >= 0) {
    state.selectedRecords.splice(idx, 1);
  } else {
    state.selectedRecords.push(index);
    state.selectedRecords.sort((a, b) => a - b);
  }
  updateTemplateDataTable();
}

/**
 * Select all records for printing
 */
function selectAllRecords() {
  state.selectedRecords = state.templateData.map((_, i) => i);
  updateTemplateDataTable();
}

/**
 * Deselect all records
 */
function deselectAllRecords() {
  state.selectedRecords = [];
  updateTemplateDataTable();
}

/**
 * Update the template data table in the dialog
 */
function updateTemplateDataTable() {
  const tableBody = $('#template-data-body');
  const emptyState = $('#template-data-empty');
  const tableHeader = $('#template-data-header');
  const recordCount = $('#template-record-count');

  if (state.templateData.length === 0) {
    emptyState.classList.remove('hidden');
    tableHeader.classList.add('hidden');
    tableBody.innerHTML = '';
    recordCount.textContent = '0 records';
    updateTemplateIndicator();
    return;
  }

  emptyState.classList.add('hidden');
  tableHeader.classList.remove('hidden');

  // Build header
  tableHeader.innerHTML = `
    <th class="px-2 py-1 text-left text-xs font-medium text-gray-500 w-8">
      <input type="checkbox" id="template-select-all" class="rounded"
        ${state.selectedRecords.length === state.templateData.length ? 'checked' : ''}>
    </th>
    <th class="px-2 py-1 text-left text-xs font-medium text-gray-500 w-8">#</th>
    ${state.templateFields.map(f => `
      <th class="px-2 py-1 text-left text-xs font-medium text-gray-500">${escapeHtml(f)}</th>
    `).join('')}
    <th class="px-2 py-1 text-right text-xs font-medium text-gray-500 w-16">Actions</th>
  `;

  // Build rows
  tableBody.innerHTML = state.templateData.map((record, idx) => `
    <tr class="border-t border-gray-100 hover:bg-gray-50" data-index="${idx}">
      <td class="px-2 py-1">
        <input type="checkbox" class="template-row-select rounded"
          data-index="${idx}" ${state.selectedRecords.includes(idx) ? 'checked' : ''}>
      </td>
      <td class="px-2 py-1 text-xs text-gray-400">${idx + 1}</td>
      ${state.templateFields.map(f => `
        <td class="px-2 py-1">
          <input type="text" class="template-field-input w-full text-base border-0 bg-transparent p-0 focus:ring-1 focus:ring-blue-500 rounded"
            data-index="${idx}" data-field="${escapeHtml(f)}" value="${escapeHtml(record[f] || '')}">
        </td>
      `).join('')}
      <td class="px-2 py-1 text-right">
        <button class="template-delete-row text-red-500 hover:text-red-700 text-xs" data-index="${idx}">Delete</button>
      </td>
    </tr>
  `).join('');

  recordCount.textContent = `${state.templateData.length} record${state.templateData.length !== 1 ? 's' : ''}`;

  // Bind event handlers
  bindTemplateTableEvents();

  // Update properties panel indicator
  updateTemplateIndicator();
}

/**
 * Bind event handlers for template data table
 */
function bindTemplateTableEvents() {
  // Select all checkbox
  const selectAll = $('#template-select-all');
  if (selectAll) {
    selectAll.addEventListener('change', (e) => {
      if (e.target.checked) {
        selectAllRecords();
      } else {
        deselectAllRecords();
      }
    });
  }

  // Row checkboxes
  $$('.template-row-select').forEach(cb => {
    cb.addEventListener('change', (e) => {
      toggleRecordSelection(parseInt(e.target.dataset.index));
    });
  });

  // Field inputs
  $$('.template-field-input').forEach(input => {
    input.addEventListener('change', (e) => {
      updateTemplateRecord(
        parseInt(e.target.dataset.index),
        e.target.dataset.field,
        e.target.value
      );
    });
  });

  // Delete buttons
  $$('.template-delete-row').forEach(btn => {
    btn.addEventListener('click', (e) => {
      deleteTemplateRecord(parseInt(e.target.dataset.index));
    });
  });
}

/**
 * Handle CSV file import with validation
 * @param {File} file - CSV file to import
 */
function handleCSVFileImport(file) {
  // Validate file at function boundary
  const validation = validateCSVFile(file);
  if (!validation.valid) {
    setStatus(validation.error);
    return;
  }

  const reader = new FileReader();
  reader.onload = (evt) => {
    importCSVData(evt.target.result);
  };
  reader.onerror = () => {
    setStatus('Failed to read CSV file');
  };
  reader.readAsText(file);
}

/**
 * Import CSV data
 */
function importCSVData(csvString) {
  const result = parseCSV(csvString);

  if (result.errors.length > 0) {
    console.warn('CSV parse warnings:', result.errors);
  }

  if (result.records.length === 0) {
    setStatus('No data found in CSV');
    return;
  }

  // Map CSV columns to template fields
  const mappedRecords = result.records.map(csvRecord => {
    const record = createEmptyRecord(state.templateFields);
    for (const field of state.templateFields) {
      // Try exact match first, then case-insensitive
      if (csvRecord.hasOwnProperty(field)) {
        record[field] = csvRecord[field];
      } else {
        const lowerField = field.toLowerCase();
        const matchingKey = Object.keys(csvRecord).find(k => k.toLowerCase() === lowerField);
        if (matchingKey) {
          record[field] = csvRecord[matchingKey];
        }
      }
    }
    return record;
  });

  state.templateData = mappedRecords;
  state.selectedRecords = mappedRecords.map((_, i) => i);
  updateTemplateDataTable();
  setStatus(`Imported ${mappedRecords.length} records`);
}

/**
 * Show template data dialog
 */
function showTemplateDataDialog() {
  $('#template-fields-list').textContent = state.templateFields.join(', ');
  updateTemplateDataTable();
  $('#template-data-dialog').classList.remove('hidden');
}

/**
 * Hide template data dialog
 */
function hideTemplateDataDialog() {
  $('#template-data-dialog').classList.add('hidden');
}

/**
 * Show preview dialog with label thumbnails
 */
function showPreviewDialog() {
  if (state.templateData.length === 0) {
    setStatus('No data to preview - add records first');
    return;
  }

  const grid = $('#preview-grid');
  const recordsToPreview = state.selectedRecords.length > 0
    ? state.selectedRecords
    : state.templateData.map((_, i) => i);

  // Generate thumbnails
  grid.innerHTML = recordsToPreview.map(idx => {
    const record = state.templateData[idx];
    const firstField = state.templateFields[0];
    const label = record[firstField] || `Record ${idx + 1}`;

    return `
      <div class="preview-thumbnail cursor-pointer hover:ring-2 hover:ring-blue-500 rounded-lg p-2 bg-gray-50"
           data-index="${idx}">
        <canvas class="preview-canvas bg-white shadow rounded w-full" data-index="${idx}"></canvas>
        <div class="text-xs text-gray-600 mt-1 truncate text-center">${escapeHtml(label)}</div>
        <div class="text-xs text-gray-400 text-center">#${idx + 1}</div>
      </div>
    `;
  }).join('');

  // Render previews
  requestAnimationFrame(() => {
    $$('.preview-canvas').forEach(canvas => {
      const idx = parseInt(canvas.dataset.index);
      renderPreviewThumbnail(canvas, idx);
    });
  });

  // Bind click handlers for full preview
  $$('.preview-thumbnail').forEach(thumb => {
    thumb.addEventListener('click', () => {
      showFullPreview(parseInt(thumb.dataset.index));
    });
  });

  $('#preview-count').textContent = `${recordsToPreview.length} label${recordsToPreview.length !== 1 ? 's' : ''}`;
  $('#preview-dialog').classList.remove('hidden');
}

/**
 * Hide preview dialog
 */
function hidePreviewDialog() {
  $('#preview-dialog').classList.add('hidden');
}

/**
 * Render a preview thumbnail
 */
function renderPreviewThumbnail(canvas, recordIndex) {
  const record = state.templateData[recordIndex];
  if (!record) return;

  // Substitute fields and evaluate expressions
  const substitutedElements = substituteFields(state.elements, record);
  const mergedElements = evaluateExpressions(substitutedElements);

  // Create a temporary renderer at smaller scale
  const scale = 0.5;
  const dims = state.renderer.getDimensions();
  canvas.width = dims.width * scale;
  canvas.height = dims.height * scale;

  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, dims.width, dims.height);

  // Render elements (simplified - reuse main renderer logic)
  state.renderer.renderAllToContext(ctx, mergedElements, []);
}

/**
 * Show full-size preview of a single label
 */
function showFullPreview(recordIndex) {
  state.currentPreviewIndex = recordIndex;

  const record = state.templateData[recordIndex];
  const substitutedElements = substituteFields(state.elements, record);
  const mergedElements = evaluateExpressions(substitutedElements);

  // Render to full preview canvas
  const canvas = $('#full-preview-canvas');
  const dims = state.renderer.getDimensions();
  canvas.width = dims.width;
  canvas.height = dims.height;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, dims.width, dims.height);
  state.renderer.renderAllToContext(ctx, mergedElements, []);

  // Update label info
  const firstField = state.templateFields[0];
  const label = record[firstField] || `Record ${recordIndex + 1}`;
  $('#full-preview-title').textContent = `Label ${recordIndex + 1}: ${label}`;

  // Update include checkbox
  $('#full-preview-include').checked = state.selectedRecords.includes(recordIndex);

  $('#full-preview-dialog').classList.remove('hidden');
}

/**
 * Hide full preview dialog
 */
function hideFullPreview() {
  $('#full-preview-dialog').classList.add('hidden');
}

/**
 * Navigate to previous/next preview
 */
function navigatePreview(direction) {
  const indices = state.selectedRecords.length > 0
    ? state.selectedRecords
    : state.templateData.map((_, i) => i);

  const currentPos = indices.indexOf(state.currentPreviewIndex);
  let newPos = currentPos + direction;

  if (newPos < 0) newPos = indices.length - 1;
  if (newPos >= indices.length) newPos = 0;

  showFullPreview(indices[newPos]);
}

/**
 * Print batch of labels
 */
async function handleBatchPrint() {
  const recordsToPrint = state.selectedRecords.length > 0
    ? state.selectedRecords
    : state.templateData.map((_, i) => i);

  if (recordsToPrint.length === 0) {
    showToast('No records selected to print', 'warning');
    return;
  }

  const btn = $('#template-print-btn');
  const originalText = btn.textContent;
  const { density, feed, printerModel } = state.printSettings;

  // Calculate total prints based on multi-label mode
  const isMultiLabel = state.multiLabel.enabled;
  const cloneMode = state.multiLabel.cloneMode;
  const labelsAcross = state.multiLabel.labelsAcross;

  // In multi-label mode with clone mode OFF, records fill zones sequentially
  // So N records with M zones = ceil(N/M) rows to print
  const totalRecords = recordsToPrint.length;
  const totalRows = isMultiLabel && !cloneMode
    ? Math.ceil(totalRecords / labelsAcross)
    : totalRecords;

  try {
    btn.disabled = true;

    // Ensure connected
    if (!state.transport || !state.transport.isConnected()) {
      hideTemplateDataDialog();
      setStatus('Connecting...');
      await handleConnect();

      if (!state.transport || !state.transport.isConnected()) {
        throw new Error('Please connect to printer first');
      }
      showTemplateDataDialog();
    }

    // Show progress modal
    const labelText = isMultiLabel && !cloneMode
      ? `Printing ${totalRows} Row${totalRows !== 1 ? 's' : ''} (${totalRecords} labels)`
      : `Printing ${totalRecords} Label${totalRecords !== 1 ? 's' : ''}`;
    showPrintProgress(labelText, totalRows);

    for (let rowIndex = 0; rowIndex < totalRows; rowIndex++) {
      // Check for cancellation
      if (isPrintCancelled()) {
        showToast(`Printing cancelled after ${rowIndex} row${rowIndex !== 1 ? 's' : ''}`, 'warning');
        break;
      }

      let substitutedElements;

      if (isMultiLabel && !cloneMode) {
        // Clone mode OFF: Different record per zone
        // Get records for this row (up to labelsAcross records)
        const startIdx = rowIndex * labelsAcross;
        const rowRecords = [];
        for (let z = 0; z < labelsAcross; z++) {
          const recordIdx = startIdx + z;
          if (recordIdx < recordsToPrint.length) {
            rowRecords[z] = state.templateData[recordsToPrint[recordIdx]];
          }
          // If no more records, zone will be empty (no substitution)
        }
        substitutedElements = substituteFieldsByZone(state.elements, rowRecords, labelsAcross);

        updatePrintProgress(rowIndex + 1, totalRows, `Printing row ${rowIndex + 1}...`);
        btn.textContent = `Printing row ${rowIndex + 1}/${totalRows}...`;
      } else {
        // Clone mode ON or single-label: Same data for all zones
        const recordIndex = recordsToPrint[rowIndex];
        const record = state.templateData[recordIndex];
        substitutedElements = substituteFields(state.elements, record);

        updatePrintProgress(rowIndex + 1, totalRows, `Printing label ${rowIndex + 1}...`);
        btn.textContent = `Printing ${rowIndex + 1}/${totalRows}...`;
      }

      // Evaluate instant expressions (date/time, etc.)
      const mergedElements = evaluateExpressions(substitutedElements);

      // Render to raster (use raw format for rotated printers like D-series and P12)
      const deviceName = state.transport.getDeviceName?.() || '';
      const deviceInfo = getDeviceInfo(deviceName, printerModel);
      const printerWidth = getPrinterWidthBytes(deviceName, printerModel);
      const printerDpi = deviceInfo.dpi;
      const printerAlignment = getPrinterAlignment(deviceName, printerModel);
      // Force threshold mode for TSPL printers (shipping labels need crisp barcodes)
      let ditherMode = getDitherMode(mergedElements);
      if (ditherMode === 'auto' && isTSPLPrinter(deviceName, printerModel)) {
        ditherMode = 'threshold';
      }
      const rasterData = isRotatedPrinter(deviceName, printerModel)
        ? state.renderer.getRasterDataRaw(mergedElements, ditherMode, printerDpi, {
            maxHeightDots: deviceInfo.maxPrintheadDots,
          })
        : state.renderer.getRasterData(mergedElements, printerWidth, printerDpi, ditherMode, printerAlignment);

      // Print
      await print(state.transport, rasterData, {
        isBLE: state.connectionType === 'ble',
        deviceName,
        printerModel,
        density,
        feed,
        onProgress: (progress) => {
          updatePrintProgress(rowIndex + 1, totalRows, `Sending data... ${progress}%`);
        },
      });

      // Delay between prints
      if (rowIndex < totalRows - 1 && !isPrintCancelled()) {
        updatePrintProgress(rowIndex + 1, totalRows, 'Waiting...');
        await new Promise(r => setTimeout(r, 500));
      }
    }

    if (!isPrintCancelled()) {
      const successMsg = isMultiLabel && !cloneMode
        ? `Printed ${totalRows} row${totalRows !== 1 ? 's' : ''} (${totalRecords} labels)!`
        : `Printed ${totalRecords} label${totalRecords !== 1 ? 's' : ''}!`;
      showToast(successMsg, 'success');
      setStatus(successMsg);

      // Auto-save label document on successful batch print
      try {
        const saved = persistCurrentLabel(state, { reason: 'print', thumbnail: captureThumbnailDataURL() });
        if (!saved) setStatus('Warning: Label could not be saved — storage may be full');
      } catch (e) { console.warn('[LabelStore] Auto-save after batch print failed:', e); }
    }
    btn.textContent = originalText;

  } catch (error) {
    logError(error, 'handleBatchPrint');
    setStatus(error.message || 'Print failed');
    btn.textContent = originalText;
  } finally {
    btn.disabled = false;
    hidePrintProgress();
  }
}

/**
 * Print single label from preview
 */
async function handlePrintSinglePreview() {
  const recordIndex = state.currentPreviewIndex;
  const record = state.templateData[recordIndex];

  if (!record) {
    setStatus('No record to print');
    return;
  }

  const btn = $('#full-preview-print');
  const originalText = btn.textContent;
  const { density, feed, printerModel } = state.printSettings;

  try {
    btn.disabled = true;
    btn.textContent = 'Printing...';

    // Ensure connected
    if (!state.transport || !state.transport.isConnected()) {
      hideFullPreview();
      setStatus('Connecting...');
      await handleConnect();

      if (!state.transport || !state.transport.isConnected()) {
        throw new Error('Please connect to printer first');
      }
    }

    // Substitute fields and evaluate expressions
    const substitutedElements = substituteFields(state.elements, record);
    const mergedElements = evaluateExpressions(substitutedElements);

    // Render to raster (use raw format for rotated printers like D-series and P12)
    const deviceName = state.transport.getDeviceName?.() || '';
    const deviceInfo = getDeviceInfo(deviceName, printerModel);
    const printerWidth = getPrinterWidthBytes(deviceName, printerModel);
    const printerDpi = deviceInfo.dpi;
    const printerAlignment = getPrinterAlignment(deviceName, printerModel);
    // Force threshold mode for TSPL printers (shipping labels need crisp barcodes)
    let ditherMode = getDitherMode(mergedElements);
    if (ditherMode === 'auto' && isTSPLPrinter(deviceName, printerModel)) {
      ditherMode = 'threshold';
    }
    const rasterData = isRotatedPrinter(deviceName, printerModel)
      ? state.renderer.getRasterDataRaw(mergedElements, ditherMode, printerDpi, {
          maxHeightDots: deviceInfo.maxPrintheadDots,
        })
      : state.renderer.getRasterData(mergedElements, printerWidth, printerDpi, ditherMode, printerAlignment);

    // Reset BLE print failure tracking before transmitting
    state.lastPrintFailed = false;
    state.lastPrintError = null;

    // Print
    await print(state.transport, rasterData, {
      isBLE: state.connectionType === 'ble',
      deviceName,
      printerModel,
      density,
      feed,
      onProgress: (progress) => {
        btn.textContent = `Printing... ${progress}%`;
      },
    });

    if (state.lastPrintFailed) {
      setStatus(state.lastPrintError || 'Print failed on printer (check paper, cover, or printer status)');
      btn.textContent = originalText;
      return;
    }

    setStatus('Label printed!');
    btn.textContent = originalText;

    // Auto-save label document on successful single preview print
    try {
      const saved = persistCurrentLabel(state, { reason: 'print', thumbnail: captureThumbnailDataURL() });
      if (!saved) setStatus('Warning: Label could not be saved — storage may be full');
    } catch (e) { console.warn('[LabelStore] Auto-save after preview print failed:', e); }

  } catch (error) {
    logError(error, 'handlePrintSinglePreview');
    setStatus(error.message || 'Print failed');
    btn.textContent = originalText;
  } finally {
    btn.disabled = false;
  }
}

/**
 * Get selected elements
 */
function getSelectedElements() {
  return state.elements.filter(e => state.selectedIds.includes(e.id));
}

/**
 * Get single selected element (for properties panel - only when one selected)
 */
function getSelected() {
  if (state.selectedIds.length === 1) {
    return state.elements.find(e => e.id === state.selectedIds[0]);
  }
  return null;
}

function getSelectionActionState() {
  const selectedElements = getSelectedElements();
  const hasSelection = selectedElements.length > 0;
  const hasMultipleSelected = selectedElements.length > 1;
  const hasGroupedElements = selectedElements.some(element => element.groupId);
  const groupIds = new Set(selectedElements.map(element => element.groupId).filter(Boolean));

  return {
    selectedElements,
    hasSelection,
    hasMultipleSelected,
    hasGroupedElements,
    canGroup: hasMultipleSelected && !hasGroupedElements,
    canUngroup: groupIds.size === 1 && hasGroupedElements,
  };
}

function isMacPlatform() {
  const platform = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
  return /(Mac|iPhone|iPad|iPod)/i.test(platform);
}

function isTypingField(target = document.activeElement) {
  if (!target) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function getShortcutLabel(shortcut) {
  const mod = isMacPlatform() ? '⌘' : 'Ctrl+';
  const shift = isMacPlatform() ? '⇧' : 'Shift+';
  const altDrag = isMacPlatform() ? 'Option+Drag' : 'Alt+Drag';

  switch (shortcut) {
    case 'mod+z': return `${mod}Z`;
    case 'mod+shift+z': return `${mod}${shift}Z`;
    case 'mod+d': return `${mod}D`;
    case 'mod+c': return `${mod}C`;
    case 'mod+v': return `${mod}V`;
    case 'mod+g': return `${mod}G`;
    case 'mod+shift+g': return `${mod}${shift}G`;
    case 'mod+]': return `${mod}]`;
    case 'mod+[': return `${mod}[`;
    case 'delete': return 'Delete / Backspace';
    case 'alt+drag': return altDrag;
    case 'arrow': return 'Arrow keys';
    case 'shift+arrow': return 'Shift+Arrow';
    case 'shift+click': return 'Shift+Click';
    default: return shortcut.toUpperCase();
  }
}

function updateShortcutPresentation() {
  const buttonTitles = {
    'add-text': `Text (${getShortcutLabel('t')})`,
    'add-icon': `Icon (${getShortcutLabel('i')})`,
    'add-tools-btn': `Tools (Shapes: ${getShortcutLabel('s')})`,
    'export-btn': 'Project menu',
    'bring-front': `Bring Forward (${getShortcutLabel('mod+]')})`,
    'send-back': `Send Backward (${getShortcutLabel('mod+[')})`,
    'group-btn': `Group (${getShortcutLabel('mod+g')})`,
    'ungroup-btn': `Ungroup (${getShortcutLabel('mod+shift+g')})`,
  };

  Object.entries(buttonTitles).forEach(([id, title]) => {
    const button = document.getElementById(id);
    if (button) {
      button.title = title;
    }
  });

  const modalLabels = {
    'shortcut-text': getShortcutLabel('t'),
    'shortcut-icon': getShortcutLabel('i'),
    'shortcut-shape': getShortcutLabel('s'),
    'shortcut-undo': getShortcutLabel('mod+z'),
    'shortcut-redo': getShortcutLabel('mod+shift+z'),
    'shortcut-duplicate-drag': getShortcutLabel('alt+drag'),
    'shortcut-duplicate-key': getShortcutLabel('mod+d'),
    'shortcut-copy': getShortcutLabel('mod+c'),
    'shortcut-paste': getShortcutLabel('mod+v'),
    'shortcut-delete': getShortcutLabel('delete'),
    'shortcut-forward': getShortcutLabel('mod+]'),
    'shortcut-backward': getShortcutLabel('mod+['),
    'shortcut-nudge': getShortcutLabel('arrow'),
    'shortcut-nudge-fast': getShortcutLabel('shift+arrow'),
    'shortcut-group': getShortcutLabel('mod+g'),
    'shortcut-ungroup': getShortcutLabel('mod+shift+g'),
    'shortcut-multiselect': getShortcutLabel('shift+click'),
  };

  Object.entries(modalLabels).forEach(([id, label]) => {
    const shortcut = document.getElementById(id);
    if (shortcut) {
      shortcut.textContent = label;
    }
  });
}

function showShapeDropdown() {
  const dropdown = $('#tools-dropdown');
  const trigger = $('#add-tools-btn');
  if (!dropdown) return;
  ['#new-label-dropdown', '#export-dropdown', '#elements-dropdown', '#codes-dropdown'].forEach((selector) => {
    hideFloatingMenu(selector);
  });
  dropdown.classList.remove('hidden');
  if (trigger) {
    positionFloatingMenu(trigger, dropdown);
  }
  dropdown.querySelector('[data-shape="rectangle"]')?.focus();
}

function positionFloatingMenu(trigger, menu) {
  if (!trigger || !menu) return;

  const triggerRect = trigger.getBoundingClientRect();

  // Use fixed positioning to escape overflow:auto containers.
  // backdrop-filter on the toolbar creates a containing block for fixed children,
  // so fixed coords are relative to the toolbar, not the viewport.
  // Detect the offset by temporarily positioning at (0,0).
  menu.style.position = 'fixed';
  menu.style.top = '0px';
  menu.style.left = '0px';
  menu.style.right = '';

  const originRect = menu.getBoundingClientRect();
  const offsetX = originRect.left;
  const offsetY = originRect.top;

  const menuWidth = menu.offsetWidth;
  const menuHeight = menu.offsetHeight;
  const gutter = 6;

  // If triggered from the Left Vertical Tool Rail, fly out to the right of the rail
  if (trigger.closest('#tool-rail')) {
    const left = Math.min(triggerRect.right + 8, Math.max(gutter, window.innerWidth - menuWidth - gutter));
    const top = Math.min(Math.max(gutter, triggerRect.top), Math.max(gutter, window.innerHeight - menuHeight - gutter));
    menu.style.top = `${Math.round(top - offsetY)}px`;
    menu.style.left = `${Math.round(left - offsetX)}px`;
    return;
  }

  const maxLeft = Math.max(gutter, window.innerWidth - menuWidth - gutter);
  const left = Math.min(Math.max(gutter, triggerRect.left), maxLeft);

  menu.style.top = `${Math.round(triggerRect.bottom + 4 - offsetY)}px`;
  menu.style.left = `${Math.round(left - offsetX)}px`;
}

function hideFloatingMenu(menuSelector) {
  const menu = $(menuSelector);
  if (!menu) return;
  menu.classList.add('hidden');
  menu.style.position = '';
  menu.style.top = '';
  menu.style.left = '';
  menu.style.right = '';
}

function buildDuplicatedElements(elementsToClone, { offsetX = 20, offsetY = 20 } = {}) {
  const groupMap = new Map();

  return elementsToClone.map((element) => {
    let groupId = element.groupId || null;
    if (groupId) {
      if (!groupMap.has(groupId)) {
        groupMap.set(groupId, `group_${generateId()}`);
      }
      groupId = groupMap.get(groupId);
    }

    return {
      ...element,
      id: generateId(),
      x: element.x + offsetX,
      y: element.y + offsetY,
      groupId,
    };
  });
}

function duplicateElementsToSelection(elementsToClone, options = {}) {
  if (!elementsToClone.length) return [];

  if (options.saveSnapshot !== false) {
    saveHistory();
  }

  const duplicates = buildDuplicatedElements(elementsToClone, options);
  state.elements = [...state.elements, ...duplicates];
  autoCloneIfEnabled();
  state.selectedIds = duplicates.map(element => element.id);
  updateToolbarState();
  updatePropertiesPanel();
  render();
  return duplicates;
}

function deleteSelection() {
  const selectedElements = getSelectedElements();
  if (!selectedElements.length) return 0;

  saveHistory();
  const count = selectedElements.length;
  state.selectedIds.forEach((id) => {
    state.renderer.clearCache(id);
    state.elements = deleteElement(state.elements, id);
  });
  autoCloneIfEnabled();
  deselect();
  setStatus(count > 1 ? `${count} elements deleted` : 'Element deleted');
  return count;
}

function moveSelectionForward() {
  if (!state.selectedIds.length) return;

  saveHistory();
  const selectedSet = new Set(state.selectedIds);
  const selectedInOrder = state.elements.filter(element => selectedSet.has(element.id));
  [...selectedInOrder].reverse().forEach((element) => {
    state.elements = moveUp(state.elements, element.id);
  });
  updatePropertiesPanel();
  render();
  setStatus(selectedInOrder.length > 1 ? `${selectedInOrder.length} elements brought forward` : 'Element brought forward');
}

function moveSelectionBackward() {
  if (!state.selectedIds.length) return;

  saveHistory();
  const selectedSet = new Set(state.selectedIds);
  const selectedInOrder = state.elements.filter(element => selectedSet.has(element.id));
  selectedInOrder.forEach((element) => {
    state.elements = moveDown(state.elements, element.id);
  });
  updatePropertiesPanel();
  render();
  setStatus(selectedInOrder.length > 1 ? `${selectedInOrder.length} elements sent backward` : 'Element sent backward');
}

function flipSelection(axis) {
  if (!state.selectedIds.length) return;
  saveHistory();
  state.elements = flipElements(state.elements, state.selectedIds, axis);
  autoCloneIfEnabled();
  render();
  setStatus(`Flipped ${axis}`);
}

function hideCanvasContextMenu() {
  const menu = $('#canvas-context-menu');
  if (!menu) return;
  menu.classList.add('hidden');
  menu.style.left = '';
  menu.style.top = '';
}

function updateCanvasContextMenu() {
  const {
    canGroup,
    canUngroup,
  } = getSelectionActionState();

  const shortcutLabels = {
    'context-duplicate-shortcut': getShortcutLabel('alt+drag'),
    'context-delete-shortcut': getShortcutLabel('delete'),
    'context-forward-shortcut': getShortcutLabel('mod+]'),
    'context-backward-shortcut': getShortcutLabel('mod+['),
    'context-group-shortcut': getShortcutLabel('mod+g'),
    'context-ungroup-shortcut': getShortcutLabel('mod+shift+g'),
  };

  Object.entries(shortcutLabels).forEach(([id, label]) => {
    const element = document.getElementById(id);
    if (element) {
      element.textContent = label;
    }
  });

  $('#context-group')?.classList.toggle('hidden', !canGroup);
  $('#context-ungroup')?.classList.toggle('hidden', !canUngroup);
}

function showCanvasContextMenu(clientX, clientY) {
  const menu = $('#canvas-context-menu');
  if (!menu) return;

  updateCanvasContextMenu();
  menu.classList.remove('hidden');

  const rect = menu.getBoundingClientRect();
  const margin = 8;
  const left = Math.max(margin, Math.min(clientX, window.innerWidth - rect.width - margin));
  const top = Math.max(margin, Math.min(clientY, window.innerHeight - rect.height - margin));

  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

/**
 * Select an element (replaces current selection)
 * If element is part of a group, select entire group
 */
function selectElement(id, addToSelection = false) {
  const element = state.elements.find(e => e.id === id);
  if (!element) return;

  // If element is in a group, get all group members
  let idsToSelect = [id];
  if (element.groupId) {
    const groupMembers = getGroupMembers(state.elements, element.groupId);
    idsToSelect = groupMembers.map(e => e.id);
  }

  if (addToSelection) {
    // Add to existing selection (Shift+click)
    const newIds = new Set([...state.selectedIds, ...idsToSelect]);
    state.selectedIds = Array.from(newIds);
  } else {
    // Replace selection
    state.selectedIds = idsToSelect;
  }

  updateToolbarState();
  updatePropertiesPanel();
  render();
}

/**
 * Toggle element selection (for Shift+click)
 */
function toggleElementSelection(id) {
  const element = state.elements.find(e => e.id === id);
  if (!element) return;

  // If element is in a group, toggle entire group
  let idsToToggle = [id];
  if (element.groupId) {
    const groupMembers = getGroupMembers(state.elements, element.groupId);
    idsToToggle = groupMembers.map(e => e.id);
  }

  const isSelected = state.selectedIds.includes(id);
  if (isSelected) {
    // Remove from selection
    state.selectedIds = state.selectedIds.filter(sid => !idsToToggle.includes(sid));
  } else {
    // Add to selection
    const newIds = new Set([...state.selectedIds, ...idsToToggle]);
    state.selectedIds = Array.from(newIds);
  }

  updateToolbarState();
  updatePropertiesPanel();
  render();
}

/**
 * Deselect all elements
 */
function deselect() {
  state.selectedIds = [];
  updateToolbarState();
  updatePropertiesPanel();
  render();
}

const TEXT_TYPOGRAPHY_KEYS = [
  'text',
  'fontSize',
  'fontFamily',
  'fontWeight',
  'fontStyle',
  'lineHeight',
  'noWrap',
  'textSizingMode',
];

/**
 * Compute new element bounds while keeping an arbitrary local anchor point
 * fixed in world/canvas coordinates (handles rotation cleanly).
 */
function computeAnchoredBounds(origEl, newWidth, newHeight, anchorLocalX, anchorLocalY) {
  const rad = ((origEl.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const origCx = origEl.x + origEl.width / 2;
  const origCy = origEl.y + origEl.height / 2;
  const anchorWorldX = origCx + anchorLocalX * cos - anchorLocalY * sin;
  const anchorWorldY = origCy + anchorLocalX * sin + anchorLocalY * cos;

  const signX = origEl.width > 0 ? anchorLocalX / (origEl.width / 2) : 0;
  const signY = origEl.height > 0 ? anchorLocalY / (origEl.height / 2) : 0;
  const newAnchorLocalX = signX * (newWidth / 2);
  const newAnchorLocalY = signY * (newHeight / 2);

  const newCx = anchorWorldX - (newAnchorLocalX * cos - newAnchorLocalY * sin);
  const newCy = anchorWorldY - (newAnchorLocalX * sin + newAnchorLocalY * cos);

  return {
    x: newCx - newWidth / 2,
    y: newCy - newHeight / 2,
    width: newWidth,
    height: newHeight,
  };
}

/**
 * Compute auto-fitted bounds for a text element based on its textSizingMode.
 */
function computeAutoSizedTextBounds(nextEl, origEl) {
  if (!state.renderer?.ctx || nextEl.type !== 'text' || nextEl.autoScale) {
    return null;
  }

  const mode = getTextSizingMode(nextEl);
  const measured = measureTextBox(state.renderer.ctx, nextEl, { mode });

  if (mode === 'fixed-width') {
    const newWidth = Math.max(20, nextEl.width);
    return computeAnchoredBounds(origEl, newWidth, measured.height, 0, -origEl.height / 2);
  }

  // 'auto' mode: anchor horizontally based on text alignment, vertically at top edge
  const anchorX = nextEl.align === 'right'
    ? origEl.width / 2
    : (nextEl.align === 'center' ? 0 : -origEl.width / 2);
  return computeAnchoredBounds(origEl, measured.width, measured.height, anchorX, -origEl.height / 2);
}

/**
 * Figma/Canva-style handle resize for text elements:
 * - E / W handles switch to persistent 'fixed-width' wrap mode and auto-fit height
 * - Corner handles (NW, NE, SE, SW) scale fontSize proportionally (up to TEXT.MAX_FONT_SIZE)
 *   while keeping the opposite corner cleanly anchored even when rotated.
 */
function resizeTextElementWithHandle(origEl, handleType, dx, dy) {
  const rad = ((origEl.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localDx = dx * cos + dy * sin;
  const localDy = -dx * sin + dy * cos;

  // E / W handles: wrap width adjustment
  if (handleType === HandleType.E || handleType === HandleType.W) {
    const newWidth = Math.max(24, handleType === HandleType.E ? origEl.width + localDx : origEl.width - localDx);
    const measured = measureTextBox(
      state.renderer.ctx,
      { ...origEl, width: newWidth, textSizingMode: 'fixed-width' },
      { mode: 'fixed-width', maxWidth: newWidth }
    );
    const anchorLocalX = handleType === HandleType.E ? -origEl.width / 2 : origEl.width / 2;
    const anchorLocalY = -origEl.height / 2;
    const bounds = computeAnchoredBounds(origEl, newWidth, measured.height, anchorLocalX, anchorLocalY);
    return {
      ...bounds,
      textSizingMode: 'fixed-width',
    };
  }

  // Corner handles: proportional font scaling
  let targetW = origEl.width;
  let targetH = origEl.height;
  let anchorLocalX = 0;
  let anchorLocalY = 0;

  switch (handleType) {
    case HandleType.SE:
      targetW = origEl.width + localDx;
      targetH = origEl.height + localDy;
      anchorLocalX = -origEl.width / 2;
      anchorLocalY = -origEl.height / 2;
      break;
    case HandleType.NW:
      targetW = origEl.width - localDx;
      targetH = origEl.height - localDy;
      anchorLocalX = origEl.width / 2;
      anchorLocalY = origEl.height / 2;
      break;
    case HandleType.NE:
      targetW = origEl.width + localDx;
      targetH = origEl.height - localDy;
      anchorLocalX = -origEl.width / 2;
      anchorLocalY = origEl.height / 2;
      break;
    case HandleType.SW:
      targetW = origEl.width - localDx;
      targetH = origEl.height + localDy;
      anchorLocalX = origEl.width / 2;
      anchorLocalY = -origEl.height / 2;
      break;
    default:
      return null;
  }

  const safeW = Math.max(origEl.width, 1);
  const safeH = Math.max(origEl.height, 1);
  const relDx = Math.abs(localDx) / safeW;
  const relDy = Math.abs(localDy) / safeH;
  const rawScale = Math.max(0.05, relDx >= relDy ? (targetW / safeW) : (targetH / safeH));

  const origFontSize = origEl.fontSize || TEXT.DEFAULT_FONT_SIZE;
  const newFontSize = clamp(Math.round(origFontSize * rawScale), TEXT.MIN_FONT_SIZE, TEXT.MAX_FONT_SIZE);
  const actualScale = newFontSize / Math.max(origFontSize, 1);

  const mode = getTextSizingMode(origEl);
  if (mode === 'fixed-width') {
    const newWidth = Math.max(24, origEl.width * actualScale);
    const measured = measureTextBox(
      state.renderer.ctx,
      { ...origEl, fontSize: newFontSize, width: newWidth, textSizingMode: 'fixed-width' },
      { mode: 'fixed-width', maxWidth: newWidth, fontSize: newFontSize }
    );
    const bounds = computeAnchoredBounds(origEl, newWidth, measured.height, anchorLocalX, anchorLocalY);
    return {
      ...bounds,
      fontSize: newFontSize,
      textSizingMode: 'fixed-width',
    };
  }

  const measured = measureTextBox(
    state.renderer.ctx,
    { ...origEl, fontSize: newFontSize, textSizingMode: 'auto' },
    { mode: 'auto', fontSize: newFontSize }
  );
  const bounds = computeAnchoredBounds(origEl, measured.width, measured.height, anchorLocalX, anchorLocalY);
  return {
    ...bounds,
    fontSize: newFontSize,
    textSizingMode: 'auto',
  };
}

/**
 * Reset a text element back to auto-fit sizing (triggered by double-clicking E or W handle).
 * Hugs unwrapped text when it fits within the physical label width, or wraps cleanly to
 * the physical label width when longer.
 */
function resetTextElementAutoSize(element, handleType) {
  if (!element || element.type !== 'text' || !state.renderer?.ctx) return;

  saveHistory();
  const labelDims = state.renderer.getSingleLabelDimensions();
  const labelWidth = labelDims.width;
  const measured = measureTextBox(state.renderer.ctx, element, {
    mode: 'auto',
    maxWidth: labelWidth,
  });

  let bounds;
  if (measured.clampedToMaxWidth) {
    if (!element.rotation) {
      bounds = {
        x: 0,
        y: element.y,
        width: measured.width,
        height: measured.height,
      };
    } else {
      bounds = computeAnchoredBounds(element, measured.width, measured.height, 0, -element.height / 2);
    }
  } else {
    const anchorX = handleType === HandleType.W ? element.width / 2 : -element.width / 2;
    bounds = computeAnchoredBounds(element, measured.width, measured.height, anchorX, -element.height / 2);
  }

  modifyElement(element.id, {
    ...bounds,
    textSizingMode: 'auto',
  }, { skipAutoSize: true });

  setStatus('Text box fit to content');
}

/**
 * Shared single-element resize handler used by mouse, pointer, and touch interactions.
 */
function applySingleElementResize(resizeEl, handleType, dx, dy, shiftKey = false) {
  if (resizeEl.type === 'text' && !resizeEl.autoScale) {
    const textChanges = resizeTextElementWithHandle(resizeEl, handleType, dx, dy);
    if (textChanges) {
      modifyElement(resizeEl.id, textChanges, {
        updatePanel: false,
        autoSave: false,
        autoClone: false,
        skipAutoSize: true,
      });
      // Keep font size input in sync live during corner drags
      if (textChanges.fontSize !== undefined && $('#prop-font-size')) {
        $('#prop-font-size').value = textChanges.fontSize;
      }
      return;
    }
  }

  const isLockedType = (resizeEl.type === 'image' || resizeEl.type === 'icon' || resizeEl.type === 'emoji') && resizeEl.lockAspectRatio !== false;
  const preserveAspect = isLockedType ? !shiftKey : shiftKey;
  const newBounds = calculateResize(resizeEl, handleType, dx, dy, preserveAspect);
  modifyElement(resizeEl.id, constrainSize({ ...resizeEl, ...newBounds }), {
    updatePanel: false,
    autoSave: false,
    autoClone: false,
    skipAutoSize: true,
  });
}

/**
 * Shared group resize handler used by mouse, pointer, and touch interactions.
 * Scales text elements' fontSize proportionally on corner drags and wraps on E/W side drags.
 */
function applyGroupResize(dragStartElements, dragStartBounds, handleType, dx, dy, shiftKey = false) {
  const { scaleX, scaleY } = calculateGroupResize(
    dragStartBounds,
    handleType,
    dx, dy,
    shiftKey
  );

  const isHorizontalSide = handleType === HandleType.E || handleType === HandleType.W;
  const isVerticalSide = handleType === HandleType.N || handleType === HandleType.S;
  const isCorner = !isHorizontalSide && !isVerticalSide;

  const scaledElements = dragStartElements.map(origEl => {
    const elCx = origEl.x + origEl.width / 2;
    const elCy = origEl.y + origEl.height / 2;
    const centerX = dragStartBounds.cx;
    const centerY = dragStartBounds.cy;

    const effectiveScaleX = isVerticalSide ? 1 : scaleX;
    const effectiveScaleY = isHorizontalSide ? 1 : scaleY;

    const newCx = centerX + (elCx - centerX) * effectiveScaleX;
    const newCy = centerY + (elCy - centerY) * effectiveScaleY;

    if (origEl.type === 'text' && !origEl.autoScale && state.renderer?.ctx) {
      if (isCorner) {
        const fontScale = Math.max(0.05, Math.sqrt(effectiveScaleX * effectiveScaleY));
        const origFontSize = origEl.fontSize || TEXT.DEFAULT_FONT_SIZE;
        const newFontSize = clamp(Math.round(origFontSize * fontScale), TEXT.MIN_FONT_SIZE, TEXT.MAX_FONT_SIZE);
        const actualScale = newFontSize / Math.max(origFontSize, 1);
        const mode = getTextSizingMode(origEl);
        if (mode === 'fixed-width') {
          const newWidth = Math.max(24, origEl.width * actualScale);
          const measured = measureTextBox(
            state.renderer.ctx,
            { ...origEl, fontSize: newFontSize, width: newWidth, textSizingMode: 'fixed-width' },
            { mode: 'fixed-width', maxWidth: newWidth, fontSize: newFontSize }
          );
          return {
            ...origEl,
            x: newCx - newWidth / 2,
            y: newCy - measured.height / 2,
            width: newWidth,
            height: measured.height,
            fontSize: newFontSize,
          };
        }
        const measured = measureTextBox(
          state.renderer.ctx,
          { ...origEl, fontSize: newFontSize, textSizingMode: 'auto' },
          { mode: 'auto', fontSize: newFontSize }
        );
        return {
          ...origEl,
          x: newCx - measured.width / 2,
          y: newCy - measured.height / 2,
          width: measured.width,
          height: measured.height,
          fontSize: newFontSize,
        };
      }

      if (isHorizontalSide) {
        const newWidth = Math.max(24, origEl.width * effectiveScaleX);
        const measured = measureTextBox(
          state.renderer.ctx,
          { ...origEl, width: newWidth, textSizingMode: 'fixed-width' },
          { mode: 'fixed-width', maxWidth: newWidth }
        );
        return {
          ...origEl,
          x: newCx - newWidth / 2,
          y: newCy - measured.height / 2,
          width: newWidth,
          height: measured.height,
          textSizingMode: 'fixed-width',
        };
      }
    }

    const newWidth = Math.max(origEl.width * effectiveScaleX, ELEMENT.MIN_WIDTH);
    const newHeight = Math.max(origEl.height * effectiveScaleY, ELEMENT.MIN_HEIGHT);

    return {
      ...origEl,
      x: newCx - newWidth / 2,
      y: newCy - newHeight / 2,
      width: newWidth,
      height: newHeight,
    };
  });

  state.elements = state.elements.map(el => {
    const scaled = scaledElements.find(s => s.id === el.id);
    return scaled || el;
  });

  dragStartElements.forEach(el => state.renderer.clearCache(el.id));
  render();
}

/**
 * Update element and re-render
 */
function modifyElement(id, changes, options = {}) {
  const {
    updatePanel = true,
    autoSave = true,
    autoClone = true,
    renderCanvas = true,
    skipAutoSize = false,
  } = options;

  const prevEl = state.elements.find(el => el.id === id);
  let finalChanges = { ...changes };

  if (prevEl?.type === 'text' && !skipAutoSize && state.renderer?.ctx) {
    const keys = Object.keys(changes);
    const hasExplicitWidth = 'width' in changes;
    const hasExplicitHeight = 'height' in changes;
    const hasTypographyChange = keys.some(k => TEXT_TYPOGRAPHY_KEYS.includes(k));

    if (hasExplicitWidth && !hasExplicitHeight && !prevEl.autoScale && !('textSizingMode' in changes)) {
      // Manual width edit from properties panel switches to fixed-width wrap mode & fits height
      const nextEl = { ...prevEl, ...finalChanges, textSizingMode: 'fixed-width' };
      const measured = measureTextBox(state.renderer.ctx, nextEl, {
        mode: 'fixed-width',
        maxWidth: nextEl.width,
      });
      finalChanges.textSizingMode = 'fixed-width';
      finalChanges.height = measured.height;
    } else if (hasTypographyChange && !(hasExplicitWidth && hasExplicitHeight)) {
      const nextEl = { ...prevEl, ...finalChanges };
      const autoBounds = computeAutoSizedTextBounds(nextEl, prevEl);
      if (autoBounds) {
        finalChanges = { ...finalChanges, ...autoBounds };
      }
    }
  }

  state.elements = updateElement(state.elements, id, finalChanges);

  // Only clear cache if content or size changed (not just position/rotation)
  const contentKeys = ['width', 'height', 'text', 'fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'textDecoration', 'background', 'noWrap', 'clipOverflow', 'autoScale', 'verticalAlign', 'lineHeight', 'textSizingMode', 'imageData', 'barcodeData', 'barcodeFormat', 'qrData', 'brightness', 'contrast', 'dither', 'showText', 'textFontSize', 'textBold'];
  const changedKeys = Object.keys(finalChanges);
  const needsCacheClear = changedKeys.some(key => contentKeys.includes(key));
  if (needsCacheClear) {
    state.renderer.clearCache(id, { keepImage: !changedKeys.includes('imageData') });
  }

  // Detect template fields if text/barcode/qr data changed
  const templateKeys = ['text', 'barcodeData', 'qrData'];
  if (changedKeys.some(key => templateKeys.includes(key))) {
    detectTemplateFields();
  }

  // Auto-clone after property changes
  if (autoClone) {
    autoCloneIfEnabled();
  }

  if (renderCanvas) {
    render();
  }
  if (state.editingTextId === id) {
    const updatedEl = state.elements.find(el => el.id === id);
    if (updatedEl) syncInlineEditorLayout(updatedEl);
  }
  if (updatePanel) {
    updatePropertiesPanel();
  }
  if (autoSave) {
    scheduleAutoSave();
  }
}

/**
 * Sync the floating #inline-text-editor overlay position, size, and typography
 * to match the underlying text element (including multi-label zone offset and center-origin rotation).
 */
function syncInlineEditorLayout(element) {
  if (!element || element.type !== 'text') return;
  const editor = $('#inline-text-editor');
  const canvas = $('#preview-canvas');
  if (!editor || !canvas || !state.renderer) return;

  const canvasRect = canvas.getBoundingClientRect();
  const zoom = state.renderer.zoom;
  const adjusted = getElementWithCanvasPos(element);
  const baseLabelOffsetX = state.renderer.baseLabelOffsetX;
  const baseLabelOffsetY = state.renderer.baseLabelOffsetY;
  const mode = getTextSizingMode(element);

  // Small extra width buffer in auto mode prevents caret/border from prematurely wrapping or clipping
  const extraW = mode === 'auto' ? Math.max(12, 8 * zoom) : 4;
  let left = canvasRect.left + (baseLabelOffsetX + adjusted.x) * zoom;
  if (element.align === 'center') {
    left -= extraW / 2;
  } else if (element.align === 'right') {
    left -= extraW;
  }
  const top = canvasRect.top + (baseLabelOffsetY + adjusted.y) * zoom;
  const width = Math.max(24, adjusted.width * zoom + extraW);
  const height = Math.max(20, adjusted.height * zoom + 4);

  const singleLineFlow = (mode === 'auto' || element.noWrap);

  Object.assign(editor.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
    transform: `rotate(${element.rotation || 0}deg)`,
    transformOrigin: 'center center',
    fontFamily: element.fontFamily || 'Inter, sans-serif',
    fontSize: `${(element.fontSize || 24) * zoom}px`,
    fontWeight: normalizeFontWeight(element.fontWeight),
    fontStyle: element.fontStyle || 'normal',
    textAlign: element.align || 'left',
    color: element.color === 'white' ? '#fff' : '#000',
    lineHeight: String(element.lineHeight ?? 1.2),
    whiteSpace: singleLineFlow ? 'pre' : 'pre-wrap',
    overflowWrap: singleLineFlow ? 'normal' : 'break-word',
    overflow: 'visible',
  });
}

/**
 * Start inline editing of a text element
 * Shows a textarea overlay positioned over the element
 */
function startInlineEdit(elementId) {
  const element = state.elements.find(e => e.id === elementId);
  if (!element || element.type !== 'text') return;

  // Keep the original text & geometry so commit/cancel creates a clean undo checkpoint.
  state.editingTextId = elementId;
  state.editingOriginalText = element.text;
  state.editingOriginalSnapshot = {
    text: element.text,
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
    textSizingMode: element.textSizingMode,
  };

  const editor = $('#inline-text-editor');
  syncInlineEditorLayout(element);

  // Set content and show
  editor.value = element.text || '';
  editor.classList.remove('hidden');
  editor.focus();
  editor.select();
}

/**
 * Stop inline editing
 * @param {boolean} save - Whether to commit the current editor value
 */
function stopInlineEdit(save = true) {
  if (!state.editingTextId) return;

  const editingId = state.editingTextId;
  const originalText = state.editingOriginalText || '';
  const originalSnapshot = state.editingOriginalSnapshot;
  const editor = $('#inline-text-editor');
  const nextText = save ? editor.value : originalText;
  const changedFromOriginal = nextText !== originalText;
  const currentElement = state.elements.find(el => el.id === editingId);

  if (save && changedFromOriginal) {
    const beforeEdit = cloneElementsForHistory(state.elements).map(el =>
      el.id === editingId
        ? { ...el, ...(originalSnapshot || { text: originalText }) }
        : el
    );
    pushHistorySnapshot(beforeEdit);
  }

  if (!save && originalSnapshot && currentElement) {
    modifyElement(editingId, originalSnapshot, {
      updatePanel: false,
      autoSave: false,
      autoClone: false,
      skipAutoSize: true,
    });
  } else if (currentElement && currentElement.text !== nextText) {
    modifyElement(editingId, { text: nextText }, {
      updatePanel: false,
      autoSave: false,
      autoClone: false,
    });
  } else if (currentElement && save) {
    // Ensure box tightly matches committed text even if no diff since last input event
    const autoBounds = computeAutoSizedTextBounds(currentElement, currentElement);
    if (autoBounds && (Math.abs(autoBounds.width - currentElement.width) > 0.5 || Math.abs(autoBounds.height - currentElement.height) > 0.5)) {
      modifyElement(editingId, autoBounds, {
        updatePanel: false,
        autoSave: false,
        autoClone: false,
        skipAutoSize: true,
      });
    }
  }

  editor.classList.add('hidden');
  editor.blur();
  state.editingTextId = null;
  state.editingOriginalText = null;
  state.editingOriginalSnapshot = null;

  autoCloneIfEnabled();
  updatePropertiesPanel();
  scheduleAutoSave();
}

/**
 * Update toolbar button states
 */
function updateToolbarState() {
  const {
    hasSelection,
    canGroup,
    canUngroup,
  } = getSelectionActionState();

  $('#duplicate-btn')?.toggleAttribute('disabled', !hasSelection);
  $('#delete-btn')?.toggleAttribute('disabled', !hasSelection);

  const selectionDivider = $('#selection-toolbar-divider');
  if (selectionDivider) {
    selectionDivider.classList.toggle('hidden', !hasSelection);
  }

  ['#bring-front', '#send-back'].forEach((selector) => {
    const button = $(selector);
    if (!button) return;
    button.classList.toggle('hidden', !hasSelection);
    button.disabled = !hasSelection;
  });

  // Group button: enabled when 2+ ungrouped elements selected
  const groupBtn = $('#group-btn');
  if (groupBtn) {
    groupBtn.classList.toggle('hidden', !canGroup);
    groupBtn.disabled = !canGroup;
  }

  // Ungroup button: enabled when a group is selected
  const ungroupBtn = $('#ungroup-btn');
  if (ungroupBtn) {
    ungroupBtn.classList.toggle('hidden', !canUngroup);
    ungroupBtn.disabled = !canUngroup;
  }

  const groupDivider = $('#group-toolbar-divider');
  if (groupDivider) {
    groupDivider.classList.toggle('hidden', !hasSelection || (!canGroup && !canUngroup));
  }
}

/**
 * Switch between Properties and Device tabs in the right panel
 */
function switchPropsTab(tabName) {
  const propsTab = $('#tab-properties');
  const deviceTab = $('#tab-device');
  const propsContent = $('#props-content');
  const propsEmpty = $('#props-empty');
  const deviceContent = $('#device-content');

  if (tabName === 'device') {
    // Activate device tab
    propsTab.className = 'props-tab flex-1 py-2 text-sm font-medium text-gray-400 hover:text-gray-600 border-b-2 border-transparent';
    deviceTab.className = 'props-tab flex-1 py-2 text-sm font-medium text-gray-900 border-b-2 border-gray-900';
    propsContent.classList.add('hidden');
    propsEmpty.classList.add('hidden');
    deviceContent.classList.remove('hidden');
    // Sync device tab controls with current state
    syncDeviceTab();
  } else {
    // Activate properties tab
    propsTab.className = 'props-tab flex-1 py-2 text-sm font-medium text-gray-900 border-b-2 border-gray-900';
    deviceTab.className = 'props-tab flex-1 py-2 text-sm font-medium text-gray-400 hover:text-gray-600 border-b-2 border-transparent';
    deviceContent.classList.add('hidden');
    // Update tab state before re-rendering so the guard in updatePropertiesPanel() passes
    state.activePropsTab = tabName;
    // Show properties content or empty state
    updatePropertiesPanel();
  }
  state.activePropsTab = tabName;
}

/**
 * Sync device tab controls with current state
 */
function syncDeviceTab() {
  const densitySlider = $('#print-density');
  const densityValue = $('#print-density-value');
  const feedSelect = $('#print-feed');
  const printerModelSelect = $('#printer-model');

  if (densitySlider) densitySlider.value = state.printSettings.density;
  if (densityValue) densityValue.textContent = state.printSettings.density;
  if (feedSelect) feedSelect.value = state.printSettings.feed;
  if (printerModelSelect) printerModelSelect.value = state.printSettings.printerModel;
}

/**
 * Update properties panel for selected element
 */
function updatePropertiesPanel() {
  // Don't update properties view if device tab is active
  if (state.activePropsTab === 'device') return;

  const element = getSelected();
  const selectedCount = state.selectedIds.length;

  // Handle multi-selection or no selection
  if (!element) {
    const emptyMsg = $('#props-empty-message');
    const quickstart = $('#props-empty-quickstart');
    if (emptyMsg) {
      emptyMsg.textContent = selectedCount > 1
        ? `${selectedCount} elements selected — use Raise, Lower, Group, or Delete.`
        : 'Click an element to select it, or start with a quick layout below.';
    }
    if (quickstart) {
      quickstart.classList.toggle('hidden', selectedCount > 1);
    }
    syncD50LengthPills();
    $('#props-empty').classList.remove('hidden');
    $('#props-content').classList.add('hidden');
    return;
  }

  $('#props-empty').classList.add('hidden');
  $('#props-content').classList.remove('hidden');

  // Update common properties
  $('#prop-x').value = Math.round(element.x);
  $('#prop-y').value = Math.round(element.y);
  $('#prop-width').value = Math.round(element.width);
  $('#prop-height').value = Math.round(element.height);
  $('#prop-rotation').value = Math.round(element.rotation || 0);

  // Update layer number (1-indexed for display, position in array determines z-order)
  const layerIndex = state.elements.findIndex(el => el.id === element.id);
  $('#prop-layer').textContent = layerIndex + 1;
  $('#prop-layer-total').textContent = state.elements.length;

  // Hide all type-specific panels
  $('#props-text').classList.add('hidden');
  $('#props-image').classList.add('hidden');
  $('#props-barcode').classList.add('hidden');
  $('#props-qr').classList.add('hidden');
  $('#props-shape').classList.add('hidden');
  $('#props-icon').classList.add('hidden');
  $('#props-emoji').classList.add('hidden');

  // Show and populate type-specific panel
  switch (element.type) {
    case 'text':
      $('#props-text').classList.remove('hidden');
      preloadCuratedPreviewFonts();
      if ($('#prop-text-content')) $('#prop-text-content').value = element.text || '';
      {
        const fontVal = element.fontFamily || 'Inter, sans-serif';
        const activeFamilyLow = extractPrimaryFontFamily(fontVal).toLowerCase();
        $('#font-list-inline')?.querySelectorAll('button[data-value]').forEach(b => {
          const itemFamilyLow = (b.dataset.family || extractPrimaryFontFamily(b.dataset.value || '')).toLowerCase();
          b.classList.toggle('font-picker-selected', itemFamilyLow === activeFamilyLow);
        });
        // Scroll selected item into view
        const selectedFont = $('#font-list-inline')?.querySelector('.font-picker-selected');
        if (selectedFont) selectedFont.scrollIntoView({ block: 'nearest' });
      }
      $('#prop-font-size').value = element.fontSize || 24;
      $('#prop-line-height').value = element.lineHeight ?? 1.2;
      $('#prop-no-wrap').checked = element.noWrap || false;
      $('#prop-clip-overflow').checked = element.clipOverflow || false;
      $('#prop-auto-scale').checked = element.autoScale || false;
      // Update horizontal alignment buttons
      $$('.align-btn').forEach(btn => {
        btn.classList.toggle('bg-gray-100', btn.dataset.align === element.align);
      });
      // Update vertical alignment buttons
      const vAlign = element.verticalAlign || 'middle';
      $$('.valign-btn').forEach(btn => {
        btn.classList.toggle('bg-gray-100', btn.dataset.valign === vAlign);
      });
      // Update font weight dropdown
      updateFontWeightDropdown(element.fontFamily || 'Inter, sans-serif', element.fontWeight);
      // Update style buttons
      $('#style-italic').classList.toggle('bg-gray-200', element.fontStyle === 'italic');
      $('#style-underline').classList.toggle('bg-gray-200', element.textDecoration === 'underline');
      // Update text color buttons
      const colorValue = element.color || 'black';
      $$('.color-btn').forEach(btn => {
        btn.classList.toggle('bg-gray-100', btn.dataset.color === colorValue);
        btn.classList.toggle('ring-2', btn.dataset.color === colorValue);
        btn.classList.toggle('ring-blue-400', btn.dataset.color === colorValue);
      });
      // Update background buttons
      const bgValue = element.background || 'transparent';
      $$('.bg-btn').forEach(btn => {
        btn.classList.toggle('bg-gray-100', btn.dataset.bg === bgValue);
        btn.classList.toggle('ring-2', btn.dataset.bg === bgValue);
        btn.classList.toggle('ring-blue-400', btn.dataset.bg === bgValue);
      });
      break;

    case 'image':
      $('#props-image').classList.remove('hidden');
      // Calculate current scale based on natural size
      const scaleW = (element.width / element.naturalWidth) * 100;
      const scaleH = (element.height / element.naturalHeight) * 100;
      const currentScale = Math.round(Math.max(scaleW, scaleH));
      $('#prop-image-scale').value = currentScale;
      $('#prop-image-scale-input').value = currentScale;
      $('#prop-image-lock-ratio').checked = element.lockAspectRatio !== false;
      $('#prop-image-dither').value = element.dither || 'floyd-steinberg';
      $('#prop-image-brightness').value = element.brightness || 0;
      $('#prop-image-brightness-input').value = element.brightness || 0;
      $('#prop-image-contrast').value = element.contrast || 0;
      $('#prop-image-contrast-input').value = element.contrast || 0;
      break;

    case 'barcode':
      $('#props-barcode').classList.remove('hidden');
      $('#prop-barcode-data').value = element.barcodeData || '';
      $('#prop-barcode-format').value = element.barcodeFormat || 'CODE128';
      $('#prop-barcode-showtext').checked = element.showText !== false;
      $('#prop-barcode-fontsize').value = element.textFontSize || 12;
      $('#prop-barcode-bold').checked = element.textBold || false;
      $('#barcode-text-options')?.classList.toggle('hidden', element.showText === false);
      break;

    case 'qr':
      $('#props-qr').classList.remove('hidden');
      $('#prop-qr-data').value = element.qrData || '';
      break;

    case 'shape':
      $('#props-shape').classList.remove('hidden');
      $('#prop-shape-type').value = element.shapeType || 'rectangle';
      $('#prop-stroke-width').value = element.strokeWidth || 2;
      $('#prop-corner-radius').value = element.cornerRadius || 0;
      // Show/hide corner radius based on shape type
      const showCornerRadius = element.shapeType === 'rectangle';
      $('#prop-corner-radius-group').classList.toggle('hidden', !showCornerRadius);
      // Update fill dropdown (map legacy values to new ones)
      let fillValue = element.fill || 'black';
      if (fillValue === 'dither-light') fillValue = 'dither-25';
      if (fillValue === 'dither-medium') fillValue = 'dither-50';
      if (fillValue === 'dither-dark') fillValue = 'dither-75';
      $('#shape-fill').value = fillValue;
      // Update stroke buttons
      const strokeValue = element.stroke || 'none';
      $$('.stroke-btn').forEach(btn => {
        btn.classList.toggle('bg-gray-100', btn.dataset.stroke === strokeValue);
        btn.classList.toggle('ring-2', btn.dataset.stroke === strokeValue);
        btn.classList.toggle('ring-blue-400', btn.dataset.stroke === strokeValue);
      });
      break;

    case 'icon':
    case 'emoji': {
      // Unified Sticker Properties + Line Weight/Style Controls + Swap Browser
      $('#props-icon').classList.remove('hidden');
      updateStickerPropertiesUI(element);
      break;
    }
  }

  // Update mobile UI when selection changes
  updateMobileUI();
}

/**
 * Handle label size change
 */
function handleLabelSizeChange() {
  const select = $('#label-size');
  const value = select.value;

  if (value === 'multi-label') {
    // Show multi-label configuration modal
    $('#custom-size').classList.add('hidden');
    showMultiLabelModal();
    updateDeleteCustomSizeVisibility();
    return;
  } else if (value === 'custom') {
    $('#custom-size').classList.remove('hidden');
    // Reset round checkbox to unchecked when switching to custom
    $('#custom-round').checked = false;
    $('#custom-height').disabled = false;
    $('#custom-size-x').classList.remove('hidden');
    $('#custom-height').classList.remove('hidden');
    const rawW = parseCustomInputToMm($('#custom-width').value);
    const rawH = parseCustomInputToMm($('#custom-height').value);
    const w = validateLabelWidth(Number.isFinite(rawW) ? rawW : state.labelSize.width);
    const h = validateLabelHeight(Number.isFinite(rawH) ? rawH : state.labelSize.height);
    state.labelSize = { width: w, height: h, round: false };
    setCustomSizeInputsFromMm(w, h, false);
  } else if (value.startsWith('saved_')) {
    // Saved custom size selected
    $('#custom-size').classList.add('hidden');
    const sizeName = value.substring(6);
    const savedSizes = getJSON(KEYS.CUSTOM_LABEL_SIZES, []);
    const saved = savedSizes.find(s => s.name === sizeName);
    if (saved) {
      state.labelSize = { width: saved.width, height: saved.height, round: saved.round || false };
    }
  } else {
    $('#custom-size').classList.add('hidden');
    const preset = LABEL_SIZES[value];
    if (preset) {
      state.labelSize = { ...preset };
    }
  }

  // Update delete button visibility
  updateDeleteCustomSizeVisibility();

  // Disable multi-label mode if switching to a single-label preset
  if (state.multiLabel.enabled) {
    exitMultiLabelMode();
  }

  state.renderer.setDimensions(state.labelSize.width, state.labelSize.height, state.zoom, state.labelSize.round || false);
  updatePrintSize();

  // Persist the selected label size
  setString(KEYS.SELECTED_LABEL_SIZE, select.value);
  if (select.value === 'custom') {
    setJSON(KEYS.SELECTED_LABEL_SIZE + '_custom', {
      width: state.labelSize.width,
      height: state.labelSize.height,
      round: state.labelSize.round || false,
    });
  }

  // Auto zoom-to-fit if label is too large at 100% zoom
  zoomToFitIfNeeded();

  render();
}

/**
 * Handle custom size input
 */
function handleCustomSizeChange() {
  const rawW = parseCustomInputToMm($('#custom-width').value);
  const w = validateLabelWidth(rawW);
  const isRound = $('#custom-round').checked;
  const rawH = parseCustomInputToMm($('#custom-height').value);
  const h = isRound ? w : validateLabelHeight(rawH);

  // Sync height input when round is checked
  if (isRound) {
    $('#custom-height').value = mmToDisplayInputValue(w);
    $('#custom-height').disabled = true;
    $('#custom-size-x').classList.add('hidden');
    $('#custom-height').classList.add('hidden');
  } else {
    $('#custom-height').disabled = false;
    $('#custom-size-x').classList.remove('hidden');
    $('#custom-height').classList.remove('hidden');
  }

  state.labelSize = { width: w, height: h, round: isRound };
  state.renderer.setDimensions(state.labelSize.width, state.labelSize.height, state.zoom, isRound);
  updatePrintSize();

  // Persist custom dimensions (always canonical mm)
  setJSON(KEYS.SELECTED_LABEL_SIZE + '_custom', { width: w, height: h, round: isRound });

  // Auto zoom-to-fit if label is too large at 100% zoom
  zoomToFitIfNeeded();

  render();

  // Sync to mobile custom inputs (in active display unit)
  if ($('#mobile-custom-width')) $('#mobile-custom-width').value = mmToDisplayInputValue(w);
  if ($('#mobile-custom-height')) $('#mobile-custom-height').value = mmToDisplayInputValue(h);
  if ($('#mobile-custom-round')) $('#mobile-custom-round').checked = isRound;
}

// =============================================================================
// CUSTOM LABEL SIZE SAVE / DELETE
// =============================================================================

/**
 * Save the current custom size dimensions with a user-provided name.
 * Persists to storage (canonical mm) and refreshes the label size dropdown.
 */
function saveCustomLabelSize() {
  const rawW = parseCustomInputToMm($('#custom-width').value);
  const rawH = parseCustomInputToMm($('#custom-height').value);
  const isRound = $('#custom-round').checked;

  if (!Number.isFinite(rawW) || rawW < LABEL.MIN_WIDTH || (!isRound && (!Number.isFinite(rawH) || rawH < LABEL.MIN_HEIGHT))) {
    showError('Please enter valid dimensions before saving.', ErrorLevel.WARN);
    return;
  }

  const w = validateLabelWidth(rawW);
  const h = isRound ? w : validateLabelHeight(rawH);

  const defaultName = formatDimensionPair(w, h, isRound, 'option');
  const name = prompt('Name for this custom size:', defaultName);
  if (!name || !name.trim()) return; // User cancelled or empty

  const trimmedName = name.trim();

  // Load existing saved sizes
  const savedSizes = getJSON(KEYS.CUSTOM_LABEL_SIZES, []);

  // Check for duplicate name
  if (savedSizes.some(s => s.name === trimmedName)) {
    if (!confirm(`A saved size named "${trimmedName}" already exists. Replace it?`)) return;
    // Remove the old one
    const idx = savedSizes.findIndex(s => s.name === trimmedName);
    if (idx !== -1) savedSizes.splice(idx, 1);
  }

  // Add new size
  savedSizes.push({
    name: trimmedName,
    width: w,
    height: isRound ? w : h,
    round: isRound,
  });

  setJSON(KEYS.CUSTOM_LABEL_SIZES, savedSizes);

  // Refresh dropdown and select the newly saved size
  const deviceName = state.transport?.getDeviceName?.() || '';
  const model = state.printSettings.printerModel;
  updateLabelSizeDropdown(deviceName, model);

  // Select the new saved size in the dropdown
  const savedValue = `saved_${trimmedName}`;
  $('#label-size').value = savedValue;
  handleLabelSizeChange();
}

/**
 * Delete the currently selected saved custom size.
 */
function deleteCustomLabelSize() {
  const select = $('#label-size');
  const value = select.value;
  if (!value.startsWith('saved_')) return;

  const sizeName = value.substring(6); // strip 'saved_' prefix
  const savedSizes = getJSON(KEYS.CUSTOM_LABEL_SIZES, []);
  const idx = savedSizes.findIndex(s => s.name === sizeName);
  if (idx === -1) return;

  if (!confirm(`Delete saved size "${sizeName}"?`)) return;

  savedSizes.splice(idx, 1);
  setJSON(KEYS.CUSTOM_LABEL_SIZES, savedSizes);

  // Refresh dropdown and fall back to default
  const deviceName = state.transport?.getDeviceName?.() || '';
  const model = state.printSettings.printerModel;
  updateLabelSizeDropdown(deviceName, model);
  handleLabelSizeChange();
}

/**
 * Update visibility of the delete button for saved custom sizes.
 */
function updateDeleteCustomSizeVisibility() {
  const value = $('#label-size').value;
  const isSavedCustom = value.startsWith('saved_');
  $('#delete-custom-size')?.classList.toggle('hidden', !isSavedCustom);
  $('#mobile-delete-custom-size')?.classList.toggle('hidden', !isSavedCustom);
}

// =============================================================================
// MULTI-LABEL FUNCTIONS
// =============================================================================

/**
 * Show multi-label configuration modal
 */
function showMultiLabelModal() {
  const modal = $('#multi-label-modal');

  // Populate with current values if already in multi-label mode
  if (state.multiLabel.enabled) {
    $('#multi-label-width').value = state.multiLabel.labelWidth;
    $('#multi-label-height').value = state.multiLabel.labelHeight;
    $('#multi-label-count').value = state.multiLabel.labelsAcross;
    $('#multi-label-gap').value = state.multiLabel.gapMm;
    $('#multi-label-clone-mode').checked = state.multiLabel.cloneMode;
  }

  updateMultiLabelPreview();
  loadMultiLabelPresets();
  modal.classList.remove('hidden');
}

/**
 * Hide multi-label modal
 */
function hideMultiLabelModal() {
  $('#multi-label-modal').classList.add('hidden');

  // Reset label size dropdown if not applied
  if (!state.multiLabel.enabled) {
    $('#label-size').value = '44x16';
  }
}

/**
 * Update multi-label total width preview
 */
function updateMultiLabelPreview() {
  const width = parseFloat($('#multi-label-width').value) || 10;
  const count = parseInt($('#multi-label-count').value) || 1;
  const gap = parseFloat($('#multi-label-gap').value) || 0;

  const totalWidth = (width * count) + (gap * (count - 1));
  $('#multi-label-total-width').textContent = `${totalWidth.toFixed(1)}mm`;
}

/**
 * Apply multi-label configuration
 */
function applyMultiLabelConfig() {
  const labelWidth = Math.max(5, Math.min(50, parseFloat($('#multi-label-width').value) || 10));
  const labelHeight = Math.max(5, Math.min(100, parseFloat($('#multi-label-height').value) || 20));
  const labelsAcross = Math.max(1, Math.min(8, parseInt($('#multi-label-count').value) || 4));
  const gapMm = Math.max(0, Math.min(10, parseFloat($('#multi-label-gap').value) || 2));
  const cloneMode = $('#multi-label-clone-mode').checked;

  // Update state
  state.multiLabel = {
    enabled: true,
    labelWidth: labelWidth,
    labelHeight: labelHeight,
    labelsAcross: labelsAcross,
    gapMm: gapMm,
    cloneMode: cloneMode,
  };
  state.activeZone = 0;

  // Update renderer
  state.renderer.setMultiLabelDimensions(labelWidth, labelHeight, labelsAcross, gapMm);
  state.renderer.setActiveZone(0);

  // Update label size for single label operations
  state.labelSize = { width: labelWidth, height: labelHeight };

  // Show zone toolbar
  updateZoneToolbar();
  $('#zone-toolbar').classList.remove('hidden');

  // Update dropdown to show multi-label is active
  $('#label-size').value = 'multi-label';

  hideMultiLabelModal();
  updatePrintSize();
  render();

  showToast(`Multi-label: ${labelsAcross} × ${labelWidth}×${labelHeight}mm`, 'success');
}

/**
 * Exit multi-label mode
 */
function exitMultiLabelMode() {
  // Collapse all elements to zone 0
  state.elements = collapseToSingleZone(state.elements);

  state.multiLabel = {
    enabled: false,
    labelWidth: 10,
    labelHeight: 20,
    labelsAcross: 4,
    gapMm: 2,
    cloneMode: true,
  };
  state.activeZone = 0;

  // Disable multi-label in renderer
  state.renderer.disableMultiLabel();

  // Hide zone toolbar
  $('#zone-toolbar').classList.add('hidden');

  // Reset to default label size (D50 44x16)
  $('#label-size').value = '44x16';
  state.labelSize = { width: 44, height: 16, round: false };
  state.renderer.setDimensions(44, 16, state.zoom, false);

  updatePrintSize();
  render();
}

/**
 * Update zone toolbar with current configuration
 */
function updateZoneToolbar() {
  const { labelWidth, labelHeight, labelsAcross, cloneMode } = state.multiLabel;

  // Update config summary
  $('#zone-config-summary').textContent = `${labelsAcross} × ${labelWidth}×${labelHeight}mm`;

  // Update clone mode checkbox
  $('#zone-clone-mode').checked = cloneMode;

  // Create zone buttons
  const container = $('#zone-buttons');
  container.innerHTML = '';

  for (let i = 0; i < labelsAcross; i++) {
    const btn = document.createElement('button');
    btn.className = `px-2 py-0.5 text-xs font-medium rounded transition-colors ${
      i === state.activeZone
        ? 'bg-blue-600 text-white'
        : 'bg-white text-blue-700 border border-blue-300 hover:bg-blue-100'
    }`;
    btn.textContent = `${i + 1}`;
    btn.addEventListener('click', () => setActiveZone(i));
    container.appendChild(btn);
  }
}

/**
 * Set active zone for editing
 */
function setActiveZone(zone) {
  state.activeZone = zone;
  state.renderer.setActiveZone(zone);
  updateZoneToolbar();
  render();
}

/**
 * Clone current zone elements to all other zones
 */
function cloneToAllZones() {
  if (!state.multiLabel.enabled) return;

  saveHistory();
  state.elements = cloneElementsToAllZones(
    state.elements,
    state.activeZone,
    state.multiLabel.labelsAcross
  );
  render();
  showToast('Cloned to all zones', 'success');
}

/**
 * Auto-clone elements if clone mode is enabled
 * Called after element additions/modifications
 */
function autoCloneIfEnabled() {
  if (!state.multiLabel.enabled || !state.multiLabel.cloneMode) return;

  // Clone elements from active zone to all other zones (silently)
  state.elements = cloneElementsToAllZones(
    state.elements,
    state.activeZone,
    state.multiLabel.labelsAcross
  );
}

/**
 * Load multi-label presets from localStorage
 */
function loadMultiLabelPresets() {
  const presets = getJSON(KEYS.MULTI_LABEL_PRESETS, {});
  const select = $('#multi-label-preset');

  // Clear existing options (except first)
  while (select.options.length > 1) {
    select.remove(1);
  }

  // Add preset options
  for (const name of Object.keys(presets)) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  }
}

/**
 * Save current multi-label config as a preset
 */
function saveMultiLabelPreset() {
  const name = prompt('Enter preset name:');
  if (!name || !name.trim()) return;

  const presets = getJSON(KEYS.MULTI_LABEL_PRESETS, {});

  presets[name.trim()] = {
    labelWidth: parseFloat($('#multi-label-width').value) || 10,
    labelHeight: parseFloat($('#multi-label-height').value) || 20,
    labelsAcross: parseInt($('#multi-label-count').value) || 4,
    gapMm: parseFloat($('#multi-label-gap').value) || 2,
  };

  setJSON(KEYS.MULTI_LABEL_PRESETS, presets);
  loadMultiLabelPresets();
  showToast(`Preset "${name.trim()}" saved`, 'success');
}

/**
 * Load a multi-label preset
 */
function loadMultiLabelPreset(name) {
  const presets = getJSON(KEYS.MULTI_LABEL_PRESETS, {});
  const preset = presets[name];

  if (preset) {
    $('#multi-label-width').value = preset.labelWidth;
    $('#multi-label-height').value = preset.labelHeight;
    $('#multi-label-count').value = preset.labelsAcross;
    $('#multi-label-gap').value = preset.gapMm;
    updateMultiLabelPreview();

    // Show delete button
    $('#multi-label-delete-preset').classList.remove('hidden');
  }
}

/**
 * Delete current multi-label preset
 */
function deleteMultiLabelPreset() {
  const select = $('#multi-label-preset');
  const name = select.value;

  if (!name) return;

  if (!confirm(`Delete preset "${name}"?`)) return;

  const presets = getJSON(KEYS.MULTI_LABEL_PRESETS, {});
  delete presets[name];
  setJSON(KEYS.MULTI_LABEL_PRESETS, presets);

  loadMultiLabelPresets();
  select.value = '';
  $('#multi-label-delete-preset').classList.add('hidden');
  showToast(`Preset "${name}" deleted`, 'success');
}

/**
 * Get mouse position relative to label (accounting for zoom and label offset)
 */
function getCanvasPos(e) {
  const rect = state.renderer.canvas.getBoundingClientRect();
  const zoom = state.renderer.zoom;

  // Convert mouse position from screen coordinates to base label coordinates
  // rect is now scaled by zoom, so divide by zoom to get base coordinates
  const baseLabelOffsetX = state.renderer.baseLabelOffsetX;
  const baseLabelOffsetY = state.renderer.baseLabelOffsetY;

  return {
    x: (e.clientX - rect.left) / zoom - baseLabelOffsetX,
    y: (e.clientY - rect.top) / zoom - baseLabelOffsetY,
  };
}

function resetDragCommitState() {
  state.dragHistorySaved = false;
  state.dragMoved = false;
}

function resetDragState() {
  state.isDragging = false;
  state.dragType = null;
  state.dragHandle = null;
  state.dragStartElements = null;
  state.dragStartBounds = null;
  state.dragStartAngle = 0;
  state.dragDuplicatePending = false;
  state.dragDuplicateStarted = false;
  resetDragCommitState();
}

function ensureDragHistory(dx, dy) {
  if (state.dragHistorySaved) return true;
  if (Math.hypot(dx, dy) < DRAG_HISTORY_MOVE_THRESHOLD) return false;

  saveHistory();
  state.dragHistorySaved = true;
  state.dragMoved = true;
  return true;
}

function finishDragInteraction(wasDragging, changed) {
  if (state.alignmentGuides.length > 0) {
    state.alignmentGuides = [];
    render();
  }

  if (wasDragging && changed) {
    autoCloneIfEnabled();
    render();
    updatePropertiesPanel();
    scheduleAutoSave();
  }
}

/**
 * Convert canvas position to zone-relative position
 * Returns { zoneIndex, x, y } where x,y are relative to the zone
 */
function getZoneRelativePos(canvasX, canvasY) {
  if (!state.multiLabel.enabled) {
    return { zoneIndex: 0, x: canvasX, y: canvasY };
  }

  const zoneIndex = state.renderer.getZoneAtPoint(canvasX, canvasY);
  if (zoneIndex === null) {
    // Clicked in gap or outside zones
    return { zoneIndex: null, x: canvasX, y: canvasY };
  }

  const zone = state.renderer.multiLabel.zones[zoneIndex];
  return {
    zoneIndex,
    x: canvasX - zone.x,
    y: canvasY - zone.y,
  };
}

/**
 * Convert zone-relative position to canvas position
 */
function getCanvasPosFromZone(zoneIndex, zoneX, zoneY) {
  if (!state.multiLabel.enabled || zoneIndex === 0) {
    return { x: zoneX, y: zoneY };
  }

  const zone = state.renderer.multiLabel.zones[zoneIndex];
  return {
    x: zone.x + zoneX,
    y: zone.y + zoneY,
  };
}

/**
 * Get element at point, accounting for multi-label zones
 */
function getElementAtCanvasPoint(canvasX, canvasY) {
  if (!state.multiLabel.enabled) {
    return getElementAtPoint(canvasX, canvasY, state.elements);
  }

  // In multi-label mode, check elements in the clicked zone
  const { zoneIndex, x, y } = getZoneRelativePos(canvasX, canvasY);
  if (zoneIndex === null) return null;

  // Filter to elements in this zone and check hit
  const zoneElements = state.elements.filter(el => (el.zone || 0) === zoneIndex);
  return getElementAtPoint(x, y, zoneElements);
}

/**
 * Detect alignment guides and calculate snap adjustments
 * Returns { guides: [...], snapX: number, snapY: number }
 *
 * @param {Object} bounds - { x, y, width, height } of the element(s) being moved
 * @param {Array} excludeIds - IDs to exclude from other element matching
 */
function detectAlignmentGuides(bounds, excludeIds = []) {
  const guides = [];
  // Use label dimensions, not canvas dimensions (canvas includes overflow padding)
  const labelWidth = state.renderer.labelWidth;
  const labelHeight = state.renderer.labelHeight;

  // Element bounds
  const left = bounds.x;
  const right = bounds.x + bounds.width;
  const top = bounds.y;
  const bottom = bounds.y + bounds.height;
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;

  // Label center
  const labelCenterX = labelWidth / 2;
  const labelCenterY = labelHeight / 2;

  // Track best snap for each axis (closest match)
  let snapX = null;
  let snapXDist = GUIDES.SNAP_THRESHOLD;
  let snapY = null;
  let snapYDist = GUIDES.SNAP_THRESHOLD;

  // Helper to check and record vertical snap (x position)
  const checkSnapX = (elementEdge, targetPos, edgeType) => {
    const dist = Math.abs(elementEdge - targetPos);
    if (dist < snapXDist) {
      snapXDist = dist;
      // Calculate how much to move the element
      if (edgeType === 'left') snapX = targetPos - left;
      else if (edgeType === 'right') snapX = targetPos - right;
      else if (edgeType === 'center') snapX = targetPos - centerX;
      guides.push({ type: 'v', pos: targetPos });
    }
  };

  // Helper to check and record horizontal snap (y position)
  const checkSnapY = (elementEdge, targetPos, edgeType) => {
    const dist = Math.abs(elementEdge - targetPos);
    if (dist < snapYDist) {
      snapYDist = dist;
      if (edgeType === 'top') snapY = targetPos - top;
      else if (edgeType === 'bottom') snapY = targetPos - bottom;
      else if (edgeType === 'center') snapY = targetPos - centerY;
      guides.push({ type: 'h', pos: targetPos });
    }
  };

  // Check label center alignment
  checkSnapX(centerX, labelCenterX, 'center');
  checkSnapY(centerY, labelCenterY, 'center');

  // Check label edge alignment
  checkSnapX(left, 0, 'left');
  checkSnapX(right, labelWidth, 'right');
  checkSnapY(top, 0, 'top');
  checkSnapY(bottom, labelHeight, 'bottom');

  // Check alignment with other elements
  for (const other of state.elements) {
    if (excludeIds.includes(other.id)) continue;

    const oLeft = other.x;
    const oRight = other.x + other.width;
    const oTop = other.y;
    const oBottom = other.y + other.height;
    const oCenterX = other.x + other.width / 2;
    const oCenterY = other.y + other.height / 2;

    // Vertical snaps (x positions)
    checkSnapX(left, oLeft, 'left');
    checkSnapX(left, oRight, 'left');
    checkSnapX(right, oLeft, 'right');
    checkSnapX(right, oRight, 'right');
    checkSnapX(centerX, oCenterX, 'center');

    // Horizontal snaps (y positions)
    checkSnapY(top, oTop, 'top');
    checkSnapY(top, oBottom, 'top');
    checkSnapY(bottom, oTop, 'bottom');
    checkSnapY(bottom, oBottom, 'bottom');
    checkSnapY(centerY, oCenterY, 'center');
  }

  // Deduplicate guides (same type and position within 1px)
  const unique = [];
  for (const guide of guides) {
    const exists = unique.some(g =>
      g.type === guide.type && Math.abs(g.pos - guide.pos) < 1
    );
    if (!exists) unique.push(guide);
  }

  return {
    guides: unique,
    snapX: snapX || 0,
    snapY: snapY || 0,
  };
}

/**
 * Get element with canvas-adjusted position for multi-label mode
 */
function getElementWithCanvasPos(element) {
  if (!state.multiLabel.enabled || !element) return element;

  const zoneIndex = element.zone || 0;
  const zone = state.renderer.multiLabel.zones[zoneIndex];
  if (!zone) return element;

  return {
    ...element,
    x: element.x + zone.x,
    y: element.y + zone.y,
  };
}

/**
 * Get bounds with canvas-adjusted position for multi-label mode
 */
function getBoundsWithCanvasPos(bounds, zoneIndex) {
  if (!state.multiLabel.enabled || !bounds) return bounds;

  const zone = state.renderer.multiLabel.zones[zoneIndex];
  if (!zone) return bounds;

  return {
    ...bounds,
    x: bounds.x + zone.x,
    y: bounds.y + zone.y,
    cx: bounds.cx + zone.x,
    cy: bounds.cy + zone.y,
  };
}

/**
 * Handle canvas mouse down
 */
function handleCanvasMouseDown(e) {
  const pos = getCanvasPos(e);

  // If inline editing is active, clicking on canvas closes it
  if (state.editingTextId) {
    // Don't close immediately - let the dblclick event fire first if it's a double-click
    return;
  }

  // In multi-label mode, check which zone was clicked and switch if needed
  if (state.multiLabel.enabled) {
    const { zoneIndex } = getZoneRelativePos(pos.x, pos.y);
    if (zoneIndex !== null && zoneIndex !== state.activeZone) {
      // Switch to clicked zone
      setActiveZone(zoneIndex);
    }
  }

  // Use zone-aware element detection
  const clickedElement = getElementAtCanvasPoint(pos.x, pos.y);
  const selectedElements = getSelectedElements();
  const isMultiSelect = state.selectedIds.length > 1;

  // For multi-selection or groups, check group bounding box handles first
  if (isMultiSelect || (selectedElements.length === 1 && selectedElements[0].groupId)) {
    const rawBounds = getMultiElementBounds(selectedElements);
    // Adjust bounds for canvas position in multi-label mode
    const bounds = selectedElements.length > 0
      ? getBoundsWithCanvasPos(rawBounds, selectedElements[0].zone || 0)
      : rawBounds;
    if (bounds) {
      const handle = getGroupHandleAtPoint(pos.x, pos.y, bounds);
      if (handle) {
        resetDragCommitState();
        state.isDragging = true;
        state.dragStartX = pos.x;
        state.dragStartY = pos.y;
        state.dragStartElements = selectedElements.map(el => ({ ...el }));
        state.dragStartBounds = { ...rawBounds }; // Store raw bounds for calculations

        if (handle === HandleType.ROTATE) {
          state.dragType = 'group-rotate';
          // Calculate starting angle using canvas-adjusted center
          const angle = Math.atan2(pos.y - bounds.cy, pos.x - bounds.cx);
          state.dragStartAngle = (angle * 180) / Math.PI + 90;
        } else {
          state.dragType = 'group-resize';
          state.dragHandle = handle;
        }
        return;
      }
    }
  }

  // Single element: check individual handles
  if (state.selectedIds.length === 1) {
    const selected = selectedElements[0];
    if (selected) {
      // Get element with canvas-adjusted position for handle detection
      const adjustedElement = getElementWithCanvasPos(selected);
      const handle = getHandleAtPoint(pos.x, pos.y, adjustedElement);
      if (handle) {
        resetDragCommitState();
        state.isDragging = true;
        state.dragStartX = pos.x;
        state.dragStartY = pos.y;
        state.dragStartElements = [{ ...selected }]; // Store original element

        if (handle === HandleType.ROTATE) {
          state.dragType = 'rotate';
        } else {
          state.dragType = 'resize';
          state.dragHandle = handle;
        }
        return;
      }
    }
  }

  // Check if clicking on an element
  if (clickedElement) {
    // Shift+click toggles selection
    if (e.shiftKey) {
      toggleElementSelection(clickedElement.id);
    } else {
      // Check if clicking on already-selected element
      const alreadySelected = state.selectedIds.includes(clickedElement.id);
      if (!alreadySelected) {
        selectElement(clickedElement.id);
      }
    }

    // Start move drag for all selected elements
    const currentSelected = getSelectedElements();
    resetDragCommitState();
    state.isDragging = true;
    state.dragType = currentSelected.length > 1 ? 'group-move' : 'move';
    state.dragStartX = pos.x;
    state.dragStartY = pos.y;
    state.dragStartElements = currentSelected.map(el => ({ ...el }));
    state.dragStartBounds = getMultiElementBounds(currentSelected);
    return;
  }

  // Clicked on empty area - but still in a valid zone in multi-label mode
  if (state.multiLabel.enabled) {
    const { zoneIndex } = getZoneRelativePos(pos.x, pos.y);
    if (zoneIndex === null) {
      // Clicked in gap, just deselect
      deselect();
      return;
    }
  }

  deselect();
}

/**
 * Handle canvas mouse move
 */
function handleCanvasMouseMove(e) {
  const pos = getCanvasPos(e);
  const canvas = state.renderer.canvas;

  if (state.isDragging && state.dragStartElements) {
    const dx = pos.x - state.dragStartX;
    const dy = pos.y - state.dragStartY;
    if (!ensureDragHistory(dx, dy)) {
      return;
    }

    switch (state.dragType) {
      case 'move':
        // Single element move
        const el = state.dragStartElements[0];
        let newX = el.x + dx;
        let newY = el.y + dy;
        // Detect alignment guides and get snap adjustments
        const snapResult = detectAlignmentGuides(
          { x: newX, y: newY, width: el.width, height: el.height },
          [el.id]
        );
        // Apply soft snap
        newX += snapResult.snapX;
        newY += snapResult.snapY;
        modifyElement(el.id, { x: newX, y: newY }, {
          updatePanel: false,
          autoSave: false,
          autoClone: false,
        });
        state.alignmentGuides = snapResult.guides;
        break;

      case 'group-move':
        // Multi-element move - first move without snap to calculate bounds
        state.elements = moveElements(
          state.elements,
          state.dragStartElements.map(e => e.id),
          dx, dy
        );
        // Detect alignment guides for the group bounds
        const movedElements = getSelectedElements();
        const groupBounds = getMultiElementBounds(movedElements);
        if (groupBounds) {
          const groupSnapResult = detectAlignmentGuides(
            { x: groupBounds.x, y: groupBounds.y, width: groupBounds.width, height: groupBounds.height },
            movedElements.map(e => e.id)
          );
          // Apply soft snap by moving elements again by snap offset
          if (groupSnapResult.snapX !== 0 || groupSnapResult.snapY !== 0) {
            state.elements = moveElements(
              state.elements,
              movedElements.map(e => e.id),
              groupSnapResult.snapX, groupSnapResult.snapY
            );
          }
          state.alignmentGuides = groupSnapResult.guides;
        }
        // Reset start positions for continuous drag
        state.dragStartElements = getSelectedElements().map(e => ({ ...e }));
        state.dragStartX = pos.x;
        state.dragStartY = pos.y;
        render();
        break;

      case 'resize':
        // Single element resize
        applySingleElementResize(state.dragStartElements[0], state.dragHandle, dx, dy, e.shiftKey);
        break;

      case 'group-resize':
        // Multi-element resize - scale from original positions
        applyGroupResize(state.dragStartElements, state.dragStartBounds, state.dragHandle, dx, dy, e.shiftKey);
        break;

      case 'rotate':
        // Single element rotation - use canvas-adjusted position for calculation
        const rotEl = state.dragStartElements[0];
        const adjustedRotEl = getElementWithCanvasPos(rotEl);
        let rotation = calculateRotation(adjustedRotEl, pos.x, pos.y);
        if (!e.shiftKey) {
          rotation = snapRotation(rotation);
        }
        modifyElement(rotEl.id, { rotation }, {
          updatePanel: false,
          autoSave: false,
          autoClone: false,
        });
        break;

      case 'group-rotate':
        // Multi-element rotation around group center - adjust bounds for canvas position
        const adjustedBounds = getBoundsWithCanvasPos(state.dragStartBounds, state.dragStartElements[0]?.zone || 0);
        const currentAngle = Math.atan2(pos.y - adjustedBounds.cy, pos.x - adjustedBounds.cx);
        let angleDelta = ((currentAngle * 180) / Math.PI + 90) - state.dragStartAngle;
        if (!e.shiftKey) {
          angleDelta = snapRotation(angleDelta);
        }
        state.elements = rotateElements(
          state.elements,
          state.dragStartElements.map(e => e.id),
          angleDelta,
          { x: state.dragStartBounds.cx, y: state.dragStartBounds.cy }
        );
        // Update start angle for continuous drag
        state.dragStartAngle = (currentAngle * 180) / Math.PI + 90;
        state.dragStartElements = getSelectedElements().map(e => ({ ...e }));
        render();
        break;
    }
    return;
  }

  // Update cursor based on what's under mouse
  const selectedElements = getSelectedElements();
  const isMultiSelect = state.selectedIds.length > 1;

  // Check group handles for multi-selection
  if (isMultiSelect || (selectedElements.length === 1 && selectedElements[0].groupId)) {
    const rawBounds = getMultiElementBounds(selectedElements);
    const bounds = selectedElements.length > 0
      ? getBoundsWithCanvasPos(rawBounds, selectedElements[0].zone || 0)
      : rawBounds;
    if (bounds) {
      const handle = getGroupHandleAtPoint(pos.x, pos.y, bounds);
      if (handle) {
        canvas.style.cursor = getCursorForHandle(handle, 0);
        return;
      }
    }
  }

  // Check single element handles
  if (state.selectedIds.length === 1) {
    const selected = selectedElements[0];
    if (selected) {
      const adjustedElement = getElementWithCanvasPos(selected);
      const handle = getHandleAtPoint(pos.x, pos.y, adjustedElement);
      if (handle) {
        canvas.style.cursor = getCursorForHandle(handle, selected.rotation);
        return;
      }
    }
  }

  const hovered = getElementAtCanvasPoint(pos.x, pos.y);
  canvas.style.cursor = hovered ? 'move' : 'crosshair';
}

/**
 * Handle canvas mouse up
 */
function handleCanvasMouseUp() {
  const wasDragging = state.isDragging;
  const changed = state.dragHistorySaved || state.dragMoved;
  resetDragState();
  finishDragInteraction(wasDragging, changed);
}

// =============================================================================
// POINTER EVENT HANDLERS (Touch + Mouse unified)
// =============================================================================

/**
 * Calculate distance between two pointers (for pinch gesture)
 */
function getPointerDistance(pointers) {
  const pts = Array.from(pointers.values());
  if (pts.length < 2) return 0;
  // Use clientX/clientY for screen-space distance (works for both pointer and touch)
  const dx = (pts[1].clientX || pts[1].x) - (pts[0].clientX || pts[0].x);
  const dy = (pts[1].clientY || pts[1].y) - (pts[0].clientY || pts[0].y);
  return Math.hypot(dx, dy);
}

/**
 * Get the midpoint between two pointers (for pinch gesture)
 */
function getPointerMidpoint(pointers) {
  const pts = Array.from(pointers.values());
  if (pts.length < 2) return { x: 0, y: 0 };
  // Use clientX/clientY for screen-space position (works for both pointer and touch)
  const x0 = pts[0].clientX ?? pts[0].x;
  const y0 = pts[0].clientY ?? pts[0].y;
  const x1 = pts[1].clientX ?? pts[1].x;
  const y1 = pts[1].clientY ?? pts[1].y;
  return {
    x: (x0 + x1) / 2,
    y: (y0 + y1) / 2,
  };
}

/**
 * Start long-press timer
 */
function startLongPressTimer(element, pos) {
  cancelLongPress();
  state.pointer.longPressTarget = element;
  state.pointer.longPressTriggered = false;
  state.pointer.longPressTimer = setTimeout(() => {
    state.pointer.longPressTriggered = true;
    handleLongPress(element, pos);
  }, TOUCH.LONG_PRESS_DURATION_MS);
}

/**
 * Cancel long-press timer
 */
function cancelLongPress() {
  if (state.pointer.longPressTimer) {
    clearTimeout(state.pointer.longPressTimer);
    state.pointer.longPressTimer = null;
  }
  state.pointer.longPressTarget = null;
}

/**
 * Handle long-press gesture
 * - On text element: trigger inline editing
 * - On other elements: open properties panel (mobile)
 */
function handleLongPress(element, pos) {
  if (!element) {
    // Long-press on empty area - no action
    return;
  }

  if (element.type === 'text') {
    // Start inline editing for text elements
    startInlineEdit(element.id);
  } else {
    // For other elements, ensure it's selected and show properties panel on mobile
    selectElement(element.id);
    // On mobile, the properties panel toggle is handled by the props-toggle button
    // but we can show it automatically on long-press
    const propsPanel = $('#props-panel');
    if (propsPanel && window.innerWidth < 768) {
      propsPanel.classList.remove('hidden');
    }
  }
}

function handleCanvasContextMenu(e) {
  const pos = getCanvasPos(e);
  const clickedElement = getElementAtCanvasPoint(pos.x, pos.y);

  if (!clickedElement) {
    hideCanvasContextMenu();
    return;
  }

  e.preventDefault();

  if (!state.selectedIds.includes(clickedElement.id)) {
    selectElement(clickedElement.id);
  }

  showCanvasContextMenu(e.clientX, e.clientY);
}

/**
 * Check for double-tap gesture
 * Returns true if this is a double-tap
 */
function checkDoubleTap(pos) {
  const now = Date.now();
  const timeDelta = now - state.pointer.lastTapTime;
  const dx = pos.x - state.pointer.lastTapPos.x;
  const dy = pos.y - state.pointer.lastTapPos.y;
  const distance = Math.hypot(dx, dy);

  // Update last tap info
  state.pointer.lastTapTime = now;
  state.pointer.lastTapPos = { x: pos.x, y: pos.y };

  // Check if this qualifies as a double-tap
  return timeDelta < TOUCH.DOUBLE_TAP_DELAY_MS && distance < TOUCH.LONG_PRESS_MOVE_TOLERANCE;
}

/**
 * Start two-finger gesture
 */
function startPinchGesture() {
  state.pointer.isPinching = true;
  state.pointer.isPanning = true;
  state.pointer.gestureMode = null;  // Will be set on first significant movement
  state.pointer.pinchStartDistance = getPointerDistance(state.pointer.pointers);
  state.pointer.pinchStartZoom = state.zoom;
  state.pointer.lastDistance = state.pointer.pinchStartDistance;
  state.pointer.panStartMidpoint = getPointerMidpoint(state.pointer.pointers);
  state.pointer.lastMidpoint = { ...state.pointer.panStartMidpoint };
  state.pointer.panStartOffset = { ...state.panOffset };
}

/**
 * Handle two-finger move - zoom OR pan based on movement type
 */
function handlePinchMove() {
  const currentDistance = getPointerDistance(state.pointer.pointers);
  const currentMidpoint = getPointerMidpoint(state.pointer.pointers);

  // Calculate how much distance changed vs how much midpoint moved
  const distanceChange = Math.abs(currentDistance - state.pointer.lastDistance);
  const midpointDelta = Math.hypot(
    currentMidpoint.x - state.pointer.lastMidpoint.x,
    currentMidpoint.y - state.pointer.lastMidpoint.y
  );

  // Determine gesture type if not yet locked
  if (!state.pointer.gestureMode) {
    // Need some minimum movement to decide
    if (distanceChange > 5 || midpointDelta > 5) {
      // If distance is changing more than midpoint is moving, it's a zoom
      // If midpoint is moving more than distance is changing, it's a pan
      if (distanceChange > midpointDelta * 1.5) {
        state.pointer.gestureMode = 'zoom';
      } else if (midpointDelta > distanceChange * 1.5) {
        state.pointer.gestureMode = 'pan';
      }
    }
  }

  // Handle zoom (pinch)
  if (state.pointer.gestureMode === 'zoom' || !state.pointer.gestureMode) {
    if (state.pointer.gestureMode === 'zoom' && state.pointer.pinchStartDistance >= 10) {
      const scale = currentDistance / state.pointer.pinchStartDistance;
      let newZoom = state.pointer.pinchStartZoom * scale;

      newZoom = Math.max(ZOOM.MIN, Math.min(ZOOM.MAX, newZoom));
      newZoom = Math.round(newZoom * 20) / 20;

      if (newZoom !== state.zoom) {
        state.zoom = newZoom;
        updateZoom();
      }
    }
  }

  // Handle pan (two-finger drag)
  if (state.pointer.gestureMode === 'pan') {
    const deltaX = currentMidpoint.x - state.pointer.panStartMidpoint.x;
    const deltaY = currentMidpoint.y - state.pointer.panStartMidpoint.y;

    state.panOffset.x = state.pointer.panStartOffset.x + deltaX;
    state.panOffset.y = state.pointer.panStartOffset.y + deltaY;

    applyPanOffset();
  }

  // Update last values for next frame
  state.pointer.lastDistance = currentDistance;
  state.pointer.lastMidpoint = { ...currentMidpoint };
}

/**
 * End two-finger gesture
 */
function endPinchGesture() {
  state.pointer.isPinching = false;
  state.pointer.isPanning = false;
  state.pointer.gestureMode = null;
  state.pointer.pinchStartDistance = 0;
  state.pointer.pinchStartZoom = 1;
  state.pointer.panStartMidpoint = null;
  state.pointer.lastDistance = 0;
  state.pointer.lastMidpoint = null;
}

/**
 * Apply pan offset to canvas container via CSS transform
 */
function applyPanOffset() {
  const container = $('#canvas-container');
  if (container) {
    container.style.transform = `translate(${state.panOffset.x}px, ${state.panOffset.y}px)`;
  }
}

/**
 * Reset pan offset to center
 */
function resetPanOffset() {
  state.panOffset = { x: 0, y: 0 };
  applyPanOffset();
}

/**
 * Handle canvas pointer down (unified touch/mouse)
 */
function handleCanvasPointerDown(e) {
  // Skip if touch events are handling this (prevents double-handling on iOS)
  if (state.pointer.usingTouch && e.pointerType === 'touch') {
    return;
  }

  hideCanvasContextMenu();

  if (e.button === 2 && e.pointerType !== 'touch') {
    return;
  }

  // Prevent default to stop iOS Safari from scrolling/zooming
  e.preventDefault();

  const canvas = state.renderer.canvas;

  // Capture pointer for reliable tracking on iOS Safari
  if (e.pointerType === 'touch') {
    canvas.setPointerCapture(e.pointerId);
  }

  // Track this pointer (raw coordinates for pinch)
  state.pointer.pointers.set(e.pointerId, {
    clientX: e.clientX,
    clientY: e.clientY,
  });

  // Check for pinch gesture (two fingers)
  if (state.pointer.pointers.size === 2) {
    cancelLongPress();
    startPinchGesture();
    return;
  }

  // For single pointer, continue with normal handling
  if (state.pointer.pointers.size > 2) {
    return; // Ignore 3+ finger gestures
  }

  // Use getCanvasPos for correct coordinate calculation
  const pos = getCanvasPos(e);

  // If inline editing is active, clicking on canvas closes it
  if (state.editingTextId) {
    stopInlineEdit(true);
    return;
  }

  // In multi-label mode, check which zone was clicked and switch if needed
  if (state.multiLabel.enabled) {
    const { zoneIndex } = getZoneRelativePos(pos.x, pos.y);
    if (zoneIndex !== null && zoneIndex !== state.activeZone) {
      setActiveZone(zoneIndex);
    }
  }

  // Get element at click position for long-press handling
  const clickedElement = getElementAtCanvasPoint(pos.x, pos.y);

  // Start long-press timer for touch input
  if (e.pointerType === 'touch') {
    startLongPressTimer(clickedElement, pos);
  }

  // Continue with standard mouse-like handling
  const selectedElements = getSelectedElements();
  const isMultiSelect = state.selectedIds.length > 1;

  // For multi-selection or groups, check group bounding box handles first
  if (isMultiSelect || (selectedElements.length === 1 && selectedElements[0].groupId)) {
    const rawBounds = getMultiElementBounds(selectedElements);
    const bounds = selectedElements.length > 0
      ? getBoundsWithCanvasPos(rawBounds, selectedElements[0].zone || 0)
      : rawBounds;
    if (bounds) {
      const handle = getGroupHandleAtPoint(pos.x, pos.y, bounds, e.pointerType === 'touch');
      if (handle) {
        cancelLongPress();
        resetDragCommitState();
        state.isDragging = true;
        state.dragDuplicatePending = false;
        state.dragDuplicateStarted = false;
        state.dragStartX = pos.x;
        state.dragStartY = pos.y;
        state.dragStartElements = selectedElements.map(el => ({ ...el }));
        state.dragStartBounds = { ...rawBounds };

        if (handle === HandleType.ROTATE) {
          state.dragType = 'group-rotate';
          const angle = Math.atan2(pos.y - bounds.cy, pos.x - bounds.cx);
          state.dragStartAngle = (angle * 180) / Math.PI + 90;
        } else {
          state.dragType = 'group-resize';
          state.dragHandle = handle;
        }
        return;
      }
    }
  }

  // Single element: check individual handles
  if (state.selectedIds.length === 1) {
    const selected = selectedElements[0];
    if (selected) {
      const adjustedElement = getElementWithCanvasPos(selected);
      const handle = getHandleAtPoint(pos.x, pos.y, adjustedElement, e.pointerType === 'touch');
      if (handle) {
        cancelLongPress();
        resetDragCommitState();
        state.isDragging = true;
        state.dragDuplicatePending = false;
        state.dragDuplicateStarted = false;
        state.dragStartX = pos.x;
        state.dragStartY = pos.y;
        state.dragStartElements = [{ ...selected }];

        if (handle === HandleType.ROTATE) {
          state.dragType = 'rotate';
        } else {
          state.dragType = 'resize';
          state.dragHandle = handle;
        }
        return;
      }
    }
  }

  // Check if clicking on an element
  if (clickedElement) {
    // Shift+click toggles selection (not applicable to touch)
    if (e.shiftKey) {
      toggleElementSelection(clickedElement.id);
    } else {
      const alreadySelected = state.selectedIds.includes(clickedElement.id);
      if (!alreadySelected) {
        selectElement(clickedElement.id);
      }
    }

    // Start move drag for all selected elements
    const currentSelected = getSelectedElements();
    resetDragCommitState();
    state.isDragging = true;
    state.dragType = currentSelected.length > 1 ? 'group-move' : 'move';
    state.dragStartX = pos.x;
    state.dragStartY = pos.y;
    state.dragStartElements = currentSelected.map(el => ({ ...el }));
    state.dragStartBounds = getMultiElementBounds(currentSelected);
    state.dragDuplicatePending = e.altKey && e.pointerType !== 'touch';
    state.dragDuplicateStarted = false;
    return;
  }

  // Clicked on empty area
  if (state.multiLabel.enabled) {
    const { zoneIndex } = getZoneRelativePos(pos.x, pos.y);
    if (zoneIndex === null) {
      deselect();
      return;
    }
  }

  deselect();
}

/**
 * Handle canvas pointer move (unified touch/mouse)
 */
function handleCanvasPointerMove(e) {
  // Skip if touch events are handling this
  if (state.pointer.usingTouch && e.pointerType === 'touch') {
    return;
  }

  // Prevent default to stop iOS Safari from scrolling
  if (e.pointerType === 'touch') {
    e.preventDefault();
  }

  const canvas = state.renderer.canvas;

  // Update pointer position (raw for pinch)
  if (state.pointer.pointers.has(e.pointerId)) {
    state.pointer.pointers.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });
  }

  // Handle pinch gesture
  if (state.pointer.isPinching && state.pointer.pointers.size === 2) {
    handlePinchMove();
    return;
  }

  // Use getCanvasPos for correct coordinates
  const pos = getCanvasPos(e);

  // Check if long-press should be cancelled due to movement
  if (state.pointer.longPressTimer && state.pointer.pointers.size === 1) {
    const dx = pos.x - state.dragStartX;
    const dy = pos.y - state.dragStartY;
    if (Math.hypot(dx, dy) > TOUCH.LONG_PRESS_MOVE_TOLERANCE) {
      cancelLongPress();
    }
  }

  if (state.isDragging && state.dragStartElements) {
    // Cancel long-press on any drag
    cancelLongPress();

    const dx = pos.x - state.dragStartX;
    const dy = pos.y - state.dragStartY;
    if (!ensureDragHistory(dx, dy)) {
      return;
    }

    if (
      state.dragDuplicatePending &&
      !state.dragDuplicateStarted &&
      (state.dragType === 'move' || state.dragType === 'group-move') &&
      Math.hypot(dx, dy) > 3
    ) {
      const duplicatedElements = duplicateElementsToSelection(state.dragStartElements, {
        offsetX: 0,
        offsetY: 0,
        saveSnapshot: false,
      });
      state.dragStartElements = duplicatedElements.map(element => ({ ...element }));
      state.dragStartBounds = getMultiElementBounds(duplicatedElements);
      state.dragDuplicatePending = false;
      state.dragDuplicateStarted = true;
      setStatus(duplicatedElements.length > 1 ? `${duplicatedElements.length} elements duplicated` : 'Element duplicated');
    }

    switch (state.dragType) {
      case 'move': {
        const el = state.dragStartElements[0];
        let newX = el.x + dx;
        let newY = el.y + dy;
        const snapResult = detectAlignmentGuides(
          { x: newX, y: newY, width: el.width, height: el.height },
          [el.id]
        );
        newX += snapResult.snapX;
        newY += snapResult.snapY;
        modifyElement(el.id, { x: newX, y: newY }, {
          updatePanel: false,
          autoSave: false,
          autoClone: false,
        });
        state.alignmentGuides = snapResult.guides;
        break;
      }

      case 'group-move': {
        state.elements = moveElements(
          state.elements,
          state.dragStartElements.map(e => e.id),
          dx, dy
        );
        const movedElements = getSelectedElements();
        const groupBounds = getMultiElementBounds(movedElements);
        if (groupBounds) {
          const groupSnapResult = detectAlignmentGuides(
            { x: groupBounds.x, y: groupBounds.y, width: groupBounds.width, height: groupBounds.height },
            movedElements.map(e => e.id)
          );
          if (groupSnapResult.snapX !== 0 || groupSnapResult.snapY !== 0) {
            state.elements = moveElements(
              state.elements,
              movedElements.map(e => e.id),
              groupSnapResult.snapX, groupSnapResult.snapY
            );
          }
          state.alignmentGuides = groupSnapResult.guides;
        }
        state.dragStartElements = getSelectedElements().map(e => ({ ...e }));
        state.dragStartX = pos.x;
        state.dragStartY = pos.y;
        render();
        break;
      }

      case 'resize': {
        applySingleElementResize(state.dragStartElements[0], state.dragHandle, dx, dy, e.shiftKey);
        break;
      }

      case 'group-resize': {
        applyGroupResize(state.dragStartElements, state.dragStartBounds, state.dragHandle, dx, dy, e.shiftKey);
        break;
      }

      case 'rotate': {
        const rotEl = state.dragStartElements[0];
        const adjustedRotEl = getElementWithCanvasPos(rotEl);
        let rotation = calculateRotation(adjustedRotEl, pos.x, pos.y);
        if (!e.shiftKey) {
          rotation = snapRotation(rotation);
        }
        modifyElement(rotEl.id, { rotation }, {
          updatePanel: false,
          autoSave: false,
          autoClone: false,
        });
        break;
      }

      case 'group-rotate': {
        const adjustedBounds = getBoundsWithCanvasPos(state.dragStartBounds, state.dragStartElements[0]?.zone || 0);
        const currentAngle = Math.atan2(pos.y - adjustedBounds.cy, pos.x - adjustedBounds.cx);
        let angleDelta = ((currentAngle * 180) / Math.PI + 90) - state.dragStartAngle;
        if (!e.shiftKey) {
          angleDelta = snapRotation(angleDelta);
        }
        state.elements = rotateElements(
          state.elements,
          state.dragStartElements.map(e => e.id),
          angleDelta,
          { x: state.dragStartBounds.cx, y: state.dragStartBounds.cy }
        );
        state.dragStartAngle = (currentAngle * 180) / Math.PI + 90;
        state.dragStartElements = getSelectedElements().map(e => ({ ...e }));
        render();
        break;
      }
    }
    return;
  }

  // Update cursor based on what's under pointer (only for mouse)
  if (e.pointerType !== 'touch') {
    const selectedElements = getSelectedElements();
    const isMultiSelect = state.selectedIds.length > 1;

    if (isMultiSelect || (selectedElements.length === 1 && selectedElements[0].groupId)) {
      const rawBounds = getMultiElementBounds(selectedElements);
      const bounds = selectedElements.length > 0
        ? getBoundsWithCanvasPos(rawBounds, selectedElements[0].zone || 0)
        : rawBounds;
      if (bounds) {
        const handle = getGroupHandleAtPoint(pos.x, pos.y, bounds, false);
        if (handle) {
          canvas.style.cursor = getCursorForHandle(handle, 0);
          return;
        }
      }
    }

    if (state.selectedIds.length === 1) {
      const selected = selectedElements[0];
      if (selected) {
        const adjustedElement = getElementWithCanvasPos(selected);
        const handle = getHandleAtPoint(pos.x, pos.y, adjustedElement, false);
        if (handle) {
          canvas.style.cursor = getCursorForHandle(handle, selected.rotation);
          return;
        }
      }
    }

    const hovered = getElementAtCanvasPoint(pos.x, pos.y);
    canvas.style.cursor = hovered ? 'move' : 'crosshair';
  }
}

/**
 * Handle canvas pointer up (unified touch/mouse)
 */
function handleCanvasPointerUp(e) {
  // Skip if touch events are handling this
  if (state.pointer.usingTouch && e.pointerType === 'touch') {
    return;
  }

  const pos = getCanvasPos(e);

  // Cancel long-press
  cancelLongPress();

  // Remove this pointer
  state.pointer.pointers.delete(e.pointerId);

  // End pinch if we go below 2 fingers
  if (state.pointer.isPinching && state.pointer.pointers.size < 2) {
    endPinchGesture();
  }

  // Check for double-tap on touch (for inline text editing)
  if (e.pointerType === 'touch' && !state.isDragging) {
    if (checkDoubleTap(pos)) {
      const element = getElementAtCanvasPoint(pos.x, pos.y);
      if (element && element.type === 'text') {
        startInlineEdit(element.id);
        return;
      }
    }
  }

  // Standard drag end handling
  const wasDragging = state.isDragging;
  const changed = state.dragHistorySaved || state.dragMoved;
  resetDragState();
  finishDragInteraction(wasDragging, changed);
}

/**
 * Handle canvas pointer cancel (touch interrupted)
 */
function handleCanvasPointerCancel(e) {
  cancelLongPress();
  state.pointer.pointers.delete(e.pointerId);

  if (state.pointer.isPinching && state.pointer.pointers.size < 2) {
    endPinchGesture();
  }

  const wasDragging = state.isDragging;
  const changed = state.dragHistorySaved || state.dragMoved;
  resetDragState();
  finishDragInteraction(wasDragging, changed);
}

// =============================================================================
// TOUCH EVENT HANDLERS (iOS Safari fallback)
// =============================================================================

/**
 * Convert touch to pointer-like event for iOS Safari
 */
function touchToPointerEvent(touch, type) {
  return {
    pointerId: touch.identifier,
    pointerType: 'touch',
    clientX: touch.clientX,
    clientY: touch.clientY,
    preventDefault: () => {},
    shiftKey: false,
  };
}

/**
 * Handle touch start (iOS Safari fallback)
 */
function handleCanvasTouchStart(e) {
  e.preventDefault();

  // Mark that we're using touch events (prevents pointer event double-handling)
  state.pointer.usingTouch = true;

  // Process all changed touches - store raw positions for pinch calculation
  for (const touch of e.changedTouches) {
    state.pointer.pointers.set(touch.identifier, {
      clientX: touch.clientX,
      clientY: touch.clientY,
    });
  }

  // Check for pinch gesture (two fingers)
  if (e.touches.length === 2) {
    cancelLongPress();
    startPinchGesture();
    return;
  }

  if (e.touches.length > 2) {
    return;
  }

  // Single touch - use getCanvasPos for correct coordinate calculation
  const touch = e.touches[0];
  const pos = getCanvasPos(touch);

  // If inline editing is active, clicking on canvas closes it
  if (state.editingTextId) {
    stopInlineEdit(true);
    return;
  }

  // In multi-label mode, check which zone was clicked
  if (state.multiLabel.enabled) {
    const { zoneIndex } = getZoneRelativePos(pos.x, pos.y);
    if (zoneIndex !== null && zoneIndex !== state.activeZone) {
      setActiveZone(zoneIndex);
    }
  }

  const clickedElement = getElementAtCanvasPoint(pos.x, pos.y);

  // Start long-press timer only if touching an element
  if (clickedElement) {
    startLongPressTimer(clickedElement, pos);
  }

  const selectedElements = getSelectedElements();
  const isMultiSelect = state.selectedIds.length > 1;

  // Check group handles
  if (isMultiSelect || (selectedElements.length === 1 && selectedElements[0].groupId)) {
    const rawBounds = getMultiElementBounds(selectedElements);
    const bounds = selectedElements.length > 0
      ? getBoundsWithCanvasPos(rawBounds, selectedElements[0].zone || 0)
      : rawBounds;
    if (bounds) {
      const handle = getGroupHandleAtPoint(pos.x, pos.y, bounds, true);
      if (handle) {
        cancelLongPress();
        resetDragCommitState();
        state.isDragging = true;
        state.dragStartX = pos.x;
        state.dragStartY = pos.y;
        state.dragStartElements = selectedElements.map(el => ({ ...el }));
        state.dragStartBounds = { ...rawBounds };

        if (handle === HandleType.ROTATE) {
          state.dragType = 'group-rotate';
          const angle = Math.atan2(pos.y - bounds.cy, pos.x - bounds.cx);
          state.dragStartAngle = (angle * 180) / Math.PI + 90;
        } else {
          state.dragType = 'group-resize';
          state.dragHandle = handle;
        }
        return;
      }
    }
  }

  // Single element handles
  if (state.selectedIds.length === 1) {
    const selected = selectedElements[0];
    if (selected) {
      const adjustedElement = getElementWithCanvasPos(selected);
      const handle = getHandleAtPoint(pos.x, pos.y, adjustedElement, true);
      if (handle) {
        cancelLongPress();
        resetDragCommitState();
        state.isDragging = true;
        state.dragStartX = pos.x;
        state.dragStartY = pos.y;
        state.dragStartElements = [{ ...selected }];

        if (handle === HandleType.ROTATE) {
          state.dragType = 'rotate';
        } else {
          state.dragType = 'resize';
          state.dragHandle = handle;
        }
        return;
      }
    }
  }

  // Check if touching an element
  if (clickedElement) {
    const alreadySelected = state.selectedIds.includes(clickedElement.id);
    if (!alreadySelected) {
      selectElement(clickedElement.id);
    }

    const currentSelected = getSelectedElements();
    resetDragCommitState();
    state.isDragging = true;
    state.dragType = currentSelected.length > 1 ? 'group-move' : 'move';
    state.dragStartX = pos.x;
    state.dragStartY = pos.y;
    state.dragStartElements = currentSelected.map(el => ({ ...el }));
    state.dragStartBounds = getMultiElementBounds(currentSelected);
    return;
  }

  // Touched empty area
  if (state.multiLabel.enabled) {
    const { zoneIndex } = getZoneRelativePos(pos.x, pos.y);
    if (zoneIndex === null) {
      deselect();
      return;
    }
  }

  deselect();
}

/**
 * Handle touch move (iOS Safari fallback)
 */
function handleCanvasTouchMove(e) {
  e.preventDefault();

  // Update all touch positions (raw for pinch calculation)
  for (const touch of e.touches) {
    state.pointer.pointers.set(touch.identifier, {
      clientX: touch.clientX,
      clientY: touch.clientY,
    });
  }

  // Handle pinch
  if (state.pointer.isPinching && e.touches.length === 2) {
    handlePinchMove();
    return;
  }

  // Cancel long-press if moved
  if (state.pointer.longPressTimer && e.touches.length === 1) {
    const touch = e.touches[0];
    const pos = getCanvasPos(touch);
    const dx = pos.x - state.dragStartX;
    const dy = pos.y - state.dragStartY;
    if (Math.hypot(dx, dy) > TOUCH.LONG_PRESS_MOVE_TOLERANCE) {
      cancelLongPress();
    }
  }

  if (!state.isDragging || !state.dragStartElements || e.touches.length !== 1) {
    return;
  }

  const touch = e.touches[0];
  const pos = getCanvasPos(touch);

  const dx = pos.x - state.dragStartX;
  const dy = pos.y - state.dragStartY;
  if (!ensureDragHistory(dx, dy)) {
    return;
  }

  switch (state.dragType) {
    case 'move': {
      const el = state.dragStartElements[0];
      let newX = el.x + dx;
      let newY = el.y + dy;
      const snapResult = detectAlignmentGuides(
        { x: newX, y: newY, width: el.width, height: el.height },
        [el.id]
      );
      newX += snapResult.snapX;
      newY += snapResult.snapY;
      modifyElement(el.id, { x: newX, y: newY }, {
        updatePanel: false,
        autoSave: false,
        autoClone: false,
      });
      state.alignmentGuides = snapResult.guides;
      break;
    }

    case 'group-move': {
      state.elements = moveElements(
        state.elements,
        state.dragStartElements.map(e => e.id),
        dx, dy
      );
      const movedElements = getSelectedElements();
      const groupBounds = getMultiElementBounds(movedElements);
      if (groupBounds) {
        const groupSnapResult = detectAlignmentGuides(
          { x: groupBounds.x, y: groupBounds.y, width: groupBounds.width, height: groupBounds.height },
          movedElements.map(e => e.id)
        );
        if (groupSnapResult.snapX !== 0 || groupSnapResult.snapY !== 0) {
          state.elements = moveElements(
            state.elements,
            movedElements.map(e => e.id),
            groupSnapResult.snapX, groupSnapResult.snapY
          );
        }
        state.alignmentGuides = groupSnapResult.guides;
      }
      state.dragStartElements = getSelectedElements().map(e => ({ ...e }));
      state.dragStartX = pos.x;
      state.dragStartY = pos.y;
      render();
      break;
    }

    case 'resize': {
      applySingleElementResize(state.dragStartElements[0], state.dragHandle, dx, dy, false);
      break;
    }

    case 'group-resize': {
      applyGroupResize(state.dragStartElements, state.dragStartBounds, state.dragHandle, dx, dy, false);
      break;
    }

    case 'rotate': {
      const rotEl = state.dragStartElements[0];
      const adjustedRotEl = getElementWithCanvasPos(rotEl);
      let rotation = calculateRotation(adjustedRotEl, pos.x, pos.y);
      rotation = snapRotation(rotation);
      modifyElement(rotEl.id, { rotation }, {
        updatePanel: false,
        autoSave: false,
        autoClone: false,
      });
      break;
    }

    case 'group-rotate': {
      const adjustedBounds = getBoundsWithCanvasPos(state.dragStartBounds, state.dragStartElements[0]?.zone || 0);
      const currentAngle = Math.atan2(pos.y - adjustedBounds.cy, pos.x - adjustedBounds.cx);
      let angleDelta = ((currentAngle * 180) / Math.PI + 90) - state.dragStartAngle;
      angleDelta = snapRotation(angleDelta);
      state.elements = rotateElements(
        state.elements,
        state.dragStartElements.map(e => e.id),
        angleDelta,
        { x: state.dragStartBounds.cx, y: state.dragStartBounds.cy }
      );
      state.dragStartAngle = (currentAngle * 180) / Math.PI + 90;
      state.dragStartElements = getSelectedElements().map(e => ({ ...e }));
      render();
      break;
    }
  }
}

/**
 * Handle touch end (iOS Safari fallback)
 */
function handleCanvasTouchEnd(e) {
  e.preventDefault();

  // Get position from changed touches before cleanup
  let pos = { x: 0, y: 0 };
  if (e.changedTouches.length > 0) {
    pos = getCanvasPos(e.changedTouches[0]);
  }

  cancelLongPress();

  // Remove ended touches
  for (const touch of e.changedTouches) {
    state.pointer.pointers.delete(touch.identifier);
  }

  // End pinch if needed
  if (state.pointer.isPinching && e.touches.length < 2) {
    endPinchGesture();
  }

  // Standard drag end - but first check if user actually moved or just tapped
  const wasDragging = state.isDragging;
  const actuallyMoved = wasDragging && state.dragStartX !== undefined &&
    (Math.abs(pos.x - state.dragStartX) > 5 || Math.abs(pos.y - state.dragStartY) > 5);

  // Check for double-tap (only if didn't actually drag/move)
  if (!actuallyMoved && e.touches.length === 0) {
    if (checkDoubleTap(pos)) {
      const element = getElementAtCanvasPoint(pos.x, pos.y);
      if (element) {
        // On mobile, open properties panel for any element type
        if (state.mobile.isMobile) {
          selectElement(element.id);
          openMobileProps();
          // Reset drag state
          resetDragState();
          return;
        }
        // On desktop, only inline edit for text
        if (element.type === 'text') {
          startInlineEdit(element.id);
          return;
        }
      }
    }
  }
  const changed = state.dragHistorySaved || state.dragMoved;
  resetDragState();
  finishDragInteraction(wasDragging, changed);
}

/**
 * Handle touch cancel (iOS Safari fallback)
 */
function handleCanvasTouchCancel(e) {
  e.preventDefault();
  cancelLongPress();

  // Clear all touches
  for (const touch of e.changedTouches) {
    state.pointer.pointers.delete(touch.identifier);
  }

  if (state.pointer.isPinching) {
    endPinchGesture();
  }

  const wasDragging = state.isDragging;
  const changed = state.dragHistorySaved || state.dragMoved;
  resetDragState();
  finishDragInteraction(wasDragging, changed);
}

/**
 * Add a new text element
 */
function addTextElement() {
  saveHistory();
  const dims = state.renderer.getSingleLabelDimensions();
  const element = createTextElement('New Text', {
    zone: state.activeZone,
    textSizingMode: 'auto',
  });
  const measured = measureTextBox(state.renderer.ctx, element, { mode: 'auto' });
  element.width = measured.width;
  element.height = measured.height;
  element.x = dims.width / 2 - element.width / 2;
  element.y = dims.height / 2 - element.height / 2;
  state.elements.push(element);
  autoCloneIfEnabled();
  selectElement(element.id);
  setStatus('Text added');

  // Start inline editing immediately so user can type
  setTimeout(() => startInlineEdit(element.id), 50);
}

/**
 * Add a new image element
 */
async function addImageElement(file) {
  // Validate file at function boundary
  const validation = validateImageFile(file);
  if (!validation.valid) {
    setStatus(validation.error);
    return;
  }

  try {
    const isPDF = file.type === 'application/pdf';
    const { dataUrl, width, height } = isPDF
      ? await state.renderer.loadPDFFile(file)
      : await state.renderer.loadImageFile(file);

    // Use native size if it fits, otherwise scale down to fit
    const dims = state.renderer.getSingleLabelDimensions();
    const maxWidth = dims.width * 0.95;   // Leave small margin
    const maxHeight = dims.height * 0.95;

    // Only scale down if needed (scale <= 1), never scale up
    const scale = Math.min(maxWidth / width, maxHeight / height, 1);
    const scaledW = width * scale;
    const scaledH = height * scale;

    const element = createImageElement(dataUrl, {
      x: (dims.width - scaledW) / 2,
      y: (dims.height - scaledH) / 2,
      width: scaledW,
      height: scaledH,
      naturalWidth: width,
      naturalHeight: height,
      zone: state.activeZone,
    });

    saveHistory();
    state.elements.push(element);
    autoCloneIfEnabled();
    selectElement(element.id);
    setStatus(scale < 1 ? `Image scaled to ${Math.round(scale * 100)}%` : (isPDF ? 'PDF imported as image' : 'Image added'));
  } catch (e) {
    logError(e, 'addImageElement');
    setStatus(file.type === 'application/pdf' ? 'Failed to load PDF' : 'Failed to load image');
  }
}

/**
 * Add a new barcode element
 */
function addBarcodeElement() {
  saveHistory();
  const dims = state.renderer.getSingleLabelDimensions();
  const element = createBarcodeElement('123456789012', {
    x: dims.width / 2 - 90,
    y: dims.height / 2 - 40,
    width: 180,
    height: 80,
    zone: state.activeZone,
  });
  state.elements.push(element);
  autoCloneIfEnabled();
  selectElement(element.id);
  setStatus('Barcode added');
}

/**
 * Add a new QR element
 */
function addQRElement() {
  saveHistory();
  const dims = state.renderer.getSingleLabelDimensions();
  const size = Math.min(dims.width, dims.height) * 0.5;
  const element = createQRElement('https://example.com', {
    x: (dims.width - size) / 2,
    y: (dims.height - size) / 2,
    width: size,
    height: size,
    zone: state.activeZone,
  });
  state.elements.push(element);
  autoCloneIfEnabled();
  selectElement(element.id);
  setStatus('QR code added');
}

/**
 * Add shape element
 */
function addShapeElement(shapeType = 'rectangle') {
  saveHistory();
  const dims = state.renderer.getSingleLabelDimensions();
  const isLinear = shapeType === 'line' || shapeType === 'arrow';
  const width = isLinear ? 100 : 80;
  const height = isLinear ? 4 : 60;
  const element = createShapeElement(shapeType, {
    x: dims.width / 2 - width / 2,
    y: dims.height / 2 - height / 2,
    width: width,
    height: height,
    strokeWidth: isLinear ? 3 : 2,
    zone: state.activeZone,
  });
  state.elements.push(element);
  autoCloneIfEnabled();
  selectElement(element.id);
  setStatus(`${shapeType.charAt(0).toUpperCase() + shapeType.slice(1)} added`);
}

// =========================================================================
// Lazy-Loaded Multi-Pack Stickers & Graphics System
// (Left Drawer + Mobile Modal Picker + Right Inspector Weight/Style + Swap)
// =========================================================================

const STICKER_PAGE_LIMIT = 180;

// Unified sticker favorites stored as "packId:id" (with seamless legacy migration)
let stickerFavorites = (() => {
  const existing = getJSON(KEYS.STICKER_FAVORITES || 'phomymo_sticker_favorites', null);
  if (Array.isArray(existing)) return existing;
  const legacyIcons = getJSON(KEYS.ICON_FAVORITES, []);
  const legacyEmojis = getJSON(KEYS.EMOJI_FAVORITES, []);
  const migrated = [
    ...(Array.isArray(legacyIcons) ? legacyIcons.map(id => `tabler:${id}`) : []),
    ...(Array.isArray(legacyEmojis) ? legacyEmojis.map(id => `openmoji:${id}`) : []),
  ];
  return [...new Set(migrated)];
})();

const drawerSelectedPacks = new Set();
let drawerActiveCategory = 'All';
let drawerSearchQuery = '';
let drawerVisibleLimit = STICKER_PAGE_LIMIT;
let drawerDebounceTimer = null;
let drawerRequestSeq = 0;

const modalSelectedPacks = new Set();
let modalActiveCategory = 'All';
let modalSearchQuery = '';
let modalVisibleLimit = STICKER_PAGE_LIMIT;
let iconPickerDebounceTimer = null;
let modalRequestSeq = 0;

const inlineSelectedPacks = new Set();
let inlineVisibleLimit = 90;
let inlineIconDebounceTimer = null;
let inlineRequestSeq = 0;

function togglePackInSet(packSet, packId) {
  if (packSet.has(packId)) {
    packSet.delete(packId);
  } else {
    packSet.add(packId);
  }
}

function getStickerSearchPlaceholder(selectedPacks, suffix = '') {
  const end = suffix ? ` ${suffix}` : '';
  if (!selectedPacks || selectedPacks.size === 0) {
    return `Search all 9,864 stickers${end}…`;
  }
  if (selectedPacks.size === 1) {
    const [onlyId] = selectedPacks;
    const label = onlyId === 'favorites'
      ? 'Favorites'
      : (PACK_PILL_LABELS[onlyId] || STICKER_PACKS.find(p => p.id === onlyId)?.shortLabel || onlyId);
    return `Search ${label}${end}…`;
  }
  return `Search ${selectedPacks.size} selected packs${end}…`;
}

async function queryStickersForSelection({ query = '', selectedPacks, activeCategory = 'All', limit = STICKER_PAGE_LIMIT }) {
  const q = String(query || '').trim();
  const hasFavorites = selectedPacks.has('favorites');
  const regularPacks = [...selectedPacks].filter(id => id !== 'favorites');
  const isFavoritesOnly = hasFavorites && regularPacks.length === 0;

  if (isFavoritesOnly) {
    const favItems = await resolveFavoriteStickers(q);
    return {
      items: favItems.slice(0, limit),
      totalCount: favItems.length,
      categories: [],
      resolvedCategory: 'All',
      isFavoritesOnly: true,
    };
  }

  // Single regular pack browse (no search query): load pack directly to expose sub-category chips
  if (!q && !hasFavorites && regularPacks.length === 1) {
    const pack = await loadPack(regularPacks[0]);
    const categories = Array.isArray(pack.categories) ? pack.categories : [...pack.byCategory.keys()];
    const resolvedCategory = activeCategory !== 'All' && categories.includes(activeCategory)
      ? activeCategory
      : 'All';
    const allItems = resolvedCategory === 'All'
      ? pack.items
      : (pack.byCategory.get(resolvedCategory) || []);
    return {
      items: allItems.slice(0, limit),
      totalCount: allItems.length,
      categories,
      resolvedCategory,
      isFavoritesOnly: false,
    };
  }

  // Favorites combined with one or more regular packs
  if (hasFavorites && regularPacks.length > 0) {
    const [favItems, results] = await Promise.all([
      resolveFavoriteStickers(q),
      searchAllStickers(q, { packIds: regularPacks, limit, preloadPacks: true }),
    ]);
    const seen = new Set();
    const combined = [];
    for (const s of favItems) {
      const key = stickerFavKey(s);
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(s);
      }
    }
    for (const r of results) {
      if (!r.sticker) continue;
      const key = stickerFavKey(r.sticker);
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(r.sticker);
      }
    }
    const regularSet = new Set(regularPacks.map(normalizePackId));
    const extraFavs = favItems.filter(s => !regularSet.has(normalizePackId(s.packId))).length;
    const totalCount = (results.totalMatches ?? results.length) + extraFavs;
    return {
      items: combined.slice(0, limit),
      totalCount,
      categories: [],
      resolvedCategory: 'All',
      isFavoritesOnly: false,
    };
  }

  // Default: empty selection (= all packs), multi-pack browse, or search scoped to selected packs
  const results = await searchAllStickers(q, {
    packIds: regularPacks,
    limit,
    preloadPacks: true,
  });
  const items = results.map(r => r.sticker).filter(Boolean);
  return {
    items,
    totalCount: results.totalMatches ?? items.length,
    categories: [],
    resolvedCategory: 'All',
    isFavoritesOnly: false,
  };
}

const PACK_PILL_LABELS = {
  essentials: 'Essentials',
  phosphor: 'Phosphor',
  'fluent-emoji': 'Fluent Emoji',
  tabler: 'Tabler',
  openmoji: 'OpenMoji',
  'game-icons': 'Hobbies',
  'tech-brands': 'Tech',
  health: 'Health',
};

function stickerFavKey(stickerOrPack, id) {
  if (typeof stickerOrPack === 'object' && stickerOrPack !== null) {
    const pid = normalizePackId(stickerOrPack.packId || 'tabler');
    const sid = stickerOrPack.id || stickerOrPack.hexcode || stickerOrPack.name;
    return `${pid}:${sid}`;
  }
  return `${normalizePackId(stickerOrPack)}:${id}`;
}

function isStickerFavorite(sticker) {
  return stickerFavorites.includes(stickerFavKey(sticker));
}

function saveStickerFavorites() {
  setJSON(KEYS.STICKER_FAVORITES || 'phomymo_sticker_favorites', stickerFavorites);
}

function toggleStickerFavorite(sticker) {
  const key = stickerFavKey(sticker);
  if (stickerFavorites.includes(key)) {
    stickerFavorites = stickerFavorites.filter(k => k !== key);
  } else {
    stickerFavorites = [key, ...stickerFavorites];
  }
  saveStickerFavorites();
  renderStickerDrawerPacks();
  refreshStickerDrawer();
  if (!$('#icon-picker-dialog')?.classList.contains('hidden')) {
    renderModalStickerPacks();
    refreshModalStickerPicker();
  }
}

function getDefaultStyleAndStroke(packId) {
  const norm = normalizePackId(packId);
  if (norm === 'tabler') return { style: 'outline', strokeWidth: STROKE_WEIGHT_PRESETS.tabler.bold };
  if (norm === 'openmoji') return { style: 'bold', strokeWidth: STROKE_WEIGHT_PRESETS.openmoji.bold };
  if (norm === 'phosphor') return { style: 'bold', strokeWidth: null };
  if (norm === 'health') return { style: 'filled', strokeWidth: null };
  return { style: 'bold', strokeWidth: null };
}

function renderStickerPreviewSvg(sticker, size = 30, overrides = {}) {
  const packId = normalizePackId(sticker.packId || 'tabler');
  const defaults = getDefaultStyleAndStroke(packId);
  return getStickerSvg(sticker, {
    size,
    color: '#111827',
    style: overrides.style ?? defaults.style,
    strokeWidth: overrides.strokeWidth !== undefined ? overrides.strokeWidth : defaults.strokeWidth,
  });
}

async function resolveFavoriteStickers(query = '') {
  const resolved = await Promise.all(
    stickerFavorites.map(async (key) => {
      const idx = key.indexOf(':');
      if (idx <= 0) return null;
      const pid = key.slice(0, idx);
      const sid = key.slice(idx + 1);
      return resolveSticker(pid, sid);
    })
  );
  let list = resolved.filter(Boolean);
  const q = query.trim().toLowerCase();
  if (q) {
    list = list.filter(s =>
      (s.name || '').toLowerCase().includes(q) ||
      (s.id || '').toLowerCase().includes(q) ||
      (s.tags || '').toLowerCase().includes(q)
    );
  }
  return list;
}

/**
 * Toggle the desktop collapsible Stickers & Graphics left drawer.
 */
function toggleStickerDrawer(forceOpen = null) {
  if (isMobileViewport()) {
    showIconPicker();
    return;
  }
  const drawer = $('#sticker-drawer');
  const railBtn = $('#add-icon');
  if (!drawer) {
    showIconPicker();
    return;
  }
  const willOpen = forceOpen === null ? drawer.classList.contains('hidden') : Boolean(forceOpen);
  drawer.classList.toggle('hidden', !willOpen);
  railBtn?.classList.toggle('active', willOpen);
  if (willOpen) {
    renderStickerDrawerPacks();
    refreshStickerDrawer();
    setTimeout(() => $('#sticker-drawer-search')?.focus(), 50);
  }
}

function closeStickerDrawer() {
  $('#sticker-drawer')?.classList.add('hidden');
  $('#add-icon')?.classList.remove('active');
}

function renderStickerDrawerPacks() {
  const container = $('#sticker-drawer-packs');
  if (!container) return;

  const pills = [
    ...STICKER_PACKS.map(p => ({ id: p.id, label: PACK_PILL_LABELS[p.id] || p.shortLabel || p.label })),
    { id: 'favorites', label: `★ Favs${stickerFavorites.length ? ` (${stickerFavorites.length})` : ''}` },
  ];

  container.innerHTML = pills.map(p => {
    const active = drawerSelectedPacks.has(p.id);
    return `<button type="button" class="pack-pill${active ? ' active' : ''}" data-pack="${p.id}" aria-pressed="${active ? 'true' : 'false'}">${p.label}</button>`;
  }).join('');

  const searchInput = $('#sticker-drawer-search');
  if (searchInput) {
    searchInput.placeholder = getStickerSearchPlaceholder(drawerSelectedPacks);
  }

  container.querySelectorAll('.pack-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      togglePackInSet(drawerSelectedPacks, btn.dataset.pack);
      drawerActiveCategory = 'All';
      drawerVisibleLimit = STICKER_PAGE_LIMIT;
      renderStickerDrawerPacks();
      refreshStickerDrawer();
    });
  });
}

async function refreshStickerDrawer() {
  const grid = $('#sticker-drawer-grid');
  const catsContainer = $('#sticker-drawer-categories');
  const countEl = $('#sticker-drawer-count');
  if (!grid) return;

  const reqId = ++drawerRequestSeq;
  const query = drawerSearchQuery.trim();

  grid.innerHTML = '<div class="text-xs text-gray-400 text-center py-8">Loading stickers…</div>';

  try {
    const {
      items: slice,
      totalCount,
      categories,
      resolvedCategory,
      isFavoritesOnly,
    } = await queryStickersForSelection({
      query,
      selectedPacks: drawerSelectedPacks,
      activeCategory: drawerActiveCategory,
      limit: drawerVisibleLimit,
    });
    if (reqId !== drawerRequestSeq) return;

    drawerActiveCategory = resolvedCategory;

    if (countEl) {
      countEl.textContent = totalCount ? `(${totalCount.toLocaleString()})` : '';
    }

    // Render category chips when browsing a single pack with multiple categories
    if (catsContainer) {
      if (!query && categories.length > 1) {
        const allCats = ['All', ...categories];
        catsContainer.innerHTML = allCats.map(cat => {
          const active = cat === drawerActiveCategory;
          const cls = active
            ? 'bg-blue-600 text-white border-blue-600'
            : 'bg-gray-100 text-gray-600 border-transparent hover:bg-gray-200';
          return `<button type="button" class="drawer-cat-chip flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium border whitespace-nowrap ${cls}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`;
        }).join('');
        catsContainer.querySelectorAll('.drawer-cat-chip').forEach(btn => {
          btn.addEventListener('click', () => {
            drawerActiveCategory = btn.dataset.cat;
            drawerVisibleLimit = STICKER_PAGE_LIMIT;
            refreshStickerDrawer();
          });
        });
      } else {
        catsContainer.innerHTML = '';
      }
    }

    if (slice.length === 0) {
      grid.innerHTML = `<div class="text-xs text-gray-400 text-center py-8">${
        isFavoritesOnly && !query
          ? 'Star any sticker to save it to Favorites.'
          : 'No matching stickers found.'
      }</div>`;
      return;
    }

    const tilesHtml = slice.map((item, idx) => {
      const svgPreview = renderStickerPreviewSvg(item, 28);
      const displayName = (item.name || item.id).replace(/[-_]/g, ' ');
      const isFav = isStickerFavorite(item);
      const starFill = isFav ? 'fill="#f59e0b" stroke="#f59e0b"' : 'fill="none" stroke="currentColor"';
      return `<button type="button" class="sticker-drawer-tile group relative flex flex-col items-center gap-1 p-1.5 rounded-lg border border-gray-100 hover:border-blue-300 hover:bg-blue-50/50 transition-colors cursor-pointer bg-white" data-idx="${idx}" data-pack="${escapeHtml(item.packId)}" title="${escapeHtml(displayName)} (${escapeHtml(item.packId)})">
        <span class="sticker-fav-btn absolute top-0.5 right-0.5 w-4 h-4 flex items-center justify-center rounded-full opacity-0 group-hover:opacity-100 ${isFav ? '!opacity-100' : ''} hover:bg-amber-50 transition-opacity" data-idx="${idx}" title="${isFav ? 'Remove favorite' : 'Favorite'}">
          <svg class="w-2.5 h-2.5 text-gray-400" ${starFill} viewBox="0 0 24 24" stroke-width="2"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/></svg>
        </span>
        <div class="w-8 h-8 flex items-center justify-center text-gray-900">${svgPreview}</div>
        <span class="text-[9.5px] text-gray-500 leading-tight text-center truncate w-full">${escapeHtml(displayName)}</span>
      </button>`;
    }).join('');

    const moreBtnHtml = totalCount > slice.length
      ? `<button type="button" id="sticker-drawer-more" class="w-full mt-2 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200">Show more (${(totalCount - slice.length).toLocaleString()} left)</button>`
      : '';

    grid.innerHTML = `<div class="grid grid-cols-3 gap-1.5">${tilesHtml}</div>${moreBtnHtml}`;

    grid.querySelectorAll('.sticker-drawer-tile').forEach(btn => {
      btn.addEventListener('click', () => {
        const sticker = slice[Number(btn.dataset.idx)];
        if (sticker) addStickerElement(sticker);
      });
    });

    grid.querySelectorAll('.sticker-fav-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const sticker = slice[Number(btn.dataset.idx)];
        if (sticker) toggleStickerFavorite(sticker);
      });
    });

    $('#sticker-drawer-more')?.addEventListener('click', () => {
      drawerVisibleLimit += STICKER_PAGE_LIMIT;
      refreshStickerDrawer();
    });
  } catch (err) {
    if (reqId !== drawerRequestSeq) return;
    console.warn('[Stickers] Drawer load failed:', err);
    grid.innerHTML = '<div class="text-xs text-red-500 text-center py-8">Failed to load sticker pack.</div>';
  }
}

/**
 * Show the modal icon/sticker picker dialog (used on mobile & fallback).
 */
function showIconPicker() {
  const dialog = $('#icon-picker-dialog');
  if (!dialog) return;

  const searchInput = $('#icon-picker-search');
  if (searchInput) searchInput.value = '';
  modalSearchQuery = '';
  modalSelectedPacks.clear();
  modalActiveCategory = 'All';
  modalVisibleLimit = STICKER_PAGE_LIMIT;

  renderModalStickerPacks();
  refreshModalStickerPicker();
  dialog.classList.remove('hidden');

  if (window.innerWidth >= 768 && searchInput) {
    setTimeout(() => searchInput.focus(), 80);
  }
}

function hideIconPicker() {
  $('#icon-picker-dialog')?.classList.add('hidden');
}

function renderModalStickerPacks() {
  const container = $('#icon-picker-packs');
  if (!container) return;
  const pills = [
    ...STICKER_PACKS.map(p => ({ id: p.id, label: PACK_PILL_LABELS[p.id] || p.shortLabel || p.label })),
    { id: 'favorites', label: `★ Favs${stickerFavorites.length ? ` (${stickerFavorites.length})` : ''}` },
  ];
  container.innerHTML = pills.map(p => {
    const active = modalSelectedPacks.has(p.id);
    return `<button type="button" class="pack-pill${active ? ' active' : ''}" data-pack="${p.id}" aria-pressed="${active ? 'true' : 'false'}">${p.label}</button>`;
  }).join('');

  const searchInput = $('#icon-picker-search');
  if (searchInput) {
    searchInput.placeholder = getStickerSearchPlaceholder(modalSelectedPacks);
  }

  container.querySelectorAll('.pack-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      togglePackInSet(modalSelectedPacks, btn.dataset.pack);
      modalActiveCategory = 'All';
      modalVisibleLimit = STICKER_PAGE_LIMIT;
      renderModalStickerPacks();
      refreshModalStickerPicker();
    });
  });
}

async function refreshModalStickerPicker() {
  const grid = $('#icon-picker-grid');
  const catsContainer = $('#icon-picker-categories');
  if (!grid) return;

  const reqId = ++modalRequestSeq;
  const query = modalSearchQuery.trim();
  grid.innerHTML = '<div class="text-sm text-gray-400 text-center py-8">Loading stickers…</div>';

  try {
    const {
      items: slice,
      totalCount,
      categories,
      resolvedCategory,
      isFavoritesOnly,
    } = await queryStickersForSelection({
      query,
      selectedPacks: modalSelectedPacks,
      activeCategory: modalActiveCategory,
      limit: modalVisibleLimit,
    });
    if (reqId !== modalRequestSeq) return;

    modalActiveCategory = resolvedCategory;

    if (catsContainer) {
      if (!query && categories.length > 1) {
        const allCats = ['All', ...categories];
        catsContainer.innerHTML = allCats.map(cat => {
          const active = cat === modalActiveCategory;
          const cls = active ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200';
          return `<button type="button" class="icon-category-tab flex-shrink-0 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap ${cls}" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`;
        }).join('');
        catsContainer.querySelectorAll('.icon-category-tab').forEach(btn => {
          btn.addEventListener('click', () => {
            modalActiveCategory = btn.dataset.category;
            modalVisibleLimit = STICKER_PAGE_LIMIT;
            refreshModalStickerPicker();
          });
        });
      } else {
        catsContainer.innerHTML = '';
      }
    }

    if (slice.length === 0) {
      grid.innerHTML = `<div class="text-sm text-gray-400 text-center py-8">${
        isFavoritesOnly && !query
          ? 'Star any sticker to save it to Favorites.'
          : 'No stickers found'
      }</div>`;
      return;
    }

    const gridHtml = slice.map((item, idx) => {
      const svgPreview = renderStickerPreviewSvg(item, 32);
      const displayName = (item.name || item.id).replace(/[-_]/g, ' ');
      const isFav = isStickerFavorite(item);
      const starFill = isFav ? 'fill="orange" stroke="orange"' : 'fill="none" stroke="currentColor"';
      return `<button type="button" class="icon-grid-item relative flex flex-col items-center gap-1 p-2 rounded-lg hover:bg-gray-100 active:bg-gray-200 cursor-pointer border border-transparent hover:border-gray-200 transition-colors" data-idx="${idx}" data-pack="${escapeHtml(item.packId)}" title="${escapeHtml(displayName)} (${escapeHtml(item.packId)})">
        <span class="icon-fav-btn absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center rounded-full hover:bg-gray-200 transition-colors" data-idx="${idx}">
          <svg class="w-3 h-3 text-gray-400 hover:text-orange-400" ${starFill} viewBox="0 0 24 24" stroke-width="2"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/></svg>
        </span>
        <div class="w-10 h-10 flex items-center justify-center">${svgPreview}</div>
        <span class="text-[10px] text-gray-500 leading-tight text-center truncate w-full">${escapeHtml(displayName)}</span>
      </button>`;
    }).join('');

    const moreBtnHtml = totalCount > slice.length
      ? `<button type="button" id="icon-picker-more" class="w-full mt-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200">Show more (${(totalCount - slice.length).toLocaleString()} left)</button>`
      : '';

    grid.innerHTML = `<div class="grid grid-cols-5 sm:grid-cols-6 gap-2">${gridHtml}</div>${moreBtnHtml}`;

    grid.querySelectorAll('.icon-grid-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const sticker = slice[Number(btn.dataset.idx)];
        if (sticker) {
          addStickerElement(sticker);
          hideIconPicker();
        }
      });
    });
    grid.querySelectorAll('.icon-fav-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const sticker = slice[Number(btn.dataset.idx)];
        if (sticker) toggleStickerFavorite(sticker);
      });
    });
    $('#icon-picker-more')?.addEventListener('click', () => {
      modalVisibleLimit += STICKER_PAGE_LIMIT;
      refreshModalStickerPicker();
    });
  } catch (err) {
    if (reqId !== modalRequestSeq) return;
    grid.innerHTML = '<div class="text-sm text-red-500 text-center py-8">Failed to load stickers</div>';
  }
}

// =========================================================================
// Right Inspector Sticker Controls (Weight / Style + Swap Browser)
// =========================================================================

/**
 * Re-generate self-contained svgMarkup for an element after changing its
 * strokeWidth or style so saved labels stay accurate offline.
 */
async function updateSelectedStickerAppearance(elementId, changes) {
  const el = state.elements.find(item => item.id === elementId);
  if (!el || (el.type !== 'icon' && el.type !== 'emoji')) return;

  const isEmoji = el.type === 'emoji';
  const packId = normalizePackId(el.packId || (isEmoji ? 'openmoji' : 'tabler'));
  const stickerId = el.stickerId || (isEmoji ? (el.emojiHexcode || el.emojiName) : el.iconName);
  const nextStyle = isEmoji
    ? (changes.emojiStyle ?? el.emojiStyle ?? 'bold')
    : (changes.iconStyle ?? el.iconStyle ?? 'outline');
  const nextStroke = changes.strokeWidth !== undefined ? changes.strokeWidth : el.strokeWidth;

  let stickerObj = null;
  const cachedPack = getCachedPack(packId);
  if (cachedPack && stickerId) {
    stickerObj = cachedPack.byId.get(stickerId) || null;
  }
  if (!stickerObj && packId === 'tabler' && Array.isArray(el.iconPaths)) {
    stickerObj = {
      id: stickerId,
      packId: 'tabler',
      renderKind: 'tabler',
      paths: el.iconPaths,
      filledPaths: el.iconFilledPaths || null,
    };
  } else if (!stickerObj && packId === 'openmoji' && el.emojiSvgContent) {
    stickerObj = {
      id: stickerId,
      packId: 'openmoji',
      renderKind: 'openmoji',
      svgContent: el.emojiSvgContent,
    };
  } else if (!stickerObj && stickerId) {
    stickerObj = await resolveSticker(packId, stickerId).catch(() => null);
  }

  const nextChanges = { ...changes };
  if (stickerObj) {
    nextChanges.svgMarkup = getStickerMarkupForStorage(stickerObj, {
      size: 256,
      color: '#000000',
      strokeWidth: nextStroke,
      style: nextStyle,
    });
  }

  modifyElement(elementId, nextChanges);
}

/**
 * Populate the right-hand Sticker Properties panel (preview, pack badge,
 * lock ratio, line weight / style controls, and lazy swap browser).
 */
function updateStickerPropertiesUI(element) {
  const isEmoji = element.type === 'emoji';
  const packId = normalizePackId(element.packId || (isEmoji ? 'openmoji' : 'tabler'));
  const packMeta = STICKER_PACKS.find(p => p.id === packId);
  const stickerName = (isEmoji ? element.emojiName : element.iconName) || element.stickerId || 'Sticker';
  const currentStyle = isEmoji
    ? (element.emojiStyle || 'bold')
    : (element.iconStyle || (packId === 'phosphor' ? 'bold' : packId === 'health' ? 'filled' : 'outline'));
  const currentStroke = element.strokeWidth ?? (
    packId === 'tabler' ? STROKE_WEIGHT_PRESETS.tabler.bold
    : packId === 'openmoji' ? STROKE_WEIGHT_PRESETS.openmoji.bold
    : null
  );

  // Header summary
  const nameEl = $('#prop-sticker-name');
  const badgeEl = $('#prop-sticker-pack-badge');
  const previewEl = $('#prop-sticker-preview');
  const lockEl = $('#prop-icon-lock-ratio');
  if (nameEl) nameEl.textContent = stickerName.replace(/[-_]/g, ' ');
  if (badgeEl) badgeEl.textContent = packMeta ? packMeta.label : packId;
  if (lockEl) lockEl.checked = element.lockAspectRatio !== false;

  if (previewEl) {
    const cachedPack = getCachedPack(packId);
    const stickerId = element.stickerId || (isEmoji ? (element.emojiHexcode || element.emojiName) : element.iconName);
    const liveSticker = cachedPack?.byId?.get(stickerId) || (
      packId === 'tabler' && element.iconPaths
        ? { packId: 'tabler', renderKind: 'tabler', paths: element.iconPaths, filledPaths: element.iconFilledPaths }
        : packId === 'openmoji' && element.emojiSvgContent
          ? { packId: 'openmoji', renderKind: 'openmoji', svgContent: element.emojiSvgContent }
          : null
    );
    if (liveSticker) {
      previewEl.innerHTML = getStickerSvg(liveSticker, {
        size: 24,
        color: '#111827',
        strokeWidth: currentStroke,
        style: currentStyle,
        scopeId: `prev_${element.id}`,
      });
    } else if (element.svgMarkup) {
      previewEl.innerHTML = element.svgMarkup.replace(/width="[^"]*"/, 'width="24"').replace(/height="[^"]*"/, 'height="24"');
    } else {
      previewEl.innerHTML = '';
    }
  }

  // Dynamic Line Weight & Style Controls
  const presetsEl = $('#sticker-weight-presets');
  const sliderRow = $('#sticker-stroke-slider-row');
  const sliderEl = $('#prop-sticker-stroke-slider');
  const valueEl = $('#prop-sticker-stroke-value');

  if (presetsEl) {
    presetsEl.innerHTML = '';

    if (packId === 'tabler') {
      const hasFill = Array.isArray(element.iconFilledPaths) && element.iconFilledPaths.length > 0;
      const presets = [
        { label: 'Thin', weight: 1.5, style: 'outline' },
        { label: 'Regular', weight: 2.0, style: 'outline' },
        { label: 'Bold', weight: 2.75, style: 'outline' },
        { label: 'Heavy', weight: 3.5, style: 'outline' },
        { label: 'Filled', weight: null, style: 'filled', disabled: !hasFill },
      ];
      for (const p of presets) {
        const isActive = p.style === 'filled'
          ? currentStyle === 'filled'
          : (currentStyle !== 'filled' && Math.abs((currentStroke ?? 2.75) - p.weight) < 0.05);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `weight-preset-btn${isActive ? ' active' : ''}`;
        btn.dataset.weightPreset = p.label.toLowerCase();
        btn.textContent = p.label;
        if (p.disabled) {
          btn.disabled = true;
          btn.title = 'No filled variant for this icon';
        }
        btn.addEventListener('click', () => {
          saveHistory();
          if (p.style === 'filled') {
            updateSelectedStickerAppearance(element.id, { iconStyle: 'filled' });
          } else {
            updateSelectedStickerAppearance(element.id, { iconStyle: 'outline', strokeWidth: p.weight });
          }
        });
        presetsEl.appendChild(btn);
      }

      if (sliderRow && sliderEl) {
        sliderRow.classList.toggle('hidden', currentStyle === 'filled');
        sliderEl.min = '1.0';
        sliderEl.max = '4.5';
        sliderEl.step = '0.25';
        sliderEl.value = String(currentStroke ?? 2.75);
      }
      if (valueEl) {
        valueEl.textContent = currentStyle === 'filled' ? 'Filled' : `${Number(currentStroke ?? 2.75).toFixed(2)}px`;
      }
    } else if (packId === 'phosphor') {
      const variants = [
        { label: 'Regular', style: 'regular' },
        { label: 'Bold', style: 'bold' },
        { label: 'Filled', style: 'filled' },
      ];
      for (const v of variants) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `weight-preset-btn${currentStyle === v.style ? ' active' : ''}`;
        btn.dataset.weightPreset = v.style;
        btn.textContent = v.label;
        btn.addEventListener('click', () => {
          saveHistory();
          updateSelectedStickerAppearance(element.id, { iconStyle: v.style });
        });
        presetsEl.appendChild(btn);
      }
      sliderRow?.classList.add('hidden');
      if (valueEl) valueEl.textContent = currentStyle.charAt(0).toUpperCase() + currentStyle.slice(1);
    } else if (packId === 'openmoji') {
      const presets = [
        { label: 'Regular', weight: 2.5 },
        { label: 'Bold', weight: 3.5 },
        { label: 'Heavy', weight: 4.5 },
      ];
      for (const p of presets) {
        const isActive = Math.abs((currentStroke ?? 3.5) - p.weight) < 0.05;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `weight-preset-btn${isActive ? ' active' : ''}`;
        btn.dataset.weightPreset = p.label.toLowerCase();
        btn.textContent = p.label;
        btn.addEventListener('click', () => {
          saveHistory();
          updateSelectedStickerAppearance(element.id, { emojiStyle: p.label.toLowerCase(), strokeWidth: p.weight });
        });
        presetsEl.appendChild(btn);
      }
      if (sliderRow && sliderEl) {
        sliderRow.classList.remove('hidden');
        sliderEl.min = '1.5';
        sliderEl.max = '5.0';
        sliderEl.step = '0.25';
        sliderEl.value = String(currentStroke ?? 3.5);
      }
      if (valueEl) valueEl.textContent = `${Number(currentStroke ?? 3.5).toFixed(2)}px`;
    } else if (packId === 'health') {
      const variants = [
        { label: 'Outline', style: 'outline' },
        { label: 'Filled', style: 'filled' },
      ];
      for (const v of variants) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `weight-preset-btn${currentStyle === v.style ? ' active' : ''}`;
        btn.dataset.weightPreset = v.style;
        btn.textContent = v.label;
        btn.addEventListener('click', () => {
          saveHistory();
          updateSelectedStickerAppearance(element.id, { iconStyle: v.style });
        });
        presetsEl.appendChild(btn);
      }
      sliderRow?.classList.add('hidden');
      if (valueEl) valueEl.textContent = currentStyle.charAt(0).toUpperCase() + currentStyle.slice(1);
    } else {
      presetsEl.innerHTML = '<span class="text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md">Thermal-tuned bold monochrome</span>';
      sliderRow?.classList.add('hidden');
      if (valueEl) valueEl.textContent = 'Bold';
    }
  }

  // Sync swap browser pack tabs & grid
  buildInlineIconCategoryTabs();
  refreshInlineStickerGrid();
}

function buildInlineIconCategoryTabs() {
  const container = $('#inline-icon-categories');
  if (!container) return;

  const pills = STICKER_PACKS.map(p => ({
    id: p.id,
    label: PACK_PILL_LABELS[p.id] || p.shortLabel || p.label,
  }));

  container.innerHTML = pills.map(p => {
    const isActive = inlineSelectedPacks.has(p.id);
    const cls = isActive ? 'bg-gray-900 text-white hover:bg-gray-800' : 'bg-gray-100 text-gray-700 hover:bg-gray-200';
    return `<button type="button" class="inline-icon-cat-tab flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${cls} whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-1" data-pack="${p.id}" aria-pressed="${isActive ? 'true' : 'false'}">${p.label}</button>`;
  }).join('');

  const searchInput = $('#inline-icon-search');
  if (searchInput) {
    searchInput.placeholder = getStickerSearchPlaceholder(inlineSelectedPacks, 'to swap');
  }

  container.querySelectorAll('.inline-icon-cat-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      togglePackInSet(inlineSelectedPacks, btn.dataset.pack);
      inlineVisibleLimit = 90;
      buildInlineIconCategoryTabs();
      refreshInlineStickerGrid();
    });
  });
}

async function refreshInlineStickerGrid() {
  const container = $('#inline-icon-grid');
  if (!container) return;

  const reqId = ++inlineRequestSeq;
  const searchInput = $('#inline-icon-search');
  const query = searchInput ? searchInput.value.trim() : '';
  const element = getSelected();

  container.innerHTML = '<div class="text-xs text-gray-400 text-center py-4">Loading…</div>';

  try {
    const { items: slice } = await queryStickersForSelection({
      query,
      selectedPacks: inlineSelectedPacks,
      activeCategory: 'All',
      limit: inlineVisibleLimit,
    });
    if (reqId !== inlineRequestSeq) return;

    if (!slice || slice.length === 0) {
      container.innerHTML = '<div class="text-xs text-gray-400 text-center py-4">No stickers found</div>';
      return;
    }

    const activePack = element ? normalizePackId(element.packId || (element.type === 'emoji' ? 'openmoji' : 'tabler')) : '';
    const activeId = element ? (element.stickerId || element.iconName || element.emojiHexcode || element.emojiName) : '';

    const gridHtml = slice.map((item, idx) => {
      const svgPreview = renderStickerPreviewSvg(item, 24);
      const displayName = (item.name || item.id).replace(/[-_]/g, ' ');
      const isSelected = activePack === normalizePackId(item.packId) && activeId === (item.id || item.hexcode || item.name);
      const selectedClass = isSelected ? ' ring-2 ring-blue-400 bg-blue-50' : '';
      return `<button type="button" class="inline-icon-item flex flex-col items-center gap-0.5 p-1.5 rounded-lg hover:bg-gray-100 active:bg-gray-200 cursor-pointer border border-transparent hover:border-gray-200 transition-colors${selectedClass}" data-idx="${idx}" data-pack="${escapeHtml(item.packId)}" title="${escapeHtml(displayName)} (${escapeHtml(item.packId)})">
        <div class="w-6 h-6 flex items-center justify-center">${svgPreview}</div>
        <span class="text-[9px] text-gray-500 leading-tight text-center truncate w-full">${escapeHtml(displayName)}</span>
      </button>`;
    }).join('');

    container.innerHTML = `<div class="grid grid-cols-5 gap-1">${gridHtml}</div>`;

    container.querySelectorAll('.inline-icon-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const sticker = slice[Number(btn.dataset.idx)];
        if (sticker) swapSymbol(sticker);
      });
    });
  } catch (err) {
    if (reqId !== inlineRequestSeq) return;
    container.innerHTML = '<div class="text-xs text-red-500 text-center py-4">Failed to load pack</div>';
  }
}

/**
 * Swap the selected sticker/icon/emoji element's data while preserving position/size/rotation.
 */
function swapSymbol(newSticker, explicitStyle = null) {
  const element = getSelected();
  if (!element || (element.type !== 'icon' && element.type !== 'emoji')) return;

  const packId = normalizePackId(newSticker.packId || (newSticker.hexcode ? 'openmoji' : 'tabler'));
  const defaults = getDefaultStyleAndStroke(packId);
  const style = explicitStyle || defaults.style;
  const strokeWidth = defaults.strokeWidth;
  const svgMarkup = getStickerMarkupForStorage(newSticker, {
    size: 256,
    color: '#000000',
    strokeWidth,
    style,
  });

  saveHistory();

  state.elements = state.elements.map(el => {
    if (el.id !== element.id) return el;

    const base = {
      id: el.id,
      zone: el.zone,
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
      rotation: el.rotation,
      flipX: el.flipX,
      flipY: el.flipY,
      lockAspectRatio: el.lockAspectRatio !== false,
      packId,
      stickerId: newSticker.id || newSticker.hexcode || newSticker.name,
      strokeWidth,
      svgMarkup,
    };

    if (packId === 'openmoji') {
      return {
        ...base,
        type: 'emoji',
        emojiName: newSticker.name || newSticker.id,
        emojiHexcode: newSticker.hexcode || newSticker.id,
        emojiCategory: newSticker.category || '',
        emojiSvgContent: newSticker.svgContent || null,
        emojiTags: newSticker.tags || '',
        emojiStyle: style,
      };
    }

    return {
      ...base,
      type: 'icon',
      iconName: newSticker.name || newSticker.id,
      iconCategory: newSticker.category || '',
      iconPaths: newSticker.paths || null,
      iconFilledPaths: newSticker.filledPaths || null,
      iconTags: newSticker.tags || '',
      iconStyle: style,
    };
  });

  state.renderer.clearCache(element.id);
  autoCloneIfEnabled();
  render();
  updatePropertiesPanel();
  setStatus(`Swapped to "${newSticker.name || newSticker.id}"`);
}

function swapIcon(icon, style = null) {
  swapSymbol(icon, style);
}

/**
 * Add any sticker from any of the 8 lazy packs to the canvas.
 */
function addStickerElement(sticker, options = {}) {
  saveHistory();
  const packId = normalizePackId(options.packId || sticker.packId || (sticker.hexcode ? 'openmoji' : 'tabler'));
  const defaults = getDefaultStyleAndStroke(packId);
  const style = options.style ?? defaults.style;
  const strokeWidth = options.strokeWidth !== undefined ? options.strokeWidth : defaults.strokeWidth;
  const svgMarkup = getStickerMarkupForStorage(sticker, {
    size: 256,
    color: '#000000',
    strokeWidth,
    style,
  });

  const dims = state.renderer.getSingleLabelDimensions();
  const size = options.size ?? Math.max(36, Math.round(Math.min(dims.width, dims.height) * 0.65));
  const x = options.x ?? Math.round((dims.width - size) / 2);
  const y = options.y ?? Math.round((dims.height - size) / 2);

  const element = packId === 'openmoji'
    ? createEmojiElement(sticker, {
        x, y, width: size, height: size,
        zone: state.activeZone,
        packId,
        strokeWidth,
        emojiStyle: style,
        svgMarkup,
      })
    : createIconElement(sticker, {
        x, y, width: size, height: size,
        zone: state.activeZone,
        packId,
        strokeWidth,
        iconStyle: style,
        svgMarkup,
      });

  state.elements.push(element);
  autoCloneIfEnabled();
  selectElement(element.id);
  setStatus(`Sticker "${sticker.name || sticker.id}" added`);
  return element;
}

function addIconElement(icon, style = null) {
  return addStickerElement(icon, { style: style ?? undefined });
}

function addEmojiElement(emoji, style = null) {
  return addStickerElement(emoji, { packId: 'openmoji', style: style ?? undefined });
}

/**
 * Show printer model selection prompt for unrecognized devices
 * @param {string} deviceName - The connected device name
 */
function showPrinterModelPrompt(deviceName) {
  const dialog = $('#printer-model-prompt');
  if (!dialog) return;

  const select = $('#prompt-model-select');
  const confirmBtn = $('#prompt-model-confirm');

  // Reset state
  select.value = '';
  confirmBtn.disabled = true;
  $('#prompt-device-name').textContent = deviceName;

  // Store device name for confirm handler
  dialog._deviceName = deviceName;

  // Show dialog
  dialog.classList.remove('hidden');
}

// Wire up model prompt listeners on page load
function initPrinterModelPrompt() {
  const dialog = $('#printer-model-prompt');
  if (!dialog) return;

  const select = $('#prompt-model-select');
  const confirmBtn = $('#prompt-model-confirm');

  select.addEventListener('change', () => {
    confirmBtn.disabled = !select.value;
  });

  confirmBtn.addEventListener('click', () => {
    const model = select.value;
    const deviceName = dialog._deviceName || '';
    if (!model) return;

    // Save the mapping for this device
    if (deviceName) saveDeviceMapping(deviceName, model);

    // Update current print settings
    state.printSettings.printerModel = model;

    // Update status
    const modelDesc = getPrinterDescription(deviceName, model);
    setStatus(`Connected: ${deviceName} (${modelDesc})`);

    // Initialize tape width for tape printers
    if (isTapePrinter(deviceName, model)) {
      const savedTapeWidth = loadTapeWidthForDevice(deviceName);
      const defaultWidth = isA30Printer(deviceName, model) ? 15 : 12;
      state.tapeWidth = savedTapeWidth || defaultWidth;
      $('#tape-width').value = state.tapeWidth;
      $('#mobile-tape-width').value = state.tapeWidth;
    }

    // Update label sizes based on printer type
    updateLabelSizeDropdown(deviceName, model);
    updateLengthAdjustButtons();

    // Close dialog
    dialog.classList.add('hidden');
  });
}

/**
 * Handle connect button click
 * @param {MouseEvent} event - Click event (shift+click shows all devices)
 */
async function handleConnect(event) {
  // Check if printing is supported in this browser
  if (!state.canPrint) {
    alert('Printing is not available in this browser.\n\nPlease use Chrome, Edge, or Opera on desktop for Bluetooth printing.');
    return;
  }

  // Shift+Click bypasses device filter to show all Bluetooth devices
  const showAllDevices = event?.shiftKey ?? false;
  if (showAllDevices) {
    console.log('Shift+Click detected: will show all Bluetooth devices');
  }

  const btn = $('#connect-btn');
  const originalText = btn.textContent;

  try {
    btn.disabled = true;
    btn.textContent = 'Connecting...';
    setStatus(showAllDevices ? 'Select your printer (showing all devices)' : 'Select printer with signal indicator (📶)');

    const isBLE = state.connectionType === 'ble';

    if (isBLE) {
      if (!BLETransport.isAvailable()) {
        throw new Error('Bluetooth is not supported');
      }
      state.transport = BLETransport.getShared();
    } else {
      if (!USBTransport.isAvailable()) {
        throw new Error('USB is not supported');
      }
      state.transport = USBTransport.getShared();
    }

    // Pass last printer name for auto-reconnect (BLE only)
    const lastPrinterName = isBLE ? getString(KEYS.LAST_PRINTER, null) : null;
    const onStatus = (phase, message) => {
      setStatus(message);
      if (phase === 'waiting' || phase === 'retrying') {
        btn.textContent = `Connecting to ${lastPrinterName}...`;
      }
    };
    await state.transport.connect({ showAllDevices, lastPrinterName, onStatus });

    if (!state.transport.isConnected()) {
      throw new Error('Connection failed');
    }

    updateConnectionStatus(true);

    // Check device recognition and handle accordingly
    const deviceName = state.transport.getDeviceName?.() || '';

    // Remember this printer for next session auto-reconnect
    if (deviceName) {
      setString(KEYS.LAST_PRINTER, deviceName);
    }

    const recognized = isDeviceRecognized(deviceName);
    const savedModel = getSavedDeviceModel(deviceName);
    const printerModel = state.printSettings.printerModel;

    // Determine effective model: auto-detect for recognized devices, else saved mapping > print settings
    let effectiveModel = printerModel;
    if (recognized) {
      // Device is recognized - use auto-detection (ignore saved model which may be outdated)
      effectiveModel = 'auto';
      state.printSettings.printerModel = 'auto';
      $('#printer-model').value = 'auto';  // Update dropdown to match
    } else if (savedModel && printerModel === 'auto') {
      // Unrecognized device with saved mapping - use saved model
      state.printSettings.printerModel = savedModel;
      effectiveModel = savedModel;
    }

    // Show detected/configured model in status
    const modelDesc = getPrinterDescription(deviceName, effectiveModel);
    if (recognized || savedModel || printerModel !== 'auto') {
      setStatus(`Connected: ${deviceName} (${modelDesc})`);
    } else {
      // Device not recognized and no saved preference - prompt user
      setStatus(`Connected: ${deviceName} - Please select printer model`);
      showPrinterModelPrompt(deviceName);
    }

    // Initialize tape width for tape printers
    if (isTapePrinter(deviceName, effectiveModel)) {
      const savedTapeWidth = loadTapeWidthForDevice(deviceName);
      const defaultWidth = isA30Printer(deviceName, effectiveModel) ? 15 : 12;
      state.tapeWidth = savedTapeWidth || defaultWidth;
      $('#tape-width').value = state.tapeWidth;
      $('#mobile-tape-width').value = state.tapeWidth;
    }

    // Update label sizes based on printer type
    updateLabelSizeDropdown(deviceName, effectiveModel);
    updateLengthAdjustButtons();

    // Update printer info UI
    updatePrinterInfoUI(deviceName, effectiveModel);

    // Set up printer info callback and query status (BLE only)
    if (isBLE && state.transport.onPrinterInfo !== undefined) {
      state.transport.onPrinterInfo = updatePrinterInfoFromQuery;

      // Query printer info after a short delay
      setTimeout(async () => {
        try {
          await state.transport.queryAll();
        } catch (e) {
          console.warn('Failed to query printer info:', e.message);
        }
      }, 500);
    }

  } catch (error) {
    logError(error, 'handleConnect');
    setStatus(error.message || 'Connection failed');
    btn.textContent = originalText;
    updateConnectionStatus(false);
  } finally {
    btn.disabled = false;
  }
}

/**
 * Handle print button click
 */
async function handlePrint() {
  const btn = $('#print-btn');
  const originalText = btn.textContent;
  const { density, copies, feed, printerModel } = state.printSettings;

  try {
    btn.disabled = true;

    if (!state.transport || !state.transport.isConnected()) {
      setStatus('Connecting...');
      await handleConnect();

      if (!state.transport || !state.transport.isConnected()) {
        throw new Error('Please connect to printer first');
      }
    }

    btn.textContent = 'Printing...';

    // Substitute template fields if template data is loaded
    const elements = state.templateData.length > 0
      ? substituteFields(state.elements, state.templateData[0])
      : state.elements;

    // Evaluate instant expressions (date/time, etc.)
    const elementsToRender = evaluateExpressions(elements);

    // Ensure all Google Fonts used on this label are fully loaded before rasterizing
    await ensureAllElementFontsLoaded(elementsToRender);

    // Render to raster (use raw format for rotated printers like D-series and P12)
    const deviceName = state.transport.getDeviceName?.() || '';
    const deviceInfo = getDeviceInfo(deviceName, printerModel);
    const printerWidth = getPrinterWidthBytes(deviceName, printerModel);
    const printerDpi = deviceInfo.dpi;
    const printerAlignment = getPrinterAlignment(deviceName, printerModel);
    // Force threshold mode for TSPL printers (shipping labels need crisp barcodes)
    // Auto-detection can incorrectly choose dithering due to anti-aliased edges
    let ditherMode = getDitherMode(elementsToRender);
    if (ditherMode === 'auto' && isTSPLPrinter(deviceName, printerModel)) {
      ditherMode = 'threshold';
      console.log('TSPL printer: forcing threshold mode for crisp barcodes');
    }
    const rasterData = isRotatedPrinter(deviceName, printerModel)
      ? state.renderer.getRasterDataRaw(elementsToRender, ditherMode, printerDpi, {
          maxHeightDots: deviceInfo.maxPrintheadDots,
        })
      : state.renderer.getRasterData(elementsToRender, printerWidth, printerDpi, ditherMode, printerAlignment);

    if (rasterData.croppedVertically) {
      console.info(
        `D50 printhead center-crop: ${rasterData.uncroppedHeight} -> ${rasterData.heightLines} dots ` +
        `(centered 18mm printable band on ${state.labelSize.height}mm label)`
      );
    }

    // Reset BLE print failure tracking before transmitting
    state.lastPrintFailed = false;
    state.lastPrintError = null;

    // Print multiple copies if requested
    for (let copy = 1; copy <= copies; copy++) {
      const copyText = copies > 1 ? ` (${copy}/${copies})` : '';
      setStatus(`Printing${copyText}...`);

      await print(state.transport, rasterData, {
        isBLE: state.connectionType === 'ble',
        deviceName,
        printerModel,
        density,
        feed,
        onProgress: (progress) => {
          btn.textContent = `Printing... ${progress}%`;
          setStatus(`Printing${copyText}... ${progress}%`);
        },
      });

      if (state.lastPrintFailed) {
        break;
      }

      // Small delay between copies
      if (copy < copies) {
        await new Promise(r => setTimeout(r, 500));
      }
    }

    if (state.lastPrintFailed) {
      const errMsg = state.lastPrintError || 'Print failed on printer (check paper, cover, or printer status)';
      setStatus(errMsg);
      btn.textContent = originalText;
      return;
    }

    setStatus(copies > 1 ? `Printed ${copies} copies!` : 'Print complete!');
    btn.textContent = 'Print';

    // Auto-save label document on successful print
    try {
      const saved = persistCurrentLabel(state, { reason: 'print', thumbnail: captureThumbnailDataURL() });
      if (!saved) setStatus('Warning: Label could not be saved — storage may be full');
      renderSessionFilmstrip();
    } catch (e) { console.warn('[LabelStore] Auto-save after print failed:', e); }

  } catch (error) {
    logError(error, 'handlePrint');
    setStatus(error.message || 'Print failed');
    btn.textContent = originalText;
  } finally {
    btn.disabled = false;
  }
}

// ── Print queue (serializes print jobs) ────────────────────────────────
let printQueue = Promise.resolve();
let printQueueDepth = 0;

/**
 * Enqueue a print job so that concurrent requests are serialized.
 * @param {Function} printFn - The async print function to run (handlePrint or handlePrintSinglePreview)
 */
function enqueuePrint(printFn) {
  printQueueDepth++;

  if (printQueueDepth > 1) {
    setStatus(`Print queued (${printQueueDepth - 1} waiting)...`);
  }

  printQueue = printQueue.then(async () => {
    try {
      await printFn();
    } catch (e) {
      // Errors are already handled inside handlePrint / handlePrintSinglePreview
    } finally {
      printQueueDepth--;
      if (printQueueDepth > 0) {
        setStatus(`Starting next print job (${printQueueDepth} remaining)...`);
      }
    }
  });
}

/**
 * Show info dialog
 */
function showInfoDialog() {
  $('#info-dialog').classList.remove('hidden');
}

/**
 * Hide info dialog and mark as seen
 */
function hideInfoDialog() {
  $('#info-dialog').classList.add('hidden');
  setString(KEYS.INFO_SEEN, 'true');
}

/**
 * Check if info dialog should show on first visit
 */
function shouldShowInfoOnLoad() {
  return !getString(KEYS.INFO_SEEN, null);
}

/**
 * Show save dialog
 */
function showSaveDialog() {
  $('#save-dialog').classList.remove('hidden');
  $('#save-name').value = '';
  $('#save-name').focus();
}

/**
 * Hide save dialog
 */
function hideSaveDialog() {
  $('#save-dialog').classList.add('hidden');
}

/**
 * Save current design
 */
function handleSave() {
  const nameValidation = validateDesignName($('#save-name').value);
  if (!nameValidation.valid) {
    setStatus(nameValidation.error);
    return;
  }
  const name = nameValidation.sanitized;

  try {
    const designData = {
      elements: state.elements,
      labelSize: state.labelSize,
    };

    // Include template data if present
    if (state.templateFields.length > 0) {
      designData.isTemplate = true;
      designData.templateFields = state.templateFields;
    }
    if (state.templateData.length > 0) {
      designData.templateData = state.templateData;
    }

    // Include multi-label config if enabled
    if (state.multiLabel.enabled) {
      designData.multiLabel = { ...state.multiLabel };
    }

    saveDesign(name, designData);
    hideSaveDialog();

    // Also persist to the document store (non-blocking)
    try {
      const saved = persistCurrentLabel(state, { reason: 'manual', thumbnail: captureThumbnailDataURL() });
      if (!saved) setStatus('Warning: Label could not be saved — storage may be full');
    } catch (e) { console.warn('[LabelStore] Document persist on save failed:', e); }

    // Update current design name and mobile display
    state.currentDesignName = name;
    updateMobileLabelName();

    const templateInfo = state.templateData.length > 0
      ? ` (with ${state.templateData.length} data records)`
      : '';
    setStatus(`Design "${name}" saved${templateInfo}`);
  } catch (e) {
    showToast(e.message, 'error');
    setStatus(e.message);
  }
}

/**
 * Show load dialog
 */
function showLoadDialog() {
  const designs = listDesigns();
  const listEl = $('#design-list');

  if (designs.length === 0) {
    listEl.innerHTML = '<div class="text-sm text-gray-400 text-center py-8">No saved designs</div>';
  } else {
    listEl.innerHTML = designs.map(d => {
      // Build info badges
      const badges = [];
      if (d.hasImages) {
        badges.push('<span class="px-1.5 py-0.5 text-xs bg-blue-100 text-blue-700 rounded">🖼️</span>');
      }
      if (d.isTemplate) {
        badges.push('<span class="px-1.5 py-0.5 text-xs bg-purple-100 text-purple-700 rounded">Template</span>');
      }
      if (d.templateDataCount > 0) {
        badges.push(`<span class="px-1.5 py-0.5 text-xs bg-green-100 text-green-700 rounded">${d.templateDataCount} records</span>`);
      }
      if (d.isMultiLabel) {
        badges.push(`<span class="px-1.5 py-0.5 text-xs bg-orange-100 text-orange-700 rounded">${d.multiLabel.labelsAcross}-up</span>`);
      }

      const badgeHtml = badges.length > 0 ? `<div class="flex gap-1 mt-1">${badges.join('')}</div>` : '';

      return `
        <div class="design-item flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg cursor-pointer border border-gray-100 mb-2" data-name="${d.name}">
          <div class="flex-1">
            <div class="font-medium text-sm text-gray-900">${d.name}</div>
            <div class="text-xs text-gray-400">${d.labelSize.width}x${d.labelSize.height}mm · ${d.elementCount} elements</div>
            ${badgeHtml}
          </div>
          <button class="delete-design text-red-500 hover:text-red-700 text-xs px-2 py-1 ml-2" data-name="${d.name}">Delete</button>
        </div>
      `;
    }).join('');

    // Bind click handlers
    listEl.querySelectorAll('.design-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-design')) {
          e.stopPropagation();
          const name = e.target.dataset.name;
          if (confirm(`Delete "${name}"?`)) {
            deleteDesign(name);
            showLoadDialog(); // Refresh list
            setStatus(`Design "${name}" deleted`);
          }
          return;
        }
        handleLoad(item.dataset.name);
      });
    });
  }

  $('#load-dialog').classList.remove('hidden');
}

/**
 * Hide load dialog
 */
function hideLoadDialog() {
  $('#load-dialog').classList.add('hidden');
}

/**
 * Export current design to file
 */
function handleExport() {
  if (state.elements.length === 0) {
    setStatus('Nothing to export');
    return;
  }

  // Build export data
  const exportData = {
    name: 'Untitled Design',
    version: 3, // Version 3 includes multi-label support
    elements: state.elements,
    labelSize: state.labelSize,
    exportedAt: new Date().toISOString(),
  };

  // Include template data if present
  if (state.templateFields.length > 0) {
    exportData.isTemplate = true;
    exportData.templateFields = state.templateFields;
  }
  if (state.templateData.length > 0) {
    exportData.templateData = state.templateData;
  }

  // Include multi-label config if enabled
  if (state.multiLabel.enabled) {
    exportData.multiLabel = { ...state.multiLabel };
  }

  // Create and download file
  const jsonString = JSON.stringify(exportData, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `label-design-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  setStatus('Design exported');
}

/**
 * Export current design to PDF
 */
function handleExportPDF() {
  if (state.elements.length === 0) {
    setStatus('Nothing to export');
    return;
  }

  // Evaluate expressions (date/time substitutions)
  const elementsToRender = evaluateExpressions(state.elements);

  // Render to temporary canvas at high DPI for quality
  const scale = 4; // 4x scale for 300 DPI quality
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = state.renderer.labelWidth * scale;
  tempCanvas.height = state.renderer.labelHeight * scale;
  const tempCtx = tempCanvas.getContext('2d');

  // Scale context and fill white background
  tempCtx.scale(scale, scale);
  tempCtx.fillStyle = 'white';
  tempCtx.fillRect(0, 0, state.renderer.labelWidth, state.renderer.labelHeight);

  // Render elements (reuse existing render logic)
  state.renderer.renderAllToContext(tempCtx, elementsToRender, []);

  // Get label dimensions in mm
  const widthMm = state.labelSize.width;
  const heightMm = state.labelSize.height;

  // Create PDF with exact label dimensions
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({
    orientation: widthMm > heightMm ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm]
  });

  // Add canvas as image to PDF
  const imgData = tempCanvas.toDataURL('image/png');
  pdf.addImage(imgData, 'PNG', 0, 0, widthMm, heightMm);

  // Download PDF
  const filename = state.currentDesignName
    ? `${state.currentDesignName}.pdf`
    : `label-${Date.now()}.pdf`;
  pdf.save(filename);

  setStatus('PDF exported');
}

/**
 * Export current design to PNG
 */
function handleExportPNG() {
  if (state.elements.length === 0) {
    setStatus('Nothing to export');
    return;
  }

  const elementsToRender = evaluateExpressions(state.elements);

  // Render at 4x scale for quality
  const scale = 4;
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = state.renderer.labelWidth * scale;
  tempCanvas.height = state.renderer.labelHeight * scale;
  const tempCtx = tempCanvas.getContext('2d');

  tempCtx.scale(scale, scale);
  tempCtx.fillStyle = 'white';
  tempCtx.fillRect(0, 0, state.renderer.labelWidth, state.renderer.labelHeight);
  state.renderer.renderAllToContext(tempCtx, elementsToRender, []);

  // Download as PNG
  tempCanvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = state.currentDesignName
      ? `${state.currentDesignName}.png`
      : `label-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatus('PNG exported');
  }, 'image/png');
}

/**
 * Export a label document as a portable JSON file.
 * Can export from history (by docId) or the current editor state.
 * @param {string|null} docId - Document ID to export, or null for current editor state
 */
function exportLabelDoc(docId) {
  let doc;

  if (docId) {
    doc = loadLabel(docId);
    if (!doc) {
      showToast('Label not found', 'error');
      return;
    }
  } else {
    // Export current editor state
    if (state.elements.length === 0) {
      showToast('Nothing to export', 'error');
      return;
    }
    doc = {
      name: state.currentDesignName || 'Untitled Label',
      elements: state.elements,
      labelSize: state.labelSize,
    };
    // Include optional data
    if (state.templateFields && state.templateFields.length > 0) {
      doc.isTemplate = true;
      doc.templateFields = state.templateFields;
    }
    if (state.templateData && state.templateData.length > 0) {
      doc.templateData = state.templateData;
    }
    if (state.multiLabel && state.multiLabel.enabled) {
      doc.multiLabel = { ...state.multiLabel };
    }
  }

  // Build the export wrapper
  const exportData = {
    format: 'label-printer',
    version: 1,
    exportedAt: new Date().toISOString(),
    label: {
      name: doc.name,
      elements: doc.elements,
      labelSize: doc.labelSize,
    },
  };

  // Include optional fields
  if (doc.isTemplate) exportData.label.isTemplate = doc.isTemplate;
  if (doc.templateFields) exportData.label.templateFields = doc.templateFields;
  if (doc.templateData) exportData.label.templateData = doc.templateData;
  if (doc.multiLabel) exportData.label.multiLabel = doc.multiLabel;

  // Build filename: label-<truncated-name>-<date>.json
  const safeName = (doc.name || 'untitled')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .substring(0, 30)
    .replace(/_+$/, '');
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `label-${safeName}-${dateStr}.json`;

  // Trigger browser download
  const jsonString = JSON.stringify(exportData, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast('Label exported', 'success');
}

/**
 * Import a label document from a portable JSON file into the label store.
 * Validates the file, creates a new document with a fresh ID, and refreshes the history view.
 * @param {File} file - The file to import
 */
function handleImportLabelDoc(file) {
  const validation = validateJSONFile(file);
  if (!validation.valid) {
    showToast(validation.error, 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);

      // Support the wrapped format (label-printer or legacy phomymo-label) and plain element arrays
      let labelData;
      if ((data.format === 'label-printer' || data.format === 'phomymo-label') && data.label) {
        labelData = data.label;
      } else if (data.elements && Array.isArray(data.elements)) {
        // Plain design file (legacy export format)
        labelData = data;
      } else {
        throw new Error('Unrecognized file format: missing elements or label data');
      }

      // Validate minimum required fields
      if (!labelData.elements || !Array.isArray(labelData.elements)) {
        throw new Error('Invalid label file: missing elements array');
      }
      if (!labelData.labelSize) {
        throw new Error('Invalid label file: missing labelSize');
      }

      // Import into the store with a fresh ID
      const newDoc = importLabelDoc(labelData);
      if (!newDoc) {
        throw new Error('Failed to save imported label');
      }

      // Refresh history view if visible
      if (!$('#view-history').classList.contains('hidden')) {
        renderHistoryTiles();
      }

      showToast(`Imported: ${newDoc.name}`, 'success');
    } catch (err) {
      logError(err, 'importLabelDoc');
      showToast(`Import failed: ${err.message}`, 'error');
    }
  };
  reader.readAsText(file);
}

/**
 * Import design from file
 */
function handleImportFile(file) {
  // Validate file at function boundary
  const validation = validateJSONFile(file);
  if (!validation.valid) {
    setStatus(validation.error);
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);

      // Validate the data
      if (!data.elements || !Array.isArray(data.elements)) {
        throw new Error('Invalid design file: missing elements');
      }

      // Load the design
      state.elements = data.elements;

      // Load label size if present
      if (data.labelSize) {
        state.labelSize = data.labelSize;
        // Update the label size dropdown
        const sizeKey = data.labelSize.round
          ? `${data.labelSize.width}mm Round`
          : `${data.labelSize.width}x${data.labelSize.height}`;
        const select = $('#label-size');
        if (LABEL_SIZES[sizeKey]) {
          select.value = sizeKey;
          $('#custom-size').classList.add('hidden');
        } else {
          select.value = 'custom';
          $('#custom-size').classList.remove('hidden');
          setCustomSizeInputsFromMm(data.labelSize.width, data.labelSize.height, data.labelSize.round || false);
        }
      }

      // Load template data if present
      if (data.templateData && Array.isArray(data.templateData)) {
        state.templateData = data.templateData;
        state.selectedRecords = data.templateData.map((_, i) => i); // Select all by default
      }

      // Clear selection and update renderer
      state.selectedIds = [];
      state.renderer.setDimensions(state.labelSize.width, state.labelSize.height, state.zoom, state.labelSize.round || false);
      state.renderer.clearCache();
      resetHistory();
      updatePrintSize();
      updateToolbarState();
      updatePropertiesPanel();

      // Detect template fields from elements
      detectTemplateFields();

      render();
      hideLoadDialog();

      const name = data.name || 'Imported design';
      state.currentDesignName = name;
      updateMobileLabelName();
      setStatus(`Imported: ${name}`);
    } catch (err) {
      logError(err, 'importDesign');
      setStatus(`Import failed: ${err.message}`);
    }
  };
  reader.readAsText(file);
}

/**
 * Update elements list dropdown
 */
function updateElementsList() {
  const container = $('#elements-list');

  if (state.elements.length === 0) {
    container.innerHTML = '<div class="px-3 py-2 text-gray-400 text-center">No elements</div>';
    return;
  }

  // Build list HTML - elements in z-order (bottom to top)
  const html = state.elements.map((el, index) => {
    const isSelected = state.selectedIds.includes(el.id);
    const icon = getElementIcon(el.type);
    const label = getElementLabel(el);
    const layerNum = index + 1;

    return `
      <button class="element-list-item w-full px-3 py-1.5 text-left hover:bg-gray-100 flex items-center gap-2 ${isSelected ? 'bg-blue-50 text-blue-700' : 'text-gray-700'}"
              data-element-id="${el.id}">
        <span class="text-gray-400 text-xs w-4">${layerNum}</span>
        ${icon}
        <span class="flex-1 truncate">${escapeHtml(label)}</span>
        ${el.groupId ? '<span class="text-xs text-gray-400">G</span>' : ''}
      </button>
    `;
  }).reverse().join(''); // Reverse to show top layer first

  container.innerHTML = html;

  // Add click handlers
  container.querySelectorAll('.element-list-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.elementId;
      selectElement(id);
      $('#elements-dropdown').classList.add('hidden');
    });
  });
}

/**
 * Get icon SVG for element type
 */
function getElementIcon(type) {
  const icons = {
    text: '<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h8m-8 6h16"/></svg>',
    image: '<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>',
    barcode: '<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h2M4 12h2m10 0h2"/></svg>',
    qr: '<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h2M4 12h2m10 0h2"/></svg>',
    shape: '<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5z"/></svg>',
    icon: '<svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>',
  };
  return icons[type] || icons.shape;
}

/**
 * Get label for element
 */
function getElementLabel(el) {
  switch (el.type) {
    case 'text':
      return el.text ? (el.text.substring(0, 20) + (el.text.length > 20 ? '...' : '')) : 'Text';
    case 'image':
      return 'Image';
    case 'barcode':
      return el.barcodeData ? `Barcode: ${el.barcodeData.substring(0, 10)}` : 'Barcode';
    case 'qr':
      return el.qrData ? `QR: ${el.qrData.substring(0, 15)}` : 'QR Code';
    case 'shape':
      const shapeNames = { rectangle: 'Rectangle', ellipse: 'Ellipse', triangle: 'Triangle', line: 'Line' };
      return shapeNames[el.shapeType] || 'Shape';
    case 'icon':
      return el.iconName ? `Icon: ${el.iconName}` : 'Icon';
    case 'emoji':
      return el.emojiName ? `Emoji: ${el.emojiName}` : 'Emoji';
    default:
      return 'Element';
  }
}

/**
 * Load a design
 */
function handleLoad(name) {
  const design = loadDesign(name);
  if (!design) {
    setStatus('Design not found');
    return;
  }

  state.elements = design.elements || [];
  state.labelSize = design.labelSize || { width: 40, height: 30 };
  state.selectedIds = [];

  // Restore template data if present
  state.templateData = design.templateData || [];
  state.selectedRecords = state.templateData.map((_, i) => i); // Select all by default

  // Restore multi-label config if present
  if (design.multiLabel && design.multiLabel.enabled) {
    state.multiLabel = { ...design.multiLabel };
    state.activeZone = 0;

    // Update label size dropdown to show multi-label
    const select = $('#label-size');
    select.value = 'multi-label';
    $('#custom-size').classList.add('hidden');

    // Apply multi-label dimensions
    state.renderer.setMultiLabelDimensions(
      state.multiLabel.labelWidth,
      state.multiLabel.labelHeight,
      state.multiLabel.labelsAcross,
      state.multiLabel.gapMm
    );
    state.renderer.setActiveZone(state.activeZone);
    updateZoneToolbar();
  } else {
    // Reset multi-label state
    state.multiLabel = {
      enabled: false,
      labelWidth: 10,
      labelHeight: 20,
      labelsAcross: 4,
      gapMm: 2,
      cloneMode: true,
    };
    state.activeZone = 0;
    state.renderer.disableMultiLabel();
    $('#zone-toolbar').classList.add('hidden');

    // Update label size dropdown
    const sizeKey = state.labelSize.round
      ? `${state.labelSize.width}mm Round`
      : `${state.labelSize.width}x${state.labelSize.height}`;
    const select = $('#label-size');
    if (LABEL_SIZES[sizeKey]) {
      select.value = sizeKey;
      $('#custom-size').classList.add('hidden');
    } else {
      select.value = 'custom';
      $('#custom-size').classList.remove('hidden');
      setCustomSizeInputsFromMm(state.labelSize.width, state.labelSize.height, state.labelSize.round || false);
    }

    state.renderer.setDimensions(state.labelSize.width, state.labelSize.height, state.zoom, state.labelSize.round || false);
  }

  state.renderer.clearCache();
  resetHistory();
  updatePrintSize();
  updateToolbarState();
  updatePropertiesPanel();

  // Detect template fields from loaded elements
  detectTemplateFields();

  // Set current design name and update mobile display
  state.currentDesignName = name;
  updateMobileLabelName();

  // Assign a new document ID for the loaded design (or reuse if it has one)
  state.currentDocId = design.docId || generateDocId();
  setString(KEYS.LAST_ACTIVE_DOC, state.currentDocId);

  render();

  hideLoadDialog();

  // Show status with template info
  const templateInfo = state.templateData.length > 0
    ? ` (${state.templateData.length} data records)`
    : '';
  const multiLabelInfo = state.multiLabel.enabled
    ? ` [${state.multiLabel.labelsAcross}-up]`
    : '';
  setStatus(`Loaded "${name}"${templateInfo}${multiLabelInfo}`);
}

/**
 * Handle keyboard shortcuts
 */
function handleKeyDown(e) {
  // Skip all shortcuts when inline text editing is active
  if (state.editingTextId) {
    return;
  }

  const typingInField = isTypingField();

  // Undo: Ctrl/Cmd + Z
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
    if (!typingInField) {
      e.preventDefault();
      undo();
      return;
    }
  }

  // Redo: Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y
  if ((e.ctrlKey || e.metaKey) && (e.key === 'Z' || e.key === 'y')) {
    if (!typingInField) {
      e.preventDefault();
      redo();
      return;
    }
  }

  const selectedElements = getSelectedElements();
  const hasSelection = selectedElements.length > 0;
  const noModifiers = !e.ctrlKey && !e.metaKey && !e.altKey;

  if (!typingInField && noModifiers) {
    const key = e.key.toLowerCase();
    if (key === 't') {
      e.preventDefault();
      addTextElement();
      return;
    }
    if (key === 'i') {
      e.preventDefault();
      toggleStickerDrawer();
      return;
    }
    if (key === 's') {
      e.preventDefault();
      showShapeDropdown();
      return;
    }
  }

  // Delete key - delete all selected elements
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (hasSelection && !typingInField) {
      e.preventDefault();
      deleteSelection();
      return;
    }
  }

  // Arrow keys for nudging - move all selected elements
  if (hasSelection && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    if (!typingInField) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      let dx = 0, dy = 0;
      switch (e.key) {
        case 'ArrowUp': dy = -step; break;
        case 'ArrowDown': dy = step; break;
        case 'ArrowLeft': dx = -step; break;
        case 'ArrowRight': dx = step; break;
      }
      state.elements = moveElements(state.elements, state.selectedIds, dx, dy);
      autoCloneIfEnabled();
      render();
      return;
    }
  }

  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && hasSelection && e.code === 'BracketRight') {
    if (!typingInField) {
      e.preventDefault();
      moveSelectionForward();
      return;
    }
  }

  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && hasSelection && e.code === 'BracketLeft') {
    if (!typingInField) {
      e.preventDefault();
      moveSelectionBackward();
      return;
    }
  }

  // Escape to deselect or close modals
  if (e.key === 'Escape') {
    if ($('#history-context-menu')?.classList.contains('hidden') === false) {
      hideHistoryContextMenu();
    } else if ($('#canvas-context-menu')?.classList.contains('hidden') === false) {
      hideCanvasContextMenu();
    } else if ($('#shortcuts-modal').classList.contains('hidden') === false) {
      hideShortcutsModal();
    } else if ($('#info-dialog').classList.contains('hidden') === false) {
      hideInfoDialog();
    } else if ($('#save-dialog').classList.contains('hidden') === false) {
      hideSaveDialog();
    } else if ($('#load-dialog').classList.contains('hidden') === false) {
      hideLoadDialog();
    } else if ($('#google-font-modal')?.classList.contains('hidden') === false) {
      closeGoogleFontModal();
    } else if ($('#icon-picker-dialog').classList.contains('hidden') === false) {
      hideIconPicker();
    } else if ($('#sticker-drawer')?.classList.contains('hidden') === false) {
      closeStickerDrawer();
    } else {
      deselect();
    }
  }

  // Ctrl/Cmd + Shift + D to save & duplicate current label (batch workflow)
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd' && !typingInField) {
    e.preventDefault();
    duplicateCurrentLabel();
    return;
  }

  // Ctrl/Cmd + D to duplicate selected element(s)
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'd' && hasSelection && !typingInField) {
    e.preventDefault();
    duplicateElementsToSelection(selectedElements);
    setStatus(selectedElements.length > 1 ? `${selectedElements.length} elements duplicated` : 'Element duplicated');
    return;
  }

  // Ctrl/Cmd + G to group
  if ((e.ctrlKey || e.metaKey) && e.key === 'g' && !e.shiftKey && selectedElements.length > 1 && !typingInField) {
    e.preventDefault();
    handleGroup();
  }

  // Ctrl/Cmd + Shift + G to ungroup
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'G' && !typingInField) {
    e.preventDefault();
    handleUngroup();
  }

  // Ctrl/Cmd + C to copy
  if ((e.ctrlKey || e.metaKey) && e.key === 'c' && hasSelection) {
    if (!typingInField) {
      e.preventDefault();
      copyElements();
      return;
    }
  }

  // Ctrl/Cmd + V to paste — try clipboard image first, fall back to element paste
  if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
    if (!typingInField) {
      e.preventDefault();
      handlePaste();
      return;
    }
  }

  // Ctrl/Cmd + Shift + E to export label file
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'E') {
    if (!typingInField) {
      e.preventDefault();
      exportLabelDoc(null);
      return;
    }
  }

  // ? to show keyboard shortcuts
  if (e.key === '?' && !typingInField) {
    showShortcutsModal();
  }
}

/**
 * Group selected elements
 */
function handleGroup() {
  const selectedElements = getSelectedElements();
  if (selectedElements.length < 2) {
    showToast('Select at least 2 elements to group', 'warning');
    return;
  }

  // Check if any are already grouped
  if (selectedElements.some(e => e.groupId)) {
    showToast('Cannot group elements that are already grouped', 'warning');
    return;
  }

  saveHistory();
  const result = groupElements(state.elements, state.selectedIds);
  state.elements = result.elements;
  render();
  updateToolbarState();
  showToast('Elements grouped', 'success');
  setStatus('Elements grouped');
}

/**
 * Ungroup selected elements
 */
function handleUngroup() {
  const selectedElements = getSelectedElements();
  const groupIds = new Set(selectedElements.map(e => e.groupId).filter(Boolean));

  if (groupIds.size === 0) {
    showToast('No groups to ungroup', 'warning');
    return;
  }

  saveHistory();
  // Ungroup all selected groups
  groupIds.forEach(groupId => {
    state.elements = ungroupElements(state.elements, groupId);
  });

  render();
  updateToolbarState();
  showToast('Elements ungrouped', 'success');
  setStatus('Elements ungrouped');
}

/**
 * Copy selected elements to clipboard
 */
function copyElements() {
  const selectedElements = getSelectedElements();
  if (selectedElements.length === 0) return;

  // Deep clone the elements
  state.clipboard = JSON.parse(JSON.stringify(selectedElements));
  showToast(`${selectedElements.length} element${selectedElements.length > 1 ? 's' : ''} copied`, 'success');
}

/**
 * Handle paste — try reading image from system clipboard, fall back to element paste
 */
async function handlePaste() {
  if (navigator.clipboard?.read) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find(t => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const file = new File([blob], 'pasted-image.png', { type: imageType });
          addImageElement(file);
          return;
        }
      }
    } catch (err) {
      // Clipboard API not available or permission denied
    }
  }
  pasteElements();
}

/**
 * Paste elements from clipboard
 */
function pasteElements() {
  if (state.clipboard.length === 0) {
    showToast('Nothing to paste', 'warning');
    return;
  }

  saveHistory();

  // Offset pasted elements by 10px and set to active zone
  const newElements = state.clipboard.map(el => {
    const clone = JSON.parse(JSON.stringify(el));
    clone.id = 'el_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
    clone.x += 10;
    clone.y += 10;
    clone.zone = state.activeZone; // Paste to active zone
    // Clear group id on paste
    delete clone.groupId;
    return clone;
  });

  state.elements.push(...newElements);
  autoCloneIfEnabled();
  state.selectedIds = newElements.map(el => el.id);

  render();
  updatePropertiesPanel();
  updateToolbarState();
  showToast(`${newElements.length} element${newElements.length > 1 ? 's' : ''} pasted`, 'success');
  setStatus('Elements pasted');
}

/**
 * Show keyboard shortcuts modal
 */
function showShortcutsModal() {
  $('#shortcuts-modal').classList.remove('hidden');
}

/**
 * Hide keyboard shortcuts modal
 */
function hideShortcutsModal() {
  $('#shortcuts-modal').classList.add('hidden');
}

/**
 * Check browser compatibility
 */
function checkCompatibility() {
  const warnings = [];
  let canPrint = true;

  if (!window.isSecureContext) {
    warnings.push('HTTPS required for printing - this app must be served over a secure connection');
    canPrint = false;
  }

  if (!('bluetooth' in navigator)) {
    warnings.push('Web Bluetooth not supported - printing requires Chrome, Edge, or Opera');
    canPrint = false;
  }

  if (!('usb' in navigator)) {
    console.warn('WebUSB not supported - USB printing will not be available');
  }

  // Store print capability in state for disabling print buttons
  state.canPrint = canPrint;

  if (warnings.length > 0) {
    const overlay = document.createElement('div');
    overlay.id = 'compatibility-warning';
    overlay.className = 'fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4';
    overlay.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl w-[600px] max-w-full overflow-hidden">
        <!-- Header -->
        <div class="bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-4 text-white relative">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            </div>
            <div>
              <h3 class="text-lg font-bold">Limited Browser Support</h3>
              <p class="text-amber-100 text-xs">Printing requires Chrome, Edge, or Opera</p>
            </div>
          </div>
        </div>

        <!-- Content -->
        <div class="p-5 space-y-4">
          <!-- Warning Messages -->
          <div class="bg-amber-50 rounded-lg p-3 border border-amber-200">
            <div class="flex items-start gap-2">
              <svg class="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              <div class="text-sm text-gray-700 space-y-1">
                ${warnings.map(w => `<p>${w}</p>`).join('')}
              </div>
            </div>
          </div>

          <!-- Still Available -->
          <div class="grid grid-cols-2 gap-3">
            <div class="bg-green-50 rounded-lg p-3 border border-green-100">
              <div class="flex items-center gap-2 mb-1">
                <div class="w-6 h-6 bg-green-500 rounded flex items-center justify-center">
                  <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                </div>
                <h4 class="font-semibold text-gray-900 text-sm">Design Labels</h4>
              </div>
              <p class="text-xs text-gray-600">Create text, barcodes, QR codes, shapes</p>
            </div>
            <div class="bg-green-50 rounded-lg p-3 border border-green-100">
              <div class="flex items-center gap-2 mb-1">
                <div class="w-6 h-6 bg-green-500 rounded flex items-center justify-center">
                  <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                </div>
                <h4 class="font-semibold text-gray-900 text-sm">Save & Export</h4>
              </div>
              <p class="text-xs text-gray-600">Save designs, export as JSON files</p>
            </div>
          </div>

          <!-- Supported Printers Info -->
          <div class="grid grid-cols-2 gap-2">
            <div class="bg-gray-50 rounded-lg p-2 border border-gray-200">
              <span class="text-xs font-medium text-green-600 uppercase tracking-wide">Tape Printers</span>
              <p class="text-sm text-gray-700">P12, P12 Pro, A30</p>
            </div>
            <div class="bg-gray-50 rounded-lg p-2 border border-gray-200">
              <span class="text-xs font-medium text-blue-600 uppercase tracking-wide">M-Series</span>
              <p class="text-sm text-gray-700">M02, M02S, M02X, M02 Pro, M03, M04S, M110, M120, M200, M220, M221, M250, M260, T02</p>
            </div>
            <div class="bg-gray-50 rounded-lg p-2 border border-gray-200">
              <span class="text-xs font-medium text-purple-600 uppercase tracking-wide">D-Series</span>
              <p class="text-sm text-gray-700">D30, D35, D50, D110, Q30, Q30S</p>
            </div>
            <div class="bg-gray-50 rounded-lg p-2 border border-gray-200">
              <span class="text-xs font-medium text-orange-600 uppercase tracking-wide">Shipping</span>
              <p class="text-sm text-gray-700">PM-241, PM-241-BT (USB only)</p>
            </div>
          </div>

          <!-- Action Button -->
          <button id="dismiss-warning-btn" class="w-full px-6 py-2.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors font-medium">
            Continue to Designer
          </button>
        </div>

        <!-- Footer -->
        <div class="bg-gray-50 px-5 py-3 border-t border-gray-100">
          <p class="text-xs text-gray-400">Not affiliated with Phomemo</p>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    // Set up dismiss button
    document.getElementById('dismiss-warning-btn').addEventListener('click', () => {
      overlay.remove();
    });
  }

  return true; // Always return true to allow app to initialize
}

// =============================================================================
// MOBILE UI FUNCTIONS
// =============================================================================

/**
 * Check if viewport is mobile (< 768px)
 */
function isMobileViewport() {
  return window.matchMedia('(max-width: 767px)').matches;
}

/**
 * Handle viewport changes (resize, orientation)
 */
function handleViewportChange() {
  const wasMobile = state.mobile.isMobile;
  state.mobile.isMobile = isMobileViewport();

  if (wasMobile !== state.mobile.isMobile) {
    // Close mobile props panel when switching modes
    closeMobileProps();
    updateMobileUI();
  }
}

/**
 * Initialize mobile UI event handlers
 */
function initMobileUI() {
  // Menu toggle
  $('#mobile-menu-btn')?.addEventListener('click', openMobileMenu);
  $('#mobile-menu-close')?.addEventListener('click', closeMobileMenu);
  $('#mobile-menu-backdrop')?.addEventListener('click', closeMobileMenu);

  // Mobile menu actions
  $('#mobile-save-btn')?.addEventListener('click', () => {
    closeMobileMenu();
    showSaveDialog();
  });
  $('#mobile-load-btn')?.addEventListener('click', () => {
    closeMobileMenu();
    showLoadDialog();
  });
  $('#mobile-export-json-btn')?.addEventListener('click', () => {
    closeMobileMenu();
    handleExport();
  });
  $('#mobile-export-pdf-btn')?.addEventListener('click', () => {
    closeMobileMenu();
    handleExportPDF();
  });
  $('#mobile-export-png-btn')?.addEventListener('click', () => {
    closeMobileMenu();
    handleExportPNG();
  });
  $('#mobile-undo-btn')?.addEventListener('click', () => undo());
  $('#mobile-redo-btn')?.addEventListener('click', () => redo());
  $('#mobile-print-settings-btn')?.addEventListener('click', () => {
    closeMobileMenu();
    // Sync dialog controls with current state before opening
    const dlgDensity = $('#dialog-print-density');
    const dlgDensityVal = $('#dialog-print-density-value');
    const dlgFeed = $('#dialog-print-feed');
    const dlgModel = $('#dialog-printer-model');
    const dlgCopies = $('#print-copies');
    if (dlgDensity) dlgDensity.value = state.printSettings.density;
    if (dlgDensityVal) dlgDensityVal.textContent = state.printSettings.density;
    if (dlgFeed) dlgFeed.value = state.printSettings.feed;
    if (dlgModel) dlgModel.value = state.printSettings.printerModel || 'auto';
    if (dlgCopies) dlgCopies.value = state.printSettings.copies;
    $('#print-settings-dialog')?.classList.remove('hidden');
    $('#print-settings-dialog')?.classList.add('flex');
  });
  $('#mobile-info-btn')?.addEventListener('click', () => {
    closeMobileMenu();
    showInfoDialog();
  });
  $('#mobile-print-btn')?.addEventListener('click', () => enqueuePrint(handlePrint));

  // Mobile dither preview toggle
  $('#mobile-dither-preview-btn')?.addEventListener('click', () => {
    state.ditherPreview = !state.ditherPreview;
    state.renderer.setDitherPreview(state.ditherPreview);

    // Update both buttons
    const desktopBtn = $('#dither-preview-btn');
    const mobileBtn = $('#mobile-dither-preview-btn');
    if (state.ditherPreview) {
      desktopBtn?.classList.remove('bg-gray-100', 'text-gray-700');
      desktopBtn?.classList.add('bg-blue-500', 'text-white');
      mobileBtn?.classList.remove('bg-gray-100', 'text-gray-700');
      mobileBtn?.classList.add('bg-blue-500', 'text-white');
    } else {
      desktopBtn?.classList.remove('bg-blue-500', 'text-white');
      desktopBtn?.classList.add('bg-gray-100', 'text-gray-700');
      mobileBtn?.classList.remove('bg-blue-500', 'text-white');
      mobileBtn?.classList.add('bg-gray-100', 'text-gray-700');
    }
    setStatus(state.ditherPreview ? 'Print preview: ON' : 'Print preview: OFF');
    render();
  });

  // Mobile template buttons
  $('#mobile-template-manage')?.addEventListener('click', () => {
    closeMobileMenu();
    showTemplateDataDialog();
  });
  $('#mobile-template-preview')?.addEventListener('click', () => {
    closeMobileMenu();
    showPreviewDialog();
  });
  $('#mobile-template-print')?.addEventListener('click', () => {
    closeMobileMenu();
    handleBatchPrint();
  });

  // Sync mobile label size selector with desktop
  const mobileLabelSize = $('#mobile-label-size');
  const desktopLabelSize = $('#label-size');
  if (mobileLabelSize && desktopLabelSize) {
    mobileLabelSize.value = desktopLabelSize.value;
    mobileLabelSize.addEventListener('change', (e) => {
      const value = e.target.value;
      desktopLabelSize.value = value;

      // Show/hide mobile custom size inputs
      const mobileCustomSize = $('#mobile-custom-size');
      if (value === 'custom') {
        mobileCustomSize?.classList.remove('hidden');
        // Sync values from desktop
        $('#mobile-custom-width').value = $('#custom-width').value || '';
        $('#mobile-custom-height').value = $('#custom-height').value || '';
        $('#mobile-custom-round').checked = $('#custom-round').checked || false;
        updateMobileCustomSizeVisibility();
      } else {
        mobileCustomSize?.classList.add('hidden');
        handleLabelSizeChange({ target: desktopLabelSize });
        if (value !== 'multi-label') {
          closeMobileMenu();
        }
      }
    });
  }

  // Mobile custom size input handlers
  const mobileCustomWidth = $('#mobile-custom-width');
  const mobileCustomHeight = $('#mobile-custom-height');
  const mobileCustomRound = $('#mobile-custom-round');

  function updateMobileCustomSizeVisibility() {
    const isRound = $('#mobile-custom-round')?.checked;
    const heightInput = $('#mobile-custom-height');
    if (isRound) {
      heightInput?.classList.add('hidden');
      heightInput.previousElementSibling?.classList.add('hidden'); // hide 'x'
    } else {
      heightInput?.classList.remove('hidden');
      heightInput.previousElementSibling?.classList.remove('hidden');
    }
  }

  function syncMobileCustomToDesktop() {
    const w = $('#mobile-custom-width')?.value;
    const h = $('#mobile-custom-height')?.value;
    const isRound = $('#mobile-custom-round')?.checked;

    // Sync to desktop inputs
    if ($('#custom-width')) $('#custom-width').value = w;
    if ($('#custom-height')) $('#custom-height').value = isRound ? w : h;
    if ($('#custom-round')) $('#custom-round').checked = isRound;

    // Trigger the desktop handler
    handleCustomSizeChange();
  }

  // Helper to reset iOS zoom after input blur
  function resetMobileZoom() {
    // Force viewport reset by temporarily scrolling
    window.scrollTo(0, 0);
    // Also blur any active element to ensure keyboard dismisses
    if (document.activeElement && document.activeElement.blur) {
      document.activeElement.blur();
    }
  }

  mobileCustomWidth?.addEventListener('change', syncMobileCustomToDesktop);
  mobileCustomHeight?.addEventListener('change', syncMobileCustomToDesktop);
  mobileCustomWidth?.addEventListener('blur', resetMobileZoom);
  mobileCustomHeight?.addEventListener('blur', resetMobileZoom);
  mobileCustomRound?.addEventListener('change', () => {
    updateMobileCustomSizeVisibility();
    // If round is checked, sync width to height
    if ($('#mobile-custom-round')?.checked) {
      $('#mobile-custom-height').value = $('#mobile-custom-width').value;
    }
    syncMobileCustomToDesktop();
  });

  // Sync mobile connection type
  const mobileConnType = $('#mobile-conn-type');
  const desktopConnType = $('#conn-type');
  if (mobileConnType && desktopConnType) {
    mobileConnType.value = desktopConnType.value;
    mobileConnType.addEventListener('change', (e) => {
      desktopConnType.value = e.target.value;
      state.connectionType = e.target.value;
    });
  }

  // Mobile connect button
  $('#mobile-connect-btn')?.addEventListener('click', (e) => {
    closeMobileMenu();
    handleConnect(e);
  });

  // Mobile disconnect button
  $('#mobile-disconnect-btn')?.addEventListener('click', async () => {
    closeMobileMenu();
    if (state.transport) {
      try {
        await state.transport.disconnect();
      } catch (e) {
        console.warn('Disconnect error:', e.message);
      }
      state.transport = null;
    }
    updateConnectionStatus(false);
    setStatus('Disconnected');
  });

  // Fixed toolbar - add element buttons
  $('#mobile-add-text')?.addEventListener('click', () => addTextElement());
  $('#mobile-add-image')?.addEventListener('click', () => $('#image-file-input').click());
  $('#mobile-add-rect')?.addEventListener('click', () => addShapeElement('rectangle'));
  $('#mobile-add-ellipse')?.addEventListener('click', () => addShapeElement('ellipse'));
  $('#mobile-add-line')?.addEventListener('click', () => addShapeElement('line'));
  $('#mobile-add-arrow')?.addEventListener('click', () => addShapeElement('arrow'));
  $('#mobile-add-barcode')?.addEventListener('click', () => addBarcodeElement());
  $('#mobile-add-qr')?.addEventListener('click', () => addQRElement());
  $('#mobile-add-icon')?.addEventListener('click', () => showIconPicker());

  // Edit button - open properties panel
  $('#mobile-edit-btn')?.addEventListener('click', openMobileProps);
  $('#mobile-props-close')?.addEventListener('click', closeMobileProps);

  // Selection actions
  $('#mobile-duplicate-btn')?.addEventListener('click', () => {
    const selectedElements = getSelectedElements();
    if (selectedElements.length > 0) {
      duplicateElementsToSelection(selectedElements);
      setStatus(selectedElements.length > 1 ? `${selectedElements.length} elements duplicated` : 'Element duplicated');
    }
  });

  $('#mobile-delete-btn')?.addEventListener('click', () => {
    deleteSelection();
  });

  $('#mobile-raise-btn')?.addEventListener('click', () => {
    moveSelectionForward();
  });

  $('#mobile-lower-btn')?.addEventListener('click', () => {
    moveSelectionBackward();
  });

  // Viewport change listener
  window.matchMedia('(max-width: 767px)').addEventListener('change', handleViewportChange);
  handleViewportChange(); // Initial check
}

/**
 * Open mobile menu
 */
function openMobileMenu() {
  const overlay = $('#mobile-menu-overlay');
  const panel = $('#mobile-menu-panel');
  if (!overlay || !panel) return;

  overlay.classList.remove('mobile-hidden');
  requestAnimationFrame(() => {
    panel.classList.add('menu-open');
  });
  state.mobile.menuOpen = true;
}

/**
 * Close mobile menu
 */
function closeMobileMenu() {
  const overlay = $('#mobile-menu-overlay');
  const panel = $('#mobile-menu-panel');
  if (!overlay || !panel) return;

  panel.classList.remove('menu-open');
  setTimeout(() => overlay.classList.add('mobile-hidden'), 300);
  state.mobile.menuOpen = false;
}

/**
 * Open mobile properties panel
 */
function openMobileProps() {
  const panel = $('#mobile-props-panel');
  if (!panel) return;

  populateMobileProps();
  panel.classList.add('props-open');
  state.mobile.propsOpen = true;
}

/**
 * Close mobile properties panel
 */
function closeMobileProps() {
  const panel = $('#mobile-props-panel');
  if (!panel) return;

  panel.classList.remove('props-open');
  state.mobile.propsOpen = false;
}

/**
 * Populate mobile properties panel based on selected element
 */
function populateMobileProps() {
  const content = $('#mobile-props-content');
  const title = $('#mobile-props-title');
  if (!content || !title) return;

  const selected = getSelected();
  if (!selected) {
    content.innerHTML = '<p class="text-gray-500 text-center py-4">No element selected</p>';
    title.textContent = 'Properties';
    return;
  }

  // Set title based on element type
  const typeNames = {
    text: 'Text',
    image: 'Image',
    shape: selected.shapeType ? selected.shapeType.charAt(0).toUpperCase() + selected.shapeType.slice(1) : 'Shape',
    barcode: 'Barcode',
    qr: 'QR Code',
    icon: 'Icon',
    emoji: 'Emoji',
  };
  title.textContent = typeNames[selected.type] || 'Properties';

  // Generate properties form
  let html = '<div class="space-y-4">';

  // Helper to generate field dropdown HTML
  const fieldDropdownHtml = (inputId) => {
    const existingFields = state.templateFields || [];
    const fieldOptions = existingFields.map(f =>
      `<button class="w-full px-3 py-2 text-left text-sm hover:bg-purple-50 active:bg-purple-100" data-insert-field="${f}" data-target="${inputId}">{{${escapeHtml(f)}}}</button>`
    ).join('');
    return `
      <div class="mobile-field-dropdown hidden absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-[80] min-w-[160px] overflow-hidden">
        ${fieldOptions}
        <div class="border-t border-gray-100 p-2">
          <input type="text" class="mobile-new-field-input w-full px-2 py-1.5 text-base border border-gray-200 rounded" placeholder="New field name..." data-target="${inputId}">
        </div>
      </div>
    `;
  };

  // Type-specific properties FIRST (content is most important on mobile)
  if (selected.type === 'text') {
    const fontFamily = selected.fontFamily || 'Inter, sans-serif';
    const vAlign = selected.verticalAlign || 'middle';
    const textColor = selected.color || 'black';
    const bgColor = selected.background || 'transparent';
    html += `
      <div class="prop-group">
        <div class="flex items-center justify-between mb-1">
          <div class="prop-label mb-0">Text Content</div>
          <div class="relative">
            <button class="mobile-field-btn text-xs text-purple-600 font-medium flex items-center gap-0.5 px-2 py-1 rounded hover:bg-purple-50 active:bg-purple-100">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
              {{Field}}
            </button>
            ${fieldDropdownHtml('mobile-prop-text')}
          </div>
        </div>
        <textarea id="mobile-prop-text" class="prop-input" rows="2">${escapeHtml(selected.text || '')}</textarea>
      </div>
      <div class="prop-group">
        <div class="prop-row">
          <div class="flex-1">
            <div class="prop-label">Font</div>
            <select id="mobile-prop-fontFamily" class="prop-input">
              ${getFontsByCategory().map(group => `
                <optgroup label="${escapeHtml(group.category)}">
                  ${group.fonts.map(f => `<option value="${escapeHtml(f.cssValue)}" ${extractPrimaryFontFamily(fontFamily).toLowerCase() === f.family.toLowerCase() ? 'selected' : ''}>${escapeHtml(f.family)}</option>`).join('')}
                </optgroup>
              `).join('')}
              ${state.localFonts.length > 0 ? `
              <optgroup label="System Fonts">
                ${state.localFonts.map(f => `<option value="${escapeHtml(f.family)}" ${fontFamily === f.family ? 'selected' : ''}>${escapeHtml(f.family)}</option>`).join('')}
              </optgroup>
              ` : ''}
            </select>
            ${!state.localFontsEnabled && isLocalFontAccessAvailable() ? `
            <button id="mobile-add-system-fonts-btn" class="w-full mt-1 py-1 text-xs text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded">+ Add System Fonts</button>
            ` : ''}
          </div>
          <div class="w-20">
            <div class="prop-label">Size</div>
            <input type="number" id="mobile-prop-fontSize" class="prop-input" value="${selected.fontSize || 24}" min="6" max="1000">
          </div>
          <div class="w-20">
            <div class="prop-label">Line H.</div>
            <input type="number" id="mobile-prop-lineHeight" class="prop-input" value="${selected.lineHeight ?? 1.2}" min="0.8" max="3.0" step="0.1">
          </div>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-label">Horizontal Align</div>
        <div class="flex gap-2">
          <button class="flex-1 py-2.5 border rounded ${(selected.align || 'left') === 'left' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-align="left">Left</button>
          <button class="flex-1 py-2.5 border rounded ${selected.align === 'center' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-align="center">Center</button>
          <button class="flex-1 py-2.5 border rounded ${selected.align === 'right' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-align="right">Right</button>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-label">Vertical Align</div>
        <div class="flex gap-2">
          <button class="flex-1 py-2.5 border rounded ${vAlign === 'top' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-valign="top">Top</button>
          <button class="flex-1 py-2.5 border rounded ${vAlign === 'middle' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-valign="middle">Middle</button>
          <button class="flex-1 py-2.5 border rounded ${vAlign === 'bottom' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-valign="bottom">Bottom</button>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-label">Weight</div>
        <select id="mobile-prop-fontWeight" class="prop-input">
          ${(() => {
            const weights = getAvailableFontWeights(selected.fontFamily || 'Inter, sans-serif');
            const currentWeight = normalizeFontWeight(selected.fontWeight);
            return weights.map(w => {
              const entry = FONT_WEIGHT_MAP.find(e => e.value === w);
              return entry ? `<option value="${entry.value}" ${w === currentWeight ? 'selected' : ''}>${entry.name}</option>` : '';
            }).join('');
          })()}
        </select>
      </div>
      <div class="prop-group">
        <div class="prop-label">Style</div>
        <div class="flex gap-2">
          <button id="mobile-prop-italic" class="flex-1 py-2.5 border rounded italic ${selected.fontStyle === 'italic' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}">I</button>
          <button id="mobile-prop-underline" class="flex-1 py-2.5 border rounded underline ${selected.textDecoration === 'underline' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}">U</button>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-row">
          <div class="flex-1">
            <div class="prop-label">Text Color</div>
            <div class="flex gap-2">
              <button class="flex-1 py-2.5 border rounded flex items-center justify-center gap-1 ${textColor === 'black' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-color="black">
                <span class="w-4 h-4 bg-black rounded"></span> Black
              </button>
              <button class="flex-1 py-2.5 border rounded flex items-center justify-center gap-1 ${textColor === 'white' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-color="white">
                <span class="w-4 h-4 bg-white border border-gray-300 rounded"></span> White
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-label">Background</div>
        <div class="flex gap-2">
          <button class="flex-1 py-2.5 border rounded text-sm ${bgColor === 'transparent' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-bg="transparent">None</button>
          <button class="flex-1 py-2.5 border rounded flex items-center justify-center gap-1 ${bgColor === 'black' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-bg="black">
            <span class="w-4 h-4 bg-black rounded"></span>
          </button>
          <button class="flex-1 py-2.5 border rounded flex items-center justify-center gap-1 ${bgColor === 'white' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-bg="white">
            <span class="w-4 h-4 bg-white border border-gray-300 rounded"></span>
          </button>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-label">Text Options</div>
        <div class="flex flex-wrap gap-x-4 gap-y-2">
          <label class="flex items-center gap-2">
            <input type="checkbox" id="mobile-prop-noWrap" class="w-5 h-5" ${selected.noWrap ? 'checked' : ''}>
            <span class="text-sm">No wrap</span>
          </label>
          <label class="flex items-center gap-2">
            <input type="checkbox" id="mobile-prop-clipOverflow" class="w-5 h-5" ${selected.clipOverflow ? 'checked' : ''}>
            <span class="text-sm">Clip</span>
          </label>
          <label class="flex items-center gap-2">
            <input type="checkbox" id="mobile-prop-autoScale" class="w-5 h-5" ${selected.autoScale ? 'checked' : ''}>
            <span class="text-sm">Auto-fit</span>
          </label>
        </div>
      </div>
    `;
  } else if (selected.type === 'barcode') {
    html += `
      <div class="prop-group">
        <div class="flex items-center justify-between mb-1">
          <div class="prop-label mb-0">Barcode Value</div>
          <div class="relative">
            <button class="mobile-field-btn text-xs text-purple-600 font-medium flex items-center gap-0.5 px-2 py-1 rounded hover:bg-purple-50 active:bg-purple-100">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
              {{Field}}
            </button>
            ${fieldDropdownHtml('mobile-prop-value')}
          </div>
        </div>
        <input type="text" id="mobile-prop-value" class="prop-input" value="${escapeHtml(selected.value || selected.barcodeData || '')}">
      </div>
      <div class="prop-group">
        <div class="prop-label">Format</div>
        <select id="mobile-prop-format" class="prop-input">
          <option value="CODE128" ${(selected.format || selected.barcodeFormat) === 'CODE128' ? 'selected' : ''}>Code 128</option>
          <option value="EAN13" ${(selected.format || selected.barcodeFormat) === 'EAN13' ? 'selected' : ''}>EAN-13</option>
          <option value="UPC" ${(selected.format || selected.barcodeFormat) === 'UPC' ? 'selected' : ''}>UPC</option>
          <option value="CODE39" ${(selected.format || selected.barcodeFormat) === 'CODE39' ? 'selected' : ''}>Code 39</option>
        </select>
      </div>
      <div class="prop-group">
        <label class="flex items-center gap-2 py-1">
          <input type="checkbox" id="mobile-prop-showText" class="w-5 h-5" ${selected.showText !== false ? 'checked' : ''}>
          <span class="text-sm">Show text below barcode</span>
        </label>
      </div>
      <div class="prop-group ${selected.showText === false ? 'hidden' : ''}" id="mobile-barcode-text-options">
        <div class="prop-label">Text Style</div>
        <div class="flex items-center gap-3">
          <div class="flex items-center gap-2">
            <label class="text-sm text-gray-600">Size:</label>
            <input type="number" id="mobile-prop-textFontSize" class="w-16 px-2 py-1.5 text-sm border border-gray-200 rounded" value="${selected.textFontSize || 12}">
          </div>
          <label class="flex items-center gap-2">
            <input type="checkbox" id="mobile-prop-textBold" class="w-5 h-5" ${selected.textBold ? 'checked' : ''}>
            <span class="text-sm font-bold">B</span>
          </label>
        </div>
      </div>
    `;
  } else if (selected.type === 'qr') {
    html += `
      <div class="prop-group">
        <div class="flex items-center justify-between mb-1">
          <div class="prop-label mb-0">QR Content</div>
          <div class="relative">
            <button class="mobile-field-btn text-xs text-purple-600 font-medium flex items-center gap-0.5 px-2 py-1 rounded hover:bg-purple-50 active:bg-purple-100">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
              {{Field}}
            </button>
            ${fieldDropdownHtml('mobile-prop-value')}
          </div>
        </div>
        <textarea id="mobile-prop-value" class="prop-input" rows="3">${escapeHtml(selected.value || selected.qrData || '')}</textarea>
      </div>
    `;
  } else if (selected.type === 'shape') {
    const shapeType = selected.shapeType || 'rectangle';
    let fillValue = selected.fill || 'black';
    const strokeValue = selected.stroke || 'black';
    html += `
      <div class="prop-group">
        <div class="prop-label">Shape Type</div>
        <select id="mobile-prop-shapeType" class="prop-input">
          <option value="rectangle" ${shapeType === 'rectangle' ? 'selected' : ''}>Rectangle</option>
          <option value="ellipse" ${shapeType === 'ellipse' ? 'selected' : ''}>Ellipse</option>
          <option value="triangle" ${shapeType === 'triangle' ? 'selected' : ''}>Triangle</option>
          <option value="line" ${shapeType === 'line' ? 'selected' : ''}>Line</option>
        </select>
      </div>
      <div class="prop-group">
        <div class="prop-label">Fill</div>
        <select id="mobile-prop-fill" class="prop-input">
          <option value="none" ${fillValue === 'none' ? 'selected' : ''}>None (Outline only)</option>
          <option value="white" ${fillValue === 'white' ? 'selected' : ''}>White (0%)</option>
          <option value="dither-25" ${fillValue === 'dither-25' ? 'selected' : ''}>25% Gray</option>
          <option value="dither-50" ${fillValue === 'dither-50' ? 'selected' : ''}>50% Gray</option>
          <option value="dither-75" ${fillValue === 'dither-75' ? 'selected' : ''}>75% Gray</option>
          <option value="black" ${fillValue === 'black' ? 'selected' : ''}>Black (100%)</option>
        </select>
      </div>
      <div class="prop-group">
        <div class="prop-label">Stroke</div>
        <div class="flex gap-2">
          <button class="flex-1 py-2.5 border rounded ${strokeValue === 'none' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-stroke="none">None</button>
          <button class="flex-1 py-2.5 border rounded flex items-center justify-center gap-1 ${strokeValue === 'black' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-stroke="black">
            <span class="w-4 h-4 bg-black rounded"></span> Black
          </button>
          <button class="flex-1 py-2.5 border rounded flex items-center justify-center gap-1 ${strokeValue === 'white' ? 'bg-blue-100 border-blue-400' : 'border-gray-300 bg-gray-50'}" data-stroke="white">
            <span class="w-4 h-4 bg-white border border-gray-300 rounded"></span> White
          </button>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-label">Stroke Width</div>
        <input type="number" id="mobile-prop-strokeWidth" class="prop-input" value="${selected.strokeWidth || 2}" min="1" max="20">
      </div>
      ${shapeType === 'rectangle' ? `
      <div class="prop-group">
        <div class="prop-label">Corner Radius</div>
        <input type="number" id="mobile-prop-cornerRadius" class="prop-input" value="${selected.cornerRadius || 0}" min="0" max="100">
      </div>
      ` : ''}
    `;
  } else if (selected.type === 'image') {
    const scaleW = selected.naturalWidth ? (selected.width / selected.naturalWidth) * 100 : 100;
    const scaleH = selected.naturalHeight ? (selected.height / selected.naturalHeight) * 100 : 100;
    const currentScale = Math.round(Math.max(scaleW, scaleH));
    html += `
      <div class="prop-group">
        <div class="prop-label">Scale: ${currentScale}%</div>
        <input type="range" id="mobile-prop-scale" class="w-full" min="10" max="200" value="${currentScale}">
      </div>
      <div class="prop-group">
        <label class="flex items-center gap-2 py-1">
          <input type="checkbox" id="mobile-prop-lockRatio" class="w-5 h-5" ${selected.lockAspectRatio !== false ? 'checked' : ''}>
          <span class="text-sm">Lock aspect ratio</span>
        </label>
      </div>
      <div class="prop-group">
        <div class="prop-label">Dithering</div>
        <select id="mobile-prop-dither" class="prop-input">
          <option value="none" ${selected.dither === 'none' ? 'selected' : ''}>None (Threshold)</option>
          <option value="ordered" ${selected.dither === 'ordered' ? 'selected' : ''}>Ordered (Bayer)</option>
          <option value="atkinson" ${selected.dither === 'atkinson' ? 'selected' : ''}>Atkinson</option>
          <option value="floyd-steinberg" ${(selected.dither === 'floyd-steinberg' || !selected.dither) ? 'selected' : ''}>Floyd-Steinberg</option>
        </select>
      </div>
      <div class="prop-group">
        <div class="prop-label">Brightness</div>
        <input type="range" id="mobile-prop-brightness" class="w-full" min="-100" max="100" value="${selected.brightness || 0}">
      </div>
      <div class="prop-group">
        <div class="prop-label">Contrast</div>
        <input type="range" id="mobile-prop-contrast" class="w-full" min="-100" max="100" value="${selected.contrast || 0}">
      </div>
    `;
  }

  // Position/Size/Rotation section (collapsible, at bottom)
  html += `
    <div class="border-t border-gray-200 pt-4 mt-4">
      <div class="prop-label text-gray-400 mb-3">Position & Size</div>
      <div class="prop-group">
        <div class="prop-row">
          <div class="flex-1">
            <label class="text-xs text-gray-500">X</label>
            <input type="number" id="mobile-prop-x" class="prop-input" value="${Math.round(selected.x)}">
          </div>
          <div class="flex-1">
            <label class="text-xs text-gray-500">Y</label>
            <input type="number" id="mobile-prop-y" class="prop-input" value="${Math.round(selected.y)}">
          </div>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-row">
          <div class="flex-1">
            <label class="text-xs text-gray-500">Width</label>
            <input type="number" id="mobile-prop-width" class="prop-input" value="${Math.round(selected.width)}">
          </div>
          <div class="flex-1">
            <label class="text-xs text-gray-500">Height</label>
            <input type="number" id="mobile-prop-height" class="prop-input" value="${Math.round(selected.height)}">
          </div>
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-row">
          <div class="flex-1">
            <label class="text-xs text-gray-500">Rotation</label>
            <input type="number" id="mobile-prop-rotation" class="prop-input" value="${selected.rotation || 0}" min="0" max="360">
          </div>
          <div class="flex-1"></div>
        </div>
      </div>
    </div>
  `;

  html += '</div>';
  content.innerHTML = html;

  // Wire up event handlers
  wireUpMobilePropHandlers(selected);
}

/**
 * Wire up event handlers for mobile properties
 */
function wireUpMobilePropHandlers(element) {
  // Full update - saves history and syncs desktop panel (use for discrete changes)
  const updateProp = (prop, value) => {
    saveHistory();
    element[prop] = value;
    state.renderer.clearCache(element.id);
    autoCloneIfEnabled();
    render();
    updatePropertiesPanel();
  };

  // Live update - no history save, no panel sync (use for continuous input like typing)
  const updatePropLive = (prop, value) => {
    element[prop] = value;
    state.renderer.clearCache(element.id);
    autoCloneIfEnabled();
    render();
  };

  // Save history on blur for live inputs (captures the final value)
  const saveOnBlur = (prop) => (e) => {
    saveHistory();
    updatePropertiesPanel(); // Sync desktop panel on blur
  };

  // Position and size
  $('#mobile-prop-x')?.addEventListener('change', (e) => updateProp('x', parseFloat(e.target.value)));
  $('#mobile-prop-y')?.addEventListener('change', (e) => updateProp('y', parseFloat(e.target.value)));
  $('#mobile-prop-width')?.addEventListener('change', (e) => updateProp('width', parseFloat(e.target.value)));
  $('#mobile-prop-height')?.addEventListener('change', (e) => updateProp('height', parseFloat(e.target.value)));
  $('#mobile-prop-rotation')?.addEventListener('change', (e) => updateProp('rotation', parseFloat(e.target.value)));

  // Text properties - use live update for typing, save history on blur
  const textInput = $('#mobile-prop-text');
  if (textInput) {
    textInput.addEventListener('input', (e) => {
      updatePropLive('text', e.target.value);
      detectTemplateFields(); // Detect {{fields}} as user types
    });
    textInput.addEventListener('blur', saveOnBlur('text'));
  }
  $('#mobile-prop-fontSize')?.addEventListener('change', (e) => updateProp('fontSize', parseInt(e.target.value)));
  $('#mobile-prop-lineHeight')?.addEventListener('change', (e) => updateProp('lineHeight', parseFloat(e.target.value) || 1.2));
  $('#mobile-prop-fontFamily')?.addEventListener('change', (e) => {
    const newFamily = e.target.value;
    updateProp('fontFamily', newFamily);
    // Snap weight if not supported by new font
    const currentWeight = normalizeFontWeight(element.fontWeight);
    const availableWeights = getAvailableFontWeights(newFamily);
    if (!availableWeights.includes(currentWeight)) {
      const closest = availableWeights.reduce((prev, curr) =>
        Math.abs(curr - currentWeight) < Math.abs(prev - currentWeight) ? curr : prev
      );
      updateProp('fontWeight', closest);
    }
    populateMobileProps();
  });

  // Mobile add system fonts button
  $('#mobile-add-system-fonts-btn')?.addEventListener('click', async () => {
    await loadLocalFonts();
    populateMobileProps(); // Refresh to show new fonts
  });

  // Horizontal alignment
  $$('[data-align]').forEach(btn => {
    btn.addEventListener('click', () => {
      updateProp('align', btn.dataset.align);
      populateMobileProps();
    });
  });

  // Vertical alignment
  $$('[data-valign]').forEach(btn => {
    btn.addEventListener('click', () => {
      updateProp('verticalAlign', btn.dataset.valign);
      populateMobileProps();
    });
  });

  // Font weight dropdown
  $('#mobile-prop-fontWeight')?.addEventListener('change', (e) => {
    updateProp('fontWeight', Number(e.target.value));
    populateMobileProps();
  });
  // Text style buttons
  $('#mobile-prop-italic')?.addEventListener('click', () => {
    updateProp('fontStyle', element.fontStyle === 'italic' ? 'normal' : 'italic');
    populateMobileProps();
  });
  $('#mobile-prop-underline')?.addEventListener('click', () => {
    updateProp('textDecoration', element.textDecoration === 'underline' ? 'none' : 'underline');
    populateMobileProps();
  });

  // Text color buttons
  $$('[data-color]').forEach(btn => {
    btn.addEventListener('click', () => {
      updateProp('color', btn.dataset.color);
      populateMobileProps();
    });
  });

  // Background buttons
  $$('[data-bg]').forEach(btn => {
    btn.addEventListener('click', () => {
      updateProp('background', btn.dataset.bg);
      populateMobileProps();
    });
  });

  // Text options checkboxes (wrap/clip/fit)
  $('#mobile-prop-noWrap')?.addEventListener('change', (e) => updateProp('noWrap', e.target.checked));
  $('#mobile-prop-clipOverflow')?.addEventListener('change', (e) => updateProp('clipOverflow', e.target.checked));
  $('#mobile-prop-autoScale')?.addEventListener('change', (e) => updateProp('autoScale', e.target.checked));

  // Barcode/QR properties - use live update for typing
  const valueInput = $('#mobile-prop-value');
  if (valueInput) {
    // Update both value and legacy property names
    valueInput.addEventListener('input', (e) => {
      updatePropLive('value', e.target.value);
      if (element.type === 'barcode') element.barcodeData = e.target.value;
      if (element.type === 'qr') element.qrData = e.target.value;
      detectTemplateFields(); // Detect {{fields}} as user types
    });
    valueInput.addEventListener('blur', saveOnBlur('value'));
  }
  $('#mobile-prop-format')?.addEventListener('change', (e) => {
    updateProp('format', e.target.value);
    element.barcodeFormat = e.target.value; // Also update legacy property
  });
  $('#mobile-prop-showText')?.addEventListener('change', (e) => {
    updateProp('showText', e.target.checked);
    // Show/hide text options
    const textOptions = $('#mobile-barcode-text-options');
    if (textOptions) {
      textOptions.classList.toggle('hidden', !e.target.checked);
    }
  });
  $('#mobile-prop-textFontSize')?.addEventListener('change', (e) => updateProp('textFontSize', parseInt(e.target.value) || 12));
  $('#mobile-prop-textBold')?.addEventListener('change', (e) => updateProp('textBold', e.target.checked));

  // Mobile field insertion buttons
  $$('.mobile-field-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const dropdown = btn.parentElement.querySelector('.mobile-field-dropdown');
      // Close any other open dropdowns
      $$('.mobile-field-dropdown').forEach(d => {
        if (d !== dropdown) d.classList.add('hidden');
      });
      dropdown?.classList.toggle('hidden');
    });
  });

  // Helper to insert field text and update element property
  const insertFieldText = (target, fieldText, targetId) => {
    const start = target.selectionStart || target.value.length;
    const end = target.selectionEnd || target.value.length;
    target.value = target.value.slice(0, start) + fieldText + target.value.slice(end);
    target.focus();
    target.selectionStart = target.selectionEnd = start + fieldText.length;

    // Directly update the element property based on target ID
    if (targetId === 'mobile-prop-text' && element.type === 'text') {
      element.text = target.value;
      state.renderer.clearCache(element.id);
      render();
    } else if (targetId === 'mobile-prop-value') {
      element.value = target.value;
      if (element.type === 'barcode') element.barcodeData = target.value;
      if (element.type === 'qr') element.qrData = target.value;
      state.renderer.clearCache(element.id);
      render();
    }

    // Detect template fields
    detectTemplateFields();
  };

  // Insert existing field
  $$('[data-insert-field]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const fieldName = btn.dataset.insertField;
      const targetId = btn.dataset.target;
      const target = $(`#${targetId}`);
      if (target) {
        insertFieldText(target, `{{${fieldName}}}`, targetId);
      }
      btn.closest('.mobile-field-dropdown')?.classList.add('hidden');
    });
  });

  // Add new field from input
  $$('.mobile-new-field-input').forEach(input => {
    let isInserting = false; // Prevent double insertion from Enter + change events

    // Helper to insert the field
    const insertNewField = () => {
      if (isInserting) return; // Prevent double execution
      if (!input.value.trim()) return;

      isInserting = true;
      const fieldName = input.value.trim();
      const targetId = input.dataset.target;
      const target = $(`#${targetId}`);
      if (target) {
        insertFieldText(target, `{{${fieldName}}}`, targetId);
      }
      input.value = '';
      input.closest('.mobile-field-dropdown')?.classList.add('hidden');

      // Reset flag after a short delay to allow for next insertion
      setTimeout(() => { isInserting = false; }, 100);
    };

    // Enter key (desktop + some mobile keyboards)
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        insertNewField();
      }
    });

    // Change event (mobile Done/checkmark button)
    input.addEventListener('change', insertNewField);
  });

  // Shape properties
  $('#mobile-prop-shapeType')?.addEventListener('change', (e) => {
    updateProp('shapeType', e.target.value);
    populateMobileProps(); // Refresh to show/hide corner radius
  });
  $('#mobile-prop-fill')?.addEventListener('change', (e) => updateProp('fill', e.target.value));
  $('#mobile-prop-strokeWidth')?.addEventListener('change', (e) => updateProp('strokeWidth', parseInt(e.target.value)));
  $('#mobile-prop-cornerRadius')?.addEventListener('change', (e) => updateProp('cornerRadius', parseInt(e.target.value)));

  // Stroke buttons
  $$('[data-stroke]').forEach(btn => {
    btn.addEventListener('click', () => {
      updateProp('stroke', btn.dataset.stroke);
      populateMobileProps();
    });
  });

  // Image properties - use live update for sliders
  const scaleInput = $('#mobile-prop-scale');
  if (scaleInput && element.naturalWidth && element.naturalHeight) {
    scaleInput.addEventListener('input', (e) => {
      const scale = parseInt(e.target.value) / 100;
      const lockRatio = element.lockAspectRatio !== false;
      if (lockRatio) {
        element.width = element.naturalWidth * scale;
        element.height = element.naturalHeight * scale;
      } else {
        element.width = element.naturalWidth * scale;
      }
      state.renderer.clearCache(element.id);
      autoCloneIfEnabled();
      render();
    });
    scaleInput.addEventListener('change', saveOnBlur('width'));
  }
  $('#mobile-prop-lockRatio')?.addEventListener('change', (e) => updateProp('lockAspectRatio', e.target.checked));

  const brightnessInput = $('#mobile-prop-brightness');
  if (brightnessInput) {
    brightnessInput.addEventListener('input', (e) => updatePropLive('brightness', parseInt(e.target.value)));
    brightnessInput.addEventListener('change', saveOnBlur('brightness'));
  }
  const contrastInput = $('#mobile-prop-contrast');
  if (contrastInput) {
    contrastInput.addEventListener('input', (e) => updatePropLive('contrast', parseInt(e.target.value)));
    contrastInput.addEventListener('change', saveOnBlur('contrast'));
  }
  $('#mobile-prop-dither')?.addEventListener('change', (e) => updateProp('dither', e.target.value));
}

/**
 * Update mobile UI state (selection actions, properties sync)
 */
function updateMobileUI() {
  if (!state.mobile.isMobile) return;

  // Show/hide selection actions row
  const selectionRow = $('#mobile-selection-row');
  if (selectionRow) {
    selectionRow.classList.toggle('hidden', state.selectedIds.length === 0);
  }

  // Sync undo/redo button states
  const undoBtn = $('#mobile-undo-btn');
  const redoBtn = $('#mobile-redo-btn');
  if (undoBtn) undoBtn.disabled = state.historyIndex < 0;
  if (redoBtn) redoBtn.disabled = state.historyIndex >= state.history.length - 1;

  // Sync mobile label size selector with desktop
  syncMobileLabelSize();

  // Note: Don't auto-rebuild mobile props panel here - it causes keyboard dismissal during typing
}

/**
 * Sync mobile label size selector and custom inputs with desktop state
 */
function syncMobileLabelSize() {
  const mobileLabelSize = $('#mobile-label-size');
  const desktopLabelSize = $('#label-size');
  const mobileCustomSize = $('#mobile-custom-size');

  if (!mobileLabelSize || !desktopLabelSize) return;

  // Sync selector value
  mobileLabelSize.value = desktopLabelSize.value;

  // Show/hide custom inputs
  if (desktopLabelSize.value === 'custom') {
    mobileCustomSize?.classList.remove('hidden');
    // Sync custom values
    const mobileW = $('#mobile-custom-width');
    const mobileH = $('#mobile-custom-height');
    const mobileRound = $('#mobile-custom-round');
    if (mobileW) mobileW.value = $('#custom-width')?.value || '';
    if (mobileH) mobileH.value = $('#custom-height')?.value || '';
    if (mobileRound) mobileRound.checked = $('#custom-round')?.checked || false;
    // Update visibility based on round
    const isRound = mobileRound?.checked;
    if (mobileH) {
      mobileH.classList.toggle('hidden', isRound);
      mobileH.previousElementSibling?.classList.toggle('hidden', isRound);
    }
  } else {
    mobileCustomSize?.classList.add('hidden');
  }

  // Update delete button visibility for saved custom sizes
  updateDeleteCustomSizeVisibility();
}

// =============================================================================
// HISTORY TILE VIEW
// =============================================================================

/**
 * Show the history tile view, hiding the editor.
 */
function showHistoryView() {
  $('#view-editor').classList.add('hidden');
  $('#view-history').classList.remove('hidden');
  // Hide mobile editor chrome when in history view
  const mobileToolbar = $('#mobile-toolbar');
  const mobileHeader = $('#mobile-header');
  if (mobileToolbar) mobileToolbar.classList.add('hidden');
  if (mobileHeader) mobileHeader.classList.add('hidden');
  renderHistoryTiles();
}

/**
 * Render the Concept B collapsible bottom Session Filmstrip.
 * Displays recent saved labels + active label + prominent "+ Duplicate Current" tile.
 */
function renderSessionFilmstrip() {
  const rail = $('#session-filmstrip-rail');
  const countEl = $('#filmstrip-count');
  if (!rail) return;

  const summaries = listLabels().slice(0, 18);
  const hasCurrentInList = summaries.some(s => s.id === state.currentDocId);

  const items = [];
  if (!hasCurrentInList && state.currentDocId) {
    const draftText = state.elements.find(el => el.type === 'text' && el.text?.trim())?.text?.trim();
    items.push({
      id: state.currentDocId,
      name: state.currentDesignName || draftText || 'Current Label',
      isActive: true,
      isDraft: true,
      thumbnail: state.elements.length > 0 && state.renderer ? captureThumbnailDataURL(150) : '',
      labelSize: state.labelSize,
      updatedAt: Date.now(),
    });
  }

  for (const s of summaries) {
    const isActive = s.id === state.currentDocId;
    const doc = loadLabel(s.id);
    const thumb = isActive && state.elements.length > 0 && state.renderer
      ? captureThumbnailDataURL(150)
      : (doc?.thumbnail || '');
    const firstText = doc?.elements?.find(el => el.type === 'text' && el.text?.trim())?.text?.trim() || '';
    items.push({
      id: s.id,
      name: s.name || firstText || 'Untitled Label',
      isActive,
      isDraft: false,
      thumbnail: thumb,
      firstText,
      labelSize: s.labelSize || { width: 44, height: 16 },
      updatedAt: s.updatedAt,
    });
  }

  if (countEl) {
    countEl.textContent = `${items.length} ${items.length === 1 ? 'label' : 'labels'}`;
  }

  const activeIdx = Math.max(0, items.findIndex(item => item.isActive));
  const cardElements = items.map((item) => {
    const shortName = item.name.replace(/\s+-\s+[A-Z][a-z]{2}\s+\d+.*$/, '').slice(0, 22);
    const sizeText = formatDimensionPair(
      item.labelSize?.width || 44,
      item.labelSize?.height || 16,
      Boolean(item.labelSize?.round),
      'badge'
    );
    const thumbHtml = item.thumbnail
      ? `<img src="${item.thumbnail}" alt="${escapeHtml(shortName)}">`
      : `<span class="text-[11px] font-semibold text-gray-500 truncate px-1">${escapeHtml(item.firstText || sizeText)}</span>`;
    return `<button type="button" class="strip-card${item.isActive ? ' active' : ''}" data-doc-id="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}">
      <div class="strip-thumb">${thumbHtml}</div>
      <div class="strip-meta">
        <span class="truncate">${escapeHtml(shortName || 'Untitled')}</span>
        <span class="text-[9.5px] opacity-75 flex-shrink-0">${item.isActive ? 'Editing' : sizeText}</span>
      </div>
    </button>`;
  });

  const dupCardHtml = `<button type="button" id="filmstrip-duplicate-btn" class="strip-dup-card" title="Save &amp; duplicate current label (⇧⌘D)">
    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
    <strong>+ Duplicate Current</strong>
    <span>Auto-saves &amp; starts next</span>
  </button>`;

  cardElements.splice(Math.min(activeIdx + 1, cardElements.length), 0, dupCardHtml);
  rail.innerHTML = cardElements.join('');

  rail.querySelectorAll('.strip-card').forEach(card => {
    card.addEventListener('click', () => {
      const targetId = card.dataset.docId;
      if (!targetId || targetId === state.currentDocId) return;
      // Auto-save current work before switching labels
      if (state.elements.length > 0 && state.currentDocId) {
        persistCurrentLabel(state, { reason: 'manual', thumbnail: captureThumbnailDataURL() });
      }
      openLabelFromHistory(targetId);
    });
  });

  $('#filmstrip-duplicate-btn')?.addEventListener('click', () => {
    duplicateCurrentLabel();
  });
}

/**
 * Apply a 1-click Starter Layout from the Inspector empty state.
 */
async function applyStarterLayout(starterId) {
  const dims = state.renderer.getSingleLabelDimensions();
  saveHistory();

  if (starterId === 'icon-title') {
    let sticker = null;
    try {
      const pack = await loadPack('essentials');
      sticker = pack.items[0] || null;
    } catch {
      sticker = null;
    }

    const iconSize = Math.round(dims.height * 0.56);
    const padX = Math.max(10, Math.round(dims.height * 0.14));
    const elementsToAdd = [];

    if (sticker) {
      const defaults = getDefaultStyleAndStroke(sticker.packId || 'essentials');
      const svgMarkup = getStickerMarkupForStorage(sticker, {
        size: 256,
        color: '#000000',
        strokeWidth: defaults.strokeWidth,
        style: defaults.style,
      });
      elementsToAdd.push(createIconElement(sticker, {
        x: padX,
        y: Math.round((dims.height - iconSize) / 2),
        width: iconSize,
        height: iconSize,
        zone: state.activeZone,
        packId: sticker.packId || 'essentials',
        strokeWidth: defaults.strokeWidth,
        iconStyle: defaults.style,
        svgMarkup,
      }));
    }

    const titleFont = "'Bebas Neue', sans-serif";
    const fontSize = Math.max(24, Math.round(dims.height * 0.44));
    const textX = sticker ? padX + iconSize + 12 : padX;
    const textEl = createTextElement('LABEL TITLE', {
      x: textX,
      y: Math.round((dims.height - fontSize * 1.15) / 2),
      fontSize,
      fontFamily: titleFont,
      fontWeight: 400,
      align: 'left',
      verticalAlign: 'middle',
      zone: state.activeZone,
    });
    const measured = measureTextBox(state.renderer.ctx, textEl);
    textEl.width = measured.width;
    textEl.height = measured.height;
    textEl.y = Math.round((dims.height - textEl.height) / 2);

    elementsToAdd.push(textEl);
    state.elements.push(...elementsToAdd);
    selectElement(textEl.id);
    applyLoadedFontMetrics(textEl.id, titleFont, 400, 'normal');
    setStatus('Starter layout "Icon + Title" applied');
  } else if (starterId === 'two-line') {
    const titleSize = Math.max(20, Math.round(dims.height * 0.34));
    const subSize = Math.max(12, Math.round(dims.height * 0.18));
    const titleEl = createTextElement('MAIN HEADING', {
      x: 16,
      y: Math.round(dims.height * 0.14),
      fontSize: titleSize,
      fontFamily: 'Montserrat, sans-serif',
      fontWeight: 800,
      align: 'left',
      verticalAlign: 'middle',
      zone: state.activeZone,
    });
    const m1 = measureTextBox(state.renderer.ctx, titleEl);
    titleEl.width = m1.width;
    titleEl.height = m1.height;

    const subEl = createTextElement('Detail or date subtitle', {
      x: 16,
      y: Math.round(titleEl.y + titleEl.height + 2),
      fontSize: subSize,
      fontFamily: 'Inter, sans-serif',
      fontWeight: 500,
      align: 'left',
      verticalAlign: 'middle',
      zone: state.activeZone,
    });
    const m2 = measureTextBox(state.renderer.ctx, subEl);
    subEl.width = m2.width;
    subEl.height = m2.height;

    state.elements.push(titleEl, subEl);
    selectElement(titleEl.id);
    setStatus('Starter layout "2-Line Tag" applied');
  } else if (starterId === 'qr-label') {
    const qrSize = Math.round(dims.height * 0.78);
    const padX = Math.max(8, Math.round(dims.height * 0.11));
    const qrEl = createQRElement('https://example.com', {
      x: padX,
      y: Math.round((dims.height - qrSize) / 2),
      width: qrSize,
      height: qrSize,
      zone: state.activeZone,
    });
    const fontSize = Math.max(20, Math.round(dims.height * 0.32));
    const textEl = createTextElement('SCAN ME', {
      x: padX + qrSize + 14,
      y: Math.round(dims.height * 0.28),
      fontSize,
      fontFamily: 'Inter, sans-serif',
      fontWeight: 700,
      align: 'left',
      verticalAlign: 'middle',
      zone: state.activeZone,
    });
    const m = measureTextBox(state.renderer.ctx, textEl);
    textEl.width = m.width;
    textEl.height = m.height;
    textEl.y = Math.round((dims.height - textEl.height) / 2);

    state.elements.push(qrEl, textEl);
    selectElement(textEl.id);
    setStatus('Starter layout "QR + Label" applied');
  }

  autoCloneIfEnabled();
  render();
  renderSessionFilmstrip();
}

/**
 * Show the editor view, hiding the history.
 */
function showEditorView() {
  $('#view-history').classList.add('hidden');
  $('#view-editor').classList.remove('hidden');
  // Restore mobile editor chrome
  const mobileToolbar = $('#mobile-toolbar');
  const mobileHeader = $('#mobile-header');
  if (mobileToolbar) mobileToolbar.classList.remove('hidden');
  if (mobileHeader) mobileHeader.classList.remove('hidden');
  updateMobileLabelName();
  syncD50LengthPills();
  render();
  renderSessionFilmstrip();
  // Comfortably fit small D50 labels on desktop entry so entire canvas fits with zero clipping
  if (!isMobileViewport() && state.zoom === 1 && state.labelSize.width <= 60 && state.labelSize.height <= 24) {
    requestAnimationFrame(() => {
      const ws = $('#canvas-workspace');
      const dims = state.renderer?.getDimensions();
      if (!ws || !dims?.width || !dims?.height) return;
      if ($('#view-editor')?.classList.contains('hidden')) return;
      const fullBaseW = dims.width + 240;
      const fullBaseH = dims.height + 240;
      const availW = Math.max(200, ws.clientWidth - 48);
      const availH = Math.max(200, ws.clientHeight - 72);
      const rawZoom = Math.min(availW / fullBaseW, availH / fullBaseH);
      const comfortableZoom = clamp(Math.floor(rawZoom / ZOOM.STEP) * ZOOM.STEP, 1, 1.75);
      if (comfortableZoom > 1) {
        state.zoom = comfortableZoom;
        updateZoom();
        resetPanOffset();
      }
    });
  }
}

/**
 * Open a label from the history view into the editor.
 * Mirrors the logic in handleLoad() for restoring state.
 * @param {string} docId - Document ID to load
 */
function openLabelFromHistory(docId) {
  const doc = loadLabel(docId);
  if (!doc) {
    showToast('Label not found', 'error');
    return;
  }

  state.elements = JSON.parse(JSON.stringify(doc.elements || []));
  state.labelSize = doc.labelSize || { width: 44, height: 16 };
  state.selectedIds = [];

  // Restore template data if present
  state.templateData = doc.templateData || [];
  state.selectedRecords = state.templateData.map((_, i) => i);

  // Restore multi-label config if present
  if (doc.multiLabel && doc.multiLabel.enabled) {
    state.multiLabel = { ...doc.multiLabel };
    state.activeZone = 0;

    const select = $('#label-size');
    select.value = 'multi-label';
    $('#custom-size').classList.add('hidden');

    state.renderer.setMultiLabelDimensions(
      state.multiLabel.labelWidth,
      state.multiLabel.labelHeight,
      state.multiLabel.labelsAcross,
      state.multiLabel.gapMm
    );
    state.renderer.setActiveZone(state.activeZone);
    updateZoneToolbar();
  } else {
    state.multiLabel = {
      enabled: false,
      labelWidth: 10,
      labelHeight: 20,
      labelsAcross: 4,
      gapMm: 2,
      cloneMode: true,
    };
    state.activeZone = 0;
    state.renderer.disableMultiLabel();
    $('#zone-toolbar').classList.add('hidden');

    const sizeKey = state.labelSize.round
      ? `${state.labelSize.width}mm Round`
      : `${state.labelSize.width}x${state.labelSize.height}`;
    const select = $('#label-size');
    if (LABEL_SIZES[sizeKey]) {
      select.value = sizeKey;
      $('#custom-size').classList.add('hidden');
    } else {
      select.value = 'custom';
      $('#custom-size').classList.remove('hidden');
      setCustomSizeInputsFromMm(state.labelSize.width, state.labelSize.height, state.labelSize.round || false);
    }

    state.renderer.setDimensions(state.labelSize.width, state.labelSize.height, state.zoom, state.labelSize.round || false);
  }

  state.renderer.clearCache();
  resetHistory();
  updatePrintSize();
  updateToolbarState();
  updatePropertiesPanel();
  detectTemplateFields();

  state.currentDesignName = doc.name || null;
  updateMobileLabelName();
  state.currentDocId = docId;
  setString(KEYS.LAST_ACTIVE_DOC, docId);

  showEditorView();
  setStatus(`Opened "${doc.name || 'Untitled'}"`);

  // Ensure any curated or custom Google Fonts in this label are loaded & re-rendered crisply
  ensureAllElementFontsLoaded(state.elements).then(() => {
    if (state.currentDocId === docId) {
      state.renderer.clearCache();
      render();
      renderSessionFilmstrip();
    }
  });
}

/**
 * Start a new blank label and switch to the editor.
 */
function startNewLabel() {
  state.elements = [];
  state.selectedIds = [];
  state.templateData = [];
  state.templateFields = [];
  state.selectedRecords = [];
  state.currentDesignName = null;
  state.currentDocId = generateDocId();
  setString(KEYS.LAST_ACTIVE_DOC, state.currentDocId);

  // Reset multi-label
  state.multiLabel = {
    enabled: false,
    labelWidth: 10,
    labelHeight: 20,
    labelsAcross: 4,
    gapMm: 2,
    cloneMode: true,
  };
  state.activeZone = 0;
  state.renderer.disableMultiLabel();
  $('#zone-toolbar').classList.add('hidden');

  // Reset to default label size (D50 44x16)
  state.labelSize = { width: 44, height: 16 };
  const select = $('#label-size');
  select.value = '44x16';
  $('#custom-size').classList.add('hidden');
  state.renderer.setDimensions(44, 16, state.zoom, false);

  state.renderer.clearCache();
  resetHistory();
  updatePrintSize();
  updateToolbarState();
  updatePropertiesPanel();
  detectTemplateFields();
  updateMobileLabelName();

  showEditorView();
  setStatus('New label created');
}

/**
 * Flash the canvas container to signal a document transition.
 * Adds a white overlay that fades out over ~350ms.
 */
function flashCanvasTransition() {
  const container = $('#canvas-container');
  if (!container) return;

  // Remove any existing flash overlay
  const existing = container.querySelector('.doc-transition-flash');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'doc-transition-flash flash-active';
  container.appendChild(overlay);

  overlay.addEventListener('animationend', () => overlay.remove(), { once: true });
}

/**
 * Create a new blank label while staying in the editor.
 * Auto-saves the current label first if it has content.
 */
function newBlankLabelInEditor() {
  // Auto-save current work
  if (state.elements.length > 0 && state.currentDocId) {
    const saved = persistCurrentLabel(state, { reason: 'manual', thumbnail: captureThumbnailDataURL() });
    if (!saved) setStatus('Warning: Label could not be saved — storage may be full');
  }

  // Reset state (same as startNewLabel but without showEditorView)
  state.elements = [];
  state.selectedIds = [];
  state.templateData = [];
  state.templateFields = [];
  state.selectedRecords = [];
  state.currentDesignName = null;
  state.currentDocId = generateDocId();
  setString(KEYS.LAST_ACTIVE_DOC, state.currentDocId);

  // Reset multi-label
  state.multiLabel = {
    enabled: false,
    labelWidth: 10,
    labelHeight: 20,
    labelsAcross: 4,
    gapMm: 2,
    cloneMode: true,
  };
  state.activeZone = 0;
  state.renderer.disableMultiLabel();
  $('#zone-toolbar').classList.add('hidden');

  // Reset to default label size (D50 44x16)
  state.labelSize = { width: 44, height: 16 };
  const select = $('#label-size');
  select.value = '44x16';
  $('#custom-size').classList.add('hidden');
  state.renderer.setDimensions(44, 16, state.zoom, false);

  state.renderer.clearCache();
  resetHistory();
  updatePrintSize();
  updateToolbarState();
  updatePropertiesPanel();
  detectTemplateFields();
  updateMobileLabelName();

  render();
  renderSessionFilmstrip();
  flashCanvasTransition();
  setStatus('New label created');
}

/**
 * Duplicate the current label and load the copy in the editor.
 * Auto-saves the current label first, deep-clones elements cleanly,
 * resets undo history, updates the Session Filmstrip, and auto-selects
 * the first text element for fast batch editing (Print -> New Duplicate -> Type -> Print).
 */
function duplicateCurrentLabel() {
  if (!state.currentDocId) {
    state.currentDocId = generateDocId();
  }

  // Commit inline editing if currently typing
  if (state.editingTextId) {
    stopInlineEdit(true);
  }

  // Auto-save current work first with fresh thumbnail
  persistCurrentLabel(state, { reason: 'manual', thumbnail: captureThumbnailDataURL() });

  // Create the duplicate
  const newDoc = duplicateLabel(state.currentDocId);
  if (!newDoc) {
    showToast('Failed to duplicate label', 'error');
    return;
  }

  // Deep-clone elements so edits on the duplicate never mutate prior references
  state.elements = JSON.parse(JSON.stringify(newDoc.elements || []));
  state.currentDocId = newDoc.id;
  state.currentDesignName = newDoc.name;
  setString(KEYS.LAST_ACTIVE_DOC, newDoc.id);

  // Reset undo history cleanly for the new duplicate label
  state.renderer.clearCache();
  resetHistory();

  // Auto-select the first text element if one exists so user can edit immediately
  const firstText = state.elements.find(el => el.type === 'text');
  state.selectedIds = firstText ? [firstText.id] : [];

  updateMobileLabelName();
  updateToolbarState();
  updatePropertiesPanel();
  detectTemplateFields();
  render();
  renderSessionFilmstrip();
  flashCanvasTransition();
  setStatus('Label duplicated');
  showToast('Saved & duplicated — ready for next label', 'info');
}

/**
 * Capture a rasterized thumbnail data URL from the current editor canvas.
 * Should be called at save time when the canvas is fully rendered.
 * @param {number} maxWidth - Maximum thumbnail width in CSS pixels
 * @returns {string} JPEG data URL
 */
function captureThumbnailDataURL(maxWidth = 180) {
  const labelW = state.renderer.labelWidth;
  const labelH = state.renderer.labelHeight;
  if (!labelW || !labelH) return '';

  const scale = maxWidth / labelW;
  const thumbW = Math.round(labelW * scale);
  const thumbH = Math.round(labelH * scale);

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW * 2; // 2x for sharpness
  thumbCanvas.height = thumbH * 2;

  const ctx = thumbCanvas.getContext('2d');
  ctx.scale(2, 2);

  // White background
  const isRound = state.labelSize?.round || false;
  if (isRound) {
    ctx.beginPath();
    ctx.arc(thumbW / 2, thumbH / 2, Math.min(thumbW, thumbH) / 2, 0, Math.PI * 2);
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.clip();
  } else {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, thumbW, thumbH);
  }

  // Render current elements at thumbnail scale
  ctx.save();
  ctx.scale(scale, scale);
  const elements = evaluateExpressions(state.elements);
  if (elements.length > 0) {
    state.renderer.renderAllToContext(ctx, elements, []);
  }
  ctx.restore();

  return thumbCanvas.toDataURL('image/jpeg', 0.6);
}

/**
 * Generate a thumbnail canvas for a label document.
 * Used as fallback for legacy labels without a stored thumbnail.
 * @param {object} doc - Full label document (with elements, labelSize)
 * @param {number} maxWidth - Maximum thumbnail width in CSS pixels
 * @returns {HTMLCanvasElement}
 */
function generateThumbnail(doc, maxWidth = 180) {
  const dpr = window.devicePixelRatio || 1;
  const labelW = doc.labelSize?.width || 40;
  const labelH = doc.labelSize?.height || 30;
  const isRound = doc.labelSize?.round || false;

  // Scale to fit maxWidth while maintaining aspect ratio
  const scale = maxWidth / labelW;
  const canvasW = Math.round(labelW * scale);
  const canvasH = Math.round(labelH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW * dpr;
  canvas.height = canvasH * dpr;
  canvas.style.width = canvasW + 'px';
  canvas.style.height = canvasH + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  // Draw white background
  if (isRound) {
    ctx.beginPath();
    ctx.arc(canvasW / 2, canvasH / 2, Math.min(canvasW, canvasH) / 2, 0, Math.PI * 2);
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.clip();
  } else {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  // Scale context to map label coordinates to canvas coordinates
  ctx.save();
  ctx.scale(scale, scale);

  // Render elements using the existing renderer
  const elements = doc.elements || [];
  if (elements.length > 0) {
    state.renderer.renderAllToContext(ctx, elements, []);
  }

  ctx.restore();
  return canvas;
}

/**
 * Format a timestamp as relative time.
 * @param {number} timestamp - Unix timestamp in ms
 * @returns {string}
 */
function formatRelativeTime(timestamp) {
  if (!timestamp) return '';
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;

  // Older than a week: show date
  const d = new Date(timestamp);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// =============================================================================
// HISTORY CONTEXT MENU
// =============================================================================

/** Currently targeted doc for the history context menu */
let historyContextDocId = null;

function hideHistoryContextMenu() {
  const menu = $('#history-context-menu');
  if (!menu) return;
  menu.classList.add('hidden');
  menu.style.left = '';
  menu.style.top = '';
  historyContextDocId = null;
}

function showHistoryContextMenu(docId, docName, isFavorite, clientX, clientY) {
  const menu = $('#history-context-menu');
  if (!menu) return;

  historyContextDocId = docId;

  // Update favorite label
  const favItem = $('#hctx-favorite');
  if (favItem) {
    favItem.querySelector('span').textContent = isFavorite ? 'Unfavorite' : 'Favorite';
  }

  menu.classList.remove('hidden');

  // Position near click, clamped to viewport
  const rect = menu.getBoundingClientRect();
  const margin = 8;
  const left = Math.max(margin, Math.min(clientX, window.innerWidth - rect.width - margin));
  const top = Math.max(margin, Math.min(clientY, window.innerHeight - rect.height - margin));

  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

function handleHistoryContextAction(action) {
  const docId = historyContextDocId;
  if (!docId) return;

  hideHistoryContextMenu();

  const doc = loadLabel(docId);
  if (!doc) {
    showToast('Label not found', 'error');
    return;
  }

  switch (action) {
    case 'edit':
      openLabelFromHistory(docId);
      break;

    case 'rename': {
      const newName = prompt('Rename label:', doc.name || 'Untitled');
      if (newName !== null && newName.trim() !== '') {
        renameLabel(docId, newName.trim());
        renderHistoryTiles();
        showToast('Label renamed', 'info');
      }
      break;
    }

    case 'favorite':
      setFavorite(docId, !doc.isFavorite);
      renderHistoryTiles();
      break;

    case 'duplicate': {
      const newDoc = duplicateLabel(docId);
      if (newDoc) {
        renderHistoryTiles();
        showToast('Label duplicated', 'info');
      } else {
        showToast('Failed to duplicate', 'error');
      }
      break;
    }

    case 'export':
      exportLabelDoc(docId);
      break;

    case 'delete':
      if (confirm(`Delete "${doc.name || 'Untitled'}"?`)) {
        deleteLabel(docId);
        renderHistoryTiles();
        showToast('Label deleted', 'info');
      }
      break;
  }
}

/**
 * Create a tile DOM element for a label.
 * @param {object} doc - Full label document
 * @param {object} summary - Summary from listLabels()
 * @returns {HTMLElement}
 */
function createTileElement(doc, summary) {
  const tile = document.createElement('div');
  tile.className = 'history-tile';

  // Thumbnail wrap — use stored rasterized image when available
  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'history-tile-canvas-wrap';
  if (doc.thumbnail) {
    const img = document.createElement('img');
    img.src = doc.thumbnail;
    img.alt = summary.name || 'Label preview';
    img.draggable = false;
    canvasWrap.appendChild(img);
  } else {
    // Fallback: re-render for legacy labels without stored thumbnail
    const canvas = generateThumbnail(doc);
    canvasWrap.appendChild(canvas);
  }
  tile.appendChild(canvasWrap);

  // Info section
  const info = document.createElement('div');
  info.className = 'history-tile-info';

  const name = document.createElement('div');
  name.className = 'history-tile-name';
  name.textContent = summary.name || 'Untitled';
  name.title = summary.name || 'Untitled';
  info.appendChild(name);

  const meta = document.createElement('div');
  meta.className = 'history-tile-meta';
  const parts = [];
  parts.push(formatRelativeTime(summary.updatedAt));
  if (summary.elementCount > 0) {
    parts.push(`${summary.elementCount} el`);
  }
  const sizeLabel = summary.labelSize
    ? (summary.labelSize.round
        ? `${summary.labelSize.width}mm`
        : `${summary.labelSize.width}x${summary.labelSize.height}`)
    : '';
  if (sizeLabel) parts.push(sizeLabel);
  meta.textContent = parts.join(' \u00b7 ');
  info.appendChild(meta);

  tile.appendChild(info);

  // Favorite indicator (always visible when favorited, no click handler)
  if (summary.isFavorite) {
    const favIndicator = document.createElement('div');
    favIndicator.className = 'history-tile-fav-indicator';
    favIndicator.innerHTML = '<svg width="12" height="12" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>';
    tile.appendChild(favIndicator);
  }

  // Three-dot overflow button
  const overflowBtn = document.createElement('button');
  overflowBtn.className = 'history-tile-overflow';
  overflowBtn.title = 'More actions';
  overflowBtn.innerHTML = '<svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
  overflowBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = overflowBtn.getBoundingClientRect();
    showHistoryContextMenu(summary.id, summary.name, summary.isFavorite, rect.right, rect.bottom);
  });
  tile.appendChild(overflowBtn);

  // Right-click context menu
  tile.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    showHistoryContextMenu(summary.id, summary.name, summary.isFavorite, e.clientX, e.clientY);
  });

  // Click to open
  tile.addEventListener('click', () => {
    openLabelFromHistory(summary.id);
  });

  return tile;
}

/**
 * Render all history tiles into the grid sections.
 */
function renderHistoryTiles() {
  const summaries = listLabels();
  const favoritesGrid = $('#history-favorites-grid');
  const allGrid = $('#history-all-grid');
  const favSection = $('#history-favorites-section');
  const emptyState = $('#history-empty');
  const allSection = $('#history-all-section');

  // Clear grids
  favoritesGrid.innerHTML = '';
  allGrid.innerHTML = '';

  if (summaries.length === 0) {
    favSection.classList.add('hidden');
    allSection.classList.add('hidden');
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  allSection.classList.remove('hidden');

  const favorites = summaries.filter(s => s.isFavorite);
  const allLabels = summaries; // All labels shown in "All" section too

  // Favorites
  if (favorites.length > 0) {
    favSection.classList.remove('hidden');
    favorites.forEach(summary => {
      const doc = loadLabel(summary.id);
      if (doc) {
        favoritesGrid.appendChild(createTileElement(doc, summary));
      }
    });
  } else {
    favSection.classList.add('hidden');
  }

  // All labels
  allLabels.forEach(summary => {
    const doc = loadLabel(summary.id);
    if (doc) {
      allGrid.appendChild(createTileElement(doc, summary));
    }
  });
}

/**
 * Initialize the application
 */
function init() {
  if (!checkCompatibility()) {
    return;
  }

  // Configure error handlers
  configureErrorHandlers({
    setStatus: setStatus,
  });

  // Restore last active document or create a new one
  const lastDocId = getString(KEYS.LAST_ACTIVE_DOC);
  const lastDoc = lastDocId ? loadLabel(lastDocId) : null;
  if (lastDoc && lastDoc.elements && lastDoc.elements.length > 0) {
    state.currentDocId = lastDocId;
    state.elements = lastDoc.elements;
    state.labelSize = lastDoc.labelSize || state.labelSize;
    state.currentDesignName = lastDoc.name || null;
  } else {
    state.currentDocId = generateDocId();
  }

  // Initialize local fonts (show button or auto-load if previously enabled)
  initLocalFonts();

  // Create canvas renderer
  const canvas = $('#preview-canvas');
  state.renderer = new CanvasRenderer(canvas);
  state.renderer.setDimensions(state.labelSize.width, state.labelSize.height, state.zoom, state.labelSize.round || false);
  // Re-render when async content (barcodes, QR codes) finishes loading
  // Use requestAnimationFrame to batch multiple async loads
  let asyncRenderPending = false;
  state.renderer.onAsyncLoad = () => {
    if (!asyncRenderPending) {
      asyncRenderPending = true;
      requestAnimationFrame(() => {
        asyncRenderPending = false;
        render();
      });
    }
  };
  updatePrintSize();

  // Label size
  $('#label-size').addEventListener('change', handleLabelSizeChange);
  $('#custom-width').addEventListener('change', handleCustomSizeChange);
  $('#custom-height').addEventListener('change', handleCustomSizeChange);
  $('#custom-round').addEventListener('change', handleCustomSizeChange);

  // Save / delete custom label sizes
  $('#save-custom-size')?.addEventListener('click', saveCustomLabelSize);
  $('#delete-custom-size')?.addEventListener('click', deleteCustomLabelSize);
  $('#mobile-save-custom-size')?.addEventListener('click', saveCustomLabelSize);
  $('#mobile-delete-custom-size')?.addEventListener('click', deleteCustomLabelSize);

  // P12/A30 label length adjust buttons
  $('#length-plus')?.addEventListener('click', () => adjustLabelLength(5));
  $('#length-minus')?.addEventListener('click', () => adjustLabelLength(-5));
  $('#mobile-length-plus')?.addEventListener('click', () => adjustLabelLength(5));
  $('#mobile-length-minus')?.addEventListener('click', () => adjustLabelLength(-5));

  // Tape width selector (for P12/A30 tape printers)
  $('#tape-width')?.addEventListener('change', (e) => {
    setTapeWidth(parseInt(e.target.value, 10));
  });
  $('#mobile-tape-width')?.addEventListener('change', (e) => {
    setTapeWidth(parseInt(e.target.value, 10));
  });

  // Connection type
  const connType = $('#conn-type');
  if (!('usb' in navigator)) {
    const usbOption = connType.querySelector('option[value="usb"]');
    if (usbOption) usbOption.remove();
  }
  connType.addEventListener('change', (e) => {
    state.connectionType = e.target.value;
    const btn = $('#connect-btn');
    btn.textContent = 'Connect';
    btn.classList.remove('bg-green-100', 'text-green-800', 'border-green-300');
    btn.classList.add('bg-white', 'hover:bg-gray-50');
    updateConnectionStatus(false);
    // Reset to M-series sizes when disconnecting/changing connection
    updateLabelSizeDropdown('', 'auto');
    updateLengthAdjustButtons();
  });

  // Properties panel tab switching
  $$('.props-tab').forEach(tab => {
    tab.addEventListener('click', () => switchPropsTab(tab.dataset.tab));
  });

  // Info dialog
  $('#info-btn')?.addEventListener('click', showInfoDialog);
  $('#info-close').addEventListener('click', hideInfoDialog);
  $('#info-dialog').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideInfoDialog();
  });

  // Keyboard shortcuts modal
  $('#shortcuts-close').addEventListener('click', hideShortcutsModal);
  $('#shortcuts-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideShortcutsModal();
  });

  // Multi-label modal
  $('#multi-label-close').addEventListener('click', hideMultiLabelModal);
  $('#multi-label-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideMultiLabelModal();
  });
  $('#multi-label-apply').addEventListener('click', applyMultiLabelConfig);
  $('#multi-label-save-preset').addEventListener('click', saveMultiLabelPreset);
  $('#multi-label-delete-preset').addEventListener('click', deleteMultiLabelPreset);
  $('#multi-label-preset').addEventListener('change', (e) => {
    if (e.target.value) {
      loadMultiLabelPreset(e.target.value);
    } else {
      $('#multi-label-delete-preset').classList.add('hidden');
    }
  });

  // Multi-label input updates
  $('#multi-label-width').addEventListener('input', updateMultiLabelPreview);
  $('#multi-label-height').addEventListener('input', updateMultiLabelPreview);
  $('#multi-label-count').addEventListener('input', updateMultiLabelPreview);
  $('#multi-label-gap').addEventListener('input', updateMultiLabelPreview);

  // Zone toolbar controls
  $('#clone-to-all-btn').addEventListener('click', cloneToAllZones);
  $('#zone-clone-mode').addEventListener('change', (e) => {
    state.multiLabel.cloneMode = e.target.checked;
  });
  $('#exit-multi-label-btn').addEventListener('click', exitMultiLabelMode);

  // Connect and print
  $('#connect-btn').addEventListener('click', handleConnect);
  $('#print-btn').addEventListener('click', () => enqueuePrint(handlePrint));

  // ── Copies stepper ──────────────────────────────────────────────
  {
    const desktopStepper = $('#copies-stepper');
    const desktopInput = $('#copies-stepper-input');
    const desktopDec = $('#copies-dec');
    const desktopInc = $('#copies-inc');
    const mobileStepper = $('#mobile-copies-stepper');
    const mobileInput = $('#mobile-copies-stepper-input');
    const mobileDec = $('#mobile-copies-dec');
    const mobileInc = $('#mobile-copies-inc');
    const dialogCopiesInput = $('#print-copies');

    /** Sync all copies UI from state */
    function syncCopiesUI() {
      const v = state.printSettings.copies;
      desktopInput.value = v;
      mobileInput.value = v;
      if (dialogCopiesInput) dialogCopiesInput.value = v;
      // Visual highlight when copies > 1
      desktopStepper.classList.toggle('copies-multi', v > 1);
      mobileStepper.classList.toggle('copies-multi', v > 1);
    }

    /** Set copies, clamp, persist, sync UI */
    function setCopies(val) {
      state.printSettings.copies = validateCopies(val);
      setJSON(KEYS.PRINT_SETTINGS, state.printSettings);
      syncCopiesUI();
    }

    // Initialise from saved state
    syncCopiesUI();

    // Increment / decrement buttons (both desktop and mobile)
    function handleDec() { setCopies(state.printSettings.copies - 1); }
    function handleInc() { setCopies(state.printSettings.copies + 1); }
    desktopDec.addEventListener('click', handleDec);
    desktopInc.addEventListener('click', handleInc);
    mobileDec.addEventListener('click', handleDec);
    mobileInc.addEventListener('click', handleInc);

    // Direct input (change + blur)
    function handleInputChange(e) { setCopies(e.target.value); }
    desktopInput.addEventListener('change', handleInputChange);
    mobileInput.addEventListener('change', handleInputChange);
    desktopInput.addEventListener('blur', handleInputChange);
    mobileInput.addEventListener('blur', handleInputChange);

    // Select all on focus for easy overwrite
    function handleInputFocus(e) { e.target.select(); }
    desktopInput.addEventListener('focus', handleInputFocus);
    mobileInput.addEventListener('focus', handleInputFocus);

    // Keyboard: arrow up/down in the input
    function handleInputKey(e) {
      if (e.key === 'ArrowUp') { e.preventDefault(); setCopies(state.printSettings.copies + 1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setCopies(state.printSettings.copies - 1); }
      else if (e.key === 'Enter') { e.target.blur(); }
    }
    desktopInput.addEventListener('keydown', handleInputKey);
    mobileInput.addEventListener('keydown', handleInputKey);

    // Drag interaction on the number input (vertical drag to change value)
    function attachDrag(inputEl) {
      let dragging = false;
      let startY = 0;
      let startVal = 1;

      function onPointerDown(e) {
        // Only start drag from the input itself, and skip if already focused for text editing
        if (document.activeElement === inputEl && inputEl.selectionStart !== inputEl.selectionEnd) return;
        dragging = true;
        startY = e.clientY;
        startVal = state.printSettings.copies;
        inputEl.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
      function onPointerMove(e) {
        if (!dragging) return;
        const delta = Math.round((startY - e.clientY) / 8);
        if (delta !== 0) {
          setCopies(startVal + delta);
        }
      }
      function onPointerUp(e) {
        if (!dragging) return;
        dragging = false;
        try { inputEl.releasePointerCapture(e.pointerId); } catch (_) {}
      }

      inputEl.addEventListener('pointerdown', onPointerDown);
      inputEl.addEventListener('pointermove', onPointerMove);
      inputEl.addEventListener('pointerup', onPointerUp);
      inputEl.addEventListener('pointercancel', onPointerUp);
    }
    attachDrag(desktopInput);
    attachDrag(mobileInput);

    // Keep dialog copies input in sync → when dialog saves, it already updates state;
    // when dialog opens, sync from state. Also listen for changes on the dialog input
    // so the stepper stays in sync.
    if (dialogCopiesInput) {
      dialogCopiesInput.addEventListener('change', () => {
        setCopies(dialogCopiesInput.value);
      });
    }

    // Expose syncCopiesUI globally so the print-settings-save handler can call it
    window._syncCopiesUI = syncCopiesUI;
  }

  // Printer info popup
  const printerInfoPopup = $('#printer-info-popup');
  const printerInfoBtn = $('#printer-info-btn');

  printerInfoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = printerInfoPopup.classList.contains('hidden');
    if (isHidden) {
      // Position popup below the button
      const rect = printerInfoBtn.getBoundingClientRect();
      printerInfoPopup.style.top = `${rect.bottom + 8}px`;
      printerInfoPopup.style.right = `${window.innerWidth - rect.right}px`;
      printerInfoPopup.classList.remove('hidden');
    } else {
      printerInfoPopup.classList.add('hidden');
    }
  });

  $('#printer-info-refresh').addEventListener('click', async () => {
    if (state.transport?.isConnected() && state.transport.queryAll) {
      try {
        setStatus('Querying printer...');
        await state.transport.queryAll();
        setStatus('Printer info updated');
      } catch (e) {
        console.warn('Failed to query printer:', e.message);
        setStatus('Query failed');
      }
    }
  });

  $('#printer-info-disconnect').addEventListener('click', async () => {
    printerInfoPopup.classList.add('hidden');
    if (state.transport) {
      try {
        await state.transport.disconnect();
      } catch (e) {
        console.warn('Disconnect error:', e.message);
      }
      state.transport = null;
    }
    updateConnectionStatus(false);
    setStatus('Disconnected');
  });

  // Close popup when clicking outside
  document.addEventListener('click', (e) => {
    if (!printerInfoPopup.contains(e.target) && !printerInfoBtn.contains(e.target)) {
      printerInfoPopup.classList.add('hidden');
    }
  });

  // Print settings dialog (mobile fallback — desktop uses Device tab)
  const printSettingsDialog = $('#print-settings-dialog');
  const densitySlider = $('#print-density');
  const densityValue = $('#print-density-value');
  const copiesInput = $('#print-copies');
  const feedSelect = $('#print-feed');
  const printerModelSelect = $('#printer-model');
  // Dialog-specific elements (prefixed IDs for mobile dialog)
  const dialogDensitySlider = $('#dialog-print-density');
  const dialogDensityValue = $('#dialog-print-density-value');
  const dialogFeedSelect = $('#dialog-print-feed');
  const dialogPrinterModelSelect = $('#dialog-printer-model');

  // Load saved print settings from localStorage
  const savedPrintSettings = getJSON(KEYS.PRINT_SETTINGS, null);
  if (savedPrintSettings) {
    const settings = savedPrintSettings;
    if (settings) {
      // Migrate old printerModel values to new format
      if (settings.printerModel === 'narrow') {
        settings.printerModel = 'narrow-48';
      } else if (settings.printerModel === 'wide') {
        settings.printerModel = 'wide-72';
      }
      state.printSettings = { ...state.printSettings, ...settings };
      // Sync device tab controls
      densitySlider.value = state.printSettings.density;
      densityValue.textContent = state.printSettings.density;
      feedSelect.value = state.printSettings.feed;
      printerModelSelect.value = state.printSettings.printerModel || 'auto';
      // Sync dialog controls
      if (dialogDensitySlider) dialogDensitySlider.value = state.printSettings.density;
      if (dialogDensityValue) dialogDensityValue.textContent = state.printSettings.density;
      if (copiesInput) copiesInput.value = state.printSettings.copies;
      if (dialogFeedSelect) dialogFeedSelect.value = state.printSettings.feed;
      if (dialogPrinterModelSelect) dialogPrinterModelSelect.value = state.printSettings.printerModel || 'auto';
    }
  }

  // Restore saved label size selection
  // First, update the dropdown options based on the restored printer model
  {
    const restoredModel = state.printSettings.printerModel || 'auto';
    // When model is 'auto', use last connected printer name for auto-detection
    // so that D-series (and other non-M-series) sizes persist across page reloads
    const lastPrinterForRestore = (restoredModel === 'auto') ? getString(KEYS.LAST_PRINTER, '') : '';
    updateLabelSizeDropdown(lastPrinterForRestore, restoredModel);

    const savedLabelSize = getString(KEYS.SELECTED_LABEL_SIZE, null);
    if (savedLabelSize) {
      const labelSelect = $('#label-size');
      // Check if the saved value exists in the current dropdown options
      const optionExists = Array.from(labelSelect.options).some(opt => opt.value === savedLabelSize);
      if (optionExists) {
        // Read saved custom dimensions BEFORE handleLabelSizeChange() overwrites storage
        const savedCustomData = savedLabelSize === 'custom'
          ? getJSON(KEYS.SELECTED_LABEL_SIZE + '_custom', null)
          : null;
        labelSelect.value = savedLabelSize;
        handleLabelSizeChange();
        if (savedLabelSize === 'custom' && savedCustomData) {
          setCustomSizeInputsFromMm(savedCustomData.width, savedCustomData.height, savedCustomData.round || false);
          handleCustomSizeChange();
        }
      }
      // If saved value doesn't exist, updateLabelSizeDropdown already set a sensible default
    }
  }

  // Show last connected printer name on connect button as a hint
  {
    const lastPrinter = getString(KEYS.LAST_PRINTER, null);
    if (lastPrinter) {
      const connectBtn = $('#connect-btn');
      if (connectBtn) {
        connectBtn.textContent = `Connect (${lastPrinter})`;
        connectBtn.title = `Last connected: ${lastPrinter}. Click to reconnect.`;
      }
      const mobileConnectBtn = $('#mobile-connect-btn');
      if (mobileConnectBtn) {
        mobileConnectBtn.title = `Last connected: ${lastPrinter}`;
      }
    }
  }

  // Dither preview toggle (shows exact print output for all elements)
  const ditherPreviewBtn = $('#dither-preview-btn');
  const updatePreviewButtonState = () => {
    const mobileBtn = $('#mobile-dither-preview-btn');
    if (state.ditherPreview) {
      ditherPreviewBtn?.classList.remove('bg-gray-100', 'text-gray-700');
      ditherPreviewBtn?.classList.add('bg-blue-500', 'text-white');
      mobileBtn?.classList.remove('bg-gray-100', 'text-gray-700');
      mobileBtn?.classList.add('bg-blue-500', 'text-white');
    } else {
      ditherPreviewBtn?.classList.remove('bg-blue-500', 'text-white');
      ditherPreviewBtn?.classList.add('bg-gray-100', 'text-gray-700');
      mobileBtn?.classList.remove('bg-blue-500', 'text-white');
      mobileBtn?.classList.add('bg-gray-100', 'text-gray-700');
    }
  };

  ditherPreviewBtn?.addEventListener('click', () => {
    state.ditherPreview = !state.ditherPreview;
    state.renderer.setDitherPreview(state.ditherPreview);
    updatePreviewButtonState();
    setStatus(state.ditherPreview ? 'Print preview: ON' : 'Print preview: OFF');
    render();
  });

  $('#print-settings-btn')?.addEventListener('click', () => {
    // Update dialog with current values
    if (dialogDensitySlider) dialogDensitySlider.value = state.printSettings.density;
    if (dialogDensityValue) dialogDensityValue.textContent = state.printSettings.density;
    if (copiesInput) copiesInput.value = state.printSettings.copies;
    if (dialogFeedSelect) dialogFeedSelect.value = state.printSettings.feed;
    if (dialogPrinterModelSelect) dialogPrinterModelSelect.value = state.printSettings.printerModel || 'auto';
    printSettingsDialog.classList.remove('hidden');
  });

  $('#print-settings-close').addEventListener('click', () => {
    printSettingsDialog.classList.add('hidden');
  });

  // Device tab: live-save density changes
  densitySlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    densityValue.textContent = val;
    state.printSettings.density = val;
    setJSON(KEYS.PRINT_SETTINGS, state.printSettings);
    // Sync dialog if it exists
    if (dialogDensitySlider) dialogDensitySlider.value = val;
    if (dialogDensityValue) dialogDensityValue.textContent = val;
  });

  // Device tab: live-save feed changes
  feedSelect.addEventListener('change', (e) => {
    state.printSettings.feed = parseInt(e.target.value);
    setJSON(KEYS.PRINT_SETTINGS, state.printSettings);
    if (dialogFeedSelect) dialogFeedSelect.value = e.target.value;
  });

  // Device tab: live-save printer model changes
  printerModelSelect.addEventListener('change', (e) => {
    state.printSettings.printerModel = e.target.value;
    setJSON(KEYS.PRINT_SETTINGS, state.printSettings);
    if (dialogPrinterModelSelect) dialogPrinterModelSelect.value = e.target.value;
    // Update UI based on printer model
    const deviceName = state.transport?.getDeviceName?.() || '';
    updateLabelSizeDropdown(deviceName, state.printSettings.printerModel);
    updateLengthAdjustButtons();
  });

  // Dialog density slider (mobile fallback)
  dialogDensitySlider?.addEventListener('input', (e) => {
    if (dialogDensityValue) dialogDensityValue.textContent = e.target.value;
  });

  $('#print-settings-reset').addEventListener('click', () => {
    state.printSettings = { density: 6, copies: 1, feed: 32, printerModel: 'auto' };
    // Sync device tab controls
    densitySlider.value = 6;
    densityValue.textContent = '6';
    feedSelect.value = 32;
    printerModelSelect.value = 'auto';
    // Sync dialog controls
    if (dialogDensitySlider) dialogDensitySlider.value = 6;
    if (dialogDensityValue) dialogDensityValue.textContent = '6';
    if (copiesInput) copiesInput.value = 1;
    if (dialogFeedSelect) dialogFeedSelect.value = 32;
    if (dialogPrinterModelSelect) dialogPrinterModelSelect.value = 'auto';
    setJSON(KEYS.PRINT_SETTINGS, state.printSettings);
    if (window._syncCopiesUI) window._syncCopiesUI();
  });

  $('#print-settings-save').addEventListener('click', () => {
    // Read from dialog elements (mobile fallback)
    state.printSettings.density = parseInt(dialogDensitySlider?.value || densitySlider.value);
    state.printSettings.copies = Math.max(PRINT.MIN_COPIES, Math.min(PRINT.MAX_COPIES, parseInt(copiesInput?.value) || PRINT.DEFAULT_COPIES));
    state.printSettings.feed = parseInt(dialogFeedSelect?.value || feedSelect.value);
    state.printSettings.printerModel = dialogPrinterModelSelect?.value || printerModelSelect.value;

    // Save to localStorage
    setJSON(KEYS.PRINT_SETTINGS, state.printSettings);

    // Sync device tab controls with saved values
    densitySlider.value = state.printSettings.density;
    densityValue.textContent = state.printSettings.density;
    feedSelect.value = state.printSettings.feed;
    printerModelSelect.value = state.printSettings.printerModel;

    // Update UI based on printer model (for P12 length buttons and label sizes)
    const deviceName = state.transport?.getDeviceName?.() || '';
    updateLabelSizeDropdown(deviceName, state.printSettings.printerModel);
    updateLengthAdjustButtons();

    // Sync stepper UI with new copies value
    if (window._syncCopiesUI) window._syncCopiesUI();

    printSettingsDialog.classList.add('hidden');
    setStatus('Print settings saved');
  });

  // Close dialog on backdrop click
  printSettingsDialog.addEventListener('click', (e) => {
    if (e.target === printSettingsDialog) {
      printSettingsDialog.classList.add('hidden');
    }
  });

  // Density test button handler (shared logic)
  async function handleDensityTest(btn) {
    const originalText = btn.innerHTML;
    try {
      if (!state.transport || !state.transport.isConnected()) {
        printSettingsDialog.classList.add('hidden');
        setStatus('Connecting...');
        await handleConnect();
        if (!state.transport || !state.transport.isConnected()) {
          throw new Error('Please connect to printer first');
        }
      }
      btn.disabled = true;
      btn.innerHTML = 'Printing test...';
      printSettingsDialog.classList.add('hidden');
      setStatus('Printing density test (8 strips)...');
      await printDensityTest(
        state.transport,
        state.connectionType === 'ble',
        (progress) => setStatus(`Printing density test... ${progress}%`)
      );
      setStatus('Density test complete! Compare the 8 strips (1=lightest, 8=darkest)');
    } catch (error) {
      logError(error, 'densityTest');
      setStatus(error.message || 'Density test failed');
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalText;
    }
  }

  // Device tab density test
  $('#print-density-test').addEventListener('click', async () => {
    await handleDensityTest($('#print-density-test'));
  });

  // Dialog density test (mobile fallback)
  $('#dialog-print-density-test')?.addEventListener('click', async () => {
    await handleDensityTest($('#dialog-print-density-test'));
  });

  // Add element buttons
  $('#add-text').addEventListener('click', addTextElement);
  $('#add-image').addEventListener('click', () => {
    closeToolbarMenus();
    $('#image-file-input').click();
  });
  $('#image-file-input').addEventListener('change', (e) => {
    if (e.target.files[0]) {
      addImageElement(e.target.files[0]);  // Validation inside function
      e.target.value = '';
    }
  });

  // Stickers & Graphics button (desktop rail toggles left drawer; mobile opens modal)
  $('#add-icon').addEventListener('click', () => toggleStickerDrawer());

  // Sticker drawer close & search
  $('#sticker-drawer-close')?.addEventListener('click', closeStickerDrawer);
  $('#sticker-drawer-search')?.addEventListener('input', (e) => {
    clearTimeout(drawerDebounceTimer);
    drawerSearchQuery = e.target.value;
    drawerVisibleLimit = STICKER_PAGE_LIMIT;
    drawerDebounceTimer = setTimeout(() => {
      renderStickerDrawerPacks();
      refreshStickerDrawer();
    }, 140);
  });

  // Prominent top-bar split button: "New Duplicate"
  $('#quick-duplicate-btn')?.addEventListener('click', () => {
    closeToolbarMenus();
    duplicateCurrentLabel();
  });

  // Editable top-bar document title
  const editorDocTitle = $('#editor-doc-title');
  if (editorDocTitle) {
    const commitDocTitle = () => {
      const nextName = editorDocTitle.value.trim();
      if (!nextName) {
        updateMobileLabelName();
        return;
      }
      state.currentDesignName = nextName;
      if (state.currentDocId) {
        if (!loadLabel(state.currentDocId)) {
          persistCurrentLabel(state, { reason: 'manual', thumbnail: captureThumbnailDataURL() });
        }
        renameLabel(state.currentDocId, nextName);
      }
      updateMobileLabelName();
      renderSessionFilmstrip();
      setStatus(`Renamed to "${nextName}"`);
    };
    editorDocTitle.addEventListener('change', commitDocTitle);
    editorDocTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        editorDocTitle.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        updateMobileLabelName();
        editorDocTitle.blur();
      }
    });
  }

  // Inline D50 Quick Length Pills (top bar + Inspector quick-start)
  const selectQuickLabelSize = (sizeVal) => {
    const select = $('#label-size');
    if (!select) return;
    if (sizeVal === 'custom') {
      switchPropsTab('device');
      select.value = 'custom';
      handleLabelSizeChange();
      setTimeout(() => $('#custom-width')?.focus(), 50);
      return;
    }
    const optionExists = Array.from(select.options).some(opt => opt.value === sizeVal);
    if (!optionExists && D_SERIES_LABEL_SIZES[sizeVal]) {
      const opt = document.createElement('option');
      opt.value = sizeVal;
      opt.textContent = `${sizeVal}mm`;
      select.insertBefore(opt, select.firstChild);
    }
    select.value = sizeVal;
    handleLabelSizeChange();
    renderSessionFilmstrip();
  };
  $$('#d50-length-pills .d50-len-pill').forEach(btn => {
    btn.addEventListener('click', () => selectQuickLabelSize(btn.dataset.size));
  });
  $$('.quick-size-btn').forEach(btn => {
    btn.addEventListener('click', () => selectQuickLabelSize(btn.dataset.size));
  });

  // Measurement Unit Toggle (mm / in) — synced across top bar, Device panel, and mobile menu
  $$('.unit-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => setDisplayUnit(btn.dataset.unit));
  });
  syncUnitToggleUI();

  // Starter Layouts in Inspector empty state
  $$('.starter-layout-btn').forEach(btn => {
    btn.addEventListener('click', () => applyStarterLayout(btn.dataset.starter));
  });

  // Collapsible Session Filmstrip toggle
  $('#filmstrip-toggle-btn')?.addEventListener('click', () => {
    const rail = $('#session-filmstrip-rail');
    const toggleBtn = $('#filmstrip-toggle-btn');
    if (!rail || !toggleBtn) return;
    const isCollapsed = rail.classList.toggle('collapsed');
    toggleBtn.textContent = isCollapsed ? 'Show Strip ▴' : 'Hide Strip ▾';
    toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
  });

  const toolbarMenus = [
    ['#new-label-btn', '#new-label-dropdown'],
    ['#add-tools-btn', '#tools-dropdown'],
    ['#rail-codes-btn', '#codes-dropdown'],
    ['#export-btn', '#export-dropdown'],
    ['#elements-btn', '#elements-dropdown'],
  ];

  const closeToolbarMenus = (exceptMenu = null) => {
    toolbarMenus.forEach(([, menuSelector]) => {
      if (menuSelector !== exceptMenu) {
        hideFloatingMenu(menuSelector);
      }
    });
  };

  const toggleToolbarMenu = (triggerSelector, menuSelector, beforeOpen = null) => {
    const trigger = $(triggerSelector);
    const menu = $(menuSelector);
    if (!trigger || !menu) return;
    const willOpen = menu.classList.contains('hidden');
    closeToolbarMenus(willOpen ? menuSelector : null);
    if (willOpen && beforeOpen) {
      beforeOpen();
    }
    menu.classList.toggle('hidden', !willOpen);
    if (willOpen) {
      positionFloatingMenu(trigger, menu);
    } else {
      hideFloatingMenu(menuSelector);
    }
  };

  // Rail QR / Bar quick menu + direct Image button + Rail Undo / Redo
  $('#rail-codes-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleToolbarMenu('#rail-codes-btn', '#codes-dropdown');
  });
  $('#rail-add-qr')?.addEventListener('click', () => {
    addQRElement();
    closeToolbarMenus();
  });
  $('#rail-add-barcode')?.addEventListener('click', () => {
    addBarcodeElement();
    closeToolbarMenus();
  });
  $('#rail-image-btn')?.addEventListener('click', () => {
    closeToolbarMenus();
    $('#image-file-input')?.click();
  });
  $('#rail-undo-btn')?.addEventListener('click', undo);
  $('#rail-redo-btn')?.addEventListener('click', redo);

  // Icon picker modal close & search
  $('#icon-picker-close')?.addEventListener('click', hideIconPicker);
  $('#icon-picker-search')?.addEventListener('input', (e) => {
    clearTimeout(iconPickerDebounceTimer);
    modalSearchQuery = e.target.value;
    modalVisibleLimit = STICKER_PAGE_LIMIT;
    iconPickerDebounceTimer = setTimeout(() => {
      renderModalStickerPacks();
      refreshModalStickerPicker();
    }, 160);
  });

  // Inline sticker swap search in properties panel
  $('#inline-icon-search')?.addEventListener('input', () => {
    clearTimeout(inlineIconDebounceTimer);
    inlineIconDebounceTimer = setTimeout(() => refreshInlineStickerGrid(), 160);
  });

  // New label dropdown toggle
  $('#new-label-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleToolbarMenu('#new-label-btn', '#new-label-dropdown');
  });

  // New label menu actions
  $('#new-blank-label').addEventListener('click', () => {
    closeToolbarMenus();
    newBlankLabelInEditor();
  });
  $('#duplicate-current-label').addEventListener('click', () => {
    closeToolbarMenus();
    duplicateCurrentLabel();
  });

  // Tools dropdown toggle
  $('#add-tools-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleToolbarMenu('#add-tools-btn', '#tools-dropdown');
  });

  // Tools menu actions
  $$('.shape-option').forEach(btn => {
    btn.addEventListener('click', () => {
      const shapeType = btn.dataset.shape;
      addShapeElement(shapeType);
      closeToolbarMenus();
    });
  });

  $('#add-barcode').addEventListener('click', () => {
    addBarcodeElement();
    closeToolbarMenus();
  });
  $('#add-qr').addEventListener('click', () => {
    addQRElement();
    closeToolbarMenus();
  });

  // Element actions
  $('#duplicate-btn')?.addEventListener('click', () => {
    const selectedElements = getSelectedElements();
    if (selectedElements.length > 0) {
      duplicateElementsToSelection(selectedElements);
      setStatus(selectedElements.length > 1 ? `${selectedElements.length} elements duplicated` : 'Element duplicated');
    }
  });

  $('#delete-btn')?.addEventListener('click', () => {
    deleteSelection();
  });

  // Undo/Redo buttons
  $('#undo-btn')?.addEventListener('click', undo);
  $('#redo-btn')?.addEventListener('click', redo);

  $('#bring-front').addEventListener('click', () => {
    moveSelectionForward();
  });

  $('#send-back').addEventListener('click', () => {
    moveSelectionBackward();
  });

  // Group/Ungroup
  $('#group-btn').addEventListener('click', handleGroup);
  $('#ungroup-btn').addEventListener('click', handleUngroup);

  $('#context-duplicate')?.addEventListener('click', () => {
    hideCanvasContextMenu();
    const selectedElements = getSelectedElements();
    if (selectedElements.length > 0) {
      duplicateElementsToSelection(selectedElements);
      setStatus(selectedElements.length > 1 ? `${selectedElements.length} elements duplicated` : 'Element duplicated');
    }
  });

  $('#context-delete')?.addEventListener('click', () => {
    hideCanvasContextMenu();
    deleteSelection();
  });

  $('#context-forward')?.addEventListener('click', () => {
    hideCanvasContextMenu();
    moveSelectionForward();
  });

  $('#context-backward')?.addEventListener('click', () => {
    hideCanvasContextMenu();
    moveSelectionBackward();
  });

  $('#context-flip-h')?.addEventListener('click', () => {
    hideCanvasContextMenu();
    flipSelection('horizontal');
  });
  $('#context-flip-v')?.addEventListener('click', () => {
    hideCanvasContextMenu();
    flipSelection('vertical');
  });

  $('#context-group')?.addEventListener('click', () => {
    hideCanvasContextMenu();
    handleGroup();
  });

  $('#context-ungroup')?.addEventListener('click', () => {
    hideCanvasContextMenu();
    handleUngroup();
  });

  // History context menu actions
  $('#hctx-edit')?.addEventListener('click', () => handleHistoryContextAction('edit'));
  $('#hctx-rename')?.addEventListener('click', () => handleHistoryContextAction('rename'));
  $('#hctx-favorite')?.addEventListener('click', () => handleHistoryContextAction('favorite'));
  $('#hctx-duplicate')?.addEventListener('click', () => handleHistoryContextAction('duplicate'));
  $('#hctx-export')?.addEventListener('click', () => handleHistoryContextAction('export'));
  $('#hctx-delete')?.addEventListener('click', () => handleHistoryContextAction('delete'));

  // Save/Load
  $('#save-btn').addEventListener('click', () => {
    closeToolbarMenus();
    showSaveDialog();
  });
  $('#save-cancel').addEventListener('click', hideSaveDialog);
  $('#save-confirm').addEventListener('click', handleSave);
  $('#save-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSave();
  });

  $('#load-btn').addEventListener('click', () => {
    closeToolbarMenus();
    showLoadDialog();
  });
  $('#load-cancel').addEventListener('click', hideLoadDialog);

  // Import from file
  $('#import-file-btn').addEventListener('click', () => $('#import-file-input').click());
  $('#import-file-input').addEventListener('change', (e) => {
    if (e.target.files[0]) {
      handleImportFile(e.target.files[0]);  // Validation inside function
      e.target.value = '';
    }
  });

  // Export dropdown toggle
  $('#export-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleToolbarMenu('#export-btn', '#export-dropdown');
  });

  // Export options
  $('#export-json-btn').addEventListener('click', () => {
    closeToolbarMenus();
    handleExport(); // existing JSON export
  });

  $('#export-pdf-btn').addEventListener('click', () => {
    closeToolbarMenus();
    handleExportPDF();
  });

  $('#export-png-btn').addEventListener('click', () => {
    closeToolbarMenus();
    handleExportPNG();
  });

  $('#export-label-btn')?.addEventListener('click', () => {
    closeToolbarMenus();
    exportLabelDoc(null); // Export current editor state
  });

  // Print progress cancel button
  $('#progress-cancel').addEventListener('click', () => {
    printProgressCancelled = true;
    $('#progress-subtitle').textContent = 'Cancelling...';
  });

  // Elements dropdown
  $('#elements-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleToolbarMenu('#elements-btn', '#elements-dropdown', updateElementsList);
  });

  // Close dropdowns when clicking outside
  document.addEventListener('click', (e) => {
    const clickedInsideToolbarMenu = toolbarMenus.some(([triggerSelector, menuSelector]) => (
      e.target.closest(triggerSelector) || e.target.closest(menuSelector)
    ));
    if (!clickedInsideToolbarMenu) {
      closeToolbarMenus();
    }
    if (!e.target.closest('#canvas-context-menu')) {
      hideCanvasContextMenu();
    }
    if (!e.target.closest('#history-context-menu') && !e.target.closest('.history-tile-overflow')) {
      hideHistoryContextMenu();
    }
  });

  // Zoom controls
  $('#zoom-in').addEventListener('click', zoomIn);
  $('#zoom-out').addEventListener('click', zoomOut);
  $('#zoom-reset').addEventListener('click', zoomReset);
  $('#zoom-fit')?.addEventListener('click', () => fitCanvasToWorkspace());

  // Trackpad pinch-to-zoom (Ctrl/Cmd + wheel) & Safari native gesture guard on canvas workspace
  const canvasWorkspace = $('#canvas-workspace');
  if (canvasWorkspace) {
    canvasWorkspace.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const nextZoom = clamp(state.zoom * Math.exp(-e.deltaY * 0.01), ZOOM.MIN, ZOOM.MAX);
        if (nextZoom !== state.zoom) {
          state.zoom = nextZoom;
          scheduleZoomRender();
        }
      }
    }, { passive: false });

    let safariGestureStartZoom = 1;
    canvasWorkspace.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      safariGestureStartZoom = state.zoom;
    }, { passive: false });

    canvasWorkspace.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      if (typeof e.scale === 'number' && Number.isFinite(e.scale) && e.scale > 0) {
        state.zoom = clamp(safariGestureStartZoom * e.scale, ZOOM.MIN, ZOOM.MAX);
        scheduleZoomRender();
      }
    }, { passive: false });
  }

  // Mobile properties panel toggle
  const propsPanel = $('#props-panel');
  const propsBackdrop = $('#props-backdrop');
  const propsToggle = $('#props-toggle');
  const propsClose = $('#props-close');

  function openPropsPanel() {
    propsPanel.classList.add('panel-open');
    propsBackdrop.classList.add('backdrop-visible');
  }

  function closePropsPanel() {
    propsPanel.classList.remove('panel-open');
    propsBackdrop.classList.remove('backdrop-visible');
  }

  if (propsToggle) {
    propsToggle.addEventListener('click', openPropsPanel);
  }
  if (propsClose) {
    propsClose.addEventListener('click', closePropsPanel);
  }
  if (propsBackdrop) {
    propsBackdrop.addEventListener('click', closePropsPanel);
  }

  // Properties panel - common position/dimension inputs (only works for single selection)
  bindPositionInputs({
    x: '#prop-x',
    y: '#prop-y',
    width: '#prop-width',
    height: '#prop-height',
    rotation: '#prop-rotation',
  }, createBindingContext(state, getSelected, modifyElement), {
    minWidth: ELEMENT.MIN_WIDTH,
    minHeight: ELEMENT.MIN_HEIGHT,
  });

  // Properties panel - text
  // Track input changes for history (saves on blur only if value changed)
  if ($('#prop-text-content')) {
    trackInputForHistory('#prop-text-content');
    $('#prop-text-content').addEventListener('input', (e) => {
      const id = state.selectedIds[0];
      if (id) modifyElement(id, { text: e.target.value });
    });
  }
  // Font list inline item selection + custom font removal
  $('#font-list-inline')?.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('.remove-custom-font-btn');
    if (removeBtn) {
      e.stopPropagation();
      const fam = removeBtn.dataset.family;
      if (fam && removeCustomGoogleFont(fam)) {
        buildFontPickerDropdown();
        showToast(`Removed "${fam}"`, 'info');
      }
      return;
    }

    const btn = e.target.closest('button[data-value]');
    if (!btn) return;
    const value = btn.dataset.value;
    // Update selected state
    $('#font-list-inline').querySelectorAll('button[data-value]').forEach(b => {
      b.classList.toggle('font-picker-selected', b.dataset.value === value);
    });
    const id = state.selectedIds[0];
    if (id) {
      const selected = getSelected();
      const currentWeight = normalizeFontWeight(selected?.fontWeight);
      const availableWeights = getAvailableFontWeights(value);
      const known = findFontByFamily(value);
      // If current weight isn't supported by new font, snap to font's defaultWeight or closest
      const changes = { fontFamily: value };
      let nextWeight = currentWeight;
      if (!availableWeights.includes(currentWeight)) {
        nextWeight = (known && availableWeights.includes(known.defaultWeight))
          ? known.defaultWeight
          : availableWeights.reduce((prev, curr) =>
              Math.abs(curr - currentWeight) < Math.abs(prev - currentWeight) ? curr : prev
            );
        changes.fontWeight = nextWeight;
      }
      modifyElement(id, changes);
      applyLoadedFontMetrics(id, value, nextWeight, selected?.fontStyle || 'normal');
    }
  });

  // Font search input
  $('#font-search-input')?.addEventListener('input', (e) => {
    fontSearchQuery = e.target.value;
    buildFontPickerDropdown();
  });

  // "+ Add Google Font" modal wiring
  $('#add-google-font-btn')?.addEventListener('click', openGoogleFontModal);
  $('#google-font-close')?.addEventListener('click', closeGoogleFontModal);
  $('#google-font-cancel')?.addEventListener('click', closeGoogleFontModal);
  $('#google-font-submit')?.addEventListener('click', submitGoogleFontModal);
  $('#google-font-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitGoogleFontModal();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeGoogleFontModal();
    }
  });
  $('#google-font-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeGoogleFontModal();
  });
  $$('.gf-quick-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const input = $('#google-font-input');
      if (input) {
        input.value = chip.dataset.font || '';
        input.focus();
      }
    });
  });

  // Build initial font list & idle-preload curated Google Fonts for picker previews
  buildFontPickerDropdown();
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => preloadCuratedPreviewFonts(), { timeout: 1500 });
  } else {
    setTimeout(() => preloadCuratedPreviewFonts(), 600);
  }

  // Local fonts button
  $('#add-system-fonts-btn')?.addEventListener('click', async () => {
    await loadLocalFonts();
  });
  trackInputForHistory('#prop-font-size');
  $('#prop-font-size').addEventListener('input', (e) => {
    const id = state.selectedIds[0];
    if (id) modifyElement(id, { fontSize: validateFontSize(e.target.value) });
  });
  trackInputForHistory('#prop-line-height');
  $('#prop-line-height').addEventListener('input', (e) => {
    const id = state.selectedIds[0];
    if (id) modifyElement(id, { lineHeight: parseFloat(e.target.value) || 1.2 });
  });
  $$('.align-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = state.selectedIds[0];
      if (id) {
        modifyElement(id, { align: btn.dataset.align });
        $$('.align-btn').forEach(b => b.classList.toggle('bg-gray-100', b === btn));
      }
    });
  });

  // Vertical alignment buttons
  $$('.valign-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = state.selectedIds[0];
      if (id) {
        modifyElement(id, { verticalAlign: btn.dataset.valign });
        $$('.valign-btn').forEach(b => b.classList.toggle('bg-gray-100', b === btn));
      }
    });
  });

  // Create binding context for property panel controls
  const bindCtx = createBindingContext(state, getSelected, modifyElement);

  // === TEXT ELEMENT BINDINGS ===
  // Checkboxes
  bindCheckbox('#prop-no-wrap', 'noWrap', 'text', bindCtx);
  bindCheckbox('#prop-clip-overflow', 'clipOverflow', 'text', bindCtx);
  bindCheckbox('#prop-auto-scale', 'autoScale', 'text', bindCtx);

  // Font weight dropdown
  $('#prop-font-weight')?.addEventListener('change', (e) => {
    const id = state.selectedIds[0];
    if (id) {
      const nextWeight = Number(e.target.value);
      const selected = getSelected();
      modifyElement(id, { fontWeight: nextWeight });
      if (selected?.fontFamily) {
        applyLoadedFontMetrics(id, selected.fontFamily, nextWeight, selected.fontStyle || 'normal');
      }
    }
  });
  // Font style toggle buttons
  bindToggleButton('#style-italic', 'fontStyle', 'text', bindCtx);
  bindToggleButton('#style-underline', 'textDecoration', 'text', bindCtx);

  // Button groups
  bindButtonGroup('.bg-btn', 'background', 'bg', 'text', bindCtx);
  bindButtonGroup('.color-btn', 'color', 'color', 'text', bindCtx);

  // === SHAPE ELEMENT BINDINGS ===
  // Shape type dropdown (with special handling for corner radius visibility)
  bindSelect('#prop-shape-type', 'shapeType', 'shape', bindCtx, (value) => {
    $('#prop-corner-radius-group').classList.toggle('hidden', value !== 'rectangle');
  });

  // Shape fill and stroke
  bindSelect('#shape-fill', 'fill', 'shape', bindCtx);
  bindButtonGroup('.stroke-btn', 'stroke', 'stroke', 'shape', bindCtx);

  // Shape numeric inputs
  bindNumericInput('#prop-stroke-width', 'strokeWidth', 'shape', bindCtx, { min: 1, max: 20, defaultVal: 2 });
  bindNumericInput('#prop-corner-radius', 'cornerRadius', 'shape', bindCtx, { min: 0, max: 50, defaultVal: 0 });

  // Properties panel - image
  $('#prop-replace-image').addEventListener('click', () => $('#prop-image-input').click());
  $('#prop-image-input').addEventListener('change', async (e) => {
    const id = state.selectedIds[0];
    const file = e.target.files[0];
    if (file && id) {
      // Validate file
      const validation = validateImageFile(file);
      if (!validation.valid) {
        setStatus(validation.error);
        e.target.value = '';
        return;
      }
      try {
        const { dataUrl } = await state.renderer.loadImageFile(file);
        modifyElement(id, { imageData: dataUrl });
        setStatus('Image replaced');
      } catch (err) {
        logError(err, 'replaceImage');
        setStatus('Failed to load image');
      }
      e.target.value = '';
    }
  });

  // Image scale slider
  const applyImageScale = (scalePercent) => {
    const element = getSelected();
    if (element && element.type === 'image') {
      const scale = scalePercent / 100;
      const newWidth = element.naturalWidth * scale;
      const newHeight = element.naturalHeight * scale;
      // Keep centered on current center point
      const cx = element.x + element.width / 2;
      const cy = element.y + element.height / 2;
      modifyElement(element.id, {
        width: newWidth,
        height: newHeight,
        x: cx - newWidth / 2,
        y: cy - newHeight / 2,
      });
    }
  };

  // Track slider: save snapshot on mousedown, push to history on mouseup if changed
  let sliderSnapshot = null;
  $('#prop-image-scale').addEventListener('mousedown', () => {
    if (state.selectedIds[0]) {
      sliderSnapshot = JSON.parse(JSON.stringify(state.elements));
    }
  });
  $('#prop-image-scale').addEventListener('input', (e) => {
    const scale = parseInt(e.target.value);
    $('#prop-image-scale-input').value = scale;
    applyImageScale(scale);
  });
  $('#prop-image-scale').addEventListener('mouseup', () => {
    if (sliderSnapshot) {
      const currentState = JSON.stringify(state.elements);
      if (currentState !== JSON.stringify(sliderSnapshot)) {
        // Push old state to history
        if (state.historyIndex < state.history.length - 1) {
          state.history = state.history.slice(0, state.historyIndex + 1);
        }
        state.history.push(sliderSnapshot);
        if (state.history.length > HISTORY.MAX_SIZE) {
          state.history.shift();
        } else {
          state.historyIndex++;
        }
        updateUndoRedoButtons();
      }
      sliderSnapshot = null;
    }
  });

  trackInputForHistory('#prop-image-scale-input');
  $('#prop-image-scale-input').addEventListener('change', (e) => {
    const scale = Math.max(IMAGE.MIN_SCALE, Math.min(IMAGE.MAX_SCALE, parseInt(e.target.value) || IMAGE.DEFAULT_SCALE));
    $('#prop-image-scale').value = scale;
    $('#prop-image-scale-input').value = scale;
    applyImageScale(scale);
  });

  // Lock aspect ratio checkbox
  $('#prop-image-lock-ratio').addEventListener('change', (e) => {
    const element = getSelected();
    if (element && element.type === 'image') {
      saveHistory();
      modifyElement(element.id, { lockAspectRatio: e.target.checked });
    }
  });

  // Sticker (icon & emoji) lock aspect ratio checkbox
  $('#prop-icon-lock-ratio')?.addEventListener('change', (e) => {
    const element = getSelected();
    if (element && (element.type === 'icon' || element.type === 'emoji')) {
      saveHistory();
      modifyElement(element.id, { lockAspectRatio: e.target.checked });
    }
  });

  // Sticker dynamic stroke-width slider (for Tabler & OpenMoji)
  let stickerStrokeSnapshot = null;
  $('#prop-sticker-stroke-slider')?.addEventListener('mousedown', () => {
    if (state.selectedIds[0]) {
      stickerStrokeSnapshot = JSON.parse(JSON.stringify(state.elements));
    }
  });
  $('#prop-sticker-stroke-slider')?.addEventListener('input', (e) => {
    const element = getSelected();
    if (!element || (element.type !== 'icon' && element.type !== 'emoji')) return;
    const sw = parseFloat(e.target.value);
    if (!Number.isFinite(sw)) return;
    const valBadge = $('#prop-sticker-stroke-value');
    if (valBadge) valBadge.textContent = `${sw.toFixed(2)}px`;
    const styleUpdate = element.type === 'icon' ? { iconStyle: 'outline', strokeWidth: sw } : { strokeWidth: sw };
    updateSelectedStickerAppearance(element.id, styleUpdate);
  });
  $('#prop-sticker-stroke-slider')?.addEventListener('mouseup', () => {
    if (stickerStrokeSnapshot) {
      if (JSON.stringify(state.elements) !== JSON.stringify(stickerStrokeSnapshot)) {
        pushHistorySnapshot(stickerStrokeSnapshot);
      }
      stickerStrokeSnapshot = null;
    }
  });

  // Emoji lock aspect ratio checkbox (legacy fallback)
  $('#prop-emoji-lock-ratio')?.addEventListener('change', (e) => {
    const element = getSelected();
    if (element && element.type === 'emoji') {
      saveHistory();
      modifyElement(element.id, { lockAspectRatio: e.target.checked });
    }
  });

  // Reset image to native size
  $('#prop-image-reset').addEventListener('click', () => {
    const element = getSelected();
    if (element && element.type === 'image') {
      saveHistory();
      const cx = element.x + element.width / 2;
      const cy = element.y + element.height / 2;
      modifyElement(element.id, {
        width: element.naturalWidth,
        height: element.naturalHeight,
        x: cx - element.naturalWidth / 2,
        y: cy - element.naturalHeight / 2,
      });
      setStatus('Image reset to native size');
    }
  });

  // Dithering select
  $('#prop-image-dither').addEventListener('change', (e) => {
    const element = getSelected();
    if (element && element.type === 'image') {
      saveHistory();
      modifyElement(element.id, { dither: e.target.value });
    }
  });

  // Brightness slider
  let brightnessSnapshot = null;
  $('#prop-image-brightness').addEventListener('mousedown', () => {
    if (state.selectedIds[0]) {
      brightnessSnapshot = JSON.parse(JSON.stringify(state.elements));
    }
  });
  $('#prop-image-brightness').addEventListener('input', (e) => {
    const value = parseInt(e.target.value);
    $('#prop-image-brightness-input').value = value;
    const element = getSelected();
    if (element && element.type === 'image') {
      modifyElement(element.id, { brightness: value });
    }
  });
  $('#prop-image-brightness').addEventListener('mouseup', () => {
    if (brightnessSnapshot) {
      const currentState = JSON.stringify(state.elements);
      if (currentState !== JSON.stringify(brightnessSnapshot)) {
        if (state.historyIndex < state.history.length - 1) {
          state.history = state.history.slice(0, state.historyIndex + 1);
        }
        state.history.push(brightnessSnapshot);
        if (state.history.length > HISTORY.MAX_SIZE) {
          state.history.shift();
        } else {
          state.historyIndex++;
        }
        updateUndoRedoButtons();
      }
      brightnessSnapshot = null;
    }
  });
  trackInputForHistory('#prop-image-brightness-input');
  $('#prop-image-brightness-input').addEventListener('change', (e) => {
    const value = Math.max(-100, Math.min(100, parseInt(e.target.value) || 0));
    $('#prop-image-brightness').value = value;
    $('#prop-image-brightness-input').value = value;
    const element = getSelected();
    if (element && element.type === 'image') {
      modifyElement(element.id, { brightness: value });
    }
  });

  // Contrast slider
  let contrastSnapshot = null;
  $('#prop-image-contrast').addEventListener('mousedown', () => {
    if (state.selectedIds[0]) {
      contrastSnapshot = JSON.parse(JSON.stringify(state.elements));
    }
  });
  $('#prop-image-contrast').addEventListener('input', (e) => {
    const value = parseInt(e.target.value);
    $('#prop-image-contrast-input').value = value;
    const element = getSelected();
    if (element && element.type === 'image') {
      modifyElement(element.id, { contrast: value });
    }
  });
  $('#prop-image-contrast').addEventListener('mouseup', () => {
    if (contrastSnapshot) {
      const currentState = JSON.stringify(state.elements);
      if (currentState !== JSON.stringify(contrastSnapshot)) {
        if (state.historyIndex < state.history.length - 1) {
          state.history = state.history.slice(0, state.historyIndex + 1);
        }
        state.history.push(contrastSnapshot);
        if (state.history.length > HISTORY.MAX_SIZE) {
          state.history.shift();
        } else {
          state.historyIndex++;
        }
        updateUndoRedoButtons();
      }
      contrastSnapshot = null;
    }
  });
  trackInputForHistory('#prop-image-contrast-input');
  $('#prop-image-contrast-input').addEventListener('change', (e) => {
    const value = Math.max(-100, Math.min(100, parseInt(e.target.value) || 0));
    $('#prop-image-contrast').value = value;
    $('#prop-image-contrast-input').value = value;
    const element = getSelected();
    if (element && element.type === 'image') {
      modifyElement(element.id, { contrast: value });
    }
  });

  // Properties panel - barcode
  trackInputForHistory('#prop-barcode-data');
  $('#prop-barcode-data').addEventListener('input', (e) => {
    const id = state.selectedIds[0];
    if (!id) return;
    const selected = state.elements.find(el => el.id === id);
    const format = selected?.barcodeFormat || 'CODE128';
    const result = validateBarcodeData(e.target.value, format);
    if (!result.valid && e.target.value.length > 0) {
      e.target.classList.add('border-red-300');
      setStatus(result.error);
    } else {
      e.target.classList.remove('border-red-300');
    }
    modifyElement(id, { barcodeData: e.target.value });
  });
  trackInputForHistory('#prop-barcode-format');
  $('#prop-barcode-format').addEventListener('change', (e) => {
    const id = state.selectedIds[0];
    if (!id) return;
    modifyElement(id, { barcodeFormat: e.target.value });
    // Re-validate data with new format
    const dataInput = $('#prop-barcode-data');
    const result = validateBarcodeData(dataInput.value, e.target.value);
    if (!result.valid && dataInput.value.length > 0) {
      dataInput.classList.add('border-red-300');
      setStatus(result.error);
    } else {
      dataInput.classList.remove('border-red-300');
    }
  });

  // Show text checkbox
  $('#prop-barcode-showtext').addEventListener('change', (e) => {
    const element = getSelected();
    if (element && element.type === 'barcode') {
      saveHistory();
      modifyElement(element.id, { showText: e.target.checked });
      // Show/hide text options
      $('#barcode-text-options')?.classList.toggle('hidden', !e.target.checked);
    }
  });

  // Barcode text font size
  trackInputForHistory('#prop-barcode-fontsize');
  $('#prop-barcode-fontsize').addEventListener('change', (e) => {
    const element = getSelected();
    if (element && element.type === 'barcode') {
      const size = parseInt(e.target.value) || 12;
      modifyElement(element.id, { textFontSize: size });
    }
  });

  // Barcode text bold
  $('#prop-barcode-bold').addEventListener('change', (e) => {
    const element = getSelected();
    if (element && element.type === 'barcode') {
      saveHistory();
      modifyElement(element.id, { textBold: e.target.checked });
    }
  });

  // Properties panel - QR
  trackInputForHistory('#prop-qr-data');
  $('#prop-qr-data').addEventListener('input', (e) => {
    const id = state.selectedIds[0];
    if (!id) return;
    const result = validateQRData(e.target.value);
    if (!result.valid && e.target.value.length > 0) {
      e.target.classList.add('border-red-300');
      setStatus(result.error);
    } else {
      e.target.classList.remove('border-red-300');
    }
    modifyElement(id, { qrData: e.target.value });
  });


  // Canvas pointer events (for mouse and non-iOS touch)
  canvas.addEventListener('pointerdown', handleCanvasPointerDown, { passive: false });
  canvas.addEventListener('pointermove', handleCanvasPointerMove, { passive: false });
  canvas.addEventListener('pointerup', handleCanvasPointerUp);
  canvas.addEventListener('pointercancel', handleCanvasPointerCancel);
  canvas.addEventListener('pointerleave', handleCanvasPointerUp);
  canvas.addEventListener('contextmenu', handleCanvasContextMenu);

  // Touch events as fallback for iOS Safari (which has quirky Pointer Events)
  canvas.addEventListener('touchstart', handleCanvasTouchStart, { passive: false });
  canvas.addEventListener('touchmove', handleCanvasTouchMove, { passive: false });
  canvas.addEventListener('touchend', handleCanvasTouchEnd, { passive: false });
  canvas.addEventListener('touchcancel', handleCanvasTouchCancel, { passive: false });

  // Native double-click:
  // 1) Double-clicking an E or W handle on a selected text element resets to auto-fit sizing
  // 2) Otherwise double-clicking a text element opens inline text editing
  canvas.addEventListener('dblclick', (e) => {
    const pos = getCanvasPos(e);

    if (state.selectedIds.length === 1) {
      const selected = getSelected();
      if (selected?.type === 'text') {
        const adjustedSelected = getElementWithCanvasPos(selected);
        const handle = getHandleAtPoint(pos.x, pos.y, adjustedSelected, false);
        if (handle === HandleType.E || handle === HandleType.W) {
          e.preventDefault();
          e.stopPropagation();
          resetTextElementAutoSize(selected, handle);
          return;
        }
      }
    }

    const clickedElement = getElementAtCanvasPoint(pos.x, pos.y);
    if (clickedElement?.type === 'text') {
      e.preventDefault();
      e.stopPropagation();
      startInlineEdit(clickedElement.id);
    }
  });

  // Inline text editor events
  const inlineEditor = $('#inline-text-editor');

  // Real-time sync as user types
  inlineEditor.addEventListener('input', (e) => {
    if (state.editingTextId) {
      modifyElement(state.editingTextId, { text: e.target.value }, {
        updatePanel: false,
        autoSave: false,
        autoClone: false,
      });
    }
  });

  // Escape and Enter commit the current text and return to selection mode.
  inlineEditor.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      stopInlineEdit(true);
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      stopInlineEdit(true);
    }
  });

  // Blur saves and exits (with delay to prevent immediate close)
  inlineEditor.addEventListener('blur', () => {
    setTimeout(() => {
      if (state.editingTextId) {
        stopInlineEdit(true);
      }
    }, 150);
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', handleKeyDown);
  updateShortcutPresentation();

  // Template toolbar button - toggle template panel
  $('#template-toolbar-btn').addEventListener('click', toggleTemplatePanel);

  // Template panel close button
  $('#template-panel-close').addEventListener('click', () => {
    $('#template-panel').classList.add('hidden');
  });

  // Template panel: Manage Data button opens the dialog
  $('#template-manage-data').addEventListener('click', showTemplateDataDialog);

  // Template data dialog close
  $('#template-data-close').addEventListener('click', hideTemplateDataDialog);
  $('#template-data-dialog').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideTemplateDataDialog();
  });

  // Template quick actions (properties panel)
  $('#template-quick-preview').addEventListener('click', showPreviewDialog);
  $('#template-quick-print').addEventListener('click', handleBatchPrint);

  // Template data actions
  $('#template-import-csv').addEventListener('click', () => $('#template-csv-input').click());
  $('#template-csv-input').addEventListener('change', (e) => {
    if (e.target.files[0]) {
      handleCSVFileImport(e.target.files[0]);  // Validation inside function
      e.target.value = '';
    }
  });
  $('#template-add-row').addEventListener('click', () => addTemplateRecord());
  $('#template-clear-all').addEventListener('click', () => {
    if (confirm('Clear all template data?')) {
      clearTemplateData();
    }
  });

  // Template preview
  $('#template-preview-btn').addEventListener('click', () => {
    hideTemplateDataDialog();
    showPreviewDialog();
  });
  $('#template-print-btn').addEventListener('click', handleBatchPrint);

  // Insert field buttons
  ['text', 'barcode', 'qr'].forEach(type => {
    // Toggle dropdown on button click
    $(`#insert-field-${type}`)?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFieldDropdown(type);
    });

    // Handle new field input (Enter key)
    $(`#new-field-${type}`)?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        createAndInsertField(type, e.target.value);
      }
    });

    // Handle clicking on existing field options (delegated)
    $(`#field-list-${type}`)?.addEventListener('click', (e) => {
      const fieldOption = e.target.closest('.field-option');
      if (fieldOption) {
        const fieldName = fieldOption.dataset.field;
        insertFieldIntoInput(type, fieldName);
      }
    });
  });

  // Close dropdowns when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[id^="field-dropdown-"]') && !e.target.closest('[id^="insert-field-"]')) {
      $$('[id^="field-dropdown-"]').forEach(d => d.classList.add('hidden'));
    }
  });

  // Expression insertion dropdown (date/time)
  $('#insert-expr-text')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const dropdown = $('#expr-dropdown-text');
    // Close field dropdowns
    $$('[id^="field-dropdown-"]').forEach(d => d.classList.add('hidden'));
    dropdown.classList.toggle('hidden');
  });

  // Handle expression option clicks
  $$('#expr-dropdown-text .expr-option').forEach(btn => {
    btn.addEventListener('click', () => {
      const expr = btn.dataset.expr;
      const textarea = $('#prop-text-content');
      if (textarea && expr) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = textarea.value;
        textarea.value = text.substring(0, start) + expr + text.substring(end);
        textarea.setSelectionRange(start + expr.length, start + expr.length);
        textarea.focus();
        // Trigger change event to update element
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
      $('#expr-dropdown-text').classList.add('hidden');
    });
  });

  // Close expression dropdown when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#expr-dropdown-text') && !e.target.closest('#insert-expr-text')) {
      $('#expr-dropdown-text')?.classList.add('hidden');
    }
  });

  // Close mobile field dropdowns when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.mobile-field-btn') && !e.target.closest('.mobile-field-dropdown')) {
      $$('.mobile-field-dropdown').forEach(d => d.classList.add('hidden'));
    }
  });

  // Preview dialog
  $('#preview-close').addEventListener('click', hidePreviewDialog);
  $('#preview-dialog').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hidePreviewDialog();
  });
  $('#preview-print-selected').addEventListener('click', () => {
    hidePreviewDialog();
    handleBatchPrint();
  });

  // Full preview dialog
  $('#full-preview-close').addEventListener('click', hideFullPreview);
  $('#full-preview-dialog').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideFullPreview();
  });
  $('#full-preview-prev').addEventListener('click', () => navigatePreview(-1));
  $('#full-preview-next').addEventListener('click', () => navigatePreview(1));
  $('#full-preview-include').addEventListener('change', (e) => {
    const idx = state.currentPreviewIndex;
    if (e.target.checked) {
      if (!state.selectedRecords.includes(idx)) {
        state.selectedRecords.push(idx);
        state.selectedRecords.sort((a, b) => a - b);
      }
    } else {
      state.selectedRecords = state.selectedRecords.filter(i => i !== idx);
    }
  });
  $('#full-preview-print').addEventListener('click', () => enqueuePrint(handlePrintSinglePreview));

  // Initial render
  render();

  // Detect template fields on load
  detectTemplateFields();

  // Show info dialog on first visit
  if (shouldShowInfoOnLoad()) {
    showInfoDialog();
  }

  // Initialize mobile UI
  initMobileUI();

  // Initialize printer model prompt listeners
  initPrinterModelPrompt();

  // Cleanup on page unload
  window.addEventListener('beforeunload', () => {
    // Destroy renderer to clean up caches
    if (state.renderer) {
      state.renderer.destroy();
    }
    // Disconnect transport if connected
    if (state.transport && state.transport.connected) {
      state.transport.disconnect();
    }
  });

  // =========================================================================
  // HISTORY VIEW WIRING
  // =========================================================================

  // "My Labels" toolbar button -> save current work, go to history
  $('#back-to-history').addEventListener('click', () => {
    // Auto-save if there are elements
    if (state.elements.length > 0 && state.currentDocId) {
      const saved = persistCurrentLabel(state, { reason: 'manual', thumbnail: captureThumbnailDataURL() });
      if (!saved) setStatus('Warning: Label could not be saved — storage may be full');
    }
    showHistoryView();
  });

  // "New Label" buttons in history view
  $('#history-new-label').addEventListener('click', () => startNewLabel());
  $('#history-empty-create').addEventListener('click', () => startNewLabel());

  // Import label from file (history view)
  $('#history-import-label')?.addEventListener('click', () => $('#history-import-file-input').click());
  $('#history-import-file-input')?.addEventListener('change', (e) => {
    if (e.target.files[0]) {
      handleImportLabelDoc(e.target.files[0]);
      e.target.value = '';
    }
  });

  // On launch: show history if labels exist, otherwise show editor
  if (listLabels().length > 0) {
    showHistoryView();
  } else {
    showEditorView();
  }

  // Reveal body now that CSS is loaded and app is initialized
  document.body.classList.add('ready');

  console.log('Label Printer initialized');
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', init);
