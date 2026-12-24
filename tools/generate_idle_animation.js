/**
 * Generate idle animation using PixelLab API.
 * Uses the reference frame from 皮卡丘形象.gif and animate-with-text-v3 endpoint.
 *
 * Usage: node tools/generate_idle_animation.js
 *
 * Environment: PIXELLAB_API_KEY must be set in .env
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const API_BASE = 'https://api.pixellab.ai/v2';
const OUTPUT_DIR = path.join(process.cwd(), 'pets/pikachu/animations/idle');

// Load .env manually (no dotenv dependency)
function loadEnv() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env file not found. PIXELLAB_API_KEY is required.');
  }
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const match = line.match(/^([A-Z_]+)=(.+)$/);
    if (match) {
      process.env[match[1]] = match[2].trim();
    }
  }
}

async function main() {
  loadEnv();

  const apiKey = process.env.PIXELLAB_API_KEY;
  if (!apiKey) {
    throw new Error('PIXELLAB_API_KEY not found in .env');
  }

  // Ensure output directory exists
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Load and prepare reference frame (64x64 PNG)
  const refPath = path.join(process.cwd(), 'pets/pikachu/reference/reference-64.png');
  if (!fs.existsSync(refPath)) {
    throw new Error('Reference frame not found. Run reference frame extraction first.');
  }

  const refBuffer = fs.readFileSync(refPath);
  const refBase64 = `data:image/png;base64,${refBuffer.toString('base64')}`;

  console.log('[generate] Reference frame loaded:', refPath);
  console.log('[generate] Base64 length:', refBase64.length);

  // Submit animation generation request
  const requestBody = {
    first_frame: { base64: refBase64 },
    action: 'idle breathing animation — subtle chest movement, slight body sway, ears twitching occasionally, tail swaying gently. Character identity must remain consistent with the supplied reference image. Keep the same body proportions, ears, tail, cheeks and facial features. Every frame must use the same canvas dimensions and alignment. Transparent background. No scene, no floor, no text, no watermark. Clearly visible but natural idle breathing and subtle body movement. Consecutive frames must form a smooth animation cycle. Do not replace the character with a generic yellow creature.',
    frame_count: 4,
    no_background: true,
    seed: 42,
  };

  console.log('[generate] Submitting animate-with-text-v3 request...');
  console.log('[generate] Action:', requestBody.action.substring(0, 80) + '...');

  const submitResponse = await fetch(`${API_BASE}/animate-with-text-v3`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!submitResponse.ok) {
    const errorText = await submitResponse.text();
    throw new Error(`API submit failed: HTTP ${submitResponse.status} - ${errorText}`);
  }

  const submitResult = await submitResponse.json();
  const jobId = submitResult.background_job_id;
  console.log('[generate] Job submitted. Job ID:', jobId);
  console.log('[generate] Status:', submitResult.status);

  // Poll for completion
  let pollCount = 0;
  const maxPolls = 60; // 60 * 5s = 5 minutes max
  let jobResult;

  while (pollCount < maxPolls) {
    pollCount++;
    await new Promise(resolve => setTimeout(resolve, 5000));

    const pollResponse = await fetch(`${API_BASE}/background-jobs/${jobId}`, {
      headers: { 'Authorization': `Bearer ${apiKey}` },
    });

    if (!pollResponse.ok) {
      const errorText = await pollResponse.text();
      console.error(`[generate] Poll error: HTTP ${pollResponse.status} - ${errorText}`);
      continue;
    }

    jobResult = await pollResponse.json();
    console.log(`[generate] Poll ${pollCount}: status=${jobResult.status}`);

    if (jobResult.status === 'completed') {
      break;
    }
    if (jobResult.status === 'failed') {
      throw new Error(`Generation failed: ${JSON.stringify(jobResult.last_response)}`);
    }
  }

  if (!jobResult || jobResult.status !== 'completed') {
    throw new Error(`Generation timed out after ${maxPolls * 5} seconds. Last status: ${jobResult?.status}`);
  }

  console.log('[generate] Generation completed!');
  console.log('[generate] Last response keys:', Object.keys(jobResult.last_response || {}));

  // Extract and save frames
  const images = jobResult.last_response?.images || [];
  console.log('[generate] Number of frames:', images.length);

  if (images.length === 0) {
    throw new Error('No frames returned from API');
  }

  const generationReport = {
    apiEndpoint: '/animate-with-text-v3',
    jobId: jobId,
    action: requestBody.action.substring(0, 100) + '...',
    frameCount: requestBody.frame_count,
    noBackground: requestBody.no_background,
    seed: requestBody.seed,
    generatedFrames: [],
    timestamp: new Date().toISOString(),
  };

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    const imgBase64 = img.base64 || img.image?.base64;
    if (!imgBase64) {
      console.warn(`[generate] Frame ${i}: no base64 data found, skipping`);
      continue;
    }

    // Remove data:image/png;base64, prefix if present
    const rawBase64 = imgBase64.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(rawBase64, 'base64');

    const framePath = path.join(OUTPUT_DIR, `frame-${i}.png`);
    fs.writeFileSync(framePath, buffer);
    console.log(`[generate] Frame ${i} saved to: ${framePath} (${buffer.length} bytes)`);

    generationReport.generatedFrames.push({
      index: i,
      filename: `frame-${i}.png`,
      sizeBytes: buffer.length,
    });
  }

  // Save generation report (no API key)
  const reportPath = path.join(OUTPUT_DIR, 'generation-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(generationReport, null, 2));
  console.log('[generate] Report saved to:', reportPath);
  console.log('[generate] Done!');
}

main().catch(err => {
  console.error('[generate] ERROR:', err.message);
  process.exit(1);
});
