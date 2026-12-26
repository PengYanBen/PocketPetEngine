#!/usr/bin/env node
/**
 * Recover4: Recover frames from completed jobs that failed to save.
 * Then continue generating remaining actions.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

function loadApiKey() {
  const envContent = fs.readFileSync('.env', 'utf8');
  const match = envContent.match(/^PIXELLAB_API_KEY=(.+)$/m);
  if (!match) throw new Error('PIXELLAB_API_KEY not found in .env');
  return match[1].trim();
}

const API_KEY = loadApiKey();
const API_BASE = 'https://api.pixellab.ai/v2';

function httpRequest(method, pathStr, body) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.pixellab.ai',
      path: `/v2${pathStr}`,
      method,
      headers: { 'Authorization': `Bearer ${API_KEY}` }
    };
    if (body) {
      options.headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
      options.headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, data }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function saveBase64Image(base64Str, destPath) {
  const raw = base64Str;
  const base64Data = raw.startsWith('data:') ? raw.split(',')[1] : raw;
  fs.writeFileSync(destPath, Buffer.from(base64Data, 'base64'));
}

async function processAndAssemble(framesDir, sheetPath) {
  const frame0 = path.join(framesDir, 'frame-0.png');
  if (fs.existsSync(frame0)) fs.unlinkSync(frame0);
  for (let i = 1; i <= 8; i++) {
    const oldPath = path.join(framesDir, `frame-${i}.png`);
    const newPath = path.join(framesDir, `frame-${i - 1}.png`);
    if (fs.existsSync(oldPath)) fs.renameSync(oldPath, newPath);
  }
  const { execSync } = require('child_process');
  execSync(`node spriteSheet/tools/assemble_spritesheet.js ${framesDir} ${sheetPath} 4 2 128 128`, { stdio: 'inherit' });
}

// Completed jobs that need frame recovery
const RECOVERY_JOBS = [
  { name: 'A49_stretch', jobId: '04566eb5-62a2-4e1f-95d2-98fe5549926f' },
  { name: 'A50_sit_rest', jobId: '73399818-3d24-4a88-ab9b-7672bd50d29b' },
  { name: 'A53_greet_user', jobId: '3e45fcb9-ff34-466e-809c-b662008ad8cb' },
  { name: 'A54_petted_head', jobId: 'f91ea294-b5bf-4d71-8b92-8e6aa1f5a6ad' }
];

async function main() {
  console.log('=== Recovering completed jobs ===');

  for (const job of RECOVERY_JOBS) {
    console.log(`\n--- ${job.name} ---`);
    try {
      const res = await httpRequest('GET', `/background-jobs/${job.jobId}`, null);
      if (res.data.status !== 'completed') {
        console.log(`  Status: ${res.data.status}, skipping`);
        continue;
      }

      const images = res.data.last_response?.images || [];
      console.log(`  Frames: ${images.length}`);

      const framesDir = path.join('spriteSheet', 'frames', job.name);
      const sheetPath = path.join('spriteSheet', 'sheets', `${job.name}.png`);
      fs.mkdirSync(framesDir, { recursive: true });

      for (let i = 0; i < images.length; i++) {
        if (images[i]?.base64) {
          saveBase64Image(images[i].base64, path.join(framesDir, `frame-${i}.png`));
          console.log(`  frame-${i}.png saved`);
        }
      }

      await processAndAssemble(framesDir, sheetPath);
      console.log(`✅ ${job.name} recovered!`);
    } catch (err) {
      console.error(`❌ ${job.name} recovery failed: ${err.message}`);
    }
  }

  console.log('\n=== Recovery complete ===');
}

main().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
