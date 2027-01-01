// Checks the street props: models, and where the rules put them. Run: node scripts/test-nfs-props.mjs
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import process from 'node:process';
import { promisify } from 'node:util';
import { PLACES, PLAZA, kerbGap, roads, roadsNear, solids } from '../src/nfs/city.js';
import { props, wires, dirs, lots, sites, KINDS } from '../src/nfs/dressing.js';
import { buildProps, MODELS } from '../src/nfs/scene/props.js';

const hash = createHash('md5').update(JSON.stringify([props, dirs, lots])).digest('hex');
const again = promisify(execFile)(process.execPath, ['--input-type=module', '-e', "import{createHash}from'node:crypto';const{props,dirs,lots}=await import('./src/nfs/dressing.js');console.log(createHash('md5').update(JSON.stringify([props,dirs,lots])).digest('hex'))"], { cwd: new URL('..', import.meta.url) });

// --- models: sound, small, and smaller still from afar ---
assert.deepEqual(Object.keys(MODELS).sort(), Object.keys(KINDS).sort(), 'every kind needs a model and a rule');
for (const p of buildProps()) {
  const tris = {};
  for (const lod of ['near', 'far']) {
    tris[lod] = 0;
    for (const g of Object.values(p[lod])) {
      tris[lod] += g.index.length / 3; for (const k of ['p', 'n', 'uv', 'c']) assert.ok(g[k].every(Number.isFinite), `${p.name} ${k}`);
      for (let i = 0; i < g.n.length; i += 3) assert.ok(Math.abs(Math.hypot(g.n[i], g.n[i + 1], g.n[i + 2]) - 1) < 0.01, `${p.name}: a normal without a direction`);
    }
  }
  assert.ok(tris.far > 0 && tris.far <= tris.near && tris.near < (['car', 'van', 'truck'].includes(p.name) ? 1500 : 1000) && tris.far < 700, `${p.name}: ${tris.near} near, ${tris.far} far`);
}

// --- placement ---
const count = {}; for (const p of props) count[p.t] = (count[p.t] ?? 0) + 1;
assert.deepEqual(Object.keys(KINDS).filter((t) => !count[t]), [], 'a kind is never placed');
for (const p of props) {
  const k = KINDS[p.t], [w, d] = k.hard ?? (k.long ? [k.long, 0.1] : [0.1, 0.1]), c = Math.cos(p.yaw), s = Math.sin(p.yaw), name = `${p.t} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`;
  if (p.kerb !== undefined) { // on the street on purpose: clear of the lane beside it, and of junctions
    const h = roadsNear(p.x, p.z).find((q) => q.road.id === p.kerb); assert.ok(h.dist - w / 2 > Math.min(h.road.hw * 0.46 + 0.93, h.road.hw - 2.35) && h.dist + w / 2 < h.road.hw + 0.05, `${name} is in the traffic lane`);
    for (const q of roads) if (q.id !== p.kerb) assert.ok(!roadsNear(p.x, p.z).some((o) => o.road === q && o.dist < q.hw + 6), `${name} is at a junction`);
  } else for (const u of [-w / 2, 0, w / 2]) for (const v of [-d / 2, d / 2]) assert.ok(kerbGap(p.x + u * c + v * s, p.z - u * s + v * c, true) > -0.05, `${name} is on the road`);
  if (k.hard) for (const q of PLACES) { // the way in: a car's width down the middle
    const dx = q.x - q.roadX, dz = q.z - q.roadZ, l = Math.hypot(dx, dz), a = ((p.x - q.roadX) * dx + (p.z - q.roadZ) * dz) / l, b = ((p.x - q.roadX) * dz - (p.z - q.roadZ) * dx) / l;
    assert.ok(a < 0 || a > l || Math.abs(b) > 3 + Math.min(w, d) / 2, `${name} blocks the way into ${q.id}`);
  }
}
assert.ok(!lots.concat(sites).some((q) => Math.abs(q.x - PLAZA.x) < 55 && Math.abs(q.z - PLAZA.z) < 48), 'rubbish on the plaza');
const hard = props.filter((p) => KINDS[p.t].hard);
for (const p of hard) for (const b of solids) if (b.kind !== 'tree' && Math.abs(p.y - b.y) < b.h - (b.use === 'parking' ? 2 : 0)) { // cars do stand on the roofs of car parks
  const dx = p.x - b.x, dz = p.z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); assert.ok(Math.abs(dx * c - dz * s) > b.w / 2 || Math.abs(dx * s + dz * c) > b.d / 2, `${p.t} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} is inside a ${b.kind}`); }
let most = 0; for (const r of roads) for (let i = 0; i < r.samples.length; i += 12) { const q = r.samples[i]; let n = 0; for (const p of props) if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 < (KINDS[p.t].see ?? 125) ** 2) n++; most = Math.max(most, n); }
assert.ok(most < 3200, `${most} props in view, more than the renderer has slots for`);
assert.ok(sites.length >= 2 && wires.length > 50 && dirs.length > 50);
assert.equal((await again).stdout.trim(), hash, 'a second run placed things differently');
const parked = props.filter((p) => ['car', 'van', 'truck', 'trailer'].includes(p.t)); assert.ok(parked.filter((p) => p.kerb !== undefined).length > 120 && parked.length > 500);
console.log(`props: ${parked.length} parked vehicles (${parked.filter((p) => p.kerb !== undefined).length} at the kerb), ${props.length} of ${Object.keys(count).length} kinds, ${hard.length} solid, at most ${most} around the camera, ${lots.length} plots, ${dirs.length} direction signs`);
