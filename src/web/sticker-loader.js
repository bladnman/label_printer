/**
 * Lazy-Loaded Multi-Pack Sticker Loader & Renderer
 *
 * Manages 8 static JSON sticker packs generated under public/stickers/:
 *   essentials, phosphor, fluent-emoji, tabler, openmoji,
 *   game-icons, tech-brands, health
 *
 * Features:
 *   - Promise-deduplicated lazy fetching (concurrent calls never double-fetch)
 *   - Instant cross-pack search via compact search-index.json
 *   - Dynamic stroke-width + padded viewBox for Tabler & OpenMoji
 *   - Scoped SVG ID styling for OpenMoji (prevents dot bloat & global DOM leaks)
 *   - Native optical Regular / Bold / Filled weights for Phosphor
 *   - 100% backwards-compatible legacy Tabler & OpenMoji alias resolution
 *   - Compact self-contained inline SVG generation for offline localStorage persistence
 */

// =============================================================================
// CONSTANTS & METADATA
// =============================================================================

const DEFAULT_BASE_URL = './stickers';

/**
 * Recommended stroke-width presets tuned for 203 DPI 1-bit thermal printing.
 */
export const STROKE_WEIGHT_PRESETS = {
  tabler: {
    thin: 1.5,
    regular: 2.0,
    bold: 2.75,
    heavy: 3.5,
  },
  openmoji: {
    regular: 2.5,
    bold: 3.5,
    heavy: 4.5,
  },
};

/**
 * Static pack metadata summary for synchronous UI rendering before manifest.json loads.
 */
export const STICKER_PACKS = [
  {
    id: 'essentials',
    label: 'Essentials',
    shortLabel: 'Essentials',
    description: 'Purpose-built 1-bit thermal stamps, cable tags, dividers & everyday quick-picks',
    license: 'MIT / CC0',
    renderKind: 'svg',
    supportsStrokeWidth: false,
    supportsFill: false,
    weights: ['bold'],
    defaultWeight: 'bold',
    eager: true,
  },
  {
    id: 'phosphor',
    label: 'Phosphor Icons',
    shortLabel: 'Phosphor',
    description: '1,512 crisp UI & everyday icons with native optical Bold & 100% Fill weights',
    license: 'MIT',
    renderKind: 'phosphor',
    supportsStrokeWidth: false,
    supportsFill: true,
    weights: ['regular', 'bold', 'filled'],
    defaultWeight: 'bold',
  },
  {
    id: 'fluent-emoji',
    label: 'Fluent Emoji',
    shortLabel: 'Fluent Emoji',
    description: '1,594 Microsoft High-Contrast bold monochrome emojis designed for 1-bit clarity',
    license: 'MIT',
    renderKind: 'fluent-emoji',
    supportsStrokeWidth: false,
    supportsFill: false,
    weights: ['bold'],
    defaultWeight: 'bold',
  },
  {
    id: 'tabler',
    label: 'Tabler Icons',
    shortLabel: 'Tabler',
    description: '3,955 precision stroke icons with adjustable Bold/Heavy stroke weight & filled variants',
    license: 'MIT',
    renderKind: 'tabler',
    supportsStrokeWidth: true,
    supportsFill: true,
    weights: ['thin', 'regular', 'bold', 'heavy', 'filled'],
    defaultWeight: 'bold',
  },
  {
    id: 'openmoji',
    label: 'OpenMoji Line',
    shortLabel: 'OpenMoji',
    description: '2,039 deduplicated line-art emojis with adjustable Bold/Heavy thermal stroke weight',
    license: 'CC-BY-SA-4.0',
    renderKind: 'openmoji',
    supportsStrokeWidth: true,
    supportsFill: false,
    weights: ['regular', 'bold', 'heavy'],
    defaultWeight: 'bold',
  },
  {
    id: 'game-icons',
    label: 'Hobby & Fun',
    shortLabel: 'Hobby & Fun',
    description: '410 bold solid silhouettes for workshop, kitchen, pets, camping, music & gaming',
    license: 'CC-BY-3.0',
    renderKind: 'game-icons',
    supportsStrokeWidth: false,
    supportsFill: false,
    weights: ['filled'],
    defaultWeight: 'filled',
  },
  {
    id: 'tech-brands',
    label: 'Tech & Brands',
    shortLabel: 'Tech Brands',
    description: '182 crisp solid monochrome brand marks for cables, consoles, smart home & gear',
    license: 'CC0-1.0',
    renderKind: 'simple-icons',
    supportsStrokeWidth: false,
    supportsFill: false,
    weights: ['filled'],
    defaultWeight: 'filled',
  },
  {
    id: 'health',
    label: 'Health & First Aid',
    shortLabel: 'Health',
    description: '100 medicine cabinet, allergy/dietary warnings, first-aid & hygiene symbols',
    license: 'CC0-1.0',
    renderKind: 'health',
    supportsStrokeWidth: false,
    supportsFill: true,
    weights: ['outline', 'filled'],
    defaultWeight: 'filled',
  },
];

