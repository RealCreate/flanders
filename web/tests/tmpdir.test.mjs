// Test files run in parallel (node --test runs one per core). A file that bundles code into a scratch folder and removes it when done
// must use a folder of its own: two files once shared tests/.tmp/, and the one that finished first deleted the other's bundle between
// writing and importing it ("Cannot find module …/bundle-….mjs"), on CI only, where there are cores enough to run them side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const here = new URL('./', import.meta.url);

test('every test file that writes scratch files keeps them in a folder of its own', () => {
  const seen = new Map();
  for (const name of readdirSync(here).filter(f => f.endsWith('.test.mjs'))) {
    const src = readFileSync(new URL(name, here), 'utf8');
    for (const m of src.matchAll(/new URL\(\s*['"`](\.\/\.tmp[^'"`]*)['"`]\s*,\s*import\.meta\.url\s*\)/g)) {
      const folder = m[1].replace(/\/?$/, '/');
      assert.notEqual(folder, './.tmp/', `${name} writes straight into the shared tests/.tmp/ folder`);
      assert.ok(!seen.has(folder), `${name} and ${seen.get(folder)} share ${folder}`);
      seen.set(folder, name);
    }
  }
  assert.ok(seen.size >= 2, 'the bundling tests were found');
});
