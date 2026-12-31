// The city as data: roads, terrain, buildings and places. No rendering and no DOM, so Node can test it.
// Metres. x = east, z = south, y = up. Everything here is original geometry.
import { CatmullRomCurve3, Vector3 } from 'three';

export const HALF = 740; // playable half-extent
export const WATER_Y = -2.2;
export const ROAD_Y = 0.12; // tarmac sits just above the terrain

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- terrain ----------
// base(): the land roads are laid on. land(): the same with the sea and the bay cut out.
export function base(x, z) {
  const west = smooth(-250, -440, x) * (1 - smooth(180, 380, z));
  const north = smooth(-400, -640, z) * 7;
  const hills = 17 * west * (0.5 + 0.5 * Math.sin(x * 0.012 + 1) * Math.cos(z * 0.011));
  const edge = Math.max(Math.abs(x), -z);
  const rim = smooth(680, 980, edge) * (70 + 45 * Math.sin(x * 0.013) * Math.cos(z * 0.017 + 1)) * (1 - smooth(420, 620, z));
  return hills + north + rim;
}
export function waterMask(x, z) {
  const sea = smooth(600, 660, z + Math.sin(x * 0.02) * 8);
  const bay = 1 - smooth(0.7, 1.05, Math.hypot(x / 105, (z - 560) / 165));
  return Math.max(sea, bay);
}
// Terrain is also graded flat beside roads, so slopes never poke through the tarmac.
export function land(x, z) {
  let y = base(x, z) - 10 * waterMask(x, z);
  for (const h of roadsNear(x, z)) if (h.lift < 0.5) y += (h.y - h.lift - ROAD_Y - 0.12 - y) * (1 - smooth(h.road.hw + 2, h.road.hw + 13, h.dist));
  return y;
}

// ---------- road network ----------
// node: [x, z, lift]; lift = height above the land (bridges, flyovers)
const NODES = {
  r1: [0, -560, 9], r2: [380, -510, 0], r3: [590, -290, 0], r4: [625, 0, 0], r5: [585, 290, 0], r6: [400, 490, 0],
  r8: [-400, 490, 0], r9: [-585, 290, 0], r10: [-625, 0, 0], r11: [-570, -320, 0], r12: [-380, -510, 0],
  hA: [-150, -380, 0], hB: [150, -380, 0],
  rA: [-400, -60, 0], rB: [-400, -260, 0], rC: [-400, 160, 0],
  cA: [-240, 400, 0], cB: [0, 340, 0], cC: [240, 400, 0],
  iA: [400, 0, 0], iB: [400, -200, 0], iC: [400, 220, 0], iD: [510, -100, 0], iE: [510, 110, 0], iF: [510, 0, 0], sX: [563, -168, 0],
};
const GX = [-210, -105, 0, 105, 210], GZ = [-180, -90, 0, 90, 180];
GX.forEach((x, c) => GZ.forEach((z, r) => { NODES[`g${c}${r}`] = [x, z, 0]; }));
export { NODES, GX, GZ };