const PACK_PRIORITY = new Map(STICKER_PACKS.map((p, idx) => [p.id, idx]));

// =============================================================================
// IN-MEMORY PROMISE DEDUPLICATION CACHES
// =============================================================================

let _baseUrl = DEFAULT_BASE_URL;
let _customFetcher = null;

let _manifestPromise = null;
let _manifestData = null;

let _searchIndexPromise = null;
let _searchIndexData = null;

const _packPromises = new Map();
const _packCache = new Map();

let _scopeCounter = 0;

/**
 * Configure optional base URL or custom JSON fetcher (useful for tests or non-root deployments).
 * @param {{ baseUrl?: string, fetcher?: (url: string) => Promise<any> }} config
 */
export function configureStickerLoader(config = {}) {
  if (typeof config.baseUrl === 'string') {
    _baseUrl = config.baseUrl.replace(/\/+$/, '');
  }
  if (typeof config.fetcher === 'function' || config.fetcher === null) {
    _customFetcher = config.fetcher;
  }
}

/**
 * Clear all in-memory caches (primarily for testing).
 */
export function clearStickerCache() {
  _manifestPromise = null;
  _manifestData = null;
  _searchIndexPromise = null;
  _searchIndexData = null;
  _packPromises.clear();
  _packCache.clear();
}

