import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, stepAfter, loadProgress } from '../src/tutorial.ts';

const counts = (n = {}, o = {}) => ({ n: k => n[k] ?? 0, pop: 10, hall: 0, army: 0, rivals: 0, ...o });

test('every step has a title and text, and the conditions are functions', () => {
  assert.ok(STEPS.length >= 10);
  for (const s of STEPS) { assert.ok(s.title && s.text); assert.ok(s.done === undefined || typeof s.done === 'function'); }
});
test('a new village stays on the first (waiting) step', () => { assert.equal(stepAfter(0, counts()), 0); });
test('a step completes when the village has what it asks for, and the guide moves on', () => {
  const farm = STEPS.findIndex(s => s.title === 'Grain for the table');   // (food first: the farm comes before the house)
  assert.equal(stepAfter(farm, counts()), farm);
  assert.equal(STEPS[stepAfter(farm, counts({ 1: 1 }))].title, 'A home for new villagers');
});
test('it skips ahead past several finished steps but stops at one that waits for Next', () => {
  const farm = STEPS.findIndex(s => s.title === 'Grain for the table');
  const after = stepAfter(farm, counts({ 0: 5, 1: 1, 4: 1, 5: 1 }));
  assert.ok(!STEPS[after].done, 'it stops at an information step: ' + STEPS[after].title);
  assert.ok(after > farm + 2);
});
test('finishing every step ends the guide', () => {
  const all = counts({ 0: 9, 1: 9, 3: 1, 4: 1, 5: 1, 6: 1, 16: 1, 19: 1 }, { pop: 40, hall: 3, army: 20 });
  let s = 0; for (let i = 0; i < STEPS.length * 2; i++) { s = stepAfter(s, all); if (s < STEPS.length && !STEPS[s].done) s++; }
  assert.equal(s, STEPS.length);
});
test('saved progress is read back safely', () => {
  const st = v => ({ getItem: () => v });
  assert.equal(loadProgress(st(null)), null); assert.equal(loadProgress(st('done')), 'done'); assert.equal(loadProgress(st('skipped')), 'skipped');
  assert.deepEqual(loadProgress(st('3')), { step: 3 });
  for (const bad of ['-1', '99', 'abc', '2.5', '']) assert.equal(loadProgress(st(bad)), null, bad);
  assert.equal(loadProgress({ getItem: () => { throw new Error('blocked'); } }), null);
});

import { fillKeys } from '../src/tutorial.ts';
test('key names in the guide come from the player\'s own bindings', () => {
  assert.equal(fillKeys('Press {deposits} then {photo}'), 'Press V then F9');
  assert.equal(fillKeys('Press {deposits}', a => (a === 'deposits' ? 'K' : '?')), 'Press K');
  for (const s of STEPS) assert.ok(!/\{\w+\}/.test(fillKeys(s.text)), 'unfilled placeholder in: ' + s.title);
  assert.ok(STEPS.some(s => s.text.includes('{panUp}')), 'the camera step names the movement keys');
});

test('each step asks for one thing, in short sentences', () => {
  for (const s of STEPS) {
    for (const sentence of fillKeys(s.text).split(/(?<=[.!?])\s+/)) assert.ok(sentence.split(/\s+/).length <= 20, `long sentence in "${s.title}": ${sentence}`);
    assert.ok(s.text.length <= 240, `"${s.title}" is too long (${s.text.length} characters)`);
  }
});
test('defences come before the village is asked to grow', () => {
  const at = t => STEPS.findIndex(s => s.title === t);
  assert.ok(at('Water against fire') < at('A growing village') && at('Train archers') < at('A growing village'));
});

import { TUTORIAL_WORLD, TUTORIAL_SCRIPT } from '../src/tutorialvillage.ts';
import { cleanWorld } from '../src/worldname.ts';
test('the tutorial village script is ordered and its world name survives cleaning', () => {
  assert.equal(cleanWorld(TUTORIAL_WORLD), TUTORIAL_WORLD);
  for (let i = 1; i < TUTORIAL_SCRIPT.length; i++) assert.ok(TUTORIAL_SCRIPT[i].at > TUTORIAL_SCRIPT[i - 1].at);
  for (const a of TUTORIAL_SCRIPT) if (a.op === 'place') assert.ok(Math.hypot(a.dx, a.dy) >= 20 || a.kind === 6, 'keep the hall\'s surroundings clear');
});

