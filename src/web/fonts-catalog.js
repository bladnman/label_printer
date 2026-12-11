/**
 * Curated & Dynamic Google Fonts Catalog for Label Designer
 *
 * Exports:
 *   - EXISTING_GOOGLE_FONTS (10 core Google Fonts)
 *   - CURATED_TITLE_FONTS (24 thermal-tested title fonts across 4 fun categories)
 *   - SYSTEM_FONTS (7 classic system fonts)
 *   - FONT_CATEGORIES (ordered category list for the font picker)
 *   - parseGoogleFontInput(rawInput)
 *   - validateAndInstallGoogleFont(rawInput)
 *   - getCustomGoogleFonts() / removeCustomGoogleFont(family)
 *   - ensureFontLoaded(family, options)
 *   - ensureAllElementFontsLoaded(elements, timeoutMs)
 *   - getAllFonts() / getFontsByCategory() / findFontByFamily() / preloadCuratedPreviewFonts()
 */

import { getJSON, setJSON, KEYS } from './storage-provider.js';

const STORAGE_KEY = KEYS.CUSTOM_GOOGLE_FONTS || 'phomymo_custom_google_fonts';
const GOOGLE_CSS2_BASE = 'https://fonts.googleapis.com/css2';

// =============================================================================
// FONT CATALOG DEFINITIONS
// =============================================================================

/**
 * Ordered categories displayed in the font picker.
 */
export const FONT_CATEGORIES = [
  'Tall & Condensed',
  'Short & Fat',
  'Funny & Playful',
  'Curious & Odd',
  'Clean Sans',
  'Classic Serif',
  'Monospace',
  'My Google Fonts',
  'System',
];

/**
 * The 10 existing Google Fonts already preloaded by index.html.
 */
export const EXISTING_GOOGLE_FONTS = [
  {
    family: 'Inter',
    category: 'Clean Sans',
    vibe: 'Crisp modern geometric sans-serif',
    sampleLabel: 'Kitchen Pantry',
    css2Family: 'Inter:wght@100..900',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    defaultWeight: 600,
    uppercaseOnly: false,
    cssValue: 'Inter, sans-serif',
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Roboto',
    category: 'Clean Sans',
    vibe: 'Balanced everyday UI & label sans',
    sampleLabel: 'Storage Bin 01',
    css2Family: 'Roboto:wght@100;300;400;500;700;900',
    weights: [100, 300, 400, 500, 700, 900],
    defaultWeight: 500,
    uppercaseOnly: false,
    cssValue: 'Roboto, sans-serif',
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Open Sans',
    category: 'Clean Sans',
    vibe: 'Friendly open-counter humanist sans',
    sampleLabel: 'Desk Supplies',
    css2Family: 'Open+Sans:wght@300..800',
    weights: [300, 400, 500, 600, 700, 800],
    defaultWeight: 600,
    uppercaseOnly: false,
    cssValue: "'Open Sans', sans-serif",
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Lato',
    category: 'Clean Sans',
    vibe: 'Warm semi-rounded clean sans-serif',
    sampleLabel: 'Herb Garden',
    css2Family: 'Lato:wght@100;300;400;700;900',
    weights: [100, 300, 400, 700, 900],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: 'Lato, sans-serif',
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Montserrat',
    category: 'Clean Sans',
    vibe: 'Bold urban geometric poster sans',
    sampleLabel: 'STUDIO GEAR',
    css2Family: 'Montserrat:wght@100..900',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: 'Montserrat, sans-serif',
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Oswald',
    category: 'Tall & Condensed',
    vibe: 'Classic tight gothic condensed sans',
    sampleLabel: 'GARAGE SHELF',
    css2Family: 'Oswald:wght@200..700',
    weights: [200, 300, 400, 500, 600, 700],
    defaultWeight: 600,
    uppercaseOnly: false,
    cssValue: 'Oswald, sans-serif',
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Playfair Display',
    category: 'Classic Serif',
    vibe: 'High-contrast editorial luxury serif',
    sampleLabel: 'Earl Grey Tea',
    css2Family: 'Playfair+Display:wght@400..900',
    weights: [400, 500, 600, 700, 800, 900],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: "'Playfair Display', serif",
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Merriweather',
    category: 'Classic Serif',
    vibe: 'Sturdy readable slab-accented serif',
    sampleLabel: 'Recipe Archive',
    css2Family: 'Merriweather:wght@300;400;700;900',
    weights: [300, 400, 700, 900],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: 'Merriweather, serif',
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Roboto Mono',
    category: 'Monospace',
    vibe: 'Technical fixed-width hardware mono',
    sampleLabel: '192.168.1.1',
    css2Family: 'Roboto+Mono:wght@100..700',
    weights: [100, 200, 300, 400, 500, 600, 700],
    defaultWeight: 600,
    uppercaseOnly: false,
    cssValue: "'Roboto Mono', monospace",
    source: 'google',
    preloaded: true,
  },
  {
    family: 'Source Code Pro',
    category: 'Monospace',
    vibe: 'Clean code & cable serial monospace',
    sampleLabel: 'VLAN-20-IOT',
    css2Family: 'Source+Code+Pro:wght@200..900',
    weights: [200, 300, 400, 500, 600, 700, 800, 900],
    defaultWeight: 600,
    uppercaseOnly: false,
    cssValue: "'Source Code Pro', monospace",
    source: 'google',
    preloaded: true,
  },
];

