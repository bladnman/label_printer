/**
 * Icon Pack for Label Designer
 *
 * A comprehensive collection of 150+ stroke-based SVG icons organized by category.
 * Icons use Lucide-style rendering: stroke="currentColor" fill="none" stroke-width="2"
 * stroke-linecap="round" stroke-linejoin="round" with viewBox="0 0 24 24".
 *
 * Self-contained module — no external dependencies.
 */

// =============================================================================
// ICON DATA BY CATEGORY
// =============================================================================

const ARROWS_DIRECTION = [
  {
    name: 'arrow-up',
    tags: ['up', 'direction', 'north'],
    paths: ['M12 19V5', 'M5 12l7-7 7 7'],
  },
  {
    name: 'arrow-down',
    tags: ['down', 'direction', 'south'],
    paths: ['M12 5v14', 'M19 12l-7 7-7-7'],
  },
  {
    name: 'arrow-left',
    tags: ['left', 'direction', 'west', 'back'],
    paths: ['M19 12H5', 'M12 19l-7-7 7-7'],
  },
  {
    name: 'arrow-right',
    tags: ['right', 'direction', 'east', 'forward'],
    paths: ['M5 12h14', 'M12 5l7 7-7 7'],
  },
  {
    name: 'arrow-up-right',
    tags: ['diagonal', 'direction', 'northeast'],
    paths: ['M7 17L17 7', 'M7 7h10v10'],
  },
  {
    name: 'arrow-down-left',
    tags: ['diagonal', 'direction', 'southwest'],
    paths: ['M17 7L7 17', 'M17 17H7V7'],
  },
  {
    name: 'chevron-up',
    tags: ['up', 'caret', 'collapse'],
    paths: ['M18 15l-6-6-6 6'],
  },
  {
    name: 'chevron-down',
    tags: ['down', 'caret', 'expand', 'dropdown'],
    paths: ['M6 9l6 6 6-6'],
  },
  {
    name: 'chevron-left',
    tags: ['left', 'previous', 'back'],
    paths: ['M15 18l-6-6 6-6'],
  },
  {
    name: 'chevron-right',
    tags: ['right', 'next', 'forward'],
    paths: ['M9 18l6-6-6-6'],
  },
  {
    name: 'chevrons-up',
    tags: ['double', 'up', 'fast'],
    paths: ['M17 11l-5-5-5 5', 'M17 18l-5-5-5 5'],
  },
  {
    name: 'chevrons-down',
    tags: ['double', 'down', 'fast'],
    paths: ['M7 13l5 5 5-5', 'M7 6l5 5 5-5'],
  },
  {
    name: 'move',
    tags: ['drag', 'reposition', 'arrows'],
    paths: ['M5 9l-3 3 3 3', 'M9 5l3-3 3 3', 'M15 19l3 3 3-3', 'M19 9l3 3-3 3', 'M2 12h20', 'M12 2v20'],
  },
  {
    name: 'repeat',
    tags: ['loop', 'refresh', 'cycle', 'redo'],
    paths: ['M17 1l4 4-4 4', 'M3 11V9a4 4 0 0 1 4-4h14', 'M7 23l-4-4 4-4', 'M21 13v2a4 4 0 0 1-4 4H3'],
  },
  {
    name: 'rotate-cw',
    tags: ['rotate', 'clockwise', 'redo'],
    paths: ['M21 2v6h-6', 'M21 13a9 9 0 1 1-3-7.7L21 8'],
  },
  {
    name: 'corner-down-right',
    tags: ['turn', 'direction', 'corner'],
    paths: ['M15 10l5 5-5 5', 'M4 4v7a4 4 0 0 0 4 4h12'],
  },
  {
    name: 'external-link',
    tags: ['link', 'open', 'new window', 'external'],
    paths: ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6', 'M10 14L21 3'],
  },
];

