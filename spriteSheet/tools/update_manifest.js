#!/usr/bin/env node
/**
 * Update Manifest JSON by scanning spriteSheet/sheets/ for generated sprite sheets.
 * Automatically detects which actions have been generated based on file existence.
 */
const fs = require('fs');
const path = require('path');

const manifestPath = 'spriteSheet/manifests/actions.json';
const sheetsDir = 'spriteSheet/sheets';
const framesDir = 'spriteSheet/frames';

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// Scan for generated sheets
const generatedSheets = new Set();
if (fs.existsSync(sheetsDir)) {
  for (const file of fs.readdirSync(sheetsDir)) {
    if (file.endsWith('.png')) {
      generatedSheets.add(file.replace('.png', ''));
    }
  }
}

// Update each action status
for (const action of manifest.actions) {
  const fullName = `${action.id}_${action.name}`;
  const sheetExists = generatedSheets.has(fullName);
  const framesExist = fs.existsSync(path.join(framesDir, fullName)) &&
    fs.readdirSync(path.join(framesDir, fullName)).filter(f => f.endsWith('.png')).length >= 8;

  if (sheetExists && framesExist) {
    action.status = 'generated';
    action.sheet = `spriteSheet/sheets/${fullName}.png`;
    action.framesDir = `spriteSheet/frames/${fullName}`;
  } else {
    action.status = 'not_generated';
    delete action.sheet;
    delete action.framesDir;
  }
}

// Update summary
const generatedList = manifest.actions.filter(a => a.status === 'generated').map(a => a.id);
const notGeneratedList = manifest.actions.filter(a => a.status === 'not_generated').map(a => a.id);

manifest.summary = manifest.summary || {};
manifest.summary.generated = generatedList.length;
manifest.summary.notGenerated = notGeneratedList.length;
manifest.summary.generatedList = generatedList;
manifest.summary.notGeneratedList = notGeneratedList;

// Update category counts
if (manifest.summary.categories) {
  for (const cat of Object.keys(manifest.summary.categories)) {
    const catActions = manifest.actions.filter(a => a.category === cat);
    manifest.summary.categories[cat].generated = catActions.filter(a => a.status === 'generated').length;
    manifest.summary.categories[cat].notGenerated = catActions.filter(a => a.status === 'not_generated').length;
  }
}

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

console.log(`Updated manifest: ${generatedList.length} generated, ${notGeneratedList.length} not generated`);
console.log(`Generated: ${generatedList.join(', ')}`);
console.log(`\nNot generated: ${notGeneratedList.join(', ')}`);

// Print category breakdown
console.log('\nCategory breakdown:');
const byCat = {};
for (const a of manifest.actions) {
  if (!byCat[a.category]) byCat[a.category] = { generated: 0, total: 0 };
  byCat[a.category].total++;
  if (a.status === 'generated') byCat[a.category].generated++;
}
for (const [cat, counts] of Object.entries(byCat)) {
  console.log(`  ${cat}: ${counts.generated}/${counts.total}`);
}
