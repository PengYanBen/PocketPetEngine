/**
 * Generate all Pikachu animation SVG frames with transparent backgrounds,
 * no debug text, and improved pixel-art-style rendering.
 *
 * Usage: node tools/generate_animation_frames.js
 */
const fs = require('fs');
const path = require('path');

const BASE_DIR = path.join(__dirname, '..', 'pets', 'pikachu', 'animations');

// Color palette
const YELLOW = '#F9D649';
const YELLOW_DARK = '#E8C020';
const BLACK = '#2A2A2A';
const CHEEK = '#FF4444';
const CHEEK_LIGHT = '#FF6B6B';
const BROWN = '#8B4513';
const WHITE = '#FFFFFF';
const TAIL_BROWN = '#9B6914';

// Helper: build a Pikachu SVG with given pose parameters
function pikachuSVG(opts = {}) {
  const {
    bodyY = 44,
    headY = 30,
    earLeftRot = 0,
    earRightRot = 0,
    earLeftTrans = { x: 24, y: 22 },
    earRightTrans = { x: 40, y: 22 },
    eyeType = 'normal', // normal, happy, closed, wide, spiral
    cheekR = 3,
    cheekY = 33,
    mouthType = 'smile', // smile, open, line, wide
    armLeftRot = 15,
    armRightRot = -15,
    armLeftX = 20,
    armLeftY = 42,
    armRightX = 44,
    armRightY = 42,
    legLeftX = 26,
    legLeftY = 54,
    legRightX = 38,
    legRightY = 54,
    legType = 'normal', // normal, walkLeft, walkRight, runLeft, runRight, jump
    tailRot = 0,
    tailTrans = { x: 46, y: 46 },
    extraElements = '',
    bodyRX = 14,
    bodyRY = 12,
  } = opts;

  // Eyes
  let eyes = '';
  if (eyeType === 'normal') {
    eyes = `
  <circle cx="28" cy="${headY - 1}" r="2.5" fill="${BLACK}"/>
  <circle cx="27.5" cy="${headY - 1.5}" r="0.8" fill="${WHITE}"/>
  <circle cx="36" cy="${headY - 1}" r="2.5" fill="${BLACK}"/>
  <circle cx="36.5" cy="${headY - 1.5}" r="0.8" fill="${WHITE}"/>`;
  } else if (eyeType === 'happy') {
    eyes = `
  <path d="M 25 ${headY - 2} Q 28 ${headY - 4} 31 ${headY - 2}" stroke="${BLACK}" stroke-width="1.5" fill="none"/>
  <path d="M 33 ${headY - 2} Q 36 ${headY - 4} 39 ${headY - 2}" stroke="${BLACK}" stroke-width="1.5" fill="none"/>`;
  } else if (eyeType === 'closed') {
    eyes = `
  <rect x="25" y="${headY - 1}" width="6" height="1.5" rx="0.5" fill="${BLACK}"/>
  <rect x="33" y="${headY - 1}" width="6" height="1.5" rx="0.5" fill="${BLACK}"/>`;
  } else if (eyeType === 'wide') {
    eyes = `
  <circle cx="28" cy="${headY - 1}" r="3.5" fill="${BLACK}"/>
  <circle cx="27" cy="${headY - 2}" r="1" fill="${WHITE}"/>
  <circle cx="36" cy="${headY - 1}" r="3.5" fill="${BLACK}"/>
  <circle cx="37" cy="${headY - 2}" r="1" fill="${WHITE}"/>`;
  } else if (eyeType === 'spiral') {
    eyes = `
  <circle cx="28" cy="${headY - 1}" r="3" fill="none" stroke="${BLACK}" stroke-width="1"/>
  <circle cx="28" cy="${headY - 1}" r="1.5" fill="none" stroke="${BLACK}" stroke-width="1"/>
  <circle cx="36" cy="${headY - 1}" r="3" fill="none" stroke="${BLACK}" stroke-width="1"/>
  <circle cx="36" cy="${headY - 1}" r="1.5" fill="none" stroke="${BLACK}" stroke-width="1"/>`;
  }

  // Mouth
  let mouth = '';
  if (mouthType === 'smile') {
    mouth = `<path d="M 30 ${cheekY + 1} Q 32 ${cheekY + 3} 34 ${cheekY + 1}" stroke="${BLACK}" stroke-width="1" fill="none"/>`;
  } else if (mouthType === 'open') {
    mouth = `<ellipse cx="32" cy="${cheekY + 1}" rx="2.5" ry="3" fill="${BLACK}"/>`;
  } else if (mouthType === 'line') {
    mouth = `<line x1="30" y1="${cheekY + 1}" x2="34" y2="${cheekY + 1}" stroke="${BLACK}" stroke-width="1"/>`;
  } else if (mouthType === 'wide') {
    mouth = `<path d="M 28 ${cheekY + 1} Q 32 ${cheekY + 4} 36 ${cheekY + 1}" stroke="${BLACK}" stroke-width="1" fill="${BLACK}"/>`;
  }

  // Legs
  let legs = '';
  if (legType === 'normal') {
    legs = `
  <ellipse cx="${legLeftX}" cy="${legLeftY}" rx="4" ry="3" fill="${YELLOW}"/>
  <ellipse cx="${legRightX}" cy="${legRightY}" rx="4" ry="3" fill="${YELLOW}"/>`;
  } else if (legType === 'walkLeft') {
    legs = `
  <ellipse cx="${legLeftX - 3}" cy="${legLeftY}" rx="4" ry="3" fill="${YELLOW}"/>
  <ellipse cx="${legRightX + 2}" cy="${legRightY}" rx="4" ry="3" fill="${YELLOW}"/>`;
  } else if (legType === 'walkRight') {
    legs = `
  <ellipse cx="${legLeftX + 2}" cy="${legLeftY}" rx="4" ry="3" fill="${YELLOW}"/>
  <ellipse cx="${legRightX - 3}" cy="${legRightY}" rx="4" ry="3" fill="${YELLOW}"/>`;
  } else if (legType === 'runLeft') {
    legs = `
  <ellipse cx="${legLeftX - 5}" cy="${legLeftY - 1}" rx="4" ry="3" fill="${YELLOW}"/>
  <ellipse cx="${legRightX + 3}" cy="${legRightY + 1}" rx="4" ry="3" fill="${YELLOW}"/>`;
  } else if (legType === 'runRight') {
    legs = `
  <ellipse cx="${legLeftX + 3}" cy="${legLeftY + 1}" rx="4" ry="3" fill="${YELLOW}"/>
  <ellipse cx="${legRightX - 5}" cy="${legRightY - 1}" rx="4" ry="3" fill="${YELLOW}"/>`;
  } else if (legType === 'jump') {
    legs = `
  <ellipse cx="${legLeftX}" cy="${legLeftY + 2}" rx="3" ry="2" fill="${YELLOW}"/>
  <ellipse cx="${legRightX}" cy="${legRightY + 2}" rx="3" ry="2" fill="${YELLOW}"/>`;
  } else if (legType === 'crouch') {
    legs = `
  <ellipse cx="${legLeftX - 2}" cy="${legLeftY + 1}" rx="5" ry="2.5" fill="${YELLOW}"/>
  <ellipse cx="${legRightX + 2}" cy="${legRightY + 1}" rx="5" ry="2.5" fill="${YELLOW}"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <!-- Body -->
  <ellipse cx="32" cy="${bodyY}" rx="${bodyRX}" ry="${bodyRY}" fill="${YELLOW}"/>
  <!-- Head -->
  <circle cx="32" cy="${headY}" r="12" fill="${YELLOW}"/>
  <!-- Left ear -->
  <g transform="translate(${earLeftTrans.x}, ${earLeftTrans.y}) rotate(${earLeftRot})">
    <polygon points="0,0 -4,-12 4,-2" fill="${YELLOW}"/>
    <polygon points="-2,-8 -4,-12 1,-6" fill="${BLACK}"/>
  </g>
  <!-- Right ear -->
  <g transform="translate(${earRightTrans.x}, ${earRightTrans.y}) rotate(${earRightRot})">
    <polygon points="0,0 4,-12 -4,-2" fill="${YELLOW}"/>
    <polygon points="2,-8 4,-12 -1,-6" fill="${BLACK}"/>
  </g>
  <!-- Eyes -->${eyes}
  <!-- Cheeks -->
  <circle cx="22" cy="${cheekY}" r="${cheekR}" fill="${CHEEK}"/>
  <circle cx="42" cy="${cheekY}" r="${cheekR}" fill="${CHEEK}"/>
  <!-- Mouth -->${mouth}
  <!-- Arms -->
  <ellipse cx="${armLeftX}" cy="${armLeftY}" rx="3" ry="5" fill="${YELLOW}" transform="rotate(${armLeftRot} ${armLeftX} ${armLeftY})"/>
  <ellipse cx="${armRightX}" cy="${armRightY}" rx="3" ry="5" fill="${YELLOW}" transform="rotate(${armRightRot} ${armRightX} ${armRightY})"/>
  <!-- Legs -->${legs}
  <!-- Tail -->
  <g transform="translate(${tailTrans.x}, ${tailTrans.y}) rotate(${tailRot})">
    <polygon points="0,0 8,-6 4,2 12,-4 6,6" fill="${YELLOW}"/>
    <rect x="-2" y="-1" width="4" height="3" fill="${TAIL_BROWN}"/>
  </g>${extraElements}
</svg>`;
}

// Animation definitions
const animations = {
  idle: [
    { bodyY: 44, headY: 30, cheekY: 33, mouthType: 'smile' },
    { bodyY: 45, headY: 31, cheekY: 34, mouthType: 'smile' },
    { bodyY: 44, headY: 30, cheekY: 33, mouthType: 'smile' },
    { bodyY: 43, headY: 29, cheekY: 32, mouthType: 'smile' },
  ],
  walk: [
    { bodyY: 43, headY: 29, cheekY: 32, mouthType: 'line', legType: 'walkLeft', earLeftRot: 6, earRightRot: -6, tailRot: 10 },
    { bodyY: 44, headY: 30, cheekY: 33, mouthType: 'line', legType: 'normal', earLeftRot: 0, earRightRot: 0, tailRot: 0 },
    { bodyY: 43, headY: 29, cheekY: 32, mouthType: 'line', legType: 'walkRight', earLeftRot: -6, earRightRot: 6, tailRot: -10 },
    { bodyY: 44, headY: 30, cheekY: 33, mouthType: 'line', legType: 'normal', earLeftRot: 0, earRightRot: 0, tailRot: 0 },
  ],
  run: [
    { bodyY: 42, headY: 28, cheekY: 31, mouthType: 'wide', legType: 'runLeft', earLeftRot: 15, earRightRot: -15, tailRot: 20, armLeftRot: 30, armRightRot: -30 },
    { bodyY: 43, headY: 29, cheekY: 32, mouthType: 'wide', legType: 'normal', earLeftRot: 8, earRightRot: -8, tailRot: 10, armLeftRot: 20, armRightRot: -20 },
    { bodyY: 42, headY: 28, cheekY: 31, mouthType: 'wide', legType: 'runRight', earLeftRot: -15, earRightRot: 15, tailRot: -20, armLeftRot: 30, armRightRot: -30 },
    { bodyY: 43, headY: 29, cheekY: 32, mouthType: 'wide', legType: 'normal', earLeftRot: -8, earRightRot: 8, tailRot: -10, armLeftRot: 20, armRightRot: -20 },
  ],
  eat: [
    { bodyY: 44, headY: 30, cheekY: 33, mouthType: 'open', extraElements: '\n  <circle cx="32" cy="40" r="4" fill="#e74c3c"/>' },
    { bodyY: 44, headY: 30, cheekY: 33, mouthType: 'smile', extraElements: '\n  <circle cx="32" cy="40" r="3" fill="#e74c3c"/>' },
    { bodyY: 44, headY: 30, cheekY: 33, mouthType: 'smile' },
  ],
  happy: [
    { bodyY: 38, headY: 24, cheekY: 27, eyeType: 'happy', cheekR: 4, earLeftRot: 10, earRightRot: -10, tailRot: 20, armLeftRot: 45, armRightRot: -45, armLeftX: 17, armLeftY: 36, armRightX: 47, armRightY: 36 },
    { bodyY: 34, headY: 20, cheekY: 23, eyeType: 'happy', cheekR: 4, earLeftRot: 15, earRightRot: -15, tailRot: 30, armLeftRot: 60, armRightRot: -60, armLeftX: 15, armLeftY: 32, armRightX: 49, armRightY: 32 },
    { bodyY: 40, headY: 26, cheekY: 29, eyeType: 'happy', cheekR: 4, earLeftRot: 5, earRightRot: -5, tailRot: 10, armLeftRot: 30, armRightRot: -30, armLeftX: 19, armLeftY: 38, armRightX: 45, armRightY: 38 },
  ],
  sleep: [
    { bodyY: 46, headY: 32, cheekY: 35, eyeType: 'closed', mouthType: 'line', earLeftRot: -15, earRightRot: 15, extraElements: '\n  <text x="44" y="18" font-family="monospace" font-size="8" fill="#aaa">z</text>' },
    { bodyY: 47, headY: 33, cheekY: 36, eyeType: 'closed', mouthType: 'line', earLeftRot: -15, earRightRot: 15, extraElements: '\n  <text x="44" y="16" font-family="monospace" font-size="10" fill="#aaa">Z</text>' },
    { bodyY: 45, headY: 31, cheekY: 34, eyeType: 'closed', mouthType: 'line', earLeftRot: -15, earRightRot: 15, extraElements: '\n  <text x="44" y="18" font-family="monospace" font-size="8" fill="#aaa">z</text>' },
  ],
  scared: [
    { bodyY: 40, headY: 26, cheekY: 29, eyeType: 'wide', cheekR: 2, mouthType: 'open', earLeftRot: -20, earRightRot: 20, tailRot: -25, armLeftRot: 25, armRightRot: -25, armLeftX: 18, armLeftY: 38, armRightX: 46, armRightY: 38 },
    { bodyY: 40, headY: 26, cheekY: 29, eyeType: 'wide', cheekR: 2, mouthType: 'open', earLeftRot: -25, earRightRot: 25, tailRot: -30, armLeftRot: 30, armRightRot: -30, armLeftX: 17, armLeftY: 38, armRightX: 47, armRightY: 38 },
    { bodyY: 40, headY: 26, cheekY: 29, eyeType: 'wide', cheekR: 2, mouthType: 'open', earLeftRot: -20, earRightRot: 20, tailRot: -25, armLeftRot: 25, armRightRot: -25, armLeftX: 18, armLeftY: 38, armRightX: 46, armRightY: 38 },
  ],
  jump: [
    { bodyY: 48, headY: 34, cheekY: 37, mouthType: 'smile', legType: 'crouch', earLeftRot: -5, earRightRot: 5, tailRot: -10, armLeftRot: 10, armRightRot: -10 },
    { bodyY: 36, headY: 22, cheekY: 25, eyeType: 'happy', mouthType: 'smile', legType: 'jump', earLeftRot: 10, earRightRot: -10, tailRot: 25, armLeftRot: 50, armRightRot: -50, armLeftX: 16, armLeftY: 34, armRightX: 48, armRightY: 34 },
    { bodyY: 44, headY: 30, cheekY: 33, mouthType: 'smile', legType: 'crouch', earLeftRot: -5, earRightRot: 5, tailRot: -5, armLeftRot: 20, armRightRot: -20 },
  ],
  dizzy: [
    { bodyY: 42, headY: 28, cheekY: 31, eyeType: 'spiral', mouthType: 'open', earLeftRot: -10, earRightRot: 10, tailRot: -15, extraElements: '\n  <circle cx="32" cy="18" r="2" fill="none" stroke="#aaa" stroke-width="0.5"/>' },
    { bodyY: 42, headY: 28, cheekY: 31, eyeType: 'spiral', mouthType: 'open', earLeftRot: 10, earRightRot: -10, tailRot: 15, extraElements: '\n  <circle cx="32" cy="16" r="2" fill="none" stroke="#aaa" stroke-width="0.5"/>' },
    { bodyY: 42, headY: 28, cheekY: 31, eyeType: 'spiral', mouthType: 'open', earLeftRot: -5, earRightRot: 5, tailRot: -5, extraElements: '\n  <circle cx="32" cy="18" r="2" fill="none" stroke="#aaa" stroke-width="0.5"/>' },
  ],
};

// Generate all frames
for (const [animName, frames] of Object.entries(animations)) {
  const dir = path.join(BASE_DIR, animName);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  for (let i = 0; i < frames.length; i++) {
    const svg = pikachuSVG(frames[i]);
    const filePath = path.join(dir, `frame-${i}.svg`);
    fs.writeFileSync(filePath, svg);
  }
  console.log(`Generated ${frames.length} frames for ${animName}`);
}

// Generate manifest.json
const manifest = {
  animations: [
    { id: 'idle', frames: ['pets/pikachu/animations/idle/frame-0.svg', 'pets/pikachu/animations/idle/frame-1.svg', 'pets/pikachu/animations/idle/frame-2.svg', 'pets/pikachu/animations/idle/frame-3.svg'], fps: 6, loop: true, priority: 1, interruptible: true, nextAnimation: null, anchorX: 32, anchorY: 32 },
    { id: 'walk', frames: ['pets/pikachu/animations/walk/frame-0.svg', 'pets/pikachu/animations/walk/frame-1.svg', 'pets/pikachu/animations/walk/frame-2.svg', 'pets/pikachu/animations/walk/frame-3.svg'], fps: 8, loop: true, priority: 2, interruptible: true, nextAnimation: null, anchorX: 32, anchorY: 32 },
    { id: 'run', frames: ['pets/pikachu/animations/run/frame-0.svg', 'pets/pikachu/animations/run/frame-1.svg', 'pets/pikachu/animations/run/frame-2.svg', 'pets/pikachu/animations/run/frame-3.svg'], fps: 12, loop: true, priority: 3, interruptible: true, nextAnimation: null, anchorX: 32, anchorY: 32 },
    { id: 'jump', frames: ['pets/pikachu/animations/jump/frame-0.svg', 'pets/pikachu/animations/jump/frame-1.svg', 'pets/pikachu/animations/jump/frame-2.svg'], fps: 8, loop: false, priority: 5, interruptible: false, nextAnimation: 'idle', anchorX: 32, anchorY: 32 },
    { id: 'eat', frames: ['pets/pikachu/animations/eat/frame-0.svg', 'pets/pikachu/animations/eat/frame-1.svg', 'pets/pikachu/animations/eat/frame-2.svg'], fps: 6, loop: false, priority: 5, interruptible: false, nextAnimation: 'idle', anchorX: 32, anchorY: 32 },
    { id: 'happy', frames: ['pets/pikachu/animations/happy/frame-0.svg', 'pets/pikachu/animations/happy/frame-1.svg', 'pets/pikachu/animations/happy/frame-2.svg'], fps: 8, loop: false, priority: 5, interruptible: false, nextAnimation: 'idle', anchorX: 32, anchorY: 32 },
    { id: 'sleep', frames: ['pets/pikachu/animations/sleep/frame-0.svg', 'pets/pikachu/animations/sleep/frame-1.svg', 'pets/pikachu/animations/sleep/frame-2.svg'], fps: 4, loop: true, priority: 1, interruptible: true, nextAnimation: null, anchorX: 32, anchorY: 32 },
    { id: 'scared', frames: ['pets/pikachu/animations/scared/frame-0.svg', 'pets/pikachu/animations/scared/frame-1.svg', 'pets/pikachu/animations/scared/frame-2.svg'], fps: 10, loop: false, priority: 5, interruptible: false, nextAnimation: 'idle', anchorX: 32, anchorY: 32 },
    { id: 'dizzy', frames: ['pets/pikachu/animations/dizzy/frame-0.svg', 'pets/pikachu/animations/dizzy/frame-1.svg', 'pets/pikachu/animations/dizzy/frame-2.svg'], fps: 6, loop: false, priority: 5, interruptible: false, nextAnimation: 'idle', anchorX: 32, anchorY: 32 },
  ],
};

fs.writeFileSync(path.join(BASE_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log('Generated manifest.json with', manifest.animations.length, 'animations');
