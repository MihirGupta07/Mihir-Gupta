// Steering on a phone: which way is left, where it rests, and that both ends of the phone work. Run: node scripts/test-nfs-touch.mjs
import assert from 'node:assert/strict';
import { slide, tilt } from '../src/nfs/touch.js';

assert.equal(slide(0), 0); assert.equal(slide(0.05), 0, 'a resting thumb must not steer');
assert.equal(slide(1), -1, 'right is negative, as in physics.js'); assert.equal(slide(-1), 1); assert.equal(slide(3), -1);
for (let x = 0.1; x < 0.94; x += 0.1) { assert.ok(slide(x + 0.05) < slide(x), 'further must mean more'); assert.equal(slide(x), -slide(-x)); }

// gamma -60: lying back a little, right side of the phone up. gamma 60: turned the other way round
assert.equal(tilt(0, -60).steer, 0); assert.equal(tilt(1, -60).steer, 0, 'a hand that shakes must not steer');
assert.ok(tilt(15, -60).steer < -0.2, 'top of the phone, on the left, goes up: right turn'); assert.ok(tilt(-15, -60).steer > 0.2);
assert.ok(tilt(15, 60).steer > 0.2, 'the other way round it is a left turn'); assert.ok(tilt(-15, 60).steer < -0.2);
assert.equal(tilt(40, -60).steer, -1); assert.equal(tilt(-40, -60).steer, 1);
const first = tilt(10, 60); assert.equal(tilt(10, 5, first.end).end, first.end, 'laid flat, it must remember which way round it was');
console.log('slider and tilt steer the right way');
