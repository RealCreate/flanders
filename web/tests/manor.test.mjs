// The manor's page side (src/manor.ts): reading manor_flat, who is a villein, which town runaways go to, the event texts and the Manor section.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseManor, statusRank, villeinsAmong, villagerFor, nearestTown, manorEventText, demandsText, manorHtml, DUES, DEMANDS, JK_RECLAIM } from '../src/manor.ts';
import { JK } from '../src/render/journey.ts';

const flat = (o = {}) => { const f = new Array(37).fill(0); for (const [i, v] of Object.entries(o)) f[i] = v; return f; };

test('manor_flat is read field by field', () => {
  const m = parseManor(flat({ 0: 70, 1: 21, 2: 9, 3: 2, 4: 5, 5: 1, 6: 1, 7: 1, 9: 2, 10: 4, 14: 1, 27: 1, 28: 6, 29: 3, 30: -7, 36: 8 }));
  assert.equal(m.villeinPct, 70); assert.equal(m.villeins, 21); assert.equal(m.free, 9); assert.equal(m.demesne, 2); assert.equal(m.dues, 5);
  assert.ok(m.customSet); assert.equal(m.above, 2); assert.equal(m.grievances, 4); assert.ok(m.court); assert.ok(m.revolt); assert.equal(m.rebels, 6);
  assert.equal(m.demands, 3); assert.equal(m.happy, -7); assert.equal(m.fadeIn, 8);
  assert.equal(parseManor([]).villeins, 0, 'a short array reads as zeros');
});

test('statuses: the share is met exactly, fixed per villager, and only those near the line change with it', () => {
  const ids = Array.from({ length: 50 }, (_, i) => i * 7 + 3);
  const at70 = villeinsAmong(ids, 70, 11), at60 = villeinsAmong(ids, 60, 11);
  assert.equal(at70.size, 35); assert.equal(at60.size, 30);
  for (const id of at60) assert.ok(at70.has(id), 'freeing villeins never binds a free tenant');
  assert.deepEqual([...villeinsAmong(ids, 70, 11)].sort(), [...at70].sort(), 'the same every time');
  assert.notDeepEqual([...villeinsAmong(ids, 70, 12)].sort(), [...at70].sort(), 'another village, other villeins');
  assert.equal(statusRank(5, 1), statusRank(5, 1));
  assert.equal(villeinsAmong(ids, 0).size, 0); assert.equal(villeinsAmong(ids, 100).size, 50);
});

test('an event names a villein, or the free tenant nearest the line (the one just freed)', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ id: i, name: `P${i}` }));
  const v = villeinsAmong(rows.map(r => r.id), 70, 3), free60 = villeinsAmong(rows.map(r => r.id), 65, 3);
  const villein = villagerFor(rows, 70, true, 3), freed = villagerFor(rows, 65, false, 3);
  assert.ok(v.has(rows.find(r => r.name === villein).id));
  const fid = rows.find(r => r.name === freed).id;
  assert.ok(!free60.has(fid) && v.has(fid), 'the newly freed tenant was a villein at 70%');
  assert.equal(villagerFor([], 70, true), null);
});

test('runaways go to the nearest chartered town within reach', () => {
  const towns = [{ tag: 1, x: 100, z: 0, market: false }, { tag: 2, x: 400, z: 0, market: true }, { tag: 3, x: 0, z: 300, market: true }, { tag: 4, x: 5000, z: 0, market: true }];
  assert.equal(nearestTown(towns, 0, 0)?.tag, 3);
  assert.equal(nearestTown(towns.slice(0, 2), 0, 0)?.tag, 2);
  assert.equal(nearestTown([towns[0], towns[3]], 0, 0), null, 'no charter near: they wait');
});

test('texts: every manor event has its own words, the bailiff is a journey, and the Manor section shows custom marks and the revolt', () => {
  const seen = new Set();
  for (let a = 1; a <= 19; a++) { const e = manorEventText(a, 2, 'Agnes'); assert.ok(e.text.length > 10, `event ${a}`); seen.add(e.text); }
  assert.equal(seen.size, 19);
  assert.match(manorEventText(2, 1, 'Agnes').text, /Agnes/);
  assert.equal(JK_RECLAIM, JK.RECLAIM);
  assert.equal(DUES.length, 4); assert.equal(DEMANDS.length, 4);
  assert.match(demandsText(1 | 4), /custom.*commuted/); assert.equal(demandsText(0), 'nothing');
  const m = parseManor(flat({ 0: 70, 1: 21, 2: 9, 3: 2, 4: 1 | 4, 5: 1, 6: 1, 7: 1, 9: 2, 10: 4, 14: 1, 18: 3, 19: 12, 27: 1, 28: 6, 29: 2 }));
  const h = manorHtml(m, { season: 1, towns: [{ tag: 9, name: 'Ghent', n: 3, riding: false }], reclaims: [{ from: 'k', tag: 5, name: 'Bruges', n: 2 }] });
  assert.match(h, /data-act="realm:6:3"/); assert.match(h, /above custom/); assert.match(h, /Mill fee/); assert.match(h, /Peasants' revolt/);
  assert.match(h, /data-act="manor:reclaim:9:3"/); assert.match(h, /data-act="manor:give:5:2"/); assert.match(h, /data-act="manor:keep:5:2"/);
  assert.match(h, /data-act="realm:9:0"/); assert.match(h, /data-act="realm:8:1"/);
});
