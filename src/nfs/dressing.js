// What stands on and beside the streets: furniture, shop clutter, yards, building sites, railway gear.
// Pure data, like city.js. Repeated things follow rules (which road, which building); the scenes people stop at are placed by hand.
// How each kind looks is in scene/props.js.
import {
  kerbside, GARAGE, decks, roads, railway, adj, edges, NODES, PLACES, placeById, PLAZA, solids, solidsNear, trees, lamps, boards, unhit, signals, masts, pointOnEdge, canEnter,
  roadsNear, districtAt, kerbGap, hypot, land, ground, footing, openSpot, front, obstacle, waterMask, rng,
} from './city.js';
import { HASH, SHOPS } from './scene/kit.js';
import './structures.js'; // before anything here is placed, so props keep clear of them

// r: room it needs. soft: how much speed it costs to knock it over. hard: [w, d, h] of a thing that stops the car. see: metres until it is dropped
export const KINDS = {
  meter: { r: 0.25, soft: 0.02 }, bench: { r: 0.7, soft: 0.06 }, bin: { r: 0.4, soft: 0.03 }, mailbox: { r: 0.45, soft: 0.06 }, news: { r: 0.35, soft: 0.03 }, hydrant: { r: 0.35, soft: 0.06 },
  bollard: { r: 0.25, soft: 0.05 }, planter: { r: 0.7, soft: 0.08 }, aboard: { r: 0.4, soft: 0.01 }, cone: { r: 0.3, soft: 0.005 }, parkSign: { r: 0.25, soft: 0.03 }, busSign: { r: 0.25, soft: 0.03 },
  shelter: { r: 1.5, hard: [4.2, 1.5, 2.6], see: 220 }, pole: { r: 0.4, hard: [0.36, 0.36, 9], see: 300 }, cabinet: { r: 0.6, soft: 0.1 }, vending: { r: 0.6, soft: 0.1 }, table: { r: 1.2, soft: 0.03 }, crates: { r: 0.8, soft: 0.03 }, ice: { r: 0.9, soft: 0.08 },
  picket: { r: 0.3, soft: 0.02, long: 3 }, link: { r: 0.3, soft: 0.03, long: 3, see: 170 }, hedge: { r: 0.5, soft: 0.05, long: 3, see: 170 }, letterbox: { r: 0.25, soft: 0.02 }, wheelie: { r: 0.4, soft: 0.03 }, shrub: { r: 0.6, see: 150 }, weed: { r: 0.3, see: 75 }, tuft: { r: 0.4, see: 90 },
  barrier: { r: 1, hard: [2.4, 0.6, 0.9], see: 190 }, barricade: { r: 0.9, soft: 0.02 }, works: { r: 0.5, soft: 0.02 }, warn: { r: 0.3, soft: 0.02 },
  flood: { r: 0.5, hard: [0.7, 0.7, 11], see: 420 }, drums: { r: 1, soft: 0.07 }, barrel: { r: 0.4, soft: 0.04 }, pallets: { r: 0.9, soft: 0.06 }, load: { r: 0.9, soft: 0.09 }, pipes: { r: 1.3, hard: [4.6, 1.7, 1.2], see: 180 }, reel: { r: 0.9, soft: 0.1 }, tyres: { r: 0.6, soft: 0.05 }, sleepers: { r: 1.4, hard: [2.6, 1.5, 1], see: 160 },
  skip: { r: 1.4, hard: [3.6, 1.8, 1.4], see: 190 }, dumpster: { r: 1, hard: [1.9, 1.2, 1.3], see: 150 }, forklift: { r: 1.5, hard: [1.2, 2.6, 2.1], see: 180 }, machine: { r: 1.3, hard: [2.6, 1.8, 2], see: 190 }, ramp: { r: 1.8, hard: [2, 3.4, 1.1], see: 170 },
  digger: { r: 2.4, hard: [2.6, 4, 3], see: 320 }, mixer: { r: 0.9, soft: 0.1 }, toilet: { r: 0.8, soft: 0.1, see: 170 }, heap: { r: 2.4, hard: [3.4, 3.4, 1.4], see: 260 }, crane: { r: 1.6, hard: [2.4, 2.4, 30], see: 1200 },
  railSignal: { r: 0.4, hard: [0.3, 0.3, 5], see: 260 }, crossbuck: { r: 0.4, soft: 0.05, see: 200 }, marker: { r: 0.15, soft: 0.005, see: 130 },
  car: { r: 1.9, hard: [1.8, 4.2, 1.4], see: 260 }, van: { r: 2.1, hard: [2, 5, 2.2], see: 280 }, truck: { r: 2.6, hard: [2.4, 6.6, 3.2], see: 320 }, trailer: { r: 3, hard: [2.5, 9.5, 3.7], see: 320 },
};
const R = rng(77), pick = (a) => a[Math.floor(R() * a.length)], U = (a, b) => a + R() * (b - a), wob = (k) => (R() - 0.5) * 2 * k;
export const props = [], wires = [], dirs = []; // { t, x, y, z, yaw, s, seed }; cables between poles; direction signs
const CELL = 8, room = new Map(), near = new Map(), id = (x, z, c) => `${Math.floor(x / c)},${Math.floor(z / c)}`;
const take = (x, z, r) => { const k = id(x, z, CELL); if (!room.has(k)) room.set(k, []); room.get(k).push([x, z, r]); };
const taken = (x, z, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b, q] of room.get(id(x + i * CELL, z + j * CELL, CELL)) ?? []) if (hypot(a - x, b - z) < q + r) return true; return false; };
for (const t of trees) take(t.x, t.z, 0.5);
for (const l of lamps) take(l.x, l.z, 0.35);
for (const b of boards) take(b.x, b.z, 1.5);
for (const k of signals) for (const e of adj[k]) { const p = pointOnEdge(e, k, 12); for (const s of [-1, 1]) take(p.x - p.tz * s * (roads[e.road].hw + 1.5), p.z + p.tx * s * (roads[e.road].hw + 1.5), 2.2); } // masts and the people waiting under them

// The way in to every portfolio place stays clear, and so does anything a car drives on
const entry = (x, z, r) => PLACES.some((p) => { const ax = x - p.roadX, az = z - p.roadZ, l = Math.hypot(p.x - p.roadX, p.z - p.roadZ), ux = (p.x - p.roadX) / l, uz = (p.z - p.roadZ) / l, u = ax * ux + az * uz; return u > -2 && u < l + 6 + r && Math.abs(az * ux - ax * uz) < 7 + r; });
/** Puts a thing down if there is room, and returns it. hand: placed on purpose, so it may stand on a forecourt. gap: metres it keeps from the tarmac */
function put(t, x, z, yaw, { hand = false, gap = 0.3, s = 1, y, join = false, ends = false } = {}) {
  const k = KINDS[t], reach = k.long ? k.long / 2 : 0, c = Math.cos(yaw), n = -Math.sin(yaw);
  for (const o of reach ? [-reach, 0, reach] : [0]) {
    const px = x + c * o, pz = z + n * o;
    if (kerbGap(px, pz, true) < gap + (k.hard ? k.r * 0.7 : 0.1) || waterMask(px, pz) > 0.02 || entry(px, pz, k.r) || (hand ? !clearOf(px, pz, k.r * 0.7) : !openSpot(px, pz, k.r)) || (taken(px, pz, k.r) && !(join && o))) return null;
  }
  if (ends && (ends === 'front' ? [1] : [-1, 1]).some((o) => { const px = x + Math.sin(yaw) * o * k.hard[1] / 2, pz = z + Math.cos(yaw) * o * k.hard[1] / 2; return kerbGap(px, pz, true) < gap + 1.4 || !clearOf(px, pz, 0.9) || entry(px, pz, 1); })) return null; // for long ones: the ends too; 'front' when the back is up against a dock
  const p = { t, x, z, y: y ?? footing(x, z), yaw, s, seed: R() };
  if (k.long) for (const o of [-1, 0, 1]) take(x + c * o, z + n * o, 0.45); else take(x, z, k.r);
  props.push(p); return p;
}
function clearOf(x, z, r) { // outside every solid
  return !solidsNear(x, z).some((b) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return Math.abs(dx * c - dz * s) < b.w / 2 + r && Math.abs(dx * s + dz * c) < b.d / 2 + r; });
}

