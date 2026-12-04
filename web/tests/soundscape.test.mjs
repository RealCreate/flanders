import test from 'node:test';
import assert from 'node:assert/strict';
import { listen } from '../src/soundscape.ts';
import { autumnCover, rainAt } from '../src/render/snow.ts';

// buildings_flat rows: kind, tier, x, z, rot, pad, status, pct, staff, residents
const row = (kind, x, z, { status = 0, staff = 1, residents = 0 } = {}) => [kind, 0, x, z, 0, 0, status, 0, staff, residents];

test('empty land is open country, quiet of people', () => {
  const a = listen(0, 0, [], 0, 20, 0);
  assert.equal(a.village, 0); assert.equal(a.forge, 0); assert.equal(a.water, 0);
  assert.ok(a.country > 0.9);
});

test('a working smithy near by is heard; an idle one or a far one is not', () => {
  assert.ok(listen(0, 0, row(13, 5, 0), 0, 20, 0).forge > 0.8);
  assert.equal(listen(0, 0, row(13, 5, 0, { status: 1 }), 0, 20, 0).forge, 0);
  assert.equal(listen(0, 0, row(13, 5, 0, { staff: 0 }), 0, 20, 0).forge, 0);
  assert.equal(listen(0, 0, row(13, 80, 0), 0, 20, 0).forge, 0);
});

test('a crowded street hums and drowns the countryside', () => {
  const f = []; for (let i = 0; i < 12; i++) f.push(...row(0, (i % 4) * 6, Math.floor(i / 4) * 6, { residents: 4 }));
  const a = listen(9, 6, f, 0, 20, 0);
  assert.ok(a.village > 0.9); assert.ok(a.country < 0.3);
});

test('the near sounds fade as the camera rises, the wind grows', () => {
  const low = listen(0, 0, row(5, 3, 0), 0.5, 10, 0), high = listen(0, 0, row(5, 3, 0), 0.5, 200, 0);
  assert.ok(high.timber < low.timber * 0.3); assert.ok(high.water < low.water * 0.3);
  assert.ok(high.height > 0.95 && low.height === 0);
});

test('autumn: none in spring and summer, full late in autumn, gone under the winter snow', () => {
  const day = 240, season = 10 * day;
  assert.equal(autumnCover(0.5 * season), 0);
  assert.equal(autumnCover(1.5 * season), 0);
  assert.ok(autumnCover(2.8 * season) > 0.99);
  assert.equal(autumnCover(3.6 * season), 0);
});

test('rain: showers come and go, never in winter, on some days only', () => {
  const day = 240, season = 10 * day; let wetDays = 0, winter = 0, max = 0;
  for (let d = 0; d < 40; d++) {
    let any = 0; for (let k = 0; k < day; k += 2) { const r = rainAt(d * day + k); any = Math.max(any, r); max = Math.max(max, r); if (d >= 30) winter = Math.max(winter, r); }
    if (any > 0.3) wetDays++;
  }
  assert.equal(winter, 0);
  assert.ok(wetDays >= 5 && wetDays <= 25, `wet days ${wetDays}`);
  assert.ok(max <= 1 && max > 0.5);
  assert.equal(rainAt(1234), rainAt(1234 + 4 * season));   // (the same every year)
});
