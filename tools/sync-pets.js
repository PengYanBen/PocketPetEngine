/**
 * Sync pets/ directory to apps/studio/public/pets/ so that
 * Next.js can serve the animation assets as static files.
 *
 * Run automatically via predev/prebuild hooks in the root package.json.
 */
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'pets');
const dest = path.join(__dirname, '..', 'apps', 'studio', 'public', 'pets');

function copyDir(srcDir, destDir) {
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (!fs.existsSync(src)) {
  console.error('[sync-pets] Source pets/ directory not found:', src);
  process.exit(1);
}

copyDir(src, dest);
console.log('[sync-pets] Synced pets/ → apps/studio/public/pets/');
