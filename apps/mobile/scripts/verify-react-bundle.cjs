const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Inspect Metro's actual production graph, rather than Node/Jest resolution.
// Hoisted web dependencies can otherwise introduce a second React at runtime.
const expectedVersion = require('../package.json').dependencies.react;
const exportDir = process.argv[2];
assert.ok(exportDir, 'Usage: node scripts/verify-react-bundle.cjs <expo-export-directory>');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}

const maps = walk(exportDir).filter((file) => file.endsWith('.map'));
assert.ok(maps.length, 'No source maps found. Export with --source-maps.');

for (const file of maps) {
  const map = JSON.parse(fs.readFileSync(file, 'utf8'));
  const runtimes = map.sources.flatMap((source, index) => {
    if (!/(^|\/)react\/cjs\/react\.production(?:\.min)?\.js$/.test(source)) return [];
    const content = map.sourcesContent?.[index] || '';
    const version = /exports\.version\s*=\s*["']([^"']+)["']/.exec(content)?.[1];
    return [{ source, version }];
  });
  assert.equal(runtimes.length, 1, `${file}: expected one React production runtime, found ${JSON.stringify(runtimes)}`);
  assert.equal(runtimes[0].version, expectedVersion, `${file}: bundled React must match mobile's pinned version`);
  console.log(`${path.relative(exportDir, file)}: one React ${expectedVersion} runtime`);
}
