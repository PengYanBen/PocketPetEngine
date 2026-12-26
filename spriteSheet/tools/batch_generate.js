#!/usr/bin/env node
/**
 * Batch generate sprite sheet animations using PixelLab HTTP API directly.
 * Reads action list from batch_actions_short.json.
 *
 * Usage:
 *   node batch_generate.js              # Generate all remaining actions
 *   node batch_generate.js --start 0    # Start from index 0 (default)
 *   node batch_generate.js --start 36   # Start from index 36 (second batch)
 *   node batch_generate.js --limit 10   # Only generate 10 actions
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

// Load API key from .env
function loadApiKey() {
  const envContent = fs.readFileSync('.env', 'utf8');
  const match = envContent.match(/^PIXELLAB_API_KEY=(.+)$/m);
  if (!match) throw new Error('PIXELLAB_API_KEY not found in .env');
  return match[1].trim();
}

const API_KEY = loadApiKey();
const API_BASE = 'https://api.pixellab.ai/v2';
const MASTER_PATH = path.join('spriteSheet', 'character', 'pikachu_master.png');
const ACTIONS_FILE = path.join('spriteSheet', 'tools', 'batch_actions_short.json');

// Parse CLI args
const args = process.argv.slice(2);
let startIndex = 0;
let limit = -1;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--start' && args[i + 1]) startIndex = parseInt(args[i + 1]);
  if (args[i] === '--limit' && args[i + 1]) limit = parseInt(args[i + 1]);
}

function httpRequest(method, pathStr, body) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.pixellab.ai',
      path: `/v2${pathStr}`,
      method,
      headers: {
        'Authorization': `Bearer ${API_KEY}`
      }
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
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function checkBalance() {
  const res = await httpRequest('GET', '/balance', null);
  if (res.status === 200) {
    // Return USD credits (v3 endpoint charges ~$0.014 per action)
    const usd = res.data.credits?.usd || 0;
    const gen = res.data.subscription?.generations || 0;
    return { usd, gen, total: usd + gen * 0.014 };
  }
  return { usd: 0, gen: 0, total: 0 };
}

function pollJob(jobId, maxAttempts = 90) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const poll = async () => {
      attempts++;
      if (attempts > maxAttempts) {
        reject(new Error(`Job ${jobId} timed out after ${maxAttempts} attempts`));
        return;
      }
      try {
        const res = await httpRequest('GET', `/background-jobs/${jobId}`, null);
        if (res.data.status === 'completed') {
          resolve(res.data);
        } else if (res.data.status === 'failed') {
          reject(new Error(`Job ${jobId} failed: ${JSON.stringify(res.data)}`));
        } else {
          setTimeout(poll, 3000);
        }
      } catch (err) {
        reject(err);
      }
    };
    poll();
  });
}

async function processAndAssemble(framesDir, sheetPath) {
  // Remove frame-0 (input frame), rename 1-8 → 0-7
  const frame0 = path.join(framesDir, 'frame-0.png');
  if (fs.existsSync(frame0)) fs.unlinkSync(frame0);
  for (let i = 1; i <= 8; i++) {
    const oldPath = path.join(framesDir, `frame-${i}.png`);
    const newPath = path.join(framesDir, `frame-${i - 1}.png`);
    if (fs.existsSync(oldPath)) fs.renameSync(oldPath, newPath);
  }
  // Assemble sprite sheet
  const { execSync } = require('child_process');
  execSync(`node spriteSheet/tools/assemble_spritesheet.js ${framesDir} ${sheetPath} 4 2 128 128`, { stdio: 'inherit' });
}

function isAlreadyGenerated(actionName) {
  const sheetPath = path.join('spriteSheet', 'sheets', `${actionName}.png`);
  const framesDir = path.join('spriteSheet', 'frames', actionName);
  return fs.existsSync(sheetPath) && fs.existsSync(framesDir) &&
    fs.readdirSync(framesDir).filter(f => f.endsWith('.png')).length >= 8;
}

async function main() {
  console.log(`API Key: ${API_KEY.substring(0, 10)}...`);

  // Check balance
  const balance = await checkBalance();
  console.log(`Balance: $${balance.usd.toFixed(2)} USD + ${balance.gen.toFixed(2)} gen`);
  if (balance.total < 0.02) {
    console.error('Insufficient balance. Aborting.');
    process.exit(1);
  }

  // Load actions
  const allActions = JSON.parse(fs.readFileSync(ACTIONS_FILE, 'utf8'));

  // Filter out already generated actions
  const remainingActions = allActions.filter(a => !isAlreadyGenerated(a.name));

  // Apply start index and limit
  let actionsToProcess = remainingActions.slice(startIndex);
  if (limit > 0) actionsToProcess = actionsToProcess.slice(0, limit);

  console.log(`Total remaining: ${remainingActions.length}, processing: ${actionsToProcess.length}`);
  console.log(`Estimated cost: ~$${(actionsToProcess.length * 0.014).toFixed(2)} USD`);

  if (actionsToProcess.length === 0) {
    console.log('All actions already generated!');
    return;
  }

  // Read master PNG and encode as base64
  const masterBuffer = fs.readFileSync(MASTER_PATH);
  const masterBase64 = `data:image/png;base64,${masterBuffer.toString('base64')}`;
  console.log(`Master frame size: ${masterBuffer.length} bytes`);

  let generated = 0;
  let failed = 0;
  let skipped = 0;

  for (const action of actionsToProcess) {
    // Check if we have enough balance (need at least $0.02 per action)
    const currentBalance = await checkBalance();
    if (currentBalance.total < 0.02) {
      console.log(`\nInsufficient balance ($${currentBalance.usd.toFixed(2)} USD + ${currentBalance.gen.toFixed(2)} gen). Stopping.`);
      console.log(`Remaining actions: ${actionsToProcess.length - generated - failed - skipped}`);
      break;
    }

    console.log(`\n=== ${action.name} (${generated + failed + skipped + 1}/${actionsToProcess.length}) ===`);
    console.log(`Balance: $${currentBalance.usd.toFixed(2)} USD + ${currentBalance.gen.toFixed(2)} gen`);
    console.log(`Action: ${action.action.substring(0, 80)}...`);

    try {
      // Submit animation request with retry for concurrency limit
      let res;
      let submitAttempts = 0;
      while (submitAttempts < 5) {
        res = await httpRequest('POST', '/animate-with-text-v3', {
          first_frame: { base64: masterBase64 },
          action: action.action,
          frame_count: 8,
          no_background: true
        });
        if (res.status === 200) break;
        if (res.status === 429) {
          submitAttempts++;
          console.log(`  Concurrency limit, waiting 15s (attempt ${submitAttempts}/5)...`);
          await new Promise(r => setTimeout(r, 15000));
          continue;
        }
        break;
      }

      if (res.status !== 200) {
        console.error(`Failed to submit: ${res.status} ${JSON.stringify(res.data).substring(0, 200)}`);
        failed++;
        continue;
      }

      const jobId = res.data.background_job_id;
      console.log(`Job submitted: ${jobId}`);

      // Poll for completion
      console.log('Waiting for completion...');
      const result = await pollJob(jobId);
      console.log(`Job completed! Frames: ${result.last_response?.images?.length || 0}`);

      // Save frames from base64 data
      const framesDir = path.join('spriteSheet', 'frames', action.name);
      const sheetPath = path.join('spriteSheet', 'sheets', `${action.name}.png`);
      fs.mkdirSync(framesDir, { recursive: true });

      const images = result.last_response?.images || [];
      for (let i = 0; i < images.length; i++) {
        const imgData = images[i];
        if (imgData?.base64) {
          const raw = imgData.base64;
          const base64Data = raw.startsWith('data:')
            ? raw.split(',')[1]
            : raw;
          fs.writeFileSync(
            path.join(framesDir, `frame-${i}.png`),
            Buffer.from(base64Data, 'base64')
          );
          console.log(`  frame-${i}.png saved (${base64Data.length} chars base64)`);
        } else if (imgData?.url) {
          // Download from URL
          await new Promise((resolve, reject) => {
            const file = fs.createWriteStream(path.join(framesDir, `frame-${i}.png`));
            https.get(imgData.url, (dlRes) => {
              if (dlRes.statusCode >= 300 && dlRes.statusCode < 400 && dlRes.headers.location) {
                file.close();
                fs.unlinkSync(path.join(framesDir, `frame-${i}.png`));
                https.get(dlRes.headers.location, (dlRes2) => {
                  dlRes2.pipe(fs.createWriteStream(path.join(framesDir, `frame-${i}.png`)));
                  dlRes2.on('end', () => { console.log(`  frame-${i}.png downloaded`); resolve(); });
                }).on('error', reject);
              } else {
                dlRes.pipe(file);
                file.on('finish', () => { file.close(); console.log(`  frame-${i}.png downloaded`); resolve(); });
              }
            }).on('error', reject);
          });
        }
      }

      // Process and assemble
      await processAndAssemble(framesDir, sheetPath);
      console.log(`✅ ${action.name} complete!`);
      generated++;
    } catch (err) {
      console.error(`❌ ${action.name} failed: ${err.message}`);
      failed++;
    }
  }

  console.log(`\n=== Batch Complete ===`);
  console.log(`Generated: ${generated}`);
  console.log(`Failed: ${failed}`);
  console.log(`Skipped: ${skipped}`);
  const finalBal = await checkBalance();
  console.log(`Remaining balance: $${finalBal.usd.toFixed(2)} USD + ${finalBal.gen.toFixed(2)} gen`);
}

main().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
