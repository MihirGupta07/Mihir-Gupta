// Checks the downloaded street models against what the game believes about them. Run: node scripts/test-nfs-models.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELS, unpack } from '../src/nfs/scene/models.js';
import { Kit, empty } from '../src/nfs/scene/kit.js';
import { FLEET } from '../src/nfs/scene/vehicles.js';
import { buildProps, SIGNS, STANDS, GLASS } from '../src/nfs/scene/props.js';
import { PLATES } from '../src/nfs/scene/roads.js';

const file = readFileSync(new URL('../public/nfs/street.bin', import.meta.url)), box = (g) => [0, 1, 2].map((a) => { const v = g.p.filter((_, i) => i % 3 === a); return v.reduce(([lo, hi], q) => [Math.min(lo, q), Math.max(hi, q)], [Infinity, -Infinity]); });
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) < by, `${what}: ${a.toFixed(3)}, not ${b}`);
const draw = (f, fine) => { const out = { wall: empty(), front: empty(), cut: empty() }, k = new Kit(out, { x: 0, y: 0, z: 0, yaw: 0, seed: 0.5 }, fine); k.v = 0; k.noWheels = true; f(k); return out.wall; };
const marked = (g) => g.uv.some((u, i) => !(i % 2) && u < -19.5);

// without the file, everything is still drawn
for (const [n, f] of Object.entries(FLEET)) for (const fine of [true, false]) assert.ok(draw((k) => f.draw(k, n), fine).index.length, `${n} needs its file`);
for (const [n, f] of Object.entries(STANDS)) assert.ok(draw(f, true).index.length, `${n} needs its file`);

await unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
for (const [n, g] of Object.entries(MODELS)) {
  const c = g.p.length / 3; for (const k of ['p', 'n', 'uv', 'c']) assert.ok(g[k].every(Number.isFinite), n); assert.ok(g.index.every((i) => i < c), n);
  for (let i = 0; i < c; i++) { near(Math.hypot(...g.n.slice(i * 3, i * 3 + 3)), 1, 0.01, `${n} normal`); const [u, v] = [g.uv[i * 2], g.uv[i * 2 + 1]]; assert.ok((u === 0 && v === 0) || (u >= -21 && u <= -20 && v >= 1 && v < 11), `${n}: off the sheet at ${u}, ${v}`); }
}
let most = 0;
for (const [n, f] of Object.entries(FLEET)) if (f.real) {
  const body = box(MODELS[n]), wheel = box(MODELS[`${n} wheel`]), tris = [MODELS[n], MODELS[`${n} far`]].map((g) => g.index.length / 3); most = Math.max(most, tris[0]);
  near(body[2][1] - body[2][0], f.L, 0.15, `${n} length`); assert.ok(body[0][1] - body[0][0] >= f.W - 0.05 && body[0][1] - body[0][0] < f.W + 0.45, `${n} width, with its mirrors`); assert.ok(body[1][0] > 0.05 && body[1][0] < 0.45, `${n}: body ${body[1][0]} off the road`);
  for (const a of [1, 2]) near(wheel[a][1], 1, 0.06, `${n} wheel size`); for (const [x, r, , w] of f.wheels) assert.ok(x + w / 2 <= (body[0][1] - body[0][0]) / 2 && r > 0.25, `${n}: wheels inside the body`);
  const [x, y, ahead, back] = f.lamps; assert.ok(x < f.W / 2 && y > body[1][0] && y < body[1][1] && ahead < body[2][1] + 0.06 && back < -body[2][0] + 0.06, `${n}: lamps on the body`); assert.ok(tris[0] < 3800 && tris[1] < 1600, `${n}: ${tris} triangles`);
}
for (const n of PLATES) if (n !== 'P') assert.ok(MODELS[n] && SIGNS[n], `no model of the ${n} sign`);
for (const [n, [at, size]] of Object.entries(GLASS)) { const b = box(MODELS[n]); at.forEach((v, i) => assert.ok(v + size[i] > b[i][0] && v - size[i] < b[i][1], `${n} shines from beside itself`)); }
for (const [n, f] of Object.entries(STANDS)) assert.ok(marked(draw(f, true)) && !marked(draw(f, false)), n);
for (const n of ['bin', 'news', 'hydrant', 'dumpster', 'shelter', 'pole', 'parkSign', 'warn', 'works', 'link']) for (const p of buildProps().filter((q) => q.name === n)) assert.ok(marked(p.near.wall), `${n} ${p.v} is not using its model`);
const notes = readFileSync(new URL('../public/nfs/street-LICENSE.txt', import.meta.url), 'utf8'), menu = readFileSync(new URL('../src/nfs/ui/Menus.jsx', import.meta.url), 'utf8'), artists = new Set([...notes.matchAll(/^".*" by (.+) \(/gm)].map((m) => m[1]));
assert.equal(notes.match(/sketchfab\.com\/3d-models/g).length, 20); for (const a of artists) assert.ok(menu.includes(a), `${a} is not credited in the game`);
console.log(`models: ${Object.keys(MODELS).length} in ${(file.length / 1024).toFixed(0)} kB, vehicles up to ${most} triangles, ${artists.size} artists credited`);