// pts: node ids and free [x, z, lift] control points
const ROAD_DEFS = [
  { name: 'Interstate 07', kind: 'highway', hw: 11, closed: true, pts: ['r1', [190, -552, 8], 'r2', [505, -415, 0], 'r3', 'r4', 'r5', 'r6', [225, 545, 1], [110, 558, 7], [0, 560, 10], [-110, 558, 7], [-225, 545, 1], 'r8', 'r9', 'r10', [-622, -150, 0], 'r11', [-490, -430, 0], 'r12', [-190, -552, 8]] },
  { name: 'Skyway', kind: 'avenue', hw: 7, pts: ['r1', [0, -470, 8.6], [0, -380, 6.6], [0, -290, 2.4], [0, -238, 0], 'g20'] },
  { name: 'Exit Road', kind: 'avenue', hw: 7, pts: ['rB', [-285, -345, 0], 'hA', [0, -386, 0], 'hB', [285, -340, 0], 'iB'] },
  { name: 'North Link', kind: 'street', hw: 6, pts: ['hA', [-128, -285, 0], 'g10'] },
  { name: 'Union Link', kind: 'street', hw: 6, pts: ['hB', [128, -285, 0], 'g30'] },
  ...GX.map((_, c) => ({ name: ['West', 'Plaza', 'Central', 'Mercer', 'East'][c] + ' Avenue', kind: c === 2 ? 'avenue' : 'street', hw: c === 2 ? 7.5 : 6.5, pts: GZ.map((_, r) => `g${c}${r}`) })),
  ...GZ.map((_, r) => ({ name: ['1st', '2nd', 'Main', '4th', '5th'][r] + ' Street', kind: r === 2 ? 'avenue' : 'street', hw: r === 2 ? 7.5 : 6.5, pts: GX.map((_, c) => `g${c}${r}`) })),
  { name: 'Rosewood Drive', kind: 'avenue', hw: 7.5, pts: ['g02', [-300, -15, 0], 'rA', [-510, -45, 0], 'r10'] },
  { name: 'Hillcrest', kind: 'street', hw: 6, pts: ['g00', [-300, -205, 0], 'rB', [-490, -325, 0], 'r11'] },
  { name: 'Campus Way', kind: 'street', hw: 6, pts: ['rB', [-448, -160, 0], 'rA', [-442, 50, 0], 'rC', [-490, 240, 0], 'r9'] },
  { name: 'Rosewood South', kind: 'street', hw: 6, pts: ['g04', [-300, 190, 0], 'rC'] },
  { name: 'Beach Boulevard', kind: 'avenue', hw: 7.5, pts: ['r8', [-330, 425, 0], 'cA', [-125, 358, 0], 'cB', [125, 358, 0], 'cC', [330, 425, 0], 'r6'] },
  { name: 'Harbour Avenue', kind: 'avenue', hw: 7.5, pts: ['g24', [6, 260, 0], 'cB'] },
  { name: 'Pier Street', kind: 'street', hw: 6, pts: ['g14', [-125, 270, 0], [-215, 320, 0], 'cA'] },
  { name: 'Marina Street', kind: 'street', hw: 6, pts: ['g34', [125, 270, 0], [215, 320, 0], 'cC'] },
  { name: 'Dune Road', kind: 'street', hw: 6, pts: ['cA', [-318, 292, 0], 'rC'] },
  { name: 'Dockside', kind: 'street', hw: 6, pts: ['cC', [335, 318, 0], 'iC'] },
  { name: 'Foundry Road', kind: 'avenue', hw: 7.5, pts: ['g42', [300, 12, 0], 'iA', 'iF', 'r4'] },
  { name: 'Smelter Street', kind: 'avenue', hw: 7, pts: ['r3', [485, -262, 0], 'iB', [388, -100, 0], 'iA', [412, 110, 0], 'iC', [485, 275, 0], 'r5'] },
  { name: 'Freight Loop', kind: 'street', hw: 6, pts: ['iB', [480, -170, 0], 'iD', 'iF', 'iE', [475, 185, 0], 'iC'] },
  { name: 'Union Spur', kind: 'street', hw: 6, pts: ['g40', [300, -195, 0], 'iB'] },
  { name: 'Back Alley', kind: 'alley', hw: 4, pts: ['iD', [545, -122, 0], 'sX'] },
];

export const roads = []; // { name, kind, hw, closed, samples: [{x,y,z,lift,tx,tz,s,tunnel}] }
export const edges = []; // { id, a, b, road, i0, i1, len }  between neighbouring nodes
export const adj = Object.fromEntries(Object.keys(NODES).map((k) => [k, []]));