async function fetchJson(relativeFile) {
  const url = `${_baseUrl}/${relativeFile}`;
  if (_customFetcher) {
    return _customFetcher(url, relativeFile);
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch sticker asset ${url}: HTTP ${response.status}`);
  }
  return response.json();
}

// =============================================================================
// MANIFEST, SEARCH INDEX & PACK LOADING
// =============================================================================

/**
 * Fetch and cache manifest.json (deduplicated).
 * @returns {Promise<{ version: number, generatedAt: string, totalStickers: number, packs: Array }>}
 */
export function loadManifest() {
  if (_manifestData) return Promise.resolve(_manifestData);
  if (_manifestPromise) return _manifestPromise;

  _manifestPromise = fetchJson('manifest.json')
    .then(data => {
      _manifestData = data;
      return data;
    })
    .catch(err => {
      _manifestPromise = null;
      throw err;
    });

  return _manifestPromise;
}

/**
 * Fetch, decode, and cache search-index.json (deduplicated).
 * @returns {Promise<{ packs: string[], categories: string[], entries: Array }>}
 */
export function loadSearchIndex() {
  if (_searchIndexData) return Promise.resolve(_searchIndexData);
  if (_searchIndexPromise) return _searchIndexPromise;

  _searchIndexPromise = fetchJson('search-index.json')
    .then(raw => {
      const packs = raw.packs || [];
      const categories = raw.categories || [];
      const entries = (raw.entries || []).map(tuple => {
        const packId = packs[tuple[0]];
        const id = tuple[1];
        const name = tuple[2] || id;
        const category = categories[tuple[3]] || '';
        const tags = tuple[4] || '';
        return {
          packId,
          id,
          name,
          category,
          tags,
          _idLow: id.toLowerCase(),
          _nameLow: name.toLowerCase(),
          _catLow: category.toLowerCase(),
          _tagsLow: tags.toLowerCase(),
        };
      });

      _searchIndexData = {
        version: raw.v || 1,
        packs,
        categories,
        entries,
      };
      return _searchIndexData;
    })
    .catch(err => {
      _searchIndexPromise = null;
      throw err;
    });

  return _searchIndexPromise;
}

/**
 * Return an already-loaded pack synchronously from memory, or null if not yet fetched.
 * @param {string} packId
 * @returns {object|null}
 */
export function getCachedPack(packId) {
  return _packCache.get(normalizePackId(packId)) || null;
}

/**
 * Normalize legacy or alias pack IDs (e.g. 'icon' -> 'tabler', 'emoji' -> 'openmoji').
 * @param {string} packId
 * @returns {string}
 */
export function normalizePackId(packId) {
  if (!packId) return '';
  const p = String(packId).trim().toLowerCase();
  if (p === 'icon' || p === 'icons' || p === 'tabler-icons' || p === 'tabler-existing') return 'tabler';
  if (p === 'emoji' || p === 'emojis' || p === 'openmoji-dedup') return 'openmoji';
  if (p === 'fluent' || p === 'fluent-emoji-hc' || p === 'fluent-emoji-high-contrast') return 'fluent-emoji';
  if (p === 'simple-icons' || p === 'brands') return 'tech-brands';
  if (p === 'healthicons') return 'health';
  return p;
}

/**
 * Fetch and cache a single sticker pack JSON (deduplicated).
 * Decorates items with packId, renderKind, and viewBox, and builds fast lookup maps.
 * @param {string} packId
 * @returns {Promise<object>}
 */
export function loadPack(packId) {
  const id = normalizePackId(packId);
  if (!id) return Promise.reject(new Error('loadPack requires a valid packId'));

  if (_packCache.has(id)) return Promise.resolve(_packCache.get(id));
  if (_packPromises.has(id)) return _packPromises.get(id);

  const promise = fetchJson(`${id}.json`)
    .then(pack => {
      const byId = new Map();
      const byNameLow = new Map();
      const byCategory = new Map();
      const items = (pack.items || []).map(item => {
        const decorated = {
          ...item,
          packId: pack.id,
          renderKind: pack.renderKind,
          viewBox: item.viewBox || pack.viewBox,
        };
        byId.set(decorated.id, decorated);
        if (decorated.hexcode && decorated.hexcode !== decorated.id) {
          byId.set(decorated.hexcode, decorated);
        }
        const nLow = (decorated.name || '').toLowerCase();
        if (nLow && !byNameLow.has(nLow)) {
          byNameLow.set(nLow, decorated);
        }
        if (!byCategory.has(decorated.category)) {
          byCategory.set(decorated.category, []);
        }
        byCategory.get(decorated.category).push(decorated);
        return decorated;
      });

      const hydrated = {
        ...pack,
        items,
        byId,
        byNameLow,
        byCategory,
        aliases: pack.aliases || {},
      };

      _packCache.set(id, hydrated);
      return hydrated;
    })
    .catch(err => {
      _packPromises.delete(id);
      throw err;
    });

  _packPromises.set(id, promise);
  return promise;
}

// =============================================================================
// SEARCH & RESOLUTION
// =============================================================================

/**
 * Search across all packs instantaneously using search-index.json.
 * Optionally filters by packId/packIds and/or category, and automatically loads
 * the matching pack(s) so returned results include hydrated `sticker` objects.
 *
 * @param {string} query
 * @param {{ packId?: string|null, packIds?: Iterable<string>|null, category?: string|null, limit?: number, preloadPacks?: boolean }} [options]
 * @returns {Promise<Array<{ packId: string, id: string, name: string, category: string, tags: string, score: number, sticker: object|null }> & { totalMatches?: number }>}
 */
export async function searchAllStickers(query, options = {}) {
  const {
    packId = null,
    packIds = null,
    category = null,
    limit = 120,
    preloadPacks = true,
  } = options;

  const q = String(query || '').trim().toLowerCase();
  let allowedPacks = null;
  if (packIds != null) {
    const normalized = [...packIds]
      .filter(p => p && p !== 'all')
      .map(p => normalizePackId(p))
      .filter(Boolean);
    if (normalized.length > 0) {
      allowedPacks = new Set(normalized);
    }
  } else if (packId && packId !== 'all') {
    const norm = normalizePackId(packId);
    if (norm) allowedPacks = new Set([norm]);
  }
  const catLow = category && category !== 'all' ? String(category).trim().toLowerCase() : null;

  const index = await loadSearchIndex();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  const scored = [];

  for (const entry of index.entries) {
    if (allowedPacks && !allowedPacks.has(entry.packId)) continue;
    if (catLow && entry._catLow !== catLow) continue;

    let score = 0;
    if (tokens.length === 0) {
      score = 10;
    } else {
      let allMatch = true;
      for (const tok of tokens) {
        if (entry._idLow === tok || entry._nameLow === tok) {
          score += 120;
        } else if (entry._nameLow.startsWith(tok) || entry._idLow.startsWith(tok)) {
          score += 80;
        } else if (
          entry._nameLow.includes(` ${tok}`) ||
          entry._idLow.includes(`-${tok}`) ||
          entry._idLow.includes(`_${tok}`)
        ) {
          score += 55;
        } else if (entry._nameLow.includes(tok) || entry._idLow.includes(tok)) {
          score += 40;
        } else if (entry._tagsLow.includes(tok)) {
          score += 22;
        } else if (entry._catLow.includes(tok)) {
          score += 12;
        } else {
          allMatch = false;
          break;
        }
      }
      if (!allMatch) continue;
    }

    // Slight tie-breaker favoring Essentials -> Phosphor -> Fluent Emoji -> Tabler -> rest
    const priorityBoost = Math.max(0, 8 - (PACK_PRIORITY.get(entry.packId) ?? 8));
    scored.push({ entry, score: score + priorityBoost * 0.5 });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));
  const top = scored.slice(0, limit);

  if (preloadPacks && top.length > 0) {
    const neededPacks = [...new Set(top.map(r => r.entry.packId))];
    await Promise.all(neededPacks.map(pid => loadPack(pid).catch(() => null)));
  }

  const results = top.map(({ entry, score }) => {
    const pack = _packCache.get(entry.packId);
    const sticker = pack ? (pack.byId.get(entry.id) || null) : null;
    return {
      packId: entry.packId,
      id: entry.id,
      name: entry.name,
      category: entry.category,
      tags: entry.tags,
      score,
      sticker,
    };
  });
  results.totalMatches = scored.length;
  return results;
}

/**
 * Resolve any sticker by (packId, stickerId), including:
 *   - Legacy Tabler icon names (packId = 'tabler' | 'icon' | null)
 *   - Legacy OpenMoji hexcodes (packId = 'openmoji' | 'emoji' | null), including all
 *     2,253 deduplicated skin-tone / flag / variant aliases!
 *
 * @param {string|null|undefined} packId
 * @param {string} stickerId
 * @returns {Promise<object|null>}
 */
export async function resolveSticker(packId, stickerId) {
  if (!stickerId) return null;
  const rawId = String(stickerId).trim();
  if (!rawId) return null;

  const normPack = normalizePackId(packId);

  if (normPack) {
    try {
      const pack = await loadPack(normPack);
      const found = lookupInPack(pack, rawId);
      if (found) return found;
    } catch {
      return null;
    }
    return null;
  }

  // No packId provided: check OpenMoji hexcode heuristic first (e.g. "1F44D-1F3FB" or "2615")
  if (/^[0-9A-F]{4,6}(?:-[0-9A-F]{2,6})*$/i.test(rawId)) {
    try {
      const omPack = await loadPack('openmoji');
      const found = lookupInPack(omPack, rawId.toUpperCase());
      if (found) return found;
    } catch {
      // fall through to search index
    }
  }

  // Try search index for exact ID match across packs
  try {
    const index = await loadSearchIndex();
    const low = rawId.toLowerCase();
    const match = index.entries.find(e => e._idLow === low);
    if (match) {
      const pack = await loadPack(match.packId);
      return lookupInPack(pack, match.id);
    }
  } catch {
    // ignore
  }

  // Final legacy fallback: Tabler by name
  try {
    const tabler = await loadPack('tabler');
    const found = lookupInPack(tabler, rawId);
    if (found) return found;
  } catch {
    // ignore
  }

  return null;
}

function lookupInPack(pack, rawId) {
  if (!pack) return null;

  // Direct match
  if (pack.byId.has(rawId)) return pack.byId.get(rawId);

  // Alias match (OpenMoji deduplicated hexcodes)
  const upper = rawId.toUpperCase();
  if (pack.aliases && pack.aliases[rawId]) {
    const target = pack.aliases[rawId];
    if (pack.byId.has(target)) return pack.byId.get(target);
  }
  if (pack.aliases && pack.aliases[upper]) {
    const target = pack.aliases[upper];
    if (pack.byId.has(target)) return pack.byId.get(target);
  }

  // Case-insensitive ID or name match
  if (pack.byId.has(upper)) return pack.byId.get(upper);
  const low = rawId.toLowerCase();
  if (pack.byId.has(low)) return pack.byId.get(low);
  if (pack.byNameLow && pack.byNameLow.has(low)) return pack.byNameLow.get(low);

  return null;
}

// =============================================================================
// SVG RENDERING ENGINE (DYNAMIC STROKE, PADDED VIEWBOX, SCOPED OPENMOJI)
// =============================================================================

function fmtNum(n) {
  return Number(n.toFixed(3)).toString();
}

function resolveStrokeWidth(packType, strokeWidth, style) {
  const presets = STROKE_WEIGHT_PRESETS[packType];
  if (typeof strokeWidth === 'number' && Number.isFinite(strokeWidth) && strokeWidth > 0) {
    return strokeWidth;
  }
  if (typeof strokeWidth === 'string') {
    const key = strokeWidth.toLowerCase();
    if (presets && presets[key] !== undefined) return presets[key];
    const parsed = parseFloat(strokeWidth);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (typeof style === 'string' && presets) {
    const sKey = style.toLowerCase();
    if (presets[sKey] !== undefined) return presets[sKey];
  }
  return presets ? presets.bold : 2.75;
}

function detectRenderKind(sticker) {
  if (!sticker) return 'unknown';
  if (sticker.renderKind) return sticker.renderKind;
  const pid = normalizePackId(sticker.packId);
  if (pid === 'tabler') return 'tabler';
  if (pid === 'phosphor') return 'phosphor';
  if (pid === 'fluent-emoji') return 'fluent-emoji';
  if (pid === 'openmoji') return 'openmoji';
  if (pid === 'game-icons') return 'game-icons';
  if (pid === 'tech-brands') return 'simple-icons';
  if (pid === 'health') return 'health';
  if (pid === 'essentials') return 'svg';

  // Duck-type legacy objects (e.g. from saved elements or legacy icon-pack/emoji-pack)
  if (Array.isArray(sticker.paths)) return 'tabler';
  if (sticker.bold !== undefined || sticker.regular !== undefined) return 'phosphor';
  if (sticker.outline !== undefined && sticker.filled !== undefined) return 'health';
  if (sticker.path !== undefined) return 'simple-icons';
  if (sticker.hexcode !== undefined || sticker.emojiHexcode !== undefined) return 'openmoji';
  if (sticker.svgContent !== undefined) return 'svg';
  return 'unknown';
}

function renderPathList(pathOrList) {
  const arr = Array.isArray(pathOrList) ? pathOrList : [pathOrList];
  return arr.filter(Boolean).map(d => `<path d="${d}"/>`).join('');
}

function replaceCurrentColor(markup, color) {
  return String(markup || '').replace(/currentColor/g, color);
}

/**
 * Generate a complete, thermal-ready SVG string for any sticker from any pack.
 *
 * @param {object} sticker - Sticker object from loadPack(), resolveSticker(), or legacy icon/emoji data
 * @param {{ size?: number, color?: string, strokeWidth?: number|string, style?: string, scopeId?: string|null }} [options]
 * @returns {string} Complete self-contained <svg> markup
 */
export function getStickerSvg(sticker, options = {}) {
  if (!sticker) return '';

  const size = options.size ?? 256;
  const color = options.color ?? '#000000';
  const style = options.style ?? undefined;
  const strokeWidth = options.strokeWidth ?? undefined;
  const scopeId = options.scopeId ?? null;

  const kind = detectRenderKind(sticker);

  // 1. TABLER: dynamic strokeWidth + padded viewBox OR filled variant
  if (kind === 'tabler') {
    const filledPaths = sticker.filledPaths || sticker.iconFilledPaths;
    const outlinePaths = sticker.paths || sticker.iconPaths;

    if (style === 'filled' && Array.isArray(filledPaths) && filledPaths.length > 0) {
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" stroke="none">` +
        renderPathList(filledPaths) +
        `</svg>`
      );
    }

    if (!Array.isArray(outlinePaths) || outlinePaths.length === 0) return '';
    const sw = resolveStrokeWidth('tabler', strokeWidth, style);
    const pad = Math.max(0, (sw - 1.5) / 2);
    const vb = `${fmtNum(-pad)} ${fmtNum(-pad)} ${fmtNum(24 + 2 * pad)} ${fmtNum(24 + 2 * pad)}`;

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${vb}" fill="none" stroke="${color}" stroke-width="${fmtNum(sw)}" stroke-linecap="round" stroke-linejoin="round">` +
      renderPathList(outlinePaths) +
      `</svg>`
    );
  }

  // 2. PHOSPHOR: native optical regular / bold / filled (default: bold for crisp 203 DPI thermal)
  if (kind === 'phosphor') {
    let variant = 'bold';
    if (style === 'regular' || style === 'thin' || style === 'light') {
      variant = 'regular';
    } else if (style === 'filled' || style === 'fill') {
      variant = 'filled';
    } else if (style === 'bold' || style === 'outline' || !style) {
      variant = 'bold';
    }

    const paths = sticker[variant] || sticker.bold || sticker.regular || sticker.filled;
    if (!paths) return '';

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256" fill="${color}">` +
      renderPathList(paths) +
      `</svg>`
    );
  }

  // 3. FLUENT EMOJI HIGH CONTRAST: crisp 32x32 monochrome SVG
  if (kind === 'fluent-emoji') {
    const body = replaceCurrentColor(sticker.svgContent, color);
    if (!body) return '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" color="${color}">${body}</svg>`;
  }

  // 4. OPENMOJI: dynamic strokeWidth + padded viewBox + strictly scoped ID CSS (NO global svg * leak, NO dot bloat)
  if (kind === 'openmoji') {
    const inner = sticker.svgContent || sticker.emojiSvgContent || '';
    if (!inner) return '';

    const sw = resolveStrokeWidth('openmoji', strokeWidth, style);
    const pad = Math.max(0, (sw - 2) * 1.2);
    const vb = `${fmtNum(-pad)} ${fmtNum(-pad)} ${fmtNum(72 + 2 * pad)} ${fmtNum(72 + 2 * pad)}`;
    const uid = scopeId
      ? String(scopeId).replace(/[^a-zA-Z0-9_-]/g, '_')
      : `om_${++_scopeCounter}`;

    // Target ONLY stroked elements so unstroked filled dots/pupils/eyes stay crisp without stroke bloat.
    const scopedCss =
      `#${uid} [stroke]:not([stroke="none"]){stroke:${color}!important;stroke-width:${fmtNum(sw)}!important;stroke-linecap:round;stroke-linejoin:round}` +
      `#${uid} g[stroke]:not([stroke="none"]) :not([stroke="none"]){stroke:${color}!important;stroke-width:${fmtNum(sw)}!important}` +
      `#${uid} [fill]:not([fill="none"]):not([fill="#fff"]):not([fill="#ffffff"]):not([fill="white"]){fill:${color}!important}`;

    return (
      `<svg id="${uid}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${vb}" fill="${color}">` +
      `<style>${scopedCss}</style>` +
      inner +
      `</svg>`
    );
  }

  // 5. GAME ICONS: bold solid silhouettes on 512x512
  if (kind === 'game-icons') {
    const body = replaceCurrentColor(sticker.svgContent, color);
    if (!body) return '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512" fill="${color}">${body}</svg>`;
  }

  // 6. SIMPLE ICONS (Tech Brands): solid brand marks on 24x24
  if (kind === 'simple-icons') {
    if (!sticker.path) return '';
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}">` +
      renderPathList(sticker.path) +
      `</svg>`
    );
  }

  // 7. HEALTHICONS: outline & filled monochrome variants on 48x48
  if (kind === 'health') {
    const raw = style === 'outline'
      ? (sticker.outline || sticker.filled)
      : (sticker.filled || sticker.outline);
    const body = replaceCurrentColor(raw, color);
    if (!body) return '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" color="${color}">${body}</svg>`;
  }

  // 8. ESSENTIALS / GENERIC SVG: self-contained monochrome SVG with per-item viewBox
  if (sticker.svgContent) {
    const vb = sticker.viewBox || '0 0 64 64';
    const body = replaceCurrentColor(sticker.svgContent, color);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${vb}" color="${color}">${body}</svg>`;
  }

  return '';
}

