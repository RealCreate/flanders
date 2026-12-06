// Replaying a history must give exactly the village the live game had (compared by the core's state hash), in any order of seeking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Replay } from '../src/replay.ts';
import { applyCmd } from '../src/commands.ts';
const { World, world_restore } = createRequire(import.meta.url)('./.wasm/game_core.js');

/** Play a short game live, recording the commands the way the client does (apply, then log with the tick it happened at). */
function live() {
  const w = new World(1337n, 0, 0), cmds = []; let n = 0;
  const do_ = (c) => { const full = { ...c, tick: Number(w.tick()), n: n++ }; applyCmd(w, full); cmds.push(full); };
  const run = (k) => { for (let i = 0; i < k; i++) w.step(); };
  w.cheat(3, 0, 0);
  do_({ op: 'cheat', kind: 3, x: 0, y: 0 });
  run(5); do_({ op: 'place', kind: 0, x: 12, y: 4, rot: 0 });
  run(30); do_({ op: 'place', kind: 1, x: -14, y: 6, rot: 0 });
  run(100); do_({ op: 'place', kind: 0, x: 18, y: 8, rot: 0 }); do_({ op: 'upgrade', idx: 1 });
  run(200); do_({ op: 'field', idx: 2, kind: 1 });
  run(150);
  return { w, cmds, final: Number(w.tick()) };
}
const source = (cmds) => ({ make: () => new World(1337n, 0, 0), apply: applyCmd, cmds });

test('replaying all of a history reproduces the live village exactly', () => {
  const { w, cmds, final } = live();
  const r = new Replay(source(cmds), final);
  const out = r.advanceTo(final);
  assert.ok(out.reached); assert.equal(r.tick, final);
  assert.equal(r.world.state_hash(), w.state_hash());
});
test('seeking forwards, backwards and forwards again gives the same village at the same tick', () => {
  const { w, cmds, final } = live();
  const r = new Replay(source(cmds), final);
  r.advanceTo(100); const mid = r.world.state_hash(); const midTick = r.tick;
  r.advanceTo(final); assert.equal(r.world.state_hash(), w.state_hash());
  const back = r.advanceTo(100); assert.ok(back.rewound); assert.equal(r.tick, midTick); assert.equal(r.world.state_hash(), mid);
  r.advanceTo(final); assert.equal(r.world.state_hash(), w.state_hash());
});
test('a time budget makes it advance in pieces without losing its place', () => {
  const { w, cmds, final } = live();
  const r = new Replay(source(cmds), final);
  let t = 0, calls = 0; const clock = () => (t += 1);   // every look at the clock costs 1ms: a 3ms budget stops after a few batches
  while (!r.advanceTo(final, 3, clock).reached && calls++ < 10000);
  assert.ok(calls >= 1, 'it took more than one call'); assert.equal(r.world.state_hash(), w.state_hash());
});
test('it never runs past the end of the history, and an empty history is just the empty map', () => {
  const { cmds, final } = live(); const r = new Replay(source(cmds), final);
  r.advanceTo(final + 99999); assert.equal(r.tick, final);
  const e = new Replay(source([])); e.advanceTo(50); assert.equal(e.tick, 0);
});
test('the callback fires when a rewind replaces the world', () => {
  const { cmds, final } = live(); const r = new Replay(source(cmds), final); let seen = 0; r.onWorld = () => seen++;
  r.advanceTo(final); assert.equal(seen, 0); r.advanceTo(10); assert.equal(seen, 1);
});

test('a history preserves both chosen heights and older automatic earthworks', () => {
  const RAISE = 33, LOWER = 34;
  const cmds = [
    { op: 'cheat', kind: 3 },
    { op: 'flatten', x: 55, y: 60 },
    { op: 'place', kind: RAISE, x: 28, y: 24, h: 9.5 },
    { op: 'batch', units: [LOWER, 28, -22, 0, LOWER, 36, -22, 0], h: 3.5 },
    { op: 'place', kind: RAISE, x: -26, y: -24 },
  ].map((cmd, tick) => ({ ...cmd, tick, n: tick }));
  const r = new Replay(source(cmds), cmds.length);
  assert.ok(r.advanceTo(cmds.length).reached);
  assert.equal(r.world.height_at(28, 24), 9.5);
  assert.equal(r.world.height_at(28, -22), 3.5);
  assert.equal(r.world.height_at(36, -22), 3.5);
  assert.ok(Math.abs(r.world.height_at(-26, -24) - 8.2) < 0.01);
});

