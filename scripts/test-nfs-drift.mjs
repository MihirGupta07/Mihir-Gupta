// A drift starts with the handbrake, holds on the gas at the angle the steering asks for, and ends when told to. Run: node scripts/test-nfs-drift.mjs
import assert from 'node:assert/strict';
import { roads } from '../src/nfs/city.js';
import { makeCar, stepCar } from '../src/nfs/physics.js';

const mid = roads.find((r) => r.name === 'Main Street').samples, spot = mid[mid.length >> 1], DEG = 180 / Math.PI;
// An endless flat road: the car is put back after every step, so only the handling counts. script(t) gives the input; answers [angle, speed] over time
function run(kmh, script, secs, { dt = 1 / 120, push = 0, hit = 0 } = {}) {
  const c = makeCar({ x: spot.x, z: spot.z, yaw: 0 }), log = []; c.paved = true; c.vz = kmh / 3.6; c.vx = push;
  for (let t = 0; t < secs; t += dt) { if (Math.abs(t - 2) < dt / 2) c.hit = hit; stepCar(c, { gas: 0, brake: 0, steer: 0, hand: false, nitro: false, ...script(t) }, dt); c.x = spot.x; c.z = spot.z; log.push([Math.atan2(c.vr, c.vf) * DEG, Math.hypot(c.vx, c.vz) * 3.6, c.slide]); }
  return (t) => log[Math.min(log.length - 1, Math.round(t / dt))];
}
const flick = (then) => (t) => (t < 0.45 ? { gas: 1, steer: 1, hand: true } : then(t)), into = (steer) => flick(() => ({ gas: 1, steer }));

for (const v of [80, 120, 180]) { const at = run(v, into(1), 4), [angle, speed] = at(4); assert.ok(angle > 36 && angle < 50, `${v} km/h: ${angle}`); assert.ok(Math.abs(at(3)[0] - angle) < 2, 'the angle must settle'); assert.ok(speed < v && speed > v * 0.85, `a full drift costs some speed: ${v} -> ${speed}`); }
const [light, half, full] = [0.3, 0.6, 1].map((s) => run(120, into(s), 4)(4)[0]); assert.ok(light > 8 && half > light + 7 && full > half + 7, `steering sets the angle: ${light}, ${half}, ${full}`);
const line = run(120, () => ({ gas: 1 }), 4)(4)[1]; for (const s of [0.2, 0.3, 0.45]) assert.ok(run(120, into(s), 4)(4)[1] < line, 'a slide must not be faster than driving straight');
const mirror = run(120, (t) => ({ gas: 1, steer: -1, hand: t < 0.45 }), 4)(4)[0]; assert.ok(Math.abs(mirror + full) < 0.1, 'right must be left, mirrored');
const over = (then) => run(120, flick((t) => (t < 1.5 ? { gas: 1, steer: 1 } : then)), 4);
for (const [name, then, by] of [['steering let go', { gas: 1 }, 3.6], ['all let go', {}, 2.8]]) { const at = over(then); assert.ok(Math.abs(at(by)[0]) < 5, name); assert.ok(at(2.5)[0] > -1 && at(4)[0] > -1, `${name}: no swing to the other side`); }
assert.ok(over({ gas: 1, steer: -1 })(4)[0] < -28, 'steering across swings into a drift the other way');
for (const v of [90, 120, 200]) for (let t = 0, at = run(v, () => ({ gas: 1, steer: 1, hand: true }), 1.5); t < 1.5; t += 0.1) assert.ok(Math.abs(at(t)[0]) < 85, 'the handbrake must not spin it round');
assert.ok(run(120, () => ({ gas: 1, steer: 1 }), 3)(3)[2] < 0.01, 'no drift without the handbrake'); assert.ok(run(100, () => ({ gas: 1, steer: 0.5 }), 2, { push: 9 })(2)[2] < 0.01, 'nor from a knock');
assert.ok(run(120, into(1), 3, { hit: 5 })(2.3)[2] > 0.9, 'a bin or a lamp post must not end it'); assert.ok(run(120, into(1), 3, { hit: 14 })(2.3)[2] < 0.35, 'a wall must');
const [slow, fast] = [1 / 60, 1 / 240].map((dt) => run(120, into(1), 3, { dt })(2.9)); assert.ok(Math.abs(slow[0] - fast[0]) < 2 && Math.abs(slow[1] - fast[1]) < 5, 'same car at any frame rate');
console.log(`drift: ${light.toFixed(0)}, ${half.toFixed(0)} and ${full.toFixed(0)} degrees for light, medium and full steering at 120 km/h`);
