#!/usr/bin/env node
/**
 * Generate emoji-pack.js from OpenMoji's black/outline SVGs.
 *
 * Reads SVG files and metadata from the installed openmoji package, extracts
 * SVG inner content, and generates a self-contained ES module following the
 * same patterns as generate-icon-pack.js.
 *
 * Usage: node scripts/generate-emoji-pack.js
 */

import { readFileSync, existsSync, writeFileSync } from 'fs';
import { join } from 'path';

const OPENMOJI_BASE = 'node_modules/openmoji';
const METADATA_FILE = join(OPENMOJI_BASE, 'data', 'openmoji.json');
const SVG_DIR = join(OPENMOJI_BASE, 'black', 'svg');
const OUTPUT_FILE = 'src/web/emoji-pack.js';

// ---------------------------------------------------------------------------
// Load metadata
// ---------------------------------------------------------------------------
if (!existsSync(METADATA_FILE)) {
  console.error(`Error: ${METADATA_FILE} not found. Run "npm install openmoji" first.`);
  process.exit(1);
}

const metadata = JSON.parse(readFileSync(METADATA_FILE, 'utf8'));
console.log(`Loaded ${metadata.length} metadata entries`);

// ---------------------------------------------------------------------------
// Helper: extract inner SVG content (everything between <svg ...> and </svg>)
// ---------------------------------------------------------------------------
function extractSvgContent(svgString) {
  // Remove the outer <svg> wrapper, keeping only inner content
  const openTagEnd = svgString.indexOf('>');
  if (openTagEnd === -1) return '';
  const closeTagStart = svgString.lastIndexOf('</svg>');
  if (closeTagStart === -1) return '';

  let inner = svgString.slice(openTagEnd + 1, closeTagStart);

  // Normalize whitespace: collapse multi-line into a single line, trim
  inner = inner.replace(/\s+/g, ' ').trim();

  return inner;
}