/**
 * 24 live-verified thermal-ready title fonts across 4 distinct character categories.
 */
export const CURATED_TITLE_FONTS = [
  // Tall & Condensed (6)
  {
    family: 'Bebas Neue',
    category: 'Tall & Condensed',
    vibe: 'Crisp tall poster caps with clean authority',
    sampleLabel: 'ESPRESSO BEANS',
    css2Family: 'Bebas+Neue',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: "'Bebas Neue', sans-serif",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Anton',
    category: 'Tall & Condensed',
    vibe: 'Ultra-heavy compressed billboard impact headline',
    sampleLabel: 'DO NOT OPEN',
    css2Family: 'Anton',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: 'Anton, sans-serif',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Six Caps',
    category: 'Tall & Condensed',
    vibe: 'Skyscraper ultra-compressed vertical showstopper',
    sampleLabel: 'EMERGENCY CHARGERS',
    css2Family: 'Six+Caps',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: "'Six Caps', sans-serif",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Staatliches',
    category: 'Tall & Condensed',
    vibe: 'Playful Bauhaus ticket-stub clipped geometric caps',
    sampleLabel: 'TICKET STUB 04',
    css2Family: 'Staatliches',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: 'Staatliches, sans-serif',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Big Shoulders Display',
    category: 'Tall & Condensed',
    vibe: 'Architectural squared-off Chicago poster condensed',
    sampleLabel: 'GARAGE TOOLS',
    css2Family: 'Big+Shoulders+Display:wght@400..900',
    weights: [400, 500, 600, 700, 800, 900],
    defaultWeight: 800,
    uppercaseOnly: false,
    cssValue: "'Big Shoulders Display', sans-serif",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Teko',
    category: 'Tall & Condensed',
    vibe: 'Squared industrial crate and gear-tag display',
    sampleLabel: 'HDMI 2.1 - 8K',
    css2Family: 'Teko:wght@400..700',
    weights: [400, 500, 600, 700],
    defaultWeight: 600,
    uppercaseOnly: false,
    cssValue: 'Teko, sans-serif',
    source: 'google',
    lazy: true,
  },

  // Short & Fat (6)
  {
    family: 'Archivo Black',
    category: 'Short & Fat',
    vibe: 'Sledgehammer wide industrial grotesk stamp',
    sampleLabel: 'HEAVY DUTY',
    css2Family: 'Archivo+Black',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: "'Archivo Black', sans-serif",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Dela Gothic One',
    category: 'Short & Fat',
    vibe: 'Ultra-squat flat-top Japanese poster heavy',
    sampleLabel: 'SPICY RAMEN',
    css2Family: 'Dela+Gothic+One',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: "'Dela Gothic One', sans-serif",
    source: 'google',
    lazy: true,
    dedicatedLink: true, // Large multi-subset CJK font — load in its own <link> on demand
  },
  {
    family: 'Rubik Mono One',
    category: 'Short & Fat',
    vibe: 'Chunky rounded-block monospace tape badge',
    sampleLabel: 'SHORT',
    css2Family: 'Rubik+Mono+One',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: "'Rubik Mono One', monospace",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Bungee',
    category: 'Short & Fat',
    vibe: 'Stout urban street-sign solid block capitals',
    sampleLabel: 'HOT SAUCE',
    css2Family: 'Bungee',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: 'Bungee, sans-serif',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Unbounded',
    category: 'Short & Fat',
    vibe: 'Ultra-wide futuristic neo-geometric heavy',
    sampleLabel: 'USB-C 100W',
    css2Family: 'Unbounded:wght@400..900',
    weights: [400, 500, 600, 700, 800, 900],
    defaultWeight: 800,
    uppercaseOnly: false,
    cssValue: 'Unbounded, sans-serif',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Titan One',
    category: 'Short & Fat',
    vibe: 'Inflated plump retro-pop chunky display',
    sampleLabel: 'COOKIE JAR',
    css2Family: 'Titan+One',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: "'Titan One', sans-serif",
    source: 'google',
    lazy: true,
  },

  // Funny & Playful (6)
  {
    family: 'Bangers',
    category: 'Funny & Playful',
    vibe: 'Explosive classic comic-book action shout',
    sampleLabel: 'DO NOT EAT!',
    css2Family: 'Bangers',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: 'Bangers, cursive',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Luckiest Guy',
    category: 'Funny & Playful',
    vibe: 'Goofy 1950s hand-lettered heavy cartoon caps',
    sampleLabel: "DAD'S SNACKS",
    css2Family: 'Luckiest+Guy',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: "'Luckiest Guy', cursive",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Modak',
    category: 'Funny & Playful',
    vibe: 'Ridiculous puffy marshmallow blob lettering',
    sampleLabel: 'SQUISHY BIN',
    css2Family: 'Modak',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: 'Modak, cursive',
    source: 'google',
    lazy: true,
  },
  {
    family: 'DynaPuff',
    category: 'Funny & Playful',
    vibe: 'Bouncy squishy bubble-gum sticker type',
    sampleLabel: 'Cat Treats',
    css2Family: 'DynaPuff:wght@400..700',
    weights: [400, 500, 600, 700],
    defaultWeight: 600,
    uppercaseOnly: false,
    cssValue: 'DynaPuff, cursive',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Shrikhand',
    category: 'Funny & Playful',
    vibe: 'Groovy 70s bold retro italic swirl',
    sampleLabel: 'Groovy Tea',
    css2Family: 'Shrikhand',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: 'Shrikhand, cursive',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Fredoka',
    category: 'Funny & Playful',
    vibe: 'Plush friendly rounded everyday sticker sans',
    sampleLabel: 'Craft Drawer',
    css2Family: 'Fredoka:wght@400..700',
    weights: [400, 500, 600, 700],
    defaultWeight: 600,
    uppercaseOnly: false,
    cssValue: 'Fredoka, sans-serif',
    source: 'google',
    lazy: true,
  },

  // Curious & Odd (6)
  {
    family: 'Black Ops One',
    category: 'Curious & Odd',
    vibe: 'Military ammo-crate cut-out stencil lettering',
    sampleLabel: 'TOP SECRET',
    css2Family: 'Black+Ops+One',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: "'Black Ops One', system-ui",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Silkscreen',
    category: 'Curious & Odd',
    vibe: 'Razor-sharp 8-bit retro arcade pixel bitmap',
    sampleLabel: 'GAME CARTS',
    css2Family: 'Silkscreen:wght@400;700',
    weights: [400, 700],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: 'Silkscreen, monospace',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Special Elite',
    category: 'Curious & Odd',
    vibe: 'Inked vintage grunge typewriter dossier stamp',
    sampleLabel: 'MYSTERY BOX',
    css2Family: 'Special+Elite',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: "'Special Elite', monospace",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Permanent Marker',
    category: 'Curious & Odd',
    vibe: 'Thick Sharpie hand-scrawled storage bin label',
    sampleLabel: 'MISC CABLES',
    css2Family: 'Permanent+Marker',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: true,
    cssValue: "'Permanent Marker', cursive",
    source: 'google',
    lazy: true,
  },
  {
    family: 'Audiowide',
    category: 'Curious & Odd',
    vibe: 'Cyberpunk sci-fi squared-curve techno display',
    sampleLabel: 'NAS SERVER',
    css2Family: 'Audiowide',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: 'Audiowide, sans-serif',
    source: 'google',
    lazy: true,
  },
  {
    family: 'Fraunces',
    category: 'Curious & Odd',
    vibe: 'Wonky plump soft-serif artisan apothecary display',
    sampleLabel: 'Sourdough',
    css2Family: 'Fraunces:wght@400..900',
    weights: [400, 500, 600, 700, 800, 900],
    defaultWeight: 800,
    uppercaseOnly: false,
    cssValue: 'Fraunces, serif',
    source: 'google',
    lazy: true,
  },
];

