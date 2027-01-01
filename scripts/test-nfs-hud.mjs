// The instruments tell the truth. Run: node scripts/test-nfs-hud.mjs
import assert from 'node:assert/strict';
import { DIAL, angle, segments, readout } from '../src/nfs/readout.js';
import { MISS } from '../src/nfs/rush.js';
import { makeCar, stepCar } from '../src/nfs/physics.js';
import { SPAWN } from '../src/nfs/city.js';

assert.equal(angle(0.5), 270, 'half revs point straight up'); assert.equal(angle(9), DIAL.to); assert.equal(angle(-1), DIAL.from);
assert.deepEqual(segments(7, 3), [0, 0, 7]); assert.deepEqual(segments(108, 3), [6, 63, 127]); assert.equal(new Set('0123456789RN'.split('').map((d) => segments(d, 1)[0])).size, 12, 'two characters look the same');
const digits = Object.fromEntries([...'0123456789'].map((d) => [segments(d, 1)[0], d])), number = (r) => Number(r.speed.map((m) => digits[m] ?? '').join('') || 0);

const c = makeCar(SPAWN), input = { gas: 1, brake: 0, steer: 0, hand: false, nitro: false }, gears = new Set(); let last = 2, top = 0;
assert.equal(readout(c, { gas: 0 }).gear, segments('N', 1)[0]);
for (let i = 0; i < 60 * 9; i++) {
  input.nitro = i > 60; stepCar(c, input, 1 / 60); const r = readout(c, input);
  assert.ok(Math.abs(number(r) - Math.hypot(c.vx, c.vz) * 3.6) <= 0.5, 'speed is wrong'); top = Math.max(top, number(r));
  assert.ok(Math.abs((r.needle - DIAL.from) / (DIAL.to - DIAL.from) - c.rpm) < 1e-9, 'revs are wrong'); assert.equal(r.nitro, c.nitro);
  if (c.boosting) { assert.equal(r.bottle, 'on'); assert.ok(r.nitro < last); } last = c.nitro; gears.add(c.gear);
}
assert.ok(gears.size > 3 && top > 120, `only ${gears.size} gears and ${top} km/h`);
assert.equal(readout(c, input, { chain: 0, since: 1 }).run, 0); assert.equal(readout(c, input, { chain: 2, since: MISS.chain / 2 }).run, 0.5);
console.log(`instruments agree with the car through ${gears.size} gears, up to ${top} km/h`);