// ---------- scenes placed by hand ----------
// In the frame of a building: x along its front, z metres out from the front wall, turn
const scene = (b, list) => { for (const [t, x, z, turn = 0, s = 1] of list) { const [px, pz] = front(b, x, z); put(t, px, pz, b.yaw + turn, { hand: true, s, join: !!KINDS[t].long }); } };
const onPlaza = (x, z) => Math.abs(x - PLAZA.x) < 60 && Math.abs(z - PLAZA.z) < 52;
const at = (k) => { const p = placeById[k]; return { x: p.bx, z: p.bz, w: p.w, d: p.d, yaw: p.yaw }; };
const Q = Math.PI / 2;
scene(at('safehouse'), [['planter', -10, 2.4], ['planter', 10, 2.4], ['bench', -13.5, 2, 0], ['bench', 13.5, 2, 0], ['bin', -11.8, 2], ['bollard', -9, 6], ['bollard', -10.6, 6], ['bollard', -12.2, 6], ['bollard', 9, 6], ['bollard', 10.6, 6], ['bollard', 12.2, 6], ['news', 15.6, 5.8, Math.PI], ['news', 16.3, 5.8, Math.PI], ['mailbox', 14.4, 5.8, Math.PI]]);
scene(at('records'), [['bench', -11, 5, 0], ['bench', 11, 5, 0], ['bin', 13, 5], ['planter', -17, 2], ['planter', 17, 2], ['bollard', 9, 8.5], ['bollard', 10.7, 8.5], ['bollard', -9, 8.5], ['bollard', -10.7, 8.5], ['barrier', -20, 6, 0.2]]);
scene(at('luce'), [['planter', -10, 2], ['planter', 10, 2], ['planter', -14, 2], ['planter', 14, 2], ['bench', -12, 5], ['bench', 12, 5], ['bin', 14.2, 5], ['bollard', 9, 7], ['bollard', -9, 7]]);
scene(at('vows'), [['planter', -9, 1.4], ['planter', 9, 1.4], ['planter', -13, 1.4], ['table', 11, 4], ['table', -11, 4.2, 0.7], ['aboard', -8.2, 6.2, 0.3], ['car', 14.5, 5.5, 0.05]]);
scene(at('calo'), [['planter', -10, 1.6], ['planter', 10, 1.6], ['bench', 12.4, 3], ['bin', 14, 3], ['bollard', 9, 7], ['bollard', -9, 7], ['machine', 18, -8, Q], ['cabinet', 17.4, -4, Q]]);
scene(at('geohide'), [['barrier', -12, 7, 0.06], ['barrier', -14.8, 7.1, -0.04], ['barrier', 12, 7, -0.08], ['barrier', 14.8, 6.9, 0.05], ['bollard', -9, 9], ['bollard', 9, 9], ['bin', 10.4, 4], ['vending', 16, 2], ['vending', 17.3, 2], ['bench', -17, 3], ['van', 21, 3, Q + 0.05]]);
scene(at('university'), [['bench', -20, 4], ['bench', 20, 4], ['bench', -26, 4.2, 0.05], ['bin', -22, 4], ['bin', 22, 4], ['planter', -17, 2], ['planter', 17, 2], ['hedge', -21.5, 1.2], ['hedge', -24.6, 1.2], ['hedge', 21.5, 1.2], ['hedge', 24.6, 1.2], ['bollard', 9.5, 9], ['bollard', -9.5, 9]]);
scene(at('workshop'), [['tyres', -14.4, 1.4], ['tyres', -15.6, 1.8, 0.6], ['tyres', -15, 2.8, 1.4, 0.9], ['drums', 14.6, 1.6, 0.4], ['barrel', 13, 3.1, 1], ['forklift', 11.4, 5.4, 2.6], ['pallets', 16, 4, 0.2], ['load', 16.2, 6.2, -0.1], ['machine', -18.4, -6, Q], ['cone', 8.8, 6.4], ['cone', 9.2, 8], ['car', -11.6, 6.2, 0.16], ['skip', 19.6, -5, Q + 0.06], ['reel', -17.6, 3.2, 0.5]]);
scene(at('ivory'), [['planter', -8.6, 1.6], ['planter', 8.6, 1.6], ['bench', 11, 2.4], ['bin', 12.5, 2.4]]);
scene(at('almond'), [['planter', -8.6, 1.6], ['bench', 10, 2.4], ['bin', 11.6, 2.4], ['mailbox', 13.6, 4, Math.PI]]);
scene(at('byjus'), [['planter', 8.6, 1.6], ['planter', -8.6, 1.6], ['bench', -11, 2.4], ['bin', -12.6, 2.4]]);
scene(at('secret'), [['pallets', 6.4, 1.6, 0.3], ['drums', -6.8, 1.6, 0.2], ['dumpster', 8.6, 1.4, 0.08], ['barrel', -8.2, 2.6, 1]]);
for (const [i, [x, z, a]] of [[-24, 0, Q], [24, 0, -Q], [0, 19, Math.PI], [0, -19, 0], [-18, 13, 2.4], [18, 13, -2.4], [-18, -13, 0.7], [18, -13, -0.7]].entries()) { // benches facing the fountain
  put('bench', PLAZA.x + x, PLAZA.z + z, a, { hand: true, y: 0.12 }); put('bin', PLAZA.x + x + Math.cos(a) * 1.9, PLAZA.z + z - Math.sin(a) * 1.9, a, { hand: true, y: 0.12 });
  if (i < 4) put('planter', PLAZA.x + x - Math.cos(a) * 2.4, PLAZA.z + z + Math.sin(a) * 2.4, a, { hand: true, y: 0.12, s: 1.2 });
}
for (const [x, z, a] of [[-30, 18, 0.4], [-27, 20, 1.2], [30, -17, 0.2], [29, 18, 2]]) put('table', PLAZA.x + x, PLAZA.z + z, a, { hand: true, y: 0.12 });
for (const sz of [-1, 1]) for (let x = -42; x <= 42; x += 7) { // a formal edge: planters and benches in turn, bollards to keep cars out
  const n = Math.round((x + 42) / 7); put(n % 2 ? 'bench' : 'planter', PLAZA.x + x + wob(0.15), PLAZA.z + sz * 27, sz > 0 ? 0 : Math.PI, { hand: true, y: 0.12, s: n % 2 ? 1 : 1.35 });
  for (const o of [-1.8, 0, 1.8]) put('bollard', PLAZA.x + x + o, PLAZA.z + sz * 33, 0, { hand: true, y: 0.12 });
}
for (const [t, x, z, a] of [['news', 34, 25, 0], ['news', 34.7, 25, 0], ['vending', -36, 24, 0.1], ['aboard', 27, 22, 0.5], ['table', -33, 15, 1], ['table', -35, 19.5, 0.3], ['table', 33, 15, 0.7], ['bin', -38, 25.5, 0], ['mailbox', 37, 25, 0]]) put(t, PLAZA.x + x, PLAZA.z + z, a, { hand: true, y: 0.12 });

