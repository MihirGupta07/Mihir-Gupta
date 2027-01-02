// The city as data: roads, terrain, buildings and places. No rendering and no DOM, so Node can test it.
// Metres. x = east, z = south, y = up. Everything here is original geometry.
import { CatmullRomCurve3, Vector3 } from 'three';

export const HALF = 740; // playable half-extent
export const WATER_Y = -2.2;
export const ROAD_Y = 0.12; // tarmac sits just above the terrain
export const RAIL_LIFT = 0.45; // raised higher than this, a road has walls

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hypot = (a, b) => Math.sqrt(a * a + b * b); // Math.hypot is many times slower, and laying out the city asks a million times
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- terrain ----------
// base(): the land roads are laid on. land(): the same with the sea and the bay cut out.
export function base(x, z) {
  const west = smooth(-250, -440, x) * (1 - smooth(180, 380, z));
  const north = smooth(-400, -640, z) * 7;
  const hills = 11 * west * (0.5 + 0.5 * Math.sin(x * 0.012 + 1) * Math.cos(z * 0.011));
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
  const hits = roadsNear(x, z, true).sort((a, b) => b.dist - b.road.hw - a.dist + a.road.hw); // the closest road has the last word
  for (const h of hits) if (h.lift < 0.5) y += (h.y - h.lift - ROAD_Y - 0.12 - y) * (1 - smooth(h.road.hw + 2, h.road.hw + 13, h.dist));
  return y;
}

// ---------- road network ----------
// node: [x, z, lift]; lift = height above the land (bridges, flyovers)
const NODES = {
  // Interstate 07: only ever joined by ramps or raised junctions
  r1: [0, -560, 9], x0: [285, -538, 7.5], e1: [618, -150, 7.5], e2: [618, 150, 7.5], r6: [400, 490, 5.6], r8: [-400, 490, 5.6], r9: [-585, 290, 6], w1: [-618, 130, 2.5],
  hA: [-150, -380, 0], hB: [150, -380, 0],
  // Rosewood
  rA: [-400, -60, 0], rC: [-400, 160, 0], rD: [-285, -207, 0], rE: [-272, -9, 0], rS: [-300, 189, 0], rW: [-436, 92, 0], mJ: [-308, 115, 0], hW: [-468, -320, 0], wR: [-530, -44, 0],
  // Camden Beach
  cA: [-240, 400, 0], cC: [240, 400, 0], cG: [280, 409, 0], dN: [-352, 250, 0], dK: [326, 326, 0], pS: [-140, 288, 0], mS: [140, 288, 0], hS: [5, 268, 0],
  // Industrial
  iA: [400, 0, 0], iB: [400, -200, 0], iC: [400, 220, 0], iD: [510, -100, 0], iE: [510, 110, 0], iF: [510, 0, 0], sM: [540, -280, 0], eR: [560, 2, 0], oE: [700, 6, 0], oS: [672, 262, 0],
  // Downtown: g<column><row>, close to a grid but never on one
  g00: [-228, -198, 0], g10: [-112, -186, 0], g20: [0, -195, 0], g30: [110, -200, 0], g40: [222, -182, 0],
  g01: [-205, -98, 0], g11: [-105, -90, 0], g21: [0, -90, 0], g31: [112, -92, 0], g41: [208, -72, 0],
  g02: [-215, 0, 0], g12: [-105, 0, 0], g22: [0, 0, 0], g32: [105, 0, 0], g42: [215, 14, 0],
  g03: [-192, 88, 0], g13: [-100, 96, 0], g23: [3, 98, 0], g33: [118, 92, 0], g43: [228, 104, 0],
  g04: [-222, 184, 0], g14: [-120, 194, 0], g24: [0, 195, 0], g34: [125, 202, 0], g44: [200, 192, 0],
  x1: [269, -190, 8.5], fR: [248, 15, 0], aA: [166, -193, 0], aB: [160, -83, 0], aC: [-148, 92, 0], aD: [-168, 190, 0], aS: [2, 67, 0], aT: [113, 62, 0],
  dM: [66, 146, 0], pE: [226, 144, 0], pK: [195, 144.5, 0], pW: [141, 144.5, 0],
};
// A one-way ring. exits: { node name: direction it leaves in }
const RINGS = [];
function ring(name, x, z, r, exits) {
  const list = Object.entries(exits).map(([id, [dx, dz]]) => ({ id, a: Math.atan2(dz, dx) })).sort((p, q) => q.a - p.a), pts = []; // anticlockwise from above, since traffic keeps right
  list.forEach((e, i) => {
    const next = list[(i + 1) % list.length].a - (i + 1 === list.length ? Math.PI * 2 : 0), n = Math.max(1, Math.ceil((e.a - next) / 0.7)), at = (a) => [x + Math.cos(a) * r, z + Math.sin(a) * r, 0];
    NODES[e.id] = at(e.a); pts.push(e.id);
    for (let k = 1; k < n; k++) pts.push(at(e.a + ((next - e.a) * k) / n));
  });
  RINGS.push({ x, z, r });
  return { name, kind: 'ramp', hw: 5.5, closed: true, ring: true, pts };
}

