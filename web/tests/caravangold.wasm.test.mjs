// Audit A1.3: a caravan sold to a village with no gold printed money. The buyer's signed accept now says what it paid, and the seller is credited what its copy of
// the buyer's village shows was paid — the same number every copy of the seller's village then replays from the settle command.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { applyCmd, stepTo } from '../src/commands.ts';
const { World } = createRequire(import.meta.url)('./.wasm/game_core.js');
const IR = 7, GD = 8, B_TAG = 7, A_TAG = 5;

test('selling iron to a village with no gold earns nothing', () => {
  const a = new World(1337n, 0, 0), b = new World(1337n, 0, 0);   // the seller, and the seller's copy of the buyer's village
  a.cheat(3, 0, 0); a.cheat(0, GD, -100_000); a.cheat(0, GD, 30); b.cheat(0, GD, -100_000);
  assert.equal(b.stocks()[GD], 0);
  applyCmd(a, { op: 'caravan', tick: 0, n: 0, kind: IR, x: 400, idx: B_TAG, y: 60 });
  stepTo(a, 400);
  assert.deepEqual(Array.from(a.take_delivered()), [IR, 400, B_TAG]);
  const paid = applyCmd(b, { op: 'accept', tick: 0, n: 0, kind: IR, x: 400, idx: A_TAG, y: 0 })[0];
  assert.equal(paid, 0);
  const gold = a.stocks()[GD];
  applyCmd(a, { op: 'settle', tick: 400, n: 1, kind: IR, x: 400, idx: B_TAG, y: paid });
  assert.equal(a.stocks()[GD], gold, 'no gold from nothing (it was +560 before)');
  assert.equal(a.is_awaiting(IR, 400, B_TAG), false, 'the account is closed');
});
