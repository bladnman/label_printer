#!/usr/bin/env node
/**
 * Generate lazy-loaded static sticker packs under src/web/public/stickers/.
 *
 * Generates:
 *   - essentials.json      (~70+ crisp 1-bit thermal stamps, badges, dividers, & quick-picks)
 *   - phosphor.json        (All 1,512 Phosphor icons: regular, bold, filled — MIT)
 *   - fluent-emoji.json    (All ~1,594 Microsoft Fluent Emoji High Contrast SVGs — MIT)
 *   - tabler.json          (All 3,955 Tabler icons: outline + 855 filled — MIT)
 *   - openmoji.json        (Deduplicated ~2,039 monochrome OpenMoji + 2,253 legacy aliases — CC-BY-SA-4.0)
 *   - game-icons.json      (~400 curated hobby/workshop/food/animal/outdoor/music/gaming silhouettes — CC-BY-3.0)
 *   - tech-brands.json     (~150 curated tech/cable/gaming/smart-home/maker brand marks — CC0-1.0)
 *   - health.json          (~100 curated medicine/first-aid/allergy/PPE/family icons — CC0-1.0)
 *   - manifest.json        (Pack registry & metadata)
 *   - search-index.json    (Compact cross-pack search index for instant global search)
 *
 * Usage: npm run generate-stickers
 */

import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { join, basename } from 'path';
import { gzipSync } from 'zlib';
import { icons as phosphorMeta } from '@phosphor-icons/core';

const OUTPUT_DIR = 'src/web/public/stickers';
mkdirSync(OUTPUT_DIR, { recursive: true });

// =============================================================================
// SHARED UTILITIES
// =============================================================================