// pts: node ids and free [x, z, lift] control points. Later roads settle onto any raised road they meet.
// median: half-width of a raised strip (boulevards) or a concrete barrier (interstate). rail: guard rail even at ground level.
const ROAD_DEFS = [
  { name: 'Interstate 07', kind: 'highway', hw: 11, median: 0.3, rail: true, closed: true, pts: ['r1', [190, -552, 8.5], 'x0', [380, -510, 3], [455, -462, 0], [525, -395, 1.5], [590, -290, 7.5], 'e1', [625, 0, 7.5], 'e2', [585, 290, 7.5], [500, 410, 7], 'r6', [225, 545, 8], [110, 558, 9], [0, 560, 10], [-110, 558, 9], [-225, 545, 8], 'r8', 'r9', 'w1', [-625, 0, 0], [-622, -150, 0], [-570, -320, 0], [-490, -430, 0], [-380, -510, 0], [-190, -552, 8]], tunnel: (x, z) => x < -590 && z < -45 && z > -255 },
  { name: 'Crosstown Expressway', kind: 'avenue', hw: 7.5, rail: true, pts: ['x0', [279, -440, 8.5], [272, -300, 8.5], 'x1', [267, 40, 8.5], [270, 170, 8.5], [288, 262, 4.6], 'dK'] },
  { name: 'Skyway', kind: 'avenue', hw: 7, pts: ['r1', [0, -470, 8.8], [0, -386, 7.4], [0, -300, 3.6], [0, -238, 0], 'g20'] },
  // downtown
  { name: 'Central Boulevard', kind: 'boulevard', hw: 9.5, median: 1.3, pts: ['g20', 'g21', 'g22', 'aS', 'g23', 'g24'] },
  { name: 'Harbour Boulevard', kind: 'boulevard', hw: 9.5, median: 1.3, pts: ['g24', 'hS', 'bN'] },
  { name: 'Main Street', kind: 'avenue', hw: 7.5, pts: ['g02', 'g12', 'g22', 'g32', 'g42'] },
  { name: 'Commerce Avenue', kind: 'avenue', hw: 7.5, pts: ['g24', 'dM', 'g33', [170, 54, 0], 'g42'] },
  { name: 'West Avenue', kind: 'street', hw: 6.5, pts: ['g00', 'g01', 'g02', 'g03', 'g04'] },
  { name: 'Plaza Avenue', kind: 'street', hw: 6.5, pts: ['g10', 'g11', 'g12', 'g13', 'g14'] },
  { name: 'Mercer Avenue', kind: 'street', hw: 5.6, pts: ['g31', 'g32', 'aT', 'g33'] },
  { name: 'East Avenue', kind: 'street', hw: 6.5, pts: ['g40', 'g41', 'g42', 'g43', 'pE', 'g44'] },
  { name: '1st Street', kind: 'street', hw: 6.5, pts: ['g00', 'g10', 'g20', 'g30', 'aA', 'g40'] },
  { name: '2nd Street', kind: 'street', hw: 6.5, pts: ['g01', 'g11', 'g21', 'g31', 'aB', 'g41'] },
  { name: '4th Street', kind: 'street', hw: 5.6, pts: ['g03', 'aC', 'g13', 'g23', 'g33'] },
  { name: '5th Street', kind: 'street', hw: 6.5, pts: ['g04', 'aD', 'g14', 'g24', 'g34', 'g44'] },
  { name: 'Print Lane', kind: 'alley', hw: 3.6, pts: ['aA', [159, -140, 0], 'aB'] },
  { name: 'Chandler Alley', kind: 'alley', hw: 3.6, pts: ['aC', [-154, 140, 0], 'aD'] },
  { name: 'Tower Service Road', kind: 'alley', hw: 4, pts: ['aS', [56, 69, 0], 'aT'] },
  { name: 'Garage Lane', kind: 'alley', hw: 4, pts: ['pE', 'pK'] },
  { name: 'Garage Row', kind: 'alley', hw: 4, pts: ['pW', [106, 146, 0], 'dM'] },
  // Rosewood
  ring('College Circle', -400, -260, 24, { qE: [115, -85], qS: [100, 55], qW: [-90, -65], qD: [-48, 100] }),
  { name: 'Rosewood Drive', kind: 'avenue', hw: 7.5, pts: ['g02', 'rE', [-335, -30, 0], 'rA', [-470, -46, 0], 'wR'] },
  { name: 'Hillcrest', kind: 'street', hw: 6, pts: ['g00', 'rD', 'qS'] },
  { name: 'Hillcrest West', kind: 'street', hw: 6, pts: ['qW', 'hW'] },
  { name: 'Lookout Road', kind: 'street', hw: 6, pts: ['wR', [-574, -28, 2.8], [-625, 2, 7.2], [-675, 6, 6], [-704, -40, 2.6], [-710, -110, 0], [-706, -200, 0], [-682, -274, 3.4], [-632, -318, 6.3], [-572, -331, 6], [-522, -328, 2.8], 'hW'], tunnel: (x, z) => x < -690 && z < -88 && z > -188 },
  { name: 'Campus Way', kind: 'street', hw: 6, pts: ['qD', [-448, -160, 0], 'rA', [-442, 50, 0], 'rW', 'rC', [-490, 240, 0], [-540, 267, 3.6], 'r9'] },
  { name: 'Rosewood South', kind: 'street', hw: 6, pts: ['g04', 'rS', 'rC'] },
  { name: 'Birch Lane', kind: 'residential', hw: 5, pts: ['rD', [-268, -115, 0], 'rE'] },
  { name: 'Maple Lane', kind: 'residential', hw: 5, pts: ['rE', [-284, 58, 0], 'mJ', 'rS'] },
  { name: 'Elm Court', kind: 'residential', hw: 5, pts: ['mJ', [-352, 92, 0], [-396, 102, 0], 'rW'] },
  // the north side
  { name: 'Exit Road', kind: 'avenue', hw: 7, pts: ['qE', [-285, -345, 0], 'hA', [0, -386, 0], 'hB', [285, -340, 0], 'iB'] },
  { name: 'North Link', kind: 'street', hw: 6, pts: ['hA', [-128, -285, 0], 'g10'] },
  { name: 'Union Link', kind: 'street', hw: 6, pts: ['hB', [128, -285, 0], 'g30'] },
  // Camden Beach
  ring('Bayside Circle', 0, 338, 22, { bN: [0, -1], bW: [-1, 0.12], bE: [1, 0.12] }),
  { name: 'Beach Boulevard', kind: 'avenue', hw: 7.5, pts: ['r8', [-376, 467, 3.9], [-352, 444, 0.9], [-338, 430, 0], 'cA', [-125, 358, 0], 'bW'] },
  { name: 'Beach Boulevard', kind: 'avenue', hw: 7.5, pts: ['bE', [125, 358, 0], 'cC', 'cG', [338, 430, 0], [352, 444, 0.9], [376, 467, 3.9], 'r6'] },
  { name: 'Pier Street', kind: 'street', hw: 6, pts: ['g14', 'pS', [-215, 320, 0], 'cA'] },
  { name: 'Marina Street', kind: 'street', hw: 6, pts: ['g34', 'mS', [215, 320, 0], 'cC'] },
  { name: 'Cannery Row', kind: 'residential', hw: 5, pts: ['pS', [-70, 294, 0], 'hS', [70, 294, 0], 'mS'] },
  { name: 'Dune Road', kind: 'street', hw: 6, pts: ['cA', [-318, 292, 0], 'dN', 'rC'] },
  { name: 'Shoreline Drive', kind: 'street', hw: 6, pts: ['cA', [-230, 455, 0], [-236, 520, 0], [-276, 580, 0], [-350, 572, 0], [-440, 536, 0], [-520, 470, 0], [-535, 400, 0], [-470, 318, 0], 'dN'] },
  // docks and the industrial side
  { name: 'Dockside', kind: 'industrial', hw: 6.5, pts: ['cC', 'dK', 'iC'] },
  { name: 'Quay Road', kind: 'industrial', hw: 6.5, pts: ['cG', [262, 455, 0], [262, 520, 0], [292, 578, 0], [380, 580, 0], [480, 545, 0], [575, 455, 0], [640, 350, 0], 'oS'] },
  { name: 'Quarry Road', kind: 'industrial', hw: 6.5, pts: ['iB', [485, -258, 0], 'sM', [598, -302, 0], [658, -270, 0], [694, -190, 0], [703, -90, 0], 'oE', [702, 110, 0], [698, 195, 0], 'oS', [600, 298, 0], [485, 275, 0], 'iC'] },
  { name: 'Foundry Road', kind: 'avenue', hw: 7.5, pts: ['g42', 'fR', [300, 10, 0], 'iA', 'iF', 'eR', [625, 4, 0], 'oE'] },
  { name: 'Smelter Street', kind: 'industrial', hw: 7, pts: ['iB', [388, -100, 0], 'iA', [412, 110, 0], 'iC'] },
  { name: 'Freight Loop', kind: 'industrial', hw: 6, pts: ['iB', [480, -170, 0], 'iD', 'iF', 'iE', [475, 185, 0], 'iC'] },
  { name: 'Union Spur', kind: 'street', hw: 6, pts: ['g40', [300, -192, 0], 'iB'] },
  { name: 'Harbour Link', kind: 'street', hw: 6, pts: ['g44', [268, 216, 0], [335, 236, 0], 'iC'] },
  { name: 'Back Alley', kind: 'alley', hw: 4, pts: ['iD', [545, -122, 0], [563, -168, 0], [564, -225, 0], 'sM'] },
  // ramps last, so they settle onto the roads at both ends
  { name: 'Foundry Ramp North', kind: 'ramp', hw: 4.6, pts: ['e1', [605, -100, 7.5], [582, -46, 2.9], 'eR'] },
  { name: 'Foundry Ramp South', kind: 'ramp', hw: 4.6, pts: ['e2', [605, 104, 7.5], [582, 50, 2.9], 'eR'] },
  { name: 'Main Street Ramp', kind: 'ramp', hw: 4.6, pts: ['x1', [262, -148, 8.5], [249, -100, 6.2], [247, -45, 2.6], 'fR'] },
  { name: 'Rosewood Ramp', kind: 'ramp', hw: 4.6, pts: ['w1', [-606, 78, 2], [-576, 18, 0.6], 'wR'] },
];
export { NODES, RINGS };
// The freight line: a viaduct over the industrial district, level crossings by the docks, and a coal pier at the end
const RAIL_DEF = { name: 'Freight line', kind: 'rail', hw: 2.6, pts: [[474, -790, 0], [466, -640, 4], [458, -530, 8], [455, -400, 8], [455, -200, 8], [455, 0, 8], [455, 200, 8], [455, 268, 8], [455, 410, 0], [455, 520, 0], [455, 572, 0], [457, 618, 1.6], [462, 715, 4.5]] };

export const roads = []; // { name, kind, hw, closed, samples: [{x,y,z,lift,tx,tz,s,tunnel,walk,med}] }
export const edges = []; // { id, a, b, road, i0, i1, len }  between neighbouring nodes
export const adj = Object.fromEntries(Object.keys(NODES).map((k) => [k, []]));

// The ground roads are laid on: base(), levelled off around every junction so that roads meet flat
const pads = [...RINGS.map((o) => ({ ...o, r: o.r + 8 })), ...Object.entries(NODES).filter(([id, n]) => n[2] < 0.4 && !/^[qb][A-Z]$/.test(id)).map(([, [x, z]]) => ({ x, z, r: 9 }))].map((o) => ({ ...o, y: base(o.x, o.z) }));
function graded(x, z) {
  let sum = 0, y = 0, most = 0;
  for (const o of pads) { const w = 1 - smooth(o.r, o.r + 55, hypot(x - o.x, z - o.z)); if (w > 0) { const k = w / (1.0001 - w); sum += k; y += k * o.y; most = Math.max(most, w); } }
  const b = base(x, z);
  return sum ? b + (y / sum - b) * most : b;
}

