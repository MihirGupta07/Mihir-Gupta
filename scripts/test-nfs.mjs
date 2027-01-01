// Drives the real car around the real city, headless. Run: node scripts/test-nfs.mjs
import assert from 'node:assert/strict';
import * as C from '../src/nfs/city.js';
import { makeCar, stepCar, resetCar, inWater } from '../src/nfs/physics.js';
import { WEATHER } from '../src/nfs/weather.js';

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

// --- the network holds together ---
for (const [k, es] of Object.entries(C.adj)) assert.ok(es.length > 1 || k === 'pK' || k === 'pW', `${k} is a dead end`); // those two are the car park doors
const all = [...C.roads, C.railway]; let over = 0;
for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) for (let a = 1; a < all[i].samples.length; a++) for (let b = 1; b < all[j].samples.length; b++) {
  const p = all[i].samples[a - 1], q = all[i].samples[a], u = all[j].samples[b - 1], v = all[j].samples[b];
  if (Math.abs(p.x - u.x) > 15 || Math.abs(p.z - u.z) > 15) continue;
  const d = (q.x - p.x) * (v.z - u.z) - (q.z - p.z) * (v.x - u.x), m = ((u.x - p.x) * (v.z - u.z) - (u.z - p.z) * (v.x - u.x)) / d, n = ((u.x - p.x) * (q.z - p.z) - (u.z - p.z) * (q.x - p.x)) / d;
  if (!d || m < 0 || m > 1 || n < 0 || n > 1 || Object.values(C.NODES).some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 9)) continue;
  const gap = Math.abs(p.y - u.y), level = all[i].name === 'Quay Road' && all[j] === C.railway; // the one level crossing
  assert.ok(gap > 5.6 || level, `${all[i].name} runs into ${all[j].name} at ${p.x | 0},${p.z | 0}`); over++;
}
for (const r of C.roads) for (let i = 1; i < r.samples.length; i++) { const a = r.samples[i - 1], b = r.samples[i]; assert.ok(Math.abs(b.y - a.y) / (b.s - a.s) < 0.15, `${r.name} is too steep at ${a.x | 0},${a.z | 0}`); }
for (const b of C.solids) {
  if (b.kind === 'wall' || b.kind === 'none' || b.kind === 'tree') continue;
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) { const x = b.x + u * b.w * c + v * b.d * s, z = b.z - u * b.w * s + v * b.d * c; for (const h of C.roadsNear(x, z, true)) assert.ok(h.dist > h.road.hw || (h.y > b.y + b.h - 0.5 && b.kind === 'pier'), `${b.kind} stands in ${h.road.name} at ${x | 0},${z | 0}`); }
}
for (const r of C.roads) for (const o of [0, 0.4, -0.4, 0.8, -0.8]) { // no lips, holes or cracks in any lane
  let was = null;
  for (let i = 0; i + 1 < r.samples.length; i++) for (let k = 0; k < 6; k++) {
    const A = r.samples[i], B = r.samples[i + 1], t = k / 6, off = o * r.hw, x = A.x + (B.x - A.x) * t - A.tz * off, z = A.z + (B.z - A.z) * t + A.tx * off, y = A.y + (B.y - A.y) * t, now = C.ground(x, z, y + 0.3).y;
    assert.ok(Math.abs(now - y) < 0.9, `${r.name} surface is ${(now - y).toFixed(2)} m out at ${x | 0},${z | 0}`);
    if (was !== null) assert.ok(Math.abs(now - was) < 0.42, `${r.name} has a ${(now - was).toFixed(2)} m step at ${x | 0},${z | 0}`);
    was = now;
  }
}
console.log(`network: ${over} grade-separated crossings, no dead ends, no steps`);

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

let top = 0; const lane = ring.samples.map((p) => ({ x: p.x - p.tz * 5, z: p.z + p.tx * 5, y: p.y })); // the interstate has a barrier down the middle
const st = { i: 0 }, loop = [...lane, ...lane.slice(1)];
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

// --- drive every stretch of road in every direction traffic may take it ---
let stretches = 0;
for (const e of C.edges) for (const from of [e.a, e.b]) {
  if (!C.canEnter(e, from)) continue;
  const r = C.roads[e.road], off = r.ring ? 0 : r.hw * 0.45, path = [];
  for (let d = 2; d < e.len - 2; d += 3) { const p = C.pointOnEdge(e, from, d); path.push({ x: p.x - p.tz * off, z: p.z + p.tx * off, y: p.y }); }
  if (path.length < 3) continue;
  const k = makeCar({ ...path[0], yaw: Math.atan2(path[1].x - path[0].x, path[1].z - path[0].z) }), s = { i: 1 }, end = path.at(-1); k.y = path[0].y;
  let secs = 0;
  while (Math.hypot(k.x - end.x, k.z - end.z) > 7) { stepCar(k, follow(k, path, s, 20, 4), DT); secs += DT; assert.ok(secs < 60 && k.stuck < 3, `${r.name} ${from}: blocked at ${k.x | 0},${k.z | 0}, height ${k.y.toFixed(1)}`); }
  assert.ok(Math.abs(k.y - end.y) < 1.2, `${r.name} from ${from}: ended ${(k.y - end.y).toFixed(1)} m off the road`); stretches++;
}
// up the car park to the roof, back down and out the other side
const G = C.GARAGE, at = (x, z) => ({ x: G.x + x, z: G.z + z }), lap = [at(-14, 4.5), at(-20, 0), at(-20, -13), at(-8, -13), at(8, -13), at(20, -13), at(20, -4), at(14, 4.5)];
const up = [at(36, 4.5), at(20, 4.5), ...lap, ...lap, at(-6, 4.5)], down = [...lap].reverse(), out = [...up, at(6, 4.5), ...down, ...down, at(-14, 4.5), at(-32, 4.5)];
c = makeCar({ ...up[0], yaw: -Math.PI / 2 }); let roof = 0, inside = 0;
for (const p of out) { let secs = 0; while (Math.hypot(c.x - p.x, c.z - p.z) > 3.2) { const err = angle(Math.atan2(p.x - c.x, p.z - c.z) - c.yaw), want = 5 / (1 + Math.abs(err) * 2); stepCar(c, { ...none, gas: c.vf < want ? 0.6 : 0, brake: c.vf > want + 1 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, err * 3)) }, DT); secs += DT; assert.ok(secs < 30, `car park: stuck at ${(c.x - G.x).toFixed(1)},${(c.z - G.z).toFixed(1)} height ${c.y.toFixed(1)}`); } roof = Math.max(roof, c.y); inside++; }
assert.ok(roof > 6.5 && c.y < 1, `car park: reached ${roof.toFixed(1)} m, left at ${c.y.toFixed(1)} m`);
console.log(`drove ${stretches} stretches of road; car park roof at ${roof.toFixed(1)} m and back`);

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

// --- weather: every look sets the same things, or switching would leave something from the last one behind ---
const shape = (w) => JSON.stringify(Object.keys(w).sort().map((k) => [k, typeof w[k], [w[k]].flat().length]));
for (const [k, w] of Object.entries(WEATHER)) assert.equal(shape(w), shape(WEATHER.sun), `weather "${k}" does not match "sun"`);
