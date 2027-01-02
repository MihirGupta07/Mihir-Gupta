// Everything you drive on, built from the road graph in city.js: tarmac, kerbs, markings, barriers, decks, signs, tracks, car park.
// No DOM and no React, so Node can check it.
import {
  BANK, SHOULDER, roads, railway, roadsNear, paving, land, joins, pointOnEdge, solids, caps, decks, GARAGE, RINGS, NODES, adj, PLACES, KERB, RAIL_LIFT, waterMask, kerbGap, rng, districtAt, front, reach,
} from '../city.js';
import { Color } from 'three';
import { HASH } from './kit.js';
import { Builder } from './build.js';
import { MODELS } from './models.js';

export const ROADS = ['alley', 'residential', 'industrial', 'ramp', 'street', 'avenue', 'boulevard', 'highway']; // least important first: later ones lie on top
// Signs share one picture (textures.js paints it from these lists)
export const EXITS = [['r1', 'Downtown', 'Skyway'], ['x0', 'Crosstown Expwy', 'Docks'], ['e1', 'Industrial', 'Foundry Road'], ['e2', 'Industrial', 'Quarry Road'], ['r6', 'Camden Beach', 'Arena'], ['r8', 'Camden Beach', 'Shoreline'], ['r9', 'Rosewood', 'Campus Way'], ['w1', 'Rosewood', 'Lookout Road']];
export const posts = []; // small signs for City.jsx to draw, if there are models of them
export const PLATES = ['stop', 'yield', '50', '90', 'right', 'left', 'ring', 'P'];
export const DECALS = ['skid', 'arc', 'oil', 'drip', 'pothole', 'crazed', 'trench', 'seal', 'leaves', 'litter', 'grit', 'scrape', 'worn', 'stain', 'slow', 'chalk'];
export const SHEET = { w: 1024, h: 768 };
const bigCell = (i) => [(i % 2) / 2, 1 - (Math.floor(i / 2) + 1) * (160 / 768), (i % 2) / 2 + 0.5, 1 - Math.floor(i / 2) * (160 / 768)];
const smallCell = (n) => { const i = PLATES.indexOf(n); return [i / 8, 0, (i + 1) / 8, 128 / 768]; };

const V = (p, off, dy = 0) => [p.x - p.tz * off, p.y + dy, p.z + p.tx * off];
const yawOf = (p) => Math.atan2(p.tx, p.tz);
const mix = (a, b, t) => a + (b - a) * t;

// ---------- polygons cut along a contour ----------
// A corner is { p: [x, y, z], f, n }; cut() keeps the part where corner[k] * sign >= at, and says where the knife went.
function cut(poly, k, sign = 1, at = 0) {
  const out = [], edge = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], u = a[k] * sign - at, v = b[k] * sign - at;
    if (u >= 0) out.push(a);
    if (u >= 0 !== v >= 0) { const t = u / (u - v), c = { p: a.p.map((q, j) => mix(q, b.p[j], t)), f: mix(a.f, b.f, t), n: mix(a.n, b.n, t) }; out.push(c); edge.push(c); }
  });
  return { poly: out, edge: edge.length === 2 ? edge : null };
}
function lay(b, poly, dy, size, col) { // flat polygon, facing up, textured from above
  for (let i = 1; i + 1 < poly.length; i++) {
    let [p, q, r] = [poly[0], poly[i], poly[i + 1]].map((c) => [c.p[0], c.p[1] + dy, c.p[2]]);
    if ((q[0] - p[0]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[0] - p[0]) > 0) [q, r] = [r, q];
    b.tri(p, q, r, [p, q, r].flatMap((c) => [c[0] / size, c[2] / size]), col);
  }
}
const WHITE = [0.86, 0.84, 0.76], STONE = [1.12, 1.1, 1.04], GRAVEL = [0.66, 0.6, 0.5];
export const SOIL = { downtown: '#8d867a', industrial: '#8b7b62', rosewood: '#8a8248', camden: '#a59a6c', highway: '#8f8450' }; // what the ground looks like in each part of town
const TURF = Object.fromEntries(Object.entries(SOIL).map(([k, c]) => [k, new Color(c).toArray()]));