// Building sites: the first plot in each area with room for one, laid out the same way as a real one, hoarding first
export const sites = [];
const SITE = [ // [kind, x, z, turn, size]; the street is at +z
  ['crane', -6, -7], ['digger', 4.5, -3.5, 0.7], ['heap', 9.4, -6.4, 0.3], ['heap', 6.8, -9.6, 1, 0.8], ['pipes', -9.6, 2.6, 0.06], ['mixer', 0, 1.4, 0.5], ['toilet', -11.6, -9.4, Q], ['skip', 9.6, 3.2, 0.1], ['pallets', -2.6, 2.6, 0.2], ['load', -4.6, 2.8, -0.1], ['reel', 1.6, -9.4, 0.4], ['drums', -1.4, -9.6], ['machine', -11.4, -4.6, Q],
  ...[-12, -9.4, -6.8, 6.8, 9.4, 12].map((x, i) => ['barrier', x, 8, wob(0.07), 1, i]), ['barricade', -3.6, 8.1, 0.1], ['barricade', 3.6, 8.2, -0.12], ['cone', -1.6, 8.4], ['cone', 0.2, 8.7], ['cone', 1.9, 8.3], ['works', 5, 9.2, 0.1], ['warn', -5, 9, 0],
  ...[-1, 1].flatMap((s) => [-10.4, -7.3, -4.2, -1.1, 2, 5.1].map((z) => ['link', s * 13.6, z, Q])), ...[-12, -9, -6, -3, 0, 3, 6, 9, 12].map((x) => ['link', x, -12, 0]),
];
for (const [d, x0, z0] of [['downtown', 90, -60], ['camden', -60, 430], ['industrial', 420, 30], ['rosewood', -420, 60]]) {
  let best = null;
  for (const r of roads) if (['street', 'avenue', 'industrial', 'residential'].includes(r.kind)) for (let i = 4; i + 4 < r.samples.length; i++) for (const s of [-1, 1]) {
    const p = r.samples[i], off = r.hw + p.walk + 11, x = p.x - p.tz * s * off, z = p.z + p.tx * s * off, far = Math.hypot(x - x0, z - z0);
    if (p.lift > 0.2 || (best && far >= best.far) || far > 420 || districtAt(x, z) !== d || onPlaza(x, z)) continue;
    const b = { x, z, w: 27, d: 19, yaw: Math.atan2(p.tz * s, -p.tx * s), far };
    let ok = true; const c = Math.cos(b.yaw), n = Math.sin(b.yaw), l = [];
    for (let u = -13.5; u <= 13.5 && ok; u += 4.5) for (let v = -12; v <= 8; v += 4) { const px = x + u * c + v * n, pz = z - u * n + v * c; l.push(land(px, pz)); if (!openSpot(px, pz, 2) || kerbGap(px, pz, true) < 0.6 || entry(px, pz, 3)) { ok = false; break; } }
    if (ok && Math.max(...l) - Math.min(...l) < 2) best = b;
  }
  if (!best) continue;
  sites.push(best);
  scene({ ...best, d: 0 }, SITE.filter(([t]) => t !== 'crane' || d === 'downtown' || d === 'camden'));
}

