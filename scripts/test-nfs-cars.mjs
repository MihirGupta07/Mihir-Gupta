// The cars to choose from: their files, the bars on the menu, and how each one drives. Run: node scripts/test-nfs-cars.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roads } from '../src/nfs/city.js';
import { CARS, CLASSES, carById, bars, step } from '../src/nfs/garage.js';
import { CFG, makeCar, stepCar, resetCar } from '../src/nfs/physics.js';
import { makeEngine } from '../src/nfs/engine.js';

// the menu
assert.equal(new Set(CARS.map((c) => c.id)).size, CARS.length); assert.ok(CARS.length >= 9 && carById.m3.top === 1 && carById.m3.accel === 1 && carById.m3.grip === 1 && !carById.m3.wide, 'the M3 is what physics.js is written for');
let at = 'm3'; const met = new Set(); for (let i = 0; i < CARS.length; i++) { met.add(at); assert.equal(step(step(at, 1), -1), at); at = step(at, 1); } assert.ok(at === 'm3' && met.size === CARS.length, 'one way round meets every car');
for (const by of [1, -1]) { const kinds = new Set(); let id = 'sf90'; for (let i = 0; i < 3; i++) { id = step(id, by, true); kinds.add(carById[id].kind); } assert.equal(kinds.size, Object.keys(CLASSES).length); }
const credits = readFileSync(new URL('../public/nfs/car-LICENSE.txt', import.meta.url), 'utf8');
for (const c of CARS) {
  assert.ok(CLASSES[c.kind], c.id); for (const v of bars(c)) assert.ok(v > 0.05 && v <= 1, `${c.id}: a bar at ${v}`);
  const path = c.file.split('?')[0], file = readFileSync(new URL(`../public/nfs/${path}`, import.meta.url)); assert.ok(file.length < 1.3e6, `${c.id}: ${file.length} bytes`); assert.ok(credits.includes(path), `${c.id} needs its credit`);
  const g = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))), names = new Set(g.nodes.map((n) => n.name)); // every part Gtr.jsx asks for
  for (const n of ['body', 'lite', 'headL', 'headR', 'tailL', 'tailR', ...[0, 1, 2, 3].flatMap((i) => [`wheel${i}`, `liteWheel${i}`, `caliper${i}`])]) assert.ok(names.has(n), `${c.id}: no ${n}`);
  for (const m of g.materials) assert.ok(/^(paint|glass|redglass|lamp|tyre|tread|rim|plain|carbon|grille)(\.|$)/.test(m.name), `${c.id}: what is ${m.name}?`);
  const tris = (re) => g.nodes.filter((n) => n.mesh != null && re.test(n.name)).reduce((s, n) => s + g.accessors[g.meshes[n.mesh].primitives[0].indices].count / 3, 0);
  assert.ok(tris(/^(?!lite)/) < 80000 && tris(/^lite/) < 23000, `${c.id}: ${tris(/^(?!lite)/)} and ${tris(/^lite/)} triangles`);
  const { hubs, nose } = g.scenes[0].extras ?? {}; if (c.id !== 'm3') for (const [x, y, z, r] of hubs) assert.ok(Math.abs(y - r) < 0.03 && r > 0.3 && r < 0.38 && Math.abs(x) > 0.7 && Math.abs(Math.abs(z) - CFG.wheelbase / 2) < 0.15, `${c.id}: wheels on the ground, where physics.js has them`);
  for (const [, , z] of [...c.tips, c.tail]) assert.ok(z < 0 && z > -2.6); if (nose) assert.ok(nose > 2.2 && nose < 2.6);
}

