// Audit A1.2: a defender must fight the army the attacker really sent (what det_send took out of the field on the defender's copy of the attacker's village),
// never the units the attacker wrote into its signed command.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { applyCmd, attackUnits, validSavedLog } from '../src/commands.ts';
import { parseCmd, PEER_OPS } from '../src/net/validate.ts';
const { World } = createRequire(import.meta.url)('./.wasm/game_core.js');

const KEY = 'A'.repeat(44);

test('a forged sendatk only sends the army that exists', () => {
  const w = new World(1337n, 0, 0);   // the defender's copy of the attacker's village
  w.cheat(2, 0, 12);
  const id = w.det_form(Uint32Array.from([5, 0, 0, 0, 0, 0]));
  assert.ok(id > 0);
  const forged = { op: 'sendatk', tick: 0, n: 0, idx: id, to: KEY, units: [300, 300, 300, 300, 300, 300] };
  const sent = applyCmd(w, forged);
  assert.deepEqual(Array.from(sent), [5, 0, 0, 0, 0, 0]);
  assert.deepEqual(attackUnits(sent), [5, 0, 0, 0, 0, 0], 'the defender fights 5 spearmen, not 1,800');
});

test('a sendatk naming no army sends nobody', () => {
  const w = new World(1337n, 0, 0);
  const sent = applyCmd(w, { op: 'sendatk', tick: 0, n: 0, idx: 12345, to: KEY, units: [300, 300, 300, 300, 300, 300] });
  assert.equal(attackUnits(sent), null);
});

test('the legacy attack op is no longer accepted from peers, but an old saved history that has one still loads', () => {
  assert.ok(!PEER_OPS.includes('attack'));
  assert.equal(parseCmd(JSON.stringify({ op: 'attack', tick: 3, n: 0, to: KEY, units: [300, 300, 300, 300, 300, 300] })), null);
  const log = [{ op: 'attack', tick: 3, n: 0, to: KEY, units: [1, 0, 0, 0, 0, 0] }, { op: 'hero', tick: 4, n: 1 }].map(c => ({ cmd: JSON.stringify(c), sig: 'x' }));
  assert.equal(validSavedLog(log).length, 2);
});

test('aid sent to an ally is also what really left, not what the command says', () => {
  const w = new World(1337n, 0, 0); w.cheat(2, 1, 8);
  const id = w.det_form(Uint32Array.from([0, 4, 0, 0, 0, 0]));
  const sent = applyCmd(w, { op: 'sendaid', tick: 0, n: 0, idx: id, to: KEY, units: [100_000, 0, 0, 0, 0, 0] });
  assert.deepEqual(attackUnits(sent), [0, 4, 0, 0, 0, 0]);
});
