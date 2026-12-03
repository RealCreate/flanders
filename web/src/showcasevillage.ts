/** A showcase village: a square curtain wall whose corners swell out into round bastions, each round a gun tower; the walls broadened into ramparts with crossbows
 *  and guns along them; one gate in the south wall over a short moat; and inside and round it one of every building there is, at its best tier where that shows
 *  something, so every model, option and battery can be seen in one place. A testing tool like the model village (modelvillage.ts), and built the same way,
 *  through `ModelApi` (every step an ordinary signed command). Coordinates are relative to the town hall (x east, y south). Returns the names of the kinds
 *  it could not place, so the caller can say so. */
import type { ModelApi } from './modelvillage';
import { defs } from './data';

const HOUSE = 0, FARM = 1, WALL = 2, TOWER = 3, WOODCUTTER = 4, SAWMILL = 5, QUARRY = 6, CLAY_PIT = 7, BRICKWORKS = 8, IRON_MINE = 9, GOLD_MINE = 10, CHARCOAL = 11, SMELTER = 12,
  BLACKSMITH = 13, MINT = 14, WELL = 16, CHAPEL = 17, LODGE = 18, BARRACKS = 19, BUILDERS = 20, FENCE = 21, GATE = 22, DRAWBRIDGE = 23, MOAT = 24, STOREHOUSE = 25, KEEP = 26,
  COURTHOUSE = 27, MARKET = 28, WATERWHEEL = 29, GARDEN = 30, PARK = 31, PORT = 35, TOLL = 36, ROAD = 37, BRIDGE = 38, HOSPITAL = 39, GRAVEYARD = 40, FISHING_HUT = 41,
  SMOKEHOUSE = 42, BAKERY = 43, PLAZA = 44, PASTURE = 45, PIGSTY = 46, STABLE = 47, FORESTER = 48, EMBASSY = 49, FIRE_STATION = 50, LIBRARY = 51;
/** Option bits (catalog.rs): a wall's rampart and its emplacements, a tower's batteries. */
const RAMPART = 4, WALL_CROSSBOW = 5, WALL_GUN = 6, TOWER_CROSSBOW = 4, TOWER_GUN = 5;
/** Earthworks reshape the ground and are not buildings to show. */
const NOT_SHOWN = new Set([32, 33, 34, 15]);   // river, raise, lower ground; the town hall is there already

/** Half the side of the square, the bastions' radius round each corner, and where the moat runs south of the gate. */
export const SHOWCASE = { half: 66, bastion: 12, moatY: 84 };

/** The wall's outline: the four sides, each stopping `bastion` short of its corner, and round each corner three quarters of a circle bulging outwards. Points about `step` apart, clockwise from the gate (the middle of the south side). */
export function squareWithBastions(half: number, bastion: number, step: number): { x: number; y: number; corner: number }[] {
  const out: { x: number; y: number; corner: number }[] = [];
  // corners clockwise from south-east, each with the direction the wall comes in from and goes out to
  const corners: [number, number][] = [[half, half], [-half, half], [-half, -half], [half, -half]];
  const line = (ax: number, ay: number, bx: number, by: number, first: boolean) => {
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / step));
    for (let k = first ? 0 : 1; k <= n; k++) out.push({ x: ax + (bx - ax) * k / n, y: ay + (by - ay) * k / n, corner: -1 });
  };
  // start at the gate (0, half) and go west along the south side
  let px = 0, py = half;
  for (let c = 0; c < 4; c++) {
    const [cx, cy] = corners[(c + 1) % 4];   // south-west, north-west, north-east, south-east
    // the side runs to `bastion` short of the corner
    const dx = Math.sign(cx - px) * (Math.abs(cx - px) > 0.5 ? 1 : 0), dy = Math.sign(cy - py) * (Math.abs(cy - py) > 0.5 ? 1 : 0);
    const ex = cx - dx * bastion, ey = cy - dy * bastion;
    line(px, py, ex, ey, c === 0);
    // three quarters of a circle round the outside of the corner, from where the side met it to where the next side leaves it
    const a0 = Math.atan2(ey - cy, ex - cx), n = Math.max(6, Math.round((1.5 * Math.PI * bastion) / step));
    const out0 = Math.atan2(cy, cx);   // the bulge goes outward, away from the hall
    const turn = Math.sign(Math.sin(out0 - a0)) || 1;
    for (let k = 1; k <= n; k++) { const a = a0 + turn * 1.5 * Math.PI * k / n; out.push({ x: cx + Math.cos(a) * bastion, y: cy + Math.sin(a) * bastion, corner: c }); }
    px = out[out.length - 1].x; py = out[out.length - 1].y;
  }
  line(px, py, 0, half, false);   // back along the south side to the gate
  out.pop();                       // (the gate's own spot is the first point)
  return out;
}

