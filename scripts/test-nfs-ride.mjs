// The wheels stay on the ground while the body moves over them, and a gamepad asks for the right things. Run: node scripts/test-nfs-ride.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ground, land, roads, roadsNear, solidsNear, waterMask } from '../src/nfs/city.js';
import { CARS, carById } from '../src/nfs/garage.js';
import { makeCar, stepCar } from '../src/nfs/physics.js';
import { AT, DOWN, UP, makeRide, stepRide } from '../src/nfs/ride.js';

const dt = 1 / 120, idle = { gas: 0, brake: 0, steer: 0, hand: false, nitro: false };
/** How far each wheel is from the ground, drawn as Game.jsx and Gtr.jsx draw it */
const gaps = (c, s) => AT.map(([x, z], i) => { const a = Math.sin(c.yaw), b = Math.cos(c.yaw); return c.y + s.heave + Math.tan(c.roll + s.roll) * x - Math.tan(c.pitch + s.pitch) * z + s.wheels[i] - ground(c.x + x * b + z * a, c.z - x * a + z * b, c.y).y; });

let seen = 0, off = 0, most = 0; const travel = {};
for (const car of CARS) {
  const main = roads.find((r) => r.name === 'Main Street').samples, p = main[main.length >> 1], c = makeCar({ x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) }, car), s = makeRide(c); let low = 0, high = 0, lean = 0;
  for (let i = 0; i < 120 * 14; i++) {
    const t = i * dt; stepCar(c, { ...idle, gas: t < 9 ? 1 : 0, brake: t > 9 && t < 11 ? 1 : 0, steer: t < 2 || t > 8 ? 0 : Math.sin(t * 2.4) * 0.7 }, dt); stepRide(s, c, dt, true);
    assert.ok([s.heave, s.pitch, s.roll, ...s.wheels].every(Number.isFinite), car.id); assert.ok(Math.min(...s.wheels) >= -DOWN - 1e-9 && Math.max(...s.wheels) <= UP + 1e-9, `${car.id}: a wheel left its arch`);
    lean = Math.max(lean, Math.abs(s.roll)); low = Math.min(low, ...s.wheels); high = Math.max(high, ...s.wheels);
    if (c.grounded) for (const g of gaps(c, s)) { seen++; if (Math.abs(g) > 0.03) off++; most = Math.max(most, Math.abs(g)); }
  }
  for (let i = 0; i < 240; i++) { c.vx = c.vz = c.yawRate = 0; stepCar(c, idle, dt); stepRide(s, c, dt, true); }
  assert.ok(Math.abs(s.heave) < 0.004 && Math.abs(s.pitch) < 0.002 && Math.abs(s.roll) < 0.002, `${car.id} does not come to rest`); travel[car.id] = lean;
}
assert.ok(off / seen < 0.05, `wheels off the ground ${((off / seen) * 100).toFixed(1)}% of the time`); assert.ok(travel.hellcat > travel.f40 * 1.25, 'the Challenger leans more than the F40');

// across every open slope, every wheel reaches the grass
let slopes = 0;
for (let x = -690; x < 700; x += 12) for (let z = -690; z < 400; z += 12) {
  const gx = (land(x + 2, z) - land(x - 2, z)) / 4, gz = (land(x, z + 2) - land(x, z - 2)) / 4;
  if (Math.hypot(gx, gz) < 0.05 || waterMask(x, z) > 0.01 || solidsNear(x, z).length || roadsNear(x, z, true).some((h) => h.dist < h.road.hw + 14)) continue;
  const c = makeCar({ x, z, yaw: x + z }), s = makeRide(c); for (let i = 0; i < 180; i++) { stepCar(c, idle, dt); stepRide(s, c, dt, true); } slopes++; assert.ok(Math.max(...gaps(c, s).map(Math.abs)) < 0.05, `a wheel hangs at ${x}, ${z}`);
}
assert.ok(slopes > 20, `only ${slopes} slopes`);
{ const c = makeCar({ x: -200, z: 0, yaw: Math.PI / 2 }, carById.m3), s = makeRide(c); stepCar(c, idle, dt); stepRide(s, c, dt); c.y += 3; c.grounded = false; for (let i = 0; i < 20; i++) { stepCar(c, idle, dt); stepRide(s, c, dt); } assert.ok(s.wheels.every((w) => w < -0.05), 'in the air the wheels hang down'); }

// the gamepad: gamepad.js wants a page, so only the sums are taken from it
const src = readFileSync(new URL('../src/nfs/gamepad.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace('// Buttons by', `import { slide } from ${JSON.stringify(new URL('../src/nfs/touch.js', import.meta.url).href)};\n// Buttons by`);
const { drive } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
const pad = (axes, pressed = {}) => ({ axes, buttons: Array.from({ length: 16 }, (_, i) => ({ value: pressed[i] ?? 0, pressed: !!pressed[i] })) }), all = () => true;
assert.deepEqual(drive(pad([0.03, 0, 0.1, 0], { 7: 0.02 }), all), { steer: 0, gas: 0, brake: 0, hand: false, nitro: false, look: 0 }, 'a stick at rest does nothing');
assert.equal(drive(pad([-1, 0]), all).steer, 1, 'left is left'); assert.ok(drive(pad([0.5, 0]), all).steer > -0.5, 'gentle near the middle'); assert.equal(drive(pad([0, 0], { 7: 0.4 }), all).gas, 0.4);
assert.equal(drive(pad([0, 0], { 0: 1 }), () => false).hand, false, 'the A that started the game is not a handbrake');
console.log(`${CARS.length} cars on their wheels, at most ${(most * 100).toFixed(0)} cm off and ${((off / seen) * 100).toFixed(1)}% of the time over 3 cm; ${slopes} slopes; lean ${Object.entries(travel).map(([k, v]) => `${k} ${(v * 57.3).toFixed(1)}`).join(', ')} degrees`);