function titleCase(str) {
  return String(str)
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map(w => {
      if (!w) return '';
      if (w === '&' || w === 'and' || w === 'of' || w === 'with' || w === 'in' || w === 'on' || w === 'to') {
        return w === 'and' ? '&' : w;
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ')
    .replace(/^([a-z])/, (_, c) => c.toUpperCase());
}

function extractInnerSvg(svgString) {
  const openTagEnd = svgString.indexOf('>');
  if (openTagEnd === -1) return '';
  const closeTagStart = svgString.lastIndexOf('</svg>');
  if (closeTagStart === -1) return '';
  return svgString
    .slice(openTagEnd + 1, closeTagStart)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPathDs(svgString, skipFullRect = false) {
  const paths = [];
  const matches = svgString.matchAll(/<path\s[^>]*d="([^"]+)"[^>]*/g);
  for (const m of matches) {
    if (skipFullRect && m[1] === 'M0 0h24v24H0z') continue;
    paths.push(m[1]);
  }
  return paths;
}

function compactTags(tags, name = '', category = '', maxTags = 8) {
  const nameWords = new Set(
    `${name} ${category}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
  );
  const out = [];
  const seen = new Set();
  for (const raw of tags) {
    const t = String(raw || '').trim();
    if (!t || t.startsWith('*') || t.startsWith('dhis2:')) continue;
    const low = t.toLowerCase();
    if (seen.has(low) || nameWords.has(low)) continue;
    seen.add(low);
    out.push(t);
    if (out.length >= maxTags) break;
  }
  return out;
}

function writeJson(filename, data) {
  const filePath = join(OUTPUT_DIR, filename);
  const raw = JSON.stringify(data);
  writeFileSync(filePath, raw, 'utf8');
  const rawBytes = Buffer.byteLength(raw, 'utf8');
  const gzBytes = gzipSync(raw, { level: 9 }).length;
  return { filePath, rawBytes, gzBytes };
}

function fmtKB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

// =============================================================================
// 1. PHOSPHOR ICONS (1,512 icons: regular, bold, filled)
// =============================================================================

function buildPhosphorPack() {
  const base = 'node_modules/@phosphor-icons/core/assets';
  const items = [];
  const categoriesSet = new Set();

  const catNameMap = {
    'arrows': 'Arrows',
    'brands': 'Brands',
    'commerce': 'Commerce',
    'communication': 'Communication',
    'design': 'Design',
    'education': 'Education',
    'games': 'Games & Fun',
    'health & wellness': 'Health & Wellness',
    'maps & travel': 'Maps & Travel',
    'math & finance': 'Math & Finance',
    'media': 'Media',
    'office & editing': 'Office & Editing',
    'people': 'People',
    'security & warnings': 'Security & Warnings',
    'system & devices': 'System & Devices',
    'technology & development': 'Tech & Dev',
    'time': 'Time',
    'weather & nature': 'Weather & Nature',
  };

  for (const meta of phosphorMeta) {
    const id = meta.name;
    const regFile = join(base, 'regular', `${id}.svg`);
    const boldFile = join(base, 'bold', `${id}-bold.svg`);
    const fillFile = join(base, 'fill', `${id}-fill.svg`);
    if (!existsSync(regFile) || !existsSync(boldFile) || !existsSync(fillFile)) continue;

    const regPaths = extractPathDs(readFileSync(regFile, 'utf8'));
    const boldPaths = extractPathDs(readFileSync(boldFile, 'utf8'));
    const fillPaths = extractPathDs(readFileSync(fillFile, 'utf8'));
    if (!boldPaths.length) continue;

    const rawCat = meta.figma_category || (meta.categories && meta.categories[0]) || 'other';
    const category = catNameMap[rawCat] || titleCase(rawCat);
    categoriesSet.add(category);

    const name = titleCase(id);
    const tags = compactTags(meta.tags || [], name, category, 8);

    items.push({
      id,
      name,
      category,
      tags,
      regular: regPaths.length === 1 ? regPaths[0] : regPaths,
      bold: boldPaths.length === 1 ? boldPaths[0] : boldPaths,
      filled: fillPaths.length === 1 ? fillPaths[0] : fillPaths,
    });
  }

  return {
    id: 'phosphor',
    label: 'Phosphor Icons',
    description: 'Clean UI & everyday icons with native optical Bold & 100% Fill weights',
    license: 'MIT',
    licenseUrl: 'https://github.com/phosphor-icons/core/blob/main/LICENSE',
    viewBox: '0 0 256 256',
    renderKind: 'phosphor',
    supportsStrokeWidth: false,
    supportsFill: true,
    weights: ['regular', 'bold', 'filled'],
    defaultWeight: 'bold',
    categories: [...categoriesSet].sort(),
    items,
  };
}

// =============================================================================
// 2. MICROSOFT FLUENT EMOJI HIGH CONTRAST (~1,594 monochrome emojis)
// =============================================================================

function buildFluentEmojiPack() {
  const base = 'node_modules/@iconify-json/fluent-emoji-high-contrast';
  const iconsData = JSON.parse(readFileSync(join(base, 'icons.json'), 'utf8'));
  const metaData = JSON.parse(readFileSync(join(base, 'metadata.json'), 'utf8'));

  const iconToCategory = new Map();
  const orderedCategories = [
    'Smileys & Emotion',
    'People & Body',
    'Animals & Nature',
    'Food & Drink',
    'Objects',
    'Activities',
    'Travel & Places',
    'Symbols',
    'Flags',
  ];

  if (metaData.categories) {
    for (const [cat, iconIds] of Object.entries(metaData.categories)) {
      for (const iconId of iconIds) {
        if (!iconToCategory.has(iconId)) {
          iconToCategory.set(iconId, cat);
        }
      }
    }
  }

  const items = [];
  const usedCats = new Set();

  for (const [id, entry] of Object.entries(iconsData.icons)) {
    if (!entry || !entry.body) continue;
    const category = iconToCategory.get(id) || 'Symbols';
    usedCats.add(category);
    const name = titleCase(id);
    const words = id.split('-').filter(w => w.length > 2);
    const tags = compactTags(words, name, category, 6);

    items.push({
      id,
      name,
      category,
      tags,
      svgContent: entry.body.replace(/\s+/g, ' ').trim(),
    });
  }

  const categories = orderedCategories.filter(c => usedCats.has(c));
  for (const c of usedCats) {
    if (!categories.includes(c)) categories.push(c);
  }

  return {
    id: 'fluent-emoji',
    label: 'Fluent Emoji',
    description: 'Microsoft High-Contrast bold monochrome emojis designed for 1-bit clarity',
    license: 'MIT',
    licenseUrl: 'https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE',
    viewBox: '0 0 32 32',
    renderKind: 'fluent-emoji',
    supportsStrokeWidth: false,
    supportsFill: false,
    weights: ['bold'],
    defaultWeight: 'bold',
    categories,
    items,
  };
}

// =============================================================================
// 3. TABLER ICONS (3,955 icons — 100% backwards-compatible IDs & categories)
// =============================================================================

function buildTablerPack() {
  const base = 'node_modules/@tabler/icons';
  const categoriesDir = join(base, 'categories', 'outline');
  const filledDir = join(base, 'icons', 'filled');
  const iconsJson = JSON.parse(readFileSync(join(base, 'icons.json'), 'utf8'));

  const INCLUDED_CATEGORIES = [
    'Animals', 'Arrows', 'Badges', 'Buildings', 'Charts', 'Communication',
    'Computers', 'Design', 'Devices', 'Document', 'E-commerce', 'Electrical',
    'Extensions', 'Food', 'Games', 'Health', 'Laundry', 'Map', 'Math',
    'Media', 'Mood', 'Nature', 'Photography', 'Shapes', 'Sport', 'System',
    'Text', 'Vehicles', 'Weather',
  ];

  const items = [];
  const seenNames = new Set();
  const categories = [];

  for (const category of INCLUDED_CATEGORIES) {
    const catDir = join(categoriesDir, category);
    if (!existsSync(catDir)) continue;
    const files = readdirSync(catDir).filter(f => f.endsWith('.svg')).sort();
    let countInCat = 0;

    for (const file of files) {
      const name = basename(file, '.svg');
      if (seenNames.has(name)) continue;
      seenNames.add(name);

      const paths = extractPathDs(readFileSync(join(catDir, file), 'utf8'), true);
      if (paths.length === 0) continue;

      const meta = iconsJson[name];
      const rawTags = meta && Array.isArray(meta.tags) ? meta.tags.map(String) : [];
      const tags = compactTags(rawTags, name, category, 8);

      const item = {
        id: name,
        name,
        category,
        tags,
        paths,
      };

      if (meta && meta.styles && meta.styles.filled) {
        const filledFile = join(filledDir, `${name}.svg`);
        if (existsSync(filledFile)) {
          const fp = extractPathDs(readFileSync(filledFile, 'utf8'), true);
          if (fp.length > 0) {
            item.filledPaths = fp;
          }
        }
      }

      items.push(item);
      countInCat++;
    }

    if (countInCat > 0) categories.push(category);
  }

  return {
    id: 'tabler',
    label: 'Tabler Icons',
    description: '3,955 precision stroke icons with adjustable Bold/Heavy stroke weight & filled variants',
    license: 'MIT',
    licenseUrl: 'https://github.com/tabler/tabler-icons/blob/main/LICENSE',
    viewBox: '0 0 24 24',
    renderKind: 'tabler',
    supportsStrokeWidth: true,
    supportsFill: true,
    weights: ['thin', 'regular', 'bold', 'heavy', 'filled'],
    defaultWeight: 'bold',
    categories,
    items,
  };
}

// =============================================================================
// 4. OPENMOJI LINE (Deduplicated 4,292 -> ~2,039 + full alias table)
// =============================================================================

function buildOpenMojiPack() {
  const base = 'node_modules/openmoji';
  const metaFile = join(base, 'data', 'openmoji.json');
  const svgDir = join(base, 'black', 'svg');
  const metadata = JSON.parse(readFileSync(metaFile, 'utf8'));

  const SKIN_TONE_RE = /\b(1F3FB|1F3FC|1F3FD|1F3FE|1F3FF)\b/;
  const SKIN_TAG_RE = /skin tone/i;

  function groupToDisplayName(group) {
    return (group || 'extras-openmoji')
      .split('-')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
      .replace(/ And /g, ' & ');
  }

  // Group all entries with valid SVG by exact normalized inner svgContent
  const groups = new Map();
  let originalOrder = 0;

  for (const entry of metadata) {
    const hexcode = entry.hexcode;
    const svgFile = join(svgDir, `${hexcode}.svg`);
    if (!existsSync(svgFile)) continue;

    const svgContent = extractInnerSvg(readFileSync(svgFile, 'utf8'));
    if (!svgContent) continue;

    if (!groups.has(svgContent)) groups.set(svgContent, []);
    groups.get(svgContent).push({ entry, order: originalOrder++ });
  }

  const items = [];
  const aliases = {};
  const categoriesSet = new Set();

  for (const [svgContent, group] of groups.entries()) {
    // Pick best canonical entry: prefer no skin tone, non-flag-duplicate (or shortest hexcode), then earliest order
    group.sort((a, b) => {
      const aSkin = SKIN_TONE_RE.test(a.entry.hexcode) ? 1 : 0;
      const bSkin = SKIN_TONE_RE.test(b.entry.hexcode) ? 1 : 0;
      if (aSkin !== bSkin) return aSkin - bSkin;

      const aIsCountryFlag = (a.entry.subgroups || '') === 'country-flag' ? 1 : 0;
      const bIsCountryFlag = (b.entry.subgroups || '') === 'country-flag' ? 1 : 0;
      if (aIsCountryFlag !== bIsCountryFlag) return aIsCountryFlag - bIsCountryFlag;

      if (a.entry.hexcode.length !== b.entry.hexcode.length) {
        return a.entry.hexcode.length - b.entry.hexcode.length;
      }
      return a.order - b.order;
    });

    const canonical = group[0].entry;
    const category = groupToDisplayName(canonical.group);
    categoriesSet.add(category);

    // Collect tags from canonical + meaningful non-skin-tone duplicate names/tags
    const rawTags = [];
    if (canonical.tags) {
      rawTags.push(...canonical.tags.split(',').map(t => t.trim()));
    }
    if (canonical.openmoji_tags) {
      rawTags.push(...canonical.openmoji_tags.split(',').map(t => t.trim()));
    }

    for (let i = 1; i < group.length; i++) {
      const dup = group[i].entry;
      aliases[dup.hexcode] = canonical.hexcode;
      // Only fold non-skin-tone duplicate names (e.g. colored hearts, distinct aliases) up to a tidy budget
      if (group.length <= 20 && dup.annotation && !SKIN_TAG_RE.test(dup.annotation)) {
        rawTags.push(dup.annotation);
      }
    }

    const name = canonical.annotation || canonical.hexcode;
    const tags = compactTags(
      rawTags.filter(t => !SKIN_TAG_RE.test(t)),
      name,
      category,
      10
    );

    items.push({
      id: canonical.hexcode,
      hexcode: canonical.hexcode,
      name,
      emoji: canonical.emoji || '',
      category,
      subgroup: canonical.subgroups || '',
      tags,
      svgContent,
    });
  }

  return {
    id: 'openmoji',
    label: 'OpenMoji Line',
    description: '2,039 deduplicated line-art emojis with adjustable Bold/Heavy thermal stroke weight',
    license: 'CC-BY-SA-4.0',
    licenseUrl: 'https://openmoji.org/about/',
    viewBox: '0 0 72 72',
    renderKind: 'openmoji',
    supportsStrokeWidth: true,
    supportsFill: false,
    weights: ['regular', 'bold', 'heavy'],
    defaultWeight: 'bold',
    categories: [...categoriesSet],
    aliases,
    items,
  };
}

// =============================================================================
// 5. GAME ICONS (~400 curated bold everyday/hobby/workshop/food/pet/outdoor/music/gaming)
// =============================================================================

function buildGameIconsPack() {
  const base = 'node_modules/@iconify-json/game-icons';
  const iconsData = JSON.parse(readFileSync(join(base, 'icons.json'), 'utf8'));
  const allNames = Object.keys(iconsData.icons);
  const nameSet = new Set(allNames);

  // Curated category rules: exact picks first + clean pattern picks with gore/obscure exclusions
  const EXCLUDE_RE = /blood|gore|corpse|decapitat|severed|torture|gut|flesh|vomit|slime|ooze|tentacle|demon|devil|hell|satan|cult|necro|zombie|undead|vampire|murder|stab|impale|strangle|hang|noose|guillotine|gibbet|coffin|grave|tomb|casket|gallows|execution|suicide|torture|bleed|wound|scar|scab|pus|boil|wart|parasite|maggot|leech|tick|louse|plague|disease|rot|decay|fester|poison-gas|skull-crack|cracked-skull|broken-bone|ribcage|intestine|brain-freeze|eyeball|disembowel|cannibal|meat-cleaver|chainsaw-massacre|war-axe|battle-axe|barbed|spiked-club|flail|mace|halberd|glaive|morningstar|cat-o-nine|whip|shackle|manacle|pillory|iron-maiden|rack|brand|cauterize|amputat|syringe-blood|skewer|pierced|impalement|behead|assass|sniper|rifle|shotgun|pistol|revolver|grenade|missile|nuke|bomb-explosion|artillery|cannon|tank|torpedo|landmine|molotov|dynamite|c4|machine-gun|ak47|uzi|glock|mp5|bazooka|flamethrower|crosshair|headshot|bullseye-blood|death|dead|dying|kill|slay|slaughter|massacre|genocide|nazi|swastika/;

  const CURATED_CATEGORIES = [
    {
      category: 'Workshop & Tools',
      limit: 70,
      patterns: [
        /^(wrench|hammer|saw|screwdriver|drill|pliers|toolbox|anvil|nails?|bolts?|nuts?|gears?|cogs?|scissors|pocket-knife|swiss-army-knife|measuring-tape|ruler|clamp|paintbrush|paint-roller|paint-bucket|ladder|wire|plug|power-plug|battery|light-bulb|magnet|flashlight|lantern|magnifying-glass|padlock|key|chain|rope|hook|spring|pulley|lever|valve|pipe|faucet|trowel|rake|shovel|spade|hoe|bucket|wheelbarrow|crate|cardboard-box|wooden-crate|barrel|chest|tape|duct-tape|glue|solder|welding|saw-blade|circular-saw|hand-saw|crowbar|chisel|plane|vise|level|caliper|micrometer|multimeter|circuit|microchip|cpu|ram|fuse|switch|socket|outlet|extension-cord|cable|spool|coil|funnel|oil-can|grease|spray|bottle-cap|funnel|scale|balance|weight|thermometer|compass|stopwatch|timer|clock|alarm)/,
        /(wrench|hammer|screwdriver|toolbox|pliers|battery|padlock|flashlight|light-bulb|scissors|gear|cog|saw|drill|ruler|tape|crate|barrel|magnet|anvil|shovel|rake|trowel|wheelbarrow|ladder|paint-roller|paint-brush|microchip|circuit|plug|cable)/,
      ],
    },
    {
      category: 'Kitchen & Food',
      limit: 75,
      patterns: [
        /^(coffee|tea|cup|mug|teapot|kettle|beer|wine|bottle|glass|cocktail|martini|champagne|pizza|hamburger|burger|hot-dog|sandwich|taco|burrito|sushi|ramen|noodles|soup|salad|bread|croissant|baguette|pretzel|donut|cupcake|cake|pie|cookie|biscuit|chocolate|candy|lollipop|ice-cream|popcorn|cheese|egg|fried-eggs|bacon|sausage|steak|meat|drumstick|chicken-leg|fish|shrimp|crab|lobster|apple|banana|cherry|grapes|lemon|lime|orange|peach|pear|pineapple|strawberry|watermelon|avocado|broccoli|carrot|chili-pepper|corn|garlic|mushroom|olive|onion|pepper|pumpkin|tomato|wheat|honey|milk|butter|salt|pepper-shaker|spice|herb|bowl|plate|fork|spoon|knife|cooking-pot|frying-pan|rolling-pin|whisk|ladle|grater|cutting-board|blender|toaster|microwave|fridge|oven|chef|apron|jar|tin-can|milk-carton|juice|soda|water-bottle|thermos|picnic|barbecue|grill)/,
        /(coffee|tea|pizza|burger|cake|cookie|bread|cheese|apple|banana|carrot|mushroom|pepper|honey|milk|soup|salad|sushi|taco|noodle|cupcake|donut|chocolate|candy|ice-cream|popcorn|pretzel|sandwich|bacon|sausage|egg|cherry|grape|lemon|orange|strawberry|watermelon|pineapple|avocado|pumpkin|tomato|garlic|onion|pot|pan|kettle|fork|spoon|mug|teapot|jar|grill|barbecue)/,
      ],
    },
    {
      category: 'Pets & Animals',
      limit: 75,
      patterns: [
        /^(cat|dog|paw|paw-print|dog-bowl|dog-house|bone|bird|owl|duck|chicken|rooster|hen|eagle|falcon|hawk|hawk|crow|raven|parrot|toucan|flamingo|swan|penguin|peacock|pigeon|dove|robin|hummingbird|bat|bear|polar-bear|panda|koala|wolf|fox|deer|stag|moose|elk|rabbit|bunny|hare|mouse|rat|hamster|squirrel|hedgehog|otter|beaver|raccoon|badger|skunk|ferret|pig|boar|cow|bull|sheep|ram|goat|horse|pony|unicorn|donkey|camel|llama|alpaca|giraffe|zebra|elephant|hippo|rhino|lion|tiger|leopard|cheetah|panther|jaguar|monkey|gorilla|chimp|sloth|kangaroo|whale|dolphin|orca|shark|octopus|squid|jellyfish|seahorse|starfish|crab|lobster|shrimp|fish|goldfish|clownfish|turtle|tortoise|frog|toad|gecko|lizard|chameleon|iguana|crocodile|alligator|snake|cobra|butterfly|bee|honeybee|bumblebee|ladybug|ant|beetle|dragonfly|firefly|cricket|grasshopper|moth|snail|caterpillar|worm|spider|shell|seashell|feather|dinosaur|t-rex|triceratops|stegosaurus|dragon)/,
        /(cat|dog|paw|owl|duck|penguin|bear|fox|wolf|deer|rabbit|squirrel|hedgehog|panda|koala|elephant|lion|tiger|monkey|whale|dolphin|octopus|turtle|frog|butterfly|bee|ladybug|snail|dragon|dinosaur|horse|unicorn|bird|parrot|flamingo|swan|pig|cow|sheep|goat|crab|shark|seahorse|starfish)/,
      ],
    },
    {
      category: 'Camping & Outdoors',
      limit: 65,
      patterns: [
        /^(camping-tent|tent|campfire|bonfire|fire|flame|forest|pine-tree|tree|palm-tree|cactus|leaf|maple-leaf|oak-leaf|clover|four-leaf-clover|flower|rose|tulip|sunflower|daisy|lotus|fern|sprout|plant|potted-plant|bonsai|watering-can|garden|mountain|mountains|hill|volcano|island|beach|wave|river|waterfall|lake|cloud|rain|snow|snowflake|sun|moon|crescent-moon|star|shooting-star|comet|planet|saturn|earth|globe|compass|map|treasure-map|backpack|hiking|boot|canoe|kayak|sailboat|boat|ship|anchor|lighthouse|bicycle|bike|motorcycle|car|van|truck|camper|bus|train|steam-locomotive|airplane|plane|helicopter|hot-air-balloon|rocket|parachute|kite|fishing|fishing-pole|fishhook|binoculars|telescope|camera|lantern|canteen|sleeping-bag|hammock|signpost|trail|cabin|house|barn|windmill|bridge|bench|park|umbrella|sunglasses)/,
        /(tent|campfire|pine|palm|cactus|flower|sunflower|rose|clover|mountain|volcano|island|waterfall|snowflake|rainbow|moon|comet|planet|compass|backpack|canoe|kayak|sailboat|anchor|lighthouse|bicycle|train|airplane|rocket|balloon|kite|fishing|binoculars|telescope|cabin|windmill|bridge|watering-can|potted-plant|sprout|bonsai)/,
      ],
    },
    {
      category: 'Music & Crafts',
      limit: 60,
      patterns: [
        /^(guitar|electric-guitar|acoustic-guitar|bass-guitar|ukulele|banjo|violin|cello|harp|piano|keyboard|drum|drums|tambourine|maracas|trumpet|saxophone|trombone|flute|clarinet|accordion|bagpipes|microphone|headphones|speaker|boombox|radio|audio-cassette|cassette|vinyl|record|gramophone|turntable|compact-disc|music-spell|musical-notes|musical-score|treble-clef|metronome|guitar-pick|amplifier|mixer|film|movie|clapperboard|ticket|tv|television|retro-tv|camera|polaroid|palette|paint|easel|crayon|pencil|pen|fountain-pen|quill|marker|eraser|notebook|book|open-book|bookshelf|bookmark|scroll|envelope|letter|postage-stamp|origami|yarn|knitting|sewing|needle|spool|thread|button|zipper|ribbon|safety-pin|thimble|patch|loom|pottery|vase|clay|sculpture)/,
        /(guitar|piano|drum|violin|trumpet|saxophone|flute|harp|banjo|accordion|microphone|headphone|speaker|radio|cassette|vinyl|record|gramophone|clef|musical|clapperboard|ticket|palette|easel|pencil|quill|notebook|bookshelf|bookmark|envelope|origami|yarn|knitting|sewing|needle|button|ribbon|pottery)/,
      ],
    },
    {
      category: 'Gaming & Fun',
      limit: 65,
      patterns: [
        /^(dice|d4|d6|d8|d10|d12|d20|rolling-dices|perspective-dice|chess|chess-king|chess-queen|chess-rook|chess-bishop|chess-knight|chess-pawn|playing-cards|card|ace|spades|hearts|diamonds|clubs|joker|domino|mahjong|puzzle|jigsaw|gamepad|joystick|arcade|console|trophy|laurel|medal|podium|crown|tiara|magic-wand|wand|potion|crystal|gem|diamond|ruby|emerald|treasure|coin|coins|gold-bar|piggy-bank|ghost|alien|ufo|flying-saucer|robot|mecha|spaceship|starfighter|portal|wizard|witch|pirate|ninja|astronaut|superhero|meeple|board-game|pinball|bowling|billiard|pool-ball|dart|archery-target|football|soccer|basketball|baseball|tennis|golf|hockey|volleyball|ping-pong|skateboard|roller-skate|surfboard|ski|snowboard|dumbbell|kettlebell|boxing|yoga|flag|checkered-flag|balloon|party|confetti|fireworks|gift|present|cake|magic-hat|top-hat|glasses|3d-glasses|mask|comedy|tragedy)/,
        /(dice|d20|d12|d10|d8|d6|d4|chess|domino|jigsaw|puzzle|gamepad|joystick|trophy|medal|crown|meeple|spaceship|ufo|robot|astronaut|wizard|pirate|ninja|bowling|billiard|skateboard|surfboard|dumbbell|ping-pong|basketball|baseball|soccer|tennis|golf|hockey|fireworks|confetti|gift|present|party|balloon|pinball|arcade|playing-card)/,
      ],
    },
  ];

  const items = [];
  const used = new Set();
  const categories = [];

  for (const spec of CURATED_CATEGORIES) {
    const picked = [];
    for (const pattern of spec.patterns) {
      for (const name of allNames) {
        if (picked.length >= spec.limit) break;
        if (used.has(name) || EXCLUDE_RE.test(name)) continue;
        if (pattern.test(name)) {
          used.add(name);
          picked.push(name);
        }
      }
    }

    if (picked.length > 0) {
      categories.push(spec.category);
      for (const id of picked.sort()) {
        const entry = iconsData.icons[id];
        if (!entry || !entry.body) continue;
        const displayName = titleCase(id);
        const words = id.split('-').filter(w => w.length > 2);
        items.push({
          id,
          name: displayName,
          category: spec.category,
          tags: compactTags(words, displayName, spec.category, 6),
          svgContent: entry.body.replace(/\s+/g, ' ').trim(),
        });
      }
    }
  }

  return {
    id: 'game-icons',
    label: 'Hobby & Fun',
    description: '400+ bold solid silhouettes for workshop, kitchen, pets, camping, music & gaming',
    license: 'CC-BY-3.0',
    licenseUrl: 'https://game-icons.net/about.html#license',
    viewBox: '0 0 512 512',
    renderKind: 'game-icons',
    supportsStrokeWidth: false,
    supportsFill: false,
    weights: ['filled'],
    defaultWeight: 'filled',
    categories,
    items,
  };
}

// =============================================================================
// 6. TECH & BRANDS (~150 curated simple-icons — CC0-1.0)
// =============================================================================

function buildTechBrandsPack() {
  const base = 'node_modules/simple-icons';
  const siData = JSON.parse(readFileSync(join(base, 'data', 'simple-icons.json'), 'utf8'));
  const bySlug = new Map(siData.map(s => [s.slug, s]));

  const CURATED_BRANDS = {
    'OS & Devices': [
      'apple', 'android', 'linux', 'ubuntu', 'debian', 'archlinux', 'fedora', 'macos', 'ios',
      'bluetooth', 'nfc', 'zigbee', 'amd', 'intel', 'nvidia', 'qualcomm', 'arm',
      'samsung', 'sony', 'lg', 'panasonic', 'dell', 'hp', 'lenovo', 'thinkpad', 'asus', 'framework',
      'garmin', 'fitbit', 'tesla', 'dyson', 'ikea', 'lego',
    ],
    'Smart Home & Audio': [
      'homeassistant', 'homebridge', 'philipshue', 'sonos', 'spotify', 'applemusic', 'appletv',
      'airplayaudio', 'airplayvideo', 'googlehome', 'googlecast', 'roku', 'plex', 'jellyfin', 'kodi',
      'bose', 'sennheiser', 'jbl', 'smartthings', 'ifttt', 'shelly', 'ring', 'wyze', 'tplink',
      'netgear', 'ubiquiti', 'mikrotik', 'soundcloud', 'bandcamp', 'tidal', 'shazam', 'pocketcasts', 'overcast',
    ],
    'Gaming': [
      'playstation', 'playstation5', 'playstation4', 'steam', 'steamdeck', 'epicgames', 'gogdotcom',
      'itchdotio', 'retroarch', 'atari', 'sega', 'oculus', 'meta', 'roblox', 'unity', 'unrealengine',
      'razer', 'corsair', 'steelseries', 'elgato', 'applearcade', 'discord', 'twitch',
    ],
    'Maker & Homelab': [
      'raspberrypi', 'arduino', 'espressif', 'adafruit', 'sparkfun', 'micropython',
      'synology', 'qnap', 'truenas', 'unraid', 'tailscale', 'wireguard', 'pihole', 'adguard',
      '1password', 'bitwarden', 'yubico', 'proton', 'protonmail', 'protonvpn', 'mullvad', 'torproject',
    ],
    'Dev & Cloud': [
      'cloudflare', 'github', 'gitlab', 'git', 'docker', 'kubernetes', 'python', 'javascript',
      'typescript', 'nodedotjs', 'rust', 'go', 'vim', 'neovim', 'html5', 'css3', 'react',
      'vite', 'tailwindcss', 'npm', 'pnpm', 'homebrew', 'openai', 'anthropic', 'claude',
      'googlegemini', 'huggingface', 'ollama', 'pytorch', 'tensorflow', 'jupyter',
    ],
    'Apps & Media': [
      'google', 'googledrive', 'gmail', 'googlecalendar', 'googlephotos', 'youtube', 'youtubemusic',
      'zoom', 'whatsapp', 'telegram', 'signal', 'notion', 'obsidian', 'trello', 'linear', 'figma',
      'blender', 'audacity', 'obsstudio', 'vlcmediaplayer', 'ffmpeg', 'wikipedia', 'goodreads',
      'audible', 'kobo', 'markdown', 'rss',
    ],
    'Photo & Gear': [
      'dji', 'nikon', 'fujifilm', 'leica', 'strava', 'peloton', 'airbnb', 'uber', 'lyft',
      'ebay', 'etsy', 'shopify', 'paypal', 'venmo', 'stripe', 'visa', 'mastercard', 'bitcoin',
    ],
  };

  const items = [];
  const categories = [];
  const seen = new Set();

  for (const [category, slugs] of Object.entries(CURATED_BRANDS)) {
    let added = 0;
    for (const slug of slugs) {
      if (seen.has(slug)) continue;
      const meta = bySlug.get(slug);
      const svgFile = join(base, 'icons', `${slug}.svg`);
      if (!meta || !existsSync(svgFile)) continue;

      const paths = extractPathDs(readFileSync(svgFile, 'utf8'));
      if (!paths.length) continue;

      seen.add(slug);
      added++;
      const aliasTags = [];
      if (meta.aliases) {
        if (Array.isArray(meta.aliases.aka)) aliasTags.push(...meta.aliases.aka);
        if (Array.isArray(meta.aliases.old)) aliasTags.push(...meta.aliases.old);
      }

      items.push({
        id: slug,
        name: meta.title,
        category,
        tags: compactTags([slug, ...aliasTags], meta.title, category, 6),
        path: paths.length === 1 ? paths[0] : paths,
      });
    }
    if (added > 0) categories.push(category);
  }

  return {
    id: 'tech-brands',
    label: 'Tech & Brands',
    description: 'Crisp solid monochrome brand marks for cables, consoles, smart home & gear',
    license: 'CC0-1.0',
    licenseUrl: 'https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md',
    viewBox: '0 0 24 24',
    renderKind: 'simple-icons',
    supportsStrokeWidth: false,
    supportsFill: false,
    weights: ['filled'],
    defaultWeight: 'filled',
    categories,
    items,
  };
}

// =============================================================================
// 7. HEALTHICONS (~100 curated medicine, first-aid, allergy, PPE, family — CC0-1.0)
// =============================================================================

function buildHealthPack() {
  const base = 'node_modules/healthicons/public/icons';
  const metaList = JSON.parse(readFileSync(join(base, 'meta-data.json'), 'utf8'));
  const byId = new Map(metaList.map(m => [m.id, m]));

  const CURATED_GROUPS = [
    {
      category: 'Medications',
      ids: [
        'medicines', 'pill-1', 'pills-2', 'pills-3', 'pills-4',
        'blister-pills_round_x1', 'blister-pills_round_x4', 'blister-pills_round_x14', 'blister-pills_round_x16',
        'blister-pills_oval_x1', 'blister-pills_oval_x4', 'blister-pills_oval_x14', 'blister-pills_oval_x16',
        'topical-medicine', 'liquid-medicine', 'drop-medicine', 'rx', 'prescription-document',
      ],
    },
    {
      category: 'Allergy & Diet',
      ids: [
        'allergies', 'gluten-free', 'gluten', 'lactose-free', 'lactose', 'dairy',
        'sugar-free', 'sugar', 'sodium-free', 'baby-formula', 'fruits', 'vegetables',
        'nutrition', 'hot-meal', 'carbohydrates', 'alcohol', 'alcohol-cessation', 'unhealthy-food',
      ],
    },
    {
      category: 'First Aid & Safety',
      ids: [
        'bandage-adhesive', 'poison', 'virus', 'smoking', 'smoking-cessation',
        'blood-bag', 'blood-a_p', 'blood-a_n', 'blood-b_p', 'blood-b_n',
        'blood-ab_p', 'blood-ab_n', 'blood-o_p', 'blood-o_n',
        'defibrillator', 'oxygen-tank', 'medical-advice', 'cleaning', 'running-water',
      ],
    },
    {
      category: 'Hygiene & PPE',
      ids: [
        'ppe-sanitizer', 'ppe-mask', 'ppe-mask_n95', 'ppe-face_mask', 'ppe-gloves',
        'ppe-goggles', 'ppe-face_shield', 'ppe-apron', 'ppe-gown', 'ppe-suit',
        'disinfecting-wipes', 'hand-wipe-paper', 'respirator',
      ],
    },
    {
      category: 'Medical Devices',
      ids: [
        'thermometer', 'thermometer-digital', 'syringe', 'stethoscope', 'blood-pressure',
        'blood-pressure_monitor', 'diabetes-measure', 'microscope', 'wheelchair', 'weight',
        'intravenous-bag', 'intravenous-drip', 'xray', 'odontology',
      ],
    },
    {
      category: 'Symptoms & Care',
      ids: [
        'headache', 'nausea', 'chills-fever', 'chills', 'back-pain', 'coughing-alt',
        'deaf', 'low-vision', 'ribbon', 'exercise', 'exercise-bicycle', 'running',
        'walking', 'swim', 'weights', 'walk-supported', 'umbrella', 'calendar',
      ],
    },
  ];

  const items = [];
  const categories = [];
  const seen = new Set();

  for (const group of CURATED_GROUPS) {
    let added = 0;
    for (const id of group.ids) {
      if (seen.has(id)) continue;
      const meta = byId.get(id);
      if (!meta) continue;

      const outFile = join(base, 'svg', 'outline', `${meta.path}.svg`);
      const fillFile = join(base, 'svg', 'filled', `${meta.path}.svg`);
      if (!existsSync(outFile) || !existsSync(fillFile)) continue;

      const outline = extractInnerSvg(readFileSync(outFile, 'utf8'));
      const filled = extractInnerSvg(readFileSync(fillFile, 'utf8'));
      if (!outline || !filled) continue;

      seen.add(id);
      added++;
      const name = meta.title || titleCase(id);
      items.push({
        id,
        name,
        category: group.category,
        tags: compactTags(meta.tags || [], name, group.category, 6),
        outline,
        filled,
      });
    }
    if (added > 0) categories.push(group.category);
  }

  return {
    id: 'health',
    label: 'Health & First Aid',
    description: 'Medicine cabinet, allergy/dietary warnings, first-aid & hygiene symbols',
    license: 'CC0-1.0',
    licenseUrl: 'https://github.com/resolvetosavelives/healthicons/blob/main/LICENSE',
    viewBox: '0 0 48 48',
    renderKind: 'health',
    supportsStrokeWidth: false,
    supportsFill: true,
    weights: ['outline', 'filled'],
    defaultWeight: 'filled',
    categories,
    items,
  };
}

// =============================================================================
// 8. LABEL MAKER ESSENTIALS (~72 crisp 1-bit D50 thermal stamps, badges, dividers, quick-picks)
// =============================================================================

function buildEssentialsPack(phosphorPack) {
  const phosphorById = new Map(phosphorPack.items.map(i => [i.id, i]));

  // Hand-crafted 1-bit thermal stamps, badges, arrows & dividers (viewBox="0 0 64 64")
  // All use currentColor and white (#fff) knockouts so they look crisp at 203 DPI monochrome.
  const customStamps = [
    {
      id: 'stamp-fragile',
      name: 'FRAGILE Stamp',
      category: 'Stamps & Badges',
      tags: ['break', 'glass', 'shipping', 'careful', 'box', 'delicate'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="3" y="8" width="58" height="48" rx="6" fill="none" stroke="currentColor" stroke-width="4"/>' +
        '<path d="M24 14h16l-2 11a6 6 0 0 1-4 5.5V35h5v3H25v-3h5v-4.5a6 6 0 0 1-4-5.5zm7 0l-2 6 4 2-2 5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<rect x="6" y="40" width="52" height="13" rx="2" fill="currentColor"/>' +
        '<text x="32" y="50" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="9.5" fill="#fff" letter-spacing="0.5">FRAGILE</text>',
    },
    {
      id: 'stamp-urgent',
      name: 'URGENT Stamp',
      category: 'Stamps & Badges',
      tags: ['important', 'rush', 'asap', 'priority', 'alert'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="3" y="13" width="58" height="38" rx="7" fill="currentColor"/>' +
        '<rect x="7" y="17" width="50" height="30" rx="4" fill="none" stroke="#fff" stroke-width="2.5"/>' +
        '<text x="32" y="37" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="11.5" fill="#fff" letter-spacing="0.6">URGENT</text>',
    },
    {
      id: 'stamp-exp-date',
      name: 'EXP DATE Box',
      category: 'Stamps & Badges',
      tags: ['expiration', 'food', 'pantry', 'fridge', 'date', 'fresh'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="3" y="8" width="58" height="48" rx="6" fill="none" stroke="currentColor" stroke-width="4"/>' +
        '<path d="M3 14a6 6 0 0 1 6-6h46a6 6 0 0 1 6 6v14H3z" fill="currentColor"/>' +
        '<text x="32" y="22.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="10.5" fill="#fff">EXP DATE</text>' +
        '<line x1="10" y1="46" x2="54" y2="46" stroke="currentColor" stroke-width="3" stroke-dasharray="6 4" stroke-linecap="round"/>',
    },
    {
      id: 'stamp-best-by',
      name: 'BEST BY Box',
      category: 'Stamps & Badges',
      tags: ['expiration', 'pantry', 'kitchen', 'date', 'use by'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="3" y="8" width="58" height="48" rx="6" fill="none" stroke="currentColor" stroke-width="4"/>' +
        '<path d="M3 14a6 6 0 0 1 6-6h46a6 6 0 0 1 6 6v14H3z" fill="currentColor"/>' +
        '<text x="32" y="22.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="10.5" fill="#fff">BEST BY</text>' +
        '<line x1="10" y1="45" x2="54" y2="45" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    },
    {
      id: 'stamp-usbc',
      name: 'USB-C Tag',
      category: 'Stamps & Badges',
      tags: ['cable', 'charger', 'cord', 'type-c', 'power', 'tech'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="3" y="10" width="58" height="44" rx="8" fill="currentColor"/>' +
        '<rect x="16" y="17" width="32" height="12" rx="6" fill="#fff"/>' +
        '<rect x="22" y="21.5" width="20" height="3" rx="1.5" fill="currentColor"/>' +
        '<text x="32" y="46" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="13" fill="#fff">USB-C</text>',
    },
    {
      id: 'stamp-hdmi',
      name: 'HDMI Tag',
      category: 'Stamps & Badges',
      tags: ['cable', 'tv', 'monitor', 'video', 'display', 'cord'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="3" y="10" width="58" height="44" rx="8" fill="none" stroke="currentColor" stroke-width="4"/>' +
        '<path d="M14 17h36v8l-4 4H18l-4-4z" fill="currentColor"/>' +
        '<rect x="20" y="21" width="24" height="3" fill="#fff"/>' +
        '<text x="32" y="46" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="13" fill="currentColor">HDMI</text>',
    },
    {
      id: 'stamp-power-ac',
      name: 'POWER / AC Tag',
      category: 'Stamps & Badges',
      tags: ['cable', 'charger', 'electric', 'volt', 'cord', 'adapter'],
      viewBox: '0 0 64 64',
      svgContent:
        '<circle cx="32" cy="23" r="17" fill="currentColor"/>' +
        '<path d="M35 10L22 25h9l-3 11 14-16h-9z" fill="#fff"/>' +
        '<rect x="6" y="43" width="52" height="16" rx="4" fill="currentColor"/>' +
        '<text x="32" y="55" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="10.5" fill="#fff" letter-spacing="0.5">POWER</text>',
    },
    {
      id: 'stamp-keep-dry',
      name: 'KEEP DRY Stamp',
      category: 'Stamps & Badges',
      tags: ['waterproof', 'rain', 'umbrella', 'moisture', 'shipping', 'storage'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="3" y="6" width="58" height="52" rx="6" fill="none" stroke="currentColor" stroke-width="3.5"/>' +
        '<path d="M32 13c-10 0-17 6-18 14h36c-1-8-8-14-18-14z" fill="currentColor"/>' +
        '<path d="M32 27v11a3.5 3.5 0 0 1-7 0" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>' +
        '<circle cx="17" cy="14" r="2" fill="currentColor"/><circle cx="47" cy="14" r="2" fill="currentColor"/><circle cx="32" cy="10" r="2" fill="currentColor"/>' +
        '<rect x="6" y="43" width="52" height="12" rx="2" fill="currentColor"/>' +
        '<text x="32" y="52.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="8.5" fill="#fff">KEEP DRY</text>',
    },
    {
      id: 'stamp-freezer-safe',
      name: 'FREEZER SAFE Stamp',
      category: 'Stamps & Badges',
      tags: ['cold', 'ice', 'snowflake', 'frozen', 'kitchen', 'meal prep'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="3" y="6" width="58" height="52" rx="6" fill="none" stroke="currentColor" stroke-width="3.5"/>' +
        '<path d="M32 12v26M20 19l24 12M44 19L20 31M28 15l4 3 4-3M28 35l4-3 4 3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<rect x="6" y="43" width="52" height="12" rx="2" fill="currentColor"/>' +
        '<text x="32" y="52.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="9" fill="#fff">FREEZER</text>',
    },
    {
      id: 'stamp-warning',
      name: 'WARNING Triangle',
      category: 'Stamps & Badges',
      tags: ['caution', 'alert', 'danger', 'hazard', 'exclamation'],
      viewBox: '0 0 64 64',
      svgContent:
        '<path d="M32 6L59 54a3.5 3.5 0 0 1-3 5H8a3.5 3.5 0 0 1-3-5L32 6z" fill="currentColor"/>' +
        '<rect x="29" y="23" width="6" height="18" rx="3" fill="#fff"/>' +
        '<circle cx="32" cy="48.5" r="3.8" fill="#fff"/>',
    },
    {
      id: 'stamp-spicy',
      name: 'SPICY Stamp',
      category: 'Stamps & Badges',
      tags: ['hot', 'chili', 'pepper', 'fire', 'sauce', 'food'],
      viewBox: '0 0 64 64',
      svgContent:
        '<path d="M36 8c-2 8-12 10-12 20a10 10 0 0 0 20 0c0-6-4-9-4-15-2 3-5 4-4-5z" fill="currentColor"/>' +
        '<path d="M33 24c-2 3-4 5-4 8a4 4 0 0 0 8 0c0-3-2-5-4-8z" fill="#fff"/>' +
        '<rect x="5" y="42" width="54" height="17" rx="8.5" fill="currentColor"/>' +
        '<text x="32" y="54.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="11.5" fill="#fff" letter-spacing="0.6">SPICY</text>',
    },
    {
      id: 'stamp-recycle',
      name: 'RECYCLE Emblem',
      category: 'Stamps & Badges',
      tags: ['trash', 'bin', 'eco', 'green', 'plastic', 'paper'],
      viewBox: '0 0 64 64',
      svgContent:
        '<path d="M26 14l6-9 8 13-5 3-3-5-6 10-6-4zm23 24l5 9H38v-6h6l-6-10 6-3zm-35 9H9l8-14 5 3-3 5h12v6z" fill="currentColor"/>' +
        '<path d="M22 17l9-12 7 12M43 32l11 15H39M11 47l9-15 8 15" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>',
    },
    {
      id: 'stamp-this-side-up',
      name: 'THIS SIDE UP',
      category: 'Stamps & Badges',
      tags: ['arrows', 'box', 'shipping', 'moving', 'upright'],
      viewBox: '0 0 64 64',
      svgContent:
        '<path d="M20 10l-11 13h7v21h8V23h7zm24 0L33 23h7v21h8V23h7z" fill="currentColor"/>' +
        '<rect x="8" y="49" width="48" height="7" rx="2" fill="currentColor"/>',
    },
    {
      id: 'stamp-do-not-bend',
      name: 'NO / DO NOT',
      category: 'Stamps & Badges',
      tags: ['prohibited', 'forbidden', 'stop', 'ban', 'circle'],
      viewBox: '0 0 64 64',
      svgContent:
        '<circle cx="32" cy="32" r="25" fill="none" stroke="currentColor" stroke-width="7"/>' +
        '<line x1="15" y1="15" x2="49" y2="49" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
    },
    {
      id: 'stamp-hot',
      name: 'HOT Stamp',
      category: 'Stamps & Badges',
      tags: ['warm', 'steam', 'coffee', 'tea', 'caution', 'burn'],
      viewBox: '0 0 64 64',
      svgContent:
        '<path d="M20 31c-3-5 3-9 0-15M32 31c-3-5 3-9 0-15M44 31c-3-5 3-9 0-15" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="6" y="38" width="52" height="19" rx="9.5" fill="currentColor"/>' +
        '<text x="32" y="52" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="13.5" fill="#fff" letter-spacing="1.2">HOT</text>',
    },
    {
      id: 'stamp-new',
      name: 'NEW Badge',
      category: 'Stamps & Badges',
      tags: ['fresh', 'label', 'tag', 'pill', 'sale'],
      viewBox: '0 0 64 64',
      svgContent:
        '<rect x="4" y="16" width="56" height="32" rx="16" fill="currentColor"/>' +
        '<text x="32" y="38" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="16" fill="#fff" letter-spacing="1">NEW</text>',
    },
    {
      id: 'stamp-check-badge',
      name: 'CHECK Badge',
      category: 'Stamps & Badges',
      tags: ['done', 'ok', 'verified', 'approved', 'yes', 'complete'],
      viewBox: '0 0 64 64',
      svgContent:
        '<circle cx="32" cy="32" r="27" fill="currentColor"/>' +
        '<path d="M18 33l9.5 9.5L46 23" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    },
    {
      id: 'stamp-cross-badge',
      name: 'X / CROSS Badge',
      category: 'Stamps & Badges',
      tags: ['no', 'wrong', 'cancel', 'delete', 'error', 'stop'],
      viewBox: '0 0 64 64',
      svgContent:
        '<circle cx="32" cy="32" r="27" fill="currentColor"/>' +
        '<path d="M21 21l22 22M43 21L21 43" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>',
    },
    {
      id: 'stamp-star-badge',
      name: 'STAR Stamp',
      category: 'Stamps & Badges',
      tags: ['favorite', 'top', 'best', 'rating', 'award'],
      viewBox: '0 0 64 64',
      svgContent:
        '<path d="M32 5l8.2 16.6L58.5 24.3 45.2 37.2l3.1 18.3L32 46.8 15.7 55.5l3.1-18.3L5.5 24.3l18.3-2.7z" fill="currentColor"/>',
    },
    {
      id: 'stamp-heart-badge',
      name: 'HEART Stamp',
      category: 'Stamps & Badges',
      tags: ['love', 'favorite', 'cute', 'gift', 'care'],
      viewBox: '0 0 64 64',
      svgContent:
        '<path d="M32 56S7 40.5 7 22.5C7 13.5 14 7 22 7c5 0 8.5 2.7 10 6 1.5-3.3 5-6 10-6 8 0 15 6.5 15 15.5C57 40.5 32 56 32 56z" fill="currentColor"/>',
    },
    // Arrows & Dividers
    {
      id: 'arrow-right',
      name: 'Bold Arrow Right',
      category: 'Arrows & Dividers',
      tags: ['direction', 'next', 'point', 'east'],
      viewBox: '0 0 64 64',
      svgContent: '<path d="M6 24h28V11l24 21-24 21V40H6z" fill="currentColor"/>',
    },
    {
      id: 'arrow-left',
      name: 'Bold Arrow Left',
      category: 'Arrows & Dividers',
      tags: ['direction', 'back', 'point', 'west'],
      viewBox: '0 0 64 64',
      svgContent: '<path d="M58 24H30V11L6 32l24 21V40h28z" fill="currentColor"/>',
    },
    {
      id: 'arrow-up',
      name: 'Bold Arrow Up',
      category: 'Arrows & Dividers',
      tags: ['direction', 'top', 'point', 'north'],
      viewBox: '0 0 64 64',
      svgContent: '<path d="M24 58V30H11L32 6l21 24H40v28z" fill="currentColor"/>',
    },
    {
      id: 'arrow-down',
      name: 'Bold Arrow Down',
      category: 'Arrows & Dividers',
      tags: ['direction', 'bottom', 'point', 'south'],
      viewBox: '0 0 64 64',
      svgContent: '<path d="M24 6v28H11l21 24 21-24H40V6z" fill="currentColor"/>',
    },
    {
      id: 'divider-diamond',
      name: 'Diamond Divider',
      category: 'Arrows & Dividers',
      tags: ['line', 'separator', 'rule', 'ornament'],
      viewBox: '0 0 64 64',
      svgContent:
        '<line x1="4" y1="32" x2="22" y2="32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>' +
        '<polygon points="32,20 44,32 32,44 20,32" fill="currentColor"/>' +
        '<line x1="42" y1="32" x2="60" y2="32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
    },
    {
      id: 'divider-dots',
      name: 'Dot Divider',
      category: 'Arrows & Dividers',
      tags: ['line', 'separator', 'dots', 'spacer'],
      viewBox: '0 0 64 64',
      svgContent:
        '<circle cx="10" cy="32" r="5" fill="currentColor"/>' +
        '<circle cx="24.5" cy="32" r="5" fill="currentColor"/>' +
        '<circle cx="39.5" cy="32" r="5" fill="currentColor"/>' +
        '<circle cx="54" cy="32" r="5" fill="currentColor"/>',
    },
    {
      id: 'divider-stars',
      name: 'Star Divider',
      category: 'Arrows & Dividers',
      tags: ['line', 'separator', 'stars', 'sparkle'],
      viewBox: '0 0 64 64',
      svgContent:
        '<path d="M12 22l2.5 5.5 6 .8-4.3 4.2 1 6-5.2-2.8-5.2 2.8 1-6-4.3-4.2 6-.8z" fill="currentColor"/>' +
        '<path d="M32 18l3.5 7.5 8.2 1.2-6 5.8 1.4 8.2L32 36.8l-7.1 3.9 1.4-8.2-6-5.8 8.2-1.2z" fill="currentColor"/>' +
        '<path d="M52 22l2.5 5.5 6 .8-4.3 4.2 1 6-5.2-2.8-5.2 2.8 1-6-4.3-4.2 6-.8z" fill="currentColor"/>',
    },
    {
      id: 'frame-pill',
      name: 'Pill Frame',
      category: 'Arrows & Dividers',
      tags: ['border', 'box', 'badge', 'outline'],
      viewBox: '0 0 64 64',
      svgContent: '<rect x="4" y="14" width="56" height="36" rx="18" fill="none" stroke="currentColor" stroke-width="5"/>',
    },
  ];

  // Top everyday drawer/closet/pantry/cable/home icons pulled cleanly from Phosphor Bold (256x256)
  const QUICK_PICKS = [
    // Cables & Tech
    { pId: 'plug', name: 'Power Plug', category: 'Cables & Tech', tags: ['cord', 'cable', 'outlet', 'charger'] },
    { pId: 'usb', name: 'USB Cable', category: 'Cables & Tech', tags: ['cord', 'charger', 'data'] },
    { pId: 'wifi-high', name: 'Wi-Fi', category: 'Cables & Tech', tags: ['network', 'internet', 'router', 'password'] },
    { pId: 'bluetooth', name: 'Bluetooth', category: 'Cables & Tech', tags: ['wireless', 'pair', 'audio'] },
    { pId: 'battery-charging', name: 'Battery / Charger', category: 'Cables & Tech', tags: ['power', 'recharge', 'aa', 'aaa'] },
    { pId: 'lightning', name: 'Lightning / Fast Charge', category: 'Cables & Tech', tags: ['bolt', 'power', 'electric'] },
    { pId: 'headphones', name: 'Headphones', category: 'Cables & Tech', tags: ['audio', 'music', 'earbuds'] },
    { pId: 'laptop', name: 'Laptop', category: 'Cables & Tech', tags: ['computer', 'mac', 'pc', 'work'] },
    { pId: 'camera', name: 'Camera Gear', category: 'Cables & Tech', tags: ['photo', 'lens', 'sd'] },
    { pId: 'game-controller', name: 'Gaming', category: 'Cables & Tech', tags: ['console', 'controller', 'play'] },
    { pId: 'hard-drives', name: 'Hard Drives / NAS', category: 'Cables & Tech', tags: ['backup', 'ssd', 'storage', 'server'] },
    { pId: 'lightbulb', name: 'Light Bulbs', category: 'Cables & Tech', tags: ['led', 'lamp', 'spare'] },
    // Kitchen & Pantry
    { pId: 'coffee', name: 'Coffee', category: 'Kitchen & Pantry', tags: ['beans', 'espresso', 'mug', 'cafe'] },
    { pId: 'cooking-pot', name: 'Cooking & Pantry', category: 'Kitchen & Pantry', tags: ['kitchen', 'soup', 'food'] },
    { pId: 'fork-knife', name: 'Utensils', category: 'Kitchen & Pantry', tags: ['cutlery', 'silverware', 'dining'] },
    { pId: 'cookie', name: 'Snacks & Treats', category: 'Kitchen & Pantry', tags: ['sweet', 'baking', 'pantry'] },
    { pId: 'wine', name: 'Drinks & Bottles', category: 'Kitchen & Pantry', tags: ['beverage', 'bar', 'glass'] },
    { pId: 'pepper', name: 'Spices & Seasoning', category: 'Kitchen & Pantry', tags: ['herb', 'jar', 'cooking', 'hot'] },
    { pId: 'snowflake', name: 'Cold / Frozen', category: 'Kitchen & Pantry', tags: ['freezer', 'ice', 'chill'] },
    { pId: 'flame', name: 'Hot / Spicy', category: 'Kitchen & Pantry', tags: ['fire', 'heat', 'burn'] },
    { pId: 'bread', name: 'Bread & Grains', category: 'Kitchen & Pantry', tags: ['flour', 'pasta', 'bakery'] },
    { pId: 'tea-bag', name: 'Tea', category: 'Kitchen & Pantry', tags: ['herbal', 'drink', 'pantry'] },
    // Home, Closet & Storage
    { pId: 'package', name: 'Storage Box', category: 'Home & Storage', tags: ['bin', 'crate', 'shipping', 'moving'] },
    { pId: 'archive', name: 'Archive / Drawer', category: 'Home & Storage', tags: ['files', 'bin', 'organize'] },
    { pId: 't-shirt', name: 'Clothes / Shirts', category: 'Home & Storage', tags: ['closet', 'laundry', 'wardrobe'] },
    { pId: 'coat-hanger', name: 'Closet / Coats', category: 'Home & Storage', tags: ['hang', 'wardrobe', 'jackets'] },
    { pId: 'sneaker', name: 'Shoes', category: 'Home & Storage', tags: ['boots', 'closet', 'rack'] },
    { pId: 'washing-machine', name: 'Laundry', category: 'Home & Storage', tags: ['wash', 'detergent', 'clean'] },
    { pId: 'wrench', name: 'Tools & Hardware', category: 'Home & Storage', tags: ['garage', 'fix', 'repair', 'workshop'] },
    { pId: 'hammer', name: 'Workshop', category: 'Home & Storage', tags: ['nails', 'tools', 'diy'] },
    { pId: 'scissors', name: 'Crafts & Office', category: 'Home & Storage', tags: ['cut', 'sewing', 'stationery'] },
    { pId: 'key', name: 'Keys', category: 'Home & Storage', tags: ['house', 'spare', 'lock'] },
    { pId: 'lock', name: 'Locked / Private', category: 'Home & Storage', tags: ['safe', 'secure', 'important'] },
    { pId: 'first-aid-kit', name: 'First Aid', category: 'Home & Storage', tags: ['medical', 'bandages', 'emergency'] },
    { pId: 'pill', name: 'Medicine', category: 'Home & Storage', tags: ['vitamins', 'rx', 'health', 'pills'] },
    { pId: 'paw-print', name: 'Pets', category: 'Home & Storage', tags: ['dog', 'cat', 'treats', 'food'] },
    { pId: 'potted-plant', name: 'Plants & Garden', category: 'Home & Storage', tags: ['herb', 'seeds', 'soil', 'water'] },
    { pId: 'trash', name: 'Trash / Waste', category: 'Home & Storage', tags: ['bin', 'garbage', 'disposal'] },
    { pId: 'broom', name: 'Cleaning Supplies', category: 'Home & Storage', tags: ['soap', 'spray', 'sweep'] },
    { pId: 'gift', name: 'Gifts & Party', category: 'Home & Storage', tags: ['wrap', 'ribbon', 'birthday'] },
    { pId: 'book-open', name: 'Books & Manuals', category: 'Home & Storage', tags: ['read', 'school', 'binder'] },
    { pId: 'music-notes', name: 'Music & Media', category: 'Home & Storage', tags: ['records', 'vinyl', 'audio'] },
    { pId: 'baby', name: 'Baby & Kids', category: 'Home & Storage', tags: ['toys', 'nursery', 'family'] },
    { pId: 'airplane', name: 'Travel & Luggage', category: 'Home & Storage', tags: ['trip', 'suitcase', 'packing'] },
  ];

  const items = [...customStamps];
  for (const qp of QUICK_PICKS) {
    const pItem = phosphorById.get(qp.pId);
    if (!pItem) continue;
    const pathList = Array.isArray(pItem.bold) ? pItem.bold : [pItem.bold];
    const svgContent = pathList.map(d => `<path d="${d}" fill="currentColor"/>`).join('');
    items.push({
      id: `quick-${qp.pId}`,
      name: qp.name,
      category: qp.category,
      tags: qp.tags,
      viewBox: '0 0 256 256',
      svgContent,
    });
  }

  const categories = [...new Set(items.map(i => i.category))];

  return {
    id: 'essentials',
    label: 'Essentials',
    description: 'Purpose-built 1-bit thermal stamps, cable tags, dividers & everyday quick-picks',
    license: 'MIT / CC0',
    licenseUrl: '',
    viewBox: '0 0 64 64',
    renderKind: 'svg',
    supportsStrokeWidth: false,
    supportsFill: false,
    weights: ['bold'],
    defaultWeight: 'bold',
    categories,
    items,
  };
}

// =============================================================================
// MAIN GENERATOR
// =============================================================================

console.log('Generating lazy-loaded sticker packs into', OUTPUT_DIR, '...\n');

const phosphorPack = buildPhosphorPack();
const fluentPack = buildFluentEmojiPack();
const tablerPack = buildTablerPack();
const openmojiPack = buildOpenMojiPack();
const gameIconsPack = buildGameIconsPack();
const techBrandsPack = buildTechBrandsPack();
const healthPack = buildHealthPack();
const essentialsPack = buildEssentialsPack(phosphorPack);

const allPacks = [
  essentialsPack,
  phosphorPack,
  fluentPack,
  tablerPack,
  openmojiPack,
  gameIconsPack,
  techBrandsPack,
  healthPack,
];

const manifestPacks = [];
const searchPackIds = [];
const searchCategories = [];
const searchCatMap = new Map();
const searchEntries = [];

let totalStickers = 0;

for (const pack of allPacks) {
  const packIdx = searchPackIds.length;
  searchPackIds.push(pack.id);

  const stats = writeJson(`${pack.id}.json`, pack);
  const count = pack.items.length;
  totalStickers += count;

  const extra = pack.aliases ? ` (+${Object.keys(pack.aliases).length} aliases)` : '';
  console.log(
    `  ${pack.id.padEnd(14)} ${String(count).padStart(5)} items${extra.padEnd(18)} | raw ${fmtKB(stats.rawBytes).padStart(9)} | gz ${fmtKB(stats.gzBytes).padStart(8)}`
  );

  manifestPacks.push({
    id: pack.id,
    label: pack.label,
    description: pack.description,
    count,
    license: pack.license,
    licenseUrl: pack.licenseUrl,
    viewBox: pack.viewBox,
    renderKind: pack.renderKind,
    supportsStrokeWidth: pack.supportsStrokeWidth,
    supportsFill: pack.supportsFill,
    weights: pack.weights,
    defaultWeight: pack.defaultWeight,
    categories: pack.categories,
    ...(pack.aliases ? { aliasCount: Object.keys(pack.aliases).length } : {}),
  });

  // Add compact tuples to search-index.json: [packIdx, id, name, catIdx, tagsString]
  for (const item of pack.items) {
    let catIdx = searchCatMap.get(item.category);
    if (catIdx === undefined) {
      catIdx = searchCategories.length;
      searchCatMap.set(item.category, catIdx);
      searchCategories.push(item.category);
    }
    const tagsStr = (item.tags || []).slice(0, 4).join(' ').toLowerCase();
    const compactName = item.name === item.id ? '' : item.name;
    searchEntries.push([packIdx, item.id, compactName, catIdx, tagsStr]);
  }
}

const manifest = {
  version: 1,
  generatedAt: new Date().toISOString(),
  totalStickers,
  packs: manifestPacks,
};

const searchIndex = {
  v: 1,
  packs: searchPackIds,
  categories: searchCategories,
  entries: searchEntries,
};

const manifestStats = writeJson('manifest.json', manifest);
const searchStats = writeJson('search-index.json', searchIndex);

console.log('-----------------------------------------------------------------------');
console.log(
  `  ${'manifest'.padEnd(14)} ${String(manifestPacks.length).padStart(5)} packs${''.padEnd(18)} | raw ${fmtKB(manifestStats.rawBytes).padStart(9)} | gz ${fmtKB(manifestStats.gzBytes).padStart(8)}`
);
console.log(
  `  ${'search-index'.padEnd(14)} ${String(searchEntries.length).padStart(5)} entries${''.padEnd(16)} | raw ${fmtKB(searchStats.rawBytes).padStart(9)} | gz ${fmtKB(searchStats.gzBytes).padStart(8)}`
);
console.log(`\nDone! Generated ${allPacks.length} packs with ${totalStickers} total unique stickers.`);
