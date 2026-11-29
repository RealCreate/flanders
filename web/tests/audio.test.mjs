// iOS audio after an interruption (audit B8): the context is resumed by the next gesture whenever it is not running, and suspended while hidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepAudioAlive } from '../src/audio.ts';

function setup(suspendHidden = true) {
  const ev = {}; const on = (t, f) => { (ev[t] ??= []).push(f); };
  const ctx = { state: 'running', calls: [], resume() { this.calls.push('resume'); this.state = 'running'; return Promise.resolve(); }, suspend() { this.calls.push('suspend'); this.state = 'suspended'; return Promise.resolve(); } };
  const doc = { hidden: false, addEventListener: on }, win = { addEventListener: on };
  keepAudioAlive(ctx, doc, win, () => suspendHidden);
  const fire = t => (ev[t] ?? []).forEach(f => f());
  return { ctx, doc, fire };
}

test('an interrupted context is resumed by the next tap', () => {
  const { ctx, fire } = setup();
  ctx.state = 'interrupted'; fire('pointerdown');
  assert.deepEqual(ctx.calls, ['resume']); assert.equal(ctx.state, 'running');
  fire('pointerdown'); assert.deepEqual(ctx.calls, ['resume'], 'nothing to do while it runs');
});

test('hidden: suspended; shown again: resumed', () => {
  const { ctx, doc, fire } = setup();
  doc.hidden = true; fire('visibilitychange'); assert.equal(ctx.state, 'suspended');
  fire('pointerdown'); assert.equal(ctx.state, 'suspended', 'not while hidden');
  doc.hidden = false; fire('visibilitychange'); assert.equal(ctx.state, 'running');
});

test('on a desktop that keeps the sound in the background, hiding changes nothing', () => {
  const { ctx, doc, fire } = setup(false);
  doc.hidden = true; fire('visibilitychange'); assert.equal(ctx.state, 'running');
});
