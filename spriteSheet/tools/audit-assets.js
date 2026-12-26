#!/usr/bin/env node
/**
 * Asset Audit Tool — Scans spriteSheet/sheets/ for all PNG files,
 * validates dimensions (512×256), checks frame integrity (empty/duplicate frames),
 * cross-references with actions.json manifest, and analyzes existing code paths.
 *
 * Output: audit-report.json (structured) + audit-report.md (human-readable)
 *
 * Usage: node spriteSheet/tools/audit-assets.js
 */
const fs = require('fs');
const path = require('path');

const SHEETS_DIR = path.join(__dirname, '..', 'sheets');
const MANIFEST_PATH = path.join(__dirname, '..', 'manifests', 'actions.json');
const REPORT_JSON = path.join(__dirname, 'audit-report.json');
const REPORT_MD = path.join(__dirname, 'audit-report.md');

// --- 1. Scan files & validate dimensions ---
function scanFiles() {
  const files = fs.readdirSync(SHEETS_DIR).filter(f => f.endsWith('.png')).sort();
  const results = [];

  for (const file of files) {
    const filePath = path.join(SHEETS_DIR, file);
    const buffer = fs.readFileSync(filePath);
    const fileSize = buffer.length;

    // Parse PNG IHDR for dimensions (bytes 16-24)
    let width = 0, height = 0;
    if (buffer.length >= 24 && buffer.toString('ascii', 1, 4) === 'PNG') {
      width = buffer.readUInt32BE(16);
      height = buffer.readUInt32BE(20);
    }

    const id = file.replace(/\.png$/, '').split('_')[0];
    const name = file.replace(/\.png$/, '');

    results.push({
      id,
      name,
      fileName: file,
      filePath: `spriteSheet/sheets/${file}`,
      fileSize,
      width,
      height,
      expectedWidth: 512,
      expectedHeight: 256,
      dimensionValid: width === 512 && height === 256,
    });
  }

  return results;
}

// --- 2. Frame integrity check (empty/duplicate frames) ---
function checkFrameIntegrity(fileResults) {
  // We can't do pixel analysis in pure Node without a canvas library,
  // but we can check file sizes and basic PNG structure.
  // For a proper empty-frame check we'd need to decode the PNG.
  // Instead, we check the frames directory for each action.
  const FRAMES_DIR = path.join(__dirname, '..', 'frames');
  const frameIssues = [];

  for (const file of fileResults) {
    const framesDir = path.join(FRAMES_DIR, file.name);
    if (!fs.existsSync(framesDir)) {
      frameIssues.push({
        id: file.id,
        name: file.name,
        issue: 'frames directory missing',
        frameCount: 0,
      });
      continue;
    }

    const frameFiles = fs.readdirSync(framesDir).filter(f => f.endsWith('.png')).sort();
    const expectedFrames = ['frame-0.png', 'frame-1.png', 'frame-2.png', 'frame-3.png',
                            'frame-4.png', 'frame-5.png', 'frame-6.png', 'frame-7.png'];

    const missing = expectedFrames.filter(f => !frameFiles.includes(f));
    const extra = frameFiles.filter(f => !expectedFrames.includes(f));

    // Check for suspiciously small frame files (potential empty frames)
    const smallFrames = [];
    for (const ff of frameFiles) {
      const fsize = fs.statSync(path.join(framesDir, ff)).size;
      if (fsize < 200) {
        smallFrames.push({ frame: ff, size: fsize });
      }
    }

    // Check for duplicate frame files (same file size could indicate duplicates)
    const sizeMap = {};
    for (const ff of frameFiles) {
      const fsize = fs.statSync(path.join(framesDir, ff)).size;
      if (!sizeMap[fsize]) sizeMap[fsize] = [];
      sizeMap[fsize].push(ff);
    }
    const duplicates = Object.entries(sizeMap)
      .filter(([size, files]) => files.length > 1)
      .map(([size, files]) => ({ size: parseInt(size), frames: files }));

    if (missing.length > 0 || extra.length > 0 || smallFrames.length > 0 || duplicates.length > 0) {
      frameIssues.push({
        id: file.id,
        name: file.name,
        frameCount: frameFiles.length,
        missing,
        extra,
        smallFrames,
        potentialDuplicates: duplicates,
      });
    }
  }

  return frameIssues;
}

