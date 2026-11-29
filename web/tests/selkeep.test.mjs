// The selection stays on the same building or ruin when the list shifts under it (src/selkeep.ts, audit A1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { anchorOf, relocate, BUILDINGS, RUINS } from '../src/selkeep.ts';

const b = (kind, x, z) => [kind, 0, x, z, 0, 0, 0, 0, 0, 0];
const flat = (...bs) => Float32Array.from(bs.flat());

test('a building that burns down before the selected one does not move the selection to its neighbour', () => {
  const before = flat(b(15, 0, 0), b(0, 10, 4), b(1, -14, 6), b(0, 20, 8));
  const a = anchorOf(before, 2, BUILDINGS);
  const after = flat(b(15, 0, 0), b(1, -14, 6), b(0, 20, 8));   // the house at index 1 burned down
  assert.equal(relocate(after, 2, a, BUILDINGS), 1);
});

test('the selected building itself gone: nothing is selected', () => {
  const before = flat(b(15, 0, 0), b(0, 10, 4));
  const a = anchorOf(before, 1, BUILDINGS);
  assert.equal(relocate(flat(b(15, 0, 0)), 1, a, BUILDINGS), null);
  assert.equal(relocate(flat(b(15, 0, 0), b(0, 30, 4)), 1, a, BUILDINGS), null);   // another house took its index
});

test('nothing changed: the same index', () => {
  const f = flat(b(15, 0, 0), b(0, 10, 4));
  assert.equal(relocate(f, 1, anchorOf(f, 1, BUILDINGS), BUILDINGS), 1);
  assert.equal(anchorOf(f, 5, BUILDINGS), null);
});

test('a ruin rebuilt by the Builders\' Yard shifts the ruins after it', () => {
  const r = (kind, x, z) => [x, z, 3, kind, 0, 0];
  const before = Float32Array.from([...r(0, 5, 5), ...r(1, 9, 9)]);
  const a = anchorOf(before, 1, RUINS);
  assert.equal(relocate(Float32Array.from(r(1, 9, 9)), 1, a, RUINS), 0);
});
