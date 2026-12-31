// Drives the real car around the real city, headless. Run: node scripts/test-nfs.mjs
import assert from 'node:assert/strict';
import * as C from '../src/nfs/city.js';
import { makeCar, stepCar, resetCar, inWater } from '../src/nfs/physics.js';

const DT = 1 / 120, none = { gas: 0, brake: 0, steer: 0, hand: false, nitro: false };
const kmh = (c) => Math.hypot(c.vx, c.vz) * 3.6;
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// --- roads: everything connects, and every district has at least two ways in ---
const seen = new Set(['g22']), todo = ['g22'];
while (todo.length) for (const e of C.adj[todo.pop()]) for (const n of [e.a, e.b]) if (!seen.has(n)) { seen.add(n); todo.push(n); }
assert.equal(seen.size, Object.keys(C.NODES).length, 'unreachable node');
const ways = {};
for (const e of C.edges) {
  const [a, b] = [e.a, e.b].map((n) => C.districtAt(C.NODES[n][0], C.NODES[n][1]));
  if (a !== b) { ways[a] = (ways[a] ?? 0) + 1; ways[b] = (ways[b] ?? 0) + 1; }
}
for (const d in C.DISTRICTS) assert.ok(ways[d] >= 2, `${d} has ${ways[d]} connections`);
for (const p of C.PLACES) {
  assert.ok(C.waterMask(p.bx, p.bz) < 0.05 && C.waterMask(p.x, p.z) < 0.05, `${p.id} is in the water`);
  assert.ok(C.kerbGap(p.x, p.z) > 0, `${p.id} prompt is on a road`);
  if (p.look !== 'billboard') for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), x = p.bx + u * p.w * c + v * p.d * s, z = p.bz - u * p.w * s + v * p.d * c;
    assert.ok(C.kerbGap(x, z) > 1, `${p.id} building overlaps a road (${C.kerbGap(x, z).toFixed(1)})`);
  }
  assert.ok(C.adj[C.nearestEdge(p.x, p.z).edge.a].length >= 1);
}

// --- handling targets from the design doc ---
const ring = C.roads[0]; // long straight-ish run; steer along it
function follow(c, path, st, max = 40, look = 9) {
  while (st.i < path.length - 1 && Math.hypot(path[st.i].x - c.x, path[st.i].z - c.z) < look + Math.abs(c.vf) * 0.28) st.i++;
  const t = path[st.i], err = angle(Math.atan2(t.x - c.x, t.z - c.z) - c.yaw);
  const want = Math.min(max, max / (1 + Math.abs(err) * 5));
  return { gas: c.vf < want ? 1 : 0, brake: c.vf > want + 3 ? 1 : 0, steer: Math.max(-1, Math.min(1, err * 2.6)), hand: false, nitro: false };
}
let c = makeCar({ x: -200, z: 0, yaw: Math.PI / 2 }), t = 0;
while (kmh(c) < 100) { stepCar(c, { ...none, gas: 1 }, DT); t += DT; assert.ok(t < 10); }
console.log('0-100 km/h', t.toFixed(2), 's');
assert.ok(t > 4 && t < 6);
let stop = 0; const x0 = c.x;
while (kmh(c) > 1) { stepCar(c, { ...none, brake: 1 }, DT); stop += DT; }
console.log('100-0 km/h', stop.toFixed(2), 's', (c.x - x0).toFixed(0), 'm');
assert.ok(stop < 3);
for (let i = 0; i < 240; i++) stepCar(c, { ...none, brake: 1 }, DT);
assert.ok(c.vf < -4, 'reverse');

let top = 0; const st = { i: 0 }, loop = [...ring.samples, ...ring.samples.slice(1)];
c = makeCar({ x: loop[0].x, z: loop[0].z, yaw: Math.PI / 2 }); c.y = loop[0].y;
let minGap = Infinity, lapT = 0;
for (; st.i < ring.samples.length + 20 && lapT < 200; lapT += DT) {
  stepCar(c, follow(c, loop, st, 80, 14), DT);
  top = Math.max(top, kmh(c));
  minGap = Math.min(minGap, c.y - C.land(c.x, c.z));
}
console.log('ring lap', lapT.toFixed(0), 's, top', top.toFixed(0), 'km/h');
assert.ok(lapT < 200, 'could not lap the ring'); assert.ok(top > 215 && top < 245);
assert.ok(minGap > -0.3, 'fell through the ground');

