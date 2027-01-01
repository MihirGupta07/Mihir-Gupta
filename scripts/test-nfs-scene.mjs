// Checks the parts of the renderer that can be wrong without looking wrong. Run: node scripts/test-nfs-scene.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as C from '../src/nfs/city.js';
import { buildAll, USES } from '../src/nfs/scene/buildings.js';
import { Kit, empty, at, SHOPS, FRONT, DISPLAYS, DOORS, STRIPS, PLATES, ICONS, TUBES, GLOW, tube } from '../src/nfs/scene/kit.js';
import { structures } from '../src/nfs/structures.js';
import { WORKS } from '../src/nfs/scene/works.js';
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
const walls = C.solids.filter((b) => b.hides > 6);
function blocked(e, t) {
  for (const b of walls) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), L = (x, z) => [(x - b.x) * c - (z - b.z) * s, (x - b.x) * s + (z - b.z) * c];
    const [ax, az] = L(e.x, e.z), [bx, bz] = L(t[0], t[2]), top = b.y + b.hides;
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

// --- buildings: sound geometry, the same every time, and as opaque as the occlusion test believes ---
const built = buildAll(); let near = 0, far = 0;
for (const cell of built.cells) for (const [lod, parts] of [['near', cell.near()], ['far', cell.far]]) for (const m of ['wall', 'front']) {
  const g = parts[m]; if (lod === 'near') near += g.index.length / 3; else far += g.index.length / 3;
  for (const k of ['p', 'n', 'uv', 'c']) assert.ok(g[k].every(Number.isFinite), `${k} has a hole in it`);
  for (let i = 0; i < g.n.length; i += 3) assert.ok(Math.abs(Math.hypot(g.n[i], g.n[i + 1], g.n[i + 2]) - 1) < 0.01, 'a normal without a direction blacks out the screen');
  for (let i = 0; i < g.uv.length; i++) assert.ok(g.uv[i] >= -2.01 && g.uv[i] < 256, 'uv outside the sheet');
  const X = (cell.cx + 0.5) * built.size, Z = (cell.cz + 0.5) * built.size;
  for (let i = 0; i < g.p.length; i += 3) assert.ok(Math.abs(g.p[i] - X) < 200 && Math.abs(g.p[i + 2] - Z) < 200 && Math.abs(g.p[i + 1] - 45) < 200, 'building too far from its cell');
}
assert.ok(near < 1.2e6 && far < 1.6e5, `too many triangles: ${near} near, ${far} far`);
assert.deepEqual(Object.keys(USES).filter((u) => !C.solids.some((b) => b.use === u)), [], 'a kind of building is never built');
let looks = 0;
for (const b of walls) if (b.use) {
  const out = { wall: empty(), front: empty() }, k = new Kit(out, { x: 0, y: b.fy - b.y, z: 0, yaw: 0, seed: b.seed }, false); USES[b.use](k, b, b.y + b.h - b.fy, b.y + b.core - b.fy);
  const meshes = Object.values(out).map((g) => new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)).setIndex(g.index), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  for (let i = 0; i < 6; i++) { // straight through the building, near its edges and its top
    const y = b.fy - b.y + (b.hides - (b.fy - b.y)) * [0.3, 0.6, 0.98][i % 3], side = i < 3, u = (R() < 0.5 ? -1 : 1) * 0.47;
    const ray = new THREE.Raycaster(new THREE.Vector3(...(side ? [-200, y, u * b.d] : [u * b.w, y, -200])), new THREE.Vector3(...(side ? [1, 0, 0] : [0, 0, 1])));
    looks++; assert.ok(ray.intersectObjects(meshes).length, `can see through ${b.use} at height ${y.toFixed(1)} of ${b.hides.toFixed(1)}`);
  }
}
console.log(`buildings: ${near} triangles near, ${far} far, ${looks} looks through them all stopped`);

// --- the sheet of signs and posters: every picture has a place of its own, and every shop a complete sign
const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)), pictures = [GLOW, ...TUBES.map((_, i) => tube(i)), ...each(SHOPS.length, at.sign), ...each(8, at.wide), ...each(8, at.tall), ...each(2, at.marquee), ...each(8, at.ad), ...each(8, at.way), ...each(3, at.mural), ...each(2, at.tag), ...DISPLAYS.map(at.display), ...DOORS.map(at.door), ...STRIPS.map(at.strip), ...PLATES.map(at.plate), ...ICONS.map(at.icon)];
for (const a of pictures) assert.ok(a[0] >= 0 && a[2] <= 1 && a[1] >= -2 && a[3] <= -1 - 2048 / FRONT.h, 'a sign is off the sheet');
pictures.forEach((a, i) => pictures.slice(i + 1).forEach((b) => assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], 'two signs share a place on the sheet')));
for (const s of SHOPS) assert.ok(DISPLAYS.includes(s[3]) && ['box', 'logo', 'split', 'channel', 'gilt'].includes(s[4]) && s[6] && (s[4] === 'gilt' || /^#[0-9a-f]{6}$/.test(s[7])), `${s[0]}: incomplete sign`);

// --- landmarks and bridges: nothing low over a road, and whatever a car could reach at bumper height is solid ---
let checked = 0; const loose = {}, low = {};
for (const q of structures) {
  const out = { wall: empty(), front: empty() }; WORKS[q.t](new Kit(out, { x: q.x, y: q.y, z: q.z, yaw: q.yaw, seed: q.seed }, true), q);
  for (const { p } of [out.wall, out.front]) for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [p[i], p[i + 1], p[i + 2]]; checked++;
    for (const h of C.roadsNear(x, z)) if (h.dist < h.road.hw + 0.2 && y > h.y + 0.15 && y < h.y + 5.2) low[q.t] = [x, y - h.y, z].map((v) => +v.toFixed(1));
    const g = C.ground(x, z, q.y + 1).y; if (q.t === 'pier' || q.t === 'lighthouse' || q.t === 'roofsign' || y < g + 0.3 || y > g + 1.2 || C.waterMask(x, z) > 0.02) continue;
    if (!C.solidsNear(x, z).some((b) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return Math.abs(dx * c - dz * s) < b.w / 2 + 1.1 && Math.abs(dx * s + dz * c) < b.d / 2 + 1.1; })) loose[q.t] = [x, y - g, z].map((v) => +v.toFixed(1));
  }
}
assert.deepEqual(low, {}, 'something hangs or stands in the road'); assert.deepEqual(loose, {}, 'a car could drive through part of a structure');
console.log(`structures: ${structures.length} of ${Object.keys(WORKS).length} kinds, ${checked} corners clear of the traffic`);
