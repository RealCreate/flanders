// Keeping a selection on the same building (or ruin) when the list it is an index into changes under it.
// The core keeps buildings and ruins in lists, and a building that burns down or is smashed in a raid is taken out of the middle of its list (a ruin that is rebuilt too):
// everything after it moves up one place. An index kept by the interface then names the next building, and Upgrade or Demolish would act on that one (audit A1).
// A building never moves and two never stand on the same spot, so its kind and place identify it. No imports: tests load it under plain node.

/** Where a list keeps kind, x and z, and how long each entry is. */
export interface Layout { stride: number; kind: number; x: number; z: number }
/** `World.buildings_flat`: [kind, tier, x, y, ...] (stride 10). */
export const BUILDINGS: Layout = { stride: 10, kind: 0, x: 2, z: 3 };
/** `World.ruins_flat`: [x, y, r, kind, tier, rot] (stride 6). */
export const RUINS: Layout = { stride: 6, kind: 3, x: 0, z: 1 };

export interface Anchor { kind: number; x: number; z: number }

/** What entry `i` of the list is, or null when there is no such entry. */
export function anchorOf(f: ArrayLike<number>, i: number, l: Layout): Anchor | null {
  const o = i * l.stride;
  if (!Number.isInteger(i) || i < 0 || o + l.stride > f.length) return null;
  return { kind: f[o + l.kind], x: f[o + l.x], z: f[o + l.z] };
}

const same = (f: ArrayLike<number>, o: number, a: Anchor, l: Layout) =>
  f[o + l.kind] === a.kind && Math.abs(f[o + l.x] - a.x) < 0.01 && Math.abs(f[o + l.z] - a.z) < 0.01;

/** Where the entry `a` (last seen at index `i`) is now: `i` when it has not moved, its new index when the list shifted, or null when it is gone. */
export function relocate(f: ArrayLike<number>, i: number, a: Anchor, l: Layout): number | null {
  if (i >= 0 && (i + 1) * l.stride <= f.length && same(f, i * l.stride, a, l)) return i;
  for (let o = 0; o + l.stride <= f.length; o += l.stride) if (same(f, o, a, l)) return o / l.stride;
  return null;
}