// Height of the nearest road already laid here at about this level, and how firmly to hold onto it (1 while the surfaces overlap)
function host(x, z, lift, hw, tx, tz) {
  let best = null, least = 16;
  for (const r of roads) for (let i = 0; i + 1 < r.samples.length; i++) {
    const A = r.samples[i], B = r.samples[i + 1];
    if (Math.abs(A.x - x) > 40 || Math.abs(A.z - z) > 40) continue;
    const dx = B.x - A.x, dz = B.z - A.z, t = clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const gap = Math.hypot(x - A.x - dx * t, z - A.z - dz * t) - r.hw - hw * Math.abs(tx * dx + tz * dz) / (Math.hypot(dx, dz) || 1), up = A.lift + (B.lift - A.lift) * t;
    if (gap < least && Math.abs(up - lift) < 3) { least = gap; best = { y: A.y + (B.y - A.y) * t, up, k: (1 - smooth(0, 16, gap)) * (1 - smooth(1, 3, Math.abs(up - lift))) }; }
  }
  return best;
}
function trace(def) {
  const ctrl = def.pts.map((p) => (typeof p === 'string' ? NODES[p] : p));
  const curve = new CatmullRomCurve3(ctrl.map(([x, z, l]) => new Vector3(x, l, z)), !!def.closed, 'centripetal');
  const spans = def.closed ? ctrl.length : ctrl.length - 1;
  const samples = [], nodeAt = [];
  for (let i = 0; i <= spans; i++) {
    const p = def.pts[i % def.pts.length];
    if (typeof p === 'string') nodeAt.push([p, samples.length]);
    if (i === spans) { samples.push(curve.getPoint(1)); break; }
    const a = ctrl[i], b = ctrl[(i + 1) % ctrl.length];
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (def.ring ? 3 : 6)));
    for (let k = 0; k < n; k++) samples.push(curve.getPoint((i + k / n) / spans));
  }
  let s = 0;
  const out = samples.map((p, i) => {
    const last = samples.length - 1;
    const prev = samples[i ? i - 1 : def.closed ? last - 1 : 0], next = samples[i < last ? i + 1 : def.closed ? 1 : last];
    const tx = next.x - prev.x, tz = next.z - prev.z, l = Math.hypot(tx, tz) || 1;
    if (i) s += Math.hypot(p.x - samples[i - 1].x, p.z - samples[i - 1].z);
    const floor = graded(p.x, p.z); let lift = Math.max(0, p.y), y = floor + lift + ROAD_Y;
    const on = def.kind !== 'rail' && !def.closed && host(p.x, p.z, lift, def.hw, tx / l, tz / l);
    if (on) { y += (on.y - y) * on.k; if (on.up > 0.4 || lift > 0.4) lift = Math.max(0, y - floor - ROAD_Y); }
    return { x: p.x, z: p.z, lift, y, tx: tx / l, tz: tz / l, s, tunnel: !!def.tunnel?.(p.x, p.z), walk: 0, med: false };
  });
  return { name: def.name, kind: def.kind, hw: def.hw, closed: !!def.closed, ring: !!def.ring, rail: !!def.rail, median: def.median ?? 0, samples: out, nodeAt };
}
for (const def of ROAD_DEFS) {
  const id = roads.length, { nodeAt, ...road } = trace(def), out = road.samples;
  roads.push({ id, ...road });
  for (let k = 0; k + 1 < nodeAt.length; k++) {
    const [a, i0] = nodeAt[k], [b, i1] = nodeAt[k + 1];
    const e = { id: edges.length, a, b, road: id, i0, i1, len: out[i1].s - out[i0].s };
    edges.push(e); adj[a].push(e); adj[b].push(e);
  }
}
export const railway = { id: -1, ...trace(RAIL_DEF) };
// How wide the pavement is, and where the central strip runs. It opens up around every junction.
for (const r of roads) {
  const stops = edges.filter((e) => e.road === r.id).flatMap((e) => [[e.a, e.i0], [e.b, e.i1]]).filter(([n]) => adj[n].length > 2 || r.closed).map(([, i]) => r.samples[i].s), total = r.samples.at(-1).s;
  for (const p of r.samples) {
    const d = districtAt(p.x, p.z), plain = p.lift > RAIL_LIFT || p.tunnel || ['highway', 'alley', 'industrial'].includes(r.kind);
    p.walk = plain ? 0 : r.ring ? 2.8 : r.kind === 'ramp' ? 0 : d === 'downtown' ? 4.8 : d === 'camden' ? 3.6 : d === 'rosewood' || r.kind === 'street' ? 2.8 : 0;
    const clearOf = r.kind === 'highway' ? 42 : 21;
    p.med = r.median > 0 && !stops.some((q) => { const g = Math.abs(q - p.s); return Math.min(g, r.closed ? total - g : g) < clearOf; });
  }
}
const oneWay = (e) => roads[e.road].ring;
export const canEnter = (e, from) => !oneWay(e) || e.a === from;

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
for (const r of [...roads, railway]) for (let i = 0; i + 1 < r.samples.length; i++) {
  const A = r.samples[i], B = r.samples[i + 1], m = r.hw + 14;
  insert(pieceMap, { r, i }, Math.min(A.x, B.x) - m, Math.max(A.x, B.x) + m, Math.min(A.z, B.z) - m, Math.max(A.z, B.z) + m);
}

// Closest point on every road near (x, z): [{ road, i, lat (signed, + = right), dist, y, lift, tunnel, walk, med, end }]
export function roadsNear(x, z, rails = false) {
  const list = pieceMap.get(key(x, z));
  const best = [];
  if (!list) return best;
  for (const { r, i } of list) {
    if (r === railway && !rails) continue;
    const A = r.samples[i], B = r.samples[i + 1];
    const dx = B.x - A.x, dz = B.z - A.z;
    const raw = ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1), t = clamp(raw, 0, 1);
    const px = x - A.x - dx * t, pz = z - A.z - dz * t, near = px * px + pz * pz;
    let h; for (let n = 0; n < best.length; n++) if (best[n].road === r) { h = best[n]; break; }
    if (h && near > h.dist * h.dist * 1.000001) continue; // plainly further: no need to ask how far
    const dist = Math.hypot(px, pz);
    if (h && h.dist <= dist) continue;
    if (!h) best.push(h = { road: r, i, dist, lat: 0, tx: 0, tz: 0, y: 0, lift: 0, tunnel: false, walk: 0, med: false, end: false });
    const tx = A.tx + (B.tx - A.tx) * t, tz = A.tz + (B.tz - A.tz) * t;
    h.i = i; h.dist = dist; h.lat = Math.sign(px * -tz + pz * tx) * dist; h.tx = tx; h.tz = tz;
    h.y = A.y + (B.y - A.y) * t; h.lift = A.lift + (B.lift - A.lift) * t; h.tunnel = A.tunnel && B.tunnel;
    h.walk = A.walk + (B.walk - A.walk) * t; h.med = A.med && B.med;
    h.end = !r.closed && ((i === 0 && raw < 0) || (i === r.samples.length - 2 && raw > 1));
  }
  return best;
}

// ---------- kerbs and pavements ----------
// Distance outside the carriageway, with every road and driveway melted together so corners come out rounded.
// y picks the level to look at; without it, ground level.
export const KERB = 0.14;
export const drives = [], driveMap = new Map();
const melt = (a, b, k) => (k > 0.05 ? Math.min(a, b) - Math.max(k - Math.abs(a - b), 0) ** 2 / (4 * k) : Math.min(a, b));
export function paving(x, z, y, hits = roadsNear(x, z)) {
  const p = { f: Infinity, gap: Infinity, near: null, next: Infinity };
  const here = (h) => (y === undefined ? h.lift <= RAIL_LIFT && !h.tunnel : Math.abs(h.y - y) <= 1.2);
  let through = Infinity; for (const h of hits) if (!h.end && here(h)) through = Math.min(through, h.dist - h.road.hw);
  for (const h of hits) {
    const gap = h.dist - h.road.hw;
    if (!here(h) || (h.end && through < gap + 4)) continue; // a road that stops at another does not bulge out of its far side
    p.f = p.near ? melt(p.f, gap, 8 * Math.abs(h.tx * p.near.tz - h.tz * p.near.tx)) : gap;
    if (gap < p.gap) { p.next = p.gap; p.gap = gap; p.near = h; } else p.next = Math.min(p.next, gap);
  }
  if (p.near) for (const d of driveMap.get(key(x, z)) ?? []) {
    const ax = x - d.x, az = z - d.z, along = ax * d.ux + az * d.uz, across = Math.abs(-ax * d.uz + az * d.ux);
    p.f = melt(p.f, Math.max(across - d.half, along - d.len, -along), 3);
  }
  return p;
}
// Height of the ground beside a road: fillet, driveway, pavement, or the bank falling away from it, exactly as roads.js draws it
export const BANK = [1.6, 0.42], SHOULDER = [1.8, 0.3]; // metres out, metres down: past a pavement, and along a road without one
function beside(p, land) {
  const { near: h, f, gap } = p, out = gap - h.walk;
  const top = h.y + (h.walk > 0 ? KERB * smooth(0, 0.9, f) * smooth(0, 1, h.walk) : 0);
  const [wide, drop] = h.walk > 0.5 ? BANK : SHOULDER;
  return out <= 0 ? top : out < wide ? Math.max(land, top - (drop * out) / wide) : land;
}

