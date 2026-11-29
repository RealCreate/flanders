// Audit top-10 #5: the saved history lives in IndexedDB, one record per command, and a save only writes what is new; an old save in localStorage is moved over on load;
// a failed write is reported; commands still being signed when the page goes away are kept and signed on the next visit.
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveStore, migrateSave, pendingKey, writePending, takePending } from '../src/savestore.ts';

const KEY = 'flanders:save:v9:test';
const entry = n => ({ cmd: JSON.stringify({ op: 'hero', tick: n * 10, n }), sig: 's' + n });
const data = (n, extra = {}) => ({ site: 2, name: 'Ghent', savedAt: 1, tick: n * 10, v: 5, rules: 'ab', epoch: 0, log: Array.from({ length: n }, (_, i) => entry(i)), ...extra });
class MemStorage { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }

let dbn = 0;
const fresh = () => new SaveStore('test-saves-' + dbn++);

test('a save writes the history and loads it back', async () => {
  const s = fresh();
  assert.equal(await s.write(KEY, data(3)), true);
  const got = await s.load(KEY);
  assert.deepEqual(got.log, data(3).log); assert.equal(got.site, 2); assert.equal(got.tick, 30);
});

test('later saves only append the new commands', async () => {
  const s = fresh();
  await s.write(KEY, data(1000));
  const before = s.stats.written;
  await s.write(KEY, data(1003));
  assert.equal(s.stats.written - before, 3, 'three new commands written, not 1,003');
  assert.equal((await new SaveStore(s.db).load(KEY)).log.length, 1003, 'a new visit reads them all');
});

test('a replaced history (a restart) is written whole', async () => {
  const s = fresh();
  await s.write(KEY, data(50));
  const restarted = data(1, { epoch: 1 }); restarted.log = [{ cmd: JSON.stringify({ op: 'restart', tick: 0, n: 0, e: 1 }), sig: 'r' }];
  await s.write(KEY, restarted);
  const got = await new SaveStore(s.db).load(KEY);
  assert.equal(got.log.length, 1); assert.equal(got.epoch, 1);
});

test('an old save in localStorage moves into IndexedDB and leaves localStorage', async () => {
  const s = fresh(), ls = new MemStorage();
  ls.setItem(KEY, JSON.stringify(data(7)));
  const got = await migrateSave(s, ls, KEY);
  assert.equal(got.log.length, 7);
  assert.equal(ls.getItem(KEY), null, 'the localStorage copy is gone once it is safely in IndexedDB');
  assert.equal((await new SaveStore(s.db).load(KEY)).log.length, 7);
  assert.equal((await migrateSave(s, ls, KEY)).log.length, 7, 'the next visit reads IndexedDB');
});

test('without IndexedDB the save stays in localStorage', async () => {
  const s = fresh(); s.broken = true; const ls = new MemStorage();
  ls.setItem(KEY, JSON.stringify(data(4)));
  const got = await migrateSave(s, ls, KEY);
  assert.equal(got.log.length, 4); assert.ok(ls.getItem(KEY), 'kept where it is');
});

test('a failed write is reported, and the next one writes everything it missed', async () => {
  const s = fresh();
  await s.write(KEY, data(2));
  s.failNext = true;
  assert.equal(await s.write(KEY, data(5)), false);
  assert.equal(await s.write(KEY, data(6)), true);
  assert.equal((await new SaveStore(s.db).load(KEY)).log.length, 6);
});

test('commands not yet saved, or still being signed, when the page goes away are kept for the next visit', async () => {
  const ls = new MemStorage();
  const log = data(5).log;
  writePending(ls, KEY, 3, log, [{ op: 'hero', tick: 60, n: 5 }, { op: 'hero', tick: 70, n: 6 }]);
  assert.ok(ls.getItem(pendingKey(KEY)));
  const sign = async c => ({ cmd: JSON.stringify(c), sig: 'new' });
  const merged = await takePending(ls, KEY, log.slice(0, 3), sign);
  assert.equal(merged.length, 7, 'the two unsaved signed ones and the two unsigned ones');
  assert.equal(JSON.parse(merged[6].cmd).n, 6);
  assert.equal(ls.getItem(pendingKey(KEY)), null);
  // pending written against another history is ignored
  writePending(ls, KEY, 3, log, []);
  const other = [entry(0), entry(1), { cmd: JSON.stringify({ op: 'place', tick: 20, n: 2 }), sig: 'x' }];
  assert.equal((await takePending(ls, KEY, other, sign)).length, 3);
});

test('only saves of an older map version are cleared away (audit A3)', async () => {
  const { saveIsOlderMap } = await import('../src/savestore.ts');
  assert.equal(saveIsOlderMap('flanders:save:v6:world', 7), true);
  assert.equal(saveIsOlderMap('flanders:save:v7:world', 7), false);
  assert.equal(saveIsOlderMap('flanders:save:v8:world:pve', 7), false);   // a newer build's village: never deleted by an old copy of the page
  assert.equal(saveIsOlderMap('flanders:save:v12:world', 7), false);
  assert.equal(saveIsOlderMap('flanders:save:world', 7), true);           // the earliest saves had no version
  assert.equal(saveIsOlderMap('flanders:name', 7), false);
});
