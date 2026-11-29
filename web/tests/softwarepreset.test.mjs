// Audit 12c: without a graphics card the game starts on its own Software preset: trees only to 200 m, half of them beyond 120 m, plain far trees and coarse ground sooner.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRESETS } from '../src/settings.ts';

test('the Software preset draws less than Low and is its own preset', () => {
  assert.ok(PRESETS.software.drawDistance < PRESETS.low.drawDistance);
  assert.equal(PRESETS.software.thinTrees, true);
  for (const q of ['low', 'medium', 'high', 'ultra']) assert.equal(PRESETS[q].thinTrees, false, q);
  assert.equal(PRESETS.software.shadows, 0);
});
test('a software renderer starts on it', () => {
  assert.match(readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), /if \(autoLow\) setSettings\(\{ quality: 'software'/);
});
