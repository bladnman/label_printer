/**
 * Storage Abstraction Layer
 *
 * Provides a swappable storage backend. Currently uses localStorage via
 * BrowserStorageProvider, but the provider can be replaced with file-system,
 * cloud, or any other synchronous storage implementation.
 *
 * Usage:
 *   import storage, { getJSON, setJSON, KEYS } from './storage-provider.js';
 *   const designs = getJSON(KEYS.DESIGNS, {});
 */

// =============================================================================
// STORAGE KEYS (centralised)
// =============================================================================

/**
 * All localStorage keys used by the application.
 * Import these instead of using bare strings.
 */
export const KEYS = {
  DESIGNS: 'phomymo_designs',
  SETTINGS: 'phomymo_settings',
  DEVICE_MAPPING: 'phomymo_device_models',
  MULTI_LABEL_PRESETS: 'phomymo_multi_label_presets',
  LOCAL_FONTS_ENABLED: 'phomymo_local_fonts_enabled',
  ICON_FAVORITES: 'iconFavorites',
  EMOJI_FAVORITES: 'emojiFavorites',
  INFO_SEEN: 'phomymo_info_seen',
  PRINT_SETTINGS: 'phomymo_print_settings',
  SELECTED_LABEL_SIZE: 'phomymo_selected_label_size',
  CUSTOM_LABEL_SIZES: 'phomymo_custom_label_sizes',
  LAST_PRINTER: 'phomymo_last_printer',
  LABELS: 'phomymo_labels',
  LAST_ACTIVE_DOC: 'phomymo_last_active_doc',
  CUSTOM_GOOGLE_FONTS: 'phomymo_custom_google_fonts',
  STICKER_RECENT: 'phomymo_sticker_recent',
  DISPLAY_UNIT: 'phomymo_display_unit',
};

// =============================================================================
// STORAGE PROVIDER INTERFACE (documented via JSDoc)
// =============================================================================

/**
 * @typedef {Object} StorageProvider
 * @property {(key: string) => string|null} get   - Retrieve a value by key
 * @property {(key: string, value: string) => boolean} set - Store a value (returns true on success)
 * @property {(key: string) => void} remove        - Remove a value by key
 * @property {() => string[]} keys                 - List all stored keys
 */

// =============================================================================
// BROWSER (localStorage) PROVIDER
// =============================================================================

/**
 * StorageProvider backed by window.localStorage.
 * All operations are wrapped in try/catch so callers never see exceptions
 * from storage access or quota errors.
 */
class BrowserStorageProvider {
  /**
   * Get a value from localStorage.
   * @param {string} key
   * @returns {string|null} The stored string, or null if not found / on error.
   */
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      console.warn(`[StorageProvider] get("${key}") failed:`, error);
      return null;
    }
  }

  /**
   * Set a value in localStorage.
   * @param {string} key
   * @param {string} value
   * @returns {boolean} true on success, false on error (e.g. quota exceeded)
   */
  set(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (error) {
      console.warn(`[StorageProvider] set("${key}") failed:`, error);
      return false;
    }
  }

  /**
   * Remove a value from localStorage.
   * @param {string} key
   */
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.warn(`[StorageProvider] remove("${key}") failed:`, error);
    }
  }

  /**
   * Return an array of all keys currently in localStorage.
   * @returns {string[]}
   */
  keys() {
    try {
      return Object.keys(localStorage);
    } catch (error) {
      console.warn('[StorageProvider] keys() failed:', error);
      return [];
    }
  }
}

// =============================================================================
// SINGLETON INSTANCE
// =============================================================================

/** Default storage provider instance (localStorage). */
const storage = new BrowserStorageProvider();
export default storage;

// =============================================================================
// CONVENIENCE HELPERS
// =============================================================================

/**
 * Get a JSON-parsed value from storage.
 * @param {string} key    - Storage key
 * @param {*} fallback    - Value returned when key is missing or JSON is invalid
 * @returns {*} Parsed object or fallback
 */
export function getJSON(key, fallback = null) {
  const raw = storage.get(key);
  if (raw === null || raw === undefined) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    console.warn(`[StorageProvider] getJSON("${key}") parse failed, returning fallback.`);
    return fallback;
  }
}

/**
 * JSON-stringify a value and store it.
 * @param {string} key
 * @param {*} value
 * @returns {boolean} true on success, false on error
 */
export function setJSON(key, value) {
  try {
    return storage.set(key, JSON.stringify(value));
  } catch {
    console.warn(`[StorageProvider] setJSON("${key}") stringify failed.`);
    return false;
  }
}

/**
 * Get a string value from storage with a fallback.
 * @param {string} key
 * @param {string|null} fallback
 * @returns {string|null}
 */
export function getString(key, fallback = null) {
  const raw = storage.get(key);
  return raw !== null ? raw : fallback;
}

/**
 * Store a string value.
 * @param {string} key
 * @param {string} value
 */
export function setString(key, value) {
  storage.set(key, String(value));
}

/**
 * Get a boolean value from storage.
 * Treats the string 'true' as true; everything else (including missing) as
 * the fallback.
 * @param {string} key
 * @param {boolean} fallback
 * @returns {boolean}
 */
export function getBoolean(key, fallback = false) {
  const raw = storage.get(key);
  if (raw === null) return fallback;
  return raw === 'true';
}

/**
 * Store a boolean value (as the string 'true' or 'false').
 * @param {string} key
 * @param {boolean} value
 */
export function setBoolean(key, value) {
  storage.set(key, value ? 'true' : 'false');
}