// ---------- car parks: flat and sloping plates you can drive on ----------
export const decks = [];
const deckMap = new Map();
export function onDeck(d, x, z) { // height there, or null
  const c = Math.cos(d.yaw), s = Math.sin(d.yaw), px = x - d.x, pz = z - d.z, u = (px * c - pz * s) / d.w + 0.5, v = (px * s + pz * c) / d.d + 0.5;
  return u < 0 || u > 1 || v < 0 || v > 1 ? null : d.y0 + (d.y1 - d.y0) * u;
}

// Underside of the lowest plate above height y
export function ceiling(x, z, y) {
  let c = Infinity; for (const d of deckMap.get(key(x, z)) ?? []) { const h = onDeck(d, x, z); if (h !== null && h - 0.35 > y) c = Math.min(c, h - 0.35); }
  return c;
}

// Surface under a wheel that is currently at height yRef.
const g = { y: 0, road: null, paved: false };
export function ground(x, z, yRef) {
  const hits = roadsNear(x, z), low = land(x, z), p = paving(x, z, undefined, hits);
  g.y = low; g.road = null; g.paved = false;
  if (p.near && p.gap > 0 && p.near.y < yRef + 1.2) g.y = Math.max(low, beside(p, low));
  for (const h of hits) {
    if (h.dist < h.road.hw + 5 && h.lift < 0.4) g.paved = true;
    if (h.dist > h.road.hw || h.y > yRef + 1.2 || h.y < g.y - 0.4) continue;
    const strip = h.med && h.road.median > 1 ? KERB * smooth(0, 0.6, h.road.median - h.dist) : 0;
    g.y = Math.max(g.y, h.y + strip); g.road = h.road; g.paved = true;
  }
  for (const d of deckMap.get(key(x, z)) ?? []) {
    const y = onDeck(d, x, z);
    if (y === null || y > yRef + 1.2 || y < g.y - 0.4) continue;
    g.y = Math.max(g.y, y); g.paved = true;
  }
  return g;
}

