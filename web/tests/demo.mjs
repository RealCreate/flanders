// Builds the model village in Node (no browser) and reports how complete its walls are. Usage: node --experimental-strip-types tests/demo.mjs
import { createRequire } from 'node:module';
import { buildModelVillage, modelGroundTenths } from '../src/modelvillage.ts';
const require = createRequire(import.meta.url);
const { World, catalog, natural_river_level } = require('./.wasm/game_core.js');
const defs = JSON.parse(catalog());
export function buildDemo(seed = 1337n) {
  const w = new World(seed, 0, 0);
  w.cheat(8, 0, 0); w.flatten(Number(process.env.FLAT ?? 108), modelGroundTenths(natural_river_level()) / 10);
  const fill = () => w.cheat(3, 0, 0);
  const api = {
    place(kind, x, y, rot = 0, search = 8, ok = () => true) {
      for (let r = 0; r <= search; r += 1.5) for (let k = 0; k < (r ? 8 : 1); k++) {
        const a = k * Math.PI / 4 + r, px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
        const st = Array.from(w.stocks()); if (defs[kind].cost.some(([res, n]) => st[res] < n)) fill();
        if (!ok(px, py)) continue;
        const i = w.place(kind, px, py, rot); if (i >= 0) return i;
      }
      return -1;
    },
    upgrade(i) { let c = w.upgrade(i); if (c === -6) { fill(); c = w.upgrade(i); } return c === 0; },
    option(i, bit) { let c = w.set_option(i, bit, true); if (c === -6) { fill(); c = w.set_option(i, bit, true); } return c === 0; },
    garrison(i, n) { w.garrison_set(i, n); },
    wet(x, y) { return w.height_at(w.origin_x() + x, w.origin_y() + y) < 0; },
    at(i) { const f = w.buildings_flat(); return [f[i * 10 + 2] - w.origin_x(), f[i * 10 + 3] - w.origin_y()]; },
    fill, soldiers(kind, n) { w.cheat(2, kind, n); },
    clearLand(r) { w.demo(0, r, 0, 0); },
    deposit(kind, x, y) { return w.demo(1, kind, x, y); },
    grove(x, y, r) { w.demo(2, x, y, r); },
    forestSpot(minR, maxR, from, to) { const v = w.forest_spot(minR, maxR, from, to); return v.length ? [v[0], v[1], v[2]] : null; },
    road(pts) { const before = w.building_count(); w.lay_road(Int32Array.from(pts.flat().map(Math.round))); const out = []; for (let i = before; i < w.building_count(); i++) out.push(i); return out; },
    upgradeRoad(i) { let c = w.upgrade_road(i); if (c === -6) { fill(); c = w.upgrade_road(i); } return c === 0; },
  };
  buildModelVillage(api);
  return w;
}
/** Walls (and gates) by ring: gaps between neighbours bigger than the 8.6 the renderer joins across. */
export function wallReport(w) {
  const f = w.buildings_flat(), pts = [];
  for (let i = 0; i < f.length / 10; i++) if (f[i * 10] === 2 || f[i * 10] === 22) pts.push({ x: f[i * 10 + 2], y: f[i * 10 + 3], r: Math.hypot(f[i * 10 + 2], f[i * 10 + 3]) });
  const rings = { inner: pts.filter(p => p.r < 67), outer: pts.filter(p => p.r >= 67) }, out = {};
  for (const [name, ring] of Object.entries(rings)) {
    // go once round the ring by angle: any step bigger than the 8.6 that wall pieces join across is a hole in the wall
    const sorted = [...ring].sort((p, q) => Math.atan2(p.y, p.x) - Math.atan2(q.y, q.x));
    let holes = 0, worst = 0;
    sorted.forEach((p, i) => { const q = sorted[(i + 1) % sorted.length], d = Math.hypot(p.x - q.x, p.y - q.y); if (d > 8.6) holes++; worst = Math.max(worst, d); });
    out[name] = { pieces: ring.length, holes, worst: Math.round(worst * 10) / 10 };
  }
  return out;
}
if (process.argv[1]?.endsWith('demo.mjs')) { const w = buildDemo(); console.log(JSON.stringify({ buildings: w.building_count(), ...wallReport(w) })); }
/** The wall graph the renderer really builds (see render/wallgraph.ts): every wall or gate piece should have two neighbours and each ring be one closed loop. */
import { linkWalls } from '../src/render/wallgraph.ts';
export function wallGraphReport(w) {
  const f = w.buildings_flat(), nodes = [];
  for (let i = 0; i < f.length / 10; i++) if (f[i * 10] === 2 || f[i * 10] === 22) nodes.push({ x: f[i * 10 + 2], z: f[i * 10 + 3], kind: f[i * 10], tier: f[i * 10 + 1] });
  const { adj } = linkWalls(nodes), out = {};
  for (const [name, test] of [['inner', p => Math.hypot(p.x, p.z) < 67], ['outer', p => Math.hypot(p.x, p.z) >= 67]]) {
    const ids = nodes.map((p, i) => i).filter(i => test(nodes[i]));
    const dangling = ids.filter(i => adj[i].size < 2).map(i => `${Math.round(nodes[i].x)},${Math.round(nodes[i].z)}`);
    const seen = new Set(), q = [ids[0]]; seen.add(ids[0]); while (q.length) { const c = q.pop(); for (const j of adj[c]) if (!seen.has(j)) { seen.add(j); q.push(j); } }
    const gates = ids.filter(i => nodes[i].kind === 22).map(i => nodes[i].tier), walls = ids.filter(i => nodes[i].kind === 2).map(i => nodes[i].tier);
    out[name] = { pieces: ids.length, dangling, parts: ids.length - seen.size, gateTiers: gates, minWallTier: Math.min(...walls) };
  }
  return out;
}