for (const def of ROAD_DEFS) {
  const ctrl = def.pts.map((p) => (typeof p === 'string' ? NODES[p] : p));
  const curve = new CatmullRomCurve3(ctrl.map(([x, z, l]) => new Vector3(x, l, z)), !!def.closed, 'centripetal');
  const spans = def.closed ? ctrl.length : ctrl.length - 1;
  const samples = [], nodeAt = [];
  for (let i = 0; i <= spans; i++) {
    const p = def.pts[i % def.pts.length];
    if (typeof p === 'string') nodeAt.push([p, samples.length]);
    if (i === spans) { samples.push(curve.getPoint(1)); break; }
    const a = ctrl[i], b = ctrl[(i + 1) % ctrl.length];
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
    for (let k = 0; k < n; k++) samples.push(curve.getPoint((i + k / n) / spans));
  }
  const id = roads.length;
  let s = 0;
  const out = samples.map((p, i) => {
    const last = samples.length - 1;
    const prev = samples[i ? i - 1 : def.closed ? last - 1 : 0], next = samples[i < last ? i + 1 : def.closed ? 1 : last];
    const tx = next.x - prev.x, tz = next.z - prev.z, l = Math.hypot(tx, tz) || 1;
    if (i) s += Math.hypot(p.x - samples[i - 1].x, p.z - samples[i - 1].z);
    const lift = Math.max(0, p.y);
    return { x: p.x, z: p.z, lift, y: base(p.x, p.z) + lift + ROAD_Y, tx: tx / l, tz: tz / l, s, tunnel: def.kind === 'highway' && p.x < -590 && p.z < -45 && p.z > -255 };
  });
  roads.push({ id, name: def.name, kind: def.kind, hw: def.hw, closed: !!def.closed, samples: out });
  for (let k = 0; k + 1 < nodeAt.length; k++) {
    const [a, i0] = nodeAt[k], [b, i1] = nodeAt[k + 1];
    const e = { id: edges.length, a, b, road: id, i0, i1, len: out[i1].s - out[i0].s };
    edges.push(e); adj[a].push(e); adj[b].push(e);
  }
}
const edgeBetween = (a, b) => edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));

// Point on an edge, d metres from node `from`, facing away from it. Right-hand side is (-tz, tx).
export function pointOnEdge(e, from, d) {
  const S = roads[e.road].samples, fwd = from === e.a;
  const s = fwd ? S[e.i0].s + d : S[e.i1].s - d;
  let i = e.i0;
  while (i < e.i1 - 1 && S[i + 1].s < s) i++;
  const A = S[i], B = S[i + 1], t = clamp((s - A.s) / (B.s - A.s || 1), 0, 1), q = fwd ? 1 : -1;
  const tx = (A.tx + (B.tx - A.tx) * t) * q, tz = (A.tz + (B.tz - A.tz) * t) * q;
  return { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t, z: A.z + (B.z - A.z) * t, tx, tz, lift: A.lift };
}

// ---------- spatial index ----------
const CELL = 24;
const key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
function insert(map, item, x0, x1, z0, z1) {
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
    const k = i * 4096 + j;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(item);
  }
}
const pieceMap = new Map();
for (const r of roads) for (let i = 0; i + 1 < r.samples.length; i++) {
  const A = r.samples[i], B = r.samples[i + 1], m = r.hw + 14;
  insert(pieceMap, { r, i }, Math.min(A.x, B.x) - m, Math.max(A.x, B.x) + m, Math.min(A.z, B.z) - m, Math.max(A.z, B.z) + m);
}

// Closest point on every road near (x, z): [{ road, i, lat (signed, + = right), dist, y, lift, tunnel, end }]
export function roadsNear(x, z) {
  const list = pieceMap.get(key(x, z));
  const best = [];
  if (!list) return best;
  for (const { r, i } of list) {
    const A = r.samples[i], B = r.samples[i + 1];
    const dx = B.x - A.x, dz = B.z - A.z;
    const raw = ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1), t = clamp(raw, 0, 1);
    const px = x - A.x - dx * t, pz = z - A.z - dz * t, dist = Math.hypot(px, pz);
    let h = best.find((b) => b.road === r);
    if (h && h.dist <= dist) continue;
    if (!h) best.push(h = { road: r });
    const tx = A.tx + (B.tx - A.tx) * t, tz = A.tz + (B.tz - A.tz) * t;
    h.i = i; h.dist = dist; h.lat = Math.sign(px * -tz + pz * tx) * dist; h.tx = tx; h.tz = tz;
    h.y = A.y + (B.y - A.y) * t; h.lift = A.lift + (B.lift - A.lift) * t; h.tunnel = A.tunnel && B.tunnel;
    h.end = !r.closed && ((i === 0 && raw < 0) || (i === r.samples.length - 2 && raw > 1));
  }
  return best;
}

