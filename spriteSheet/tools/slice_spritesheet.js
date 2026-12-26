#!/usr/bin/env node
/**
 * Slice a sprite sheet PNG into individual frame PNGs.
 * Default: 4 columns x 2 rows, 128x128 per frame.
 *
 * Usage:
 *   node slice_spritesheet.js <input_sheet> <output_dir> [columns] [rows] [frameW] [frameH]
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

async function slice(inputSheet, outputDir, columns = 4, rows = 2, frameW = 128, frameH = 128) {
  fs.mkdirSync(outputDir, { recursive: true });

  const metadata = await sharp(inputSheet).metadata();
  console.log(`Input sheet: ${metadata.width}x${metadata.height}`);

  const expectedW = columns * frameW;
  const expectedH = rows * frameH;

  if (metadata.width !== expectedW || metadata.height !== expectedH) {
    console.warn(`Warning: sheet size ${metadata.width}x${metadata.height} != expected ${expectedW}x${expectedH}`);
  }

  let count = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const idx = row * columns + col;
      const x = col * frameW;
      const y = row * frameH;
      const outPath = path.join(outputDir, `frame_${String(idx + 1).padStart(3, '0')}.png`);

      await sharp(inputSheet)
        .extract({ left: x, top: y, width: frameW, height: frameH })
        .png()
        .toFile(outPath);

      count++;
    }
  }

  console.log(`Sliced ${count} frames into ${outputDir}`);
  return count;
}

// CLI
const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('Usage: node slice_spritesheet.js <input_sheet> <output_dir> [columns] [rows] [frameW] [frameH]');
  process.exit(1);
}

const [inputSheet, outputDir, columns, rows, frameW, frameH] = args;
slice(
  inputSheet,
  outputDir,
  columns ? parseInt(columns, 10) : 4,
  rows ? parseInt(rows, 10) : 2,
  frameW ? parseInt(frameW, 10) : 128,
  frameH ? parseInt(frameH, 10) : 128
).catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
