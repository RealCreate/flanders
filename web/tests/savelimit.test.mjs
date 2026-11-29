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

// Your own history is never cut by a count either (it once stopped at 60,000 commands: validSavedLog, a backup's save and a restart's archive).
const long = n => Array.from({ length: n }, (_, i) => signed({ op: 'place', tick: i * 2, n: i, kind: 3, x: i % 50, y: 0, rot: 0 }));

test('a saved history of 70,000 commands is read back whole', () => {
  assert.equal(validSavedLog(long(70_000)).length, 70_000);
});

test('a backup holding a village of 70,000 commands restores', async () => {
  const { checkBackup } = await import('../src/backup.ts');
  const items = { 'flanders:save:v1:home': JSON.stringify({ log: long(70_000), site: 0, tick: 140_000 }) };
  assert.deepEqual(Object.keys(await checkBackup({ format: 'flanders-backup', version: 1, created: '2026-01-01T00:00:00Z', items })), Object.keys(items));
});

test('a pulled-down village of 70,000 commands can still be brought back', async () => {
  const { validArchive } = await import('../src/restart.ts');
  const a = { format: 'flanders-archive', version: 1, epoch: 0, log: long(70_000), site: 0, name: 'x', savedAt: 1, tick: 140_000, archivedAt: 2, days: 9, buildings: 3 };
  assert.ok(validArchive(a), 'the archive is accepted');
});

test('peers: a history a peer sends is still held to a number of commands', () => {
  assert.ok(Number.isFinite(LIMITS.maxLogEntries) && LIMITS.maxLogEntries <= 60_000);
});