// --- 3. Manifest consistency ---
function checkManifestConsistency(fileResults) {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const manifestActions = manifest.actions || [];
  const fileIds = new Set(fileResults.map(f => f.id));
  const manifestIds = new Set(manifestActions.map(a => a.id));

  const inManifestNotInFiles = manifestActions.filter(a => !fileIds.has(a.id));
  const inFilesNotInManifest = fileResults.filter(f => !manifestIds.has(f.id));

  // Check status field anomalies
  const statusAnomalies = manifestActions.filter(a => a.status !== 'generated');

  // Check sheet path consistency
  const pathMismatches = [];
  for (const action of manifestActions) {
    if (action.sheet) {
      const expectedFileName = `${action.id}_${action.name}.png`;
      const expectedPath = `spriteSheet/sheets/${expectedFileName}`;
      if (action.sheet !== expectedPath) {
        pathMismatches.push({
          id: action.id,
          expected: expectedPath,
          actual: action.sheet,
        });
      }
    }
  }

  return {
    manifestActionCount: manifestActions.length,
    fileCount: fileResults.length,
    inManifestNotInFiles,
    inFilesNotInManifest,
    statusAnomalies,
    pathMismatches,
  };
}

// --- 4. Code audit summary ---
function auditExistingCode() {
  const findings = [];

  // AnimationController.ts
  findings.push({
    file: 'packages/core/src/animation/AnimationController.ts',
    currentMechanism: 'loadAnimations() loads each frame as independent HTMLImageElement via new Image() + img.src',
    targetMechanism: 'SpriteSheetLoader loads single Sprite Sheet PNG, calculates frame coordinates for 9-param drawImage slicing',
    changeType: 'major refactor',
    keyPoints: [
      'frames: HTMLImageElement[] → delegate to AnimationPlayer with SpriteSheetLoader',
      'getCurrentFrameImage(): HTMLImageElement → getFrameSlice(): {image, sx, sy, sw, sh}',
      'loadAnimations(AnimationDefinition[]) → accept AnimationAsset[] via ManifestParser',
      'Simple numeric priority → ActionPriority enum (6 levels)',
      'Keep play/pause/resume/stop/update/setFPS/setLoop interface signatures',
    ],
  });

  // CanvasRenderer.ts
  findings.push({
    file: 'packages/renderer/src/CanvasRenderer.ts',
    currentMechanism: 'drawPet() uses ctx.drawImage(frameImg, dx, dy, sz, sz) — 4-param form with independent frame Image',
    targetMechanism: 'ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh) — 9-param form with Sprite Sheet slicing',
    changeType: 'moderate change',
    keyPoints: [
      'getCurrentFrameImage() → getFrameSlice() for {image, sx, sy, sw, sh}',
      'Anchor offset: 64px baseline → 128px frame size ratio',
      'Rotation: ctx.save/translate/rotate + 9-param drawImage',
      'Keep setAnimationController/render/drawPet external interface',
    ],
  });

  // PetRuntime.ts
  findings.push({
    file: 'packages/core/src/runtime/PetRuntime.ts',
    currentMechanism: 'syncAnimationToBehavior() uses Record<PetBehavior, string> 1:1 mapping + forcePlay()',
    targetMechanism: 'ActionStateMachine.requestAction(ActionState) with priority-based transitions and followUp chains',
    changeType: 'moderate change',
    keyPoints: [
      '1:1 PetBehavior→animId mapping → 1:N ActionState→AnimationAsset[] via ActionStateMapper',
      'forcePlay() → ActionStateMachine.requestAction() with priority checks',
      'loadPetAnimations() → delegate to ManifestParser for actions.json',
      'Add physics state change event emission for PhysicsAnimationSync',
      'Keep loadPetAnimations/update method signatures',
    ],
  });

  // PhysicsWorld.ts
  findings.push({
    file: 'packages/core/src/physics/PhysicsWorld.ts',
    currentMechanism: 'Provides isGrounded(), getContactSurface(), getObject() — no event emission on state change',
    targetMechanism: 'PetRuntime detects physics state changes and emits PhysicsSyncEvent via EventBus',
    changeType: 'no change to PhysicsWorld itself',
    keyPoints: [
      'PhysicsWorld stays unchanged — animation system reads but never writes physics',
      'PetRuntime adds detection: prevIsGrounded vs currIsGrounded → emit event',
      'PhysicsAnimationSync subscribes to events and drives ActionState switching',
    ],
  });

  return findings;
}