/**
 * Classic system fonts available offline with zero network fetch.
 */
export const SYSTEM_FONTS = [
  {
    family: 'Arial',
    category: 'System',
    vibe: 'Classic universal system sans-serif',
    sampleLabel: 'Label Text',
    weights: [400, 700],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: 'Arial, sans-serif',
    source: 'system',
  },
  {
    family: 'Helvetica',
    category: 'System',
    vibe: 'Swiss modernist clean sans-serif',
    sampleLabel: 'Label Text',
    weights: [400, 700],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: 'Helvetica, Arial, sans-serif',
    source: 'system',
  },
  {
    family: 'Georgia',
    category: 'System',
    vibe: 'Warm classic system serif',
    sampleLabel: 'Label Text',
    weights: [400, 700],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: 'Georgia, serif',
    source: 'system',
  },
  {
    family: 'Times New Roman',
    category: 'System',
    vibe: 'Traditional print book serif',
    sampleLabel: 'Label Text',
    weights: [400, 700],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: "'Times New Roman', serif",
    source: 'system',
  },
  {
    family: 'Courier New',
    category: 'System',
    vibe: 'Classic typewriter monospace',
    sampleLabel: 'LABEL-01',
    weights: [400, 700],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: "'Courier New', monospace",
    source: 'system',
  },
  {
    family: 'Impact',
    category: 'System',
    vibe: 'Ultra-bold condensed headline display',
    sampleLabel: 'BOLD TITLE',
    weights: [400],
    defaultWeight: 400,
    uppercaseOnly: false,
    cssValue: 'Impact, sans-serif',
    source: 'system',
  },
  {
    family: 'Comic Sans MS',
    category: 'System',
    vibe: 'Casual playful handwritten sans',
    sampleLabel: 'Fun Label',
    weights: [400, 700],
    defaultWeight: 700,
    uppercaseOnly: false,
    cssValue: "'Comic Sans MS', cursive",
    source: 'system',
  },
];