// Surface under a wheel that is currently at height yRef.
const g = { y: 0, road: null, paved: false };
export function ground(x, z, yRef) {
  g.y = land(x, z); g.road = null; g.paved = false;
  for (const h of roadsNear(x, z)) {
    if (h.dist < h.road.hw + 5 && h.lift < 0.4) g.paved = true;
    if (h.dist > h.road.hw || h.y > yRef + 1.2 || h.y < g.y - 0.4) continue;
    g.y = Math.max(g.y, h.y); g.road = h.road; g.paved = true;
  }
  return g;
}

export const RAIL_LIFT = 0.45;
const walled = (h) => h.lift > RAIL_LIFT || h.tunnel;
// Is the edge of road `r` at this point open because another road joins there?
export function joins(r, x, z, y) {
  return roadsNear(x, z).some((h) => h.road !== r && h.dist < h.road.hw + 1.5 && Math.abs(h.y - y) < 1.6);
}
// Guard rails, tunnel walls and embankments. Calls hit(nx, nz, depth) for each one touched by a circle.
export function walls(x, z, y, radius, hit) {
  for (const h of roadsNear(x, z)) {
    if (!walled(h) || h.end) continue;
    const { hw } = h.road, thick = h.tunnel ? 8 : 0.6, lat = Math.abs(h.lat), sg = Math.sign(h.lat) || 1;
    const nx = -h.tz * sg, nz = h.tx * sg;
    if (lat < hw + thick / 2 && y > h.y - 1) {
      const d = lat - (hw - 0.4 - radius);
      if (d > 0 && !joins(h.road, x + nx * (hw - lat), z + nz * (hw - lat), h.y)) hit(-nx, -nz, d);
    } else if (y > h.y - 3.8 && y < h.y + 2) {
      const d = hw + thick + radius - lat;
      if (d > 0 && !joins(h.road, x + nx * (hw - lat), z + nz * (hw - lat), h.y)) hit(nx, nz, d);
    }
  }
}

export function nearestEdge(x, z) {
  let best = null, bd = Infinity;
  for (const e of edges) {
    const S = roads[e.road].samples;
    for (let i = e.i0; i <= e.i1; i++) {
      const d = (S[i].x - x) ** 2 + (S[i].z - z) ** 2;
      if (d < bd) { bd = d; best = { edge: e, i, d: S[i].s - S[e.i0].s }; }
    }
  }
  return best;
}

// Shortest drive between two points, as [{x, z}] along the road centre lines.
export function route(x0, z0, x1, z1) {
  const A = nearestEdge(x0, z0), B = nearestEdge(x1, z1);
  const slice = (e, i, j) => { const S = roads[e.road].samples, o = []; for (let k = i; i <= j ? k <= j : k >= j; k += i <= j ? 1 : -1) o.push(S[k]); return o; };
  if (A.edge === B.edge) return slice(A.edge, A.i, B.i);
  const dist = { [A.edge.a]: A.d, [A.edge.b]: A.edge.len - A.d }, from = {}, done = new Set();
  for (;;) {
    let n = null;
    for (const k in dist) if (!done.has(k) && (n === null || dist[k] < dist[n])) n = k;
    if (n === null) break;
    done.add(n);
    for (const e of adj[n]) {
      const m = e.a === n ? e.b : e.a, d = dist[n] + e.len;
      if (!(m in dist) || d < dist[m]) { dist[m] = d; from[m] = e; }
    }
  }
  const endA = dist[B.edge.a] + B.d <= dist[B.edge.b] + B.edge.len - B.d;
  let n = endA ? B.edge.a : B.edge.b;
  const parts = [slice(B.edge, endA ? B.edge.i0 : B.edge.i1, B.i)];
  while (from[n]) {
    const e = from[n];
    parts.unshift(e.b === n ? slice(e, e.i0, e.i1) : slice(e, e.i1, e.i0));
    n = e.b === n ? e.a : e.b;
  }
  parts.unshift(n === A.edge.a ? slice(A.edge, A.i, A.edge.i0) : slice(A.edge, A.i, A.edge.i1));
  return parts.flat();
}