// ---------- rules: what stands in front of, beside and behind each kind of building ----------
const SHOPPY = ['walkup', 'block'], GRAND = ['tower', 'deco', 'office', 'hotel'], WORKS = ['shed', 'mill', 'factory', 'storage', 'depot', 'tanks'];
const kerbAt = (b, x) => { for (let o = 0.5; o < 12; o += 0.25) { const [px, pz] = front(b, x, o); if (kerbGap(px, pz) < 0.62) return o; } return null; }; // how far out the kerb is
const by = (b, t, x, z, turn = 0, o) => { const [px, pz] = front(b, x, z); return put(t, px, pz, b.yaw + turn, o); };
const run = (b, t, x0, x1, z, skip, o) => { const n = Math.max(1, Math.round((x1 - x0) / 3)), step = (x1 - x0) / n; for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * step; if (!skip?.(x)) by(b, t, x, z, 0, { join: true, ...o }); } };
for (const b of solids) {
  if (!b.use) continue;
  const h = b.w / 2, kerb = kerbAt(b, 0), d = districtAt(b.x, b.z), seed = Math.floor(b.seed * 4294967295), town = d === 'downtown' || d === 'camden';
  if (SHOPPY.includes(b.use) && kerb) {
    const n = Math.max(1, Math.round(b.w / 6.4)), first = Math.floor(HASH(seed, 7) * SHOPS.length);
    for (let i = 0; i < n; i++) { // the same shops scene/kit.js paints on the front
      const x = -h + ((i + 0.5) * b.w) / n, sells = SHOPS[(first + i * 7) % SHOPS.length][3], side = HASH(seed, 200 + i) < 0.5 ? 1 : -1, q = R(); // side: away from the door
      if (sells === 'cafe' && q < 0.75) { by(b, 'table', x + side * 1.1, 1.45, wob(0.4)); if (kerb > 4.2 && q < 0.4) by(b, 'table', x - side * 1.6, 2.7, wob(0.6)); by(b, 'aboard', x - side * 0.6, 1.7, wob(0.5)); }
      else if (sells === 'food' && q < 0.7) by(b, 'crates', x + side * 1.4, 0.85, wob(0.06));
      else if (q < 0.2) by(b, 'vending', x + side * 2.2, 0.62);
      else if (q < 0.38) by(b, 'bench', x + side * 1.4, 0.8, wob(0.04));
      else if (q < 0.62) by(b, 'aboard', x + side * U(0, 1.6), U(1.2, 1.9), wob(0.6));
      else if (q < 0.75) by(b, 'planter', x + side * 2.2, 0.85, 0, { s: U(0.75, 1) });
    }
    if (town || R() < 0.5) for (let x = -h + U(1, 3); x < h - 0.5; x += U(5.6, 7)) { const k = kerbAt(b, x); if (k) R() < 0.86 && by(b, 'meter', x, k, Math.PI + wob(0.1)); } // parking meters where people shop
    by(b, 'bin', U(-h, h) * 0.8, kerb - 0.1, wob(0.2));
    if (R() < 0.4) { const x = U(-h, h) * 0.7; for (let i = 0; i < 2 + R() * 2; i++) by(b, 'news', x + i * 0.72, kerb - 0.2, Math.PI + wob(0.06)); }
    if (R() < 0.3) by(b, 'parkSign', U(-h, h) * 0.9, kerb, 0);
  } else if (GRAND.includes(b.use) && kerb) {
    const e = Math.min(h - 1, 6.5);
    if (kerb > 3) for (const s of [-1, 1]) { if (R() < 0.75) by(b, 'bench', s * (e + 1), 0.95, wob(0.03)); if (R() < 0.6 && h > 9) by(b, 'planter', s * (h - 1.5), 1, 0, { s: U(0.8, 1.1) }); }
    if (b.use === 'tower' || R() < 0.3) for (let x = -4.5; x <= 4.6; x += 1.5) by(b, 'bollard', x, kerb - 0.05);
    by(b, 'bin', e + U(1.6, 2.6), kerb - 0.2, wob(0.2)); if (R() < 0.35) by(b, 'mailbox', -e - U(1, 2), kerb - 0.2, Math.PI);
    if (b.use === 'hotel' && R() < 0.5) by(b, 'table', h * 0.6, 1.5, wob(0.6));
    if (R() < 0.3) by(b, 'news', -e + 0.4, kerb - 0.2, Math.PI);
  } else if (b.use === 'garage') {
    by(b, 'tyres', h * 0.55, 1, 0); by(b, 'tyres', h * 0.8, 1.1, 1); by(b, pick(['drums', 'barrel']), -h * 0.92, 1, 0); by(b, 'aboard', U(-0.3, 0.3) * h, 2, wob(0.5)); by(b, 'car', U(-0.2, 0.6) * h, 3.1, Q + wob(0.05)); by(b, 'bin', -h * 0.6, kerb ? kerb - 0.1 : 3, 0);
  } else if (b.use === 'brownstone') {
    for (const x of [-0.5, 0.02, 0.52]) if (kerb && R() < 0.8) by(b, pick(['planter', 'bin', 'meter', 'news']), x * h * 1.8, kerb - 0.15, Math.PI); for (const s of [-1, 1]) if (R() < 0.6) by(b, 'wheelie', s * h * 0.15, 0.6, 0);
  } else if (b.use === 'house') {
    const z = Math.max(3, (kerb ?? 8) - U(3.4, 4)), door = wob(1), q = R(), side = R() < 0.5 ? -1 : 1;
    if (q < 0.42) run(b, 'picket', -h - 1.5, h + 1.5, z, (x) => Math.abs(x - door) < 1.6 || (x * side > h - 3.2)); else if (q < 0.68) run(b, 'hedge', -h - 1.5, h + 1.5, z, (x) => Math.abs(x - door) < 1.8 || x * side > h - 3.2);
    if (kerb) by(b, 'letterbox', door + 1.7, kerb - 0.1, Math.PI + wob(0.1));
    if (R() < 0.55) by(b, 'wheelie', side * (h + 0.8), -1.2, wob(0.3)); if (R() < 0.42) by(b, R() < 0.8 ? 'car' : 'van', side * (h - 1.6), U(3.6, 4.4), (R() < 0.7 ? Math.PI : 0) + wob(0.05));
    for (let i = 0; i < 3; i++) if (R() < 0.55) by(b, 'shrub', U(-h, h) * 0.95, 0.8, R() * 6, { s: U(0.7, 1.15) });
    if (R() < 0.35) run({ ...b, d: -b.d }, 'picket', -h - 2, h + 2, -7, null); // back fence
  } else if (WORKS.includes(b.use)) {
    const dock = b.use === 'shed' && HASH(seed, 9) < 0.65, edge = kerb ? kerb - 1.4 : 7;
    if (R() < 0.72) { // fenced in, with a gate
      const g = U(-0.3, 0.3) * b.w; run(b, 'link', -h - 4, h + 4, edge, (x) => Math.abs(x - g) < 5.2); for (const s of [-1, 1]) for (let z = -1.6; z > -b.d; z -= 3) by(b, 'link', s * (h + 4), z, Q, { join: true });
      by(b, 'warn', g + 5.6, edge + 0.35); if (R() < 0.5) by(b, 'barrier', g - 6.4, edge - 1.2, wob(0.2));
    } else if (kerb) by(b, 'warn', U(-h, h) * 0.6, edge);
    if (b.use === 'shed') { // loading bays
      const n = Math.max(2, Math.round((b.w - 8) / 5.6)), bay = (i) => -h + 7.4 + ((i + 0.5) * (b.w - 8)) / n;
      for (let i = 0; i < n; i++) { const q = R(); if (dock && q < 0.3) by(b, 'truck', bay(i), 4.1, wob(0.03), { hand: true }); else if (q < 0.36) by(b, 'forklift', bay(i) + wob(1), U(2.6, 4.2), R() * 6.3); else if (q < 0.7) by(b, pick(['pallets', 'load', 'load']), bay(i) + 2.6, U(1.2, 1.8), wob(0.2)); else if (!dock && q < 0.8) by(b, 'ramp', bay(i), 2.2, 0); }
    } else if (b.use === 'depot') { by(b, 'ramp', -h * 0.5, 4.9, 0); for (let i = 0; i < 4; i++) by(b, pick(['load', 'crates', 'barrel', 'sleepers']), U(-h, h) * 0.85, U(4.2, 5.6), wob(0.3)); } else for (let i = 0; i < 2; i++) by(b, pick(['pallets', 'pallets', 'drums', 'load', 'load', 'forklift', 'tyres']), U(-h, h) * 0.85, U(1.4, 3), wob(0.4));
    for (const s of [-1, 1]) for (let z = -2.4; z > -b.d + 2; z -= U(4, 8)) if (R() < 0.62) by(b, pick(['pallets', 'pallets', 'drums', 'drums', 'pipes', 'reel', 'machine', 'skip', 'tyres', 'load', 'barrel']), s * (h + 1.75), z, Q + wob(0.12));
    if (R() < 0.5) by(b, 'cabinet', U(-h, h) * 0.9, 0.7);
  }
  if (b.yard) {
    const z = b.yard, hand = { hand: true };
    if (b.use === 'plaza') { for (let x = -h + 3.4; x < h - 1; x += 2.8) if (R() < 0.55) by(b, R() < 0.85 ? 'car' : 'van', x, 6.4 + wob(0.3), (R() < 0.6 ? Math.PI : 0) + wob(0.03), hand); by(b, 'bin', h * 0.4, 3.2, 0, hand); by(b, 'bench', -h * 0.35, 1, 0, hand); by(b, 'vending', h * 0.12, 0.7, 0, hand); by(b, 'news', -h * 0.6, 3.2, 0, hand); by(b, 'news', -h * 0.6 + 0.72, 3.2, 0, hand); }
    if (b.use === 'dealer') { for (let x = -h + 3.45; x < h - 1.5; x += 2.9) for (const z of [5.4, 11.6]) if (Math.abs(x) > 2.6 && R() < 0.86) by(b, 'car', x, z, (z > 8 ? 0 : Math.PI) + wob(0.02), hand); by(b, 'planter', h * 0.2, 1.9, 0, hand); }
    if (b.use === 'diner') { for (let x = -h + 2.8; x < h; x += 2.8) if (Math.abs(x) > 2.4 && R() < 0.5) by(b, 'car', x, 5.6, Math.PI + wob(0.04), hand); by(b, 'bin', 2.6, 1.9, 0, hand); by(b, 'news', -2.4, 2, 0, hand); by(b, 'table', h * 0.7, 1.4, 0, hand); }
    if (b.use === 'gas') { by(b, 'ice', -h * 0.55, 0.9, 0, hand); by(b, 'vending', -h * 0.32, 0.7, 0, hand); by(b, 'tyres', h * 0.62, 1, 0, hand); by(b, 'bin', h * 0.45, 0.8, 0, hand); for (const s of [-5, 5]) { for (const q of [6, 11]) by(b, 'bollard', s, q, 0, hand); if (R() < 0.6) by(b, 'car', s + 2.2, 8.6, wob(0.04), hand); } by(b, 'cone', h * 0.8, 5, 0, hand); by(b, 'cabinet', h - 1, 2.6, 0, hand); }
    for (let i = 0; i < 5; i++) by(b, 'shrub', wob(h), z + 0.2, 0, { hand: true, s: 0.7 });
  }
  if (!['house', 'plaza', 'dealer', 'diner', 'gas', 'tanks'].includes(b.use)) { // round the back
    const o = { ...b, yaw: b.yaw + Math.PI };
    if (R() < 0.6) { const x = U(-h, h) * 0.7; by(o, 'dumpster', x, 1.15, wob(0.08)); by(o, pick(['crates', 'pallets', 'wheelie', 'bin']), x + 2.4, 1, wob(0.3)); }
    if (R() < 0.35) by(o, 'cabinet', U(-h, h) * 0.8, 0.75); if (R() < 0.35) by(o, pick(['car', 'van']), U(-h, h) * 0.6, 3.4, Q + wob(0.06));
  }
}