const SYMBOLS_SIGNS = [
  {
    name: 'alert-triangle',
    tags: ['warning', 'caution', 'danger', 'exclamation'],
    paths: ['M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4', 'M12 17h.01'],
  },
  {
    name: 'alert-circle',
    tags: ['warning', 'info', 'exclamation', 'error'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 8v4', 'M12 16h.01'],
  },
  {
    name: 'info',
    tags: ['information', 'help', 'about'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 16v-4', 'M12 8h.01'],
  },
  {
    name: 'check',
    tags: ['done', 'complete', 'tick', 'yes', 'approve'],
    paths: ['M20 6L9 17l-5-5'],
  },
  {
    name: 'check-circle',
    tags: ['done', 'complete', 'approved', 'verified'],
    paths: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'M22 4L12 14.01l-3-3'],
  },
  {
    name: 'x',
    tags: ['close', 'delete', 'remove', 'cancel', 'no'],
    paths: ['M18 6L6 18', 'M6 6l12 12'],
  },
  {
    name: 'x-circle',
    tags: ['close', 'delete', 'cancel', 'error'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M15 9l-6 6', 'M9 9l6 6'],
  },
  {
    name: 'plus',
    tags: ['add', 'new', 'create', 'positive'],
    paths: ['M12 5v14', 'M5 12h14'],
  },
  {
    name: 'plus-circle',
    tags: ['add', 'new', 'create'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 8v8', 'M8 12h8'],
  },
  {
    name: 'minus',
    tags: ['subtract', 'remove', 'negative'],
    paths: ['M5 12h14'],
  },
  {
    name: 'minus-circle',
    tags: ['subtract', 'remove'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M8 12h8'],
  },
  {
    name: 'ban',
    tags: ['block', 'prohibited', 'forbidden', 'no entry'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M4.93 4.93l14.14 14.14'],
  },
  {
    name: 'shield',
    tags: ['security', 'safety', 'protection'],
    paths: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  },
  {
    name: 'flag',
    tags: ['report', 'mark', 'milestone'],
    paths: ['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z', 'M4 22v-7'],
  },
  {
    name: 'zap',
    tags: ['lightning', 'energy', 'power', 'flash', 'electric'],
    paths: ['M13 2L3 14h9l-1 8 10-12h-9l1-8z'],
  },
];

const COMMUNICATION = [
  {
    name: 'mail',
    tags: ['email', 'envelope', 'message', 'letter'],
    paths: ['M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z', 'M22 6l-10 7L2 6'],
  },
  {
    name: 'phone',
    tags: ['call', 'telephone', 'contact'],
    paths: ['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z'],
  },
  {
    name: 'message-circle',
    tags: ['chat', 'comment', 'bubble', 'conversation'],
    paths: ['M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z'],
  },
  {
    name: 'message-square',
    tags: ['chat', 'comment', 'text'],
    paths: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  },
  {
    name: 'at-sign',
    tags: ['email', 'mention', 'address'],
    paths: ['M12 2a10 10 0 1 0 0 20c1.97 0 3.83-.57 5.39-1.56', 'M16 12a4 4 0 1 0-1.17 2.83', 'M16 8v4a2.5 2.5 0 0 0 5 0v-2'],
  },
  {
    name: 'send',
    tags: ['submit', 'share', 'paper plane'],
    paths: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4 20-7z'],
  },
  {
    name: 'bell',
    tags: ['notification', 'alert', 'alarm', 'ring'],
    paths: ['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0'],
  },
  {
    name: 'megaphone',
    tags: ['announce', 'broadcast', 'loudspeaker'],
    paths: ['M3 11l18-5v12L3 13v-2z', 'M11.6 16.8a3 3 0 1 1-5.8-1.6'],
  },
];

const OBJECTS = [
  {
    name: 'box',
    tags: ['package', 'cube', 'shipping', 'container'],
    paths: ['M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z', 'M3.27 6.96L12 12.01l8.73-5.05', 'M12 22.08V12'],
  },
  {
    name: 'gift',
    tags: ['present', 'birthday', 'reward'],
    paths: ['M20 12v10H4V12', 'M2 7h20v5H2z', 'M12 22V7', 'M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z', 'M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z'],
  },
  {
    name: 'tag',
    tags: ['label', 'price', 'category'],
    paths: ['M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z', 'M7 7h.01'],
  },
  {
    name: 'key',
    tags: ['password', 'access', 'security', 'unlock'],
    paths: ['M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4'],
  },
  {
    name: 'lock',
    tags: ['secure', 'private', 'password', 'closed'],
    paths: ['M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2z', 'M7 11V7a5 5 0 0 1 10 0v4'],
  },
  {
    name: 'unlock',
    tags: ['open', 'access', 'unsecure'],
    paths: ['M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2z', 'M7 11V7a5 5 0 0 1 9.9-1'],
  },
  {
    name: 'clipboard',
    tags: ['copy', 'paste', 'board'],
    paths: ['M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2', 'M15 2H9a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1z'],
  },
  {
    name: 'trash',
    tags: ['delete', 'remove', 'bin', 'garbage'],
    paths: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M10 11v6', 'M14 11v6'],
  },
  {
    name: 'archive',
    tags: ['storage', 'box', 'save'],
    paths: ['M21 8v13H3V8', 'M1 3h22v5H1z', 'M10 12h4'],
  },
  {
    name: 'paperclip',
    tags: ['attachment', 'attach', 'clip'],
    paths: ['M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48'],
  },
  {
    name: 'link',
    tags: ['chain', 'url', 'hyperlink', 'connection'],
    paths: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
  },
  {
    name: 'lightbulb',
    tags: ['idea', 'tip', 'suggestion', 'lamp'],
    paths: ['M9 18h6', 'M10 22h4', 'M15.09 14c.18-.98.65-1.74 1.41-2.5A7 7 0 1 0 7.5 11.5c.76.76 1.23 1.52 1.41 2.5'],
  },
];

const FOOD_DRINK = [
  {
    name: 'coffee',
    tags: ['cup', 'drink', 'cafe', 'mug', 'beverage'],
    paths: ['M18 8h1a4 4 0 0 1 0 8h-1', 'M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z', 'M6 1v3', 'M10 1v3', 'M14 1v3'],
  },
  {
    name: 'wine',
    tags: ['glass', 'drink', 'alcohol', 'beverage'],
    paths: ['M8 22h8', 'M12 15v7', 'M7.5 10h9', 'M12 15a5 5 0 0 0 5-5V2H7v8a5 5 0 0 0 5 5z'],
  },
  {
    name: 'utensils',
    tags: ['fork', 'knife', 'restaurant', 'dining', 'eat', 'food'],
    paths: ['M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2', 'M7 2v20', 'M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7'],
  },
  {
    name: 'apple',
    tags: ['fruit', 'food', 'healthy', 'nutrition'],
    paths: ['M12 3c-1.2 0-2.4.6-3 1.5A4.5 4.5 0 0 0 4 9c0 5 4.5 10 8 13 3.5-3 8-8 8-13a4.5 4.5 0 0 0-5-4.5c-.6-.9-1.8-1.5-3-1.5z', 'M12 3c1 0 2-.5 2.5-1.5'],
  },
  {
    name: 'pizza',
    tags: ['food', 'slice', 'fast food'],
    paths: ['M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z', 'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2z', 'M8 11h.01', 'M15 14h.01'],
  },
  {
    name: 'cake',
    tags: ['birthday', 'dessert', 'celebration', 'food'],
    paths: ['M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8', 'M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1', 'M2 21h20', 'M7 8v3', 'M12 8v3', 'M17 8v3', 'M7 4h.01', 'M12 4h.01', 'M17 4h.01'],
  },
  {
    name: 'beer',
    tags: ['drink', 'mug', 'alcohol', 'beverage'],
    paths: ['M17 11h1a3 3 0 0 1 0 6h-1', 'M3 7h14v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7z', 'M6 3v4', 'M10 3v4', 'M14 3v4'],
  },
];

const NATURE = [
  {
    name: 'leaf',
    tags: ['plant', 'nature', 'eco', 'green', 'organic'],
    paths: ['M11 20A7 7 0 0 0 9.8 6.9C15.5 4.9 20 2 20 2s-1.5 6-5.5 10', 'M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'],
  },
  {
    name: 'tree-pine',
    tags: ['tree', 'forest', 'nature', 'pine', 'evergreen'],
    paths: ['M17 22v-2', 'M7 22v-2', 'M12 2L5 12h3l-2 5h4v5h4v-5h4l-2-5h3L12 2z'],
  },
  {
    name: 'sun',
    tags: ['bright', 'day', 'light', 'weather'],
    paths: ['M12 2v2', 'M12 20v2', 'M4.93 4.93l1.41 1.41', 'M17.66 17.66l1.41 1.41', 'M2 12h2', 'M20 12h2', 'M6.34 17.66l-1.41 1.41', 'M19.07 4.93l-1.41 1.41', 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z'],
  },
  {
    name: 'moon',
    tags: ['night', 'dark', 'sleep'],
    paths: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
  },
  {
    name: 'cloud',
    tags: ['weather', 'sky', 'storage'],
    paths: ['M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z'],
  },
  {
    name: 'droplet',
    tags: ['water', 'rain', 'liquid', 'tear'],
    paths: ['M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z'],
  },
  {
    name: 'flower',
    tags: ['bloom', 'plant', 'nature', 'garden'],
    paths: ['M12 7.5a4.5 4.5 0 1 1 4.5 4.5M12 7.5A4.5 4.5 0 1 0 7.5 12M12 7.5V9', 'M7.5 12a4.5 4.5 0 1 0 4.5 4.5M7.5 12H9', 'M16.5 12a4.5 4.5 0 1 1-4.5 4.5M16.5 12H15', 'M12 16.5a4.5 4.5 0 1 1-4.5-4.5M12 16.5V15', 'M12 12h.01'],
  },
  {
    name: 'mountain',
    tags: ['nature', 'landscape', 'peak', 'terrain'],
    paths: ['M8 3l4 8 5-5 5 15H2L8 3z'],
  },
  {
    name: 'flame',
    tags: ['fire', 'hot', 'burn', 'heat'],
    paths: ['M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z'],
  },
];

const TRANSPORT = [
  {
    name: 'truck',
    tags: ['delivery', 'shipping', 'vehicle', 'transport', 'freight'],
    paths: ['M1 3h15v13H1z', 'M16 8h4l3 5v5h-7V8z', 'M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', 'M18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
  },
  {
    name: 'plane',
    tags: ['airplane', 'flight', 'travel', 'airport'],
    paths: ['M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z'],
  },
  {
    name: 'ship',
    tags: ['boat', 'vessel', 'marine', 'sea', 'cargo'],
    paths: ['M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.5 0 2.5 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1', 'M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76', 'M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6', 'M12 1v4'],
  },
  {
    name: 'car',
    tags: ['automobile', 'vehicle', 'drive'],
    paths: ['M14 16H9m10 0h3v-3.15a1 1 0 0 0-.84-.99L16 11l-2.7-3.6a1 1 0 0 0-.8-.4H5.24a2 2 0 0 0-1.8 1.1l-.8 1.63A6 6 0 0 0 2 12.42V16h2.01', 'M6.5 17a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', 'M16.5 17a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
  },
  {
    name: 'bike',
    tags: ['bicycle', 'cycling', 'exercise', 'transport'],
    paths: ['M5.5 21a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z', 'M18.5 21a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z', 'M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2z', 'M12 16.5l3.5-7 2 6.5', 'M5.5 16.5l5-7h4.5'],
  },
  {
    name: 'train',
    tags: ['railway', 'transit', 'subway', 'metro'],
    paths: ['M4 15.5V5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v10.5a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 4 15.5z', 'M4 11h16', 'M12 11V2', 'M8 15h.01', 'M16 15h.01', 'M6 19l-2 3', 'M18 19l2 3'],
  },
  {
    name: 'rocket',
    tags: ['launch', 'startup', 'space', 'fast'],
    paths: ['M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z', 'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z', 'M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0', 'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5'],
  },
];

const PEOPLE_BODY = [
  {
    name: 'user',
    tags: ['person', 'account', 'profile', 'avatar'],
    paths: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  },
  {
    name: 'users',
    tags: ['people', 'group', 'team', 'members'],
    paths: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M23 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  },
  {
    name: 'user-check',
    tags: ['person', 'verified', 'approved'],
    paths: ['M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M8.5 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M17 11l2 2 4-4'],
  },
  {
    name: 'user-plus',
    tags: ['person', 'add', 'new member'],
    paths: ['M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M8.5 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M20 8v6', 'M23 11h-6'],
  },
  {
    name: 'hand',
    tags: ['palm', 'stop', 'wave', 'gesture'],
    paths: ['M18 11V6a2 2 0 0 0-4 0v4', 'M14 10V4a2 2 0 0 0-4 0v6', 'M10 10.5V5a2 2 0 0 0-4 0v9', 'M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.21 0-4.2-.9-5.65-2.35L3.5 16.8a1.74 1.74 0 0 1 2.46-2.46L8 16.5'],
  },
  {
    name: 'thumbs-up',
    tags: ['like', 'approve', 'positive', 'good'],
    paths: ['M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z', 'M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3'],
  },
  {
    name: 'thumbs-down',
    tags: ['dislike', 'reject', 'negative', 'bad'],
    paths: ['M10 15V19a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z', 'M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17'],
  },
  {
    name: 'smile',
    tags: ['happy', 'face', 'emoji', 'smiley'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M8 14s1.5 2 4 2 4-2 4-2', 'M9 9h.01', 'M15 9h.01'],
  },
];

const TECH = [
  {
    name: 'wifi',
    tags: ['wireless', 'internet', 'connection', 'signal'],
    paths: ['M5 12.55a11 11 0 0 1 14.08 0', 'M1.42 9a16 16 0 0 1 21.16 0', 'M8.53 16.11a6 6 0 0 1 6.95 0', 'M12 20h.01'],
  },
  {
    name: 'bluetooth',
    tags: ['wireless', 'connection', 'pair'],
    paths: ['M6.5 6.5l11 11L12 23V1l5.5 5.5-11 11'],
  },
  {
    name: 'battery',
    tags: ['power', 'charge', 'energy'],
    paths: ['M17 6H3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2z', 'M23 13v-2'],
  },
  {
    name: 'battery-charging',
    tags: ['power', 'charge', 'energy', 'lightning'],
    paths: ['M5 18H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.19M15 6h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3.19', 'M23 13v-2', 'M11 6l-4 6h6l-4 6'],
  },
  {
    name: 'settings',
    tags: ['gear', 'cog', 'configure', 'preferences'],
    paths: ['M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  },
  {
    name: 'monitor',
    tags: ['screen', 'display', 'computer', 'desktop'],
    paths: ['M20 3H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z', 'M8 21h8', 'M12 17v4'],
  },
  {
    name: 'smartphone',
    tags: ['phone', 'mobile', 'device', 'cell'],
    paths: ['M17 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z', 'M12 18h.01'],
  },
  {
    name: 'cpu',
    tags: ['processor', 'chip', 'hardware', 'computer'],
    paths: ['M18 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z', 'M9 9h6v6H9z', 'M9 1v3', 'M15 1v3', 'M9 20v3', 'M15 20v3', 'M20 9h3', 'M20 14h3', 'M1 9h3', 'M1 14h3'],
  },
  {
    name: 'power',
    tags: ['on', 'off', 'switch', 'shutdown'],
    paths: ['M18.36 6.64a9 9 0 1 1-12.73 0', 'M12 2v10'],
  },
  {
    name: 'qr-code',
    tags: ['scan', 'code', 'barcode', 'digital'],
    paths: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M3 14h7v7H3z', 'M14 14h3v3h-3z', 'M20 14h1v3h-3', 'M14 20h3v1', 'M20 20h1v1h-1z', 'M6 6h1v1H6z', 'M17 6h1v1h-1z', 'M6 17h1v1H6z'],
  },
];

const COMMERCE = [
  {
    name: 'shopping-cart',
    tags: ['buy', 'purchase', 'store', 'ecommerce'],
    paths: ['M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6', 'M9 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2z', 'M20 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'],
  },
  {
    name: 'shopping-bag',
    tags: ['buy', 'store', 'retail', 'bag'],
    paths: ['M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
  },
  {
    name: 'credit-card',
    tags: ['payment', 'bank', 'money', 'finance'],
    paths: ['M21 4H3a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z', 'M1 10h22'],
  },
  {
    name: 'dollar-sign',
    tags: ['money', 'currency', 'finance', 'price', 'cost'],
    paths: ['M12 1v22', 'M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'],
  },
  {
    name: 'percent',
    tags: ['discount', 'sale', 'off', 'ratio'],
    paths: ['M19 5L5 19', 'M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', 'M17.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
  },
  {
    name: 'receipt',
    tags: ['invoice', 'bill', 'ticket', 'transaction'],
    paths: ['M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1-2-1z', 'M8 10h8', 'M8 14h4'],
  },
  {
    name: 'store',
    tags: ['shop', 'retail', 'market', 'business'],
    paths: ['M3 9l1-4h16l1 4', 'M3 9h18v12H3z', 'M9 21V14h6v7'],
  },
  {
    name: 'barcode',
    tags: ['scan', 'product', 'upc', 'ean'],
    paths: ['M3 5v14', 'M8 5v14', 'M12 5v14', 'M17 5v14', 'M21 5v14', 'M5 5v14', 'M15 5v14', 'M19 5v14', 'M10 5v14'],
  },
];

const MEDICAL = [
  {
    name: 'heart',
    tags: ['love', 'like', 'health', 'cardio'],
    paths: ['M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z'],
  },
  {
    name: 'heart-pulse',
    tags: ['health', 'medical', 'heartbeat', 'ecg', 'vitals'],
    paths: ['M19.5 12.572l-7.5 7.428-7.5-7.428A5 5 0 0 1 12 6.006a5 5 0 0 1 7.5 6.572', 'M4.5 12h2l2-4 3 8 2-4h2'],
  },
  {
    name: 'thermometer',
    tags: ['temperature', 'fever', 'medical', 'heat'],
    paths: ['M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z'],
  },
  {
    name: 'pill',
    tags: ['medicine', 'drug', 'capsule', 'pharmacy'],
    paths: ['M10.5 1.5l-7 7a4.95 4.95 0 0 0 7 7l7-7a4.95 4.95 0 0 0-7-7z', 'M7 10.5l7-7'],
  },
  {
    name: 'stethoscope',
    tags: ['doctor', 'medical', 'health', 'diagnosis'],
    paths: ['M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3', 'M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4', 'M22 10a2 2 0 1 0-4 0 2 2 0 0 0 4 0z'],
  },
  {
    name: 'activity',
    tags: ['pulse', 'vital signs', 'ecg', 'heartbeat', 'monitor'],
    paths: ['M22 12h-4l-3 9L9 3l-3 9H2'],
  },
  {
    name: 'bandage',
    tags: ['first aid', 'injury', 'medical', 'plaster'],
    paths: ['M18 2l4 4', 'M7.5 8.5l8 8', 'M4.34 15.66a5 5 0 0 0 7.08 7.08l8.24-8.24a5 5 0 0 0-7.08-7.08L4.34 15.66z', 'M9 11l1 1', 'M14 6l1 1', 'M13 13l1 1', 'M18 8l1 1'],
  },
  {
    name: 'syringe',
    tags: ['injection', 'vaccine', 'medical', 'needle'],
    paths: ['M18 2l4 4', 'M10.5 7.5L16 13', 'M7.5 10.5l5.5 5.5', 'M13.5 6.5l-10 10a2.12 2.12 0 0 0 3 3l10-10', 'M2 22l4-4'],
  },
];

const BUILDING_LOCATION = [
  {
    name: 'home',
    tags: ['house', 'building', 'residence', 'main'],
    paths: ['M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 22V12h6v10'],
  },
  {
    name: 'building',
    tags: ['office', 'company', 'business', 'skyscraper'],
    paths: ['M6 22V2a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v20', 'M2 22h20', 'M10 6h4', 'M10 10h4', 'M10 14h4', 'M10 18h4'],
  },
  {
    name: 'map-pin',
    tags: ['location', 'place', 'marker', 'address', 'gps'],
    paths: ['M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z', 'M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  },
  {
    name: 'map',
    tags: ['navigation', 'location', 'directions'],
    paths: ['M1 6v16l7-4 8 4 7-4V2l-7 4-8-4-7 4z', 'M8 2v16', 'M16 6v16'],
  },
  {
    name: 'globe',
    tags: ['world', 'earth', 'international', 'planet'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
  },
  {
    name: 'compass',
    tags: ['navigation', 'direction', 'explore'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z'],
  },
  {
    name: 'navigation',
    tags: ['direction', 'arrow', 'gps', 'pointer'],
    paths: ['M3 11l19-9-9 19-2-8-8-2z'],
  },
  {
    name: 'warehouse',
    tags: ['storage', 'factory', 'industrial', 'depot'],
    paths: ['M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35z', 'M6 18h12', 'M6 14h12', 'M12 6v16'],
  },
];

const TOOLS = [
  {
    name: 'wrench',
    tags: ['tool', 'fix', 'repair', 'settings', 'spanner'],
    paths: ['M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z'],
  },
  {
    name: 'hammer',
    tags: ['tool', 'build', 'construct', 'nail'],
    paths: ['M15 12l-8.5 8.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L12 9', 'M17.64 15L22 10.64', 'M20.91 11.7l-1.25-1.25c-.6-.6-.93-1.4-.93-2.25V6.5l-4.99-3.39a2.2 2.2 0 0 0-2.47 0L9.83 4.3'],
  },
  {
    name: 'scissors',
    tags: ['cut', 'trim', 'clip', 'tool'],
    paths: ['M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M20 4L8.12 15.88', 'M14.47 14.48L20 20', 'M8.12 8.12L12 12'],
  },
  {
    name: 'paintbrush',
    tags: ['paint', 'art', 'design', 'brush', 'color'],
    paths: ['M18.37 2.63L14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3z', 'M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7'],
  },
  {
    name: 'ruler',
    tags: ['measure', 'dimension', 'size', 'length'],
    paths: ['M21.17 5.17l-2.34-2.34a2 2 0 0 0-2.83 0L2.83 16a2 2 0 0 0 0 2.83l2.34 2.34a2 2 0 0 0 2.83 0L21.17 8a2 2 0 0 0 0-2.83z', 'M16 7l-1.5 1.5', 'M13.5 4.5L12 6', 'M7 13.5L5.5 15', 'M10 10.5L8.5 12'],
  },
  {
    name: 'pen-tool',
    tags: ['design', 'vector', 'draw', 'bezier'],
    paths: ['M12 19l7-7 3 3-7 7-3-3z', 'M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z', 'M2 2l7.586 7.586', 'M11 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  },
  {
    name: 'eye',
    tags: ['view', 'see', 'visible', 'show', 'watch'],
    paths: ['M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  },
  {
    name: 'search',
    tags: ['find', 'magnify', 'look', 'zoom'],
    paths: ['M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M21 21l-4.35-4.35'],
  },
];

const MEDIA = [
  {
    name: 'camera',
    tags: ['photo', 'picture', 'capture', 'lens'],
    paths: ['M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z', 'M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
  },
  {
    name: 'music',
    tags: ['note', 'audio', 'song', 'sound'],
    paths: ['M9 18V5l12-2v13', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  },
  {
    name: 'play',
    tags: ['start', 'video', 'media', 'begin'],
    paths: ['M5 3l14 9-14 9V3z'],
  },
  {
    name: 'pause',
    tags: ['stop', 'media', 'hold', 'wait'],
    paths: ['M6 4h4v16H6z', 'M14 4h4v16h-4z'],
  },
  {
    name: 'stop-circle',
    tags: ['media', 'halt', 'end'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M9 9h6v6H9z'],
  },
  {
    name: 'skip-forward',
    tags: ['next', 'media', 'forward'],
    paths: ['M5 4l10 8-10 8V4z', 'M19 5v14'],
  },
  {
    name: 'volume',
    tags: ['speaker', 'sound', 'audio', 'loud'],
    paths: ['M11 5L6 9H2v6h4l5 4V5z', 'M19.07 4.93a10 10 0 0 1 0 14.14', 'M15.54 8.46a5 5 0 0 1 0 7.07'],
  },
  {
    name: 'volume-x',
    tags: ['mute', 'silent', 'no sound', 'quiet'],
    paths: ['M11 5L6 9H2v6h4l5 4V5z', 'M23 9l-6 6', 'M17 9l6 6'],
  },
  {
    name: 'mic',
    tags: ['microphone', 'record', 'voice', 'audio'],
    paths: ['M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z', 'M19 10v2a7 7 0 0 1-14 0v-2', 'M12 19v4', 'M8 23h8'],
  },
  {
    name: 'image',
    tags: ['picture', 'photo', 'gallery'],
    paths: ['M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z', 'M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', 'M21 15l-5-5L5 21'],
  },
];

const FILE_DOCUMENT = [
  {
    name: 'file',
    tags: ['document', 'page', 'paper'],
    paths: ['M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z', 'M13 2v7h7'],
  },
  {
    name: 'file-text',
    tags: ['document', 'page', 'paper', 'text'],
    paths: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M16 13H8', 'M16 17H8', 'M10 9H8'],
  },
  {
    name: 'folder',
    tags: ['directory', 'organize', 'storage'],
    paths: ['M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z'],
  },
  {
    name: 'folder-open',
    tags: ['directory', 'browse', 'explore'],
    paths: ['M5 19a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4l2 2h4a2 2 0 0 1 2 2v1', 'M20.27 9H7.73a1 1 0 0 0-1 .8l-1.46 7.34A1 1 0 0 0 6.27 19h12.46a1 1 0 0 0 1-.86l1.28-7.34a1 1 0 0 0-1-1.14z'],
  },
  {
    name: 'book',
    tags: ['read', 'library', 'education', 'manual'],
    paths: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
  },
  {
    name: 'book-open',
    tags: ['read', 'reading', 'education', 'study'],
    paths: ['M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z', 'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'],
  },
  {
    name: 'printer',
    tags: ['print', 'output', 'paper', 'device'],
    paths: ['M6 9V2h12v7', 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2', 'M6 14h12v8H6z'],
  },
  {
    name: 'save',
    tags: ['floppy', 'disk', 'store', 'download'],
    paths: ['M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z', 'M17 21v-8H7v8', 'M7 3v5h8'],
  },
  {
    name: 'download',
    tags: ['save', 'export', 'get', 'install'],
    paths: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
  },
  {
    name: 'upload',
    tags: ['share', 'import', 'send', 'publish'],
    paths: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M17 8l-5-5-5 5', 'M12 3v12'],
  },
];

const TIME = [
  {
    name: 'clock',
    tags: ['time', 'watch', 'schedule', 'hour'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 6v6l4 2'],
  },
  {
    name: 'calendar',
    tags: ['date', 'schedule', 'event', 'day', 'month'],
    paths: ['M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z', 'M16 2v4', 'M8 2v4', 'M3 10h18'],
  },
  {
    name: 'timer',
    tags: ['stopwatch', 'countdown', 'time'],
    paths: ['M12 5a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 9v5l3 3', 'M10 2h4', 'M22 7l-2-2'],
  },
  {
    name: 'hourglass',
    tags: ['time', 'wait', 'loading', 'sand', 'timer'],
    paths: ['M5 22h14', 'M5 2h14', 'M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22', 'M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2'],
  },
  {
    name: 'alarm-clock',
    tags: ['wake', 'reminder', 'alert', 'morning'],
    paths: ['M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M12 10v4l2 2', 'M4 3L1 6', 'M20 3l3 3'],
  },
  {
    name: 'watch',
    tags: ['time', 'wrist', 'wearable'],
    paths: ['M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M12 10v2l1 1', 'M16.51 17.35l-.35 3.83a2 2 0 0 1-2 1.82H9.83a2 2 0 0 1-2-1.82l-.35-3.83m.01-10.7l.35-3.83A2 2 0 0 1 9.83 1h4.35a2 2 0 0 1 2 1.82l.35 3.83'],
  },
  {
    name: 'history',
    tags: ['time', 'undo', 'past', 'recent'],
    paths: ['M1 4v6h6', 'M3.51 15a9 9 0 1 0 2.13-9.36L1 10'],
  },
];

const WEATHER = [
  {
    name: 'cloud-rain',
    tags: ['rain', 'weather', 'storm', 'precipitation'],
    paths: ['M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25', 'M16 14v6', 'M8 14v6', 'M12 16v6'],
  },
  {
    name: 'cloud-snow',
    tags: ['snow', 'weather', 'winter', 'cold'],
    paths: ['M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.25', 'M8 16h.01', 'M8 20h.01', 'M12 18h.01', 'M12 22h.01', 'M16 16h.01', 'M16 20h.01'],
  },
  {
    name: 'cloud-lightning',
    tags: ['thunder', 'storm', 'weather', 'electric'],
    paths: ['M19 16.9A5 5 0 0 0 18 7h-1.26a8 8 0 1 0-11.62 9', 'M13 11l-4 6h6l-4 6'],
  },
  {
    name: 'wind',
    tags: ['weather', 'breeze', 'air', 'blow'],
    paths: ['M9.59 4.59A2 2 0 1 1 11 8H2', 'M12.59 19.41A2 2 0 1 0 14 16H2', 'M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2'],
  },
  {
    name: 'cloud-sun',
    tags: ['partly cloudy', 'weather', 'day'],
    paths: ['M12 2v2', 'M4.93 4.93l1.41 1.41', 'M20 12h2', 'M19.07 4.93l-1.41 1.41', 'M15.947 12.65a4 4 0 0 0-5.925-4.128', 'M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z'],
  },
  {
    name: 'cloud-fog',
    tags: ['mist', 'haze', 'weather', 'fog'],
    paths: ['M20 16.2A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25', 'M8 19h8', 'M8 23h8'],
  },
  {
    name: 'sunrise',
    tags: ['dawn', 'morning', 'weather', 'day'],
    paths: ['M17 18a5 5 0 0 0-10 0', 'M12 2v7', 'M4.22 10.22l1.42 1.42', 'M1 18h2', 'M21 18h2', 'M18.36 11.64l1.42-1.42', 'M23 22H1', 'M8 6l4-4 4 4'],
  },
  {
    name: 'sunset',
    tags: ['dusk', 'evening', 'weather'],
    paths: ['M17 18a5 5 0 0 0-10 0', 'M12 9v7', 'M4.22 10.22l1.42 1.42', 'M1 18h2', 'M21 18h2', 'M18.36 11.64l1.42-1.42', 'M23 22H1', 'M16 5l-4 4-4-4'],
  },
  {
    name: 'umbrella',
    tags: ['rain', 'protection', 'weather'],
    paths: ['M23 12a11.05 11.05 0 0 0-22 0zm-5 7a3 3 0 0 1-6 0', 'M12 2v10'],
  },
];

const SHAPES_PATTERNS = [
  {
    name: 'circle',
    tags: ['round', 'shape', 'ellipse', 'ring'],
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z'],
  },
  {
    name: 'square',
    tags: ['rectangle', 'shape', 'box'],
    paths: ['M3 3h18v18H3z'],
  },
  {
    name: 'triangle',
    tags: ['shape', 'pyramid', 'delta'],
    paths: ['M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z'],
  },
  {
    name: 'star',
    tags: ['favorite', 'rating', 'bookmark', 'important'],
    paths: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
  },
  {
    name: 'hexagon',
    tags: ['shape', 'six', 'polygon', 'honeycomb'],
    paths: ['M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z'],
  },
  {
    name: 'diamond',
    tags: ['shape', 'rhombus', 'gem'],
    paths: ['M12 2l10 10-10 10L2 12 12 2z'],
  },
  {
    name: 'pentagon',
    tags: ['shape', 'five', 'polygon'],
    paths: ['M12 2l9.09 6.6-3.47 10.67H6.38L2.91 8.6 12 2z'],
  },
  {
    name: 'octagon',
    tags: ['shape', 'stop sign', 'eight'],
    paths: ['M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86L7.86 2z'],
  },
  {
    name: 'heart-shape',
    tags: ['love', 'valentine', 'romantic'],
    paths: ['M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z'],
  },
  {
    name: 'cross',
    tags: ['plus', 'medical', 'shape', 'add'],
    paths: ['M8 2h8v8h6v4h-6v8H8v-8H2v-4h6V2z'],
  },
  {
    name: 'rounded-square',
    tags: ['shape', 'box', 'rounded'],
    paths: ['M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z'],
  },
];

// =============================================================================
// BUILD THE ICON LIBRARY
// =============================================================================

const CATEGORY_MAP = {
  'Arrows & Direction': ARROWS_DIRECTION,
  'Symbols & Signs': SYMBOLS_SIGNS,
  'Communication': COMMUNICATION,
  'Objects': OBJECTS,
  'Food & Drink': FOOD_DRINK,
  'Nature': NATURE,
  'Transport': TRANSPORT,
  'People & Body': PEOPLE_BODY,
  'Tech': TECH,
  'Commerce': COMMERCE,
  'Medical': MEDICAL,
  'Building & Location': BUILDING_LOCATION,
  'Tools': TOOLS,
  'Media': MEDIA,
  'File & Document': FILE_DOCUMENT,
  'Time': TIME,
  'Weather': WEATHER,
  'Shapes & Patterns': SHAPES_PATTERNS,
};

/**
 * The full categorized icon library.
 * Structure: { [categoryName]: Array<{ name, category, tags, paths }> }
 */
export const ICON_LIBRARY = {};

for (const [category, icons] of Object.entries(CATEGORY_MAP)) {
  ICON_LIBRARY[category] = icons.map(icon => ({
    ...icon,
    category,
  }));
}

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Get a flat array of all icons across all categories.
 * @returns {Array<{name: string, category: string, tags: string[], paths: string[]}>}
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
 * @param {string} category - Category name (e.g., "Arrows & Direction")
 * @returns {Array<{name: string, category: string, tags: string[], paths: string[]}>}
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
 * @returns {Array<{name: string, category: string, tags: string[], paths: string[]}>}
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
 * Generate a complete SVG string from icon data.
 * @param {Object} icon - Icon object with paths array
 * @param {number} [size=24] - Width and height of the SVG
 * @param {string} [color='currentColor'] - Stroke color
 * @param {number} [strokeWidth=2] - Stroke width
 * @returns {string} Complete SVG markup
 */
export function getIconSvg(icon, size = 24, color = 'currentColor', strokeWidth = 2) {
  if (!icon || !icon.paths) return '';

  const pathElements = icon.paths
    .map(d => `<path d="${d}"/>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${pathElements}</svg>`;
}