// ---------- districts ----------
export const DISTRICTS = {
  downtown: { name: 'Downtown', x: 0, z: 0 },
  rosewood: { name: 'Rosewood', x: -440, z: -40 },
  camden: { name: 'Camden Beach', x: 0, z: 400 },
  industrial: { name: 'Industrial District', x: 440, z: 0 },
  highway: { name: 'Highway Network', x: 0, z: -450 },
};
export function districtAt(x, z) {
  if (z < -235 && Math.abs(x) < 345) return 'highway';
  if (Math.abs(x) <= 255 && z <= 235) return 'downtown';
  if (z > 250) return 'camden';
  return x < 0 ? 'rosewood' : 'industrial';
}

// ---------- places ----------
// Each sits beside the road between two nodes, t of the way along, side +1 = right when driving a → b.
const PLACE_DEFS = [
  { id: 'safehouse', name: 'Mihir Tower', type: 'profile', at: ['g22', 'g32', 0.5, 1], size: [34, 30, 96], look: 'tower' },
  { id: 'records', name: 'Rap Sheet Records', type: 'rapsheet', at: ['g11', 'g21', 0.5, -1], size: [44, 24, 17], look: 'police' },
  { id: 'luce', name: 'Luce HQ', type: 'project', at: ['r8', 'cA', 0.45, 1], size: [32, 26, 30], look: 'hq' },
  { id: 'vows', name: 'Vows Studio', type: 'project', at: ['cA', 'cB', 0.42, 1], size: [30, 22, 13], look: 'studio' },
  { id: 'calo', name: 'Calo Labs', type: 'project', at: ['cB', 'cC', 0.62, 1], size: [32, 24, 18], look: 'lab' },
  { id: 'geohide', name: 'GeoHide Arena', type: 'project', at: ['cC', 'r6', 0.55, 1], size: [46, 42, 19], look: 'arena' },
  { id: 'ivory', name: 'Ivory', type: 'career', at: ['g02', 'rA', 0.62, 1], size: [36, 24, 24], look: 'office' },
  { id: 'almond', name: 'Almond', type: 'career', at: ['rA', 'rB', 0.5, -1], size: [30, 22, 18], look: 'office' },
  { id: 'byjus', name: 'BYJU’S', type: 'career', at: ['rA', 'rC', 0.45, -1], size: [34, 22, 20], look: 'office' },
  { id: 'university', name: 'Rosewood University', type: 'education', at: ['g00', 'rB', 0.6, -1], size: [52, 24, 17], look: 'campus' },
  { id: 'workshop', name: 'Engineering Workshop', type: 'skills', at: ['iA', 'iC', 0.42, 1], size: [42, 28, 12], look: 'garage' },
  { id: 'resume', name: 'Resume Billboard', type: 'resume', at: ['rB', 'hA', 0.72, 1], size: [20, 2, 16], look: 'billboard' },
  { id: 'contact', name: 'Contact Exit', type: 'contact', at: ['hB', 'iB', 0.3, 1], size: [20, 2, 16], look: 'billboard' },
  { id: 'secret', name: 'The Lock-up', type: 'secret', at: ['iD', 'sX', 0.8, -1], size: [18, 14, 8], look: 'garage', hidden: true },
];
export const DISCOVER_R = 34, INTERACT_R = 14;
export const PLACES = PLACE_DEFS.map((p) => {
  const [a, b, t, side] = p.at, e = edgeBetween(a, b), hw = roads[e.road].hw, [w, d, h] = p.size;
  const q = pointOnEdge(e, a, e.len * t), nx = -q.tz * side, nz = q.tx * side; // away from the road
  const apron = p.look === 'billboard' ? 4 : 13, bx = q.x + nx * (hw + 4 + apron + d / 2), bz = q.z + nz * (hw + 4 + apron + d / 2);
  const x = q.x + nx * (hw + 5), z = q.z + nz * (hw + 5);
  // yaw turns local +z towards the road
  return { ...p, x, z, y: land(x, z), w, d, h, bx, bz, by: land(bx, bz), yaw: Math.atan2(-nx, -nz), district: districtAt(x, z), roadX: q.x, roadZ: q.z };
});
export const placeById = Object.fromEntries(PLACES.map((p) => [p.id, p]));

