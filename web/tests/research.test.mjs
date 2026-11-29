// The studies the Library and the armoury make, and what their buttons say (src/research.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { studyLock, AT_LIBRARY, AT_BARRACKS } from '../src/research.ts';

const all = [
  { id: 0, name: 'Padded armor', desc: '', tier: 0, prereq: 0, cost: [[0, 30]], at: AT_BARRACKS },
  { id: 13, name: 'Drill manuals', desc: '', tier: 0, prereq: 0, cost: [[8, 30]], at: AT_LIBRARY },
  { id: 14, name: 'Yew longbows', desc: '', tier: 2, prereq: 1 << 13, cost: [[0, 60]], at: AT_LIBRARY },
];
const stocks = new Array(17).fill(100);

test('a library study needs a library, then its tier, then what it builds on, then the supplies', () => {
  const [, drill, bows] = all;
  assert.equal(studyLock(drill, { tech: 0, barracks: 3, library: -1, stocks }, all).lock, 'Needs a Library');
  assert.equal(studyLock(bows, { tech: 0, barracks: 3, library: 1, stocks }, all).lock, 'Needs a Great Library');
  assert.equal(studyLock(bows, { tech: 0, barracks: 3, library: 2, stocks }, all).lock, 'Study Drill manuals first');
  assert.equal(studyLock(bows, { tech: 1 << 13, barracks: 3, library: 2, stocks: new Array(17).fill(0) }, all).lock, 'Not enough supplies');
  assert.deepEqual(studyLock(bows, { tech: 1 << 13, barracks: 3, library: 2, stocks }, all), { done: false, lock: '' });
  assert.equal(studyLock(bows, { tech: (1 << 13) | (1 << 14), barracks: 3, library: 2, stocks }, all).done, true);
});

test('an armoury study is made at the library, a barracks or none', () => {
  const padded = { ...all[0], at: AT_LIBRARY };
  assert.equal(studyLock(padded, { tech: 0, barracks: 3, library: -1, stocks }, all).lock, 'Needs a Library');
  assert.equal(studyLock(padded, { tech: 0, barracks: -1, library: 0, stocks }, all).lock, '');
  assert.equal(studyLock({ ...padded, tier: 2 }, { tech: 0, barracks: 3, library: 1, stocks }, all).lock, 'Needs a Great Library');
});

test('a study the core still marks for the barracks (an older build) asks for one', () => {
  assert.equal(studyLock(all[0], { tech: 0, barracks: -1, library: 3, stocks }, all).lock, 'Needs a Barracks');
});