test('research, bridge policy and battle orders replay and checkpoint in a running fight', () => {
  const cmds = [
    { op: 'cheat', kind: 3 },
    { op: 'place', kind: 51, x: -20, y: 16 },   // (a library: every study is made there)
    { op: 'research', kind: 0 },
    { op: 'armybridge', kind: 1 },
    { op: 'raid', tag: 25, units: [8, 3, 0, 2, 0, 0], tech: 32 },
    { op: 'battleorder', idx: 2, kind: 2, x: 15, y: 15, tag: 25 },
    { op: 'battleorder', idx: 4, kind: 1, x: 10, y: 10 },
  ].map((cmd, tick) => ({ ...cmd, tick, n: tick }));
  const r = new Replay(source(cmds), 25);
  assert.ok(r.advanceTo(12).reached);
  assert.ok(r.world.battle_active());
  assert.equal(r.world.military_tech(), 1);
  assert.ok(r.world.army_bridge_shortcuts());
  const resumed = world_restore(r.world.snapshot());
  assert.ok(resumed);
  while (resumed.tick() < 25n) resumed.step();
  assert.ok(r.advanceTo(25).reached);
  assert.equal(resumed.state_hash(), r.world.state_hash());
});

test('company orders replay alike on every copy and survive a checkpoint in the middle of the march', () => {
  const cmds = [
    { op: 'cheat', kind: 3 },
    { op: 'cheat', kind: 2, x: 0, y: 24 },   // (24 spearmen for the defence)
    { op: 'raid', tag: 25, units: [8, 3, 0, 2, 0, 0], tech: 0 },
    { op: 'battleorder', idx: 2, kind: 5 },   // a stance passes now (it was dropped by other players before)
    { op: 'coorder', idx: 4, kind: 1, x: 12, y: -20, angle: -1.5, rot: 10 | (2 << 8) },   // our spearmen: there, facing north, double rank
    { op: 'coorder', idx: 1, kind: 2, x: 0, y: 0, angle: 3.1, rot: 8, tag: 25 },          // the attacker's spearmen attack the hall
    { op: 'coorder', idx: 4, kind: 8, rot: 1 << 8 },                                    // flags only: hold fire instead of double rank
  ].map((cmd, tick) => ({ ...cmd, tick: tick < 3 ? tick : tick + 2, n: tick }));
  const a = new Replay(source(cmds), 40), b = new Replay(source(cmds), 40);
  assert.ok(a.advanceTo(12).reached);
  const cos = Array.from(a.world.battle_companies_flat()), co = k => cos.slice((k - 1) * 17, k * 17);
  assert.ok(cos.length >= 4 * 17, 'the attackers and our spearmen stand in companies');
  assert.deepEqual([co(4)[1], co(4)[2], co(4)[10], co(4)[11]], [0, 0, 1, 1], 'our spearmen hold, with only the hold-fire flag left');
  assert.deepEqual([co(1)[1], co(1)[10]], [1, 2], 'the attacker’s order for its own company');
  const resumed = world_restore(a.world.snapshot());
  assert.ok(resumed);
  while (resumed.tick() < 40n) resumed.step();
  assert.ok(a.advanceTo(40).reached && b.advanceTo(40).reached);
  assert.equal(b.world.state_hash(), a.world.state_hash(), 'two copies given the same orders stay alike');
  assert.equal(resumed.state_hash(), a.world.state_hash(), 'and so does one restored from a checkpoint');
});

test('arrived homage receipts replay independently in both villages', () => {
  const lord = source([]).make(), vassal = source([]).make();
  const lordLog = [], vassalLog = [];
  const act = (w, cmds, command) => {
    const cmd = { ...command, op: 'homage', tick: Number(w.tick()), n: cmds.length };
    assert.deepEqual(applyCmd(w, cmd), [1]);
    cmds.push(cmd);
  };
  const travel = (ticks) => {
    for (let n = 0; n < ticks; n++) { vassal.step(); lord.step(); }
  };
  const accept = (to, cmds, from, toTag, fromTag) => {
    const [rot, kind, x] = from.homage_letters(toTag, to.homage_seen(fromTag));
    act(to, cmds, { rot, kind, x, idx: fromTag });
    assert.equal(from.homage_letters(toTag, to.homage_seen(fromTag)).length, 0);
  };
  act(vassal, vassalLog, { kind: 1, idx: 40, x: 680, y: 80 });
  assert.equal(vassal.homage_letters(40, 0).length, 0);
  travel(51);
  accept(lord, lordLog, vassal, 40, 41);
  act(lord, lordLog, { kind: 3, idx: 41, x: 680, y: 80 });
  travel(51);
  accept(vassal, vassalLog, lord, 41, 40);
  assert.equal(vassal.liege_tag(), 40);

  for (const [w, cmds] of [[vassal, vassalLog], [lord, lordLog]]) {
    const final = Number(w.tick()), replay = new Replay(source(cmds), final);
    assert.ok(replay.advanceTo(final).reached);
    assert.equal(replay.world.state_hash(), w.state_hash());
    assert.equal(world_restore(w.snapshot()).state_hash(), w.state_hash());
  }
});