const walled = (h) => h.tunnel || h.road.rail || Math.max(h.road.samples[h.i].lift, h.road.samples[h.i + 1].lift) > RAIL_LIFT; // from the first stretch that rises, as it is drawn
// Is the edge of road `r` at this point open because another road joins there?
export function joins(r, x, z, y) {
  return roadsNear(x, z).some((h) => h.road !== r && h.dist < h.road.hw + 1.5 && Math.abs(h.y - y) < 1.6);
}
// Guard rails, tunnel walls and embankments. Calls hit(nx, nz, depth) for each one touched by a circle.
export function walls(x, z, y, radius, hit) {
  for (const h of roadsNear(x, z, true)) {
    if (h.med && h.road.median < 1 && h.dist < h.road.median + radius && Math.abs(y - h.y) < 1.2) { const s = Math.sign(h.lat) || 1; hit(-h.tz * s, h.tx * s, h.road.median + radius - h.dist); }
    if (!walled(h) || h.end) continue;
    const { hw } = h.road, thick = h.tunnel ? 8 : 0.6, lat = Math.abs(h.lat), sg = Math.sign(h.lat) || 1;
    const nx = -h.tz * sg, nz = h.tx * sg;
    if (lat < hw + thick / 2 && y > h.y - 1 && y < h.y + 3.8) { // not a bridge passing over this road
      const d = lat - (hw - 0.4 - radius);
      if (d > 0 && !joins(h.road, x + nx * (hw - lat), z + nz * (hw - lat), h.y)) hit(-nx, -nz, d);
    } else if (y > h.y - 3.8 && y < h.y + 2) {
      const d = hw + thick + radius - lat;
      if (d > 0 && (y < h.y - 0.9 || !joins(h.road, x + nx * (hw - lat), z + nz * (hw - lat), h.y))) hit(nx, nz, d); // from well below, the side of the road is a wall even where another road joins it on top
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
  const slice = (e, i, j) => { const r = roads[e.road], S = r.samples, o = [], d = i <= j ? 1 : -1, off = r.median ? r.hw * 0.45 * d : 0; for (let k = i; d > 0 ? k <= j : k >= j; k += d) o.push(off ? { x: S[k].x - S[k].tz * off, z: S[k].z + S[k].tx * off } : S[k]); return o; }; // keep right of a central strip
  if (A.edge === B.edge) return slice(A.edge, A.i, B.i);
  const dist = { [A.edge.a]: A.d, [A.edge.b]: A.edge.len - A.d }, from = {}, done = new Set();
  for (;;) {
    let n = null;
    for (const k in dist) if (!done.has(k) && (n === null || dist[k] < dist[n])) n = k;
    if (n === null) break;
    done.add(n);
    for (const e of adj[n]) {
      if (!canEnter(e, n)) continue;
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

// Streets with cars parked along both kerbs: two-lane ones, and the avenues people shop on. Traffic leaves PARK metres for them.
export const PARK = 2.1;
export const kerbside = (e) => { const r = roads[e.road], m = r.samples[(e.i0 + e.i1) >> 1]; return (r.kind === 'street' && r.hw >= 5.9) || (r.kind === 'avenue' && r.hw >= 7.5 && m.lift < 0.2 && ['downtown', 'camden'].includes(districtAt(m.x, m.z))); };

// ---------- places ----------
// at: the point on the road it belongs to, then which way the building lies. Fixed spots, so the network can change around them.
const PLACE_DEFS = [
  { id: 'safehouse', name: 'Mihir Tower', type: 'profile', at: [52.5, 0, 0, 1], size: [34, 30, 128], look: 'tower' },
  { id: 'records', name: 'Rap Sheet Records', type: 'rapsheet', at: [-52.5, -90, 0, -1], size: [44, 24, 17], look: 'police' },
  { id: 'luce', name: 'Luce HQ', type: 'project', at: [-338.9, 430.6, 1, 1], size: [32, 26, 40], look: 'hq' },
  { id: 'vows', name: 'Vows Studio', type: 'project', at: [-142.2, 362.9, 0, 1], size: [30, 22, 13], look: 'studio' },
  { id: 'calo', name: 'Calo Labs', type: 'project', at: [151.6, 366.1, 0, 1], size: [32, 24, 18], look: 'lab' },
  { id: 'geohide', name: 'GeoHide Arena', type: 'project', at: [338.9, 430.6, -1, 1], size: [46, 42, 19], look: 'arena' },
  { id: 'ivory', name: 'Ivory', type: 'career', at: [-330.6, -28.7, 0, -1], size: [36, 24, 24], look: 'office' },
  { id: 'almond', name: 'Almond', type: 'career', at: [-448, -159.8, -1, 0], size: [30, 22, 18], look: 'office' },
  { id: 'byjus', name: 'BYJU’S', type: 'career', at: [-440.7, 38.5, 1, 0], size: [34, 22, 20], look: 'office' },
  { id: 'university', name: 'Rosewood University', type: 'education', at: [-328.3, -218.1, 0, 1], size: [52, 24, 17], look: 'campus' },
  { id: 'workshop', name: 'Engineering Workshop', type: 'skills', at: [411.5, 92.9, -1, 0], size: [42, 28, 12], look: 'garage' },
  { id: 'resume', name: 'Resume Billboard', type: 'resume', at: [-227.9, -365.2, 0, 1], size: [20, 2, 16], look: 'billboard' },
  { id: 'contact', name: 'Contact Exit', type: 'contact', at: [244.9, -359.6, 0, 1], size: [20, 2, 16], look: 'billboard' },
  { id: 'secret', name: 'The Lock-up', type: 'secret', at: [557.4, -150.6, -1, 0], size: [18, 14, 8], look: 'garage', hidden: true },
];
export const DISCOVER_R = 34, INTERACT_R = 14;
export const PLACES = PLACE_DEFS.map((p) => {
  const [ax, az, dx, dz] = p.at, near = roadsNear(ax, az).filter((h) => h.lift < 0.4).reduce((m, h) => (h.dist < m.dist ? h : m)), { hw } = near.road, [w, d, h] = p.size;
  const k = Math.sign(-near.tz * dx + near.tx * dz), l = Math.hypot(near.tx, near.tz), nx = (-near.tz * k) / l, nz = (near.tx * k) / l; // away from the road
  const S = near.road.samples, A = S[near.i], B = S[near.i + 1], t = clamp(((ax - A.x) * (B.x - A.x) + (az - A.z) * (B.z - A.z)) / ((B.x - A.x) ** 2 + (B.z - A.z) ** 2), 0, 1), q = { x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t };
  const apron = p.look === 'billboard' ? 4 : 13, bx = q.x + nx * (hw + 4 + apron + d / 2), bz = q.z + nz * (hw + 4 + apron + d / 2);
  const x = q.x + nx * (hw + 5), z = q.z + nz * (hw + 5), drive = { x: q.x, z: q.z, ux: nx, uz: nz, half: 6.5, len: hw + near.walk + 2 };
  drives.push(drive); insert(driveMap, drive, q.x - 26, q.x + 26, q.z - 26, q.z + 26); // the kerb drops where you pull in
  // yaw turns local +z towards the road
  return { ...p, x, z, y: ground(x, z, 50).y, w, d, h, bx, bz, by: land(bx, bz), yaw: Math.atan2(-nx, -nz), district: districtAt(x, z), roadX: q.x, roadZ: q.z, kerb: hw + near.walk };
});
export const placeById = Object.fromEntries(PLACES.map((p) => [p.id, p]));

// Start parked outside the tower, pointing down Main Street.
export const SPAWN = (() => { const p = placeById.safehouse; return { x: p.x - 4, z: p.z - 8, yaw: Math.PI / 2 }; })();

// ---------- buildings ----------
// { x, z, w, d, h, yaw, y, kind, seed }; w along local x, d along local z, local +z faces the road
// Ordinary buildings are kind 'building' and also have: use (what it is, see scene/buildings.js), fy (ground floor level),
// core (height up to which it fills its whole footprint), hides (height up to which nothing behind it can be seen), yard (metres of forecourt in front)
const SEE_THROUGH = ['parking', 'tanks', 'house', 'gas', 'diner', 'plaza'], EAVES = { shed: 1.4, factory: 3, mill: 1, depot: 1, storage: 0.5 }; // roofs start this far below the top
export const solids = [];
const solidMap = new Map();
function corners(b, m = 0) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), w = b.w / 2 + m, d = b.d / 2 + m;
  return [[w, d], [w, -d], [-w, -d], [-w, d]].map(([x, z]) => [b.x + x * c + z * s, b.z - x * s + z * c]);
}
export const PLAZA = { x: -52.5, z: -45, w: 105, d: 90 };
const reserved = [{ ...PLAZA, x: -53, w: 78, d: 62, yaw: 0 }]; // ground kept clear of buildings
let widest = 0; // from the middle of the largest to its corner
function addSolid(b) {
  const r = Math.hypot(b.w, b.d) / 2 + 3; widest = Math.max(widest, r);
  solids.push(b);
  insert(solidMap, b, b.x - r, b.x + r, b.z - r, b.z + r);
}
export const obstacle = (b) => { const m = Math.hypot(b.w, b.d) / 2 + 3; insert(solidMap, b, b.x - m, b.x + m, b.z - m, b.z + m); }; // solid, but too small to count as a building
export const unhit = (b) => { for (const l of solidMap.values()) if (l.includes(b)) l.splice(l.indexOf(b), 1); };
export const solidsNear = (x, z) => solidMap.get(key(x, z)) ?? [];
// The corners of the two boxes in hand, written over each time: this runs a million times while the city is laid out
const CA = new Float64Array(8), CB = new Float64Array(8);
function fill(C, b, m) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), w = b.w / 2 + m, d = b.d / 2 + m;
  for (let i = 0; i < 4; i++) { const x = i < 2 ? w : -w, z = i % 3 ? -d : d; C[i * 2] = b.x + x * c + z * s; C[i * 2 + 1] = b.z - x * s + z * c; }
}
function apart(ax, az) { // is there a gap between them, looking along this line?
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (let i = 0; i < 8; i += 2) { const p = CA[i] * ax + CA[i + 1] * az, q = CB[i] * ax + CB[i + 1] * az; if (p < a0) a0 = p; if (p > a1) a1 = p; if (q < b0) b0 = q; if (q > b1) b1 = q; }
  return a1 < b0 || b1 < a0;
}
function overlaps(a, b, m) {
  if (hypot(a.x - b.x, a.z - b.z) > (hypot(a.w, a.d) + hypot(b.w, b.d)) / 2 + m) return false;
  fill(CA, a, m / 2); fill(CB, b, m / 2);
  return !(apart(Math.cos(a.yaw), -Math.sin(a.yaw)) || apart(Math.sin(a.yaw), Math.cos(a.yaw)) || apart(Math.cos(b.yaw), -Math.sin(b.yaw)) || apart(Math.sin(b.yaw), Math.cos(b.yaw)));
}
// Distance from the nearest kerb (negative = on a road)
export const kerbGap = (x, z, rails = false) => roadsNear(x, z, rails).reduce((m, h) => Math.min(m, h.dist - h.road.hw - (h.tunnel ? 10 : 0)), 14);
function fits(b, gap) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), nx = Math.ceil(b.w / 7), nz = Math.ceil(b.d / 7);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const lx = (i / nx - 0.5) * b.w, lz = (j / nz - 0.5) * b.d, x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c;
    if (kerbGap(x, z, true) < gap || waterMask(x, z) > 0.02 || Math.max(Math.abs(x), Math.abs(z)) > HALF - 20) return false;
  }
  const m = b.tight ? 1 : 2.5, far = hypot(b.w, b.d) / 2 + widest + m; // most are nowhere near
  for (const o of solids) if (Math.abs(o.x - b.x) < far && Math.abs(o.z - b.z) < far && overlaps(b, o, m)) return false;
  return !reserved.some((o) => overlaps(b, o, 2)) && !PLACES.some((p) => hypot(b.x - p.x, b.z - p.z) < hypot(b.w, b.d) / 2 + 9);
}

for (const p of PLACES) {
  if (p.look === 'billboard') for (const s of [-1, 1]) addSolid({ x: p.bx + Math.cos(p.yaw) * s * 7, z: p.bz - Math.sin(p.yaw) * s * 7, w: 1, d: 1, h: 8, yaw: p.yaw, y: p.by, kind: 'none' });
  else addSolid({ x: p.bx, z: p.bz, w: p.w, d: p.d, h: p.h, yaw: p.yaw, y: p.by, kind: 'place', place: p.id });
}

const R = rng(2005);
const pick = (a) => a[Math.floor(R() * a.length)];
const lowest = (b) => Math.min(...corners(b).map(([x, z]) => land(x, z)), land(b.x, b.z));
export const front = (b, x, out = 0) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), z = b.d / 2 + out; return [b.x + x * c + z * s, b.z - x * s + z * c]; }; // a point on the street side
function tryAdd(b, gap) { // returns the building, or null if there is no room
  if (!fits(b, gap)) return null;
  if (b.yard) { // the lot is paved in front and built on behind
    const l = corners(b).map(([x, z]) => land(x, z)); if (Math.max(...l) - Math.min(...l) > 1.5) return null;
    reserved.push({ x: b.x, z: b.z, w: b.w, d: b.d, yaw: b.yaw });
    b.x -= Math.sin(b.yaw) * b.yard / 2; b.z -= Math.cos(b.yaw) * b.yard / 2; b.d -= b.yard;
  }
  b.y = lowest(b); b.seed ??= R();
  if (b.use === 'tower' || b.use === 'deco') b.h = Math.min(114, b.h + Math.max(0, b.h - 44) * 0.4); // the tall get taller: the centre has to stand up from every side of town
  if (b.kind === 'building') { b.fy = Math.max(b.y, Math.min(b.y + 1.8, Math.max(...[-0.5, 0, 0.5].map((u) => land(...front(b, u * b.w)))))) + 0.12; b.core ??= b.h > 52 ? b.h * (0.45 + b.seed * 0.25) : b.h; b.hides = SEE_THROUGH.includes(b.use) ? 0 : b.core - (EAVES[b.use] ?? 0); }
  addSolid(b); return b;
}

