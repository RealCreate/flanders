// The Paint Ground tool: give the village's ground another surface (paint.rs in the core, render/groundpaint.ts draws it).
// Two ways to paint: the Brush lays discs along a drag, and Area marks a rectangle by dragging from one corner to the other, square to the view (it is fitted to the
// box you drag, whatever its proportions). Wipe puts the natural ground back. Painting is free and changes only how the ground looks.
import * as THREE from 'three';
import { GROUNDS } from './render/groundpaint';
import { PAINT } from './net/validate';
import type { Cmd } from './net/p2p';

type Hit = { x: number; y: number; z: number };
export interface PaintHost {
  pick(e: { clientX: number; clientY: number }): Hit | null;
  heightAt(x: number, z: number): number;
  origin(): { x: number; z: number };
  yaw(): number;
  /** Try a stroke in the core; 0 when it was painted. */
  paint(kind: number, dx: number, dy: number, hw: number, hh: number, rot: number): number;
  commit(c: Partial<Cmd> & { op: 'paint' }): void;
  painted(): void;
  hint(text: string, bad?: boolean): void;
  ring: THREE.Mesh;
  outline: THREE.Line;
  error(): void;
  place(): void;
}

const BRUSH_SIZES = [1, 2, 3, 5, 8, 12, 16];
const ERRORS: Record<number, string> = { [-2]: 'Only your own land can be painted: keep the whole stroke inside the border.', [-24]: 'That is too big to paint in one go.', [-30]: 'This village holds as much paint as it can: paint over old strokes or wipe some.' };

export class PaintTool {
  kind = 3;              // the ground kind (1..8), 0 wipes
  mode: 'brush' | 'area' = 'brush';
  size = 3;
  private stroke: { last: Hit | null; start: Hit } | null = null;

  constructor(private h: PaintHost) {}

  get dragging() { return this.stroke !== null; }

  hintText(touch: boolean) {
    const what = this.kind === 0 ? 'Wipe paint' : GROUNDS[this.kind - 1].name;
    return this.mode === 'brush'
      ? `Paint ground: ${what}, brush ${this.size} wide — ${touch ? 'drag a finger' : 'drag'} to paint · R changes the size · Esc stops`
      : `Paint ground: ${what}, area — ${touch ? 'drag a finger' : 'press and drag'} from one corner to the other: the rectangle is fitted square to your view · Esc stops`;
  }

  /** The next brush size (R, or Size on a touch screen). */
  nextSize() { const i = BRUSH_SIZES.indexOf(this.size); this.size = BRUSH_SIZES[(i + 1) % BRUSH_SIZES.length]; this.drawBar(); }

  hover(e: { clientX: number; clientY: number }) {
    const hit = this.h.pick(e);
    if (this.stroke && this.mode === 'area') { if (hit) this.showRect(this.stroke.start, hit); return; }
    this.h.outline.visible = false;
    if (!hit || this.mode !== 'brush') { this.h.ring.visible = this.mode === 'brush' && !!hit; return; }
    this.h.ring.visible = true; this.h.ring.position.set(hit.x, hit.y + 0.14, hit.z); this.h.ring.scale.setScalar(this.size); this.h.ring.rotation.y = 0;
    (this.h.ring.material as THREE.MeshBasicMaterial).color.setHex(this.kind === 0 ? 0xffffff : GROUNDS[this.kind - 1].hex);
  }

  down(e: { clientX: number; clientY: number }) {
    const hit = this.h.pick(e); if (!hit) return;
    this.stroke = { last: null, start: hit };
    if (this.mode === 'brush') this.dab(hit);
  }

  move(e: { clientX: number; clientY: number }) {
    this.hover(e);
    if (!this.stroke || this.mode !== 'brush') return;
    const hit = this.h.pick(e); if (!hit) return;
    const last = this.stroke.last;
    if (!last) { this.dab(hit); return; }
    // dabs along the drag, a little closer than the brush is wide, so the stroke has no gaps
    const step = Math.max(0.8, this.size * 0.75), d = Math.hypot(hit.x - last.x, hit.z - last.z);
    for (let k = 1; k * step <= d; k++) { const t = (k * step) / d; this.dab({ x: last.x + (hit.x - last.x) * t, y: hit.y, z: last.z + (hit.z - last.z) * t }); }
  }

  up(e: { clientX: number; clientY: number }) {
    const s = this.stroke; this.stroke = null;
    if (!s) return;
    if (this.mode === 'area') {
      this.h.outline.visible = false;
      const hit = this.h.pick(e) ?? s.start;
      const r = this.rect(s.start, hit);
      if (r.hw < 1 || r.hh < 1) { this.h.hint('Drag from one corner of the area to the other.', true); return; }
      this.lay(r.dx, r.dy, r.hw, r.hh, r.rot);
    }
  }

  cancel() { this.stroke = null; this.h.outline.visible = false; this.h.ring.visible = false; }

  private dab(p: Hit) {
    if (this.stroke) this.stroke.last = p;
    const o = this.h.origin();
    this.lay(Math.round(p.x - o.x), Math.round(p.z - o.z), this.size, 0, 0, true);
  }

  private lay(dx: number, dy: number, hw: number, hh: number, rot: number, quiet = false) {
    const code = this.h.paint(this.kind, dx, dy, hw, hh, rot);
    if (code === 0) {
      this.h.commit(hh === 0 ? { op: 'paint', x: dx, y: dy, kind: this.kind, units: [hw, 0] } : { op: 'paint', x: dx, y: dy, kind: this.kind, units: [hw, hh], rot });
      this.h.painted();
      if (!quiet) this.h.place();
    } else if (!quiet || code !== -2) { this.h.hint(ERRORS[code] ?? 'That cannot be painted.', true); if (!quiet) this.h.error(); }
  }

