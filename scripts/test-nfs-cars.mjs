// The cars to choose from: their files, the bars on the menu, and how each one drives. Run: node scripts/test-nfs-cars.mjs
import assert from 'node:assert/strict';
import { ENGINES, EFFECTS } from '../src/nfs/sounds.js';
import { readFileSync, statSync } from 'node:fs';
import { roads } from '../src/nfs/city.js';
import { CARS, CLASSES, carById, bars, step } from '../src/nfs/garage.js';
import { CFG, makeCar, stepCar, resetCar } from '../src/nfs/physics.js';
import { makeEngine } from '../src/nfs/engine.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Where the M3 ends up after ten seconds of driving from each of sixteen places, and how fast. The record is from the physics as it was before the other cars got their own
const m3Ends = (make, step, all) => Array.from({ length: 16 }, (_, n) => {
  const r = all[(n * 7) % all.length].samples, p = r[(n * 31) % (r.length - 2)], c = make({ x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) }, carById.m3);
  for (let i = 0; i < 1200; i++) { const t = i / 120 + n; step(c, { gas: t % 9 < 7 ? 1 : 0, brake: t % 9 > 8 ? 1 : 0, steer: Math.sin(t * 1.9) * (t % 5 < 3.5 ? 0.15 : 1), hand: t % 7 > 6.4, nitro: t % 11 > 9 }, 1 / 120); }
  return [c.x, c.z, c.vf].map((v) => +v.toFixed(2)).join(' ');
});
const M3_ENDS = ['47.21 -557.73 2.77', '-199.36 46.39 0.12', '149.5 190.48 0.1', '-426.53 -39.16 0.37', '-319.5 168.54 5.61', '132.42 356.26 1.13', '497.34 515.25 0.24', '541.65 -158.28 0', '21.19 -551.59 -5.29', '116.62 105.16 3.68', '-131.99 219.99 10.29', '-467.53 -266.89 16.29', '-35.27 -407.12 0.48', '217.42 307.05 0.01', '415.63 30.79 -0.26', '575.14 -14.5 0.13'];

// A wheel as it is drawn. swing: how far the tyre's edge moves sideways in one turn, in mm. out: how much of the tread faces outwards; the rest would not be drawn
await MeshoptDecoder.ready;
function wheel(g, file, i) {
  const bin = 28 + file.readUInt32LE(12), raw = (id) => { const a = g.accessors[id], v = g.bufferViews[a.bufferView], m = v.extensions?.EXT_meshopt_compression ?? v.extensions?.KHR_meshopt_compression, out = new Uint8Array(m ? m.count * m.byteStride : v.byteLength), from = bin + ((m ?? v).byteOffset ?? 0), src = file.subarray(from, from + (m ?? v).byteLength); if (m) MeshoptDecoder.decodeGltfBuffer(out, m.count, m.byteStride, src, m.mode, m.filter); else out.set(src);
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5122: Int16Array, 5121: Uint8Array, 5120: Int8Array }[a.componentType], n = { SCALAR: 1, VEC3: 3 }[a.type], step = (v.byteStride ?? m?.byteStride ?? T.BYTES_PER_ELEMENT * n) / T.BYTES_PER_ELEMENT, all = new T(out.buffer), k = a.normalized ? { 5122: 32767, 5123: 65535, 5120: 127, 5121: 255 }[a.componentType] : 1, at = (a.byteOffset ?? 0) / T.BYTES_PER_ELEMENT; return Array.from({ length: a.count * n }, (_, j) => all[at + Math.floor(j / n) * step + (j % n)] / k); };
  const top = g.nodes.findIndex((n) => n.name === `wheel${i}`), kids = [top, ...(g.nodes[top].children ?? [])].map((k) => g.nodes[k]).filter((n) => n.mesh != null), part = kids.find((n) => /^(tyre|tread)/.test(g.materials[g.meshes[n.mesh].primitives[0].material].name)), { attributes, indices } = g.meshes[part.mesh].primitives[0];
  const s = part.scale ?? [1, 1, 1], t = part.translation ?? [0, 0, 0], p = raw(attributes.POSITION).map((v, j) => v * s[j % 3] + t[j % 3]), ix = raw(indices), R = Math.max(...ix.map((j) => Math.hypot(p[j * 3 + 1], p[j * 3 + 2])));
  let good = 0, all = 0, sum = 0, tip = 0, turn = 0; // tip, turn: how much further out the tyre is at its top than at its bottom, and in front than behind
  for (let j = 0; j < ix.length; j += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => p.slice(ix[j + k] * 3, ix[j + k] * 3 + 3)), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), [x, y, z] = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3); if (Math.hypot(y, z) < R * 0.75) continue;
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], area = Math.hypot(...n), f = (n[1] * y + n[2] * z) / Math.hypot(y, z); if (Math.hypot(y, z) > R * 0.93) { all += Math.abs(f); good += Math.max(0, f); }
    const r = Math.hypot(y, z); sum += area; tip += (x * y * area) / r; turn += (x * z * area) / r;
  }
  return { swing: (4000 * Math.hypot(tip, turn)) / sum, out: good / all };
}