// ---------- supports ----------
// Piers under everything raised. They skip roads and tracks below, looking a little further along for a clear footing.
export const caps = []; // the beams on top: { x, y, z, w, yaw }
for (const r of [...roads, railway]) for (let i = 2; i + 2 < r.samples.length; i += 5) {
  const legs = r.kind === 'highway' ? [-6, 6] : [0], wide = r.kind === 'rail' ? 1.2 : 1.6;
  for (const j of [i, i + 1, i - 1, i + 2]) {
    const p = r.samples[j];
    if (p.lift < 3.2) continue;
    const feet = legs.map((o) => [p.x - p.tz * o, p.z + p.tx * o]);
    if (feet.some(([x, z]) => roadsNear(x, z, true).some((h) => h.road !== r && h.y < p.y - 2 && h.dist < h.road.hw + Math.max(2, h.walk)) || PLACES.some((q) => Math.hypot(q.bx - x, q.bz - z) < 30))) continue;
    const yaw = Math.atan2(p.tx, p.tz);
    for (const [x, z] of feet) { const y = land(x, z) - 1; addSolid({ x, z, w: wide, d: wide, h: p.y - 1.3 - y, y, yaw, kind: 'pier' }); }
    caps.push({ x: p.x, y: p.y - 2.3, z: p.z, w: r.hw * 1.7, yaw });
    break;
  }
}

// ---------- multi-storey car park ----------
// Level plates joined by a stack of ramps along the north side; drive in at the east end, out at the west.
export const GARAGE = { x: 168, z: 140, w: 48, d: 34, levels: 3, rise: 3.5 };
{
  const { x: X, z: Z, w: W, d: D, levels: N, rise: H } = GARAGE, y0 = land(X, Z) + 0.1, top = (N - 1) * H, wz = -D / 2 + 8;
  const plate = (x, z, w, d, a, b = a) => { const p = { x: X + x, z: Z + z, w, d, yaw: 0, y0: y0 + a, y1: y0 + b }; decks.push(p); insert(deckMap, p, p.x - w / 2, p.x + w / 2, p.z - d / 2, p.z + d / 2); };
  const wall = (x, z, w, d, y, h) => addSolid({ x: X + x, z: Z + z, w, d, h, y: y0 + y, yaw: 0, kind: 'wall' });
  for (let n = 0; n < N; n++) {
    const y = n * H, edge = n ? 1.1 : 1;
    plate(0, 4, W, D - 8, y); for (const s of [-1, 1]) plate(s * 20, wz - 4, 8, 8, y);
    if (n + 1 < N) plate(0, wz - 4, 32, 8, y, y + H);
    wall(0, D / 2, W, 0.4, y, edge);
    for (const s of [-1, 1]) {
      wall(s * 20, -D / 2, 8, 0.4, y, edge);
      if (n) wall((s * W) / 2, 0, 0.4, D, y, edge); else { wall((s * W) / 2, -8.75, 0.4, 16.5, y, edge); wall((s * W) / 2, 13.25, 0.4, 7.5, y, edge); }
    }
  }
  wall(0, -D / 2, 32, 0.4, 0, top + 1.1); wall(0, wz, 32, 0.4, 0, top + 1.1); // either side of the ramps
  wall(16, wz - 4, 0.4, 8, 0, 1.1); wall(-16, wz - 4, 0.4, 8, top, 1.1); // the two ends that lead nowhere
  for (const x of [-12, 0, 12]) for (const z of [-1, 11]) wall(x, z, 0.6, 0.6, 0, top);
  addSolid({ x: X + W / 2 + 2.9, z: Z - D / 2 + 3, w: 5, d: 6, h: 24, y: y0 - 1, yaw: 0, kind: 'none' }); // stair tower
  reserved.push({ x: X + 2.5, z: Z, w: W + 12, d: D + 6, yaw: 0 });
}
for (const r of RINGS) addSolid({ x: r.x, z: r.z, w: 6, d: 6, h: 5, yaw: Math.PI / 4, y: land(r.x, r.z), kind: 'none' });

// Everywhere else: lots along the kerb. What gets built depends on the district, the plot, and what already stands nearby.
const alone = (use, x, z, r) => !solids.some((b) => b.use === use && hypot(b.x - x, b.z - z) < r); // one service station per neighbourhood
const chance = (list) => { let t = R() * list.reduce((m, [n]) => m + n, 0); for (const [n, v] of list) if ((t -= n) < 0) return v; return list[0][1]; };
const U = (a, b) => a + R() * (b - a);
const LOT = { // use: [w, d, h] with d including the yard, then extras
  house: () => ({ w: U(11, 16), d: U(9, 13), h: U(5.6, 6.4), set: U(7, 11), gapAfter: 5 }),
  block: () => ({ w: U(15, 30), d: U(13, 19), h: pick([7.6, 7.6, 11, 11, 14.4]), set: 5.2, gapAfter: 3 }),
  office: () => ({ w: U(18, 32), d: U(14, 21), h: U(11, 20), set: 6, gapAfter: 5 }),
  plaza: () => ({ w: U(30, 44), d: 27, h: 5.6, yard: 16, set: 7.5, gapAfter: 5, core: 5 }),
  diner: () => ({ w: U(17, 21), d: 19, h: 4.6, yard: 9, set: 6.5, gapAfter: 5 }),
  gas: () => ({ w: 24, d: 25, h: 4.4, yard: 17, set: 6.5, gapAfter: 6 }),
  hotel: () => ({ w: U(18, 32), d: U(14, 18), h: U(14, 36), set: 6, gapAfter: 4 }),
  walkup: () => ({ w: U(14, 25), d: U(14, 20), h: U(15, 24), set: 5.2, gapAfter: 1 }),
  parking: () => ({ w: U(34, 44), d: U(20, 24), h: 16.4, set: 5.4, gapAfter: 3 }),
  mill: () => ({ w: U(24, 44), d: U(18, 26), h: U(10, 17), set: 7, gapAfter: 6 }),
  shed: () => ({ w: U(26, 48), d: U(20, 34), h: U(8, 12), set: 9, gapAfter: 7 }),
  factory: () => ({ w: U(36, 52), d: U(24, 34), h: U(9, 12), set: 8, gapAfter: 8 }),
  storage: () => ({ w: U(34, 48), d: U(10, 13), h: 4.2, set: 7, gapAfter: 7 }),
  tanks: () => ({ w: U(22, 32), d: U(12, 15), h: U(10, 14), set: 8, gapAfter: 8, core: 0 }),
  depot: () => ({ w: U(34, 46), d: U(15, 18), h: 7, set: 8, gapAfter: 8 }),
};
const LOTS = {
  rosewood: () => chance([[74, 'house'], [14, 'block'], [9, 'office']]),
  camden: (x, z) => chance([[40, 'block'], [alone('hotel', x, z, 60) * 34, 'hotel'], [16, 'walkup'], [16, 'mill'], [alone('parking', x, z, 300) * 14, 'parking']]),
  industrial: (x, z) => (roadsNear(x, z, true).some((h) => h.road.kind === 'rail' && h.dist < 60) && R() < 0.8 ? 'depot' : chance([[40, 'shed'], [18, 'mill'], [alone('factory', x, z, 110) * 26, 'factory'], [alone('storage', x, z, 120) * 14, 'storage'], [alone('tanks', x, z, 90) * 16, 'tanks']])),
  highway: () => chance([[34, 'shed'], [18, 'block'], [16, 'office'], [12, 'mill'], [10, 'storage']]),
  downtown: (x, z) => {
    const mid = Math.max(0, 1 - Math.hypot(x, z) / 300), h = 15 + mid * (20 + R() * R() * 105);
    const use = h > 44 ? chance([[62, 'tower'], [38, 'deco']]) : h > 27 ? chance([[34, 'office'], [26, 'deco'], [22, 'tower'], [30, 'walkup']]) : chance([[50, 'walkup'], [22, 'block'], [22, 'office'], [alone('parking', x, z, 230) * 12, 'parking']]);
    return use === 'parking' || use === 'block' ? { use } : { use, w: U(18, 34), d: U(17, 26), h: use === 'walkup' ? Math.min(h, 31) : h };
  },
};
const lotFor = (x, z) => { const d = districtAt(x, z), v = LOTS[d](x, z), o = typeof v === 'string' ? { use: v } : v, lot = { ...LOT[o.use]?.(), ...o, kind: 'building' }; return d === 'downtown' ? { ...lot, set: 5.2, gapAfter: 1, tight: true } : lot; };
LOT.tower = LOT.deco = () => ({});
const sampleAt = (road, s) => road.samples[Math.min(road.samples.length - 1, road.samples.findIndex((q) => q.s >= s))];
function build(road, p, side, { set, gapAfter, ...lot }) { // eslint-disable-line no-unused-vars
  const nx = -p.tz * side, nz = p.tx * side, off = road.hw + set + lot.d / 2 + (road.kind === 'highway' ? 12 : 0);
  const b = p.lift < 1 ? tryAdd({ ...lot, x: p.x + nx * off, z: p.z + nz * off, yaw: Math.atan2(-nx, -nz) }, 4.9) : null;
  if (b?.yard) { // the kerb drops, and what stands on the forecourt is solid too
    b.apron = set - p.walk;
    const drive = { x: p.x, z: p.z, ux: nx, uz: nz, half: 5, len: road.hw + p.walk + 2 };
    drives.push(drive); insert(driveMap, drive, p.x - 24, p.x + 24, p.z - 24, p.z + 24);
    if (b.use === 'gas') for (const o of [-5, 5]) { const [x, z] = front(b, o, 8.5); addSolid({ x, z, w: 1.1, d: 3.6, h: 1.8, y: land(x, z), yaw: b.yaw, kind: 'none' }); }
  }
  return b;
}
// Places with a forecourt need a whole plot, so they choose theirs first
for (const [use, d, n, r] of [['plaza', 'rosewood', 3, 170], ['plaza', 'camden', 1, 300], ['plaza', 'highway', 1, 300], ['gas', 'rosewood', 2, 260], ['gas', 'camden', 2, 300], ['gas', 'industrial', 1, 300], ['gas', 'highway', 1, 300], ['diner', 'rosewood', 3, 170], ['diner', 'camden', 3, 200], ['diner', 'highway', 2, 200]]) {
  for (let i = 0, k = 0; i < 900 && k < n; i++) {
    const road = pick(roads), p = sampleAt(road, R() * road.samples.at(-1).s);
    if (['alley', 'ramp', 'highway'].includes(road.kind) || districtAt(p.x, p.z) !== d || !alone(use, p.x, p.z, r)) continue;
    k += !!build(road, p, R() < 0.5 ? 1 : -1, { ...LOT[use](), use, kind: 'building' });
  }
}
for (const road of roads) {
  const total = road.samples.at(-1).s;
  if (road.kind === 'alley' || road.kind === 'ramp') continue;
  for (const side of [-1, 1]) for (let s = 14; s < total - 10;) {
    const p = sampleAt(road, s), lot = lotFor(p.x, p.z);
    if (road.kind === 'highway' && (R() < 0.45 || p.tunnel)) { s += 30; continue; }
    s += build(road, p, side, lot) ? lot.w + lot.gapAfter : 7;
  }
}
// Second row: fill the empty middles so no block reads as a hollow shell
for (let i = 0; i < 2600; i++) {
  const x = (R() - 0.5) * 1340, z = (R() - 0.5) * 1240, k = districtAt(x, z);
  if (k === 'highway' && R() < 0.7) continue;
  const { set, gapAfter, ...lot } = lotFor(x, z), near = roadsNear(x, z)[0], sg = near?.lat < 0 ? -1 : 1; // eslint-disable-line no-unused-vars
  tryAdd({ ...lot, x, z, yaw: near ? Math.atan2(near.tz * sg, -near.tx * sg) : Math.round(R() * 4) * Math.PI / 2 }, 7);
}

