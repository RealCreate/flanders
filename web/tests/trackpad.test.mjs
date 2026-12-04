import test from 'node:test';
import assert from 'node:assert/strict';
import { trackpadScroll } from '../src/trackpad.ts';

test('a trackpad scroll pans, a mouse wheel notch still zooms (touch audit T29)', () => {
  assert.equal(trackpadScroll(0, 4.5, 0), true);    // fractional: trackpad
  assert.equal(trackpadScroll(12, 0, 0), true);     // sideways: trackpad
  assert.equal(trackpadScroll(0, 8, 0), true);      // small step: trackpad
  assert.equal(trackpadScroll(0, 100, 0), false);   // a wheel notch
  assert.equal(trackpadScroll(0, -120, 0), false);
  assert.equal(trackpadScroll(0, 3, 1), false);     // line mode: a wheel
});