// the menu
assert.equal(new Set(CARS.map((c) => c.id)).size, CARS.length); assert.ok(CARS.length >= 9 && carById.m3.top === 1 && carById.m3.accel === 1 && carById.m3.grip === 1 && !carById.m3.wide, 'the M3 is what physics.js is written for');
let at = 'm3'; const met = new Set(); for (let i = 0; i < CARS.length; i++) { met.add(at); assert.equal(step(step(at, 1), -1), at); at = step(at, 1); } assert.ok(at === 'm3' && met.size === CARS.length, 'one way round meets every car');
for (const by of [1, -1]) { const kinds = new Set(); let id = 'sf90'; for (let i = 0; i < 3; i++) { id = step(id, by, true); kinds.add(carById[id].kind); } assert.equal(kinds.size, Object.keys(CLASSES).length); }
const credits = readFileSync(new URL('../public/nfs/car-LICENSE.txt', import.meta.url), 'utf8');
for (const c of CARS) {
  assert.ok(CLASSES[c.kind], c.id); for (const v of bars(c)) assert.ok(v > 0.05 && v <= 1, `${c.id}: a bar at ${v}`);
  const path = c.file.split('?')[0], file = readFileSync(new URL(`../public/nfs/${path}`, import.meta.url)); assert.ok(file.length < 2.2e6, `${c.id}: ${file.length} bytes`); assert.ok(credits.includes(path), `${c.id} needs its credit`);
  const g = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))), names = new Set(g.nodes.map((n) => n.name)); // every part Gtr.jsx asks for
  for (const n of ['body', 'lite', 'headL', 'headR', 'tailL', 'tailR', ...[0, 1, 2, 3].flatMap((i) => [`wheel${i}`, `liteWheel${i}`, `caliper${i}`])]) assert.ok(names.has(n), `${c.id}: no ${n}`);
  for (const m of g.materials) assert.ok(/^(paint|glass|redglass|lamp|tyre|tread|rim|plain|carbon|grille)(\.|$)/.test(m.name), `${c.id}: what is ${m.name}?`);
  const tris = (re) => g.nodes.filter((n) => n.mesh != null && re.test(n.name)).reduce((s, n) => s + g.accessors[g.meshes[n.mesh].primitives[0].indices].count / 3, 0);
  assert.ok(tris(/^(?!lite)/) < 150000 && tris(/^lite/) < 23000, `${c.id}: ${tris(/^(?!lite)/)} and ${tris(/^lite/)} triangles`);
  const { hubs, nose } = g.scenes[0].extras ?? {}; if (c.id !== 'm3') for (const [x, y, z, r, lean] of hubs) assert.ok(Math.abs(y - r) < 0.03 && r > 0.3 && r < 0.38 && Math.abs(x) > 0.7 && Math.abs(Math.abs(z) - CFG.wheelbase / 2) < 0.15 && lean * x >= 0 && Math.abs(lean) < 0.08, `${c.id}: wheels on the ground, where physics.js has them`);
  for (let i = 0; i < 4; i++) { const w = wheel(g, file, i); assert.ok(w.swing < 8, `${c.id}: wheel ${i} wobbles, ${w.swing.toFixed(0)} mm`); assert.ok(w.out > 0.97, `${c.id}: tyre ${i} is inside out`); }
  for (const [, , z] of [...c.tips, c.tail]) assert.ok(z < 0 && z > -2.6); if (nose) assert.ok(nose > 2.2 && nose < 2.6);
}

