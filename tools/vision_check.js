/**
 * NVIDIA Vision Reasoning — Quality check for generated animation frames.
 * Uses NVIDIA API to analyze reference frame + generated frames.
 */
const fs = require('fs');
const path = require('path');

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

async function callNvidia(apiKey, model, images, instruction) {
  const requestBody = {
    model: model,
    messages: [
      { role: 'user', content: [{ type: 'text', text: instruction }, ...images] }
    ],
    max_tokens: 2048,
    temperature: 0.1,
  };

  const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    return { ok: false, status: response.status, error: errorText };
  }

  const result = await response.json();
  return { ok: true, content: result.choices?.[0]?.message?.content || '' };
}

async function callGemini(apiKey, images, instruction) {
  // Gemini API: use generateContent endpoint
  const parts = [{ text: instruction }];
  for (const img of images) {
    const base64Data = img.image_url.url.replace(/^data:image\/\w+;base64,/, '');
    parts.push({ inline_data: { mime_type: 'image/png', data: base64Data } });
  }

  const requestBody = {
    contents: [{ parts: parts }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 2048 },
  };

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    return { ok: false, status: response.status, error: errorText };
  }

  const result = await response.json();
  const content = result.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return { ok: true, content: content };
}

async function main() {
  const env = loadEnv();

  // Prepare images
  const refPath = path.join(process.cwd(), 'pets/pikachu/reference/reference-64.png');
  const framePaths = [];
  for (let i = 0; i < 5; i++) {
    framePaths.push(path.join(process.cwd(), 'pets/pikachu/animations/idle/frame-' + i + '.png'));
  }

  const allPaths = [refPath, ...framePaths];
  const images = [];
  for (const p of allPaths) {
    const buffer = fs.readFileSync(p);
    const base64 = buffer.toString('base64');
    images.push({ type: 'image_url', image_url: { url: 'data:image/png;base64,' + base64 } });
  }

  const instruction = [
    'You are a QA reviewer for pixel art animation.',
    'Image 0 is the REFERENCE CHARACTER (a Pikachu-like yellow creature).',
    'Images 1-5 are generated idle animation frames.',
    'Check the following criteria and return a JSON object:',
    '1. character_consistency: Is the character the same as the reference? Check ears, tail, cheeks, body proportions.',
    '2. frame_deformation: Any deformed or distorted frames?',
    '3. background_transparency: Do all frames have transparent backgrounds?',
    '4. action_recognizable: Can you identify idle breathing motion?',
    '5. frame_continuity: Are frames consecutive and smooth?',
    '6. canvas_clipping: Is the character clipped by canvas edges?',
    '7. center_stability: Does the character stay centered?',
    '8. failed_frames: List failing frame numbers with reasons.',
    '9. overall_pass: true or false.',
    'Return ONLY the JSON object.',
  ].join(' ');

  // Try NVIDIA keys first, then Gemini
  const nvidiaKeys = [env.NVIDIA_API_KEY, env.NVIDIA_API_KEY2, env.NVIDIA_API_KEY3].filter(Boolean);
  const nvidiaModels = [
    'nvidia/llama-3.1-nemotron-nano-vl-8b-v1',
    'meta/llama-3.2-90b-vision-instruct',
  ];

  for (let i = 0; i < nvidiaKeys.length; i++) {
    for (const model of nvidiaModels) {
      console.log(`[vision] Trying NVIDIA key ${i + 1}, model: ${model}...`);
      const result = await callNvidia(nvidiaKeys[i], model, images, instruction);
      if (result.ok) {
        console.log('[vision] NVIDIA response:');
        console.log(result.content);
        // Save vision report
        const reportPath = path.join(process.cwd(), 'pets/pikachu/animations/idle/vision-report.json');
        const report = {
          provider: 'nvidia',
          model: model,
          keyIndex: i,
          result: result.content,
          timestamp: new Date().toISOString(),
        };
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        console.log('[vision] Report saved to:', reportPath);
        return;
      }
      console.error(`[vision] NVIDIA key ${i + 1}, model ${model}: HTTP ${result.status}`);
    }
  }

  // Try Gemini as fallback
  if (env.GEMINI_API_KEY) {
    console.log('[vision] Trying Gemini API...');
    const result = await callGemini(env.GEMINI_API_KEY, images, instruction);
    if (result.ok) {
      console.log('[vision] Gemini response:');
      console.log(result.content);
      const reportPath = path.join(process.cwd(), 'pets/pikachu/animations/idle/vision-report.json');
      const report = {
        provider: 'gemini',
        model: 'gemini-2.0-flash',
        result: result.content,
        timestamp: new Date().toISOString(),
      };
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
      console.log('[vision] Report saved to:', reportPath);
      return;
    }
    console.error('[vision] Gemini failed: HTTP', result.status, result.error);
  }

  throw new Error('All vision reasoning providers failed');
}

main().catch(err => {
  console.error('[vision] ERROR:', err.message);
  process.exit(1);
});
