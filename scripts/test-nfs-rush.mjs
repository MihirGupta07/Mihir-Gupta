// What counts as a near miss, and what you hear go by. Run: node scripts/test-nfs-rush.mjs
import assert from 'node:assert/strict';
import { makeRush, stepRush, MISS } from '../src/nfs/rush.js';
import { roads } from '../src/nfs/city.js';

const DT = 1 / 60;
// drive past vehicles far from any post: side is the distance between the middles, yaw which way they face
function pass({ gap = 0.6, speed = 40, yaw = 0, v = 15, knockAt = -1, hitAt = -1, times = 1, fps = 60 }) {
  const c = { x: 5000, y: 0, z: 0, yaw: 0, vx: 0, vz: speed, vf: speed, hit: 0 }, r = makeRush(), got = [];
  const cars = Array.from({ length: times }, (_, i) => ({ x: 5000 - (0.95 + 0.9 + gap), y: 0, z: 30 + i * 40, yaw, v, W: 1.8, L: 4.4, knock: 0 }));
  for (let t = 0; t < 8; t += 1 / fps) {
    c.z += speed / fps; for (const o of cars) o.z += Math.cos(yaw) * o.v / fps;
    c.hit = hitAt > 0 && Math.abs(t - hitAt) < 0.02 ? 6 : 0; if (knockAt > 0 && t > knockAt) cars[0].knock = 2;
    got.push(...stepRush(r, c, cars, 1 / fps));
  }
  return { miss: got.filter((e) => e.miss), air: got.filter((e) => e.whoosh) };
}
const one = pass({});
assert.equal(one.miss.length, 1); assert.equal(one.miss[0].oncoming, false); assert.ok(one.miss[0].nitro > 0 && one.miss[0].nitro <= 0.3);
assert.ok(one.air.length === 1 && one.air[0].side === 1, 'it passed on the right'); // x smaller, heading +z: that is the right-hand side
assert.ok(pass({ yaw: Math.PI }).miss[0].oncoming, 'facing us');
assert.ok(pass({ yaw: Math.PI }).miss[0].nitro > one.miss[0].nitro, 'oncoming pays more');
assert.equal(pass({ gap: MISS.gap + 0.3 }).miss.length, 0, 'too wide');
assert.equal(pass({ speed: 18, v: 0 }).miss.length, 0, 'too slow');
assert.equal(pass({ speed: 24, v: 15 }).miss.length, 0, 'barely overtaking');
assert.equal(pass({ knockAt: 0.1 }).miss.length, 0, 'we hit it');
assert.equal(pass({ hitAt: 30 / 25 + 0.15 }).miss.length, 0, 'we hit something else getting past');
const run = pass({ times: 4 }); assert.deepEqual(run.miss.map((m) => m.chain), [1, 2, 3, 4]); assert.ok(run.miss[3].nitro > run.miss[0].nitro);
assert.equal(pass({ fps: 24 }).miss.length, 1, 'the same at a low frame rate');

// down the outside lane of the Interstate: posts on both sides and something overhead, each heard once; standing still, silence
const S = roads[0].samples, r = makeRush(), heard = { '-1': 0, 0: 0, 1: 0 }; let at = { ...S[0] }, secs = 0;
for (let i = 1; i < S.length; i++) { const n = Math.max(1, Math.round((S[i].s - S[i - 1].s) / (60 * DT))); for (let k = 1; k <= n; k++) { const f = k / n, a = S[i - 1], b = S[i], out = roads[0].hw * 0.76; at = { x: a.x + (b.x - a.x) * f - a.tz * out, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f + a.tx * out, yaw: Math.atan2(b.x - a.x, b.z - a.z), vx: 60, vz: 0, vf: 60, hit: 0 }; secs += DT; for (const e of stepRush(r, at, [], DT)) heard[e.side]++; } }
assert.ok(heard[0] >= 11, `only ${heard[0]} things overhead`); assert.ok(heard[1] + heard[-1] > 20, 'hardly anything beside the road');
const still = { ...at, vx: 0, vf: 0 }, q = makeRush(); for (let i = 0; i < 60; i++) assert.equal(stepRush(q, still, [], DT).length, 0);
console.log(`near misses: right ones counted, wrong ones not. Interstate lap of ${secs.toFixed(0)} s: ${heard[-1]} things go by on the left, ${heard[1]} on the right, ${heard[0]} overhead`);
