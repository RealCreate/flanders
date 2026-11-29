// Companies in a battle (the core's company.rs): reading `World.battle_companies_flat`, laying several companies out along a line the player drags, and the words for their orders.
// No imports from the game or three.js, so it runs under plain node (tests/companies.test.mjs).

/** Numbers per company in `battle_companies_flat`. */
export const CO_STRIDE = 17;
/** Order modes for `World.co_order` (the same numbers as the troop groups' orders, see battlefield.ts). */
export const CO_HOLD = 1, CO_FOCUS = 2, CO_FALL_BACK = 3, CO_AGGRESSIVE = 5, CO_DEFENSIVE = 6, CO_SET_FLAGS = 8;
/** Flags: archers hold their fire; the block stands twice as deep on half the front. */
export const HOLD_FIRE = 1, DOUBLE_RANK = 2;
/** At most this many soldiers to a company, and so at most this many files. */
export const CO_MAX = 30;
/** Room across one soldier in the ranks, by kind (the core's `company::spacing`). */
const FILE_ROOM = [1.15, 1.3, 1.15, 2.0];
/** Room between two companies standing side by side. */
const GAP = 2.4;

export interface Company {
  id: number; side: number; kind: number; det: number; alive: number;
  x: number; z: number;        // the middle of its soldiers
  fx: number; fz: number;      // which way it faces
  files: number; mode: number; flags: number; stance: number;
  gx: number; gz: number;      // where it was told to go
  hp: number; morale: number;  // 0..1
}

export function parseCompanies(flat: ArrayLike<number>): Company[] {
  const out: Company[] = [];
  for (let o = 0; o + CO_STRIDE <= flat.length; o += CO_STRIDE) {
    if (!(flat[o + 4] > 0)) continue;
    out.push({ id: flat[o], side: flat[o + 1], kind: flat[o + 2], det: flat[o + 3], alive: flat[o + 4], x: flat[o + 5], z: flat[o + 6], fx: flat[o + 7], fz: flat[o + 8], files: flat[o + 9],
      mode: flat[o + 10], flags: flat[o + 11], stance: flat[o + 12], gx: flat[o + 13], gz: flat[o + 14], hp: flat[o + 15], morale: flat[o + 16] });
  }
  return out;
}

/** Where one company should go: the middle of its front, which way it faces (radians in the core's x/y plane, which is the scene's x/z), and its front. */
export interface Placement { id: number; x: number; z: number; angle: number; files: number }

type P = { x: number; z: number };

const fileRoom = (kind: number) => FILE_ROOM[kind] ?? 1.15;
const clampFiles = (n: number, alive: number) => Math.max(1, Math.min(CO_MAX, Math.max(1, alive), Math.round(n)));

/** The selected companies spread side by side along a line dragged from `a` to `b`, in the order they stand along it (so nobody crosses another's path). Each gets a share of the line's
 *  length by its soldiers; they face across the line, away from the side they stand on now (they advance onto it). A line shorter than a soldier is a click: see `moveTo`. */
export function lineUp(cos: Company[], a: P, b: P): Placement[] {
  const L = Math.hypot(b.x - a.x, b.z - a.z);
  if (!cos.length) return [];
  if (L < 1.5) return moveTo(cos, a);
  const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
  let nx = -uz, nz = ux;
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const mean = cos.reduce((m, c) => ({ x: m.x + c.x / cos.length, z: m.z + c.z / cos.length }), { x: 0, z: 0 });
  if ((mean.x - mid.x) * nx + (mean.z - mid.z) * nz > 0) { nx = -nx; nz = -nz; }   // (they face away from where they come from)
  const angle = Math.atan2(nz, nx);
  const sorted = [...cos].sort((p, q) => ((p.x - a.x) * ux + (p.z - a.z) * uz) - ((q.x - a.x) * ux + (q.z - a.z) * uz) || p.id - q.id);
  const room = Math.max(0, L - GAP * (sorted.length - 1));
  const men = sorted.reduce((n, c) => n + c.alive, 0) || 1;
  const files = sorted.map(c => clampFiles(room * c.alive / men / fileRoom(c.kind) + 1, c.alive));
  const widths = sorted.map((c, i) => Math.max(0, files[i] - 1) * fileRoom(c.kind));
  const used = widths.reduce((s, w) => s + w, 0) + GAP * (sorted.length - 1);
  let at = (L - used) / 2;   // (a line longer than the companies need: they stand in its middle)
  return sorted.map((c, i) => {
    const centre = at + widths[i] / 2; at += widths[i] + GAP;
    return { id: c.id, x: a.x + ux * centre, z: a.z + uz * centre, angle, files: files[i] };
  });
}