// the road. The car is put back after every step, so only its handling counts
const mid = roads.find((r) => r.name === 'Main Street').samples, spot = mid[mid.length >> 1], DEG = 180 / Math.PI;
function run(spec, kmh, script, secs) { const c = makeCar({ x: spot.x, z: spot.z, yaw: 0 }, spec), dt = 1 / 120, log = []; c.paved = true; c.vz = kmh / 3.6; for (let t = 0; t < secs; t += dt) { stepCar(c, { gas: 1, brake: 0, steer: 0, hand: false, nitro: false, ...script(t, c) }, dt); c.x = spot.x; c.z = spot.z; log.push({ v: Math.hypot(c.vx, c.vz) * 3.6, a: Math.atan2(c.vr, c.vf) * DEG, turn: c.yawRate, gear: c.gear, rpm: c.rpm }); } return log; }
const table = CARS.map((c) => {
  const pull = run(c, 0, () => ({}), 60), top = pull.at(-1).v, to100 = (pull.findIndex((s) => s.v > 100) + 1) / 120;
  assert.ok(Math.abs(top - CFG.top * 3.6 * c.top) < 1.5, `${c.id}: ${top} km/h`); assert.equal(pull.at(-1).gear, c.gears.length, `${c.id} never reaches its last gear`); assert.ok(pull.every((s) => s.rpm <= 1), c.id);
  const bend = Math.max(...run(c, 180, () => ({ steer: 1 }), 0.8).map((s) => (s.turn * s.v) / 3.6 / 9.81)); // in g, too fast for any car to let its tail out
  const drift = run(c, 120, (t) => ({ steer: 1, hand: t < 0.45 }), 4), [late, last] = [drift[359].a, drift[479].a]; assert.ok(last > 30 && last < 55 && Math.abs(late - last) < 3, `${c.id}: a drift that holds, not ${last}`);
  const out = run(c, 120, (t) => ({ steer: t < 2 ? 1 : 0, hand: t < 0.45 }), 4).at(-1).a; assert.ok(Math.abs(out) < 5, `${c.id}: and ends`);
  return { id: c.id, top, to100, bend };
});
for (const [k, of] of [['top', 'top'], ['grip', 'bend']]) { const a = [...CARS].sort((p, q) => p[k] - q[k]), by = Object.fromEntries(table.map((t) => [t.id, t[of]])); for (let i = 1; i < a.length; i++) assert.ok(by[a[i].id] >= by[a[i - 1].id] - 0.02, `the ${k} bar must not lie about ${a[i].id}`); }
for (const t of table) assert.ok(Math.abs(t.to100 * carById[t.id].accel - table[0].to100) < 0.06, `${t.id}: 0 to 100 in ${t.to100.toFixed(2)} s is not what its bar says. Set pull`);

// each has its own way of going
const grass = (c) => { const k = makeCar({ x: spot.x, z: spot.z, yaw: 0 }, c); for (let i = 0; i < 1500; i++) { k.paved = false; stepCar(k, { gas: 1, brake: 0, steer: 0, hand: false, nitro: false }, 1 / 120); k.x = spot.x; k.z = spot.z; } return k.vf * 3.6; };
const ways = Object.fromEntries(CARS.map((c) => [c.id, { start: run(c, 0, () => ({}), 5).findIndex((q) => q.v > 50) / 120, stop: run(c, 100, () => ({ gas: 0, brake: 1 }), 4).findIndex((q) => q.v < 1) / 120, tail: Math.max(...run(c, 60, () => ({ steer: 1 }), 2).map((q) => q.a)), lift: Math.max(...run(c, 150, () => ({ steer: 1, gas: 0 }), 1.5).map((q) => q.a)), slide: run(c, 120, (t) => ({ steer: 1, hand: t < 0.45 }), 4).at(-1).a, grass: grass(c) }]));
const best = (k, way) => Object.keys(ways).sort((a, b) => (ways[a][k] - ways[b][k]) * way)[0];
assert.equal(best('start', 1), 'gtr'); assert.equal(best('start', -1), 'f40', 'its turbos are not up yet'); assert.equal(best('stop', -1), 'hellcat'); assert.equal(best('stop', 1), 'f40'); assert.equal(best('tail', -1), 'hellcat'); assert.equal(best('slide', -1), 'hellcat');
for (const c of CARS) { const w = ways[c.id], m = ways.m3; assert.ok(w.tail < 30, `${c.id}: ${w.tail} degrees on the gas alone is a drift nobody asked for`); assert.equal(w.grass > m.grass + 5, c.drive === 'all', `${c.id} on grass`); if (c.mid && c.id !== 'sf90') assert.ok(w.lift > m.lift + 3, `${c.id}: the tail should step out on letting go of the gas`);
  const calm = run(c, 90, (t) => ({ steer: t < 1.5 ? 1 : 0 }), 4).at(-1).a; assert.ok(Math.abs(calm) < 2, `${c.id} does not straighten up`); }
