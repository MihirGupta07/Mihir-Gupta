// Runs the traffic, the train and the people on the pavements without drawing them. Run: node scripts/test-nfs-life.mjs
import assert from 'node:assert/strict';
import * as C from '../src/nfs/city.js';
import { props } from '../src/nfs/dressing.js';
import { makeCar, stepCar } from '../src/nfs/physics.js';
import { makeTraffic, stepTraffic, lane } from '../src/nfs/traffic.js';
import * as L from '../src/nfs/life.js';
import { FLEET } from '../src/nfs/scene/vehicles.js';

const DT = 1 / 60, still = { gas: 0, brake: 0, steer: 0, hand: false, nitro: false };
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const inside = (v, x, z, m = 0) => { const dx = x - v.x, dz = z - v.z, s = Math.sin(v.yaw), c = Math.cos(v.yaw); return Math.abs(dx * s + dz * c) < v.L / 2 + m && Math.abs(dx * c - dz * s) < v.W / 2 + m; };
const ends = (v) => [-1, 0, 1].map((k) => [v.x + Math.sin(v.yaw) * v.L * 0.45 * k, v.z + Math.cos(v.yaw) * v.L * 0.45 * k]);

// --- traffic keeps moving, keeps to the road, keeps its distance, and uses the whole fleet ---
const run = (at, secs, each) => { const car = makeCar(at), all = makeTraffic(34, car); for (let i = 0; i < secs / DT; i++) { const was = all.map((v) => [v.x, v.z]); stepTraffic(all, car, i * DT, DT); each(all, car, i, was); } return all; };
let off = 0, checks = 0, touch = 0, cost = performance.now(); const moved = Array(34).fill(0), kinds = new Set(), slow = Array(34).fill(0); let longest = 0;
run(C.SPAWN, 240, (all, car, i, was) => {
  all.forEach((v, k) => { moved[k] += Math.min(1, Math.hypot(v.x - was[k][0], v.z - was[k][1])); slow[k] = v.v < 0.5 ? slow[k] + DT : 0; longest = Math.max(longest, slow[k]); });
  if (i % 30) return;
  for (const v of all) { kinds.add(v.kind); checks++; if (C.kerbGap(v.x, v.z) > 1) off++; for (const o of all) if (o.id > v.id && Math.abs(o.y - v.y) < 2 && near(v, o) < 12 && ends(o).some(([x, z]) => inside(v, x, z))) touch++; }
});
cost = performance.now() - cost;
console.log(`traffic: ${kinds.size} kinds, slowest covered ${Math.min(...moved).toFixed(0)} m in 240 s, longest wait ${longest.toFixed(0)} s, off-road ${((off / checks) * 100).toFixed(1)}%, overlapping ${((touch / checks) * 100).toFixed(1)}%, ${(cost / 240 / 60).toFixed(3)} ms a step`);
assert.ok(Math.min(...moved) > 500, 'a traffic vehicle got stuck'); assert.ok(longest < 40, 'queued for too long');
let worst = 0, sum = 0; // one pair stuck for a minute is 3% of a sample, and where that happens is luck: over five rolls of the dice the average was 0.2 to 1.3%
for (const [x, z] of [[0, 0], [277, -187], [-300, 420], [-400, -120], [440, 60]]) { // the player stopped in a junction, or right across the road: nobody waits for ever, and they do not drive through each other
  let most = 0, over = 0, seen = 0;
  run({ x, z, yaw: 0 }, 150, (all, car, i) => { if (i % 30) return; for (const v of all) { seen++; most = Math.max(most, v.wait); for (const o of all) if (o.id > v.id && Math.abs(o.y - v.y) < 2 && near(v, o) < 12 && ends(o).some(([a, b]) => inside(v, a, b))) over++; } });
  assert.ok(most < 45, `waited ${most.toFixed(0)} s near ${x}, ${z}`); worst = Math.max(worst, over / seen); sum += over / seen / 5;
}
assert.ok(sum < 0.02 && worst < 0.05, `overlapping: ${(sum * 100).toFixed(1)}% on average, ${(worst * 100).toFixed(1)}% at worst`);
assert.ok(off / checks < 0.03 && touch / checks < 0.02); assert.ok(kinds.size >= 11, `only ${[...kinds]}`); assert.ok([...kinds].every((k) => FLEET[k]));

// --- parked in the way, you are waited for and then driven round ---
let passed = 0, hits = 0;
for (const [e, d] of C.edges.filter((q) => ['avenue', 'boulevard', 'street'].includes(C.roads[q.road].kind) && q.len > 90).slice(0, 12).map((q) => [q, q.len / 2])) {
  const p = C.pointOnEdge(e, e.a, d), o = lane({ W: 1.78 }, e), at = { x: p.x - p.tz * o, z: p.z + p.tx * o, yaw: Math.atan2(p.tx, p.tz) };
  const car = makeCar(at), all = makeTraffic(1, { x: 0, z: 0, yaw: 0 }), v = all[0]; car.y = p.y;
  const q = C.pointOnEdge(e, e.a, d - 40); Object.assign(v, { e, from: e.a, d: d - 40, x: q.x - q.tz * o, z: q.z + q.tx * o, y: q.y, yaw: Math.atan2(q.tx, q.tz), off: o, outer: false, kind: 'sedan', L: 4.5, W: 1.78, next: e, turning: 0, think: 1 });
  for (let i = 0; i < 22 / DT; i++) { stepTraffic(all, car, i * DT, DT); stepCar(car, still, DT); hits += v.knock > 0 ? 1 : 0; if (v.e !== e || v.d > d + 12) { passed++; break; } }
}
console.log(`obstacle: ${passed} of 12 got round, ${hits} knocks`);
assert.ok(passed >= 10 && hits === 0);

