import type * as THREE from 'three';
import { CLOUD_DECL, cloudApply, cloudUniforms } from './clouds.ts';

/** Snow on the village in winter: one shader patch, added to the shared materials (buildings, terrain, trees), whitens whatever faces up (roofs, the ground,
 *  the tops of walls, crowns and log piles) with a soft, uneven edge, and leaves walls and steep faces bare. One shared uniform says how much: it settles over
 *  the first day and a half of winter and melts over the last two days and the first day of spring. Nothing here is part of the game state: the season is. */

const SEASON_DAYS = 10;   // (the core's SEASON_DAYS)
const DAY_TICKS = 240;    // (daycycle.ts's; kept here so this module loads under plain node: tests/snow.test.mjs checks the two agree)
const YEAR = 4 * SEASON_DAYS * DAY_TICKS;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much snow lies (0..1) at a tick of the game clock. Seasons run spring, summer, autumn, winter, each SEASON_DAYS days. */
export function snowCover(tick: number): number {
  const y = (((tick % YEAR) + YEAR) % YEAR) / (SEASON_DAYS * DAY_TICKS);   // 0..4 through the year, in seasons (winter is 3..4)
  const w = y < 1 ? y + 4 : y;   // (spring's first day counts as the end of winter, so the melt runs on across the new year)
  return smooth(3.0, 3.15, w) * (1 - smooth(3.8, 4.1, w));
}

/** How far autumn has coloured the leaves (0..1) at a tick: they turn over the first half of autumn, hold, and fall in the first days of winter (the forest
 *  is then green again under the snow: its crowns stand for evergreen masses as much as for single trees). */
export function autumnCover(tick: number): number {
  const y = (((tick % YEAR) + YEAR) % YEAR) / (SEASON_DAYS * DAY_TICKS);
  return smooth(2.05, 2.5, y) * (1 - smooth(3.05, 3.3, y));
}
/** The shared amount of autumn colour, read by the leaves (forest crowns, yard trees), the grass and the falling leaves. */
export const autumnUniform = { value: 0 };
/** Autumn colour for a leaf colour `c`: only broad-leaved greens turn (the conifers' greens are bluer, b/g above about half, and stay), each tree to its own
 *  mix of gold, orange and rust by `seed` (0..1). Needs `uniform float uAutumn;`. */
export const AUTUMN_GLSL = `
vec3 autumnTint(vec3 c, float seed) {
  float bg = c.b / max(c.g, 0.001), leafy = step(0.001, uAutumn) * smoothstep(0.53, 0.47, bg) * smoothstep(0.0, 0.04, c.g - c.r);
  float lum = dot(c, vec3(0.3, 0.59, 0.11)) * 1.45;
  vec3 turned = mix(mix(vec3(1.18, 0.98, 0.32), vec3(1.3, 0.62, 0.2), smoothstep(0.25, 0.7, seed)), vec3(1.15, 0.4, 0.22), smoothstep(0.75, 1.0, seed)) * lum;
  return mix(c, turned, uAutumn * leafy * (0.55 + 0.45 * fract(seed * 7.13)));
}`;

/** How hard it rains (0..1) at a tick. Showers come from the game clock (the same on every machine, nothing in the game state): on some days a shower of a
 *  few hours, most often in spring and autumn, now and then in summer, never in winter (it snows then). Each rises over about an hour and dies away again. */
export function rainAt(tick: number): number {
  const DAY = DAY_TICKS, t = ((tick % YEAR) + YEAR) % YEAR, day = Math.floor(t / DAY), season = Math.floor(day / SEASON_DAYS);
  if (season === 3) return 0;
  const h = (n: number) => { const x = Math.sin(day * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  if (h(1) > [0.45, 0.25, 0.5][season]) return 0;   // (the chance of a shower that day: spring, summer, autumn)
  const start = 0.1 + h(2) * 0.6, len = 0.1 + h(3) * 0.18, f = t / DAY - day;   // (when in the day it comes, and for how long)
  const strength = 0.55 + 0.45 * h(4);
  return strength * smooth(start, start + 0.04, f) * (1 - smooth(start + len, start + len + 0.05, f));
}
/** The shared wetness of surfaces (0..1): it follows the rain, and dries more slowly than it wets (see main.ts). */
export const wetUniform = { value: 0 };

/** The shared amount of snow, as a uniform every patched material reads. */
export const snowUniform = { value: 0 };

const DECL = `uniform float uSnow, uWet; varying vec3 vSnowWP;
float snowHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
float snowNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), f.x), mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const FRAG = `
  if (uSnow > 0.001) {
    vec3 snowN = inverseTransformDirection(normal, viewMatrix);
    float sn = snowNoise(vSnowWP.xz * 0.45) * 0.6 + snowNoise(vSnowWP.xz * 2.3 + 7.0) * 0.4;
    // a face takes snow up to about 55 degrees off flat (a steep roof holds it, a wall does not); the noise makes the edge ragged, thin snow (early, melting)
    // shows in patches first, and even deep snow lets a little ground through here and there
    float cover = smoothstep(0.38, 0.62, snowN.y + (sn - 0.5) * 0.3) * smoothstep(0.0, 0.35, uSnow - (1.0 - sn) * 0.45 + 0.2) * (0.86 + 0.14 * smoothstep(0.25, 0.5, sn));
    vec3 snowCol = vec3(0.95, 0.96, 0.98) * (0.93 + 0.09 * sn);
    #ifdef USE_COLOR
      snowCol *= mix(1.0, dot(vColor.rgb, vec3(0.333)), 0.55);   // (keeps the baked shade of eaves and corners)
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, cover);
    #if defined( STANDARD )
      roughnessFactor = mix(roughnessFactor, 0.7, cover);
    #endif
  }
  // rain (rainAt): wet surfaces are darker and glossier, most of all those that face up (roofs, the ground, the tops of walls), where water stands
  if (uWet > 0.001) {
    vec3 wetN = inverseTransformDirection(normal, viewMatrix);
    float up = smoothstep(0.2, 0.9, wetN.y);
    diffuseColor.rgb *= 1.0 - uWet * (0.22 + 0.18 * up) * (1.0 - uSnow);
    #if defined( STANDARD ) || defined( PHYSICAL )
      roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.35, uWet * up * (1.0 - uSnow));
    #endif
  }