// ---------------------------------------------------------------------------
// Helper: convert group name to a valid JS constant name
// ---------------------------------------------------------------------------
function groupToVarName(group) {
  return group
    .replace(/[^a-zA-Z0-9]/g, '_')
    .toUpperCase()
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

// ---------------------------------------------------------------------------
// Helper: convert group slug to display name
// (e.g. "smileys-emotion" -> "Smileys & Emotion")
// ---------------------------------------------------------------------------
function groupToDisplayName(group) {
  return group
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .replace(/ And /g, ' & ');
}

// ---------------------------------------------------------------------------
// Process all emojis
// ---------------------------------------------------------------------------
const categoryData = {};
let totalEmojis = 0;
let skippedNoSvg = 0;
let skippedEmptyContent = 0;

for (const entry of metadata) {
  const hexcode = entry.hexcode;
  const svgFile = join(SVG_DIR, `${hexcode}.svg`);

  if (!existsSync(svgFile)) {
    skippedNoSvg++;
    continue;
  }

  const svgContent = readFileSync(svgFile, 'utf8');
  const innerContent = extractSvgContent(svgContent);

  if (!innerContent) {
    skippedEmptyContent++;
    continue;
  }

  // Build tags from annotation + tags + openmoji_tags
  const tags = new Set();
  if (entry.tags) {
    entry.tags.split(',').map(t => t.trim()).filter(Boolean).forEach(t => tags.add(t));
  }
  if (entry.openmoji_tags) {
    entry.openmoji_tags.split(',').map(t => t.trim()).filter(Boolean).forEach(t => tags.add(t));
  }

  const group = entry.group || 'extras-openmoji';
  const displayName = groupToDisplayName(group);

  const emoji = {
    name: entry.annotation || hexcode,
    hexcode: hexcode,
    emoji: entry.emoji || '',
    tags: [...tags],
    svgContent: innerContent,
    subgroup: entry.subgroups || '',
  };

  if (!categoryData[displayName]) {
    categoryData[displayName] = [];
  }
  categoryData[displayName].push(emoji);
  totalEmojis++;
}

console.log(`Processed ${totalEmojis} emojis across ${Object.keys(categoryData).length} categories`);
if (skippedNoSvg > 0) console.log(`  Skipped ${skippedNoSvg} entries (no SVG file found)`);
if (skippedEmptyContent > 0) console.log(`  Skipped ${skippedEmptyContent} entries (empty SVG content)`);

// ---------------------------------------------------------------------------
// Generate the output JS module
// ---------------------------------------------------------------------------
let output = `/**
 * Emoji Pack for Label Designer
 *
 * Generated from OpenMoji (CC BY-SA 4.0) — https://openmoji.org/
 * ${totalEmojis} SVG emojis across ${Object.keys(categoryData).length} categories.
 * Emojis use viewBox="0 0 72 72".
 *
 * AUTO-GENERATED — do not edit manually.
 * Regenerate with: node scripts/generate-emoji-pack.js
 */

// =============================================================================
// EMOJI DATA BY CATEGORY
// =============================================================================

`;

// Write each category as a const
for (const [category, emojis] of Object.entries(categoryData)) {
  const varName = groupToVarName(category);
  output += `const ${varName} = [\n`;
  for (const emoji of emojis) {
    const tagsStr = emoji.tags.map(t => JSON.stringify(t)).join(', ');
    output += `  {\n`;
    output += `    name: ${JSON.stringify(emoji.name)},\n`;
    output += `    hexcode: ${JSON.stringify(emoji.hexcode)},\n`;
    output += `    emoji: ${JSON.stringify(emoji.emoji)},\n`;
    output += `    tags: [${tagsStr}],\n`;
    output += `    subgroup: ${JSON.stringify(emoji.subgroup)},\n`;
    output += `    svgContent: ${JSON.stringify(emoji.svgContent)},\n`;
    output += `  },\n`;
  }
  output += `];\n\n`;
}

// Write the CATEGORY_MAP
output += `// =============================================================================\n`;
output += `// CATEGORY REGISTRY\n`;
output += `// =============================================================================\n\n`;
output += `const CATEGORY_MAP = {\n`;
for (const category of Object.keys(categoryData)) {
  const varName = groupToVarName(category);
  output += `  ${JSON.stringify(category)}: ${varName},\n`;
}
output += `};\n\n`;

// Build EMOJI_LIBRARY
output += `export const EMOJI_LIBRARY = {};\n`;
output += `for (const [category, emojis] of Object.entries(CATEGORY_MAP)) {\n`;
output += `  EMOJI_LIBRARY[category] = emojis.map(emoji => ({\n`;
output += `    ...emoji,\n`;
output += `    category,\n`;
output += `  }));\n`;
output += `}\n\n`;

// Write the public API
output += `// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Get a flat array of all emojis across all categories.
 * @returns {Array<{name: string, hexcode: string, emoji: string, category: string, subgroup: string, tags: string[], svgContent: string}>}
 */
export function getAllEmojis() {
  const result = [];
  for (const emojis of Object.values(EMOJI_LIBRARY)) {
    result.push(...emojis);
  }
  return result;
}

/**
 * Get all emojis in a specific category.
 * @param {string} category - Category name (e.g., "Smileys & Emotion")
 * @returns {Array<{name: string, hexcode: string, emoji: string, category: string, subgroup: string, tags: string[], svgContent: string}>}
 */
export function getEmojisByCategory(category) {
  return EMOJI_LIBRARY[category] || [];
}

/**
 * Get a list of all category names.
 * @returns {string[]}
 */
export function getEmojiCategories() {
  return Object.keys(EMOJI_LIBRARY);
}

/**
 * Search emojis by name, tags, or category.
 * @param {string} query - Search query (case-insensitive)
 * @returns {Array<{name: string, hexcode: string, emoji: string, category: string, subgroup: string, tags: string[], svgContent: string}>}
 */
export function searchEmojis(query) {
  if (!query || typeof query !== 'string') return [];
  const q = query.toLowerCase().trim();
  if (!q) return [];

  return getAllEmojis().filter(emoji => {
    if (emoji.name.toLowerCase().includes(q)) return true;
    if (emoji.tags.some(tag => tag.toLowerCase().includes(q))) return true;
    if (emoji.category.toLowerCase().includes(q)) return true;
    if (emoji.subgroup.toLowerCase().includes(q)) return true;
    return false;
  });
}

/**
 * Generate a complete SVG string from emoji data.
 * @param {Object} emoji - Emoji object with svgContent
 * @param {number} [size=72] - Width and height of the SVG
 * @param {string} [color='#000000'] - Stroke/fill color (applied via CSS)
 * @returns {string} Complete SVG markup
 */
export function getEmojiSvg(emoji, size = 72, color = '#000000') {
  if (!emoji || !emoji.svgContent) return '';

  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 72 72">' + emoji.svgContent + '</svg>';
}
`;

writeFileSync(OUTPUT_FILE, output, 'utf8');
const fileSizeKB = (Buffer.byteLength(output) / 1024).toFixed(1);
const fileSizeMB = (Buffer.byteLength(output) / (1024 * 1024)).toFixed(2);
console.log(`Written to ${OUTPUT_FILE} (${fileSizeKB} KB / ${fileSizeMB} MB)`);
console.log(`\nCategory breakdown:`);
for (const [cat, emojis] of Object.entries(categoryData)) {
  console.log(`  ${cat}: ${emojis.length}`);
}
