/**
 * Label Document Store
 *
 * Persistent label document model. Each label is a document with an identity
 * that persists across edits and prints. Labels auto-save on print and on
 * manual save. Auto-naming derives from text content + precise timestamp.
 *
 * Document schema:
 * {
 *   id: "doc_<uuid>",
 *   name: "Kitchen Spice Jar - Mar 6, 10:42 AM",
 *   createdAt: <timestamp>,
 *   updatedAt: <timestamp>,
 *   lastPrintedAt: <timestamp|null>,
 *   printCount: 0,
 *   isFavorite: false,
 *   elements: [...],
 *   labelSize: { width, height, round },
 *   // optional: isTemplate, templateFields, templateData, multiLabel
 * }
 */

import { KEYS, getJSON, setJSON } from './storage-provider.js';

// =============================================================================
// ID GENERATION
// =============================================================================

/**
 * Generate a unique document ID with `doc_` prefix.
 * Uses the same pattern as element IDs (Date.now base36 + random).
 * @returns {string}
 */
export function generateDocId() {
  return 'doc_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

// =============================================================================
// AUTO-NAMING
// =============================================================================

/**
 * Generate a human-readable label name from text content + timestamp.
 * Extracts text from text elements (excluding template placeholders),
 * truncates to a reasonable length, and appends a precise timestamp.
 * @param {Array} elements - Array of label elements
 * @returns {string}
 */
export function generateLabelName(elements) {
  // Extract text content from text elements
  const textParts = (elements || [])
    .filter(el => el.type === 'text' && el.text)
    .map(el => el.text.trim())
    .filter(t => t.length > 0 && !t.startsWith('{{'));  // Skip template placeholders

  // Build the text portion (truncate to 40 chars)
  let textPortion = textParts.join(' ').substring(0, 40).trim();
  if (!textPortion) {
    textPortion = 'Untitled Label';
  }

  // Format timestamp: "Mar 6, 10:42 AM"
  const now = new Date();
  const timestamp = now.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  return `${textPortion} - ${timestamp}`;
}

// =============================================================================
// STORAGE HELPERS
// =============================================================================

/**
 * Get all labels from storage.
 * @returns {object} Map of docId -> label document
 */
export function getAllLabels() {
  return getJSON(KEYS.LABELS, {});
}

/**
 * Write all labels to storage.
 * @param {object} labels - Map of docId -> label document
 * @returns {boolean} true on success
 */
export function setAllLabels(labels) {
  const ok = setJSON(KEYS.LABELS, labels);
  if (!ok) {
    console.error('[LabelStore] Failed to save labels (storage full?)');
    return false;
  }
  return true;
}

// =============================================================================
// CRUD OPERATIONS
// =============================================================================

/**
 * Persist the current editor state as a label document.
 * Creates or updates the document identified by state.currentDocId.
 *
 * @param {object} state - App state (must have currentDocId, elements, labelSize, etc.)
 * @param {object} options
 * @param {string} options.reason - 'print' | 'manual' — why the save is happening
 * @returns {object|null} The saved document, or null on failure
 */
export function persistCurrentLabel(state, options = {}) {
  const { reason = 'manual', thumbnail = '' } = options;
  const docId = state.currentDocId;
  if (!docId) {
    console.warn('[LabelStore] No currentDocId — cannot persist.');
    return null;
  }

  const labels = getAllLabels();
  const existing = labels[docId] || null;
  const now = Date.now();

  const hasCustomName = Boolean(existing?.isCustomName && existing?.name);
  const doc = {
    id: docId,
    name: hasCustomName ? existing.name : generateLabelName(state.elements),
    isCustomName: hasCustomName,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    lastPrintedAt: reason === 'print' ? now : (existing?.lastPrintedAt || null),
    printCount: reason === 'print' ? ((existing?.printCount || 0) + 1) : (existing?.printCount || 0),
    isFavorite: existing?.isFavorite || false,
    elements: state.elements,
    labelSize: state.labelSize,
    thumbnail: thumbnail || existing?.thumbnail || '',
  };

  // Include optional template/multi-label data if present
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

  labels[docId] = doc;

  if (!setAllLabels(labels)) {
    return null;
  }

  return doc;
}

/**
 * Load a label document by its ID.
 * @param {string} docId
 * @returns {object|null} The label document, or null if not found
 */
export function loadLabel(docId) {
  const labels = getAllLabels();
  return labels[docId] || null;
}

/**
 * List all labels sorted by updatedAt descending (most recent first).
 * @returns {Array} Array of label document summaries
 */
export function listLabels() {
  const labels = getAllLabels();
  return Object.values(labels)
    .map(doc => ({
      id: doc.id,
      name: doc.name,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      lastPrintedAt: doc.lastPrintedAt,
      printCount: doc.printCount,
      isFavorite: doc.isFavorite,
      elementCount: doc.elements?.length || 0,
      labelSize: doc.labelSize,
      isTemplate: doc.isTemplate || false,
      isMultiLabel: doc.multiLabel?.enabled || false,
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Delete a label document by its ID.
 * @param {string} docId
 * @returns {boolean} true if deleted, false if not found
 */
export function deleteLabel(docId) {
  const labels = getAllLabels();
  if (!(docId in labels)) {
    return false;
  }
  delete labels[docId];
  return setAllLabels(labels);
}

/**
 * Duplicate a label document with a new ID.
 * @param {string} docId - Source document ID
 * @param {object} [stateOverrides] - Optional overrides (e.g. elements, labelSize)
 * @returns {object|null} The new document, or null on failure
 */
export function duplicateLabel(docId, stateOverrides = {}) {
  const labels = getAllLabels();
  const source = labels[docId];
  if (!source) {
    return null;
  }

  const now = Date.now();
  const newId = generateDocId();

  const newDoc = {
    ...JSON.parse(JSON.stringify(source)),  // Deep clone
    ...stateOverrides,
    id: newId,
    name: `${source.name} (copy)`,
    createdAt: now,
    updatedAt: now,
    lastPrintedAt: null,
    printCount: 0,
  };

  labels[newId] = newDoc;

  if (!setAllLabels(labels)) {
    return null;
  }

  return newDoc;
}

/**
 * Rename a label document.
 * @param {string} docId
 * @param {string} newName
 * @returns {boolean} true on success
 */
export function renameLabel(docId, newName) {
  const labels = getAllLabels();
  const doc = labels[docId];
  if (!doc) {
    return false;
  }

  doc.name = newName;
  doc.isCustomName = true;
  doc.updatedAt = Date.now();
  labels[docId] = doc;

  return setAllLabels(labels);
}

/**
 * Toggle the favorite flag on a label document.
 * @param {string} docId
 * @param {boolean} isFavorite
 * @returns {boolean} true on success
 */
export function setFavorite(docId, isFavorite) {
  const labels = getAllLabels();
  const doc = labels[docId];
  if (!doc) {
    return false;
  }

  doc.isFavorite = !!isFavorite;
  doc.updatedAt = Date.now();
  labels[docId] = doc;

  return setAllLabels(labels);
}

/**
 * Import a label document from external data (e.g. an exported JSON file).
 * Creates a new document with a fresh ID, ignoring any ID in the input.
 * @param {object} docData - Label data (elements, labelSize, name, etc.)
 * @returns {object|null} The imported document, or null on failure
 */
export function importLabelDoc(docData) {
  const labels = getAllLabels();
  const now = Date.now();
  const newId = generateDocId();

  const doc = {
    id: newId,
    name: docData.name || 'Imported Label',
    isCustomName: Boolean(docData.isCustomName),
    createdAt: now,
    updatedAt: now,
    lastPrintedAt: null,
    printCount: 0,
    isFavorite: false,
    elements: docData.elements || [],
    labelSize: docData.labelSize || { width: 40, height: 30 },
  };

  // Preserve optional template/multi-label data if present
  if (docData.isTemplate && docData.templateFields) {
    doc.isTemplate = true;
    doc.templateFields = docData.templateFields;
  }
  if (docData.templateData && docData.templateData.length > 0) {
    doc.templateData = docData.templateData;
  }
  if (docData.multiLabel && docData.multiLabel.enabled) {
    doc.multiLabel = { ...docData.multiLabel };
  }

  labels[newId] = doc;

  if (!setAllLabels(labels)) {
    return null;
  }

  return doc;
}
