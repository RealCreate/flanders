// The wall designer's brushes (src/wallbrush.ts) and where wall crossbowmen stand (src/render/wallposts.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BRUSHES, brushStep, piecesAlong } from '../src/wallbrush.ts';
import { wallAlong, wallSig, WALL_TOP } from '../src/render/wallposts.ts';

const b = (kind, tier, x, z, rot = 0) => [kind, tier, x, z, rot, 0, 0, 0, 0, 0];
const flat = (...bs) => Float32Array.from(bs.flat());
const brush = id => BRUSHES.find(x => x.id === id);

test('a brush turns an option on, Shift takes it off, and it says why when there is nothing to do', () => {
  const f = flat(b(2, 2, 0, 0), b(15, 0, 50, 50));
  assert.deepEqual(brushStep(brush('stairs'), f, 0, 0, 0, 2, false), { act: 'option', bit: 0, on: true });
  assert.deepEqual(brushStep(brush('stairs'), f, 0, 1, 0, 2, false).act, 'skip', 'already has stairs');
  assert.deepEqual(brushStep(brush('stairs'), f, 0, 1, 0, 2, true), { act: 'option', bit: 0, on: false });
  assert.deepEqual(brushStep(brush('rampart'), f, 0, 0, 0, 2, false), { act: 'option', bit: 4, on: true });
  assert.equal(brushStep(brush('stairs'), f, 1, 0, 0, 0, false).act, 'skip', 'the hall is no wall');
});

test('the crossbow brush posts one more up to the piece\'s room, only on stone', () => {
  const f = flat(b(2, 2, 0, 0), b(2, 1, 6, 0));
  assert.deepEqual(brushStep(brush('crossbow'), f, 0, 0, 1, 2, false), { act: 'garrison', n: 2 });
  assert.equal(brushStep(brush('crossbow'), f, 0, 0, 2, 2, false).act, 'skip', 'full');
  assert.deepEqual(brushStep(brush('crossbow'), f, 0, 0, 2, 2, true), { act: 'garrison', n: 1 }, 'Shift takes one down');
  assert.equal(brushStep(brush('crossbow'), f, 1, 0, 0, 0, false).act, 'skip', 'not on timber');
});

test('the stone brush raises timber and gates to stone in as many upgrades as it takes', () => {
  const f = flat(b(2, 0, 0, 0), b(22, 1, 6, 0), b(2, 3, 12, 0));
  assert.deepEqual(brushStep(brush('stone'), f, 0, 0, 0, 0, false), { act: 'upgrade', times: 2 });
  assert.deepEqual(brushStep(brush('stone'), f, 1, 0, 0, 0, false), { act: 'upgrade', times: 1 }, 'a gate too');
  assert.equal(brushStep(brush('stone'), f, 2, 0, 0, 0, false).act, 'skip');
  assert.equal(brushStep(brush('stone'), f, 0, 0, 0, 0, true).act, 'skip', 'a wall is never lowered');
});

test('a drag paints the pieces it passes over, in the order it reaches them', () => {
  const f = flat(b(15, 0, 0, 0), b(2, 2, 10, 0), b(2, 2, 15, 0.5), b(2, 2, 20, 0), b(2, 2, 20, 30), b(22, 2, 25, 1));
  assert.deepEqual(piecesAlong(f, 26, 0, 9, 0), [5, 3, 2, 1]);
  assert.deepEqual(piecesAlong(f, 9, 0, 9, 0), [1], 'a click without a drag is the piece under it');
});

test('crossbowmen line up along their piece of wall', () => {
  const f = flat(b(2, 2, 0, 0), b(2, 2, 0, 4.8), b(2, 2, 30, 30, 2));
  const walls = [0, 10, 20];
  const [ux, uz] = wallAlong(f, walls, 0);
  assert.ok(Math.abs(ux) < 1e-6 && Math.abs(uz - 1) < 1e-6, 'towards the next piece');
  const [vx, vz] = wallAlong(f, walls, 20);
  assert.ok(Math.abs(vx) < 1e-6 && Math.abs(vz + 1) < 1e-6, 'a lone piece follows its own turn');
  assert.equal(wallSig(f, [0, 2, 0]), `1:2:0:${Math.fround(4.8)}`, 'only the garrisoned piece');
  assert.equal(WALL_TOP.length, 4);
});