// Start parked outside the tower, pointing down Main Street.
export const SPAWN = (() => { const p = placeById.safehouse; return { x: p.x - 4, z: p.z - 8, yaw: Math.PI / 2 }; })();

// ---------- buildings ----------
// { x, z, w, d, h, yaw, y, kind, seed }; w along local x, d along local z
export const solids = [];
const solidMap = new Map();
function corners(b, m = 0) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), w = b.w / 2 + m, d = b.d / 2 + m;
  return [[w, d], [w, -d], [-w, -d], [-w, d]].map(([x, z]) => [b.x + x * c + z * s, b.z - x * s + z * c]);
}
function addSolid(b) {
  const r = Math.hypot(b.w, b.d) / 2 + 3;
  solids.push(b);
  insert(solidMap, b, b.x - r, b.x + r, b.z - r, b.z + r);
}
export const solidsNear = (x, z) => solidMap.get(key(x, z)) ?? [];
function overlaps(a, b, m) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2 + m) return false;
  const A = corners(a, m / 2), B = corners(b, m / 2);
  for (const yaw of [a.yaw, b.yaw]) for (const [ax, az] of [[Math.cos(yaw), -Math.sin(yaw)], [Math.sin(yaw), Math.cos(yaw)]]) {
    const pa = A.map(([x, z]) => x * ax + z * az), pb = B.map(([x, z]) => x * ax + z * az);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
// Distance from the nearest kerb (negative = on a road)
export const kerbGap = (x, z) => roadsNear(x, z).reduce((m, h) => Math.min(m, h.dist - h.road.hw - (h.tunnel ? 10 : 0)), 14);
function fits(b, gap) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), nx = Math.ceil(b.w / 7), nz = Math.ceil(b.d / 7);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const lx = (i / nx - 0.5) * b.w, lz = (j / nz - 0.5) * b.d, x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c;
    if (kerbGap(x, z) < gap || waterMask(x, z) > 0.02 || Math.max(Math.abs(x), Math.abs(z)) > HALF - 20) return false;
  }
  return !solids.some((o) => overlaps(b, o, 2.5)) && !PLACES.some((p) => Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(b.w, b.d) / 2 + 9);
}

for (const p of PLACES) {
  if (p.look === 'billboard') for (const s of [-1, 1]) addSolid({ x: p.bx + Math.cos(p.yaw) * s * 7, z: p.bz - Math.sin(p.yaw) * s * 7, w: 1, d: 1, h: 8, yaw: p.yaw, y: p.by, kind: 'none' });
  else addSolid({ x: p.bx, z: p.bz, w: p.w, d: p.d, h: p.h, yaw: p.yaw, y: p.by, kind: 'place', place: p.id });
}

const R = rng(2005);
const pick = (a) => a[Math.floor(R() * a.length)];
const lowest = (b) => Math.min(...corners(b).map(([x, z]) => land(x, z)), land(b.x, b.z));
function tryAdd(b, gap) { if (!fits(b, gap)) return false; b.y = lowest(b); b.seed = R(); addSolid(b); return true; }