// Some plots went to the motor trade
{ const low = solids.filter((b) => b.use === 'block' && b.h < 8 && districtAt(b.x, b.z) !== 'downtown' && (b.seed * 977) % 1 < 0.42); for (const b of low) { b.use = 'garage'; b.hides = 0; } const strips = solids.filter((b) => b.use === 'plaza'); for (const b of strips.slice(-2)) b.use = 'dealer'; } // plazas already hide nothing; garages have open bays

// Containers and smokestacks in the industrial yards
for (let i = 0; i < 420; i++) tryAdd({ x: 275 + R() * 310, z: -240 + R() * 470, w: 2.5, d: 9, h: R() < 0.5 ? 2.6 : 5.2, yaw: R() < 0.5 ? 0 : Math.PI / 2, kind: 'crate' }, 4);
for (let i = 0, n = 0; i < 400 && n < 9; i++) n += !!tryAdd({ x: 275 + R() * 310, z: -240 + R() * 470, w: 3.4, d: 3.4, h: 34 + R() * 16, yaw: 0.6, kind: 'stack' }, 6);

// Infill: narrow fronts in the gaps the lots above left along the streets, so the town reads as solid blocks. Own random numbers: nothing else moves.
{
  const Q = rng(909), V = (a, b) => a + Q() * (b - a);
  for (const road of roads) {
    if (['alley', 'ramp', 'highway'].includes(road.kind)) continue;
    for (const side of [-1, 1]) for (let s = 16; s < road.samples.at(-1).s - 14; s += 5) {
      const p = sampleAt(road, s), d = districtAt(p.x, p.z); if (!['downtown', 'camden'].includes(d) || p.lift > 0.3) continue;
      const use = Q() < 0.62 ? 'walkup' : 'block', w = V(10, 15), deep = V(10, 14), off = road.hw + 5.2 + deep / 2, nx = -p.tz * side, nz = p.tx * side;
      const tall = use === 'walkup' ? V(14, d === 'downtown' ? 27 : 19) : [7.6, 11, 14.4][Math.floor(Q() * 3)], brown = use === 'walkup' && tall < 22; // the lower ones are brownstones
      if (tryAdd({ use: brown ? 'brownstone' : use, kind: 'building', w, d: deep, h: brown ? Math.min(tall, 16) : tall, x: p.x + nx * off, z: p.z + nz * off, yaw: Math.atan2(-nx, -nz), tight: true, seed: Q() }, 4.9)) s += w;
    }
  }
}