// ---------- rules: along the road ----------
for (const r of roads) {
  if (r.ring) continue;
  const S = r.samples, total = S.at(-1).s, at = (s) => S[Math.min(S.length - 1, S.findIndex((q) => q.s >= s))];
  const beside = (t, p, side, off, turn = 0, o) => { const x = p.x - p.tz * side * (r.hw + off), z = p.z + p.tx * side * (r.hw + off); return p.lift > 0.3 || p.tunnel ? null : put(t, x, z, Math.atan2(p.tz * side, -p.tx * side) + turn, o); }; // faces the road
  const every = (from, gap, spread, f) => { for (let s = from + R() * gap; s < total - 10; s += gap + wob(spread)) f(at(s), R() < 0.5 ? -1 : 1); };
  const big = ['avenue', 'boulevard', 'street'].includes(r.kind);
  if (big) every(60, 230, 40, (p, side) => { // bus stops on the through roads
    if (p.walk < 2 || roadsNear(p.x, p.z).some((q) => q.road !== r && q.dist < q.road.hw + 14)) return;
    if (!beside('shelter', p, side, Math.max(1.7, p.walk - 1.4))) return;
    const ahead = at(p.s + 3.4); beside('busSign', ahead, side, 0.7); beside('bin', at(p.s - 3.4), side, 1);
  });
  // power lines on the poorer side of town, one side of the road only
  if (['residential', 'industrial', 'street'].includes(r.kind)) {
    let last = null, lastAt = 0; const side = r.id % 2 ? 1 : -1;
    for (let s = 14; s < total - 8; s += 29 + wob(2.5)) { const p = at(s); if (districtAt(p.x, p.z) === 'downtown') { last = null; continue; } let q = null; for (const o of [0.9, 1.5, 2.2]) if (!q) q = beside('pole', p, side, p.walk + o); if (q && last && Math.hypot(q.x - last.x, q.z - last.z) < 48) wires.push([last, q]); if (q) { last = q; lastAt = s; } else if (s - lastAt > 45) last = null; }
  }
  every(20, 62, 14, (p, side) => p.walk > 1 && beside('hydrant', p, side, 0.65, wob(0.2)));
  every(35, 85, 20, (p, side) => p.walk > 1 && beside('cabinet', p, side, p.walk + 0.5));
  every(50, 120, 30, (p, side) => p.walk > 2 && beside('mailbox', p, side, 0.8));
  if (big) for (const town of [1, 2, 3]) every(16 * town, 34, 14, (p, side) => { // odds and ends at the kerb, thickest downtown
    const d = districtAt(p.x, p.z); if (p.walk < 2 || (d !== 'downtown' && town > (d === 'camden' ? 2 : 1))) return;
    const t = pick(['bin', 'bench', 'news', 'news', 'parkSign', 'meter', 'meter', 'planter', 'bollard']), n = { news: 3, meter: 3, bollard: 4 }[t] ?? 1, gap = { news: 0.72, meter: 6, bollard: 1.5 }[t] ?? 0;
    for (let i = 0; i < n; i++) beside(t, at(Math.min(total - 8, p.s + i * gap)), side, t === 'planter' ? 1.1 : 0.75, t === 'bench' ? Math.PI : wob(0.08));
  });
  if (r.kind === 'highway' || r.kind === 'ramp') for (let s = 10; s < total; s += 24) for (const side of [-1, 1]) beside('marker', at(s), side, 1.5); // reflector posts
  every(4, r.kind === 'alley' ? 5 : 7, 3, (p, side) => { // what grows where nobody sweeps
    const d = districtAt(p.x, p.z), rough = p.walk < 1; if (d === 'downtown' && !rough && R() < 0.8) return;
    beside(rough || d === 'industrial' ? pick(['weed', 'weed', 'tuft']) : pick(['weed', 'tuft', 'shrub']), p, side, p.walk + U(rough ? 0.6 : 0.4, rough ? 3 : 1.6), R() * 6, { gap: 0.2, s: U(0.6, 1.3) });
  });
  if (r.kind === 'alley') every(6, 13, 4, (p, side) => beside(pick(['dumpster', 'crates', 'pallets', 'wheelie', 'bin', 'drums']), p, side, U(1, 1.6), Math.PI * Math.round(R()) + wob(0.1)));
  if (r.kind === 'industrial') every(8, 17, 8, (p, side) => beside(pick(['barrel', 'drums', 'barrier', 'cone', 'pallets', 'warn', 'reel', 'load', 'tyres', 'bin']), p, side, U(1.6, 3.4), wob(0.5)));
}

