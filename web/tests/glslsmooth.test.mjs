// GLSL leaves smoothstep(e0, e1, x) undefined when e0 >= e1: some drivers return garbage. Every shader written in the render code must use rising edges
// (and write a falling ramp as 1.0 - smoothstep(lo, hi, x)).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

test('no smoothstep with falling constant edges in any shader', () => {
  const dir = new URL('../src/render/', import.meta.url), bad = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.ts'))) {
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((line, i) => {
      for (const m of line.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) if (+m[1] >= +m[2]) bad.push(`${f}:${i + 1} ${m[0]}`);
    });
  }
  assert.deepEqual(bad, []);
});
