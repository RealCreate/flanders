import * as THREE from 'three';
import type { Terrain } from './terrain';

/** How the pen's preview draws what it would build: `wall` a see-through run of wall joining the pieces (height and thickness of the piece that is laid),
 *  `ditch` a flat band on the ground as wide as the cut, `posts` (roads, earthworks) a small post at every piece. */
export type PenLook = { kind: 'wall'; h: number; thick: number } | { kind: 'ditch'; width: number } | { kind: 'posts' };

const OK = new THREE.Color(0x55e07a), BAD = new THREE.Color(0xe0503a);
/** The ghost wall is cut into steps this long, so it hugs the ground over bumps and down slopes like the wall that is built. */
const STEP = 1.0;
/** Pieces further apart than this are not joined (the pen spaces them closer; a gap means the run is broken there, e.g. at the map edge). */
const JOIN = 6.5;

/** The pen's preview: the outline of the building that would be laid along the stroke, green where it can go and red where it cannot. */
export class PenPreview {
  mesh: THREE.InstancedMesh;
  line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffe08a, depthTest: false, transparent: true, opacity: 0.9 }));
  /** The ghost of the run itself (walls, fences, ditches): one mesh rebuilt for each change of the stroke (at most a few thousand triangles). */
  body = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }));
  /** The top edges of the ghost, so the shape reads clearly over grass and other buildings. */
  edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }));
  private m = new THREE.Matrix4(); private c = new THREE.Color();

  constructor(private terrain: Terrain, max = 400) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 1.9, 0.7).translate(0, 0.95, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8 }), max);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
    this.line.renderOrder = 10; this.line.frustumCulled = false; this.line.visible = false;
    for (const o of [this.body, this.edges]) { o.frustumCulled = false; o.renderOrder = 9; o.visible = false; }
  }

  get objects() { return [this.mesh, this.body, this.edges, this.line]; }

  private ground(x: number, z: number) { return Math.max(0, this.terrain.heightAt(x, z)); }

  /** `path` is the outline drawn as a line (a closed figure repeats its first point at the end); `closed` joins the last piece back to the first. */
  set(pieces: { x: number; z: number; ok: boolean }[], path: { x: number; z: number }[], look: PenLook = { kind: 'posts' }, closed = false) {
    const runs = look.kind !== 'posts' && pieces.length > 0;
    // posts: every piece for roads and earthworks; for a run only small markers where pieces stand, so the joined shape is what you see
    const n = Math.min(pieces.length, this.mesh.instanceMatrix.count), post = look.kind === 'wall' ? Math.max(0.5, look.h / 1.9 + 0.15) : look.kind === 'ditch' ? 0.25 : 1;
    for (let i = 0; i < n; i++) {
      const p = pieces[i]; this.m.makeScale(look.kind === 'wall' ? 0.55 : 1, post, look.kind === 'wall' ? 0.55 : 1).setPosition(p.x, this.ground(p.x, p.z), p.z); this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.c.setHex(p.ok ? 0x55e07a : 0xe0503a));
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    const y = (x: number, z: number) => this.ground(x, z) + 0.3;
    this.line.geometry.setFromPoints(path.map(q => new THREE.Vector3(q.x, y(q.x, q.z), q.z))); this.line.visible = path.length > 1 && !runs;
    if (runs) this.buildRun(pieces.slice(0, n), look, closed); else { this.body.visible = false; this.edges.visible = false; }
  }

  /** The ghost of the joined run: a wall is a box between each pair of neighbouring pieces, cut into short steps that follow the ground (its foot a little below it,
   *  its top at the wall's height above the ground there); a ditch is a flat band laid on the ground. A span is red if either of its pieces cannot be laid. */
  private buildRun(pieces: { x: number; z: number; ok: boolean }[], look: Exclude<PenLook, { kind: 'posts' }>, closed: boolean) {
    const pos: number[] = [], col: number[] = [], idx: number[] = [], ep: number[] = [], ec: number[] = [];
    const wall = look.kind === 'wall', half = (wall ? look.thick : look.width) / 2, h = wall ? look.h : 0;
    const quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
    const pairs: [number, number][] = [];
    for (let i = 0; i + 1 < pieces.length; i++) pairs.push([i, i + 1]);
    if (closed && pieces.length > 2) pairs.push([pieces.length - 1, 0]);
    if (pieces.length === 1) pairs.push([0, 0]);
    for (const [i, j] of pairs) {
      const A = pieces[i], B = pieces[j]; let dx = B.x - A.x, dz = B.z - A.z; const L = Math.hypot(dx, dz);
      if (L > JOIN) continue;
      const k = pieces.length === 1 ? 1 : Math.max(1, Math.ceil(L / STEP)), color = A.ok && B.ok ? OK : BAD;
      // a single piece is drawn as a short stub of wall, as long as it is thick
      let ax = A.x, az = A.z; if (L < 1e-3) { dx = 1; dz = 0; ax -= half; }
      const len = L < 1e-3 ? half * 2 : L, ux = dx / (L < 1e-3 ? 1 : L), uz = dz / (L < 1e-3 ? 1 : L), nx = -uz * half, nz = ux * half;
      for (let s = 0; s < k; s++) {
        const t0 = s / k * len, t1 = (s + 1) / k * len, x0 = ax + ux * t0, z0 = az + uz * t0, x1 = ax + ux * t1, z1 = az + uz * t1;
        const g0 = this.ground(x0, z0), g1 = this.ground(x1, z1), base = pos.length / 3;
        const push = (x: number, yy: number, z: number) => { pos.push(x, yy, z); col.push(color.r, color.g, color.b); };
        if (wall) {
          // the four bottom corners (a little sunk, so a slope never shows light under the ghost) and the four top ones; one step of the wall stands on its own ground
          const b0 = g0 - 0.25, b1 = g1 - 0.25, top0 = g0 + h, top1 = g1 + h;
          push(x0 - nx, b0, z0 - nz); push(x0 + nx, b0, z0 + nz); push(x1 + nx, b1, z1 + nz); push(x1 - nx, b1, z1 - nz);
          push(x0 - nx, top0, z0 - nz); push(x0 + nx, top0, z0 + nz); push(x1 + nx, top1, z1 + nz); push(x1 - nx, top1, z1 - nz);
          quad(base + 4, base + 5, base + 6, base + 7);                 // top
          quad(base + 0, base + 3, base + 7, base + 4);                 // one face
          quad(base + 1, base + 5, base + 6, base + 2);                 // the other face
          if (s === 0) quad(base + 0, base + 4, base + 5, base + 1);    // the end caps of the span
          if (s === k - 1) quad(base + 3, base + 2, base + 6, base + 7);
          for (const sd of [-1, 1]) { ep.push(x0 + nx * sd, top0 + 0.02, z0 + nz * sd, x1 + nx * sd, top1 + 0.02, z1 + nz * sd); for (let q = 0; q < 2; q++) ec.push(color.r, color.g, color.b); }
        } else {
          const y0 = g0 + 0.12, y1 = g1 + 0.12;
          push(x0 - nx, y0, z0 - nz); push(x0 + nx, y0, z0 + nz); push(x1 + nx, y1, z1 + nz); push(x1 - nx, y1, z1 - nz);
          quad(base, base + 1, base + 2, base + 3);
          for (const sd of [-1, 1]) { ep.push(x0 + nx * sd, y0 + 0.03, z0 + nz * sd, x1 + nx * sd, y1 + 0.03, z1 + nz * sd); for (let q = 0; q < 2; q++) ec.push(color.r, color.g, color.b); }
        }
      }
    }
    const g = this.body.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const e = this.edges.geometry; e.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); e.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3)); e.computeBoundingSphere();
    this.body.visible = idx.length > 0; this.edges.visible = ep.length > 0;
  }

  clear() { this.mesh.count = 0; this.line.visible = false; this.body.visible = false; this.edges.visible = false; }
}