// Empty plots facing a street: what somebody would use them for
const LOT = {
  parking: [['parkSign', -8.6, 5.5], ...[-7, -4.2, -1.4, 1.4, 4.2, 7].map((x) => ['car', x, 0.4]), ...[-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => ['link', x, -5.2]), ['bin', 8.9, 4.6], ['weed', -8.4, -4], ['tuft', 8.6, -4.2], ['cone', 5.6, 4.8]],
  stock: [['pipes', -5, -3], ['pallets', 0, -3], ['pallets', 1.6, -3.2], ['load', 4, -2.6], ['reel', 7, -3], ['drums', 7, 0.6], ['forklift', 1.6, 1.6, 0.8], ['tyres', -7.4, 1], ['weed', -3, 2], ['barrel', 4.8, 0.4], ...[-7.5, -4.5, 4.5, 7.5].map((x) => ['link', x, 4.6])],
  dumped: [['skip', -4, -1, 0.3], ['heap', 4, -2], ['tuft', 0, 0], ['tyres', 1, 2.4], ['weed', -7, 2], ['tuft', 7, 2], ['barrier', -1.6, 4.4, 0.1], ['barrier', 1.8, 4.6, -0.1], ['van', 8.4, -1, 0.3], ['weed', 2, 4], ['shrub', -8, -3]],
  garden: [['shrub', -6, -2], ['shrub', -4.6, -3], ['shrub', 5, -2.4], ['shrub', 1, -4], ['tuft', -2, 1], ['tuft', 3, 0], ['bench', 0, 2.4], ['bin', 1.8, 2.4], ['shrub', 7.6, 1, 0, 1.2], ...[-7.5, -4.5, 4.5, 7.5].map((x) => ['hedge', x, 4.6])],
  dunes: [['tuft', -6, -2, 0, 1.3], ['tuft', -3, 1], ['tuft', 0, -3, 0, 1.4], ['tuft', 4, -1], ['tuft', 6.4, 2, 0, 1.2], ['shrub', 2, 2], ['shrub', -7, 2], ...[-7.5, -4.5, -1.5, 4.5].map((x) => ['picket', x, 4.7])],
};
export const lots = [];
for (const r of roads) if (['street', 'avenue', 'boulevard', 'industrial', 'residential', 'alley'].includes(r.kind)) for (const deep of [7, 21]) for (const side of [-1, 1]) for (let i = 3, last = -99; i + 3 < r.samples.length; i++) {
  const p = r.samples[i], off = r.hw + p.walk + deep, x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
  if (p.s < last + 21 || p.lift > 0.2 || p.tunnel || entry(x, z, 6) || onPlaza(x, z) || (deep > 7 && districtAt(x, z) !== 'industrial')) continue;
  const b = { x, z, d: 0, yaw: Math.atan2(p.tz * side, -p.tx * side) };
  if ([-7, 0, 7].some((u) => [-4, 3].some((v) => { const [a, c] = front(b, u, v); return !openSpot(a, c, 1.2) || kerbGap(a, c, true) < 1.5; }))) continue;
  const d = districtAt(x, z), kinds = { downtown: ['parking', 'parking', 'parking', 'dumped', 'garden'], industrial: ['stock', 'stock', 'dumped'], camden: ['parking', 'dunes', 'dunes', 'garden'], rosewood: ['garden', 'garden', 'dunes'] }[d];
  last = p.s; if (!kinds) continue;
  const kind = pick(kinds); lots.push({ x, z, kind, yaw: b.yaw });
  for (const [t, u, v, turn = 0, s = 1] of LOT[kind]) if (R() < (t === 'car' ? 0.6 : 0.9)) { const k = KINDS[t].long, [a, c] = front(b, u + (k ? 0 : wob(0.25)), v + (k ? 0 : wob(0.3))); put(t, a, c, b.yaw + turn + (t === 'car' && R() < 0.4 ? Math.PI : 0) + wob(k ? 0.01 : 0.07), { s, join: !!k }); }
}

// Under the raised roads: the council's spare barriers, and things people dumped
for (const b of solids) if (b.kind === 'pier' && R() < 0.5) { const a = R() * 6.3; put(pick(['barrier', 'barrier', 'drums', 'pallets', 'tyres', 'weed', 'heap']), b.x + Math.cos(a) * 2.6, b.z + Math.sin(a) * 2.6, R() * 3); }
// Loose stock in the container yards
for (const b of solids) if (b.kind === 'crate') for (let i = 0; i < 2; i++) { const s = R() < 0.5 ? -1 : 1; if (R() < 0.6) by({ ...b, yaw: b.yaw + (s * Math.PI) / 2, w: b.d, d: b.w }, pick(['pallets', 'load', 'drums', 'barrel', 'reel', 'weed', 'weed', 'tyres']), U(-4, 4), 1.2, wob(0.3)); }

// ---------- the freight line ----------
{
  const T = railway.samples; let next = 30, was = false, turn = 0;
  T.forEach((p, i) => {
    const on = kerbGap(p.x, p.z) < 0, side = i % 2 ? 1 : -1, spot = (off, sd = side) => [p.x - p.tz * sd * off, p.z + p.tx * sd * off], yaw = Math.atan2(p.tx, p.tz);
    if (on && !was && p.lift < 1) for (const sd of [-1, 1]) { const b = T[Math.max(0, i - 1)], q = roadsNear(p.x, p.z)[0]; for (let o = 1; o < 5; o++) { const x = b.x - q.tx * sd * (2.6 + o * 0.4), z = b.z - q.tz * sd * (2.6 + o * 0.4); if (put('crossbuck', x, z, Math.atan2(-q.tx * sd, -q.tz * sd), { hand: true })) break; } }
    was = on;
    if (p.s < next || p.lift > 1.2) return;
    next = p.s + U(13, 20); const t = ['railSignal', 'sleepers', 'weed', 'cabinet', 'reel', 'weed'][turn % 6]; // in a fixed order, so there is always some of each
    for (const [off, sd] of [[3.2, side], [3.2, -side], [4.6, side], [4.6, -side]]) if (put(t, ...spot(off + R() * 0.6, sd), yaw + (turn % 6 < 2 ? 0 : sd * Q), { hand: true })) { turn++; break; }
  });
}

// ---------- direction signs ----------
// Before each junction on a through road: which arm leads to which part of town, worked out from the road graph
// rows[].way counts through WAYS in scene/kit.js
{
  const goal = [[0, 0], [-200, 430], [-400, -120], [440, 60], null].map((g) => (g ? Object.keys(NODES).filter((k) => adj[k].length > 2).reduce((m, k) => (Math.hypot(NODES[k][0] - g[0], NODES[k][1] - g[1]) < Math.hypot(NODES[m][0] - g[0], NODES[m][1] - g[1]) ? k : m)) : null));
  const dist = goal.map((g) => { // metres to go from every node
    const D = Object.fromEntries(Object.keys(NODES).map((k) => [k, Infinity]));
    if (g) D[g] = 0; else for (const e of edges) if (roads[e.road].kind === 'highway') D[e.a] = D[e.b] = 0;
    for (let turn = true; turn;) { turn = false; for (const e of edges) for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) if (canEnter(e, a) && D[b] + e.len < D[a] - 0.01) { D[a] = D[b] + e.len; turn = true; } }
    return D;
  });
  for (const [k, es] of Object.entries(adj)) for (const e of es) {
    const r = roads[e.road], from = e.a === k ? e.b : e.a;
    if (es.length < 3 || e.len < 62 || !['street', 'avenue', 'boulevard'].includes(r.kind) || !canEnter(e, from)) continue;
    const p = pointOnEdge(e, k, 38), dx = -p.tx, dz = -p.tz, x = p.x - dz * (r.hw + 1.3), z = p.z + dx * (r.hw + 1.3), rows = [];
    if (p.lift > 0.3 || taken(x, z, 0.8) || kerbGap(x, z) < 0.5 || entry(x, z, 1)) continue;
    dist.forEach((D, i) => {
      let way = null, least = Infinity;
      for (const o of es) { const to = o.a === k ? o.b : o.a; if (o !== e && canEnter(o, k) && o.len + D[to] < least) { least = o.len + D[to]; way = o; } }
      if (!way || least < 90 || least > 1500) return;
      const q = pointOnEdge(way, k, 16), ux = q.x - NODES[k][0], uz = q.z - NODES[k][1], l = Math.hypot(ux, uz), side = (dx * uz - dz * ux) / l; // + is right
      rows.push({ way: i, turn: side > 0.5 ? 'right' : side < -0.5 ? 'left' : 'up', far: least });
    });
    if (rows.length < 2) continue;
    take(x, z, 0.8); dirs.push({ x, z, y: footing(x, z), yaw: Math.atan2(-dx, -dz), seed: 0.5, rows: rows.sort((a, b) => a.far - b.far).slice(0, 3) });
  }
}

