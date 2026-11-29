import test from 'node:test';
import assert from 'node:assert/strict';
import { CO_STRIDE, DOUBLE_RANK, HOLD_FIRE, CO_HOLD, CO_DEFENSIVE, foeNear, lineUp, moveTo, orderText, parseCompanies, selectionText, toggledFlags } from '../src/companies.ts';

const co = (id, x, z, alive = 20, extra = {}) => ({ id, side: 0, kind: 0, det: 0, alive, x, z, fx: 0, fz: -1, files: 10, mode: 0, flags: 0, stance: 0, gx: x, gz: z, hp: 1, morale: 1, ...extra });

test('the flat list from the core reads back, and empty companies are left out', () => {
  const flat = [1, 0, 1, 7, 12, 3, 4, 0, -1, 10, 1, 1, 5, 6, 7, 0.5, 0.8, 2, 1, 0, 0, 0, 0, 0, 1, 0, 10, 0, 0, 0, 0, 0, 0, 0];
  assert.equal(flat.length, 2 * CO_STRIDE);
  const [c, ...rest] = parseCompanies(flat);
  assert.equal(rest.length, 0, 'a company with nobody left');
  assert.deepEqual(c, { id: 1, side: 0, kind: 1, det: 7, alive: 12, x: 3, z: 4, fx: 0, fz: -1, files: 10, mode: 1, flags: 1, stance: 5, gx: 6, gz: 7, hp: 0.5, morale: 0.8 });
});

test('a dragged line puts the companies side by side, in the order they stand, facing away from them', () => {
  const cos = [co(2, 30, 20), co(1, 0, 20, 10)];
  const placed = lineUp(cos, { x: -10, z: 0 }, { x: 40, z: 0 });
  assert.deepEqual(placed.map(p => p.id), [1, 2], 'the one on the left takes the left of the line');
  for (const p of placed) { assert.ok(Math.abs(p.z) < 1e-9); assert.ok(Math.abs(p.angle - -Math.PI / 2) < 1e-9, 'they stand south of the line, so they face north'); }
  assert.ok(placed[1].files > placed[0].files, 'the bigger company takes more of the line');
  assert.ok(placed[0].x < placed[1].x && placed[0].x > -10 && placed[1].x < 40);
  // fronts and gaps fit inside the line
  const room = [1.15, 1.3, 1.15, 2.0][0];
  const left = placed[0].x - (placed[0].files - 1) * room / 2, right = placed[1].x + (placed[1].files - 1) * room / 2;
  assert.ok(left >= -10 - 1e-6 && right <= 40 + 1e-6, `${left} .. ${right}`);
  // from the other side, the same line faces the other way
  assert.ok(Math.abs(lineUp([co(1, 0, -20)], { x: -10, z: 0 }, { x: 10, z: 0 })[0].angle - Math.PI / 2) < 1e-9);
});

test('no front is wider than the company or than 30 files, and a click keeps the formation', () => {
  const [p] = lineUp([co(1, 0, 10, 4)], { x: -50, z: 0 }, { x: 50, z: 0 });
  assert.equal(p.files, 4);
  const [q] = lineUp([co(1, 0, 10, 30)], { x: -200, z: 0 }, { x: 200, z: 0 });
  assert.equal(q.files, 30);
  const moved = moveTo([co(1, 0, 0), co(2, 10, 0)], { x: 5, z: 40 });
  assert.deepEqual(moved.map(m => [m.x, m.z]), [[0, 40], [10, 40]]);
  assert.ok(Math.abs(moved[0].angle - Math.PI / 2) < 1e-9, 'facing the way they go');
  assert.deepEqual(lineUp([co(1, 0, 0)], { x: 5, z: 5 }, { x: 5.5, z: 5 }).map(m => [m.x, m.z]), [[5, 5]], 'a tiny drag is a click');
});

test('a right-click near an enemy company finds it, and not one of ours', () => {
  const cos = [co(1, 0, 0), co(2, 10, 0, 20, { side: 1 })];
  assert.equal(foeNear(cos, 0, { x: 11, z: 1 })?.id, 2);
  assert.equal(foeNear(cos, 0, { x: 0, z: 0 }), null);
  assert.equal(foeNear(cos, 0, { x: 30, z: 0 }), null);
});

test('words for an order and for a selection', () => {
  assert.equal(orderText({ mode: CO_HOLD, flags: HOLD_FIRE | DOUBLE_RANK, stance: CO_DEFENSIVE }), 'Holding the line · Defensive · Hold fire · Double rank');
  assert.equal(orderText({ mode: CO_HOLD, flags: 0, stance: 0 }, true), 'Marching');
  assert.equal(selectionText([co(1, 0, 0, 120), co(2, 0, 0, 120), co(3, 0, 0, 120)]), '3 companies selected · 360 soldiers · Following orders');
  assert.equal(selectionText([co(1, 0, 0, 12, { kind: 1, mode: CO_HOLD })]), '1 company selected · Archers · 12 soldiers · Holding the line');
  assert.equal(selectionText([]), '');
});

test('a flag button turns the flag on for all unless all have it', () => {
  assert.deepEqual(toggledFlags([co(1, 0, 0, 1, { flags: HOLD_FIRE }), co(2, 0, 0)], HOLD_FIRE), [HOLD_FIRE, HOLD_FIRE]);
  assert.deepEqual(toggledFlags([co(1, 0, 0, 1, { flags: HOLD_FIRE | DOUBLE_RANK }), co(2, 0, 0, 1, { flags: HOLD_FIRE })], HOLD_FIRE), [DOUBLE_RANK, 0]);
});

import { goalLabel, plateTilt } from '../src/companies.ts';
test('a plate lies along the front but never upside down or too steep, and a goal is labelled until the company is there', () => {
  assert.equal(plateTilt(0, 0, 10, 0), 0);
  assert.equal(plateTilt(0, 0, 10, 5), 27);
  assert.equal(plateTilt(10, 5, 0, 0), 27, 'the same front from its other end');
  assert.equal(plateTilt(0, 0, 1, 10), 40, 'no steeper than 40 degrees');
  assert.equal(plateTilt(0, 0, 0.2, 0), 0);
  const c = { mode: CO_HOLD, kind: 0, x: 0, z: 0, gx: 0, gz: 30, alive: 20, files: 10 };
  assert.equal(goalLabel(c), 'Advance here · Spearmen');
  assert.equal(goalLabel({ ...c, mode: 2 }), 'Attack here · Spearmen');
  assert.equal(goalLabel({ ...c, gz: 2 }), null, 'there already');
  assert.equal(goalLabel({ ...c, mode: 0 }), null);
});
