#!/usr/bin/env node
/**
 * Generate icon-pack.js from @tabler/icons package.
 *
 * Reads SVG files from the installed Tabler Icons package, extracts path data
 * for both outline and filled variants, and generates a self-contained ES module.
 *
 * Usage: node scripts/generate-icon-pack.js
 */

import { readFileSync, readdirSync, existsSync, writeFileSync } from 'fs';
import { join, basename } from 'path';

const ICONS_BASE = 'node_modules/@tabler/icons';
const CATEGORIES_DIR = join(ICONS_BASE, 'categories', 'outline');
const FILLED_DIR = join(ICONS_BASE, 'icons', 'filled');
const OUTPUT_FILE = 'src/web/icon-pack.js';

// Categories to include (excluding Brand/logos, Letters, Numbers, Currencies, Gender, Database)
const INCLUDED_CATEGORIES = [
  'Animals', 'Arrows', 'Badges', 'Buildings', 'Charts', 'Communication',
  'Computers', 'Design', 'Devices', 'Document', 'E-commerce', 'Electrical',
  'Extensions', 'Food', 'Games', 'Health', 'Laundry', 'Map', 'Math',
  'Media', 'Mood', 'Nature', 'Photography', 'Shapes', 'Sport', 'System',
  'Text', 'Vehicles', 'Weather',
];

// Load tags and styles from icons.json
const iconsJson = JSON.parse(readFileSync(join(ICONS_BASE, 'icons.json'), 'utf8'));

function extractPaths(svgContent) {
  const paths = [];
  const matches = svgContent.matchAll(/<path\s[^>]*d="([^"]+)"[^>]*/g);
  for (const match of matches) {
    if (match[1] === 'M0 0h24v24H0z') continue;
    paths.push(match[1]);
  }
  return paths;
}

function getTagsForIcon(iconName) {
  const entry = iconsJson[iconName];
  if (!entry || !entry.tags) return [];
  return entry.tags.map(t => String(t));
}

function hasFilledVariant(iconName) {
  const entry = iconsJson[iconName];
  return entry && entry.styles && entry.styles.filled;
}

function getFilledPaths(iconName) {
  const filledFile = join(FILLED_DIR, `${iconName}.svg`);
  if (!existsSync(filledFile)) return null;
  const svgContent = readFileSync(filledFile, 'utf8');
  const paths = extractPaths(svgContent);
  return paths.length > 0 ? paths : null;
}

// Process all categories
const categoryData = {};
let totalIcons = 0;
let filledCount = 0;
const seenNames = new Set();

for (const category of INCLUDED_CATEGORIES) {
  const catDir = join(CATEGORIES_DIR, category);
  let files;
  try {
    files = readdirSync(catDir).filter(f => f.endsWith('.svg')).sort();
  } catch (e) {
    console.warn(`Warning: Category "${category}" not found, skipping`);
    continue;
  }

  const icons = [];
  for (const file of files) {
    const name = basename(file, '.svg');
    if (seenNames.has(name)) continue;
    seenNames.add(name);

    const svgContent = readFileSync(join(catDir, file), 'utf8');
    const paths = extractPaths(svgContent);
    if (paths.length === 0) continue;

    const tags = getTagsForIcon(name);
    const icon = { name, tags, paths };

    // Check for filled variant
    if (hasFilledVariant(name)) {
      const fp = getFilledPaths(name);
      if (fp) {
        icon.filledPaths = fp;
        filledCount++;
      }
    }

    icons.push(icon);
  }

  if (icons.length > 0) {
    categoryData[category] = icons;
    totalIcons += icons.length;
  }
}

console.log(`Processed ${totalIcons} icons (${filledCount} with filled variants) across ${Object.keys(categoryData).length} categories`);

// Generate the output JS module
let output = `/**
 * Icon Pack for Label Designer
 *
 * Generated from @tabler/icons (MIT License) — https://tabler.io/icons
 * ${totalIcons} SVG icons across ${Object.keys(categoryData).length} categories.
 * ${filledCount} icons include filled variants alongside outline.
 * Icons use viewBox="0 0 24 24".
 *
 * AUTO-GENERATED — do not edit manually.
 * Regenerate with: node scripts/generate-icon-pack.js
 */

// =============================================================================
// ICON DATA BY CATEGORY
// =============================================================================

`;