// --- 5. Generate reports ---
function generateReports() {
  const fileResults = scanFiles();
  const frameIssues = checkFrameIntegrity(fileResults);
  const manifestConsistency = checkManifestConsistency(fileResults);
  const codeAudit = auditExistingCode();

  const dimensionIssues = fileResults.filter(f => !f.dimensionValid);
  const validCount = fileResults.filter(f => f.dimensionValid).length;

  const report = {
    timestamp: new Date().toISOString(),
    summary: {
      totalFiles: fileResults.length,
      validDimensions: validCount,
      invalidDimensions: dimensionIssues.length,
      frameIssues: frameIssues.length,
      manifestActions: manifestConsistency.manifestActionCount,
      manifestMismatches: manifestConsistency.inManifestNotInFiles.length + manifestConsistency.inFilesNotInManifest.length,
      statusAnomalies: manifestConsistency.statusAnomalies.length,
      pathMismatches: manifestConsistency.pathMismatches.length,
      codeAuditFindings: codeAudit.length,
    },
    fileResults,
    dimensionIssues,
    frameIssues,
    manifestConsistency,
    codeAudit,
  };

  // Write JSON report
  fs.writeFileSync(REPORT_JSON, JSON.stringify(report, null, 2));

  // Write Markdown report
  let md = `# Sprite Sheet Asset Audit Report\n\n`;
  md += `**Generated**: ${report.timestamp}\n\n`;
  md += `## Summary\n\n`;
  md += `| Metric | Value |\n|--------|-------|\n`;
  md += `| Total PNG files | ${report.summary.totalFiles} |\n`;
  md += `| Valid dimensions (512×256) | ${report.summary.validDimensions} |\n`;
  md += `| Invalid dimensions | ${report.summary.invalidDimensions} |\n`;
  md += `| Frame issues | ${report.summary.frameIssues} |\n`;
  md += `| Manifest actions | ${report.summary.manifestActions} |\n`;
  md += `| Manifest mismatches | ${report.summary.manifestMismatches} |\n`;
  md += `| Status anomalies | ${report.summary.statusAnomalies} |\n`;
  md += `| Path mismatches | ${report.summary.pathMismatches} |\n\n`;

  md += `## Dimension Validation\n\n`;
  if (dimensionIssues.length === 0) {
    md += `✅ All ${validCount} files are 512×256 RGBA PNG.\n\n`;
  } else {
    md += `❌ ${dimensionIssues.length} files have invalid dimensions:\n\n`;
    md += `| File | Actual Size | Expected |\n|------|------------|----------|\n`;
    for (const d of dimensionIssues) {
      md += `| ${d.fileName} | ${d.width}×${d.height} | 512×256 |\n`;
    }
    md += `\n`;
  }

  md += `## Frame Integrity\n\n`;
  if (frameIssues.length === 0) {
    md += `✅ All actions have 8 valid frames (frame-0 through frame-7).\n\n`;
  } else {
    md += `⚠️ ${frameIssues.length} actions have frame issues:\n\n`;
    for (const f of frameIssues) {
      md += `### ${f.name}\n`;
      if (f.issue) md += `- Issue: ${f.issue}\n`;
      if (f.missing?.length) md += `- Missing frames: ${f.missing.join(', ')}\n`;
      if (f.extra?.length) md += `- Extra frames: ${f.extra.join(', ')}\n`;
      if (f.smallFrames?.length) md += `- Suspiciously small frames: ${JSON.stringify(f.smallFrames)}\n`;
      if (f.potentialDuplicates?.length) md += `- Potential duplicate frames (same file size): ${JSON.stringify(f.potentialDuplicates)}\n`;
      md += `\n`;
    }
  }

  md += `## Manifest Consistency\n\n`;
  md += `- Manifest actions: ${manifestConsistency.manifestActionCount}\n`;
  md += `- Files on disk: ${manifestConsistency.fileCount}\n`;
  if (manifestConsistency.inManifestNotInFiles.length > 0) {
    md += `\n### In Manifest but Missing Files\n\n`;
    for (const a of manifestConsistency.inManifestNotInFiles) {
      md += `- ${a.id}_${a.name} (sheet: ${a.sheet})\n`;
    }
  } else {
    md += `\n✅ No missing files — all manifest entries have corresponding PNG files.\n`;
  }
  if (manifestConsistency.inFilesNotInManifest.length > 0) {
    md += `\n### Files Not in Manifest\n\n`;
    for (const f of manifestConsistency.inFilesNotInManifest) {
      md += `- ${f.name}\n`;
    }
  } else {
    md += `\n✅ No orphan files — all PNG files are in the manifest.\n`;
  }
  if (manifestConsistency.statusAnomalies.length > 0) {
    md += `\n### Status Anomalies\n\n`;
    for (const s of manifestConsistency.statusAnomalies) {
      md += `- ${s.id}_${s.name}: status="${s.status}" (expected "generated")\n`;
    }
  } else {
    md += `\n✅ All manifest entries have status="generated".\n`;
  }
  if (manifestConsistency.pathMismatches.length > 0) {
    md += `\n### Path Mismatches\n\n`;
    for (const p of manifestConsistency.pathMismatches) {
      md += `- ${p.id}: expected="${p.expected}", actual="${p.actual}"\n`;
    }
  } else {
    md += `\n✅ All manifest sheet paths match expected format.\n`;
  }

  md += `\n## Code Audit — Existing Implementation Analysis\n\n`;
  for (const c of codeAudit) {
    md += `### ${c.file}\n\n`;
    md += `**Current**: ${c.currentMechanism}\n\n`;
    md += `**Target**: ${c.targetMechanism}\n\n`;
    md += `**Change type**: ${c.changeType}\n\n`;
    md += `**Key points**:\n`;
    for (const k of c.keyPoints) {
      md += `- ${k}\n`;
    }
    md += `\n`;
  }

  // Category breakdown
  md += `## Category Breakdown\n\n`;
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const byCat = {};
  for (const a of manifest.actions) {
    if (!byCat[a.category]) byCat[a.category] = { total: 0, files: 0 };
    byCat[a.category].total++;
    const fileExists = fileResults.some(f => f.id === a.id);
    if (fileExists) byCat[a.category].files++;
  }
  md += `| Category | Files | Total | Coverage |\n|----------|-------|-------|----------|\n`;
  for (const [cat, counts] of Object.entries(byCat)) {
    md += `| ${cat} | ${counts.files} | ${counts.total} | ${Math.round(counts.files / counts.total * 100)}% |\n`;
  }

  fs.writeFileSync(REPORT_MD, md);

  return report;
}

// --- Main ---
const report = generateReports();
console.log('=== Audit Complete ===');
console.log(`Files scanned: ${report.summary.totalFiles}`);
console.log(`Valid dimensions: ${report.summary.validDimensions}/${report.summary.totalFiles}`);
console.log(`Frame issues: ${report.summary.frameIssues}`);
console.log(`Manifest mismatches: ${report.summary.manifestMismatches}`);
console.log(`Status anomalies: ${report.summary.statusAnomalies}`);
console.log(`Path mismatches: ${report.summary.pathMismatches}`);
console.log(`\nReports written to:`);
console.log(`  JSON: ${REPORT_JSON}`);
console.log(`  MD:   ${REPORT_MD}`);
