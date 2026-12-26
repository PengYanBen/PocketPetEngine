#!/usr/bin/env node
/**
 * Assemble individual frame PNGs into a sprite sheet grid.
 * Default: 4 columns x 2 rows, 128x128 per frame → 512x256 sheet.
 *
 * Usage:
 *   node assemble_spritesheet.js <frames_dir> <output_sheet> [columns] [rows] [frameW] [frameH]
 *
 * Example:
 *   node assemble_spritesheet.js spriteSheet/frames/A01_idle_breathing spriteSheet/sheets/A01_idle_breathing.png 4 2 128 128
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

async function assemble(framesDir, outputSheet, columns = 4, rows = 2, frameW = 128, frameH = 128) {
  // Collect frame files sorted by number
  const files = fs.readdirSync(framesDir)
    .filter(f => f.endsWith('.png'))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)?.[0] || '0', 10);
      const nb = parseInt(b.match(/\d+/)?.[0] || '0', 10);
      return na - nb;
    });

  if (files.length === 0) {
    throw new Error(`No PNG frames found in ${framesDir}`);
  }

  console.log(`Found ${files.length} frames in ${framesDir}`);

  const sheetW = columns * frameW;
  const sheetH = rows * frameH;

  // Create composite operations
  const composites = [];
  for (let i = 0; i < files.length; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const x = col * frameW;
    const y = row * frameH;
    const framePath = path.join(framesDir, files[i]);

    // Resize frame to exact dimensions if needed
    const resized = await sharp(framePath)
      .resize(frameW, frameH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

    composites.push({ input: resized, top: y, left: x });
  }

  // Create transparent base and composite all frames
  await sharp({
    create: {
      width: sheetW,
      height: sheetH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    }
  })
    .composite(composites)
    .png()
    .toFile(outputSheet);

  console.log(`Sprite sheet saved: ${outputSheet} (${sheetW}x${sheetH})`);
  return { files: files.length, sheetW, sheetH };
}

// CLI
const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('Usage: node assemble_spritesheet.js <frames_dir> <output_sheet> [columns] [rows] [frameW] [frameH]');
  process.exit(1);
}

const [framesDir, outputSheet, columns, rows, frameW, frameH] = args;
assemble(
  framesDir,
  outputSheet,
  columns ? parseInt(columns, 10) : 4,
  rows ? parseInt(rows, 10) : 2,
  frameW ? parseInt(frameW, 10) : 128,
  frameH ? parseInt(frameH, 10) : 128
).catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