assert.deepEqual(m3Ends(makeCar, stepCar, roads), M3_ENDS, 'the M3 drives differently');
const kept = makeCar(spot, carById.f40); resetCar(kept); assert.equal(kept.spec, carById.f40, 'put back on the road, it is still the same car');

// the engines: the loudest note must be the one its cylinders make
const heard = {}; const param = () => ({ value: 0, setTargetAtTime(v) { this.to = v; } }), node = () => new Proxy({}, { get: (o, k) => (o[k] ??= /^(gain|frequency|Q|detune|offset|playbackRate)$/.test(k) ? param() : k === 'setPeriodicWave' ? (w) => { o.wave = w; } : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const waves = [], made = {}; const ac = { currentTime: 0, createPeriodicWave: (re, im) => { const w = re.map((r, i) => Math.hypot(r, im[i])); waves.push(w); return w; } }; for (const k of ['Gain', 'BiquadFilter', 'Oscillator', 'WaveShaper', 'BufferSource', 'ConstantSource']) ac[`create${k}`] = () => { const n = node(); (made[k] ??= []).push(n); return n; };
const eng = makeEngine(ac, null, {}), stock = waves.slice(0, 2); for (const c of CARS) { waves.length = 0; eng.voice(c); eng(0.5, 1, 30, false); const w = waves[0]; heard[c.id] = w.indexOf(Math.max(...w)); assert.equal(heard[c.id], c.cyl, c.id); if (c.id === 'm3') for (const i of [0, 1]) assert.ok(waves[i].every((v, k) => Math.abs(v - stock[i][k]) < 1e-5), 'the M3 sounds as it did'); }
console.log(table.map((t) => `${t.id.padEnd(11)} ${t.top.toFixed(0)} km/h, 0-100 in ${t.to100.toFixed(1)} s, ${t.bend.toFixed(2)} g, ${carById[t.id].cyl} cylinders`).join('\n'));

// ---------- the recordings ----------
// The sheets are 112 kbit/s throughout, so their size says how long they are
const long = (name) => (statSync(new URL(`../public/nfs/sound/${name}.mp3`, import.meta.url)).size * 8) / 112000;
for (const [name, rows] of Object.entries(ENGINES)) {
  const users = CARS.filter((c) => c.sound === name), turn = 1e-2; assert.ok(users.length, `${name}: no car sounds like it`);
  rows.forEach(([hz, at, len], i) => {
    assert.ok(Math.abs(hz * len - Math.round(hz * len)) < turn, `${name} ${hz}: the loop does not hold whole firings, so it would slip out of step`);
    assert.ok(!i || (hz > rows[i - 1][0] * 1.02 && at > rows[i - 1][1] + rows[i - 1][2]), `${name} ${hz}: out of order`); assert.ok(at + len < long(name), `${name} ${hz}: past the end of the sheet`);
  });
  for (const c of users) assert.ok((c.red / 120) * c.cyl < rows.at(-1)[0] * 1.45, `${c.id}: its red line is far above anything recorded`);
}
for (const c of CARS) assert.ok(ENGINES[c.sound], `${c.id}: no recording`);
for (const [name, all] of Object.entries(EFFECTS)) for (const [at, len] of all) assert.ok(at + len < long('fx'), `${name}: past the end of the sheet`);
console.log(`${Object.keys(ENGINES).length} engines recorded, at ${Object.values(ENGINES).map((r) => r.length).join(', ')} speeds`);
{ // at any speed no more than two loops are heard, the nearest ones, and they run at the speed of the engine
  const car = carById.hellcat, rows = ENGINES[car.sound], e = makeEngine(ac, null, {}); e.voice(car); made.Gain.length = 0; e.record({}, rows);
  for (let rpm = 0; rpm <= 1; rpm += 0.05) {
    e(rpm, 1, 30, false); const fire = ((900 + rpm * (car.red - 900)) / 120) * car.cyl, on = rows.map((_, i) => made.Gain[i * 2].gain.to ?? 0), loud = on.flatMap((v, i) => (v > 0.01 ? [i] : []));
    assert.ok(loud.length && loud.length <= 2 && loud.at(-1) - loud[0] < 2, `${fire.toFixed(0)}: ${loud.length} loops at once`); assert.ok(rows[loud[0]][0] < fire * 1.1 && rows[loud.at(-1)][0] > fire / 1.35, `${fire.toFixed(0)}: the wrong loops`);
    assert.ok(Math.abs(made.ConstantSource.at(-1).offset.to / fire - 1) < 0.01); rows.forEach(([hz], i) => assert.equal(made.Gain[i * 2 + 1].gain.value, 1 / hz));
  }
}