`;
const VERT = `
  {
    vec4 snowP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      snowP = instanceMatrix * snowP;
    #endif
    vSnowWP = (modelMatrix * snowP).xyz;
  }`;

type Patched = THREE.Material & { userData: { snowy?: boolean } };
/** Add the snow (and the cloud shadows) to a material, after whatever shader patch it already has. Safe to call twice (the second does nothing). */
/** A shader patch that says what it does: `patchOf` (the patch it adds to) or `patchTag` (a name shared by every patch made the same way), so that
 *  materials made one by one with the same patch can share one batch (see `foldKey` in buildings.ts). */
export type PatchFn = THREE.Material['onBeforeCompile'] & { patchOf?: THREE.Material['onBeforeCompile']; patchTag?: string };

export function addSnow<T extends THREE.Material>(mat: T): T {
  const m = mat as unknown as Patched;
  if (m.userData.snowy) return mat;
  m.userData.snowy = true;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey(), leaves = !!m.userData.leaves;   // (leaves: a material of tree crowns, which turn in autumn)
  m.onBeforeCompile = (sh, renderer) => {
    before.call(m, sh, renderer);
    sh.uniforms.uSnow = snowUniform; sh.uniforms.uWet = wetUniform;
    if (leaves) {   // autumn colour, before the snow and the light (one shade per tree: its position)
      sh.uniforms.uAutumn = autumnUniform;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAutumn;' + AUTUMN_GLSL)
        .replace('#include <common>', '#include <common>\nvarying vec2 vLeafP;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = autumnTint(diffuseColor.rgb, fract(sin(dot(floor(vLeafP * 0.25), vec2(12.9898, 78.233))) * 43758.5453));');
      // the tree's own position picks its shade (an instanced forest tree; a yard tree, merged into a batch, goes by the four-unit square it stands in)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeafP;').replace('#include <project_vertex>', `
        #ifdef USE_INSTANCING
          vLeafP = (modelMatrix * instanceMatrix[3]).xz;
        #else
          vLeafP = (modelMatrix * vec4(transformed, 1.0)).xz;
        #endif
        #include <project_vertex>`);
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowWP;').replace('#include <project_vertex>', VERT + '\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + DECL).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG);
    // and the cloud shadows (clouds.ts), which want a world position too; the ground has its own already (groundtex.ts)
    if (!sh.fragmentShader.includes('cloudShade') && sh.fragmentShader.includes('#include <aomap_fragment>')) {
      cloudUniforms(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CLOUD_DECL).replace('#include <aomap_fragment>', cloudApply('cloudShade(vSnowWP.xz)'));
    }
  };
  // (the batches fold surfaces whose patches do the same: this one is the earlier patch plus the snow, whichever material it was made for)
  (m.onBeforeCompile as PatchFn).patchOf = before;
  // three caches compiled shaders by this key: it must tell apart every combination of the earlier patch with the snow
  m.customProgramCacheKey = () => key + (leaves ? '|snow|leaves' : '|snow');
  m.needsUpdate = true;
  return mat;
}

/** A material cloned from a snowy one has lost the patch (clone does not copy it): give it the same. */
export function keepSnow(from: THREE.Material, to: THREE.Material) {
  if (!(from as Patched).userData.snowy) return;
  to.onBeforeCompile = from.onBeforeCompile; to.customProgramCacheKey = from.customProgramCacheKey; (to as Patched).userData.snowy = true; to.needsUpdate = true;
}
