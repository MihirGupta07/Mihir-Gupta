// Checks the parts of the renderer that can be wrong without looking wrong. Run: node scripts/test-nfs-scene.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as C from '../src/nfs/city.js';
import { chunk, watch, occlude, stats, STEP } from '../src/nfs/scene/stream.js';

// --- procedural generation: the same seed gives the same city, twice over ---
const again = await import('../src/nfs/city.js?again');
for (const k of ['solids', 'trees', 'lamps', 'boards']) assert.deepEqual(JSON.stringify(C[k]), JSON.stringify(again[k]), `${k} differ between runs`);

// --- quantization: every triangle survives, and no corner moves more than half a step ---
const src = new THREE.TorusKnotGeometry(120, 16, 200, 12).toNonIndexed(), cells = chunk(src, 60), P = src.attributes.position;
let tris = 0, worst = 0; const real = new Map(), key = (x, y, z) => `${Math.round(x)},${Math.round(y)},${Math.round(z)}`;
for (let i = 0; i < P.count; i++) { const k = key(P.getX(i), P.getY(i), P.getZ(i)); real.set(k, [...(real.get(k) ?? []), [P.getX(i), P.getY(i), P.getZ(i)]]); }
let bytes = 0;
for (const { geo, at } of cells) {
  tris += geo.index.count / 3; const q = geo.attributes.position;
  for (const a of [...Object.values(geo.attributes), geo.index]) bytes += a.array.byteLength;
  for (let i = 0; i < q.count; i++) {
    const v = [q.getX(i) * STEP + at[0], q.getY(i) * STEP + at[1], q.getZ(i) * STEP + at[2]]; let best = Infinity;
    for (const dx of [-0.02, 0.02]) for (const dy of [-0.02, 0.02]) for (const dz of [-0.02, 0.02]) for (const r of real.get(key(v[0] + dx, v[1] + dy, v[2] + dz)) ?? []) best = Math.min(best, Math.max(...r.map((c, k) => Math.abs(c - v[k]))));
    worst = Math.max(worst, best);
  }
}
assert.equal(tris, P.count / 3, 'lost triangles'); assert.ok(worst <= STEP / 2 + 1e-4, `corner moved ${worst} m`);
assert.ok(Math.max(...C.solids.map((b) => b.y + b.h)) < 240, 'too tall for 16-bit positions');
const before = P.count * 32;
console.log(`quantize: ${tris} triangles kept, worst error ${(worst * 1000).toFixed(1)} mm, ${(before / 1024).toFixed(0)} kB to ${(bytes / 1024).toFixed(0)} kB`);

// --- occlusion: nothing it hides may be visible. Rays from the street to points all over each hidden box must hit a building first ---
const walls = C.solids.filter((b) => b.h > 6 && !['none', 'place', 'crate', 'stack', 'tree'].includes(b.kind));
function blocked(e, t) {
  for (const b of walls) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), L = (x, z) => [(x - b.x) * c - (z - b.z) * s, (x - b.x) * s + (z - b.z) * c];
    const [ax, az] = L(e.x, e.z), [bx, bz] = L(t[0], t[2]), top = b.y + (b.h > 52 ? b.h * (0.45 + b.seed * 0.25) : b.h);
    let lo = 0, hi = 1;
    for (const [p, q, m, n] of [[ax, bx, -b.w / 2, b.w / 2], [az, bz, -b.d / 2, b.d / 2], [e.y, t[1], b.y - 30, top]]) {
      if (Math.abs(q - p) < 1e-9) { if (p < m || p > n) { hi = -1; break; } continue; }
      const u = (m - p) / (q - p), w = (n - p) / (q - p); lo = Math.max(lo, Math.min(u, w)); hi = Math.min(hi, Math.max(u, w));
    }
    if (lo <= hi) return true;
  }
  return false;
}
const R = C.rng(5), boxes = [];
for (let x = -700; x < 700; x += 100) for (let z = -700; z < 700; z += 100) { const h = 4 + R() * 30, box = new THREE.Box3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + 100, h, z + 100)), object = { visible: true }; watch(object, box, false); boxes.push({ object, box }); }
let hidden = 0, rays = 0, time = 0;
const views = 60;
for (let i = 0; i < views; i++) {
  const road = C.roads[Math.floor(R() * C.roads.length)], s = road.samples[Math.floor(R() * road.samples.length)], eye = new THREE.Vector3(s.x, s.y + 2, s.z), t0 = performance.now();
  occlude(eye, null); time += performance.now() - t0;
  assert.equal(stats.watched, boxes.length);
  for (const { object, box } of boxes) if (!object.visible) {
    hidden++;
    for (let k = 0; k < 12; k++) { // corners first, then anywhere in the box
      const f = k < 8 ? [k & 1, 1, (k >> 1) & 1] : [R(), R(), R()], t = ['x', 'y', 'z'].map((a, j) => box.min[a] + (box.max[a] - box.min[a]) * f[j]);
      rays++; assert.ok(blocked(eye, t), `visible point hidden: from ${eye.toArray().map(Math.round)} to ${t.map(Math.round)}`);
    }
  }
}
assert.ok(hidden > views * 10, 'occlusion hides almost nothing');
console.log(`occlusion: ${(hidden / views).toFixed(0)} of ${boxes.length} cells hidden per view, ${rays} rays all blocked, ${(time / views).toFixed(2)} ms per view`);
