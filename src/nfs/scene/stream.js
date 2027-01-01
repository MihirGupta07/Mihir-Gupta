// Draws less: cuts merged city geometry into cells the camera can skip, packs vertices into small integers,
// and hides cells that stand behind buildings. No React here, so Node can test it.
import * as THREE from 'three';
import { solids } from '../city.js';

// ---------- mesh quantization ----------
// Positions are whole numbers of 1/128 m from the cell's centre, and centres are whole metres, so neighbouring cells share exact edges.
export const STEP = 1 / 128, BRIGHT = 1.5; // colours go up to 1.5, stored in a byte
const int = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));

export function pack({ p, n, uv, c, index }, centre) {
  const N = p.length / 3, P = new Int16Array(N * 4), Q = new Int8Array(N * 4), g = new THREE.BufferGeometry(), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const v = P[i * 4 + k] = int((p[i * 3 + k] - centre[k]) / STEP); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; Q[i * 4 + k] = Math.round(n[i * 3 + k] * 127); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 4)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 4, true));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  if (c) { const C = new Uint8Array(N * 4).fill(255); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) C[i * 4 + k] = Math.min(255, Math.round((c[i * 3 + k] / BRIGHT) * 255)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); }
  g.setIndex(new THREE.BufferAttribute(N < 65536 ? new Uint16Array(index) : new Uint32Array(index), 1));
  const { min, max } = g.boundingBox = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)), mid = min.clone().add(max).multiplyScalar(0.5); let r = 0;
  for (let i = 0; i < N * 4; i += 4) r = Math.max(r, (P[i] - mid.x) ** 2 + (P[i + 1] - mid.y) ** 2 + (P[i + 2] - mid.z) ** 2);
  g.boundingSphere = new THREE.Sphere(mid, Math.sqrt(r));
  return { geo: g, at: centre, box: new THREE.Box3(new THREE.Vector3(...centre).addScaledVector(min, STEP), new THREE.Vector3(...centre).addScaledVector(max, STEP)) };
}

// ---------- cells ----------
export function chunk(src, size = 160) {
  const pos = src.attributes.position.array, nor = src.attributes.normal.array, uv = src.attributes.uv?.array, col = src.attributes.color?.array;
  const ix = src.index?.array, count = ix ? ix.length : pos.length / 3, cells = new Map();
  // Identical corners in a cell become one vertex. What makes them identical is written as W whole numbers, and looked up in one flat table: no strings, nothing to clean up
  const W = 12, keys = new Int32Array((count + 1) * W), at = new Int32Array(count), mask = 2 ** Math.ceil(Math.log2(count * 2 + 2)) - 1, slot = new Int32Array(mask + 1); let made = 0;
  for (let i = 0; i < count; i += 3) {
    const v0 = ix ? ix[i] : i, v1 = ix ? ix[i + 1] : i + 1, v2 = ix ? ix[i + 2] : i + 2;
    const cx = Math.floor((pos[v0 * 3] + pos[v1 * 3] + pos[v2 * 3]) / 3 / size), cz = Math.floor((pos[v0 * 3 + 2] + pos[v1 * 3 + 2] + pos[v2 * 3 + 2]) / 3 / size), cell = cx * 4096 + cz;
    let o = cells.get(cell);
    if (!o) cells.set(cell, o = { cx, cz, p: [], n: [], uv: uv && [], c: col && [], index: [] });
    for (let q = 0; q < 3; q++) {
      const j = q === 0 ? v0 : q === 1 ? v1 : v2, a = j * 3, b = j * 2, k = made * W;
      keys[k] = cell;
      for (let d = 0; d < 3; d++) { keys[k + 1 + d] = Math.round(pos[a + d] * 128); keys[k + 4 + d] = Math.round(nor[a + d] * 60); if (col) keys[k + 9 + d] = Math.round(col[a + d] * 90); }
      if (uv) { keys[k + 7] = Math.round(uv[b] * 1000); keys[k + 8] = Math.round(uv[b + 1] * 1000); }
      let h = 0; for (let d = 0; d < W; d++) h = Math.imul(h ^ keys[k + d], 0x9E3779B1) ^ (h >>> 15);
      h = (h ^ (h >>> 13)) & mask;
      let hit = -1;
      for (; slot[h]; h = (h + 1) & mask) { const s = slot[h] - 1; let d = 0; while (d < W && keys[s * W + d] === keys[k + d]) d++; if (d === W) { hit = s; break; } }
      if (hit < 0) { hit = made++; slot[h] = made; at[hit] = o.p.length / 3; o.p.push(pos[a], pos[a + 1], pos[a + 2]); o.n.push(nor[a], nor[a + 1], nor[a + 2]); if (uv) o.uv.push(uv[b], uv[b + 1]); if (col) o.c.push(col[a], col[a + 1], col[a + 2]); }
      o.index.push(at[hit]);
    }
  }
  return [...cells.values()].map((o) => { let lo = Infinity, hi = -Infinity; for (let i = 1; i < o.p.length; i += 3) { lo = Math.min(lo, o.p[i]); hi = Math.max(hi, o.p[i]); } return pack(o, [Math.round((o.cx + 0.5) * size), Math.round((lo + hi) / 2), Math.round((o.cz + 0.5) * size)]); });
}

