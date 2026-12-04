import test from 'node:test';
import assert from 'node:assert/strict';
import { viewportGap, screenHeight, keyboardOnly } from '../src/viewport.ts';

test('a standalone iPhone app that measures itself short by the status bar gets the gap back', () => {
  assert.equal(viewportGap(879, 926, true), 47);   // iPhone 13 Pro Max: 47 pt status bar
});
test('no gap in a browser tab, when the sizes agree, or when the difference is too large to be the status bar', () => {
  assert.equal(viewportGap(879, 926, false), 0);   // Safari's toolbars are not ours to draw under
  assert.equal(viewportGap(926, 926, true), 0);
  assert.equal(viewportGap(926, 900, true), 0);
  assert.equal(viewportGap(600, 926, true), 0);
});

test("the screen's height in the current orientation, whichever way iOS reports the screen", () => {
  assert.equal(screenHeight(428, 879, 428, 926), 926);   // iPhone 13 Pro Max in portrait, page short by the status bar
  assert.equal(viewportGap(879, Math.max(879, screenHeight(428, 879, 428, 926)), true), 47);   // lvh just as short: the screen still finds the gap
  assert.equal(screenHeight(926, 428, 428, 926), 428);   // landscape
  assert.equal(viewportGap(1180, Math.max(1180, screenHeight(320, 1180, 820, 1180)), true), 0);   // iPad Split View: no gap
});

test('the on-screen keyboard does not resize the map: only a big height drop while typing', () => {
  assert.equal(keyboardOnly(412, 500, 412, 860, true), true);    // Android keyboard opens over a text field
  assert.equal(keyboardOnly(412, 500, 412, 860, false), false);  // not typing: a real resize
  assert.equal(keyboardOnly(860, 412, 412, 860, true), false);   // turned the phone
  assert.equal(keyboardOnly(412, 800, 412, 860, true), false);   // a small change (toolbar)
  assert.equal(keyboardOnly(412, 500, 0, 0, true), false);       // nothing drawn yet
});
