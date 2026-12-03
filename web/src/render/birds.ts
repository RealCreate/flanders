import * as THREE from 'three';
import type { Terrain } from './terrain';

/** Birds: a few small flocks crossing the sky round the camera by day, dark birds over the land and gulls over the water, their wings beating in the shader.
 *  Each flock flies straight across at its own height and pace and, once far behind the view, comes in again from another side. Only a look: nothing here is
 *  game state, and with no randomness tied to the game it may differ between players. */

const FLOCKS = 4, MAX_PER = 10, RANGE = 260;

interface Flock { x: number; z: number; y: number; dx: number; dz: number; speed: number; n: number; gull: boolean; seed: number }

/** One bird: a slim body along +z (the way it flies) and two wings whose tips (aWing = 1) beat up and down. Span about 1.8 units. */
function birdGeometry(): THREE.BufferGeometry {
  const p = [
    // body: a thin diamond, nose to tail
    0, 0, 0.55,  0.12, 0, 0,  0, 0, -0.5,
    0, 0, 0.55,  0, 0, -0.5, -0.12, 0, 0,
    // wings: root along the body, tip out and a little back
    0.1, 0, 0.18,  0.9, 0, -0.12,  0.1, 0, -0.18,
    -0.1, 0, 0.18,  -0.1, 0, -0.18,  -0.9, 0, -0.12,
    // the tail, a small fan
    0, 0, -0.4,  0.16, 0, -0.68,  -0.16, 0, -0.68,
  ];
  const wing = p.map((_, i) => i % 3 === 0 ? Math.min(1, Math.abs(p[i]) / 0.9) : -1).filter(v => v >= 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  g.computeVertexNormals();
  return g;
}

export class Birds {
  readonly mesh: THREE.InstancedMesh;
  private flocks: Flock[] = [];
  private uTime = { value: 0 };
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1);
  private e = new THREE.Euler(); private c = new THREE.Color();
  private rnd: () => number;

  constructor(private terrain: Terrain, seed = 1234) {
    let st = seed >>> 0; this.rnd = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.uTime;
      sh.vertexShader = 'uniform float uTime; attribute float aWing;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          // each bird beats its wings at its own phase (from where it is), now and then holding them out to glide
          float ph = dot(instanceMatrix[3].xz, vec2(0.37, 0.61));
          float beat = sin(uTime * 9.0 + ph * 6.0), glide = smoothstep(0.3, 0.8, sin(uTime * 0.7 + ph));
          transformed.y += aWing * aWing * mix(beat * 0.55, 0.08, glide);
          transformed.x *= 1.0 - aWing * 0.12 * (1.0 - glide) * (0.5 + 0.5 * beat);
        }`);
    };
    this.mesh = new THREE.InstancedMesh(birdGeometry(), mat, FLOCKS * MAX_PER);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FLOCKS * MAX_PER * 3), 3);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = false;
  }

  private spawn(f: Flock | null, cx: number, cz: number): Flock {
    // come in from the edge of the range, heading across it (not straight at the centre: a little to one side)
    const a = this.rnd() * Math.PI * 2, x = cx + Math.cos(a) * RANGE, z = cz + Math.sin(a) * RANGE;
    const h = a + Math.PI + (this.rnd() - 0.5) * 1.0;
    const gull = this.terrain.wetAt(x, z) && this.rnd() < 0.8;
    const nf: Flock = { x, z, y: 30 + this.rnd() * 30, dx: Math.cos(h), dz: Math.sin(h), speed: gull ? 5 + this.rnd() * 2 : 7 + this.rnd() * 4, n: gull ? 3 + Math.floor(this.rnd() * 4) : 5 + Math.floor(this.rnd() * (MAX_PER - 4)), gull, seed: this.rnd() * 100 };
    if (f) Object.assign(f, nf);
    return nf;
  }

  /** `dt` and `seconds` in real time; `cx, cz` the camera's focus; `night` 0..1 (the birds roost after dusk); `show` false hides them (crowds off). */
  update(dt: number, seconds: number, cx: number, cz: number, night: number, show: boolean) {
    this.mesh.visible = show && night < 0.5;
    if (!this.mesh.visible) return;
    this.uTime.value = seconds;
    if (!this.flocks.length) for (let i = 0; i < FLOCKS; i++) { const f = this.spawn(null, cx, cz); const back = this.rnd() * RANGE * 1.6; f.x += f.dx * back; f.z += f.dz * back; this.flocks.push(f); }
    let k = 0;
    for (const f of this.flocks) {
      f.x += f.dx * f.speed * dt; f.z += f.dz * f.speed * dt;
      // gone far past the view (or wandered far from where the camera now is): start again from another side
      if (Math.hypot(f.x - cx, f.z - cz) > RANGE * 1.15 && (f.x - cx) * f.dx + (f.z - cz) * f.dz > 0) this.spawn(f, cx, cz);
      const ground = Math.max(0, this.terrain.heightAt(f.x, f.z));
      const yaw = Math.atan2(f.dx, f.dz), sx = f.dz, sz = -f.dx;   // (sideways)
      this.c.set(f.gull ? 0xe9ece8 : 0x2b2a2e);
      for (let i = 0; i < f.n; i++) {
        // a loose V: each bird a row back and to one side, drifting a little in and out of place
        const row = Math.ceil(i / 2), side = i === 0 ? 0 : (i % 2 ? 1 : -1), w = seconds * 0.6 + f.seed + i * 1.7;
        const back = row * 2.2 + Math.sin(w) * 0.5, out = side * row * 1.9 + Math.cos(w * 0.8) * 0.4;
        this.p.set(f.x - f.dx * back + sx * out, ground + f.y + Math.sin(w * 1.3) * 0.6 + (f.gull ? 0 : row * 0.3), f.z - f.dz * back + sz * out);
        this.e.set(0, yaw, Math.sin(w * 0.9) * 0.15); this.q.setFromEuler(this.e);
        this.s.setScalar(f.gull ? 1.25 : 1);
        this.mesh.setMatrixAt(k, this.m.compose(this.p, this.q, this.s)); this.mesh.setColorAt(k, this.c); k++;
      }
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