// ---------- occlusion culling ----------
// The city is boxes standing on the ground, so what they hide can be answered with a skyline: for every compass direction,
// how high the nearer buildings reach. Anything wholly below that skyline, and further away, cannot be seen.
// A building always counts for slightly less than it covers, so a mistake shows too much and never too little.
const BINS = 720, TAU = Math.PI * 2, PER = BINS / TAU, line = new Float32Array(BINS), REACH = 330;
const blocks = solids.filter((b) => b.hides > 6).map((b) => {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  return { x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2, top: b.y + b.hides, c: [[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([p, q]) => { const x = p * b.w / 2, z = q * b.d / 2; return [b.x + x * c + z * s, b.z - x * s + z * c]; }), far: 0, tan: 0, a: 0, b: 0 };
});
const wrap = (a) => a - TAU * Math.round(a / TAU);
const span = { mid: 0, lo: 0, hi: 0, far: 0 };
function spread(xs, x, z, ex, ez) { // the angles a footprint covers, measured from its middle
  span.mid = Math.atan2(x - ex, z - ez); span.lo = span.hi = span.far = 0;
  for (let i = 0; i < 8; i += 2) { const dx = xs[i] - ex, dz = xs[i + 1] - ez, a = wrap(Math.atan2(dx, dz) - span.mid); span.lo = Math.min(span.lo, a); span.hi = Math.max(span.hi, a); span.far = Math.max(span.far, Math.hypot(dx, dz)); }
}
const near = [], things = new Set(), order = [];
export function watch(object, box, casts, reach = Infinity, from = 0) { // drawn only between from and reach metres away. Returns the function that stops watching
  const t = { object, box, casts, reach, from, d: 0, xs: [box.min.x, box.min.z, box.max.x, box.min.z, box.max.x, box.max.z, box.min.x, box.max.z] };
  things.add(t); order.push(t);
  return () => { things.delete(t); order.splice(order.indexOf(t), 1); };
}
// For a mirror pass: leaves out what is far off and low, where haze and ripples would lose it anyway. Returns the function that puts it back
export function brief(far = 320, tall = 42) {
  const off = order.filter((t) => t.d > far && t.object.visible && t.box.max.y < tall);
  for (const t of off) t.object.visible = false;
  return () => { for (const t of off) t.object.visible = true; };
}
export const stats = { hidden: 0, watched: 0 };
export function occlude(eye, shadowView) {
  near.length = 0; line.fill(-Infinity);
  for (const b of blocks) {
    const d = Math.hypot(b.x - eye.x, b.z - eye.z);
    if (d > REACH || d < b.r + 1 || b.top < eye.y) continue;
    spread(b.c, b.x, b.z, eye.x, eye.z);
    b.far = span.far; b.tan = (b.top - eye.y) / span.far; b.a = Math.ceil((span.mid + span.lo) * PER); b.b = Math.floor((span.mid + span.hi) * PER) - 1; near.push(b);
  }
  near.sort((p, q) => p.far - q.far);
  for (const t of order) t.d = Math.hypot(Math.max(t.box.min.x - eye.x, 0, eye.x - t.box.max.x), Math.max(t.box.min.z - eye.z, 0, eye.z - t.box.max.z));
  order.sort((p, q) => p.d - q.d);
  let i = 0; stats.hidden = 0; stats.watched = order.length;
  for (const t of order) {
    while (i < near.length && near[i].far < t.d) { const b = near[i++]; for (let k = b.a; k <= b.b; k++) { const j = ((k % BINS) + BINS) % BINS; if (b.tan > line[j]) line[j] = b.tan; } }
    let hidden = t.d > 25;
    if (hidden) {
      spread(t.xs, (t.box.min.x + t.box.max.x) / 2, (t.box.min.z + t.box.max.z) / 2, eye.x, eye.z);
      const up = t.box.max.y - eye.y, tan = up > 0 ? up / t.d : up / span.far;
      for (let k = Math.floor((span.mid + span.lo) * PER), e = Math.ceil((span.mid + span.hi) * PER); k <= e; k++) if (line[((k % BINS) + BINS) % BINS] < tan) { hidden = false; break; }
      if (hidden && shadowView && t.casts && shadowView.intersectsBox(t.box)) hidden = false; // out of sight, but its shadow may not be
    }
    hidden ||= t.d > t.reach || t.d <= t.from && t.from > 0;
    t.object.visible = !hidden; stats.hidden += hidden;
  }
}
