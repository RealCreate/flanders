// Ordering companies about in a battle (the core's company.rs; the arithmetic is in companies.ts): selecting them (a click on a soldier or on a company's plate, a dragged box), sending
// them (right-click: march there in formation; right-click an enemy company: attack it; right-drag: form up along the dragged line, with the places shown on the ground while dragging),
// the bar of orders for the selection, a parchment plate over every company with its kind and strength, and the route each selected company still has to march.
import * as THREE from 'three';
import type { World } from './wasm/game_core.js';
import type { Terrain } from './render/terrain';
import { PathLine } from './render/field';
import { viewW, viewH } from './viewport';
import { BATTLE_STRIDE } from './bosses';
import {
  CO_AGGRESSIVE, CO_DEFENSIVE, CO_FALL_BACK, CO_FOCUS, CO_HOLD, CO_SET_FLAGS, DOUBLE_RANK, HOLD_FIRE, KIND_PLURAL,
  foeNear, goalLabel, lineUp, moveTo, orderText, plateTilt, parseCompanies, selectionText, toggledFlags, type Company, type Placement,
} from './companies';

/** The battle whose companies the player may order: our own village's (tag 0, side 0), or the one our army attacks (our tag, side 1); `peer` is that village's key. */
export interface CoBattle { world: World; tag: number; side: number; peer: string | null }
export interface CoOrder { id: number; mode: number; x: number; z: number; angle: number; files: number; flags: number }

/** Depth of one rank by kind (the core's `company::spacing`). */
const RANK_DEPTH = [1.35, 1.5, 1.35, 2.6];
const MAX_DOTS = 600;
/** Beyond this camera distance the plates give way to the battlefield itself. */
const PLATE_FAR = 230;

/** Quick selection by troop type (-1: every company of ours). */
/** A touch screen (device.ts sets body.mobile): the bar's texts say tap instead of click, and how to form a line with a finger (touch audit T14). */
const onTouch = () => typeof document !== 'undefined' && !!document.body?.classList.contains('mobile');

const PICKS = [{ kind: -1, label: 'All', title: 'Select every company of yours' }, { kind: 0, label: 'Spearmen', title: 'Select your spearmen' }, { kind: 2, label: 'Swordsmen', title: 'Select your swordsmen' },
  { kind: 1, label: 'Archers', title: 'Select your archers' }, { kind: 3, label: 'Knights', title: 'Select your knights' }];

const BUTTONS: { act: string; label: string; title: string }[] = [
  { act: 'hold', label: 'Hold', title: 'Stop and hold the line where they stand (L)' },
  { act: 'attack', label: 'Attack', title: 'Pick a point or an enemy company: they march there formed up and fall on whoever is near' },
  { act: 'fallback', label: 'Fall back', title: 'Pick a point: they withdraw to it facing the enemy, without stopping to fight' },
  { act: 'holdfire', label: 'Hold fire', title: 'Archers do not shoot until the enemy is upon them (O)' },
  { act: 'double', label: 'Double rank', title: 'Stand twice as deep on half the front (U)' },
  { act: 'aggressive', label: 'Aggressive', title: 'Stance: fight harder (+15% damage) but take 10% more' },
  { act: 'defensive', label: 'Defensive', title: 'Stance: fight tighter (-10% damage) and take 15% less' },
  { act: 'clear', label: 'Clear', title: 'Give the selected companies back to their troop group’s orders' },
];

