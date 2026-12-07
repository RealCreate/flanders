import * as THREE from 'three';
import { autumnUniform } from './snow';
import { CLOUD_DECL, cloudApply, cloudUniforms } from './clouds';
import type { Terrain } from './terrain';
import { GROUNDS } from './groundpaint';

/** Tall grass: clumps of a few pointed blades scattered over the meadows round the camera, swaying in the wind, as in a hand-made toy landscape. Only near the camera
 *  (they would be too small to see further off), never on roads, buildings, fields, sand, rock or water, and none on painted bare ground; a painted dry meadow grows
 *  them tall and straw-coloured, a lush or flower meadow thicker. Off on the Low and Software presets.
 *
 *  The blades are lit as if they faced up, like the ground they stand on, so a clump never shows a dark back: they read as part of the painted ground. */

type Disc = { x: number; z: number; r: number };
type Trail = { ax: number; az: number; bx: number; bz: number; r: number };

const BLADES = 9;
const DENSE_RADIUS = 42;
/** Grid of candidate spots (a clump is jittered inside its cell). */
const CELL = 1.25;

/** One clump: pointed blades round a small circle, leaning out, each a single triangle (a low-poly look). Tip and base are told apart by the vertex colour. */
function clumpGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], nor: number[] = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let b = 0; b < BLADES; b++) {
    const a = (b / BLADES) * Math.PI * 2 + rnd() * 0.6, r = 0.05 + rnd() * 0.12, w = 0.07 + rnd() * 0.05;
    const h = 0.55 + rnd() * 0.45, lean = 0.12 + rnd() * 0.3;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, tx = Math.cos(a + 1.57), tz = Math.sin(a + 1.57);
    pos.push(cx - tx * w, 0, cz - tz * w, cx + tx * w, 0, cz + tz * w, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
    const tip = 0.85 + rnd() * 0.2;   // (brighter tips read as neon from eye level: the ground they stand on is darker than its colour, see patchGround)
    col.push(0.45, 0.45, 0.45, 0.45, 0.45, 0.45, tip * 1.06, tip * 1.03, tip * 0.84);
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** How far grass keeps from the middle of a disc that keeps trees away. Those discs are wide for trees (a building's radius and more, so a crown never
 *  leans into a roof); grass may come much closer, up to a building's walls. The castle's big disc (its courtyard is paved) stays whole. */
function grassClear(r: number) { return r >= 20 ? r : Math.max(0.5, r * 0.78 - 1.2); }

function hash(x: number, z: number, k: number) { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }

export class GrassTufts {
  readonly mesh: THREE.InstancedMesh;
  private uTime = { value: 0 };
  private at = { x: Infinity, z: Infinity };
  private radius = 0;
  private clear: Disc[] = []; private lines: Trail[] = [];
  private dirty = true;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color(); private grey = new THREE.Color();
  private straw = new THREE.Color(0xd8c870);
  private up = new THREE.Vector3(0, 1, 0);

  constructor(private terrain: Terrain, max = 9000) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.uTime; cloudUniforms(sh);
      sh.uniforms.uAutumn = autumnUniform;   // (dry, straw-coloured blades in autumn: snow.ts)
      sh.fragmentShader = 'varying float vCloud; uniform float uAutumn;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', cloudApply('vCloud'))
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.32, 1.02, 0.5), uAutumn * 0.55);');
      sh.vertexShader = 'uniform float uTime; varying float vCloud;\n' + CLOUD_DECL + '\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          vCloud = cloudShade(ip);   // one shade per clump (clouds.ts)
          float k = transformed.y;   // 0 at the root, about 1 at the tip
          float gust = sin(uTime * 1.6 + ip.x * 0.23 + ip.y * 0.19) * 0.5 + 0.5;
          transformed.x += k * k * (0.10 + 0.14 * gust) * sin(uTime * 2.1 + ip.x * 0.7);
          transformed.z += k * k * (0.06 + 0.10 * gust) * cos(uTime * 1.7 + ip.y * 0.6);
        }`);
    };
    this.mesh = new THREE.InstancedMesh(clumpGeometry(), mat, max);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  }

  /** What keeps the grass away (the same as keeps the forest away: buildings, roads, fields). */
  setMasks(clear: Disc[], lines: Trail[]) { this.clear = clear; this.lines = lines; this.dirty = true; }
  /** The ground changed (painted, levelled, built on): place the clumps again. */
  invalidate() { this.dirty = true; }

  /** Call every frame: `focus` is what the camera looks at, `radius` how far round it grass grows (0: none), `snow` the snow cover (0..1). */
  update(t: number, focus: { x: number; z: number }, radius: number, snow: number) {
    this.uTime.value = t;
    const r = snow > 0.4 ? 0 : radius;
    this.mesh.visible = r > 0;
    if (r <= 0) { this.radius = 0; return; }
    if (!this.dirty && r === this.radius && Math.hypot(focus.x - this.at.x, focus.z - this.at.z) < r * 0.2) return;
    this.dirty = false; this.radius = r; this.at = { x: focus.x, z: focus.z };
    this.place(focus.x, focus.z, r);
  }

  private place(fx: number, fz: number, R: number) {
    const near = (x0: number, z0: number, x1: number, z1: number) => ({
      d: this.clear.filter(c => c.x + c.r > x0 && c.x - c.r < x1 && c.z + c.r > z0 && c.z - c.r < z1),
      l: this.lines.filter(l => Math.max(l.ax, l.bx) + l.r > x0 && Math.min(l.ax, l.bx) - l.r < x1 && Math.max(l.az, l.bz) + l.r > z0 && Math.min(l.az, l.bz) - l.r < z1),
    });
    const nearby = near(fx - R - 1, fz - R - 1, fx + R + 1, fz + R + 1);
    const maskCell = 16, buckets = new Map<number, typeof nearby>();
    const rowWidth = Math.ceil(2 * R / maskCell) + 2;
    const minX = Math.floor((fx - R) / maskCell), minZ = Math.floor((fz - R) / maskCell);
    const masksAt = (x: number, z: number) => {
      const col = Math.floor(x / maskCell), row = Math.floor(z / maskCell);
      const key = col - minX + (row - minZ) * rowWidth;
      const existing = buckets.get(key);
      if (existing) return existing;
      const x0 = col * maskCell, z0 = row * maskCell, x1 = x0 + maskCell, z1 = z0 + maskCell;
      const bucket = {
        d: nearby.d.filter(c => {
          const r = grassClear(c.r) + 0.6;
          return c.x + r > x0 && c.x - r < x1 && c.z + r > z0 && c.z - r < z1;
        }),
        l: nearby.l.filter(l => {
          const r = l.r + 0.8;
          return Math.max(l.ax, l.bx) + r > x0 && Math.min(l.ax, l.bx) - r < x1
            && Math.max(l.az, l.bz) + r > z0 && Math.min(l.az, l.bz) - r < z1;
        }),
      };
      buckets.set(key, bucket);
      return bucket;
    };
    const paint = this.terrain.paint, max = this.mesh.instanceMatrix.count;
    let n = 0;
    const i0 = Math.floor((fx - R) / CELL), i1 = Math.ceil((fx + R) / CELL), j0 = Math.floor((fz - R) / CELL), j1 = Math.ceil((fz + R) / CELL);
    for (let j = j0; j <= j1 && n < max; j++) for (let i = i0; i <= i1 && n < max; i++) {
      const x = (i + hash(i, j, 1)) * CELL, z = (j + hash(i, j, 2)) * CELL;
      const d = Math.hypot(x - fx, z - fz); if (d > R) continue;
      const kind = paint.kindAt(x, z), g = kind > 0 ? GROUNDS[kind - 1] : null;
      if (g?.bare) continue;
      // patchy: broad drifts of grass and bare-ish lawn, thicker on painted meadow
      const drift = Math.sin(x * 0.09 + Math.sin(z * 0.05) * 2) * Math.cos(z * 0.08 - x * 0.03) * 0.5 + 0.5;
      const want = kind === 2 ? 0.85 : kind === 1 || kind === 6 ? 0.7 : kind === 7 ? 0.25 : 0.12 + drift * 0.5;
      // Keep meadow detail up close and spread the same instance budget across the distance.
      const distanceDensity = 1 - 0.88 * THREE.MathUtils.smoothstep(d, DENSE_RADIUS, DENSE_RADIUS + 22);
      if (hash(i, j, 3) > want * distanceDensity) continue;
      const h = this.terrain.heightAt(x, z);
      if (h < 0.9) continue;
      if (this.terrain.slopeAt(x, z) > 0.45) continue;
      this.terrain.groundColour(x, z, this.c);
      if (!kind && this.c.g - Math.max(this.c.r, this.c.b) < 0.015) continue;   // only on green ground: not on sand, rock, dirt, pads or snow
      const masks = masksAt(x, z);
      if (masks.d.some(c => (x - c.x) ** 2 + (z - c.z) ** 2 < (grassClear(c.r) + 0.6) ** 2)) continue;
      if (masks.l.some(l => { const dx = l.bx - l.ax, dz = l.bz - l.az, p = Math.max(0, Math.min(1, ((x - l.ax) * dx + (z - l.az) * dz) / (dx * dx + dz * dz || 1))); return (x - l.ax - dx * p) ** 2 + (z - l.az - dz * p) ** 2 < (l.r + 0.8) ** 2; })) continue;
      const fade = 1 - Math.max(0, (d - R * 0.75) / (R * 0.25));   // smaller towards the edge, so the ring does not show
      const tall = (kind === 2 ? 1.25 : kind === 1 || kind === 6 ? 0.95 : 0.55 + drift * 0.45) * (0.7 + hash(i, j, 4) * 0.6) * fade;
      this.p.set(x, h - 0.05, z); this.q.setFromAxisAngle(this.up, hash(i, j, 5) * 6.28);
      const wide = 0.8 + hash(i, j, 6) * 0.7;
      this.s.set(wide, tall, wide);
      this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(n, this.m);
      // the ground's own colour, a little brighter; dry meadow straw-coloured
      if (g) this.c.setHex(g.hex);
      if (kind === 2) this.c.lerp(this.straw, 0.35);
      { const l = this.c.r * 0.2126 + this.c.g * 0.7152 + this.c.b * 0.0722; this.c.lerp(this.grey.setRGB(l, l, l), 0.18); }   // a touch less saturated, as the shaded ground under it
      this.c.multiplyScalar(0.9 + hash(i, j, 7) * 0.16);
      this.mesh.setColorAt(n, this.c);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