// --- a frame with no elapsed time must change nothing ---
c = makeCar(C.SPAWN); stepCar(c, { ...none, gas: 1 }, 0);
assert.ok([c.x, c.y, c.z, c.vy, c.yaw].every(Number.isFinite), 'zero-length step broke the car');

// --- handbrake slides, nitrous boosts ---
c = makeCar({ x: -200, z: 0, yaw: Math.PI / 2 }); c.vx = 25;
let slip = 0, plain = 0;
for (let i = 0; i < 100; i++) { stepCar(c, { ...none, gas: 1, steer: 0.8, hand: true }, DT); slip = Math.max(slip, c.slip); }
c = makeCar({ x: -200, z: 0, yaw: Math.PI / 2 }); c.vx = 25;
for (let i = 0; i < 100; i++) { stepCar(c, { ...none, gas: 1, steer: 0.8 }, DT); plain = Math.max(plain, c.slip); }
console.log('slip: handbrake', (slip * 57.3).toFixed(0), 'deg, grip', (plain * 57.3).toFixed(0), 'deg');
assert.ok(slip > 0.35 && plain < 0.2);
const run = (nitro) => { const k = makeCar({ x: -200, z: 0, yaw: Math.PI / 2 }); k.vx = 20; for (let i = 0; i < 360; i++) stepCar(k, { ...none, gas: 1, nitro }, DT); return kmh(k); };
assert.ok(run(true) > run(false) + 40, 'nitrous');

// --- drive from the spawn to every place, then on to the next ---
c = makeCar(C.SPAWN);
let total = 0;
for (const p of [...C.PLACES, C.PLACES[0]]) {
  const path = [...C.route(c.x, c.z, p.x, p.z), { x: p.x, z: p.z }], s = { i: 0 };
  let secs = 0, resets = 0, dist = 0;
  while (Math.hypot(c.x - p.x, c.z - p.z) > C.INTERACT_R - 2) {
    stepCar(c, follow(c, path, s, 22, 5), DT); secs += DT; dist += Math.abs(c.vf) * DT;
    if (c.stuck > 3) { resetCar(c); s.i = 0; path.splice(0, path.length, ...C.route(c.x, c.z, p.x, p.z), { x: p.x, z: p.z }); resets++; }
    assert.ok(!inWater(c), `${p.id}: drove into the sea at ${c.x.toFixed()},${c.z.toFixed()}`);
    assert.ok(secs < 160, `${p.id}: not reached, car at ${c.x.toFixed()},${c.z.toFixed()}`);
  }
  total += secs;
  console.log(p.id.padEnd(11), p.district.padEnd(11), `${secs.toFixed(0)}s ${dist.toFixed(0)}m`, resets ? `resets ${resets}` : '');
  assert.ok(resets <= 1, `${p.id}: got stuck ${resets} times`);
}
console.log(`ok. ${C.edges.length} edges, ${(C.edges.reduce((n, e) => n + e.len, 0) / 1000).toFixed(1)} km of road, ${C.solids.length} solids, ${C.trees.length} trees, ${C.lamps.length} lamps, tour ${total.toFixed(0)}s`);

// --- traffic keeps moving, stays near the roads and does not pile up ---
const { makeTraffic, stepTraffic } = await import('../src/nfs/traffic.js');
c = makeCar(C.SPAWN);
const cars = makeTraffic(15, c), moved = cars.map(() => 0);
let offRoad = 0, checks = 0;
for (let i = 0; i < 120 * 180; i++) {
  const was = cars.map((v) => [v.x, v.z]);
  stepTraffic(cars, c, i * DT, DT);
  cars.forEach((v, k) => { moved[k] += Math.min(1, Math.hypot(v.x - was[k][0], v.z - was[k][1])); });
  if (i % 60 === 0) for (const v of cars) { checks++; if (C.kerbGap(v.x, v.z) > 1) offRoad++; }
}
console.log(`traffic: slowest covered ${Math.min(...moved).toFixed(0)} m in 180 s, off-road ${((offRoad / checks) * 100).toFixed(1)}%`);
assert.ok(Math.min(...moved) > 400, 'a traffic car got stuck');
assert.ok(offRoad / checks < 0.03);
assert.ok(cars.every((v) => Number.isFinite(v.x + v.z + v.yaw)));
