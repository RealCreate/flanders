// Audit A1.1: your own saved history must never be cut short by a tick limit; peers are held by limits relative to what was already seen from them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCmd, sanitizeHash, Sequence, LIMITS } from '../src/net/validate.ts';
import { validSavedLog } from '../src/commands.ts';

const signed = c => ({ cmd: JSON.stringify(c), sig: 'x' });

test('a saved history that runs past tick 300,000 is read back whole', () => {
  const log = [];
  for (let i = 0; i < 10; i++) log.push(signed({ op: 'place', tick: 250_000 + i * 20_000, n: i, kind: 3, x: i, y: 0, rot: 0 }));
  const out = validSavedLog(log);
  assert.equal(out.length, 10, 'every command after the old limit is kept');
  assert.equal(out[9].cmd.tick, 430_000);
});

test('a single late command parses for your own history and for a peer', () => {
  assert.ok(parseCmd(JSON.stringify({ op: 'place', tick: 300_001, n: 0, kind: 3, x: 0, y: 0 }), true));
  assert.ok(parseCmd(JSON.stringify({ op: 'place', tick: 5_000_000, n: 0, kind: 3, x: 0, y: 0 })));
});

test('late hashes are still judged', () => {
  assert.ok(sanitizeHash({ tick: 400_000, hash: '123', c: 4, p: ['1'], e: 0 }));
});

test('peers: a live command still may not jump far ahead of the last one seen', () => {
  const s = new Sequence();
  assert.equal(s.acceptLive({ n: 0, tick: 400_000 - LIMITS.maxLiveJump }), false, 'the first live command is relative to tick 0');
  s.resetTo([{ n: 4, tick: 400_000 }]);
  assert.equal(s.acceptLive({ n: 5, tick: 400_000 + LIMITS.maxLiveJump }), true);
  assert.equal(s.acceptLive({ n: 6, tick: 400_000 + 2 * LIMITS.maxLiveJump + 1 }), false);
});

test('peers: a history may not jump absurdly far between two of its commands', () => {
  const a = { op: 'place', n: 0, tick: 10 }, b = { op: 'place', n: 1, tick: 10 + LIMITS.maxLogJump }, c = { op: 'place', n: 2, tick: 11 + 2 * LIMITS.maxLogJump };
  assert.equal(Sequence.checkLog([a, b]).length, 2);
  assert.equal(Sequence.checkLog([a, b, c]).length, 2, 'the entry that jumps too far ends it');
  assert.equal(Sequence.checkLog([{ op: 'place', n: 0, tick: 2 ** 31 - 1 }]).length, 0, 'not even as its first command');
});
