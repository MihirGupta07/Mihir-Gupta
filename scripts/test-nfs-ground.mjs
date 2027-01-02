// Things stand on the ground as it is, the car leans with the hill, and what looks solid is. Run: node scripts/test-nfs-ground.mjs
import assert from 'node:assert/strict';
import { boards, front, ground, land, masts, roads, solids, roadsNear, solidsNear, waterMask } from '../src/nfs/city.js';
import { props, KINDS } from '../src/nfs/dressing.js';
import { structures } from '../src/nfs/structures.js';
import { makeCar, stepCar } from '../src/nfs/physics.js';

const idle = () => ({ gas: 0, brake: 0, steer: 0, hand: false, nitro: false });
// How far each corner is from the ground, drawn the way three.js turns things: +pitch is nose down, +roll lifts the left (+x) side
const gaps = (o, a, b) => [[a, b], [a, -b], [-a, b], [-a, -b]].map(([u, v]) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); return o.y + Math.tan(o.roll ?? 0) * u - Math.tan(o.pitch ?? 0) * v - ground(o.x + u * c + v * s, o.z - u * s + v * c, o.y + 0.6).y; });

let cars = 0, slopes = 0;
for (const p of props) if (['car', 'van', 'truck', 'trailer'].includes(p.t) && p.pitch !== undefined) { const [w, d] = KINDS[p.t].hard; cars++; assert.ok(Math.max(...gaps(p, w * 0.42, d * 0.31).map(Math.abs)) < 0.08, `a ${p.t} at ${p.x | 0}, ${p.z | 0} is off the ground`); }
for (let x = -690; x < 700; x += 12) for (let z = -690; z < 400; z += 12) { // your car, across every open slope
  const gx = (land(x + 2, z) - land(x - 2, z)) / 4, gz = (land(x, z + 2) - land(x, z - 2)) / 4;
  if (Math.hypot(gx, gz) < 0.05 || waterMask(x, z) > 0.01 || solidsNear(x, z).length || roadsNear(x, z, true).some((h) => h.dist < h.road.hw + 14)) continue;
  const c = makeCar({ x, z, yaw: Math.atan2(gx, gz) + Math.PI / 2 }); for (let i = 0; i < 120; i++) stepCar(c, idle(), 1 / 120);
  slopes++; assert.ok(Math.max(...gaps(c, 0.8, 1.35).map(Math.abs)) < 0.05, `the car leans the wrong way at ${x}, ${z}`);
}
assert.ok(cars > 700 && slopes > 20, `too little was tested: ${cars} vehicles, ${slopes} slopes`);

// Driven straight at it from `far` metres away, the car must not get nearer than `least` to the middle
const ram = (name, x, z, ux, uz, far, least) => { const c = makeCar({ x: x + ux * far, z: z + uz * far, yaw: Math.atan2(-ux, -uz) }); c.vx = -ux * 20; c.vz = -uz * 20; for (let i = 0; i < 300; i++) { stepCar(c, { ...idle(), gas: 1 }, 1 / 120); assert.ok(Math.hypot(c.x - x, c.z - z) > least, `drove into the ${name}`); } };
const g = structures.find((s) => s.t === 'gasholder'); ram('gasholder', g.x, g.z, 0, 1, 32, 14);
for (const b of boards) ram('billboard', b.x - Math.sin(b.yaw) * 1.75, b.z - Math.cos(b.yaw) * 1.75, -Math.sin(b.yaw), -Math.cos(b.yaw), 7, 1.5);
for (const m of masts) ram('traffic light', m.x, m.z, -m.dx, -m.dz, 8, 1);
for (const b of solids) if (b.use === 'plaza') { const [x, z] = front(b, 0, 10.6), s = Math.sin(b.yaw), c = Math.cos(b.yaw); ram('planter', x, z, s, c, 6, 1); }
for (const r of roads) r.samples.forEach((p, i) => {
  const q = r.samples[i + 1]; if (!q || p.tunnel === q.tunnel) return;
  const t = p.tunnel ? p : q, o = p.tunnel ? 1 : -1; for (const s of [-1, 1]) ram('wall beside a tunnel', t.x - t.tz * s * (r.hw + 4.8), t.z + t.tx * s * (r.hw + 4.8), t.tx * o, t.tz * o, 14, 2);
});
for (const r of roads) for (const p of r.samples) for (const f of [-0.45, 0.45]) { // and nothing solid stands in a lane
  const x = p.x - p.tz * r.hw * f, z = p.z + p.tx * r.hw * f;
  assert.ok(!solidsNear(x, z).some((b) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return p.y < b.y + b.h && p.y + 1.4 > b.y && Math.abs(dx * c - dz * s) < b.w / 2 + 1 && Math.abs(dx * s + dz * c) < b.d / 2 + 1; }), `${r.name} is blocked at ${x | 0}, ${z | 0}`);
}
console.log(`ground: ${cars} parked vehicles on their wheels, the car level with ${slopes} slopes, tunnels and gasholder solid, lanes clear`);