/** The selected companies sent to one point: they keep how they stand to one another round their middle, and face the way they go (or the way they face now, for a short step). */
export function moveTo(cos: Company[], p: P): Placement[] {
  if (!cos.length) return [];
  const mean = cos.reduce((m, c) => ({ x: m.x + c.x / cos.length, z: m.z + c.z / cos.length }), { x: 0, z: 0 });
  const d = Math.hypot(p.x - mean.x, p.z - mean.z);
  return cos.map(c => {
    const angle = d > 4 ? Math.atan2(p.z - mean.z, p.x - mean.x) : Math.atan2(c.fz, c.fx);
    return { id: c.id, x: p.x + (c.x - mean.x), z: p.z + (c.z - mean.z), angle, files: clampFiles(c.files || 10, c.alive) };
  });
}

/** The company of the other side nearest to a point, if one is within `reach` of it (a right-click on the enemy is an order to attack). */
export function foeNear(cos: Company[], side: number, p: P, reach = 5): Company | null {
  let best: Company | null = null, bd = reach;
  for (const c of cos) { if (c.side === side) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } }
  return best;
}

export const KIND_PLURAL = ['Spearmen', 'Archers', 'Swordsmen', 'Knights'] as const;
const MODE_WORDS: Record<number, string> = { 0: 'Following orders', [CO_HOLD]: 'Holding the line', [CO_FOCUS]: 'Attacking', [CO_FALL_BACK]: 'Falling back' };

/** What a company is doing, in a few words: its order, then its stance and flags. */
export function orderText(c: Pick<Company, 'mode' | 'flags' | 'stance'>, moving = false): string {
  const parts = [c.mode === CO_HOLD && moving ? 'Marching' : MODE_WORDS[c.mode] ?? MODE_WORDS[0]];
  if (c.stance === CO_AGGRESSIVE) parts.push('Aggressive'); else if (c.stance === CO_DEFENSIVE) parts.push('Defensive');
  if (c.flags & HOLD_FIRE) parts.push('Hold fire');
  if (c.flags & DOUBLE_RANK) parts.push('Double rank');
  return parts.join(' · ');
}

/** The line under the order bar: how many companies and soldiers are selected, and what they are doing if they all do the same. */
export function selectionText(cos: Company[]): string {
  if (!cos.length) return '';
  const men = cos.reduce((n, c) => n + c.alive, 0);
  const words = new Set(cos.map(c => orderText(c)));
  const what = cos.length === 1 ? `${KIND_PLURAL[cos[0].kind] ?? 'Soldiers'} · ` : '';
  return `${cos.length} ${cos.length === 1 ? 'company' : 'companies'} selected · ${what}${men} soldiers${words.size === 1 ? ` · ${[...words][0]}` : ''}`;
}

/** The flag a button should set for all the selected companies: on unless every one already has it. */
export function toggledFlags(cos: Company[], flag: number): number[] {
  const on = !cos.every(c => c.flags & flag);
  return cos.map(c => on ? c.flags | flag : c.flags & ~flag);
}

/** The tilt (degrees) of a plate laid along a company's front, from two points of the front on the screen: kept readable (never upside down) and no steeper than 40 degrees. */
export function plateTilt(ax: number, ay: number, bx: number, by: number): number {
  if (!(Math.hypot(bx - ax, by - ay) > 1)) return 0;
  let a = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
  if (a > 90) a -= 180; else if (a < -90) a += 180;
  return Math.round(Math.max(-40, Math.min(40, a)));
}

/** The label at the goal of a company on the move ("Advance here · Spearmen"), or null when it is there or has no order of its own. */
export function goalLabel(c: Pick<Company, 'mode' | 'kind' | 'x' | 'z' | 'gx' | 'gz' | 'alive' | 'files'>): string | null {
  const verb = c.mode === CO_HOLD ? 'Advance here' : c.mode === CO_FOCUS ? 'Attack here' : c.mode === CO_FALL_BACK ? 'Fall back here' : null;
  if (!verb) return null;
  const depth = Math.ceil(c.alive / Math.max(1, c.files)) * 1.4;   // (the middle of the soldiers stands half the block's depth behind the goal, which is the middle of the front)
  return Math.hypot(c.gx - c.x, c.gz - c.z) > depth / 2 + 4 ? `${verb} · ${KIND_PLURAL[c.kind] ?? 'Soldiers'}` : null;
}