export const PLAZA = { x: -52.5, z: -45, w: 105, d: 90 };
// Downtown: whole blocks cut into lots, taller towards the middle
for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
  if (c === 1 && r === 1) continue; // Central Plaza
  const x0 = GX[c] + 12, x1 = GX[c + 1] - 12, z0 = GZ[r] + 12, z1 = GZ[r + 1] - 12;
  const cx = R() < 0.5 ? 3 : 2;
  for (let i = 0; i < cx; i++) for (let j = 0; j < 2; j++) {
    const w = (x1 - x0) / cx - 1.5, d = (z1 - z0) / 2 - 1.5, x = x0 + (i + 0.5) * (x1 - x0) / cx, z = z0 + (j + 0.5) * (z1 - z0) / 2;
    const mid = 1 - Math.hypot(x, z) / 300;
    tryAdd({ x, z, w: w * (0.86 + R() * 0.14), d: d * (0.86 + R() * 0.14), h: 16 + mid * (22 + R() * R() * 105), yaw: 0, kind: pick(['glass', 'office', 'office', 'brick']) }, 3);
  }
}
// Everywhere else: lots along the kerb
const LOTS = {
  rosewood: () => (R() < 0.75 ? { w: 11 + R() * 5, d: 9 + R() * 4, h: 5.5 + R() * 2, kind: 'house', set: 7 + R() * 5, gapAfter: 5 } : { w: 18 + R() * 12, d: 14 + R() * 6, h: 8 + R() * 7, kind: 'shop', set: 5, gapAfter: 5 }),
  camden: () => ({ w: 14 + R() * 14, d: 13 + R() * 7, h: 7 + R() * R() * 26, kind: pick(['shop', 'shop', 'brick', 'stucco', 'stucco']), set: 5 + R() * 3, gapAfter: 3 }),
  industrial: () => ({ w: 26 + R() * 22, d: 20 + R() * 16, h: 8 + R() * 8, kind: pick(['shed', 'shed', 'shed', 'brick']), set: 7 + R() * 8, gapAfter: 7 }),
  highway: () => ({ w: 20 + R() * 14, d: 14 + R() * 8, h: 7 + R() * 9, kind: pick(['shed', 'shop', 'brick']), set: 9 + R() * 8, gapAfter: 22 }),
  downtown: () => ({ w: 18 + R() * 8, d: 16 + R() * 6, h: 14 + R() * 26, kind: pick(['office', 'brick', 'shop']), set: 5, gapAfter: 2 }),
};
for (const road of roads) {
  const total = road.samples.at(-1).s;
  for (const side of [-1, 1]) for (let s = 14; s < total - 10;) {
    const p = road.samples[Math.min(road.samples.length - 1, road.samples.findIndex((q) => q.s >= s))];
    const lot = LOTS[districtAt(p.x, p.z)]();
    if (road.kind === 'highway' && (R() < 0.45 || p.tunnel)) { s += 30; continue; }
    const nx = -p.tz * side, nz = p.tx * side, off = road.hw + lot.set + lot.d / 2 + (road.kind === 'highway' ? 12 : 0);
    const ok = p.lift < 1 && tryAdd({ x: p.x + nx * off, z: p.z + nz * off, w: lot.w, d: lot.d, h: lot.h, yaw: Math.atan2(-nx, -nz), kind: lot.kind }, 3.2);
    s += ok ? lot.w + lot.gapAfter : 7;
  }
}
// Second row: fill the empty middles so no block reads as a hollow shell
for (let i = 0; i < 2600; i++) {
  const x = (R() - 0.5) * 1340, z = (R() - 0.5) * 1240, k = districtAt(x, z);
  if (k === 'highway' && R() < 0.7) continue;
  const lot = LOTS[k](), near = roadsNear(x, z)[0];
  tryAdd({ x, z, w: lot.w, d: lot.d, h: lot.h * (k === 'camden' ? 0.8 : 1), yaw: near ? Math.atan2(near.tz, -near.tx) : Math.round(R() * 4) * Math.PI / 2, kind: lot.kind }, 7);
}

// Containers and smokestacks in the industrial yards
for (let i = 0; i < 420; i++) tryAdd({ x: 275 + R() * 310, z: -240 + R() * 470, w: 2.5, d: 9, h: R() < 0.5 ? 2.6 : 5.2, yaw: R() < 0.5 ? 0 : Math.PI / 2, kind: 'crate' }, 4);
for (let i = 0, n = 0; i < 400 && n < 9; i++) n += tryAdd({ x: 275 + R() * 310, z: -240 + R() * 470, w: 3.4, d: 3.4, h: 34 + R() * 16, yaw: 0.6, kind: 'stack' }, 6);