export function buildShowcaseVillage(api: ModelApi, hallIdx = 0): string[] {
  const { half, bastion, moatY } = SHOWCASE;
  api.clearLand(150);
  api.fill();
  for (let i = 0; i < 3; i++) { api.upgrade(hallIdx); api.fill(); }           // the castle in the middle (it reaches 30 from the hall), and a wide border
  const placed = new Set<number>([15]);
  const up = (i: number, times: number) => { if (i < 0) return; for (let t = 0; t < times; t++) { if (!api.upgrade(i)) { api.fill(); if (!api.upgrade(i)) break; } } };
  const wallPts: [number, number][] = [];
  const clearOfWalls = (r: number) => (x: number, y: number) => wallPts.every(([wx, wy]) => Math.hypot(wx - x, wy - y) >= r + 5.4);
  const taken: [number, number, number][] = [[0, 0, 31]];
  const free = (r: number) => (x: number, y: number) => clearOfWalls(r)(x, y) && taken.every(([tx, ty, tr]) => Math.hypot(tx - x, ty - y) >= tr + r + 2);
  const put = (kind: number, x: number, y: number, r: number, search = 8, ok = free(r)) => {
    const i = api.place(kind, Math.round(x), Math.round(y), 0, search, ok);
    if (i >= 0) { placed.add(kind); taken.push([...api.at(i), r]); }
    return i;
  };

  // 1. the barracks first (the batteries need the one that builds catapults), then the walls before anything else stands in their way
  const barracks = put(BARRACKS, 46, -40, 8); up(barracks, 3);
  const ring = squareWithBastions(half, bastion, 5.6);
  const pieces: number[] = [];
  ring.forEach((p, k) => {
    if (k === 0) return;   // the gate's spot
    const i = api.place(WALL, Math.round(p.x), Math.round(p.y), 0, 3, (x, y) => Math.hypot(x, y - half) >= 5.6);
    if (i >= 0) { pieces.push(i); wallPts.push(api.at(i)); }
  });
  const gate = api.place(GATE, 0, half, 0, 0); if (gate >= 0) { wallPts.push([0, half]); placed.add(GATE); }
  placed.add(WALL);
  // a gun tower in the middle of each bastion, and a crossbow tower at the middle of the north, east and west sides, just inside
  // (a tower's battery points along its own +x: turned in eighths so that it faces out, away from the hall)
  const outward = (x: number, y: number) => (Math.round(Math.atan2(-y, x) / (Math.PI / 4)) + 8) % 8;
  const bastions = [[half, half], [-half, half], [-half, -half], [half, -half]].map(([x, y]) => api.place(TOWER, x, y, outward(x, y), 2));
  const sideTowers = [[0, -half + 9], [half - 9, 0], [-half + 9, 0]].map(([x, y]) => api.place(TOWER, x, y, outward(x, y), 3));
  if ([...bastions, ...sideTowers].some(i => i >= 0)) placed.add(TOWER);
  for (const t of [...bastions, ...sideTowers]) if (t >= 0) taken.push([...api.at(t), 4]);
  api.fill();
  pieces.forEach(i => up(i, 3)); up(gate, 3); api.fill();
  // ramparts all round; a gun on every sixth piece and a crossbow on every sixth, between them
  pieces.forEach((i, k) => { api.option(i, RAMPART); if (k % 6 === 2) api.option(i, WALL_CROSSBOW); else if (k % 6 === 5) api.option(i, WALL_GUN); if (k % 9 === 0) api.option(i, 0); });
  bastions.forEach(t => { up(t, 3); api.option(t, TOWER_GUN); api.option(t, 0); });
  sideTowers.forEach(t => { up(t, 3); api.option(t, TOWER_CROSSBOW); api.option(t, 1); });
  api.fill();

  // 1b. the streets, before anything else takes their room: the high street from the gate to the castle's gate, a street round the castle (square, with
  // rounded corners, clear of the castle's corner towers), and lanes from it out to the east and west towers. The high street and the ring are cobbled.
  const ringR = 37, bend = 8, ringPts: [number, number][] = [];
  for (let q = 0; q < 4; q++) {   // corners clockwise from the south-east, each a quarter circle of radius `bend`
    const [sx, sy] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q], a0 = (q * Math.PI) / 2;
    for (let k = 0; k <= 2; k++) { const a = a0 + (k / 2) * (Math.PI / 2); ringPts.push([sx * (ringR - bend) + Math.cos(a) * bend, sy * (ringR - bend) + Math.sin(a) * bend]); }
  }
  const south = ringPts.findIndex(([, y]) => y > ringR - 0.5 && y > 0);   // the ring starts and ends where the high street meets it (the middle of the south side)
  const loop: [number, number][] = [[0, ringR], ...ringPts.slice(south + 1), ...ringPts.slice(0, south + 1), [0, ringR]];
  const cobble: number[] = [
    ...api.road([[0, half - 5], [0, ringR + 8], [0, ringR]]),
    ...api.road(loop.slice(0, 8)), ...api.road(loop.slice(7)),
  ];
  api.road([[ringR, 0], [ringR + 8, 1], [half - 15, 0]]); api.road([[-ringR, 0], [-ringR - 8, -1], [-half + 15, 0]]);
  api.road([[0, ringR], [0, 31]]);   // and on into the castle's gate
  for (const i of cobble) { api.upgradeRoad(i); api.upgradeRoad(i); }
  if (cobble.length) placed.add(ROAD);

  // 2. inside the walls: the great buildings round the castle, then the workshops and houses in the band between them and the walls
  const keep = put(KEEP, -40, -42, 10); up(keep, 3);
  const inside: [number, number, number, number][] = [   // kind, x, y, radius
    [CHAPEL, 0, -46, 8], [LIBRARY, 22, -44, 6], [HOSPITAL, -46, -10, 7], [COURTHOUSE, 44, 22, 7], [MARKET, -44, 24, 6], [GRAVEYARD, -26, -50, 6],
    [STOREHOUSE, 24, -48, 5], [BUILDERS, -14, 46, 5], [FIRE_STATION, 16, 46, 5], [STABLE, -50, 46, 4], [PLAZA, 38, 44, 5], [WELL, 28, 34, 2],
    [GARDEN, -32, 38, 4], [PARK, 52, 50, 4], [SMELTER, -54, 6, 5], [BLACKSMITH, 54, 8, 4], [MINT, -24, -36, 5], [BAKERY, 34, -30, 4], [SMOKEHOUSE, -34, -24, 4],
    [CHARCOAL, -54, -28, 4], [BRICKWORKS, 54, -24, 5], [SAWMILL, 50, 32, 5], [FORESTER, -52, -50, 4],
  ];
  const at = new Map<number, number>();   // kind -> index of what was placed inside
  for (const [k, x, y, r] of inside) { const i = put(k, x, y, r, 10); if (i >= 0) at.set(k, i); }
  // anything that found no room where it was meant to go takes the first free spot round the band
  for (const [k, , , r] of inside) if (!placed.has(k)) for (let a = 0; a < Math.PI * 2 && !placed.has(k); a += 0.13) for (const rr of [44, 52, 36]) if (!placed.has(k)) { const i = put(k, Math.cos(a) * rr, Math.sin(a) * rr, r, 3); if (i >= 0) at.set(k, i); }
  // the library at its best tier (a university)
  up(at.get(LIBRARY) ?? -1, 3);
  // houses fill the rest of the band, one of each tier and then a mix
  const houses: number[] = [];
  for (let a = 0; a < Math.PI * 2 && houses.length < 26; a += 0.21) for (const r of [40, 52]) {
    const i = put(HOUSE, Math.cos(a) * r, Math.sin(a) * r, 3.4, 2); if (i >= 0) houses.push(i);
  }
  houses.forEach((i, k) => up(i, k % 4));
  api.fill();

  // 3. outside: a moat across the south front with the drawbridge before the gate, the water works on its far bank, a bridge further along, a road and a toll post
  for (let x = -54; x <= 54; x += 4) api.place(MOAT, x, moatY, x % 12 === 0 ? 3 : 2, 2);
  placed.add(MOAT);
  let lo = 99, hi = -99; for (let k = -14; k <= 14; k += 0.5) if (api.wet(0, moatY + k)) { lo = Math.min(lo, k); hi = Math.max(hi, k); }
  if (api.place(DRAWBRIDGE, 0, Math.round(moatY + (lo <= hi ? (lo + hi) / 2 : 0)), 0, 2) >= 0) placed.add(DRAWBRIDGE);
  const bank = moatY + (lo <= hi ? hi : 4) + 6;
  for (const [k, x] of [[WATERWHEEL, -30], [FISHING_HUT, 30], [PORT, -46]] as const) {
    let done = -1;
    for (const rot of [0, 2, 4, 6]) { done = api.place(k, x, bank - 3, rot, 8); if (done >= 0) break; }
    if (done >= 0) { placed.add(k); taken.push([...api.at(done), 5]); }
  }
  if (api.place(BRIDGE, 40, moatY, 0, 4) >= 0) placed.add(BRIDGE);
  // the road out of the gate to the drawbridge, and on from the far bank: south to the toll post, then curving west and east round the moat towards the farms
  api.road([[0, half + 6], [0, moatY - 6]]);
  api.road([[0, Math.round(bank)], [0, bank + 18], [0, bank + 26]]);
  api.road([[0, bank + 26], [-24, bank + 30], [-60, bank + 24], [-92, bank + 6]]);
  api.road([[0, bank + 26], [24, bank + 30], [60, bank + 24], [92, bank + 6]]);
  placed.add(ROAD);
  put(TOLL, 8, bank + 12, 4, 6, () => true);
  for (let x = -20; x <= -8; x += 3) api.place(FENCE, x, bank + 6, 0, 1);
  placed.add(FENCE);

  // 4. beyond the walls to the north, east and west: farms and herds, and the trades that need a deposit or a wood beside them
  const polar = (deg: number, r: number): [number, number] => { const a = (deg * Math.PI) / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const outside = (x: number, y: number) => Math.max(Math.abs(x), Math.abs(y)) >= half + bastion + 8 && free(6)(x, y);
  const works = (deposit: number, kind: number, deg: number) => {
    const [x, y] = polar(deg, 112); if (api.deposit(deposit, Math.round(x), Math.round(y)) < 0) return;
    const [bx, by] = polar(deg, 104); put(kind, bx, by, 5, 9, outside);
  };
  works(0, QUARRY, -70); works(1, CLAY_PIT, -110); works(2, IRON_MINE, 200); works(3, GOLD_MINE, -20);
  for (const [k, deg] of [[FARM, -150], [FARM, 160], [PASTURE, -45], [PIGSTY, 20], [EMBASSY, 40]] as const) { const [x, y] = polar(deg, 106); put(k, x, y, 9, 10, outside); }
  for (const k of [EMBASSY, PASTURE, PIGSTY, FARM]) for (let deg = 0; deg < 360 && !placed.has(k); deg += 15) for (const r of [100, 110, 120]) if (!placed.has(k)) { const [x, y] = polar(deg, r); put(k, x, y, 9, 4, outside); }
  const wood = api.forestSpot(100, 125, 0, 360);
  if (wood) {
    api.grove(wood[0], wood[1], 22);
    put(WOODCUTTER, wood[0], wood[1], 4, 8, () => true);
    const a = Math.atan2(wood[1], wood[0]);
    put(LODGE, wood[0] + Math.sin(a) * 12, wood[1] - Math.cos(a) * 12, 4, 10, () => true);
  }
  api.fill();

  // 5. a garrison, and the market and every workplace staffed by a village big enough to show them working
  api.soldiers(1, 30); api.soldiers(0, 20); api.soldiers(2, 10); api.soldiers(3, 6);
  for (const t of [...bastions, ...sideTowers]) if (t >= 0) api.garrison(t, 2);
  if (keep >= 0) api.garrison(keep, 6);
  api.fill();
  return defs.map((d, k) => ({ d, k })).filter(({ k }) => !NOT_SHOWN.has(k) && !placed.has(k)).map(({ d }) => d.name);
}