test('on a touch screen the first step explains the gestures, not the keyboard and the mouse wheel (audit L3)', async () => {
  const { stepText } = await import('../src/tutorial.ts');
  const touch = stepText(STEPS[0], true);
  assert.doesNotMatch(touch, /\{|\bW\b|wheel|mouse/i);
  assert.match(touch, /drag/i); assert.match(touch, /pinch/i); assert.match(touch, /two fingers/i);
  assert.match(stepText(STEPS[0], false), /W A S D.*wheel/, 'the keyboard text stays for a mouse');
  for (const s of STEPS) assert.doesNotMatch(stepText(s, true), /\bclick/i, `${s.title}: no clicking on a touch screen`);
});

import { DAY_TICKS } from '../src/daycycle.ts';
import { REALM_LESSONS, realmAvailable, realmActionChapter, realmUnlockText } from '../src/realm-guide.ts';
import { GLOSSARY, searchGlossary } from '../src/realm-glossary.ts';

test('feudal chapters unlock on the first tick of their day and stay available', () => {
  const chapters = Object.entries(REALM_LESSONS);
  assert.deepEqual(chapters.map(([, lesson]) => lesson.day), [1, 2, 3, 4, 5]);
  for (const [chapter, lesson] of chapters) {
    const opens = (lesson.day - 1) * DAY_TICKS;
    if (opens) assert.equal(realmAvailable(chapter, opens - 1, false), false);
    assert.equal(realmAvailable(chapter, opens, false), true);
    assert.equal(realmAvailable(chapter, 40 * DAY_TICKS, false), true);
    assert.equal(realmAvailable(chapter, 0, true), true);
    assert.match(realmUnlockText(chapter), new RegExp(`day ${lesson.day}`));
    assert.ok(STEPS.some(s => s.title === lesson.title));
  }
});

test('the rollout gates new feudal actions and allows replies to existing obligations', () => {
  for (const [act, chapter] of [
    ['realm:6:1', 'manor'], ['crown:licence', 'crown'], ['crown:sell:0:50', 'crown'],
    ['homage:1:19:680', 'homage'], ['marriage', 'homage'], ['defy', 'homage'],
    ['fief:3:7', 'fiefs'], ['homage:16:19:7', 'fiefs'], ['bishop:1', 'fiefs'],
    ['crown:attack', 'siege'],
  ]) assert.equal(realmActionChapter(act), chapter, act);

  for (const act of ['homage:3:19:680', 'homage:6:19:0', 'homage:19:19:0', 'homage:29:19:1',
    'feudal-muster:19', 'crown:tribute', 'crown:turnback', 'manor:give:19:2', 'realm:1:0', 'gift']) {
    assert.equal(realmActionChapter(act), undefined, act);
  }
});

test('the glossary searches names, aliases and definitions across case and accents', () => {
  assert.equal(searchGlossary(' SCUT ').at(0)?.term, 'Scutage');
  assert.ok(searchGlossary('shield money').some(e => e.term === 'Scutage'));
  assert.ok(searchGlossary('banalites').some(e => e.term === 'Dues'));
  assert.ok(searchGlossary('license crenellation').some(e => e.term === 'Licence to crenellate'));
  assert.ok(searchGlossary('soldier pledged').some(e => e.term === 'Hostage'));
  assert.deepEqual(searchGlossary(''), GLOSSARY);
  assert.deepEqual(searchGlossary('no-such-feudal-phrase'), []);
});

test('the immediate unlock setting persists through a reload and graphics preset changes', async () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map(), storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  try {
    const fresh = await import('../src/settings.ts?realm-guide-new');
    assert.equal(fresh.settings().allRealmFeatures, false);
    fresh.setSettings({ allRealmFeatures: true });
    fresh.setSettings({ quality: 'low' });
    assert.equal(fresh.settings().allRealmFeatures, true);
    const reloaded = await import('../src/settings.ts?realm-guide-reload');
    assert.equal(reloaded.settings().allRealmFeatures, true);
    reloaded.setSettings({ allRealmFeatures: false });
    assert.equal(reloaded.settings().allRealmFeatures, false);
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  }
});