export class CompanyControl {
  selected: number[] = [];
  private world: World | null = null;
  private cos: Company[] = []; private cosTick = -1n; private cosAt = 0;
  /** A point order (Attack, Fall back) waiting for the next click on the field. */
  pending: number | null = null;
  private line: { a: { x: number; z: number }; sx: number; sy: number; drawn: boolean; placed: Placement[] } | null = null;
  private dots: THREE.InstancedMesh;
  private routes: PathLine[] = [];
  private routeAt = 0;
  private plates: HTMLDivElement[] = [];
  private bar: HTMLDivElement;
  private barSig = '';
  private m = new THREE.Matrix4(); private v = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private terrain: Terrain, private cam: () => THREE.Camera, private battle: () => CoBattle | null,
    private send: (b: CoBattle, orders: CoOrder[]) => boolean, private icon: (kind: number) => string, private say: (text: string) => void) {
    const disc = new THREE.CircleGeometry(0.42, 10); disc.rotateX(-Math.PI / 2);
    this.dots = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: 0xf2d27a, transparent: true, opacity: 0.85, depthTest: false }), MAX_DOTS);
    this.dots.renderOrder = 13; this.dots.frustumCulled = false; this.dots.count = 0; this.dots.visible = false;
    scene.add(this.dots);
    this.bar = document.createElement('div');
    this.bar.id = 'co-bar'; this.bar.className = 'tool-row'; this.bar.hidden = true;
    this.bar.innerHTML = `<span class="co-sel" aria-live="polite"></span><span class="co-pick"><span class="co-pick-label">Select:</span> ${PICKS.map(p => `<button type="button" class="tool-action small" data-pick="${p.kind}" title="${p.title}">${p.label}</button>`).join('')}</span><span class="co-btns">${BUTTONS.map(b => `<button type="button" class="tool-action" data-co="${b.act}" title="${b.title}">${b.label}</button>`).join('')}</span>`;
    this.bar.onclick = e => {
      const t = e.target as HTMLElement, act = t.closest<HTMLElement>('[data-co]')?.dataset.co, pick = t.closest<HTMLElement>('[data-pick]')?.dataset.pick;
      if (act) this.act(act); else if (pick !== undefined) this.pick(Number(pick), e.shiftKey || e.ctrlKey);
    };
    const orders = document.getElementById('battle-orders');
    orders?.parentElement?.insertBefore(this.bar, orders);
  }

  /** The companies of the battle we may order, read once a tick. */
  companies(b: CoBattle): Company[] {
    const t = b.world.tick(), now = performance.now();
    if (this.world !== b.world || t !== this.cosTick || now - this.cosAt > 250) { this.world = b.world; this.cosTick = t; this.cosAt = now; this.cos = parseCompanies(b.world.battle_companies_flat()); }
    return this.cos;
  }
  private chosen(b: CoBattle) { const cos = this.companies(b); return this.selected.map(id => cos.find(c => c.id === id && c.side === b.side)).filter((c): c is Company => !!c); }

  /** Our companies as rows for the command screen. */
  rows(b: CoBattle) { return this.companies(b).filter(c => c.side === b.side).map(c => ({ id: c.id, kind: c.kind, alive: c.alive, hp: c.hp, morale: c.morale, order: orderText(c, c.mode === CO_HOLD && Math.hypot(c.gx - c.x, c.gz - c.z) > 4) })); }

  select(ids: number[], add = false) {
    this.selected = add ? [...new Set([...this.selected, ...ids])] : [...ids];
    if (!this.selected.length) this.pending = null;
    this.barSig = '';
  }
  /** Esc: drop a waiting order, else the selection. False when there was nothing to drop. */
  cancel() {
    if (this.line) { this.line = null; this.showDots([]); return true; }
    if (this.pending !== null) { this.pending = null; this.barSig = ''; return true; }
    if (this.selected.length) { this.select([]); return true; }
    return false;
  }

  /** A click on the field (`hit` the ground under it). A waiting order goes there; else a click on one of our soldiers selects his company. True when it was used. */
  tap(hit: { x: number; z: number } | null, add: boolean): boolean {
    const b = this.battle(); if (!b || !hit) return false;
    if (this.pending !== null && this.selected.length) { const mode = this.pending; this.pending = null; this.orderAt(b, hit, mode); return true; }
    const id = this.companyAt(b, hit);
    if (id) { this.select(this.selected.includes(id) && add ? this.selected.filter(i => i !== id) : [id], add); return true; }
    if (!add && this.selected.length) this.select([]);
    return false;
  }

  /** Our companies whose middle is inside a dragged rectangle (screen pixels). True when any were. */
  box(x0: number, y0: number, x1: number, y1: number, add: boolean): boolean {
    const b = this.battle(); if (!b) return false;
    const [a, c] = [Math.min(x0, x1), Math.max(x0, x1)], [d, e] = [Math.min(y0, y1), Math.max(y0, y1)];
    const ids = this.companies(b).filter(co => co.side === b.side && this.onScreen(co.x, co.z, (sx, sy) => sx >= a && sx <= c && sy >= d && sy <= e)).map(co => co.id);
    if (!ids.length) return false;
    this.select(ids, add);
    this.say(`${this.selected.length} ${this.selected.length === 1 ? 'company' : 'companies'} selected — right-click to march, right-drag to form a line.`);
    return true;
  }

  /** A right-click with companies selected: march there in formation, or attack the enemy company clicked. True when it was used. */
  context(hit: { x: number; z: number } | null): boolean {
    const b = this.battle(); if (!b || !this.selected.length || !hit) return false;
    const mode = this.pending ?? CO_HOLD; this.pending = null;
    this.orderAt(b, hit, mode);
    return true;
  }

  /** Should a right-drag draw a line (rather than turn the camera)? */
  wantsRight() { return !!this.battle() && this.selected.length > 0; }
  rightDown(hit: { x: number; z: number } | null, sx: number, sy: number) { this.line = hit ? { a: hit, sx, sy, drawn: false, placed: [] } : null; }
  rightMove(hit: { x: number; z: number } | null, sx: number, sy: number) {
    const b = this.battle(), l = this.line;
    if (!b || !l || !hit) return;
    if (!l.drawn && Math.hypot(sx - l.sx, sy - l.sy) < 8) return;
    l.drawn = true;
    const sel = this.chosen(b);
    l.placed = lineUp(sel, l.a, hit);
    const pts: number[] = [];
    for (const p of l.placed) { const c = sel.find(q => q.id === p.id)!; for (const v of b.world.co_preview(p.id, p.x, p.z, p.angle, p.files, c.flags)) pts.push(v); }
    this.showDots(pts);
  }
  /** The right button let go: a drawn line becomes the companies' orders. True when it was a line (not a click). */
  /** A line being drawn is dropped without giving any order (a second finger came down, or the touch was cancelled). */
  dropLine() { this.line = null; this.showDots([]); }
  rightUp(): boolean {
    const b = this.battle(), l = this.line; this.line = null; this.showDots([]);
    if (!b || !l?.drawn) return false;
    const sel = this.chosen(b);
    const mode = this.pending ?? CO_HOLD; this.pending = null;
    this.issue(b, l.placed.map(p => ({ id: p.id, mode, x: p.x, z: p.z, angle: p.angle, files: p.files, flags: sel.find(c => c.id === p.id)?.flags ?? 0 })));
    return true;
  }

  private orderAt(b: CoBattle, hit: { x: number; z: number }, mode: number) {
    const sel = this.chosen(b); if (!sel.length) return;
    const foe = mode !== CO_FALL_BACK ? foeNear(this.companies(b), b.side, hit) : null;
    const goal = foe ? { x: foe.x, z: foe.z } : hit;
    const placed = moveTo(sel, goal);
    this.issue(b, placed.map(p => ({ id: p.id, mode: foe ? CO_FOCUS : mode, x: p.x, z: p.z, angle: p.angle, files: p.files, flags: sel.find(c => c.id === p.id)!.flags })));
  }

  private issue(b: CoBattle, orders: CoOrder[]) {
    if (!orders.length) return;
    if (!this.send(b, orders)) this.say('The order could not be given.');
    this.barSig = '';
  }

  /** Select our companies of one kind (-1: all of them); Shift adds them to the selection. */
  pick(kind: number, add = false) {
    const b = this.battle(); if (!b) return;
    const ids = this.companies(b).filter(c => c.side === b.side && (kind < 0 || c.kind === kind)).map(c => c.id);
    if (ids.length) this.select(ids, add); else this.say('You have no such company in the fight.');
  }

  /** One of the bar's buttons. */
  act(what: string) {
    const b = this.battle(); if (!b) return;
    const sel = this.chosen(b); if (!sel.length) return;
    const keep = (c: Company, mode: number, flags = c.flags): CoOrder => ({ id: c.id, mode, x: 0, z: 0, angle: 0, files: 0, flags });
    switch (what) {
      case 'hold': this.issue(b, sel.map(c => { const f = this.front(c); return { id: c.id, mode: CO_HOLD, x: f.x, z: f.z, angle: Math.atan2(c.fz, c.fx), files: Math.max(1, Math.min(30, c.files)), flags: c.flags }; })); break;
      case 'attack': this.pending = this.pending === CO_FOCUS ? null : CO_FOCUS; this.barSig = ''; break;
      case 'fallback': this.pending = this.pending === CO_FALL_BACK ? null : CO_FALL_BACK; this.barSig = ''; break;
      case 'holdfire': case 'double': { const flags = toggledFlags(sel, what === 'holdfire' ? HOLD_FIRE : DOUBLE_RANK); this.issue(b, sel.map((c, i) => keep(c, CO_SET_FLAGS, flags[i]))); break; }
      case 'aggressive': case 'defensive': { const s = what === 'aggressive' ? CO_AGGRESSIVE : CO_DEFENSIVE; this.issue(b, sel.map(c => keep(c, c.stance === s ? 0 : s))); break; }
      case 'clear': this.issue(b, sel.map(c => keep(c, 0))); break;
    }
  }

  /** Where the middle of a company's front stands (the core keeps orders by the front, the flat list gives the middle of the soldiers). */
  private front(c: Company) {
    const files = Math.max(1, (c.flags & DOUBLE_RANK) ? Math.ceil(c.files / 2) : c.files), ranks = Math.ceil(c.alive / files);
    const back = (ranks - 1) * 0.5 * (RANK_DEPTH[c.kind] ?? 1.35);
    return { x: c.x + c.fx * back, z: c.z + c.fz * back };
  }

  /** Our company with a soldier standing within reach of a point on the ground. */
  private companyAt(b: CoBattle, p: { x: number; z: number }, reach = 2.2): number {
    const u = b.world.battle_units_flat(), of = b.world.battle_unit_companies();
    let best = 0, bd = reach;
    for (let i = 0, o = 0; o + BATTLE_STRIDE <= u.length; i++, o += BATTLE_STRIDE) {
      if (u[o] !== b.side || !(u[o + 6] > 0) || !of[i]) continue;
      const d = Math.hypot(u[o + 2] - p.x, u[o + 3] - p.z); if (d < bd) { bd = d; best = of[i]; }
    }
    return best;
  }

  private onScreen(x: number, z: number, test: (sx: number, sy: number) => boolean, lift = 2.2) {
    this.v.set(x, this.terrain.walkAt(x, z) + lift, z).project(this.cam());
    return this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1 && test((this.v.x * 0.5 + 0.5) * viewW(), (-this.v.y * 0.5 + 0.5) * viewH());
  }

  private showDots(pts: number[]) {
    const n = Math.min(MAX_DOTS, pts.length >> 1);
    for (let i = 0; i < n; i++) { const x = pts[2 * i], z = pts[2 * i + 1]; this.m.makeTranslation(x, this.terrain.walkAt(x, z) + 0.12, z); this.dots.setMatrixAt(i, this.m); }
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true; this.dots.visible = n > 0;
  }

  /** Every frame: the plates, the routes of the selected companies and the order bar. */
  frame(now: number, hidden = false) {
    const b = hidden ? null : this.battle();
    if (!b) {
      if (this.selected.length || this.pending !== null) { this.selected = []; this.pending = null; }
      for (const p of [...this.plates, ...this.goals]) if (!p.hidden) p.hidden = true;
      for (const r of this.routes) r.mesh.visible = false;
      if (!this.bar.hidden) this.bar.hidden = true;
      return;
    }
    const cos = this.companies(b);
    this.selected = this.selected.filter(id => cos.some(c => c.id === id && c.side === b.side));
    this.drawPlates(b, cos);
    if (now - this.routeAt > 250) { this.routeAt = now; this.drawRoutes(b); }
    this.drawBar(b);
  }

  private drawPlates(b: CoBattle, cos: Company[]) {
    const camPos = this.cam().position;
    const order = cos.map(c => ({ c, d: Math.hypot(c.x - camPos.x, c.z - camPos.z) })).filter(e => e.d < PLATE_FAR).sort((p, q) => (Number(this.selected.includes(q.c.id)) - Number(this.selected.includes(p.c.id))) || p.d - q.d);
    // where each plate goes on the screen; one that would lie on a nearer plate of its own side is counted on that plate instead ("+2")
    const shown: { c: Company; sx: number; sy: number; tilt: number; more: number }[] = [];
    for (const { c } of order) {
      let sx = 0, sy = 0, ex = 0, ey = 0;
      const lift = c.kind === 3 ? 3.6 : 2.8;
      if (!this.onScreen(c.x, c.z, (x, y) => { sx = x; sy = y; return true; }, lift)) continue;
      const under = shown.find(p => Math.abs(p.sx - sx) < 54 && Math.abs(p.sy - sy) < 20);
      if (under) { if (under.c.side === c.side) under.more++; continue; }
      // the plate lies along the company's front, as the ranks do on the screen
      const tilt = this.onScreen(c.x - c.fz * 3, c.z + c.fx * 3, (x, y) => { ex = x; ey = y; return true; }, lift) ? plateTilt(sx, sy, ex, ey) : 0;
      shown.push({ c, sx, sy, tilt, more: 0 });
    }
    let n = 0;
    for (const { c, sx, sy, tilt, more } of shown) {
      let el = this.plates[n];
      if (!el) {
        el = document.createElement('div'); el.className = 'co-plate';
        el.onclick = e => { const id = Number((e.currentTarget as HTMLElement).dataset.co); const bb = this.battle(); if (!bb) return; const co = this.companies(bb).find(q => q.id === id); if (co?.side === bb.side) this.select(this.selected.includes(id) && (e.shiftKey || e.ctrlKey) ? this.selected.filter(i => i !== id) : [id], e.shiftKey || e.ctrlKey); };
        el.oncontextmenu = e => { e.preventDefault(); const id = Number((e.currentTarget as HTMLElement).dataset.co); const bb = this.battle(); const co = bb && this.companies(bb).find(q => q.id === id); if (bb && co && co.side !== bb.side && this.selected.length) this.context({ x: co.x, z: co.z }); };
        document.body.appendChild(el); this.plates[n] = el;
      }
      const mine = c.side === b.side, sel = mine && this.selected.includes(c.id);
      const sig = `${c.id}|${c.kind}|${c.alive}|${mine}|${sel}|${Math.round(c.hp * 20)}|${c.flags}|${c.stance}|${more}`;
      if (el.dataset.sig !== sig) {
        el.dataset.sig = sig; el.dataset.co = String(c.id);
        el.className = `co-plate ${mine ? 'mine' : 'foe'}${sel ? ' sel' : ''}`;
        el.title = `${KIND_PLURAL[c.kind] ?? 'Soldiers'} · ${c.alive} · ${orderText(c, false)}${more ? ` · ${more} more ${more === 1 ? 'company' : 'companies'} behind (zoom in)` : ''}${mine ? '' : ' · right-click with companies selected to attack'}`;
        el.innerHTML = `${this.icon(c.kind)}<b>${c.alive}</b>${c.flags & HOLD_FIRE ? '<em title="Holding fire">HF</em>' : ''}${more ? `<small>+${more}</small>` : ''}<i><s style="width:${Math.round(Math.max(0, Math.min(1, c.hp)) * 100)}%"></s></i>`;
      }
      if (el.hidden) el.hidden = false;
      el.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%) rotate(${tilt}deg)`;
      n++;
    }
    for (let i = n; i < this.plates.length; i++) if (!this.plates[i].hidden) this.plates[i].hidden = true;
    this.drawGoals(b, cos);
  }

  private goals: HTMLDivElement[] = [];
  /** A label where each selected company on the move is going: "Advance here · Spearmen". */
  private drawGoals(b: CoBattle, cos: Company[]) {
    let n = 0;
    for (const id of this.selected) {
      const c = cos.find(q => q.id === id);
      if (!c || !goalLabel(c)) continue;
      let sx = 0, sy = 0;
      if (!this.onScreen(c.gx, c.gz, (x, y) => { sx = x; sy = y; return true; }, 0.9)) continue;
      let el = this.goals[n];
      if (!el) { el = document.createElement('div'); el.className = 'co-goal'; document.body.appendChild(el); this.goals[n] = el; }
      const text = goalLabel(c)!; if (el.textContent !== text) el.textContent = text;
      if (el.hidden) el.hidden = false;
      el.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%)`;
      n++;
    }
    for (let i = n; i < this.goals.length; i++) if (!this.goals[i].hidden) this.goals[i].hidden = true;
  }

  private drawRoutes(b: CoBattle) {
    let n = 0;
    for (const id of this.selected) {
      const r = b.world.company_route(id); if (r.length < 4) continue;
      const pts: number[] = []; for (let i = 0; i + 1 < r.length; i += 2) pts.push(r[i], r[i + 1], 0);
      let line = this.routes[n];
      if (!line) { line = new PathLine(this.terrain); this.scene.add(line.mesh); this.routes[n] = line; }
      line.set(pts, true, true); n++;
    }
    for (let i = n; i < this.routes.length; i++) this.routes[i].mesh.visible = false;
  }

  private drawBar(b: CoBattle) {
    const sel = this.chosen(b);
    const touch = onTouch(), tap = touch ? 'tap' : 'click';
    const text = selectionText(sel) + (this.pending === CO_FOCUS ? ` · ${tap} where to attack` : this.pending === CO_FALL_BACK ? ` · ${tap} where to fall back to` : touch && sel.length ? ' · hold the ground to march, hold then drag to form a line' : '');
    const kinds = new Set(this.companies(b).filter(c => c.side === b.side).map(c => c.kind));
    const sig = `${text}|${sel.map(c => `${c.flags}${c.stance}${c.kind}`).join()}|${this.pending}|${[...kinds].join()}`;
    if (sig === this.barSig) return;
    this.barSig = sig;
    this.bar.hidden = false;   // (in a fight we may order, the bar stays: with nothing selected it offers the quick selection)
    // Nothing selected: the bar is one short row of quick picks, the how-to in its tooltip; the troop-group orders below then speak for everyone.
    // Companies selected: their own orders take the row, and the group orders step aside (one set of buttons at a time).
    const selEl = this.bar.firstElementChild as HTMLElement;
    selEl.textContent = text; selEl.hidden = !text;
    (this.bar.querySelector('.co-pick-label') as HTMLElement).title = touch ? 'Tap a soldier or a plate, or pick a kind' : 'Click a soldier or a plate, drag a box, or pick a kind';
    (this.bar.querySelector('.co-btns') as HTMLElement).hidden = !sel.length;
    this.bar.classList.toggle('has-sel', sel.length > 0);
    this.bar.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(btn => { const k = Number(btn.dataset.pick); btn.hidden = k >= 0 && !kinds.has(k); });
    const all = (f: (c: Company) => boolean) => sel.length > 0 && sel.every(f);
    const pressed: Record<string, boolean> = { attack: this.pending === CO_FOCUS, fallback: this.pending === CO_FALL_BACK, holdfire: all(c => !!(c.flags & HOLD_FIRE)), double: all(c => !!(c.flags & DOUBLE_RANK)), aggressive: all(c => c.stance === CO_AGGRESSIVE), defensive: all(c => c.stance === CO_DEFENSIVE) };
    this.bar.querySelectorAll<HTMLButtonElement>('[data-co]').forEach(btn => {
      const act = btn.dataset.co!;
      if (act in pressed) btn.setAttribute('aria-pressed', String(pressed[act]));
      if (act === 'holdfire') btn.hidden = !sel.some(c => c.kind === 1);
    });
  }
}