// =============================================================================
// INTERNAL STATE & LOOKUP HELPERS
// =============================================================================

const _injectedUrls = new Set();
const _injectedFamilies = new Set(
  EXISTING_GOOGLE_FONTS.map(f => f.family.toLowerCase())
);
let _curatedBatchInjected = false;

/**
 * Extract the primary font family name from a CSS font-family stack.
 * Example: "'Bebas Neue', sans-serif" -> "Bebas Neue"
 * @param {string} fontFamilyCss
 * @returns {string}
 */
export function extractPrimaryFontFamily(fontFamilyCss) {
  if (!fontFamilyCss || typeof fontFamilyCss !== 'string') return '';
  const first = fontFamilyCss.split(',')[0].trim();
  return first.replace(/^["']+|["']+$/g, '').trim();
}

/**
 * Build a safe CSS font-family value string for a given display family name.
 * @param {string} family
 * @param {string} [fallback='sans-serif']
 * @returns {string}
 */
export function formatCssFontValue(family, fallback = 'sans-serif') {
  const clean = String(family || '').trim().replace(/["']/g, '');
  if (!clean) return fallback;
  const quoted = /\s/.test(clean) ? `'${clean}'` : clean;
  return `${quoted}, ${fallback}`;
}

/**
 * Encode a display family name for Google Fonts CSS2 query strings (spaces -> +).
 * @param {string} family
 * @returns {string}
 */
function encodeCss2Family(family) {
  return encodeURIComponent(family.trim()).replace(/%20/g, '+');
}

function buildCss2Url(css2Spec) {
  return `${GOOGLE_CSS2_BASE}?family=${css2Spec}&display=swap`;
}

// =============================================================================
// INPUT NORMALIZATION (PLAIN NAMES & GOOGLE FONTS URLS)
// =============================================================================

/**
 * Normalize either a plain font name ("bebas neue", "Rubik Bubbles") OR a pasted
 * Google Fonts URL ("https://fonts.google.com/specimen/Bebas+Neue",
 * "https://fonts.google.com/share?selection.family=Rubik+Bubbles",
 * "https://fonts.googleapis.com/css2?family=Fredoka:wght@400..700&display=swap")
 * into a clean display family name.
 *
 * @param {string} rawInput
 * @returns {string} Normalized display family name, or '' if invalid/empty.
 */
export function parseGoogleFontInput(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return '';
  let input = rawInput.trim();
  if (!input) return '';

  // Strip surrounding angle brackets or quotes if pasted from markdown/CSS
  input = input.replace(/^<|>$/g, '').trim();

  // Check if input is a URL (with or without protocol)
  const looksLikeUrl =
    /^https?:\/\//i.test(input) ||
    /^fonts\.google(?:apis)?\.com\//i.test(input);

  if (looksLikeUrl) {
    try {
      const normalizedUrl = /^https?:\/\//i.test(input) ? input : `https://${input}`;
      const url = new URL(normalizedUrl);

      // 1. /specimen/<Family+Name> or /noto/specimen/<Family+Name>
      const specimenMatch = url.pathname.match(/\/specimen\/([^/]+)/i);
      if (specimenMatch && specimenMatch[1]) {
        return normalizeFamilyText(decodePlus(specimenMatch[1]));
      }

      // 2. ?selection.family=<Family+Name>[:...] or ?family=<Family+Name>[:...]
      const selParam =
        url.searchParams.get('selection.family') ||
        url.searchParams.get('family');
      if (selParam) {
        // Multiple families may be separated by '|' or ';'
        const firstSpec = selParam.split('|')[0].split(':')[0].trim();
        if (firstSpec) {
          return normalizeFamilyText(decodePlus(firstSpec));
        }
      }
    } catch {
      // Fall through to plain text parsing
    }
    return '';
  }

  // Handle CSS font-family declarations like: font-family: 'Bebas Neue', sans-serif;
  input = input.replace(/^font-family\s*:\s*/i, '').replace(/;+\s*$/, '').trim();
  if (input.includes(',')) {
    input = extractPrimaryFontFamily(input);
  } else {
    input = input.replace(/^["']+|["']+$/g, '').trim();
  }

  // Strip CSS2 axis suffix if pasted directly (e.g. "Bebas+Neue:wght@400")
  if (input.includes(':')) {
    input = input.split(':')[0].trim();
  }

  return normalizeFamilyText(decodePlus(input));
}

function decodePlus(str) {
  try {
    return decodeURIComponent(String(str).replace(/\+/g, ' '));
  } catch {
    return String(str).replace(/\+/g, ' ');
  }
}

function normalizeFamilyText(str) {
  const collapsed = String(str || '')
    .replace(/\+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!collapsed) return '';

  // Reject characters that cannot appear in a legitimate font family name
  if (/[<>{}\[\];\\]/.test(collapsed)) return '';

  // If the user typed all lowercase (e.g. "bebas neue"), title-case words cleanly.
  // If the user supplied intentional mixed case (e.g. "DynaPuff", "JetBrains Mono", "IBM Plex Sans"), preserve it!
  if (collapsed === collapsed.toLowerCase()) {
    return collapsed
      .split(' ')
      .map(w => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
      .join(' ');
  }

  return collapsed;
}

// =============================================================================
// CUSTOM GOOGLE FONTS STORAGE
// =============================================================================

/**
 * Retrieve all user-installed custom Google Fonts from localStorage.
 * @returns {Array<object>}
 */
export function getCustomGoogleFonts() {
  const list = getJSON(STORAGE_KEY, []);
  if (!Array.isArray(list)) return [];
  return list.filter(f => f && typeof f.family === 'string' && f.family.trim().length > 0);
}

/**
 * Remove a user-installed custom Google Font by family name.
 * @param {string} family
 * @returns {boolean} true if removed
 */
export function removeCustomGoogleFont(family) {
  const target = extractPrimaryFontFamily(family).toLowerCase();
  if (!target) return false;
  const list = getCustomGoogleFonts();
  const next = list.filter(f => f.family.toLowerCase() !== target);
  if (next.length === list.length) return false;
  setJSON(STORAGE_KEY, next);
  return true;
}

/**
 * Return all built-in + custom fonts as a flat array.
 * @returns {Array<object>}
 */
export function getAllFonts() {
  return [
    ...CURATED_TITLE_FONTS,
    ...EXISTING_GOOGLE_FONTS,
    ...getCustomGoogleFonts(),
    ...SYSTEM_FONTS,
  ];
}

/**
 * Find any font definition (built-in or custom) by family name or CSS font-family value.
 * @param {string} familyOrCss
 * @returns {object|null}
 */
export function findFontByFamily(familyOrCss) {
  const key = extractPrimaryFontFamily(familyOrCss).toLowerCase();
  if (!key) return null;

  for (const font of CURATED_TITLE_FONTS) {
    if (font.family.toLowerCase() === key) return font;
  }
  for (const font of EXISTING_GOOGLE_FONTS) {
    if (font.family.toLowerCase() === key) return font;
  }
  for (const font of getCustomGoogleFonts()) {
    if (font.family.toLowerCase() === key) return font;
  }
  for (const font of SYSTEM_FONTS) {
    if (font.family.toLowerCase() === key) return font;
  }
  return null;
}

/**
 * Return fonts grouped into FONT_CATEGORIES order (skipping empty categories unless includeEmpty).
 * @param {{ includeEmpty?: boolean }} [options]
 * @returns {Array<{ category: string, fonts: Array<object> }>}
 */
export function getFontsByCategory(options = {}) {
  const { includeEmpty = false } = options;
  const buckets = new Map(FONT_CATEGORIES.map(c => [c, []]));

  const addToBucket = (font, forcedCategory = null) => {
    const cat = forcedCategory || font.category || 'Clean Sans';
    if (!buckets.has(cat)) buckets.set(cat, []);
    const list = buckets.get(cat);
    if (!list.some(f => f.family.toLowerCase() === font.family.toLowerCase())) {
      list.push(font);
    }
  };

  for (const f of CURATED_TITLE_FONTS) addToBucket(f);
  for (const f of EXISTING_GOOGLE_FONTS) addToBucket(f);
  for (const f of getCustomGoogleFonts()) addToBucket(f, 'My Google Fonts');
  for (const f of SYSTEM_FONTS) addToBucket(f);

  const result = [];
  for (const category of FONT_CATEGORIES) {
    const fonts = buckets.get(category) || [];
    if (includeEmpty || fonts.length > 0) {
      result.push({ category, fonts });
    }
  }
  return result;
}

// =============================================================================
// CSS2 PARSING, STYLESHEET INJECTION & FONT LOADING
// =============================================================================

/**
 * Parse returned Google Fonts CSS2 stylesheet text to extract canonical family name,
 * available numeric weights, and available styles ('normal' | 'italic').
 *
 * @param {string} cssText
 * @param {string} fallbackFamily
 * @returns {{ family: string, weights: number[], styles: string[], hasItalic: boolean }}
 */
export function parseGoogleCss2Metadata(cssText, fallbackFamily) {
  let canonicalFamily = fallbackFamily;
  const familyMatch = cssText.match(/font-family:\s*['"]([^'"]+)['"]/i);
  if (familyMatch && familyMatch[1]) {
    canonicalFamily = familyMatch[1].trim();
  }

  const STANDARD_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];
  const weightSet = new Set();
  const styleSet = new Set();

  const weightRegex = /font-weight:\s*(\d+)(?:\s+(\d+))?\s*;/gi;
  let wm;
  while ((wm = weightRegex.exec(cssText)) !== null) {
    const minW = parseInt(wm[1], 10);
    const maxW = wm[2] ? parseInt(wm[2], 10) : minW;
    if (minW === maxW) {
      weightSet.add(minW);
    } else {
      for (const w of STANDARD_WEIGHTS) {
        if (w >= minW && w <= maxW) weightSet.add(w);
      }
    }
  }

  const styleRegex = /font-style:\s*(normal|italic|oblique)\s*;/gi;
  let sm;
  while ((sm = styleRegex.exec(cssText)) !== null) {
    styleSet.add(sm[1].toLowerCase() === 'oblique' ? 'italic' : sm[1].toLowerCase());
  }

  const weights = weightSet.size > 0 ? [...weightSet].sort((a, b) => a - b) : [400];
  const styles = styleSet.size > 0 ? [...styleSet] : ['normal'];

  return {
    family: canonicalFamily,
    weights,
    styles,
    hasItalic: styles.includes('italic'),
  };
}

/**
 * Inject a Google Fonts <link rel="stylesheet"> idempotently into document.head.
 * Safe no-op in non-DOM environments.
 * @param {string} href
 * @param {string} [familyTag]
 * @returns {boolean}
 */
function injectStylesheetLink(href, familyTag = '') {
  if (typeof document === 'undefined' || !document.head) return false;
  if (_injectedUrls.has(href)) return true;

  // Check if an identical link already exists in the DOM
  const existing = document.head.querySelector(`link[rel="stylesheet"][href="${CSS.escape ? href.replace(/"/g, '\\"') : href}"]`);
  if (existing) {
    _injectedUrls.add(href);
    return true;
  }

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  if (familyTag) link.dataset.gfontFamily = familyTag;
  document.head.appendChild(link);
  _injectedUrls.add(href);
  return true;
}

/**
 * Await document.fonts.load(...) with an offline-safe timeout.
 * @param {string} family
 * @param {{ weight?: number, style?: string, size?: number, timeoutMs?: number }} [options]
 * @returns {Promise<boolean>}
 */
async function awaitDocumentFontLoad(family, { weight = 400, style = 'normal', size = 24, timeoutMs = 2500 } = {}) {
  if (typeof document === 'undefined' || !document.fonts || typeof document.fonts.load !== 'function') {
    return false;
  }

  const fontDesc = `${style} ${weight} ${size}px "${family}"`;
  try {
    if (typeof document.fonts.check === 'function' && document.fonts.check(fontDesc)) {
      return true;
    }
  } catch {
    // ignore check syntax errors
  }

  let timerId = null;
  try {
    const loadPromise = document.fonts.load(fontDesc).then(faces => Array.isArray(faces) && faces.length > 0);
    const timeoutPromise = new Promise(resolve => {
      timerId = setTimeout(() => resolve(false), timeoutMs);
    });
    return await Promise.race([loadPromise, timeoutPromise]);
  } catch {
    return false;
  } finally {
    if (timerId !== null) clearTimeout(timerId);
  }
}

/**
 * Validate a user-supplied Google Font name or Google Fonts URL live against
 * https://fonts.googleapis.com/css2, parse actual weights & styles, inject the
 * stylesheet, wait for the font to load, and persist it into localStorage.
 *
 * @param {string} rawInput
 * @param {{ timeoutMs?: number, fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<{ ok: boolean, font: object|null, alreadyInstalled?: boolean, error: string|null }>}
 */
export async function validateAndInstallGoogleFont(rawInput, options = {}) {
  const { timeoutMs = 3500, fetchImpl = typeof fetch === 'function' ? fetch : null } = options;

  const parsedFamily = parseGoogleFontInput(rawInput);
  if (!parsedFamily) {
    return {
      ok: false,
      font: null,
      error: 'Enter a Google Font name (e.g. "Rubik Bubbles") or paste a Google Fonts URL.',
    };
  }

  // Check if already in built-in catalog or custom list
  const existing = findFontByFamily(parsedFamily);
  if (existing) {
    await ensureFontLoaded(existing.family, {
      weight: existing.defaultWeight || 400,
      timeoutMs,
    });
    return {
      ok: true,
      font: existing,
      alreadyInstalled: true,
      error: null,
    };
  }

  if (!fetchImpl) {
    return {
      ok: false,
      font: null,
      error: 'Network fetch is unavailable in this environment.',
    };
  }

  const encoded = encodeCss2Family(parsedFamily);
  // Use discrete axis tuples instead of range syntax (e.g. 400..900):
  // Google Fonts CSS2 rejects range syntax with HTTP 400 (without ACAO headers,
  // which surfaces as a CORS TypeError in browser fetch) for static fonts like
  // "Cherry Bomb One" and for variable fonts whose axis bounds are narrower than
  // 400..900 (like "Space Grotesk" or "Caveat"). Discrete tuple lists return
  // HTTP 200 with ACAO:* and only the weights/styles the font actually supports.
  const ALL_DISCRETE_ITAL_WGHT =
    'ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900';
  const ALL_DISCRETE_WGHT = 'wght@100;200;300;400;500;600;700;800;900';
  const cascadeSpecs = [
    `${encoded}:${ALL_DISCRETE_ITAL_WGHT}`,
    `${encoded}:${ALL_DISCRETE_WGHT}`,
    `${encoded}`,
  ];

  let matchedSpec = null;
  let matchedUrl = null;
  let matchedCss = null;
  let serverError = false;
  let timedOut = false;
  let sawHttpNotFound = false;
  let sawFetchError = false;

  const fetchWithTimeout = async (url, fetchOptions = {}, limitMs = Math.max(timeoutMs, 4000)) => {
    let controller = null;
    let abortTimer = null;
    try {
      if (typeof AbortController !== 'undefined') {
        controller = new AbortController();
        abortTimer = setTimeout(() => controller.abort(), limitMs);
      }
      return await fetchImpl(url, {
        method: 'GET',
        ...fetchOptions,
        ...(controller ? { signal: controller.signal } : {}),
      });
    } finally {
      if (abortTimer !== null) clearTimeout(abortTimer);
    }
  };

  for (const spec of cascadeSpecs) {
    const url = buildCss2Url(spec);
    try {
      const res = await fetchWithTimeout(url);
      if (res.ok) {
        const cssText = await res.text();
        if (cssText && /@font-face/i.test(cssText)) {
          matchedSpec = spec;
          matchedUrl = url;
          matchedCss = cssText;
          break;
        }
      } else if (res.status >= 500) {
        serverError = true;
      } else if (res.status === 400 || res.status === 404) {
        sawHttpNotFound = true;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        timedOut = true;
        break;
      }
      // In browsers, Google Fonts omits Access-Control-Allow-Origin on HTTP 400,
      // so both CORS-blocked 400s and offline failures throw TypeError. Keep trying
      // simpler fallback specs instead of bailing out on the first failure.
      sawFetchError = true;
    }
  }

  if (!matchedCss || !matchedUrl) {
    let networkError = serverError || timedOut;

    // If every spec threw a fetch error (and we never got a readable 400/404),
    // distinguish a CORS-blocked 400 (unknown font) from genuinely being offline
    // by probing a guaranteed-200 Google Fonts CSS2 URL with ACAO:*.
    if (!networkError && sawFetchError && !sawHttpNotFound) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        networkError = true;
      } else {
        try {
          const probeRes = await fetchWithTimeout(
            `${GOOGLE_CSS2_BASE}?family=Inter&text=a`,
            { cache: 'no-store' },
            Math.min(Math.max(timeoutMs, 2500), 4000)
          );
          if (!probeRes.ok && probeRes.status >= 500) {
            networkError = true;
          }
          // If probeRes.ok (or even a readable 4xx), Google Fonts is reachable,
          // so the requested font was simply not found.
        } catch {
          networkError = true;
        }
      }
    }

    return {
      ok: false,
      font: null,
      error: networkError
        ? `Could not reach Google Fonts right now. Check your internet connection and try again.`
        : `Font "${parsedFamily}" was not found on Google Fonts. Check the spelling or paste its fonts.google.com link.`,
    };
  }

  const parsedMeta = parseGoogleCss2Metadata(matchedCss, parsedFamily);
  const defaultWeight = parsedMeta.weights.includes(700)
    ? 700
    : parsedMeta.weights.includes(600)
      ? 600
      : parsedMeta.weights.includes(400)
        ? 400
        : parsedMeta.weights[0];
  const defaultStyle = parsedMeta.styles.includes('normal')
    ? 'normal'
    : (parsedMeta.styles[0] || 'normal');

  const fontRecord = {
    family: parsedMeta.family,
    category: 'My Google Fonts',
    vibe: 'Custom Google Font',
    sampleLabel: parsedMeta.family,
    css2Family: matchedSpec,
    css2Url: matchedUrl,
    weights: parsedMeta.weights,
    styles: parsedMeta.styles,
    hasItalic: parsedMeta.hasItalic,
    defaultWeight,
    uppercaseOnly: false,
    cssValue: formatCssFontValue(parsedMeta.family),
    source: 'google-custom',
    addedAt: new Date().toISOString(),
  };

  // Inject stylesheet & wait for face to load (offline/timeout safe)
  injectStylesheetLink(matchedUrl, fontRecord.family);
  _injectedFamilies.add(fontRecord.family.toLowerCase());
  await awaitDocumentFontLoad(fontRecord.family, {
    weight: defaultWeight,
    style: defaultStyle,
    size: 24,
    timeoutMs,
  });

  // Persist into localStorage (deduplicated by case-insensitive family)
  const existingCustom = getCustomGoogleFonts();
  const filtered = existingCustom.filter(
    f => f.family.toLowerCase() !== fontRecord.family.toLowerCase()
  );
  filtered.unshift(fontRecord);
  setJSON(STORAGE_KEY, filtered);

  return {
    ok: true,
    font: fontRecord,
    alreadyInstalled: false,
    error: null,
  };
}

/**
 * Batch-inject stylesheets for the curated title fonts (excluding dedicatedLink fonts
 * like Dela Gothic One, which load in their own <link> on demand) and any user-saved
 * custom Google Fonts so the font picker previews render quickly without blocking
 * initial page load.
 */
export function preloadCuratedPreviewFonts() {
  if (!_curatedBatchInjected) {
    _curatedBatchInjected = true;

    const batchable = CURATED_TITLE_FONTS.filter(f => !f.dedicatedLink);
    // Split into 2 tidy requests of ~11-12 families so URLs stay short and cacheable
    const chunkSize = 12;
    for (let i = 0; i < batchable.length; i += chunkSize) {
      const chunk = batchable.slice(i, i + chunkSize);
      const params = chunk.map(f => `family=${f.css2Family}`).join('&');
      const url = `${GOOGLE_CSS2_BASE}?${params}&display=swap`;
      injectStylesheetLink(url, `curated-batch-${i / chunkSize}`);
      for (const f of chunk) {
        _injectedFamilies.add(f.family.toLowerCase());
      }
    }
  }

  // Also inject stylesheets for saved custom Google Fonts individually so
  // "My Google Fonts" previews render in their real typeface after page reload.
  for (const custom of getCustomGoogleFonts()) {
    const key = custom.family.toLowerCase();
    if (_injectedFamilies.has(key)) continue;
    const url = custom.css2Url || buildCss2Url(custom.css2Family || encodeCss2Family(custom.family));
    injectStylesheetLink(url, custom.family);
    _injectedFamilies.add(key);
  }
}

/**
 * Ensure a font's Google Fonts stylesheet is injected (lazy-loading curated title
 * fonts and dedicatedLink fonts like Dela Gothic One cleanly on demand) and await
 * `document.fonts.load(...)` with an offline-safe timeout so canvas rendering and
 * thermal printing never silently fall back to Arial.
 *
 * @param {string} family - Display family name OR CSS font-family stack (e.g. "'Bebas Neue', sans-serif")
 * @param {{ weight?: number, style?: string, size?: number, timeoutMs?: number }} [options]
 * @returns {Promise<{ loaded: boolean, family: string, source: string }>}
 */
export async function ensureFontLoaded(family, options = {}) {
  const {
    weight = 400,
    style = 'normal',
    size = 24,
    timeoutMs = 2500,
  } = options;

  const cleanFamily = extractPrimaryFontFamily(family);
  if (!cleanFamily) {
    return { loaded: false, family: '', source: 'none' };
  }

  const key = cleanFamily.toLowerCase();
  const known = findFontByFamily(cleanFamily);

  // System fonts need no network fetch
  if (known && known.source === 'system') {
    return { loaded: true, family: known.family, source: 'system' };
  }

  // Generic CSS fallback families need no network fetch
  if (['sans-serif', 'serif', 'monospace', 'cursive', 'fantasy', 'system-ui'].includes(key)) {
    return { loaded: true, family: cleanFamily, source: 'system' };
  }

  // Inject stylesheet if not already injected
  if (!_injectedFamilies.has(key)) {
    if (known && (known.css2Url || known.css2Family)) {
      const url = known.css2Url || buildCss2Url(known.css2Family);
      injectStylesheetLink(url, known.family);
      _injectedFamilies.add(key);
    } else {
      // Unknown font from an imported/shared label — attempt best-effort CSS2 stylesheet
      const url = buildCss2Url(encodeCss2Family(cleanFamily));
      injectStylesheetLink(url, cleanFamily);
      _injectedFamilies.add(key);
    }
  }

  const targetFamily = known ? known.family : cleanFamily;
  const targetWeight =
    known && Array.isArray(known.weights) && known.weights.length > 0 && !known.weights.includes(weight)
      ? (known.defaultWeight || known.weights[0])
      : weight;

  const loaded = await awaitDocumentFontLoad(targetFamily, {
    weight: targetWeight,
    style,
    size,
    timeoutMs,
  });

  return {
    loaded,
    family: targetFamily,
    source: known ? known.source : 'google-ondemand',
  };
}

/**
 * Ensure all fonts referenced by text elements in a label are loaded before
 * rendering thumbnails, opening saved labels from history, or printing.
 *
 * @param {Array<object>} elements
 * @param {number} [timeoutMs=3000]
 * @returns {Promise<Array<{ loaded: boolean, family: string, source: string }>>}
 */
export async function ensureAllElementFontsLoaded(elements, timeoutMs = 3000) {
  if (!Array.isArray(elements) || elements.length === 0) return [];

  const uniqueSpecs = new Map();
  for (const el of elements) {
    if (!el || el.type !== 'text' || !el.fontFamily) continue;
    const clean = extractPrimaryFontFamily(el.fontFamily);
    if (!clean) continue;
    const weight = Number(el.fontWeight) || 400;
    const style = el.fontStyle === 'italic' ? 'italic' : 'normal';
    const key = `${clean.toLowerCase()}|${weight}|${style}`;
    if (!uniqueSpecs.has(key)) {
      uniqueSpecs.set(key, { family: clean, weight, style });
    }
  }

  if (uniqueSpecs.size === 0) return [];

  return Promise.all(
    [...uniqueSpecs.values()].map(spec =>
      ensureFontLoaded(spec.family, {
        weight: spec.weight,
        style: spec.style,
        timeoutMs,
      })
    )
  );
}