// the road. The car is put back after every step, so only its handling counts
const mid = roads.find((r) => r.name === 'Main Street').samples, spot = mid[mid.length >> 1], DEG = 180 / Math.PI;
function run(spec, kmh, script, secs) { const c = makeCar({ x: spot.x, z: spot.z, yaw: 0 }, spec), dt = 1 / 120, log = []; c.paved = true; c.vz = kmh / 3.6; for (let t = 0; t < secs; t += dt) { stepCar(c, { gas: 1, brake: 0, steer: 0, hand: false, nitro: false, ...script(t, c) }, dt); c.x = spot.x; c.z = spot.z; log.push({ v: Math.hypot(c.vx, c.vz) * 3.6, a: Math.atan2(c.vr, c.vf) * DEG, turn: c.yawRate, gear: c.gear, rpm: c.rpm }); } return log; }
const table = CARS.map((c) => {
  const pull = run(c, 0, () => ({}), 60), top = pull.at(-1).v, to100 = (pull.findIndex((s) => s.v > 100) + 1) / 120;
  assert.ok(Math.abs(top - CFG.top * 3.6 * c.top) < 1.5, `${c.id}: ${top} km/h`); assert.equal(pull.at(-1).gear, 6, c.id); assert.ok(pull.every((s) => s.rpm <= 1), c.id);
  const bend = Math.max(...run(c, 120, () => ({ steer: 1 }), 1.5).map((s) => (s.turn * s.v) / 3.6 / 9.81)); // in g
  const drift = run(c, 120, (t) => ({ steer: 1, hand: t < 0.45 }), 4), [late, last] = [drift[359].a, drift[479].a]; assert.ok(last > 30 && last < 55 && Math.abs(late - last) < 3, `${c.id}: a drift that holds, not ${last}`);
  const out = run(c, 120, (t) => ({ steer: t < 2 ? 1 : 0, hand: t < 0.45 }), 4).at(-1).a; assert.ok(Math.abs(out) < 5, `${c.id}: and ends`);
  return { id: c.id, top, to100, bend };
});
for (const [k, of] of [['top', 'top'], ['grip', 'bend']]) { const a = [...CARS].sort((p, q) => p[k] - q[k]), by = Object.fromEntries(table.map((t) => [t.id, t[of]])); for (let i = 1; i < a.length; i++) assert.ok(by[a[i].id] >= by[a[i - 1].id] - 0.02, `the ${k} bar must not lie about ${a[i].id}`); }
{ const a = [...CARS].sort((p, q) => q.accel - p.accel), by = Object.fromEntries(table.map((t) => [t.id, t.to100])); assert.ok(by[a[0].id] < by[a.at(-1).id] - 0.3, 'the quickest is quicker'); }
const kept = makeCar(spot, carById.f40); resetCar(kept); assert.equal(kept.spec, carById.f40, 'put back on the road, it is still the same car');

// the engines: the loudest note must be the one its cylinders make
const heard = {}; const param = () => ({ value: 0, setTargetAtTime() {} }), node = () => new Proxy({}, { get: (o, k) => (o[k] ??= /^(gain|frequency|Q|detune)$/.test(k) ? param() : k === 'setPeriodicWave' ? (w) => { o.wave = w; } : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const waves = []; const ac = { currentTime: 0, createPeriodicWave: (re, im) => { const w = re.map((r, i) => Math.hypot(r, im[i])); waves.push(w); return w; } }; for (const k of ['Gain', 'BiquadFilter', 'Oscillator', 'WaveShaper', 'BufferSource']) ac[`create${k}`] = node;
const eng = makeEngine(ac, null, {}), stock = waves.slice(0, 2); for (const c of CARS) { waves.length = 0; eng.voice(c); eng(0.5, 1, 30, false); const w = waves[0]; heard[c.id] = w.indexOf(Math.max(...w)); assert.equal(heard[c.id], c.cyl, c.id); if (c.id === 'm3') for (const i of [0, 1]) assert.ok(waves[i].every((v, k) => Math.abs(v - stock[i][k]) < 1e-5), 'the M3 sounds as it did'); }
console.log(table.map((t) => `${t.id.padEnd(11)} ${t.top.toFixed(0)} km/h, 0-100 in ${t.to100.toFixed(1)} s, ${t.bend.toFixed(2)} g, ${carById[t.id].cyl} cylinders`).join('\n'));
