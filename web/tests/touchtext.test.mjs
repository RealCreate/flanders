import test from 'node:test';
import assert from 'node:assert/strict';
import { touchWording } from '../src/touchtext.ts';

test('mouse words become touch words', () => {
  assert.equal(touchWording('Click the ground to build'), 'Tap the ground to build');
  assert.equal(touchWording('right-click sends the selected army there'), 'hold sends the selected army there');
  assert.equal(touchWording('Right-click to cancel'), 'Hold to cancel');
  assert.equal(touchWording('click to select · Shift+click adds · double-click selects every army in view'), 'tap to select · tap with Select more on adds · double-tap selects every army in view');
  assert.equal(touchWording('Click twice to clear it'), 'Tap twice to clear it');
  assert.equal(touchWording('when clicked, and clicking again'), 'when tapped, and tapping again');
});
test('text without mouse words is unchanged, and words that only contain "click" are left alone', () => {
  assert.equal(touchWording('Plant trees, 4 wide'), 'Plant trees, 4 wide');
  assert.equal(touchWording('a clickable banner'), 'a clickable banner');
});

test('the fixed text of the interface speaks of taps on a touch screen (audit L3)', async () => {
  const { touchTree } = await import('../src/touchtext.ts');
  const el = (name, attrs, ...kids) => ({ nodeType: 1, nodeName: name, nodeValue: null, childNodes: kids, attrs: { ...attrs }, getAttribute(n) { return this.attrs[n] ?? null; }, setAttribute(n, v) { this.attrs[n] = v; } });
  const txt = v => ({ nodeType: 3, nodeValue: v, childNodes: [] });
  const hint = txt('click to travel'), help = txt('Pick a building, then click the ground.'), key = txt('right-click');
  const cap = el('DIV', { title: 'Click to look at it on the map' }, el('SPAN', {}, hint), el('P', {}, help), el('KBD', {}, key));
  touchTree(cap);
  assert.equal(hint.nodeValue, 'tap to travel');
  assert.equal(help.nodeValue, 'Pick a building, then tap the ground.');
  assert.equal(cap.attrs.title, 'Tap to look at it on the map');
  assert.equal(key.nodeValue, 'right-click', 'a key name is left alone');
});

test('a hint on a touch screen leaves out what only a keyboard or mouse can do', async () => {
  const { touchHint } = await import('../src/touchtext.ts');
  const h = touchHint('2 armies selected · right-click the ground to march · Ctrl+right-click keeps army spacing · Shift+click adds or removes one · drag a box to select several · <kbd>G</kbd> halt · <kbd>B</kbd> send home · <kbd>Esc</kbd> deselect');
  assert.equal(h, '2 armies selected · hold the ground to march');
  assert.equal(touchHint('Click a building to select it'), 'Tap a building to select it');
  assert.equal(touchHint('<kbd>R</kbd> turns it'), 'turns it', 'a hint that is all keys keeps its words');
});