// Floodlight masts over the yards, the freight line and the building sites: few, and never close together
{
  const masts = [];
  for (const q of [...sites, ...lots.filter((l) => l.kind === 'stock')]) for (const [u, v] of [[-10, -5], [10, -5], [0, -8], [-9, 2], [9, 2]]) {
    const c = Math.cos(q.yaw), s = Math.sin(q.yaw), x = q.x + u * c + v * s, z = q.z - u * s + v * c;
    if (masts.some((m) => Math.hypot(m.x - x, m.z - z) < 65)) continue;
    const p = put('flood', x, z, q.yaw, { gap: 1 }); if (p) { masts.push(p); break; }
  }
}

// ---------- more parked vehicles ----------
// Last of all, so that nothing above moves when these change. kerb: parked on the street itself, outside the traffic lane.
{
  const many = ['car', 'car', 'car', 'car', 'car', 'car', 'van'], drop = (t, x, z, yaw, y) => { const q = { t, x, y: y ?? footing(x, z), z, yaw, s: 1, seed: R() }; take(x, z, KINDS[t].r); props.push(q); return q; };
  const house = (p) => p.t === 'car' || p.t === 'van', had = props.filter(house);
  for (const r of roads) { // along the kerb, in short rows with gaps
    const S = r.samples, mine = edges.filter((e) => e.road === r.id && kerbside(e)); if (!mine.length) continue;
    const stops = edges.filter((e) => e.road === r.id).flatMap((e) => [S[e.i0], S[e.i1]]);
    for (const side of [-1, 1]) for (let s = 30, row = 0; s < S.at(-1).s - 24; s += 6.3) {
      if (row-- <= 0) { if (R() < 0.45) { s += U(6, 30); continue; } row = 1 + Math.floor(R() * 4); }
      const i = S.findIndex((q) => q.s >= s), p = S[i], d = districtAt(p.x, p.z); if (!mine.some((e) => e.i0 <= i && i <= e.i1)) continue;
      const t = r.hw > 6.4 ? pick(many) : 'car', off = r.hw - KINDS[t].hard[0] / 2 - 0.12, x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
      if (R() > { downtown: 0.85, camden: 0.7, rosewood: 0.45, industrial: 0.35 }[d] || p.lift > 0.15 || p.tunnel || p.walk < 2) continue;
      if (stops.some((q) => Math.hypot(q.x - x, q.z - z) < 27) || roadsNear(x, z, true).some((h) => h.road !== r && h.dist < h.road.hw + 9) || entry(x, z, 7)) continue;
      const nx = -p.tz * side, nz = p.tx * side, mouth = [-3, 0, 3].some((o) => !openSpot(x + nx * 3 + p.tx * o, z + nz * 3 + p.tz * o, 0.1)); // a forecourt or a wall where the pavement should be
      if (!mouth) drop(t, x, z, Math.atan2(p.tx * side, p.tz * side) + wob(0.03)).kerb = r.id;
    }
  }
  for (const b of solids) {
    if (b.use === 'house' && !had.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 13) && R() < 0.75) { for (const s of R() < 0.5 ? [-1, 1] : [1, -1]) if (by(b, pick(many), s * (b.w / 2 - 1.6), U(3.4, 4.2), (R() < 0.7 ? Math.PI : 0) + wob(0.05)) || by(b, 'car', s * (b.w / 2 + 2), U(-4, 1), (R() < 0.6 ? Math.PI : 0) + wob(0.04))) break; }
    if (b.use === 'parking') for (const v of [-0.27, 0.27]) for (let u = -b.w / 2 + 3; u < b.w / 2 - 7; u += 2.9) if (R() < 0.5) { const [x, z] = front(b, u, v * b.d - b.d / 2); drop(pick(many), x, z, b.yaw + (v < 0 ? 0 : Math.PI) + wob(0.03), b.fy + (b.y + b.h - b.fy) - 1.15); } // top deck of the office car parks
    if (b.use === 'shed') { const n = Math.max(2, Math.round((b.w - 8) / 5.6)), dock = HASH(Math.floor(b.seed * 4294967295), 9) < 0.65; if (dock) for (let i = 0; i < n; i++) if (R() < 0.4) by(b, R() < 0.55 ? 'trailer' : 'truck', -b.w / 2 + 7.4 + ((i + 0.5) * (b.w - 8)) / n, R() < 0.5 ? 5.6 : 4.3, wob(0.02), { hand: true, ends: 'front' }); }
    if (['mill', 'factory', 'depot', 'storage'].includes(b.use)) for (let i = 0; i < 2; i++) if (R() < 0.55) by(b, pick(['van', 'truck', 'car', 'van', 'trailer']), U(-0.42, 0.42) * b.w, U(5, 6), (R() < 0.5 ? Q : -Q) + wob(0.06), { ends: true });
    if (b.use === 'office' && R() < 0.6) { const o = { ...b, yaw: b.yaw + Math.PI }; for (let x = -b.w / 2 + 2; x < b.w / 2 - 1; x += 2.8) if (R() < 0.6) by(o, 'car', x, 3.6, (R() < 0.5 ? Math.PI : 0) + wob(0.04)); } // staff parking round the back
  }
  for (let n = 0; n < GARAGE.levels; n++) for (const [v, out] of [[14, 0.62], [-6.2, 0.5]]) for (let u = -19.5; u <= 19.6; u += 3) { // the one you can drive up; the lane between the rows stays free
    if (R() > out - n * 0.13 || (v < 0 && (Math.abs(u) > 13 || n === GARAGE.levels - 1))) continue; // room to turn round at the top
    drop(pick(many), GARAGE.x + u, GARAGE.z + v, (v > 0 ? 0 : Math.PI) + (R() < 0.25 ? Math.PI : 0) + wob(0.03), decks[0].y0 + n * GARAGE.rise);
  }
}

