// Generate SVG Pikachu animation frames as placeholder assets
// Each frame has real pose changes (body position, ear angle, eye state, mouth state, etc.)
// These are explicitly labeled as placeholder assets for technical validation
// SVG format chosen because: Python env unavailable + canvas npm package install failed

const fs = require('fs');
const path = require('path');

const OUTPUT_BASE = path.join(__dirname, '..', 'pets', 'pikachu', 'animations');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function generateSVG(filePath, options = {}) {
  const {
    bodyCY = 36, // body center Y (breathing offset)
    earLeftTransform = '',
    earRightTransform = '',
    eyeState = 'open', // open, half, closed
    mouthState = 'smile', // smile, open, neutral
    cheekR = 3,
    armOffsetX = 0,
    legOffsetY = 0,
    tailTransform = '',
    extraElements = '',
    label = '',
  } = options;

  // Eye rendering
  let leftEye, rightEye;
  if (eyeState === 'open') {
    leftEye = `<circle cx="28" cy="29" r="2.5" fill="#000"/><circle cx="27.5" cy="28.5" r="0.8" fill="#fff"/>`;
    rightEye = `<circle cx="36" cy="29" r="2.5" fill="#000"/><circle cx="36.5" cy="28.5" r="0.8" fill="#fff"/>`;
  } else if (eyeState === 'half') {
    leftEye = `<rect x="25" y="28.5" width="6" height="1.5" fill="#000"/>`;
    rightEye = `<rect x="33" y="28.5" width="6" height="1.5" fill="#000"/>`;
  } else { // closed
    leftEye = `<rect x="25" y="29" width="6" height="1" fill="#000"/>`;
    rightEye = `<rect x="33" y="29" width="6" height="1" fill="#000"/>`;
  }

  // Mouth rendering
  let mouth;
  if (mouthState === 'smile') {
    mouth = `<path d="M 30 33 Q 32 35 34 33" stroke="#000" stroke-width="1" fill="none"/>`;
  } else if (mouthState === 'open') {
    mouth = `<ellipse cx="32" cy="34" rx="2" ry="3" fill="#000"/>`;
  } else { // neutral
    mouth = `<line x1="30" y1="33" x2="34" y2="33" stroke="#000" stroke-width="1"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#ffffff"/>
  <!-- Body -->
  <ellipse cx="32" cy="${bodyCY + 8}" rx="14" ry="12" fill="#ffd700"/>
  <!-- Head -->
  <circle cx="32" cy="${bodyCY - 6}" r="12" fill="#ffd700"/>
  <!-- Left ear -->
  <g transform="translate(24, ${bodyCY - 14}) ${earLeftTransform}">
    <polygon points="0,0 -4,-12 4,-2" fill="#ffd700"/>
    <polygon points="-2,-8 -4,-12 1,-6" fill="#000"/>
  </g>
  <!-- Right ear -->
  <g transform="translate(40, ${bodyCY - 14}) ${earRightTransform}">
    <polygon points="0,0 4,-12 -4,-2" fill="#ffd700"/>
    <polygon points="2,-8 4,-12 -1,-6" fill="#000"/>
  </g>
  <!-- Eyes -->
  ${leftEye}
  ${rightEye}
  <!-- Cheeks -->
  <circle cx="22" cy="${bodyCY - 3}" r="${cheekR}" fill="#ff4444"/>
  <circle cx="42" cy="${bodyCY - 3}" r="${cheekR}" fill="#ff4444"/>
  <!-- Mouth -->
  ${mouth}
  <!-- Arms -->
  <ellipse cx="${20 + armOffsetX}" cy="${bodyCY + 6}" rx="3" ry="5" fill="#ffd700" transform="rotate(15 ${20 + armOffsetX} ${bodyCY + 6})"/>
  <ellipse cx="${44 - armOffsetX}" cy="${bodyCY + 6}" rx="3" ry="5" fill="#ffd700" transform="rotate(-15 ${44 - armOffsetX} ${bodyCY + 6})"/>
  <!-- Legs -->
  <ellipse cx="26" cy="${bodyCY + 18 + legOffsetY}" rx="4" ry="3" fill="#ffd700"/>
  <ellipse cx="38" cy="${bodyCY + 18 + legOffsetY}" rx="4" ry="3" fill="#ffd700"/>
  <!-- Tail -->
  <g transform="translate(46, ${bodyCY + 10}) ${tailTransform}">
    <polygon points="0,0 6,-4 4,2 10,-2 6,4" fill="#ffd700"/>
    <rect x="-2" y="-1" width="4" height="3" fill="#8b4513"/>
  </g>
  ${extraElements}
  ${label ? `<text x="12" y="60" font-family="monospace" font-size="5" fill="#666">${label}</text>` : ''}
</svg>`;

  fs.writeFileSync(filePath, svg);
}

// IDLE animation - breathing and blinking (4 frames)
function generateIdleFrames() {
  const dir = path.join(OUTPUT_BASE, 'idle');
  ensureDir(dir);

  generateSVG(path.join(dir, 'frame-0.svg'), {
    bodyCY: 36, eyeState: 'open', mouthState: 'smile',
    label: 'IDLE-0',
  });
  generateSVG(path.join(dir, 'frame-1.svg'), {
    bodyCY: 35, earLeftTransform: 'rotate(3)', earRightTransform: 'rotate(-3)',
    eyeState: 'open', mouthState: 'smile', tailTransform: 'rotate(5)',
    label: 'IDLE-1',
  });
  generateSVG(path.join(dir, 'frame-2.svg'), {
    bodyCY: 36, eyeState: 'half', mouthState: 'smile',
    label: 'IDLE-2',
  });
  generateSVG(path.join(dir, 'frame-3.svg'), {
    bodyCY: 36, earLeftTransform: 'rotate(-3)', earRightTransform: 'rotate(3)',
    eyeState: 'closed', mouthState: 'neutral', tailTransform: 'rotate(-5)',
    label: 'IDLE-3',
  });
}

// WALK animation - walking motion (4 frames)
function generateWalkFrames() {
  const dir = path.join(OUTPUT_BASE, 'walk');
  ensureDir(dir);

  generateSVG(path.join(dir, 'frame-0.svg'), {
    bodyCY: 35, earLeftTransform: 'rotate(6)', earRightTransform: 'rotate(-6)',
    eyeState: 'open', mouthState: 'neutral', legOffsetY: -2, armOffsetX: 1,
    tailTransform: 'rotate(10)', label: 'WALK-0',
  });
  generateSVG(path.join(dir, 'frame-1.svg'), {
    bodyCY: 36, eyeState: 'open', mouthState: 'neutral',
    legOffsetY: 0, label: 'WALK-1',
  });
  generateSVG(path.join(dir, 'frame-2.svg'), {
    bodyCY: 35, earLeftTransform: 'rotate(-6)', earRightTransform: 'rotate(6)',
    eyeState: 'open', mouthState: 'neutral', legOffsetY: -2, armOffsetX: -1,
    tailTransform: 'rotate(-10)', label: 'WALK-2',
  });
  generateSVG(path.join(dir, 'frame-3.svg'), {
    bodyCY: 36, eyeState: 'open', mouthState: 'neutral',
    legOffsetY: 0, label: 'WALK-3',
  });
}

// RUN animation - faster running (4 frames)
function generateRunFrames() {
  const dir = path.join(OUTPUT_BASE, 'run');
  ensureDir(dir);

  generateSVG(path.join(dir, 'frame-0.svg'), {
    bodyCY: 33, earLeftTransform: 'rotate(15)', earRightTransform: 'rotate(-10)',
    eyeState: 'open', mouthState: 'open', legOffsetY: -3, armOffsetX: 2,
    tailTransform: 'rotate(25)', label: 'RUN-0',
  });
  generateSVG(path.join(dir, 'frame-1.svg'), {
    bodyCY: 31, earLeftTransform: 'rotate(10)', earRightTransform: 'rotate(-15)',
    eyeState: 'open', mouthState: 'open', legOffsetY: -1, armOffsetX: 1,
    tailTransform: 'rotate(15)', label: 'RUN-1',
  });
  generateSVG(path.join(dir, 'frame-2.svg'), {
    bodyCY: 33, earLeftTransform: 'rotate(-10)', earRightTransform: 'rotate(15)',
    eyeState: 'open', mouthState: 'open', legOffsetY: -3, armOffsetX: -2,
    tailTransform: 'rotate(-25)', label: 'RUN-2',
  });
  generateSVG(path.join(dir, 'frame-3.svg'), {
    bodyCY: 31, earLeftTransform: 'rotate(-15)', earRightTransform: 'rotate(10)',
    eyeState: 'open', mouthState: 'open', legOffsetY: -1, armOffsetX: -1,
    tailTransform: 'rotate(-15)', label: 'RUN-3',
  });
}

// EAT animation - eating (3 frames)
function generateEatFrames() {
  const dir = path.join(OUTPUT_BASE, 'eat');
  ensureDir(dir);

  generateSVG(path.join(dir, 'frame-0.svg'), {
    bodyCY: 36, eyeState: 'open', mouthState: 'open', armOffsetX: 3,
    extraElements: '<circle cx="32" cy="40" r="4" fill="#e74c3c"/>',
    label: 'EAT-0',
  });
  generateSVG(path.join(dir, 'frame-1.svg'), {
    bodyCY: 37, earLeftTransform: 'rotate(-5)', earRightTransform: 'rotate(5)',
    eyeState: 'half', mouthState: 'open', armOffsetX: 2,
    extraElements: '<circle cx="32" cy="38" r="3" fill="#e74c3c"/>',
    label: 'EAT-1',
  });
  generateSVG(path.join(dir, 'frame-2.svg'), {
    bodyCY: 36, earLeftTransform: 'rotate(5)', earRightTransform: 'rotate(-5)',
    eyeState: 'closed', mouthState: 'smile', armOffsetX: 1, cheekR: 4,
    label: 'EAT-2',
  });
}

// HAPPY animation - joyful bouncing (3 frames)
function generateHappyFrames() {
  const dir = path.join(OUTPUT_BASE, 'happy');
  ensureDir(dir);

  generateSVG(path.join(dir, 'frame-0.svg'), {
    bodyCY: 30, earLeftTransform: 'rotate(10)', earRightTransform: 'rotate(-10)',
    eyeState: 'closed', mouthState: 'smile', armOffsetX: -3, cheekR: 4,
    tailTransform: 'rotate(20)', label: 'HAPPY-0',
  });
  generateSVG(path.join(dir, 'frame-1.svg'), {
    bodyCY: 34, earLeftTransform: 'rotate(5)', earRightTransform: 'rotate(-5)',
    eyeState: 'open', mouthState: 'smile', armOffsetX: -2, cheekR: 4,
    tailTransform: 'rotate(10)', label: 'HAPPY-1',
  });
  generateSVG(path.join(dir, 'frame-2.svg'), {
    bodyCY: 36, eyeState: 'open', mouthState: 'smile', cheekR: 4,
    label: 'HAPPY-2',
  });
}

// SLEEP animation - sleeping (3 frames)
function generateSleepFrames() {
  const dir = path.join(OUTPUT_BASE, 'sleep');
  ensureDir(dir);

  generateSVG(path.join(dir, 'frame-0.svg'), {
    bodyCY: 38, earLeftTransform: 'rotate(-15)', earRightTransform: 'rotate(15)',
    eyeState: 'closed', mouthState: 'neutral',
    extraElements: '<text x="44" y="18" font-family="monospace" font-size="8" fill="#aaa">z</text>',
    label: 'SLEEP-0',
  });
  generateSVG(path.join(dir, 'frame-1.svg'), {
    bodyCY: 37, earLeftTransform: 'rotate(-12)', earRightTransform: 'rotate(12)',
    eyeState: 'closed', mouthState: 'neutral', tailTransform: 'rotate(3)',
    extraElements: '<text x="44" y="16" font-family="monospace" font-size="8" fill="#aaa">zz</text>',
    label: 'SLEEP-1',
  });
  generateSVG(path.join(dir, 'frame-2.svg'), {
    bodyCY: 38, earLeftTransform: 'rotate(-18)', earRightTransform: 'rotate(18)',
    eyeState: 'closed', mouthState: 'neutral', tailTransform: 'rotate(-3)',
    extraElements: '<text x="44" y="14" font-family="monospace" font-size="8" fill="#aaa">zzz</text>',
    label: 'SLEEP-2',
  });
}

// SCARED animation - startled (3 frames)
function generateScaredFrames() {
  const dir = path.join(OUTPUT_BASE, 'scared');
  ensureDir(dir);

  generateSVG(path.join(dir, 'frame-0.svg'), {
    bodyCY: 32, earLeftTransform: 'rotate(-20)', earRightTransform: 'rotate(20)',
    eyeState: 'open', mouthState: 'open', armOffsetX: -2, cheekR: 2,
    tailTransform: 'rotate(-25)', label: 'SCARED-0',
  });
  generateSVG(path.join(dir, 'frame-1.svg'), {
    bodyCY: 34, earLeftTransform: 'rotate(-15)', earRightTransform: 'rotate(15)',
    eyeState: 'open', mouthState: 'open', armOffsetX: -1, cheekR: 2,
    tailTransform: 'rotate(-15)', label: 'CARED-1',
  });
  generateSVG(path.join(dir, 'frame-2.svg'), {
    bodyCY: 36, earLeftTransform: 'rotate(-5)', earRightTransform: 'rotate(5)',
    eyeState: 'half', mouthState: 'neutral', cheekR: 3,
    label: 'SCARED-2',
  });
}

// Generate all frames
console.log('Generating Pikachu SVG animation frames...');
generateIdleFrames();
console.log('  IDLE: 4 frames');
generateWalkFrames();
console.log('  WALK: 4 frames');
generateRunFrames();
console.log('  RUN: 4 frames');
generateEatFrames();
console.log('  EAT: 3 frames');
generateHappyFrames();
console.log('  HAPPY: 3 frames');
generateSleepFrames();
console.log('  SLEEP: 3 frames');
generateScaredFrames();
console.log('  SCARED: 3 frames');
console.log('Done! Total: 24 SVG frames generated');
