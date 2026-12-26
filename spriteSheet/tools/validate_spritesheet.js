#!/usr/bin/env node
/**
 * Validate a sprite sheet PNG: check dimensions, transparency, empty frames,
 * frame count, and basic quality metrics.
 *
 * Usage:
 *   node validate_spritesheet.js <input_sheet> [columns] [rows] [frameW] [frameH]
 */

const sharp = require('sharp');

async function validate(inputSheet, columns = 4, rows = 2, frameW = 128, frameH = 128) {
  const metadata = await sharp(inputSheet).metadata();
  const issues = [];
  const expectedW = columns * frameW;
  const expectedH = rows * frameH;

  // Check dimensions
  if (metadata.width !== expectedW) {
    issues.push(`Width mismatch: ${metadata.width} != ${expectedW}`);
  }
  if (metadata.height !== expectedH) {
    issues.push(`Height mismatch: ${metadata.height} != ${expectedH}`);
  }

  // Check has alpha channel
  if (metadata.channels < 4) {
    issues.push(`No alpha channel: channels=${metadata.channels}`);
  }

  // Check each frame for empty/duplicate content
  const frameStats = [];
  const hashes = new Set();
  let emptyFrames = 0;
  let duplicateFrames = 0;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const idx = row * columns + col;
      const x = col * frameW;
      const y = row * frameH;

      const buf = await sharp(inputSheet)
        .extract({ left: x, top: y, width: frameW, height: frameH })
        .raw()
        .toBuffer();

      // Calculate non-transparent pixel count and simple hash
      let nonTransparent = 0;
      let hash = 0;
      for (let i = 0; i < buf.length; i += 4) {
        const alpha = buf[i + 3];
        if (alpha > 0) nonTransparent++;
        // Simple hash: XOR pixel values
        hash = ((hash * 31) + buf[i] + buf[i+1] + buf[i+2] + alpha) | 0;
      }

      const isEmpty = nonTransparent < (frameW * frameH * 0.01); // <1% non-transparent
      if (isEmpty) emptyFrames++;

      const hashStr = `${hash}`;
      if (hashes.has(hashStr)) {
        duplicateFrames++;
      }
      hashes.add(hashStr);

      frameStats.push({
        frame: idx + 1,
        nonTransparentPixels: nonTransparent,
        transparentRatio: 1 - (nonTransparent / (frameW * frameH)),
        isEmpty,
        hash: hashStr
      });
    }
  }

  if (emptyFrames > 0) {
    issues.push(`${emptyFrames} empty frame(s) detected`);
  }
  if (duplicateFrames > 0) {
    issues.push(`${duplicateFrames} duplicate frame(s) detected`);
  }

  // Output report
  console.log('=== Sprite Sheet Validation Report ===');
  console.log(`File: ${inputSheet}`);
  console.log(`Dimensions: ${metadata.width}x${metadata.height} (expected ${expectedW}x${expectedH})`);
  console.log(`Channels: ${metadata.channels} (expected 4 for RGBA)`);
  console.log(`Frames: ${columns * rows} (${columns}x${rows})`);
  console.log(`Empty frames: ${emptyFrames}`);
  console.log(`Duplicate frames: ${duplicateFrames}`);
  console.log(`Issues: ${issues.length}`);

  if (issues.length > 0) {
    console.log('\nIssues found:');
    issues.forEach(i => console.log(`  - ${i}`));
  }

  console.log('\nFrame details:');
  frameStats.forEach(f => {
    const status = f.isEmpty ? 'EMPTY' : 'OK';
    console.log(`  Frame ${f.frame}: ${status}, ${f.nonTransparentPixels} px non-transparent (${(f.transparentRatio * 100).toFixed(1)}% transparent)`);
  });

  return {
    valid: issues.length === 0,
    issues,
    frameStats,
    metadata
  };
}

// CLI
const args = process.argv.slice(2);
if (args.length < 1) {
  console.error('Usage: node validate_spritesheet.js <input_sheet> [columns] [rows] [frameW] [frameH]');
  process.exit(1);
}

const [inputSheet, columns, rows, frameW, frameH] = args;
validate(
  inputSheet,
  columns ? parseInt(columns, 10) : 4,
  rows ? parseInt(rows, 10) : 2,
  frameW ? parseInt(frameW, 10) : 128,
  frameH ? parseInt(frameH, 10) : 128
).catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
