#!/usr/bin/env node
/**
 * Download animation frames from PixelLab, process and assemble sprite sheet.
 * Usage: node download_and_assemble.js <job_id> <action_name>
 * Example: node download_and_assemble.js abc123 A04_left_ear_wiggle
 */
const https = require('https');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const BASE = 'https://api.pixellab.ai/mcp/images';

async function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        fs.unlinkSync(dest);
        return download(res.headers.location, dest).then(resolve).catch(reject);
      }
      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
    }).on('error', (err) => { fs.unlinkSync(dest); reject(err); });
  });
}

async function main() {
  const [jobId, actionName] = process.argv.slice(2);
  if (!jobId || !actionName) {
    console.error('Usage: node download_and_assemble.js <job_id> <action_name>');
    process.exit(1);
  }

  const framesDir = path.join('spriteSheet', 'frames', actionName);
  const sheetPath = path.join('spriteSheet', 'sheets', `${actionName}.png`);

  fs.mkdirSync(framesDir, { recursive: true });
  fs.mkdirSync(path.dirname(sheetPath), { recursive: true });

  // Download all 9 frames (index 0 = input, 1-8 = generated)
  console.log(`Downloading frames for ${actionName}...`);
  for (let i = 0; i <= 8; i++) {
    const url = `${BASE}/${jobId}/download?index=${i}`;
    const dest = path.join(framesDir, `frame-${i}.png`);
    await download(url, dest);
    console.log(`  frame-${i}.png downloaded`);
  }

  // Remove frame-0 (input frame unchanged), rename 1-8 → 0-7
  console.log('Processing frames...');
  fs.unlinkSync(path.join(framesDir, 'frame-0.png'));
  for (let i = 1; i <= 8; i++) {
    fs.renameSync(
      path.join(framesDir, `frame-${i}.png`),
      path.join(framesDir, `frame-${i - 1}.png`)
    );
  }
  console.log('  frame-0 removed, frames 1-8 renamed to 0-7');

  // Assemble sprite sheet
  console.log('Assembling sprite sheet...');
  execSync(`node spriteSheet/tools/assemble_spritesheet.js ${framesDir} ${sheetPath} 4 2 128 128`, {
    stdio: 'inherit'
  });

  console.log(`✅ ${actionName} complete: ${sheetPath}`);
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
