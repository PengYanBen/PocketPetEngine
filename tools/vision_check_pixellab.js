/**
 * Vision quality check using PixelLab's image-to-text endpoint.
 * Analyzes reference frame + generated animation frames.
 */
const fs = require('fs');
const path = require('path');

const API_BASE = 'https://api.pixellab.ai/v2';

function loadEnv() {
  const envContent = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8');
  const env = {};
  for (const line of envContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([A-Z_]+)=(.+)$/);
    if (match) env[match[1]] = match[2].trim();
  }
  return env;
}

async function imageToText(apiKey, imagePath, prompt) {
  const buffer = fs.readFileSync(imagePath);
  const base64 = `data:image/png;base64,${buffer.toString('base64')}`;

  const requestBody = {
    image: { base64: base64 },
    prompt: prompt,
  };

  const response = await fetch(`${API_BASE}/image-to-text`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`image-to-text failed: HTTP ${response.status} - ${errorText}`);
  }

  const result = await response.json();
  return result.text || result.description || JSON.stringify(result);
}

async function main() {
  const env = loadEnv();
  const apiKey = env.PIXELLAB_API_KEY;
  if (!apiKey) throw new Error('PIXELLAB_API_KEY not found');

  const refPath = path.join(process.cwd(), 'pets/pikachu/reference/reference-64.png');
  const frameDir = path.join(process.cwd(), 'pets/pikachu/animations/idle');
  const framePaths = [];
  for (let i = 0; i < 5; i++) {
    const p = path.join(frameDir, `frame-${i}.png`);
    if (fs.existsSync(p)) framePaths.push(p);
  }

  console.log('[vision] Analyzing reference frame...');
  const refPrompt = 'Describe this pixel art character in detail. What creature is it? What are its key features (ears, tail, cheeks, body color, facial features)? Does it have a transparent background?';
  const refDescription = await imageToText(apiKey, refPath, refPrompt);
  console.log('[vision] Reference:', refDescription);

  console.log('\n[vision] Analyzing each animation frame...');
  const frameAnalysis = [];

  const checkPrompt = 'Analyze this pixel art animation frame. Is the character a yellow Pikachu-like creature with pointed ears, a lightning-bolt tail, and red cheeks? Does it have a transparent background? Is the character centered and not clipped by the canvas edges? Return a JSON object with: is_yellow_creature (boolean), has_ears (boolean), has_tail (boolean), has_cheeks (boolean), transparent_bg (boolean), centered (boolean), not_clipped (boolean), description (string).';

  for (let i = 0; i < framePaths.length; i++) {
    console.log(`[vision] Frame ${i}...`);
    const analysis = await imageToText(apiKey, framePaths[i], checkPrompt);
    console.log(`[vision] Frame ${i}:`, analysis);
    frameAnalysis.push({ frame: i, path: framePaths[i], analysis: analysis });
  }

  // Save vision report
  const report = {
    provider: 'pixellab-image-to-text',
    referenceDescription: refDescription,
    frameAnalysis: frameAnalysis,
    timestamp: new Date().toISOString(),
  };

  const reportPath = path.join(frameDir, 'vision-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log('\n[vision] Report saved to:', reportPath);
}

main().catch(err => {
  console.error('[vision] ERROR:', err.message);
  process.exit(1);
});