/**
 * Generate a compact, self-contained inline SVG string suitable for persisting
 * directly on placed label elements in localStorage so saved labels render
 * instantaneously offline without waiting for lazy packs to load.
 *
 * @param {object} sticker
 * @param {{ size?: number, color?: string, strokeWidth?: number|string, style?: string, scopeId?: string|null }} [options]
 * @returns {string}
 */
export function getStickerMarkupForStorage(sticker, options = {}) {
  const storageScopeId =
    options.scopeId ||
    (sticker && (sticker.id || sticker.hexcode)
      ? `st_${String(sticker.id || sticker.hexcode).replace(/[^a-zA-Z0-9_-]/g, '_')}`
      : null);

  return getStickerSvg(sticker, {
    size: options.size ?? 256,
    color: options.color ?? '#000000',
    strokeWidth: options.strokeWidth,
    style: options.style,
    scopeId: storageScopeId,
  });
}

/**
 * Helper to return the supported stroke presets for a given pack ID, or null if fixed-weight.
 * @param {string} packId
 * @returns {Record<string, number>|null}
 */
export function getStrokePresetsForPack(packId) {
  const norm = normalizePackId(packId);
  return STROKE_WEIGHT_PRESETS[norm] || null;
}

/**
 * Helper to check if a sticker has a filled variant available.
 * @param {object} sticker
 * @returns {boolean}
 */
export function stickerSupportsFill(sticker) {
  const kind = detectRenderKind(sticker);
  if (kind === 'phosphor' || kind === 'health') return true;
  if (kind === 'tabler') {
    const fp = sticker.filledPaths || sticker.iconFilledPaths;
    return Array.isArray(fp) && fp.length > 0;
  }
  return false;
}

/**
 * Helper to check if a sticker supports dynamic stroke-width adjustments.
 * @param {object} sticker
 * @returns {boolean}
 */
export function stickerSupportsStrokeWidth(sticker) {
  const kind = detectRenderKind(sticker);
  return kind === 'tabler' || kind === 'openmoji';
}