// --- hit hard, a car is thrown aside, sits dazed, then drives on ---
{ const car = makeCar({ x: -60, z: 3.4, yaw: Math.PI / 2 }), all = makeTraffic(1, car), v = all[0], q = C.nearestEdge(0, 0); void q;
  const e = C.nearestEdge(-50, 0).edge; Object.assign(v, { e, from: e.a, d: 50, x: -50, z: 3.4, y: car.y, yaw: Math.PI / 2, v: 0, want: 0, mass: 1, L: 4.5, W: 1.78 }); car.vx = 25; let dazed = false;
  for (let i = 0; i < 1200; i++) { stepCar(car, { ...still, brake: i > 20 ? 1 : 0 }, 1 / 120); stepTraffic(all, car, 0, 1 / 120); dazed ||= v.daze > 0; }
  assert.ok(dazed && v.knock <= 0, 'never recovered from the crash'); assert.ok(Number.isFinite(car.x + car.z + v.x + v.z)); }

// --- the train runs its line, warns in time, and stops for a car on the track ---
assert.ok(L.crossings.length >= 1);
const q = L.crossings[0], away = makeCar({ x: 0, z: 0, yaw: 0 }); let warned = 0, turns = 0, dir = L.train.dir;
for (let i = 0; i < 400 / DT; i++) {
  L.stepTrain(DT, away); if (L.train.dir !== dir) { dir = L.train.dir; turns++; }
  warned = q.shut ? warned + DT : 0;
  if (L.wagons.some((w) => Math.abs(w.z - q.z) < w.len / 2)) assert.ok(warned > 4, `train on the crossing after ${warned.toFixed(1)} s of warning`);
}
assert.ok(turns >= 2, 'the train never came back');
L.train.s = L.TRAIN.from + 5; L.train.dir = 1; L.train.wait = 0; const parked = makeCar({ x: q.x, z: q.z, yaw: Math.PI / 2 });
for (let i = 0; i < 200 / DT; i++) { L.stepTrain(DT, parked); L.hitTrain(parked); }
assert.ok(L.train.v < 0.2 && Math.abs(parked.x - q.x) < 0.5 && q.s - L.train.s > 2, `the train pushed a parked car (${(q.s - L.train.s).toFixed(1)} m short, ${L.train.v.toFixed(1)} m/s)`);

// --- traffic waits at the crossing ---
{ const e = q.edge, o = C.roads[e.road].hw * 0.46, all = makeTraffic(1, { x: 0, z: 0, yaw: 0 }), v = all[0], p = C.pointOnEdge(e, e.a, q.d - 60), far = makeCar({ x: q.x - 30, z: q.z + 30, yaw: 0 });
  Object.assign(v, { e, from: e.a, d: q.d - 60, x: p.x - p.tz * o, z: p.z + p.tx * o, y: p.y, yaw: Math.atan2(p.tx, p.tz), off: o, kind: 'truck', L: 6.6, W: 2.4, next: e, turning: 0 }); q.shut = true;
  for (let i = 0; i < 12 / DT; i++) stepTraffic(all, far, 0, DT); const gap = q.d - v.d; assert.ok(gap > 7 && gap < 18 && v.v < 0.3, `stopped ${gap.toFixed(1)} m from the track at ${v.v.toFixed(1)} m/s`);
  q.shut = false; for (let i = 0; i < 12 / DT; i++) stepTraffic(all, far, 0, DT); assert.ok(v.e !== e || v.d > q.d + 10, 'stayed at the crossing after the train'); }

// --- people stay on the pavement, cross with the lights, keep out from under the car, and stand in whole groups ---
{ const car = makeCar(C.SPAWN), all = L.makePeople(90, car); let here = 0, n = 0, crossed = 0, time = 0, sat = 0, talked = 0;
  for (let i = 0; i < 120 / DT; i++) {
    time += DT; L.stepPeople(all, car, DT, time); for (const p of L.afoot) { crossed++; assert.ok(C.greenNS(time) !== p.zebra.ns || time % 9 < 0.3, 'someone crosses against the lights'); }
    if (i % 60 === 0) for (const p of all) { n++; if (!p.here) continue; here++; sat += p.pose === 4; talked += p.pose === 1; if (!p.walk && near(p, car) < 120) assert.ok(C.kerbGap(p.x, p.z) > 0.15, `someone is in the road at ${p.x | 0}, ${p.z | 0}`); const dx = p.x - car.x, dz = p.z - car.z, f = dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw), l = dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw); assert.ok(Math.abs(f) > 2.4 || Math.abs(l) > 1.1 || p.gone === 1, 'someone is under the car'); }
  }
  console.log(`people: ${L.paths.length} stretches of pavement, ${L.spots.length} places to stand or sit, ${L.zebras.length} crossings, ${((here / n) * 100).toFixed(0)}% out and about, ${(crossed * DT).toFixed(0)} s spent crossing`); assert.ok(here / n > 0.85 && crossed > 100 && sat && talked); }
const sound = L.soundscape(away, false); assert.ok(sound.highway && sound.works && sound.site && sound.city > L.soundscape(away, true).city);
console.log(`life: ${L.crossings.length} crossing, ${L.cowls.length} cowls, ${L.fans.length} fans, ${L.smoke.length} chimneys, ${props.filter((p) => ['car', 'van', 'truck', 'trailer'].includes(p.t)).length} parked vehicles`);