// ---------- street furniture ----------
export const trees = [], lamps = [], boards = [];
export const footing = (x, z) => ground(x, z, land(x, z) + 1).y;
const clear = (x, z, r) => !reserved.slice(1).some((b) => overlaps({ x, z, w: r * 2, d: r * 2, yaw: 0 }, b, 0)) && !(r <= 2 ? solidsNear(x, z) : solids).some((b) => b.kind !== 'tree' && b.kind !== 'prop' && Math.abs(b.x - x) < 60 && Math.abs(b.z - z) < 60 && overlaps({ x, z, w: r * 2, d: r * 2, yaw: 0 }, b, 0));
export const openSpot = (x, z, r) => clear(x, z, r) && !drives.some((d) => { const ax = x - d.x, az = z - d.z, u = ax * d.ux + az * d.uz; return u > 0 && u < d.len + 1 && Math.abs(az * d.ux - ax * d.uz) < d.half + r; }) && waterMask(x, z) < 0.02 && !PLACES.some((p) => hypot(p.x - x, p.z - z) < 15);
for (const road of roads) for (let s = 60, side = 1; s < road.samples.at(-1).s; s += 90) { // roadside posters
  const p = road.samples[road.samples.findIndex((q) => q.s >= s)], off = road.hw + 9, x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
  if (p.lift > 0.2 || boards.some((b) => Math.hypot(b.x - x, b.z - z) < 210) || kerbGap(x, z) < 7 || !openSpot(x, z, 6)) continue;
  const b = { x, z, y: land(x, z), yaw: Math.atan2(p.tz * side - p.tx * 1.2, -p.tx * side - p.tz * 1.2) };
  const wall = { ...b, w: 9, d: 0.8, h: 12, kind: 'none' }; boards.push({ ...b, wall }); addSolid(wall); // as wide as the picture while the city is laid out. dressing.js leaves only the column to hit
  side = -side;
}
for (const road of roads) {
  if (road.kind === 'alley' || road.ring) continue;
  const step = road.kind === 'highway' ? 44 : 34;
  let n = 0;
  for (let s = 18; s < road.samples.at(-1).s - 12; s += step / 2, n++) {
    const p = road.samples[road.samples.findIndex((q) => q.s >= s)], side = n % 2 ? 1 : -1;
    if (p.tunnel) continue;
    const at = (off) => [p.x - p.tz * side * off, p.z + p.tx * side * off];
    const [lx, lz] = at(road.hw + (p.lift > RAIL_LIFT ? -0.1 : 1.6));
    if (!joins(road, lx, lz, p.y) && (p.lift > RAIL_LIFT || (openSpot(lx, lz, 0.4) && kerbGap(lx, lz, true) > 1))) lamps.push({ x: lx, z: lz, y: p.lift > RAIL_LIFT ? p.y : footing(lx, lz), yaw: Math.atan2(p.tz * side, -p.tx * side), solid: p.lift > RAIL_LIFT });
    const d = districtAt(p.x, p.z);
    if (p.lift < 0.3 && d !== 'industrial') for (const o of d === 'rosewood' ? [5, 13] : [4.4]) {
      if (R() < (d === 'rosewood' ? 0.15 : 0.4)) continue;
      const [tx, tz] = at(-(road.hw + o)), size = 0.8 + R() * 0.55;
      if (kerbGap(tx, tz) > 3 && openSpot(tx, tz, 1.2)) trees.push({ x: tx, z: tz, y: footing(tx, tz), size, palm: d === 'camden', seed: R() });
    }
  }
}
for (let i = 0; i < 1500; i++) { // woods on the hills and verges
  const x = (R() - 0.5) * 1700, z = -850 + R() * 1420, d = districtAt(x, z), far = Math.max(Math.abs(x), -z) > 640;
  if (!far && (d === 'downtown' || d === 'industrial')) continue;
  if (kerbGap(x, z, true) > 6 && openSpot(x, z, 1.5)) trees.push({ x, z, y: land(x, z), size: 0.9 + R() * 0.8, palm: d === 'camden' && !far, seed: R() });
}
{ // copses: open ground is where trees have been left to grow, not lawn. Own random numbers again
  const Q = rng(606);
  for (let i = 0, n = 0; i < 2600 && n < 150; i++) {
    const x = (Q() - 0.5) * 1400, z = -640 + Q() * 1240, d = districtAt(x, z); if (d === 'downtown' || (d === 'industrial' && z > -240 && x < 560 && Q() < 0.8) || kerbGap(x, z, true) < 9 || !openSpot(x, z, 6)) continue;
    n++; for (let k = 0, m = 3 + Math.floor(Q() * 5); k < m; k++) { const a = Q() * 6.28, r = 1 + Q() * 9, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (kerbGap(X, Z, true) > 4 && openSpot(X, Z, 1.4) && !trees.some((t) => Math.hypot(t.x - X, t.z - Z) < 2.6)) trees.push({ x: X, z: Z, y: footing(X, Z), size: 0.7 + Q() * 0.75, palm: d === 'camden' && Q() < 0.6, seed: Q() }); }
  }
}
for (let i = 0; i < 16; i++) { // Central Plaza ring
  const a = (i / 16) * Math.PI * 2;
  trees.push({ x: PLAZA.x + Math.cos(a) * 36, z: PLAZA.z + Math.sin(a) * 28, y: 0, size: 0.9, palm: false, seed: R() });
}
{ // Rockport's suburbs are driven between walls of trees: rows behind the pavement, and woods where nothing was built. Own random numbers
  const Q = rng(1971), cells = new Map(), cell = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`, lump = (x, z) => Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.6) + Math.sin((x + z) * 0.043) * 0.5;
  const note = (t) => cells.set(cell(t.x, t.z), [...(cells.get(cell(t.x, t.z)) ?? []), t]); trees.forEach(note);
  const room = (x, z, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (cells.get(cell(x + i * 4, z + j * 4))?.some((t) => Math.hypot(t.x - x, t.z - z) < r)) return false; return true; };
  for (const r of roads) if (!['alley', 'ramp', 'boulevard'].includes(r.kind) && !r.ring) for (const side of [-1, 1]) for (let s = 8; s < r.samples.at(-1).s - 8; s += 8.5) {
    const p = r.samples[r.samples.findIndex((q) => q.s >= s)], d = districtAt(p.x, p.z), wide = r.kind === 'highway'; if (p.tunnel || d === 'downtown' || (p.lift > 1.5 && wide) || (d === 'industrial' && !wide) || d === 'camden') continue;
    const first = r.hw + p.walk + (wide ? 8 : p.lift > 0.5 ? 6 : 2.2);
    for (const [o, chance] of [[0, 0.72], [6, 0.62], [13, 0.7], [21, 0.6]]) {
      const off = first + o + Q() * 3.5, a = (Q() - 0.5) * 6, x = p.x - p.tz * side * off + p.tx * a, z = p.z + p.tx * side * off + p.tz * a, size = 0.85 + Q() * 0.55, seed = Q(), go = Q() < chance * (lump(x, z) > -0.55 ? 1 : 0.25);
      if (!go || !room(x, z, 3.2) || kerbGap(x, z, true) < (wide ? 7 : p.walk + 1.9) || !openSpot(x, z, 1.5)) continue;
      const t = { x, z, y: footing(x, z), size, palm: false, seed }; trees.push(t); note(t);
    }
  }
  for (let i = 0; i < 5200; i++) { // the woods behind them, and on the hills
    const x = (Q() - 0.5) * 1700, z = -850 + Q() * 1330, d = districtAt(x, z), far = Math.max(Math.abs(x), -z) > 640, size = 0.9 + Q() * 0.7, seed = Q(); if (lump(x, z) < (far ? -0.35 : 0.15) || (!far && d !== 'rosewood' && d !== 'highway') || !room(x, z, 3.6) || kerbGap(x, z, true) < 7 || !openSpot(x, z, 1.6)) continue;
    const t = { x, z, y: footing(x, z), size, palm: false, seed }; trees.push(t); note(t);
  }
  // which kind: neighbours are alike, and each part of town has its own
  const mix = { downtown: ['street', 'street', 'street', 'maple'], rosewood: ['maple', 'oak', 'maple', 'elm', 'birch', 'oak', 'pine'], camden: ['oak', 'elm', 'street', 'poplar'], industrial: ['birch', 'poplar', 'street', 'pine'], highway: ['oak', 'pine', 'birch', 'elm', 'fir', 'maple', 'poplar'], hills: ['pine', 'fir', 'pine', 'oak', 'birch', 'maple'] };
  for (const t of trees) { const far = Math.max(Math.abs(t.x), -t.z) > 640, l = mix[far ? 'hills' : districtAt(t.x, t.z)], stand = Math.abs(Math.sin(Math.floor(t.x / 34) * 12.9898 + Math.floor(t.z / 34) * 78.233) * 43758.5453) % 1; t.kind = t.palm ? 'palm' : l[Math.floor(((stand + ((t.seed * 13) % 1) * 0.42) % 1) * l.length)]; }
}
for (const t of trees) insert(solidMap, { x: t.x, z: t.z, w: 0.7, d: 0.7, h: 6, yaw: 0, y: t.y, kind: 'tree' }, t.x - 3, t.x + 3, t.z - 3, t.z + 3);
const fountain = { x: PLAZA.x, z: PLAZA.z, w: 15, d: 15, h: 3, yaw: Math.PI / 4, y: 0, kind: 'none' };
addSolid(fountain);

// Signals: where four city roads meet. Phase: which axis has green.
export const signals = Object.keys(NODES).filter((k) => k[0] === 'g' && adj[k].length >= 4);
export const masts = signals.flatMap((k) => adj[k].map((e) => { // one per approach, on the far side of the junction if there is a kerb to stand on. r: to the right of whoever is waiting
  const p = pointOnEdge(e, k, 13), dx = -p.tx, dz = -p.tz, rx = -dz, rz = dx, [nx, nz] = NODES[k], off = roads[e.road].hw + 1.5;
  let x = nx + dx * 11 + rx * off, z = nz + dz * 11 + rz * off;
  if (kerbGap(x, z) < 0.7) { x = p.x + rx * off; z = p.z + rz * off; }
  return { x, z, dx, dz, rx, rz, yaw: Math.atan2(-dx, -dz), ns: Math.abs(dz) > Math.abs(dx) };
}));
export const greenNS = (time) => time % 18 < 9;
export const amber = (time) => time % 9 > 7.4;
/** how far along edge e from node k you are before you are clear of the junction */
export const reach = (e, k) => {
  for (let d = 2; d < 46; d += 0.5) { const p = pointOnEdge(e, k, d), w = roads[e.road].hw * 0.95; if (![0, w, -w].some((o) => roadsNear(p.x - p.tz * o, p.z + p.tx * o).some((h) => h.road.id !== e.road && Math.abs(h.y - p.y) < 1.2 && h.dist < h.road.hw + (o ? 0 : 1)))) return d; }
  return 46;
};