// The parts of buildings that stand out past their walls, as drawn in scene/buildings.js. In the building's frame: x along the front, z out from the front wall, width, depth, height
const tubs = (b, bay = 4.6) => { const B = b.w / Math.max(3, Math.round(b.w / bay) | 1); return [-1, 1].map((s) => [s * B * 0.95, 0.8, 1.3, 1.3, 0.9]); }; // plants either side of a lobby door
const SIGN = (b, x, z) => [x, b.yard - z, 0.6, 0.6, 5], PARTS = {
  shed: (b) => [[-b.w / 2 + 2.6, 0.6, 4, 1.2, 3.1]], // office beside the docks
  brownstone: (b) => { const n = Math.max(2, Math.round(b.w / 5.8)), M = b.w / n; return Array.from({ length: n }, (_, q) => [(q + 0.5) * M - b.w / 2 + (q % 2 ? 1 : -1) * (M / 2 - 1.15), 1.1, 2.1, 2.2, 1.5]); }, // stoops
  depot: (b) => [[0, 1.4, b.w, 2.8, 1.1], [0, -b.d - 1.4, b.w, 2.8, 1.1]], // platforms
  house: (b, r) => { const wing = r(8) < 0.6, W = wing ? b.w * 0.66 : b.w, wide = r(8) < 0.35; return [[(wing ? ((r(10) < 0.5 ? -1 : 1) * (b.w - W)) / 2 : 0) + (wide ? 0 : (r(13) - 0.5) * (W - 4)), 0.95, wide ? W * 0.9 : 3.4, 1.9, 2.6]]; }, // porch
  office: (b, r) => [...tubs(b), ...(r(10) > 0.4 ? [[-b.w / 2 - 0.9, -b.d / 2, 2, 4.4, b.h]] : [])], // lift shaft
  hotel: (b) => tubs(b), tower: (b) => tubs(b), deco: (b, r) => (r(9) > 0.45 ? [] : tubs(b, 4)),
  parking: (b) => [[b.w / 2 - 3, 0.2, 5.4, 3, b.h]], // stairs
  diner: (b) => [[0, 0.7, 2.8, 1.5, 3.2], SIGN(b, -b.w / 2 + 1.4, 0.8)],
  plaza: (b) => { const n = Math.round(b.w / 6.6); return [...Array.from({ length: n + 1 }, (_, i) => [(i / n - 0.5) * (b.w - 0.6), 2.4, 0.42, 0.42, 4.6]), [0, 10.6, b.w * 0.5, 1.2, 0.6], SIGN(b, b.w / 2 - 1.5, 1)]; }, // columns, a planter, the sign
  gas: (b) => [SIGN(b, b.w / 2 - 1, 0.8), ...[-5, 5].map((x) => [x, 8.5, 0.9, 3.2, 5])], // pumps
  dealer: (b) => [SIGN(b, -b.w / 2 + 1.4, 0.9)],
};
const part = (b, y, [x, z, w, d, h]) => { const [X, Z] = front(b, x, z); obstacle({ x: X, z: Z, w, d, h: h + 1, y: y - 1, yaw: b.yaw, kind: 'prop' }); };
for (const b of solids) if (PARTS[b.use]) for (const q of PARTS[b.use](b, (n) => HASH(Math.floor(b.seed * 4294967295), n))) part(b, b.fy, q);
for (const p of PLACES) if (['police', 'campus'].includes(p.look)) part({ x: p.bx, z: p.bz, d: p.d, yaw: p.yaw }, p.by, [0, 2, 30, 6.4, 0.75]); // steps and columns
for (const p of PLACES) if (['tower', 'hq', 'lab', 'office'].includes(p.look)) for (const q of tubs(p, p.look === 'tower' ? 5.6 : 4.6)) part({ x: p.bx, z: p.bz, d: p.d, yaw: p.yaw }, p.by, q);
for (const m of masts) obstacle({ x: m.x, z: m.z, w: 0.3, d: 0.3, h: 8, y: land(m.x, m.z) - 1, yaw: m.yaw, kind: 'prop' }); // traffic lights
{ const e = railway.samples.at(-1); obstacle({ x: e.x, z: e.z, w: 3, d: 0.8, h: 1.9, y: e.y - 0.5, yaw: Math.atan2(e.tx, e.tz), kind: 'prop' }); } // the buffer stop
railway.samples.forEach((p, i) => { // where the line leaves the ground: a car cannot follow it up, and would sink into the bank
  const q = railway.samples[i + 1]; if (!q || p.lift < 0.3 === q.lift < 0.3) return;
  const t = p.lift < 0.3 ? p : q; obstacle({ x: t.x, z: t.z, w: 5.2, d: 0.6, h: 2.5, y: t.y - 1, yaw: Math.atan2(t.tx, t.tz), kind: 'prop' });
});
for (const r of roads) if (r.kind === 'highway') r.samples.forEach((p, i) => { // the cushions where the central barrier starts and stops
  if (p.med && !(r.samples[i - 1]?.med && r.samples[i + 1]?.med)) obstacle({ x: p.x, z: p.z, w: 0.7, d: 1.2, h: 1.5, y: p.y - 0.5, yaw: Math.atan2(p.tx, p.tz), kind: 'prop' });
});
for (const r of roads) r.samples.forEach((p, i) => { // the walls either side of a tunnel mouth, with their buttresses
  const q = r.samples[i + 1]; if (!q || p.tunnel === q.tunnel) return;
  const t = p.tunnel ? p : q; for (const s of [-1, 1]) obstacle({ x: t.x - t.tz * s * (r.hw + 4.8), z: t.z + t.tx * s * (r.hw + 4.8), w: 9.4, d: 2.3, h: 9.4, y: t.y - 1.5, yaw: Math.atan2(t.tx, t.tz), kind: 'prop' });
});

for (const b of boards) { unhit(b.wall); obstacle({ x: b.x - Math.sin(b.yaw) * 1.75, z: b.z - Math.cos(b.yaw) * 1.75, w: 1.6, d: 1.6, h: 12, y: b.y, yaw: b.yaw, kind: 'prop' }); } // a billboard stands on one column: no wall under the picture

// Nothing stands level on a slope: whatever has a wide foot leans with the ground under its corners. Tall things stay upright.
function seat(p, out = 0) { // out: metres moved along its own length first
  const k = KINDS[p.t], [w, d] = k.hard ?? [k.long ?? k.r * 1.6, k.long ? 0.1 : k.r * 1.6], c = Math.cos(p.yaw), s = Math.sin(p.yaw), x = p.x + s * out, z = p.z + c * out, a = w * 0.42, b = d * 0.31;
  const h = [[a, b], [a, -b], [-a, b], [-a, -b]].map(([u, v]) => ground(x + u * c + v * s, z - u * s + v * c, p.y + 0.6).y); // about where a car has its wheels
  return { x, z, y: (h[0] + h[1] + h[2] + h[3]) / 4, pitch: Math.atan2(h[1] + h[3] - h[0] - h[2], 4 * b), roll: Math.atan2(h[0] + h[1] - h[2] - h[3], 4 * a) };
}
for (const p of props) {
  const k = KINDS[p.t]; if (k.hard?.[2] > 4 || (k.r < 0.7 && !k.long) || Math.abs(p.y - footing(p.x, p.z)) > 0.01) continue; // tall, tiny, or on a roof or a deck
  let q = seat(p);
  if (['car', 'van'].includes(p.t) && Math.abs(q.pitch) > 0.05) for (const out of [0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2]) { // one end up on the pavement: roll it off, if there is room
    const n = seat(p, out), end = Math.sign(out) * (k.hard[1] / 2), X = n.x + Math.sin(p.yaw) * end, Z = n.z + Math.cos(p.yaw) * end;
    if (Math.abs(n.pitch) < Math.abs(q.pitch) * 0.6 && kerbGap(n.x, n.z) > kerbGap(p.x, p.z) && clearOf(X, Z, 0.95) && openSpot(X, Z, 0.9) && !props.some((o) => o !== p && Math.abs(o.x - X) < 6 && hypot(o.x - X, o.z - Z) < KINDS[o.t].r + 0.9)) { q = n; if (Math.abs(n.pitch) < 0.03) break; }
  }
  Object.assign(p, q);
}
for (let i = props.length - 1; i >= 0; i--) if (['car', 'van'].includes(props[i].t) && Math.abs(props[i].pitch ?? 0) > 0.1) props.splice(i, 1); // no room between the porch and the pavement: nobody parks like that

// What the physics needs to know: hard things stop the car, soft ones are found through softNear() and fall over
for (const p of props) {
  const k = KINDS[p.t];
  if (k.hard) obstacle({ x: p.x, z: p.z, w: k.hard[0] * p.s, d: k.hard[1] * p.s, h: k.hard[2] * p.s, y: p.y - 0.3, yaw: p.yaw, kind: 'prop' });
  if (k.soft) { const c = id(p.x, p.z, CELL); if (!near.has(c)) near.set(c, []); near.get(c).push(p); }
}
export function softNear(x, z, hit) { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of near.get(id(x + i * CELL, z + j * CELL, CELL)) ?? []) hit(p); }
