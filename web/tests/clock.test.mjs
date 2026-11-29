// The village clock and real time: a slow machine must not run the village (and a PvP battle, which both sides play) slower than real time,
// and a stall, or a tab coming back, must not run a burst of ticks in one frame (audit A1.10).
import test from 'node:test';
import assert from 'node:assert/strict';
import { clockGap, owe, ticksThisFrame } from '../src/clock.ts';

/** Frames `frameMs` apart for `seconds` at `rate` ticks a second, as runClock steps them: ticks run, and the most in one frame. */
function run(frameMs, seconds, rate, stallMs = 0) {
  let acc = 0, ticks = 0, most = 0;
  const frames = [...(stallMs ? [stallMs] : []), ...Array(Math.round(seconds * 1000 / frameMs)).fill(frameMs)];
  for (const ms of frames) {
    acc = owe(acc, clockGap(ms), rate);
    let n = 0;
    for (let due = ticksThisFrame(acc); due > 0 && acc >= 1; due--) { acc -= 1; n++; }
    ticks += n; most = Math.max(most, n);
  }
  return { ticks, most };
}

test('at 60, 20, 5 and 2 frames a second the clock keeps real time (a battle at 0.5 ticks a second, 4x speed at 2)', () => {
  for (const fps of [60, 20, 5, 2]) for (const rate of [0.5, 2]) {
    const { ticks } = run(1000 / fps, 120, rate);
    assert.ok(Math.abs(ticks - 120 * rate) <= 1, `${fps} fps at ${rate} ticks/s: ${ticks} ticks in 120 s, real time is ${120 * rate}`);
  }
});

test('a stall, or a tab coming back after minutes, runs no burst of ticks', () => {
  for (const stall of [3000, 600_000]) for (const rate of [0.5, 2, 8]) {
    const { most } = run(16, 2, rate, stall);
    assert.ok(most <= 2, `${stall} ms stall at ${rate} ticks/s: ${most} ticks in one frame`);
  }
});

test('below 2 frames a second the village slows down instead of piling up work', () => {
  const { ticks, most } = run(1000, 60, 2);
  assert.ok(ticks < 120 && most <= 2, `${ticks} ticks, ${most} at most in a frame`);
});
