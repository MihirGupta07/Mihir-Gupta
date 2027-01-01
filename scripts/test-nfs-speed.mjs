// The speed effect follows the speed: nothing when slow, strong when fast, a burst on nitrous, and always back to rest. Run: node scripts/test-nfs-speed.mjs
import assert from 'node:assert/strict';
import { look, lens, streak, makeSpeed, stepSpeed } from '../src/nfs/speed.js';

const DT = 1 / 60, kmh = (v) => v / 3.6;
const hold = (s, v, secs, { nitrous = false, brake = false, dt = DT, each } = {}) => { for (let t = 0; t < secs; t += dt) { stepSpeed(s, v, nitrous, brake, dt); each?.(t); } return s; };
const rows = [0, 40, 80, 120, 180, 241].map((v) => { const s = hold(makeSpeed(), kmh(v), 3); return { v, streak: streak(s), shutter: s.shutter, fov: lens(s, kmh(v)) }; });
for (let i = 1; i < rows.length; i++) for (const k of ['streak', 'shutter', 'fov']) assert.ok(rows[i][k] >= rows[i - 1][k] - 1e-9, `${k} drops between ${rows[i - 1].v} and ${rows[i].v} km/h`);
const at = (v) => rows.find((r) => r.v === v);
assert.equal(at(0).streak + at(0).shutter, 0, 'blurred while parked'); assert.equal(at(40).streak, 0, 'streaks in town'); assert.ok(at(80).streak < 0.012); assert.ok(at(120).streak < at(241).streak / 3);
assert.ok(at(120).fov - at(0).fov < 5, 'the lens moves too much in normal driving'); assert.ok(at(241).fov < 75);

const v = kmh(200), s = hold(makeSpeed(), v, 3), calm = streak(s), f0 = lens(s, v);
let most = 0, wide = 0, step = 0, last = f0; hold(s, v, 3, { nitrous: true, each: (t) => { const f = lens(s, v); most = Math.max(most, streak(s)); wide = Math.max(wide, f); if (t > DT) step = Math.max(step, Math.abs(f - last)); last = f; } });
assert.ok(most > calm * 2, 'nitrous barely shows'); assert.ok(wide < 95, `${wide} degrees is a fisheye`);
let peak = streak(s), back = 0; hold(s, v, 3, { each: (t) => { assert.ok(streak(s) <= peak + 1e-9, 'it surges after the button is let go'); peak = streak(s); if (peak > calm * 1.1) back = t; } });
assert.ok(back > 0.3 && back < 1.6, `takes ${back.toFixed(2)} s to settle`); assert.ok(Math.abs(lens(s, v) - f0) < 0.1);
const b = hold(makeSpeed(), v, 3), before = streak(b); hold(b, v, 0.4, { brake: true }); assert.ok(streak(b) < before * 0.6, 'braking does not clear the view');
const slow = hold(hold(makeSpeed(), v, 2, { dt: 1 / 25 }), v, 1, { dt: 1 / 25, nitrous: true }), quick = hold(hold(makeSpeed(), v, 2), v, 1, { nitrous: true }); assert.ok(Math.abs(streak(slow) - streak(quick)) < 0.01, 'depends on the frame rate');
console.log(rows.map((r) => `${r.v} km/h: streak ${(r.streak * 100).toFixed(1)}%, lens ${r.fov.toFixed(0)}°`).join('; '), `| nitrous at 200: streak ${(calm * 100).toFixed(1)} to ${(most * 100).toFixed(1)}%, lens ${f0.toFixed(0)} to ${wide.toFixed(0)}°, gone ${back.toFixed(1)} s after`);