// Write each category as a const
for (const [category, icons] of Object.entries(categoryData)) {
  const varName = category.replace(/[^a-zA-Z]/g, '_').toUpperCase();
  output += `const ${varName} = [\n`;
  for (const icon of icons) {
    const tagsStr = icon.tags.map(t => JSON.stringify(t)).join(', ');
    const pathsStr = icon.paths.map(p => `    ${JSON.stringify(p)}`).join(',\n');
    output += `  {\n`;
    output += `    name: ${JSON.stringify(icon.name)},\n`;
    output += `    tags: [${tagsStr}],\n`;
    output += `    paths: [\n${pathsStr},\n    ],\n`;
    if (icon.filledPaths) {
      const filledStr = icon.filledPaths.map(p => `    ${JSON.stringify(p)}`).join(',\n');
      output += `    filledPaths: [\n${filledStr},\n    ],\n`;
    }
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
  const varName = category.replace(/[^a-zA-Z]/g, '_').toUpperCase();
  output += `  ${JSON.stringify(category)}: ${varName},\n`;
}
output += `};\n\n`;

// Build ICON_LIBRARY
output += `export const ICON_LIBRARY = {};\n`;
output += `for (const [category, icons] of Object.entries(CATEGORY_MAP)) {\n`;
output += `  ICON_LIBRARY[category] = icons.map(icon => ({\n`;
output += `    ...icon,\n`;
output += `    category,\n`;
output += `  }));\n`;
output += `}\n\n`;

// Write the public API
output += `// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Get a flat array of all icons across all categories.
 * @returns {Array<{name: string, category: string, tags: string[], paths: string[], filledPaths?: string[]}>}
 */
export function getAllIcons() {
  const result = [];
  for (const icons of Object.values(ICON_LIBRARY)) {
    result.push(...icons);
  }
  return result;
}

/**
 * Get all icons in a specific category.
 * @param {string} category - Category name (e.g., "Arrows")
 * @returns {Array<{name: string, category: string, tags: string[], paths: string[], filledPaths?: string[]}>}
 */
export function getIconsByCategory(category) {
  return ICON_LIBRARY[category] || [];
}

/**
 * Get a list of all category names.
 * @returns {string[]}
 */
export function getCategories() {
  return Object.keys(ICON_LIBRARY);
}

/**
 * Search icons by name or tags.
 * @param {string} query - Search query (case-insensitive)
 * @returns {Array<{name: string, category: string, tags: string[], paths: string[], filledPaths?: string[]}>}
 */
export function searchIcons(query) {
  if (!query || typeof query !== 'string') return [];
  const q = query.toLowerCase().trim();
  if (!q) return [];

  return getAllIcons().filter(icon => {
    if (icon.name.toLowerCase().includes(q)) return true;
    if (icon.tags.some(tag => tag.toLowerCase().includes(q))) return true;
    if (icon.category.toLowerCase().includes(q)) return true;
    return false;
  });
}

/**
 * Check if an icon has a filled variant.
 * @param {Object} icon - Icon object
 * @returns {boolean}
 */
export function hasFilledVariant(icon) {
  return icon && Array.isArray(icon.filledPaths) && icon.filledPaths.length > 0;
}

/**
 * Generate a complete SVG string from icon data.
 * @param {Object} icon - Icon object with paths array
 * @param {number} [size=24] - Width and height of the SVG
 * @param {string} [color='currentColor'] - Stroke color
 * @param {number} [strokeWidth=2] - Stroke width
 * @param {string} [style='outline'] - 'outline' or 'filled'
 * @returns {string} Complete SVG markup
 */
export function getIconSvg(icon, size = 24, color = 'currentColor', strokeWidth = 2, style = 'outline') {
  if (!icon || !icon.paths) return '';

  if (style === 'filled' && icon.filledPaths) {
    const pathElements = icon.filledPaths
      .map(d => '<path d="' + d + '"/>')
      .join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="' + color + '" stroke="none">' + pathElements + '</svg>';
  }

  const pathElements = icon.paths
    .map(d => '<path d="' + d + '"/>')
    .join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="' + strokeWidth + '" stroke-linecap="round" stroke-linejoin="round">' + pathElements + '</svg>';
}
`;

writeFileSync(OUTPUT_FILE, output, 'utf8');
const fileSizeKB = (Buffer.byteLength(output) / 1024).toFixed(1);
console.log(`Written to ${OUTPUT_FILE} (${fileSizeKB} KB)`);
console.log(`\nCategory breakdown:`);
for (const [cat, icons] of Object.entries(categoryData)) {
  const withFilled = icons.filter(i => i.filledPaths).length;
  console.log(`  ${cat}: ${icons.length} (${withFilled} filled)`);
}
