import test from 'node:test';
import assert from 'node:assert/strict';
import { zoomAbout, rayOnPlane, grabShift, DragCounter, nearestWithin, touchFrame, newTouchFrame } from '../src/render/camerafx.ts';

test('zooming in towards a point moves the target towards it, zooming out moves it away, and the point itself is a fixed point', () => {
  const t = { x: 0, z: 0 }, p = { x: 40, z: -20 };
  const closer = zoomAbout(t, p, 0.5); assert.deepEqual(closer, { x: 20, z: -10 }, 'halfway');
  const out = zoomAbout(t, p, 2); assert.deepEqual(out, { x: -40, z: 20 }, 'away from the point');
  assert.deepEqual(zoomAbout(p, p, 0.3), p, 'zooming on the target itself does not move it');
  assert.deepEqual(zoomAbout(t, p, 1), t, 'no zoom, no move');
});

test('a ray meets the ground, but not when it looks up', () => {
  const g = rayOnPlane({ x: 0, y: 10, z: 0 }, { x: 0.5, y: -1, z: 0.25 }, 0); assert.deepEqual(g, { x: 5, z: 2.5 });
  assert.equal(rayOnPlane({ x: 0, y: 10, z: 0 }, { x: 1, y: 0.2, z: 0 }, 0), null, 'looking up');
  assert.equal(rayOnPlane({ x: 0, y: 10, z: 0 }, { x: 1, y: -0.0000001, z: 0 }, 0), null, 'looking along the horizon');
  assert.ok(rayOnPlane({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, 4).x === 0, 'a raised plane');
});

test('dragging the ground keeps the grabbed point under the pointer', () => {
  const grabbed = { x: 12, z: 7 }, now = { x: 15, z: 4 }, d = grabShift(grabbed, now);
  assert.deepEqual({ x: now.x + d.x, z: now.z + d.z }, grabbed, 'after moving the target by d the pointer is over the grabbed point again');
});

test('a few pixels of jitter is a click, a real movement is a drag, summed over many small moves', () => {
  const c = new DragCounter(); for (let i = 0; i < 4; i++) c.add(1, 1); assert.equal(c.dragged, true, 'four diagonal pixels add up to over five');
  c.reset(); c.add(2, 1); c.add(1, 1); assert.equal(c.dragged, false, 'a shaky click is still a click');
  c.reset(); for (let i = 0; i < 10; i++) c.add(1, 0); assert.equal(c.dragged, true);
});

test('picking the nearest small target within reach of the pointer', () => {
  const items = [{ id: 1, sx: 100, sy: 100 }, { id: 2, sx: 130, sy: 100 }, { id: 3, sx: 400, sy: 400 }];
  assert.equal(nearestWithin(items, 118, 102, 30)?.id, 2, 'the closer of two'); assert.equal(nearestWithin(items, 105, 100, 30)?.id, 1);
  assert.equal(nearestWithin(items, 250, 250, 30), null, 'nothing near'); assert.equal(nearestWithin([], 0, 0, 30), null);
});

import { twoFingerMode, TwistGate, Glide, TWO_FINGER_DECIDE_PIXELS } from '../src/render/camerafx.ts';

test('two fingers sliding up or down together tilt; anything else works the map; nothing is decided before they have moved', () => {
  assert.equal(twoFingerMode({ dx: 1, dy: 2 }, { dx: 0, dy: 1 }), null);
  assert.equal(twoFingerMode({ dx: 1, dy: -20 }, { dx: -2, dy: -18 }), 'tilt');
  assert.equal(twoFingerMode({ dx: 0, dy: 15 }, { dx: 1, dy: 14 }), 'tilt');
  assert.equal(twoFingerMode({ dx: 0, dy: -15 }, { dx: 0, dy: 15 }), 'map');      // apart: a pinch
  assert.equal(twoFingerMode({ dx: 20, dy: 2 }, { dx: 18, dy: -1 }), 'map');      // sideways: a pan
  assert.equal(twoFingerMode({ dx: 10, dy: 10 }, { dx: 9, dy: 11 }), 'map');      // diagonal: a pan
  assert.ok(TWO_FINGER_DECIDE_PIXELS > 0);
});

test('a small twist during a pinch does not turn the camera; a deliberate one does, from then on', () => {
  const g = new TwistGate(0.17);
  assert.equal(g.step(0.05), 0); assert.equal(g.step(-0.04), 0); assert.equal(g.step(0.06), 0);   // wobble, 0.07 in all
  assert.ok(Math.abs(g.step(0.12) - 0.02) < 1e-9);                                                 // crosses the threshold: turns by the part beyond it
  assert.equal(g.step(0.03), 0.03);                                                                  // then turns freely
  g.reset(); assert.equal(g.step(0.03), 0);
});

test('a quick swipe glides on and slows down; a pause before lifting stops it', () => {
  const g = new Glide();
  for (let t = 0; t <= 100; t += 16) g.sample(1, 0, 1000 + t);          // 1 unit every 16 ms ≈ 62 units/s
  assert.ok(g.release(1110)); assert.ok(g.vx > 30, `vx ${g.vx}`);
  const first = g.advance(0.016).x; let moved = first;
  for (let i = 0; i < 200 && g.moving; i++) moved += g.advance(0.016).x;
  assert.ok(!g.moving); assert.ok(moved > first && moved < 40, `moved ${moved}`);
  const h = new Glide();
  for (let t = 0; t <= 100; t += 16) h.sample(1, 0, 1000 + t);
  assert.equal(h.release(1300), false);                                 // held still for 200 ms before lifting
});

test('a touch frame is written into the object it is given, so a finger moving across the map allocates nothing per event (audit B9)', () => {
  const out = newTouchFrame(), center = out.center;
  const two = touchFrame([{ clientX: 100, clientY: 100 }, { clientX: 140, clientY: 130 }], out);
  assert.equal(two, out, 'the same frame'); assert.equal(two.center, center, 'the same centre');
  assert.deepEqual({ ...two.center }, { clientX: 120, clientY: 115 }); assert.equal(two.distance, 50); assert.ok(Math.abs(two.angle - Math.atan2(30, 40)) < 1e-12);
  const one = touchFrame([{ clientX: 7, clientY: 9 }], out);
  assert.equal(one, out); assert.equal(one.center, center);
  assert.deepEqual({ ...one.center }, { clientX: 7, clientY: 9 }); assert.equal(one.distance, 0); assert.equal(one.angle, 0);
  const fresh = touchFrame([{ clientX: 1, clientY: 2 }, { clientX: 1, clientY: 2 }]);
  assert.notEqual(fresh, out, 'without one, a new frame'); assert.equal(fresh.distance, 4, 'two fingers together count as 4 px apart, as before');
});