  /** The rectangle dragged from `a` to `b`, square to the view: middle (from the hall), half-sides and turn (degrees, as the core takes it). */
  private rect(a: Hit, b: Hit) {
    const yaw = this.h.yaw();
    // across the screen is (cos yaw, -sin yaw) on the ground, into it (-sin yaw, -cos yaw); the core turns a rectangle's first side to (cos rot, sin rot)
    const deg = Math.round(((-yaw * 180 / Math.PI) % 360 + 360) % 360 / 5) * 5 % 360, a0 = deg * Math.PI / 180;
    const ux = Math.cos(a0), uz = Math.sin(a0), vx = -uz, vz = ux;
    const ddx = b.x - a.x, ddz = b.z - a.z, u = ddx * ux + ddz * uz, v = ddx * vx + ddz * vz;
    const o = this.h.origin(), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const hw = Math.min(PAINT.maxHalf, Math.max(0, Math.round(Math.abs(u) / 2))), hh = Math.min(PAINT.maxHalf, Math.max(0, Math.round(Math.abs(v) / 2)));
    return { dx: Math.round(mx - o.x), dy: Math.round(mz - o.z), hw, hh, rot: deg, ux, uz, vx, vz };
  }

  private showRect(a: Hit, b: Hit) {
    const r = this.rect(a, b), o = this.h.origin(), cx = o.x + r.dx, cz = o.z + r.dy, pts: THREE.Vector3[] = [];
    const corner = (su: number, sv: number) => { const x = cx + su * r.hw * r.ux + sv * r.hh * r.vx, z = cz + su * r.hw * r.uz + sv * r.hh * r.vz; return new THREE.Vector3(x, Math.max(0, this.h.heightAt(x, z)) + 0.3, z); };
    // each side in a few pieces, so the line follows the ground
    const cs: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]];
    for (let k = 0; k < 4; k++) for (let t = 0; t < 8; t++) { const [a0, b0] = cs[k], [a1, b1] = cs[k + 1], f = t / 8; pts.push(corner(a0 + (a1 - a0) * f, b0 + (b1 - b0) * f)); }
    pts.push(corner(-1, -1));
    this.h.outline.geometry.setFromPoints(pts); this.h.outline.visible = true;
    (this.h.outline.material as THREE.LineBasicMaterial).color.setHex(r.hw >= 1 && r.hh >= 1 ? 0xffe08a : 0xe0503a);
    this.h.hint(`Area ${r.hw * 2} × ${r.hh * 2} — let go to paint it`);
  }

  /** The bar at the bottom while the tool is chosen: grounds, Brush or Area, and the brush sizes. `show` false takes it away. */
  drawBar(show = true) {
    let bar = document.getElementById('paintbar');
    if (!show) { bar?.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'paintbar'; bar.className = 'tool-panel'; document.getElementById('tool-dock')!.appendChild(bar); bar.addEventListener('pointerdown', e => e.stopPropagation()); }
    const btn = (on: boolean) => `cursor:pointer;border-radius:5px;border:1px solid ${on ? '#ffe08a' : '#6d5a38'};background:${on ? '#7a5a22' : '#2a2014'};color:#f1e4c3;font:11px system-ui,sans-serif;padding:4px 6px`;
    const swatch = (k: number) => {
      const g = k === 0 ? null : GROUNDS[k - 1], col = g ? '#' + g.hex.toString(16).padStart(6, '0') : 'repeating-linear-gradient(45deg,#ddd 0 4px,#999 4px 8px)';
      return `<button data-k="${k}" title="${g ? g.name : 'Wipe: the natural ground again'}" style="${btn(this.kind === k)};display:flex;flex-direction:column;align-items:center;gap:2px;min-width:52px"><span style="display:block;width:26px;height:18px;border-radius:3px;background:${col};border:1px solid #0006"></span>${g ? g.name.replace(' ', '<br>') : 'Wipe'}</button>`;
    };
    bar.innerHTML = `<div style="display:flex;gap:4px;flex-wrap:wrap;max-width:520px">${[1, 2, 3, 4, 5, 6, 7, 8, 0].map(swatch).join('')}</div>
      <div style="display:flex;flex-direction:column;gap:4px;border-left:1px solid #6d5a38;padding-left:10px;justify-content:center">
        <div style="display:flex;gap:4px"><button data-m="brush" style="${btn(this.mode === 'brush')}">Brush</button><button data-m="area" title="Drag a rectangle: it is fitted to the box you drag" style="${btn(this.mode === 'area')}">Area</button></div>
        <div style="display:flex;gap:3px;${this.mode === 'brush' ? '' : 'opacity:.4;pointer-events:none'}">${BRUSH_SIZES.map(s => `<button data-s="${s}" style="${btn(this.size === s)};min-width:26px">${s}</button>`).join('')}</div>
      </div>`;
    bar.querySelectorAll<HTMLButtonElement>('[data-k]').forEach(b => b.onclick = () => { this.kind = Number(b.dataset.k); this.drawBar(); this.h.hint(this.hintText(false)); });
    bar.querySelectorAll<HTMLButtonElement>('[data-m]').forEach(b => b.onclick = () => { this.mode = b.dataset.m as 'brush' | 'area'; this.cancel(); this.drawBar(); this.h.hint(this.hintText(false)); });
    bar.querySelectorAll<HTMLButtonElement>('[data-s]').forEach(b => b.onclick = () => { this.size = Number(b.dataset.s); this.drawBar(); this.h.hint(this.hintText(false)); });
  }
}