export function buildRoads() {
  posts.length = 0;
  const B = Object.fromEntries(['road', 'walk', 'conc', 'patch', 'paint', 'mound', 'bank', 'glow', 'prop', 'sign', 'decal'].map((k) => [k, new Builder()]));
  const { road, walk, conc, patch, paint, mound, bank, glow, prop, sign, decal } = B, R = rng(404);
  const box = (b, x, y, z, w, d, h, yaw, col, o = {}) => b.box({ x, y, z, w, d, h, yaw }, { col, ...o });
  const ribbon = (b, A, C, o1, y1, o2, y2, col, uv) => { // strip between two offsets, facing up or outwards
    const q = [V(A, o1, y1), V(C, o1, y1), V(C, o2, y2), V(A, o2, y2)];
    o1 > o2 ? b.quad(q[0], q[1], q[2], q[3], uv, col) : b.quad(q[1], q[0], q[3], q[2], uv, col);
  };

  // ---------- pavements, kerbs and verges ----------
  // One piece of ground beside a road: tarmac inside the melted outline, then kerbstone, then slabs.
  const pave = (cell, raised, drop) => {
    const inside = cut(cell, 'f', -1).poly, { poly: out, edge } = cut(cell, 'f');
    if (inside.length > 2 && inside.some((c) => c.f < -0.12)) lay(patch, inside, 0.004, 5);
    if (out.length < 3) return;
    if (!raised) { lay(conc, out, 0, 4, GRAVEL); return; }
    if (drop) { const [x, , z] = out[0].p; lay(bank, out, KERB, 9, TURF[districtAt(x, z)]); return; } // the bank down to the lawn, in the colour of the ground there
    const slab = cut(out, 'f', 1, 0.28).poly, stone = cut(out, 'f', -1, -0.28).poly;
    if (slab.length > 2) lay(walk, slab, KERB, 3);
    if (stone.length > 2) lay(conc, stone, KERB, 3, STONE);
    if (edge) { const [a, b] = edge.map((c) => c.p), up = (p, y) => [p[0], p[1] + y, p[2]]; conc.quad(up(a, -0.2), up(b, -0.2), up(b, KERB), up(a, KERB), [0, 0, Math.hypot(a[0] - b[0], a[2] - b[2]) / 3, 0.1], [0.92, 0.9, 0.85]); }
  };
  const corner = (r, x, z, y, fall = 0) => {
    const hits = roadsNear(x, z), p = paving(x, z, undefined, hits), own = hits.find((h) => h.road === r), rest = p.near?.road === r ? p.next : p.gap;
    return { p: [x, (own?.y ?? y) - fall, z], f: p.f, n: own ? Math.min(99, rest) - (own.dist - r.hw) : -1 };
  };
  for (const r of roads) for (let i = 0; i + 1 < r.samples.length; i++) {
    const A = r.samples[i], C = r.samples[i + 1];
    if (A.lift > RAIL_LIFT || C.lift > RAIL_LIFT || A.tunnel || C.tunnel) continue;
    for (const sd of [-1, 1]) {
      const raised = Math.min(A.walk, C.walk) > 0.5, m = V(A, sd * r.hw), wide = raised ? 0 : SHOULDER[0];
      const busy = roadsNear(m[0], m[2]).some((h) => h.road !== r && h.lift <= RAIL_LIFT && h.dist - h.road.hw < 12) || PLACES.some((p) => Math.hypot(p.roadX - m[0], p.roadZ - m[2]) < 22);
      const nu = busy ? 4 : 1, rows = busy ? [-0.1, 0.8, 2.2] : [-0.1];
      const at = (t, o, end) => { // o metres out from the edge of the tarmac
        const w = wide || mix(A.walk, C.walk, t), off = Math.min(o, w) + (end ?? 0), x = mix(A.x - A.tz * sd * (r.hw + off), C.x - C.tz * sd * (r.hw + off), t), z = mix(A.z + A.tx * sd * (r.hw + off), C.z + C.tx * sd * (r.hw + off), t), y = mix(A.y, C.y, t), fall = end ? BANK[1] : wide ? (Math.max(0, off) / w) * SHOULDER[1] : 0;
        return busy ? corner(r, x, z, y, fall) : { p: [x, y - fall, z], f: off, n: 9 };
      };
      const stops = [...rows, 99];
      for (let u = 0; u < nu; u++) for (let k = 0; k < stops.length; k++) {
        const last = k === stops.length - 1;
        if (last && wide) continue;
        const q = last ? [at(u / nu, 99), at((u + 1) / nu, 99), at((u + 1) / nu, 99, BANK[0]), at(u / nu, 99, BANK[0])] : [at(u / nu, stops[k]), at((u + 1) / nu, stops[k]), at((u + 1) / nu, stops[k + 1]), at(u / nu, stops[k + 1])];
        const mine = busy ? cut(q, 'n').poly : q;
        if (mine.length > 2) pave(mine, raised, last);
      }
    }
  }
  // Where roads end against each other, the outside of the corner belongs to neither: fill it from the node
  for (const [k, es] of Object.entries(adj)) {
    const [x, z, lift] = NODES[k];
    if (lift > RAIL_LIFT || es.length < 2) continue;
    const far = Math.max(...es.map((e) => roads[e.road].hw)) + 6, n = 24, m = 8;
    const at = (a, q) => { const px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, hits = roadsNear(px, pz), p = paving(px, pz, undefined, hits); return { p: [px, p.near?.y ?? 0, pz], f: p.f, n: p.near ? p.near.walk - p.gap : -1, end: p.near?.end, walk: p.near?.walk > 0.5 }; };
    for (let i = 0; i < n; i++) for (let j = 1; j < m; j++) {
      const a = (i / n) * 6.28319, b = ((i + 1) / n) * 6.28319, q = [at(a, (j / m) * far), at(b, (j / m) * far), at(b, ((j + 1) / m) * far), at(a, ((j + 1) / m) * far)];
      if (!q.every((c) => c.end) || !q.some((c) => c.f > -0.5)) continue;
      const mine = q[0].walk ? cut(q, 'n').poly : q;
      if (mine.length > 2) q[0].walk ? pave(mine, true, false) : lay(patch, cut(q, 'f', -1).poly, 0.004, 5);
    }
  }

  // ---------- tarmac, decks, walls ----------
  // The stretches of a road's edge that have a barrier: it stops exactly where another road joins
  const between = (A, C, t) => ({ x: mix(A.x, C.x, t), y: mix(A.y, C.y, t), z: mix(A.z, C.z, t), tx: mix(A.tx, C.tx, t), tz: mix(A.tz, C.tz, t), s: mix(A.s, C.s, t) });
  const unbroken = (r, A, C, sd) => {
    const open = (p) => { const [x, , z] = V(p, r.hw * sd); return joins(r, x, z, p.y); }, a = open(A), c = open(C);
    if (a === c) return a ? [] : [[A, C]];
    return Array.from({ length: 8 }, (_, k) => [between(A, C, k / 8), between(A, C, (k + 1) / 8)]).filter(([p]) => !open(p));
  };
  for (const r of roads) {
    const S = r.samples, lane = ROADS.indexOf(r.kind), rank = lane / 128, N = ROADS.length, u0 = (lane + 0.004) / N, u1 = (lane + 0.996) / N;
    for (let i = 0; i + 1 < S.length; i++) {
      const A = S[i], C = S[i + 1], u = (C.s - A.s) / 6;
      road.quad(V(A, r.hw, rank), V(C, r.hw, rank), V(C, -r.hw, rank), V(A, -r.hw, rank));
      const n = road.uv.length, va = A.s / 12, vb = C.s / 12; // u across, v along: rewrite the uvs the quad helper guessed
      road.uv.splice(n - 12, 12, u1, va, u1, vb, u0, vb, u1, va, u0, vb, u0, va);
      const high = A.lift > RAIL_LIFT || C.lift > RAIL_LIFT;
      if (r.rail && !high && !A.tunnel && !C.tunnel) for (const sd of [-1, 1]) { // steel guard rail on posts
        for (const [P, Q] of unbroken(r, A, C, sd)) for (const [o1, y1, o2, y2, c] of [[0.02, 0.36, -0.1, 0.46, 0.5], [-0.1, 0.46, 0.02, 0.56, 0.75], [0.02, 0.56, -0.1, 0.66, 0.5], [-0.1, 0.66, 0.02, 0.78, 0.8]]) ribbon(prop, P, Q, (r.hw + o1) * sd, y1, (r.hw + o2) * sd, y2, [c, c, c * 0.97]);
        const e = V(A, (r.hw - 0.1) * sd); if (!joins(r, e[0], e[2], A.y)) box(prop, ...V(A, (r.hw + 0.12) * sd, -0.3), 0.14, 0.14, 1, yawOf(A), [0.2, 0.19, 0.17]);
      }
      if (r.median && A.med && C.med) median(r, A, C, i);
      for (const sd of high || A.tunnel ? [-1, 1] : []) {
        const face = (o1, y1, o2, y2, b, col, uv) => {
          const q = [V(A, o1 * sd, y1), V(C, o1 * sd, y1), V(C, o2 * sd, y2), V(A, o2 * sd, y2)];
          sd > 0 ? b.quad(q[1], q[0], q[3], q[2], uv, col) : b.quad(q[0], q[1], q[2], q[3], uv, col);
        };
        if (A.tunnel && C.tunnel) {
          const w = r.hw + 0.2;
          face(w, 6, w, -0.3, conc, [0.86, 0.8, 0.66], [0, 0, u, 1]); // inner wall
          face(0, 7.2, w, 6, conc, [0.5, 0.47, 0.42], [0, 0, u, 2]); // ceiling
          face(w - 0.05, 1.4, w - 0.05, 1.1, paint, [0.95, 0.62, 0.12]);
          if (i % 2) face(w - 0.9, 5.9, w - 2, 6.05, glow, [1, 0.72, 0.36]);
          let prev = [r.hw + 9, -1.5]; // grassy hill over the top
          for (const [o, y] of [[r.hw + 5, 5], [r.hw, 9], [r.hw * 0.5, 11], [0, 11.6]]) { face(prev[0], prev[1], o, y, mound, [0.54, 0.51, 0.28], [0, 0, u, 1]); prev = [o, y]; }
          continue;
        }
        if (A.tunnel !== C.tunnel) continue;
        const o = r.hw, low = A.lift < 3.2 && C.lift < 3.2 && waterMask(A.x, A.z) < 0.05;
        const foot = (p) => { const [x, , z] = V(p, o * sd), y = -(p.y - land(x, z)) - 0.4; return low ? y : Math.max(-1.3, y); }, ya = foot(A), yb = foot(C);
        const q = [V(A, (o + 0.35) * sd, ya), V(C, (o + 0.35) * sd, yb), V(C, (o + 0.35) * sd, 0), V(A, (o + 0.35) * sd, 0)];
        sd > 0 ? conc.quad(q[1], q[0], q[3], q[2], [0, 0, u, 1]) : conc.quad(q[0], q[1], q[2], q[3], [0, 0, u, 1]);
        if (!low) face(0, -1.3, o + 0.35, -1.3, conc, [0.5, 0.48, 0.45], [0, 0, u, 2]); // underside
        const H = 0.85; // parapet: outside, inside, top
        for (const [P, Q] of unbroken(r, A, C, sd)) {
          const v = (Q.s - P.s) / 3;
          ribbon(conc, P, Q, (o + 0.35) * sd, 0, (o + 0.35) * sd, H, [0.86, 0.82, 0.72], [0, 0, v, 0.28]);
          const t = 0.72 + HASH(i, r.id * 2 + (sd > 0)) * 0.24, edge = (o - 0.1) * sd; // cast in lengths, no two the same colour; road dirt along the foot, a steel rail on top
          ribbon(conc, P, Q, edge, 0, edge, 0.26, [0.4, 0.38, 0.34], [0, 0, v, 0.1]); ribbon(conc, P, Q, edge, 0.26, edge, H, [t, t * 0.98, t * 0.92], [0, 0.1, v, 0.28]);
          ribbon(prop, P, Q, (o + 0.08) * sd, H + 0.3, (o + 0.08) * sd, H + 0.42, [0.3, 0.31, 0.3]); ribbon(prop, P, Q, (o + 0.03) * sd, H + 0.42, (o + 0.13) * sd, H + 0.42, [0.42, 0.43, 0.42]);
          if (P === A) { box(prop, ...V(A, (o + 0.1) * sd, H), 0.09, 0.09, 0.4, yawOf(A), [0.24, 0.245, 0.235]); box(prop, ...V(A, (o - 0.1) * sd, 0.02), 0.03, 0.05, H, yawOf(A), [0.16, 0.15, 0.135]); }
          ribbon(conc, P, Q, sd > 0 ? o + 0.35 : 0.1 - o, H, sd > 0 ? o - 0.1 : -o - 0.35, H, [1, 1, 1], [0, 0, v, 0.15]);
        }
      }
    }
    details(r);
  }
  function median(r, A, C, i) {
    const S = r.samples;
    if (r.kind === 'highway') { // concrete barrier
      for (const s of [-1, 1]) { ribbon(conc, A, C, 0.3 * s, 0, 0.17 * s, 0.32, [0.8, 0.78, 0.72], [0, 0, 1, 0.1]); ribbon(conc, A, C, 0.17 * s, 0.32, 0.09 * s, 0.92, [0.92, 0.9, 0.84], [0, 0, 1, 0.2]); }
      ribbon(conc, A, C, 0.09, 0.92, -0.09, 0.92, STONE);
      for (const [p, q] of [[A, S[i - 1]], [C, S[i + 2]]]) if (!q?.med) box(prop, ...V(p, 0, 0), 0.7, 1.2, 1, yawOf(p), [0.95, 0.7, 0.1]); // crash cushion
      return;
    }
    const w = r.median;
    for (const s of [-1, 1]) { ribbon(conc, A, C, w * s, -0.1, w * s, KERB, [0.92, 0.9, 0.85], [0, 0, 1, 0.1]); ribbon(conc, A, C, s > 0 ? w : 0.25 - w, KERB, s > 0 ? w - 0.25 : -w, KERB, STONE); }
    ribbon(mound, A, C, w - 0.25, KERB, 0.25 - w, KERB, [0.34, 0.33, 0.15]);
    for (const [p, q] of [[A, S[i - 1]], [C, S[i + 2]]]) if (!q?.med) box(conc, ...V(p, 0, -0.1), w * 2, 0.3, KERB + 0.1, yawOf(p), STONE);
    if (i % 3) for (let q = 0; q < 4; q++) { // a hedge, clipped once, a while ago
      const P = between(A, C, q / 4 + 0.01), Q = between(A, C, (q + 1) / 4 - 0.01), n = HASH(i, q + r.id * 9), g = 0.75 + n * 0.5, a = 0.42 + n * 0.2, h = 0.42 + HASH(i, q + 50) * 0.3, shape = [[a * 0.8, 0], [a, h * 0.55], [a * 0.55, h], [-a * 0.55, h], [-a, h * 0.55], [-a * 0.8, 0]];
      for (let m = 0; m < 5; m++) { const k = g * [0.7, 1, 1.25, 1, 0.7][m]; ribbon(mound, P, Q, shape[m][0], KERB + shape[m][1], shape[m + 1][0], KERB + shape[m + 1][1], [0.15 * k, 0.17 * k, 0.06 * k], [0, 0, 0.6, 0.2]); }
      for (const e of [P, Q]) for (const [l, t] of [[0, 1], [1, 2]]) mound.quad(V(e, -shape[l][0], KERB + shape[l][1]), V(e, shape[l][0], KERB + shape[l][1]), V(e, shape[t][0], KERB + shape[t][1]), V(e, -shape[t][0], KERB + shape[t][1]), [0, 0, 0.2, 0.2], [0.1 * g, 0.115 * g, 0.04 * g]);
    }
  }

  // ---------- on the surface ----------
  const W = rng(808);
  // A see-through mark: u metres ahead and v to the right of p, l long, w wide, following the road's own height
  function wear(name, p, u, v, l, w, r, { dy = 0.085, col, flip = W() < 0.5 } = {}) {
    const i = DECALS.indexOf(name), x0 = (i % 4) / 4 + 0.002, y0 = 1 - (Math.floor(i / 4) + 1) / 4 + 0.002, e = 0.246, P = (a, b) => { const x = p.x + p.tx * a - p.tz * b, z = p.z + p.tz * a + p.tx * b, y = r ? roadsNear(x, z).find((h) => h.road === r)?.y ?? p.y : land(x, z); return [x, y + dy, z]; };
    decal.quad(P(u - l / 2, v - w / 2), P(u - l / 2, v + w / 2), P(u + l / 2, v + w / 2), P(u + l / 2, v - w / 2), flip && name !== 'slow' ? [x0 + e, y0, x0, y0 + e] : [x0, y0, x0 + e, y0 + e], col);
  }
  // What a road collects depends on who uses it: [chance, mark, length, width, where across it: any, gutter, lane]
  const DIRT = {
    downtown: [[5, 'seal', 5, 3, 'any'], [4, 'trench', 7, 1.5, 'any'], [4, 'oil', 1.8, 1.8, 'lane'], [3, 'crazed', 3, 3, 'any'], [6, 'litter', 2, 1.2, 'gutter'], [4, 'stain', 3, 3, 'any'], [1, 'chalk', 1.6, 1.6, 'any'], [3, 'drip', 7, 1.4, 'lane'], [1, 'pothole', 1.1, 1.1, 'lane']],
    industrial: [[7, 'pothole', 1.6, 1.5, 'lane'], [7, 'crazed', 4, 4, 'any'], [6, 'oil', 2.6, 2.6, 'lane'], [6, 'grit', 4, 2, 'gutter'], [4, 'trench', 8, 1.8, 'any'], [5, 'stain', 5, 4, 'any'], [4, 'drip', 7, 1.6, 'lane'], [3, 'skid', 7, 2, 'lane'], [3, 'litter', 2, 1.4, 'gutter']],
    rosewood: [[9, 'leaves', 3.4, 1.5, 'gutter'], [4, 'leaves', 2.6, 2.6, 'any'], [5, 'seal', 5, 3, 'any'], [3, 'crazed', 3, 3, 'any'], [2, 'stain', 3, 3, 'any'], [2, 'pothole', 1, 1, 'lane'], [2, 'drip', 6, 1.2, 'lane']],
    camden: [[8, 'grit', 4.5, 2, 'gutter'], [4, 'seal', 5, 3, 'any'], [4, 'litter', 2, 1.2, 'gutter'], [3, 'oil', 1.8, 1.8, 'lane'], [3, 'stain', 4, 3, 'any'], [3, 'crazed', 3, 3, 'any'], [2, 'drip', 6, 1.4, 'lane']],
    highway: [[5, 'seal', 7, 3, 'any'], [4, 'skid', 9, 2, 'lane'], [5, 'grit', 5, 1.4, 'gutter'], [4, 'drip', 9, 1.6, 'lane'], [3, 'trench', 9, 3, 'lane'], [2, 'crazed', 4, 3, 'any']],
  };
  function dirt(r) {
    const S = r.samples, lanes = { highway: 6, boulevard: 4, avenue: 4 }[r.kind] ?? 2, gapOf = { alley: 4, industrial: 5, highway: 12, ramp: 14 }[r.kind] ?? 7;
    let next = 4;
    for (let i = 1; i + 1 < S.length; i++) {
      const p = S[i], quiet = roadsNear(p.x, p.z).every((h) => h.road === r || h.dist > h.road.hw + 6 || Math.abs(h.y - p.y) > 1.5); // junctions get their own
      if (p.s < next || !quiet) continue;
      next = p.s + gapOf * (0.5 + W());
      const d = r.kind === 'highway' || r.kind === 'ramp' ? 'highway' : r.kind === 'alley' ? 'industrial' : districtAt(p.x, p.z), list = DIRT[d];
      let t = W() * list.reduce((m, [n]) => m + n, 0); const [, name, l, w, where] = list.find(([n]) => (t -= n) < 0) ?? list[0], k = 0.7 + W() * 0.6, sd = W() < 0.5 ? -1 : 1, lw = (r.hw * 2) / lanes, free = r.hw - w * 0.5 * k - 0.1;
      const v = where === 'gutter' ? sd * free : where === 'lane' ? sd * Math.min(free, (Math.floor(W() * (lanes / 2)) + 0.5) * lw + (W() - 0.5) * 0.7) : (W() - 0.5) * 2 * free;
      if (!(p.med && Math.abs(v) < r.median + w * k * 0.6)) wear(name, p, 0, v, l * k, w * k, r);
      if (W() < 0.6 && r.kind !== 'alley') { const line = Math.floor(W() * (lanes + 1)); if (!(p.med && line === lanes / 2)) wear('worn', p, W() * 3, line === 0 ? -r.hw * 0.94 : line === lanes ? r.hw * 0.94 : line * lw - r.hw, 3 + W() * 5, 0.5 + W() * 0.5, r); } // lines rubbed away
      if (p.walk > 0.5 && W() < 0.35) wear('scrape', p, 0, sd * (r.hw + 0.14), 1.4 + W() * 2.4, 0.62, r, { dy: KERB + 0.03 }); // kerb knocked about by wheels
      const a = S[Math.max(0, i - 3)], b = S[Math.min(S.length - 1, i + 3)], turn = a.tx * b.tz - a.tz * b.tx;
      if (Math.abs(turn) > 0.3 && W() < 0.5) wear('skid', p, 0, -Math.sign(turn) * r.hw * 0.45, 8, 2, r); // drifting out of a bend
    }
  }
  function mark(p, u, v, l, w, col, dy = 0.075, b = paint) { // rectangle u metres ahead and v to the right of a point facing (tx, tz)
    const P = (a, b) => [p.x + p.tx * a - p.tz * b, p.y + dy, p.z + p.tz * a + p.tx * b];
    if (col === WHITE) { const f = 0.5 + W() * 0.5; col = WHITE.map((q) => 0.16 + (q - 0.16) * f); } // some paint is older than the rest
    b.quad(P(u - l / 2, v + w / 2), P(u + l / 2, v + w / 2), P(u + l / 2, v - w / 2), P(u - l / 2, v - w / 2), b === paint ? undefined : [0, 0, l / 5, w / 5], col);
  }
  function details(r) {
    const S = r.samples; let next = 8 + R() * 12;
    for (let i = 1; i + 1 < S.length; i++) {
      const p = S[i];
      if (p.lift > 3.2 && i % 5 === 2) { if (![-1, 1].some((k) => { const [x, , z] = V(p, k * r.hw); return joins(r, x, z, p.y); })) mark(p, 0, 0, 0.28, r.hw * 2 - 0.2, [0.02, 0.02, 0.02]); continue; } // expansion joint
      if (p.s < next || p.tunnel || p.lift > RAIL_LIFT) continue;
      next = p.s + 16 + R() * 14;
      const here = (o) => { const [x, , z] = V(p, o); return !roadsNear(x, z).some((h) => h.road !== r && h.dist < h.road.hw + 1 && Math.abs(h.y - p.y) < 1); };
      const sd = R() < 0.5 ? -1 : 1, o = sd * r.hw * (0.3 + R() * 0.3);
      if (R() < 0.55 && r.kind !== 'highway' && here(o)) { // manhole: a ring, a lid and its slots
        const [x, y, z] = V(p, o, 0.07), disc = (q, dy, c) => { for (let k = 0; k < 10; k++) { const a = k * 0.62832, b = a + 0.62832; paint.tri([x, y + dy, z], [x + Math.cos(b) * q, y + dy, z + Math.sin(b) * q], [x + Math.cos(a) * q, y + dy, z + Math.sin(a) * q], [0, 0, 1, 0, 1, 1], c); } };
        disc(0.48, 0, [0.12, 0.115, 0.105]); disc(0.38, 0.008, [0.045, 0.043, 0.04]);
        for (const v of [-0.16, 0, 0.16]) mark({ ...p, x, y, z }, 0, v, 0.4, 0.05, [0.12, 0.115, 0.105], 0.016);
      } else if (here(o)) mark(p, 0, o, 2 + R() * 3.5, 1.4 + R() * 1.4, undefined, 0.068, patch); // tar patch
      if (p.walk > 0.5) for (const s of [-1, 1]) { // gutter grate by the kerb
        const e = (r.hw - 0.32) * s; if (!here((r.hw + 1) * s)) continue;
        mark(p, 0, e, 1, 0.5, [0.015, 0.015, 0.015]); for (let k = -2; k < 3; k++) mark(p, k * 0.2, e, 0.07, 0.5, [0.14, 0.135, 0.12], 0.083);
      } else if (r.kind === 'highway' && !p.med) mark(p, 0, r.hw - 0.4, 1, 0.4, [0.015, 0.015, 0.015]);
    }
  }
  const arrow = (p, v, turn) => { // p faces the driver's way
    const T = (...q) => { const P = q.map(([a, b]) => [p.x + p.tx * a - p.tz * (v + b), p.y + 0.075, p.z + p.tz * a + p.tx * (v + b)]); paint.tri(P[0], P[2], P[1], [0, 0, 1, 0, 1, 1], WHITE); };
    mark(p, -0.2, v, 2.6, 0.17, WHITE);
    if (turn !== 'left') T([1, -0.45], [1, 0.45], [2.3, 0]);
    if (turn) { const s = turn === 'left' ? -1 : 1, a = turn === 'left' ? 1 : -0.6; mark(p, a, v + s * 0.4, 0.17, 0.9, WHITE); s > 0 ? T([a - 0.45, 0.8], [a + 0.45, 0.8], [a, 1.6]) : T([a + 0.45, -0.8], [a - 0.45, -0.8], [a, -1.6]); }
  };
  const post = (p, off, cell, face, size = 0.8) => { // a small sign; face 1 looks back at traffic coming the way p points
    const [x, y, z] = V(p, off), g0 = land(x, z), yaw = Math.atan2(-p.tx * face, -p.tz * face);
    if (kerbGap(x, z) < 0.5) return;
    if (MODELS[cell]) { posts.push({ t: cell, x, y: Math.min(g0, y), z, yaw, s: cell === '90' ? 1.3 : 1, seed: 0.5, see: 190 }); return; }
    box(prop, x, Math.min(g0, y) - 0.2, z, 0.08, 0.08, 2.9 + y - Math.min(g0, y), yaw, [0.2, 0.2, 0.19]); plate(x + Math.sin(yaw) * 0.07, y + 2.5, z + Math.cos(yaw) * 0.07, yaw, size, size, smallCell(cell));
  };
  function plate(x, y, z, yaw, w, h, uv) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (a, b) => [x + a * c * (w / 2), y + (b * h) / 2, z - a * s * (w / 2)];
    sign.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), uv); prop.quad(P(1, -1), P(-1, -1), P(-1, 1), P(1, 1), undefined, [0.22, 0.22, 0.21]);
  }
  const back = (p) => ({ ...p, tx: -p.tx, tz: -p.tz });
  for (const [k, es] of Object.entries(adj)) {
    if (es.length < 3) continue;
    const [x, z, lift] = NODES[k], kinds = es.map((e) => roads[e.road]);
    if (lift > 0.4 && kinds.some((r) => r.kind === 'ramp')) continue; // slip roads just peel away
    // plain tarmac over the crossing hides the lane lines running through it
    const rad = Math.max(...kinds.map((r) => r.hw)) * 1.35, y0 = roadsNear(x, z).filter((h) => h.dist < 1).reduce((m, h) => (Math.abs(h.lift - lift) < 0.6 ? Math.max(m, h.y) : m), -99), n = 24, m = 5;
    const at = (a, q) => { const px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, hits = roadsNear(px, pz).filter((h) => Math.abs(h.y - y0) < 1.2), on = hits.filter((h) => h.dist <= h.road.hw); return { p: [px, on.length ? Math.max(...on.map((h) => h.y)) : paving(px, pz, y0, hits).near?.y ?? y0, pz], f: paving(px, pz, y0, hits).f, n: 1 }; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = (i / n) * 6.28319, b = ((i + 1) / n) * 6.28319, q = [at(a, (j / m) * rad), at(b, (j / m) * rad), at(b, ((j + 1) / m) * rad), at(a, ((j + 1) / m) * rad)], inside = cut(j ? q : [q[0], q[2], q[3]], 'f', -1).poly;
      if (inside.length > 2) lay(patch, inside, 0.062, 5);
    }
    for (const e of es) {
      const r = roads[e.road], d0 = reach(e, k);
      if (r.ring || e.len < d0 + 12 || d0 > 45) continue;
      const p = pointOnEdge(e, k, d0), zebra = r.kind !== 'alley' && !p.lift && roadsNear(p.x, p.z).some((h) => h.road === r && h.walk > 1), two = r.kind === 'avenue' || r.kind === 'boulevard' || r.kind === 'highway', stop = d0 + (zebra ? 4.4 : 0.7), into = kinds.some((q) => q.ring);
      if (zebra) { const q = pointOnEdge(e, k, d0 + 2); for (let o = -r.hw + 0.9; o < r.hw - 0.3; o += 1.25) mark(q, 0, o, 2.6, 0.6, WHITE); }
      const q = back(pointOnEdge(e, k, stop)); // now facing the junction, so the driver's lanes are on the right
      if (into) for (let o = 0.6; o < r.hw - 0.4; o += 0.9) mark(q, 0, o, 0.6, 0.5, WHITE); else mark(q, 0, r.hw / 2, 0.45, r.hw - 0.6, WHITE);
      if (r.kind === 'alley' || r.kind === 'residential') { post(q, r.hw + 1, 'stop', 1); continue; }
      if (into) { post(q, r.hw + 1, 'yield', 1, 0.9); post(back(pointOnEdge(e, k, stop + 14)), r.hw + 1, 'ring', 1, 0.9); continue; }
      if (e.len < stop + 26 || p.lift > RAIL_LIFT) continue;
      for (const v of two ? [r.hw * 0.27, r.hw * 0.73] : [r.hw * 0.5]) { // where people brake, wait and pull away
        if (W() < 0.6) wear('skid', q, -5 - W() * 4, v + (W() - 0.5) * 0.4, 8 + W() * 4, 1.9, r); if (W() < 0.8) wear(W() < 0.5 ? 'oil' : 'drip', q, -2.4 - W() * 2, v, 2.6, 1.7, r); if (W() < 0.6) wear('worn', q, 0, v, 0.8, 2.2 + W(), r);
      }
      if (W() < 0.55) wear('arc', back(pointOnEdge(e, k, Math.max(4, d0 - 3))), 3, 1.4, 9, 9, null, { dy: p.y - land(p.x, p.z) + 0.1, flip: W() < 0.5 }); if (zebra) for (let j = 0; j < 3; j++) wear('worn', pointOnEdge(e, k, d0 + 2), 0, (W() - 0.5) * r.hw * 1.5, 2.6, 1.6 + W() * 1.6, r);
      const w = back(pointOnEdge(e, k, stop + 7)), l = back(pointOnEdge(e, k, stop + 10)), inner = r.kind === 'boulevard' ? 3.2 : r.hw * 0.27, outer = r.hw * (r.kind === 'boulevard' ? 0.72 : 0.75);
      if (two) { arrow(w, inner, 'left'); arrow(w, outer, 'right'); mark(l, 0, (inner + outer) / 2, 18, 0.14, WHITE); } else arrow(w, r.hw * 0.48, null);
    }
  }

  // ---------- roadside signs and gantries ----------
  for (const r of roads) if (!r.ring) dirt(r);
  for (const b of solids) if (b.use) { // forecourts and loading bays
    const spots = { plaza: 7, diner: 4, gas: 5, shed: 4, mill: 2, factory: 3, depot: 3 }[b.use] ?? 0, deep = b.yard ? b.yard : 5;
    for (let i = 0; i < spots; i++) { const [x, z] = front(b, (W() - 0.5) * b.w * 0.85, 1.5 + W() * (deep - 1.5)); if (b.yard || kerbGap(x, z) > 1) wear(b.yard ? ['oil', 'drip', 'stain'][i % 3] : ['stain', 'oil', 'grit', 'skid'][i % 4], { x, z, tx: Math.sin(b.yaw), tz: Math.cos(b.yaw), y: 0 }, 0, 0, 2.4, 2, null, { dy: 0.12 }); }
  }
  for (const id of ['university', 'vows']) { // painted warnings where people cross
    const q = PLACES.find((p) => p.id === id), h = roadsNear(q.roadX, q.roadZ)[0], S = h.road.samples;
    for (const s of [-1, 1]) { const p = S[h.i + s * 9]; if (p) { const f = s > 0 ? back(p) : p; wear('slow', f, 0, h.road.hw * 0.5, 4.6, 2.6, h.road); } }
  }
  for (const r of roads) {
    const S = r.samples;
    if (r.ring || r.kind === 'alley') continue;
    for (let i = 14; i + 6 < S.length; i += 34) for (const s of [-1, 1]) if (S[i].lift < 0.4 && !S[i].tunnel) post(s > 0 ? S[i] : back(S[i]), r.hw + 1.1, r.kind === 'highway' ? '90' : '50', 1);
    if (r.kind !== 'highway') for (let i = 3; i + 3 < S.length; i += 2) { // chevrons round the outside of tight bends
      const a = S[i - 2], b = S[i + 2], turn = a.tx * b.tz - a.tz * b.tx;
      if (Math.abs(turn) < 0.36 || b.s - a.s > 34 || S[i].lift > RAIL_LIFT) continue;
      const out = -Math.sign(turn) * (r.hw + (S[i].walk || 1.4) + 0.9); // positive turn bends right
      post(S[i], out, turn > 0 ? 'right' : 'left', 1, 1); post(S[i], out, turn > 0 ? 'left' : 'right', -1, 1);
    }
  }
  const I = roads[0], total = I.samples.at(-1).s;
  EXITS.forEach(([k], n) => {
    const e = adj[k].find((q) => q.road === 0), s0 = I.samples[e.a === k ? e.i0 : e.i1].s;
    for (const dir of [1, -1]) {
      const s = (s0 - dir * 95 + total) % total, i = I.samples.findIndex((q) => q.s >= s), p = dir > 0 ? I.samples[i] : back(I.samples[i]);
      if (p.tunnel) continue;
      const yaw = yawOf(p), side = I.hw + 1.1, foot = p.lift > RAIL_LIFT ? -1.2 : land(p.x - p.tz * side, p.z + p.tx * side) - p.y - 0.3, grey = [0.27, 0.265, 0.25];
      box(prop, ...V(p, side, foot), 0.45, 0.45, 8.4 - foot, yaw, grey);
      for (const y of [6.3, 7.9]) box(prop, ...V(p, side / 2 + 0.7, y), side - 1.4, 0.22, 0.22, yaw, grey);
      for (let o = 2; o < side; o += 1.6) box(prop, ...V(p, o, 6.3), 0.12, 0.12, 1.7, yaw, grey);
      const [x, y, z] = V(p, 6.4, 7.1); box(prop, x, y - 1.3, z, 8.2, 0.14, 2.6, yaw, [0.12, 0.12, 0.115]);
      plate(x - p.tx * 0.12, y, z - p.tz * 0.12, yaw + Math.PI, 8, 2.5, bigCell(n));
    }
  });

  // ---------- forecourts: paving from the dropped kerb to each front door ----------
  for (const p of PLACES) {
    const dx = p.bx - p.roadX, dz = p.bz - p.roadZ, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, from = p.kerb, end = l - p.d / 2 + 1, W = Math.min(p.w / 2, 13), n = 8, m = 4, lip = roadsNear(p.roadX, p.roadZ).reduce((a, h) => (h.dist < 1 ? Math.max(a, h.y) : a), -99);
    const at = (i, j) => { const a = mix(from, end, i / n), o = -W + (2 * W * j) / m, x = p.roadX + ux * a - uz * o, z = p.roadZ + uz * a + ux * o; return [x, mix(lip + 0.01, land(x, z) + 0.07, Math.min(1, i / 2)), z]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) walk.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), [j * 1.2, i, j * 1.2 + 1.2, i + 1]);
  }

  // ---------- tunnel mouths ----------
  for (const r of roads) r.samples.forEach((p, i) => {
    const q = r.samples[i + 1];
    if (!q || p.tunnel === q.tunnel) return;
    const t = p.tunnel ? p : q, yaw = yawOf(t);
    for (const s of [-1, 1]) box(conc, ...V(t, s * (r.hw + 4.8), -1.5), 9.4, 1.4, 9.4, yaw, undefined, { tile: 6 });
    box(conc, t.x, t.y + 6.1, t.z, r.hw * 2 + 0.6, 1.4, 5.6, yaw, undefined, { tile: 6 });
    for (const s of [-1, 1]) for (const o of [0.8, 4.6, 8.6]) box(conc, ...V(t, s * (r.hw + o), -1), 0.9, 2.3, 9.6, yaw, STONE, { tile: 6 }); // buttresses
    box(conc, t.x, t.y + 11.7, t.z, r.hw * 2 + 2.6, 2.1, 0.7, yaw, STONE, { tile: 6 });
  });

  // ---------- supports, car park, roundabouts ----------
  for (const b of solids) if (b.kind === 'pier' || b.kind === 'wall') conc.box(b, { tile: 6, top: b.kind === 'wall', col: b.kind === 'wall' ? [0.88, 0.85, 0.78] : undefined });
  for (const c of caps) box(conc, c.x, c.y, c.z, c.w, 1.8, 1.1, c.yaw, undefined, { tile: 6 });
  for (const d of decks) {
    const T = 0.32, P = (a, b, y) => [d.x + (a * d.w) / 2, (a < 0 ? d.y0 : d.y1) + y, d.z + (b * d.d) / 2], uv = [0, 0, d.w / 6, d.d / 6], shade = [0.62, 0.6, 0.56];
    conc.quad(P(-1, 1, 0), P(1, 1, 0), P(1, -1, 0), P(-1, -1, 0), uv, [0.72, 0.7, 0.66]);
    if (d.y0 < land(d.x, d.z) + 1 && d.y1 === d.y0) continue;
    conc.quad(P(-1, -1, -T), P(1, -1, -T), P(1, 1, -T), P(-1, 1, -T), uv, shade);
    for (const b of [1, -1]) b > 0 ? conc.quad(P(-1, b, -T), P(1, b, -T), P(1, b, 0), P(-1, b, 0), undefined, shade) : conc.quad(P(1, b, -T), P(-1, b, -T), P(-1, b, 0), P(1, b, 0), undefined, shade);
    conc.quad(P(1, 1, -T), P(1, -1, -T), P(1, -1, 0), P(1, 1, 0), undefined, shade); conc.quad(P(-1, -1, -T), P(-1, 1, -T), P(-1, 1, 0), P(-1, -1, 0), undefined, shade);
    if (d.w > 40) for (const x of [-15, -5, 5, 15]) for (const z of [-5, 6]) box(glow, d.x + x, d.y0 - T - 0.06, d.z + z, 2.4, 0.18, 0.05, 0, [1, 1, 1]);
  }
  for (let n = 0; n < GARAGE.levels; n++) { // bays
    const y = decks[0].y0 + n * GARAGE.rise + 0.02;
    for (let x = -21; x <= 21; x += 3) for (const [z, l] of [[14.4, 4.8]]) paint.quad([GARAGE.x + x - 0.06, y, GARAGE.z + z + l / 2], [GARAGE.x + x + 0.06, y, GARAGE.z + z + l / 2], [GARAGE.x + x + 0.06, y, GARAGE.z + z - l / 2], [GARAGE.x + x - 0.06, y, GARAGE.z + z - l / 2], undefined, WHITE);
  }
  for (const s of [-1, 1]) plate(GARAGE.x + s * (GARAGE.w / 2 + 0.3), decks[0].y0 + GARAGE.rise + 0.5, GARAGE.z + 4.5, (s * Math.PI) / 2, 2.4, 2.4, smallCell('P'));
  for (const { x, z } of RINGS) {
    const y = land(x, z), t = Math.PI / 4;
    box(conc, x, y, z, 6, 6, 0.9, t, STONE, { tile: 6 }); box(mound, x, y + 0.9, z, 5.4, 5.4, 0.12, t, [0.4, 0.44, 0.2]);
    box(conc, x, y + 0.9, z, 1.8, 1.8, 1.4, t, STONE); box(conc, x, y + 2.3, z, 1.1, 1.1, 5.6, t, [0.8, 0.75, 0.64]);
  }

  // ---------- the freight line ----------
  const T = railway.samples, rust = [0.13, 0.075, 0.045];
  for (let i = 0; i + 1 < T.length; i++) {
    const A = T[i], C = T[i + 1], on = kerbGap(A.x, A.z) < 1 && A.lift < 1, yaw = yawOf(A), high = A.lift > 1.2 && C.lift > 1.2;
    if (high) { // plate girders either side of a deck
      ribbon(conc, A, C, 1.7, -0.25, -1.7, -0.25, [0.6, 0.57, 0.5]); ribbon(conc, A, C, -1.7, -1.3, 1.7, -1.3, [0.45, 0.43, 0.4]);
      for (const s of [-1, 1]) { ribbon(prop, A, C, s * 1.72, -1.5, s * 1.72, 0.35, rust); ribbon(prop, A, C, s * 1.62, -0.25, s * 1.62, 0.35, rust); ribbon(prop, A, C, s > 0 ? 1.8 : -1.55, 0.35, s > 0 ? 1.55 : -1.8, 0.35, [0.2, 0.12, 0.07]); box(prop, ...V(A, s * 1.8, -1.5), 0.12, 0.2, 1.85, yaw, [0.1, 0.06, 0.04]); }
    } else if (!on) { ribbon(conc, A, C, 1.5, -0.03, -1.5, -0.03, GRAVEL); for (const s of [-1, 1]) ribbon(conc, A, C, 1.5 * s, -0.03, 2.6 * s, -Math.max(0.5, A.lift + 0.5), GRAVEL); }
    if (!on) for (let k = 0; k < 3; k++) { const t = k / 3; box(prop, mix(A.x, C.x, t), mix(A.y, C.y, t) - 0.12, mix(A.z, C.z, t), 2.4, 0.3, 0.12, yaw, [0.09, 0.065, 0.045]); }
    for (const s of [-0.75, 0.75]) { const h = on ? 0.1 : 0.16; ribbon(prop, A, C, s + 0.06, h, s - 0.06, h, [0.3, 0.27, 0.24]); for (const e of [-0.06, 0.06]) ribbon(prop, A, C, s + e, 0, s + e, h, [0.14, 0.09, 0.06]); }
  }
  const end = T.at(-1); box(prop, end.x, end.y, end.z, 3, 0.8, 1.4, yawOf(end), [0.85, 0.6, 0.12]); // buffer stop
  return B;
}