// ---------- street furniture ----------
export const trees = [], lamps = [], boards = [];
const clear = (x, z, r) => !solids.some((b) => Math.abs(b.x - x) < 60 && Math.abs(b.z - z) < 60 && overlaps({ x, z, w: r * 2, d: r * 2, yaw: 0 }, b, 0));
const openSpot = (x, z, r) => clear(x, z, r) && waterMask(x, z) < 0.02 && !PLACES.some((p) => Math.hypot(p.x - x, p.z - z) < 15);
for (const road of roads) for (let s = 60, side = 1; s < road.samples.at(-1).s; s += 90) { // roadside posters
  const p = road.samples[road.samples.findIndex((q) => q.s >= s)], off = road.hw + 9, x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
  if (p.lift > 0.2 || boards.some((b) => Math.hypot(b.x - x, b.z - z) < 210) || kerbGap(x, z) < 7 || !openSpot(x, z, 6)) continue;
  const b = { x, z, y: land(x, z), yaw: Math.atan2(p.tz * side - p.tx * 1.2, -p.tx * side - p.tz * 1.2) };
  boards.push(b); addSolid({ ...b, w: 9, d: 0.8, h: 12, kind: 'none' });
  side = -side;
}
for (const road of roads) {
  if (road.kind === 'alley') continue;
  const step = road.kind === 'highway' ? 44 : 34;
  let n = 0;
  for (let s = 18; s < road.samples.at(-1).s - 12; s += step / 2, n++) {
    const p = road.samples[road.samples.findIndex((q) => q.s >= s)], side = n % 2 ? 1 : -1;
    if (p.tunnel) continue;
    const at = (off) => [p.x - p.tz * side * off, p.z + p.tx * side * off];
    const [lx, lz] = at(road.hw + (p.lift > RAIL_LIFT ? -0.1 : 1.6));
    if (!joins(road, lx, lz, p.y) && (p.lift > RAIL_LIFT || openSpot(lx, lz, 0.4))) lamps.push({ x: lx, z: lz, y: p.lift > RAIL_LIFT ? p.y : land(lx, lz), yaw: Math.atan2(p.tz * side, -p.tx * side), solid: p.lift > RAIL_LIFT });
    const d = districtAt(p.x, p.z);
    if (p.lift < 0.3 && d !== 'industrial') for (const o of d === 'rosewood' ? [5, 13] : [4.4]) {
      if (R() < (d === 'rosewood' ? 0.15 : 0.4)) continue;
      const [tx, tz] = at(-(road.hw + o)), size = 0.8 + R() * 0.55;
      if (kerbGap(tx, tz) > 3 && openSpot(tx, tz, 1.2)) trees.push({ x: tx, z: tz, y: land(tx, tz), size, palm: d === 'camden', seed: R() });
    }
  }
}
for (let i = 0; i < 1500; i++) { // woods on the hills and verges
  const x = (R() - 0.5) * 1700, z = -850 + R() * 1420, d = districtAt(x, z), far = Math.max(Math.abs(x), -z) > 640;
  if (!far && (d === 'downtown' || d === 'industrial')) continue;
  if (kerbGap(x, z) > 6 && openSpot(x, z, 1.5)) trees.push({ x, z, y: land(x, z), size: 0.9 + R() * 0.8, palm: d === 'camden' && !far, seed: R() });
}
for (let i = 0; i < 16; i++) { // Central Plaza ring
  const a = (i / 16) * Math.PI * 2;
  trees.push({ x: PLAZA.x + Math.cos(a) * 36, z: PLAZA.z + Math.sin(a) * 28, y: 0, size: 0.9, palm: false, seed: R() });
}
for (const t of trees) insert(solidMap, { x: t.x, z: t.z, w: 0.7, d: 0.7, h: 6, yaw: 0, y: t.y, kind: 'tree' }, t.x - 3, t.x + 3, t.z - 3, t.z + 3);
const fountain = { x: PLAZA.x, z: PLAZA.z, w: 15, d: 15, h: 3, yaw: Math.PI / 4, y: 0, kind: 'none' };
addSolid(fountain);

// Signals: where four city roads meet. Phase: which axis has green.
export const signals = Object.keys(NODES).filter((k) => k[0] === 'g' && adj[k].length >= 4);
export const greenNS = (time) => time % 18 < 9;
export const amber = (time) => time % 9 > 7.4;
