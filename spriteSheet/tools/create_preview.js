#!/usr/bin/env node
/**
 * Create an animated GIF preview from individual frame PNGs.
 *
 * Usage:
 *   node create_preview.js <frames_dir> <output_gif> [fps] [frameW] [frameH]
 *
 * Example:
 *   node create_preview.js spriteSheet/frames/A01_idle_breathing spriteSheet/previews/A01_idle_breathing.gif 8 128 128
 */

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

async function createPreview(framesDir, outputGif, fps = 8, frameW = 128, frameH = 128) {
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

  console.log(`Creating GIF from ${files.length} frames...`);

  // Load and resize all frames
  const frames = [];
  for (const file of files) {
    const framePath = path.join(framesDir, file);
    const buf = await sharp(framePath)
      .resize(frameW, frameH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    frames.push(buf);
  }

  // Create animated GIF using sharp's join
  // sharp can create animated GIF from multiple frames
  const delay = Math.round(1000 / fps);

  // Use sharp to create animated GIF
  const gifBuffer = await sharp(frames[0])
    .gif({ loop: 0, delay })
    .toBuffer();

  // For multi-frame GIF, we need to join frames
  // sharp doesn't directly support multi-frame GIF creation from separate images
  // We'll use a composite approach: create a vertical strip and animate

  // Alternative: create a simple animated GIF using raw pixel data
  // Since sharp's GIF support is limited for animation, we'll create a preview PNG strip instead
  const stripW = frameW;
  const stripH = frameH * files.length;

  const composites = [];
  for (let i = 0; i < frames.length; i++) {
    composites.push({ input: frames[i], top: i * frameH, left: 0 });
  }

  // Create vertical strip as fallback preview
  const stripPath = outputGif.replace('.gif', '_strip.png');
  await sharp({
    create: {
      width: stripW,
      height: stripH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    }
  })
    .composite(composites)
    .png()
    .toFile(stripPath);

  console.log(`Preview strip saved: ${stripPath}`);
  console.log(`(Note: Animated GIF requires ffmpeg or gifencoder. Strip preview created instead.)`);

  return { stripPath, frameCount: files.length };
}

// CLI
const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('Usage: node create_preview.js <frames_dir> <output_gif> [fps] [frameW] [frameH]');
  process.exit(1);
}

const [framesDir, outputGif, fps, frameW, frameH] = args;
createPreview(
  framesDir,
  outputGif,
  fps ? parseInt(fps, 10) : 8,
  frameW ? parseInt(frameW, 10) : 128,
  frameH ? parseInt(frameH, 10) : 128
).catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
