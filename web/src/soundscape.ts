/** What the camera hears: how much of each ambient sound there is round the point it looks at, from what stands and flows there. Pure (no audio, no
 *  three.js), so it can be tested; `Sound.ambience` in audio.ts turns the levels into sound. */

export type Ambience = {
  /** Running water near by (rivers, the sea): 0..1. */
  water: number;
  /** People: the hum of a village, voices, carts: 0..1. */
  village: number;
  /** A smithy at work near by (hammer on anvil): 0..1. */
  forge: number;
  /** Wood being cut or sawn, stone being dressed: 0..1. */
  timber: number;
  stone: number;
  /** Open country, birdsong by day, crickets by night: 0..1. */
  country: number;
  /** How high the camera is, 0 (at the ground) to 1 (far above): the wind grows and the near sounds fade with it. */
  height: number;
  /** 0 by day, 1 at night. */
  night: number;
  /** How hard it rains: 0..1. */
  rain: number;
};

export const SILENCE: Ambience = { water: 0, village: 0, forge: 0, timber: 0, stone: 0, country: 0, height: 0, night: 0, rain: 0 };

/** Building kinds that make a sound of their own while they work (the core's kind numbers, see buildings.ts's MODELS). */
const FORGE = new Set([12, 13, 14]);         // smelter, blacksmith, mint
const TIMBER = new Set([4, 5, 48, 20]);      // woodcutter, sawmill, forester, builders
const STONE = new Set([6, 8, 9, 10]);        // quarry, brickworks, mines
const STRIDE = 10;                           // (buildings_flat: kind, tier, x, z, rot, pad, status, pct, staff, residents)

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Listen at (x, z).
 * @param buildings the village's buildings_flat
 * @param wet the share (0..1) of points round (x, z) that are water
 * @param height the camera's height above (x, z)
 * @param night 0 by day, 1 at night
 * @param rain how hard it rains, 0..1
 */
export function listen(x: number, z: number, buildings: ArrayLike<number>, wet: number, height: number, night: number, rain = 0): Ambience {
  const R = 38;   // how far a building is heard (at the ground)
  let people = 0, forge = 0, timber = 0, stone = 0;
  for (let i = 0; i + STRIDE <= buildings.length; i += STRIDE) {
    const dx = buildings[i + 2] - x, dz = buildings[i + 3] - z, d2 = dx * dx + dz * dz;
    if (d2 > R * R) continue;
    const near = 1 - Math.sqrt(d2) / R, kind = buildings[i], working = buildings[i + 6] === 0 && buildings[i + 8] > 0;
    people += near * (1 + buildings[i + 9] * 0.25);
    if (!working) continue;
    if (FORGE.has(kind)) forge = Math.max(forge, near);
    else if (TIMBER.has(kind)) timber = Math.max(timber, near);
    else if (STONE.has(kind)) stone = Math.max(stone, near);
  }
  const h = smooth(15, 160, height), close = 1 - 0.85 * h;   // (the near sounds fade as the camera rises)
  const village = clamp01(people / 9);
  return {
    water: clamp01(wet * 2.2) * close,
    village: village * close,
    forge: forge * close, timber: timber * close, stone: stone * close,
    country: clamp01(1 - village * 0.8) * (1 - 0.6 * h),
    height: h,
    night: clamp01(night),
    rain: clamp01(rain),
  };
}
