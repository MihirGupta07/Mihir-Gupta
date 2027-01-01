// Trees and the grass at their feet. Every species shares one sheet of leaves and one bark, so near trees are two draws and far ones a third.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { compose } from './City';
import { surface, U } from './shading';
import { leafSheet, LEAVES } from './textures';
import { HASH } from './kit';
import { trees, land, roadsNear, solidsNear, waterMask, districtAt, rng } from '../city';

const std = (o, s) => surface(new THREE.MeshStandardMaterial({ roughness: 0.92, ...o }), s), C = (...l) => l.map((c) => new THREE.Color(c));
// clumps of leaves: [x, height, z, radius]. cell: which leaves. trunk: [height of the fork, radius, colour]
const SPECIES = {
  oak: { trunk: [2.3, 0.34, '#4a3826'], cell: 'broad', clumps: [[0, 5.6, 0, 1.9], [1.9, 4.5, 0.6, 1.45], [-1.8, 4.7, 0.9, 1.45], [-0.7, 4.2, -1.8, 1.4], [1.2, 5.1, -1.4, 1.4], [0.5, 4.3, 1.9, 1.35], [-0.6, 6.7, 0.3, 1.2], [-2.3, 3.9, -0.5, 1]], tint: C('#7c6a2c', '#86622a', '#66672f', '#7a5626', '#59622e') },
  maple: { trunk: [2, 0.24, '#50402f'], cell: 'broad', clumps: [[0, 5, 0, 1.75], [1.25, 4.1, 0.5, 1.25], [-1.2, 4.2, 0.6, 1.25], [0, 3.8, -1.3, 1.2], [0.1, 3.9, 1.3, 1.15], [0.2, 6.3, 0, 1.15]], tint: C('#9a5a28', '#a86a2a', '#85452a', '#9c782e', '#b0842f', '#7c5028') },
  elm: { trunk: [3.4, 0.28, '#4b3d2d'], cell: 'broad', clumps: [[0, 8, 0, 1.8], [1.9, 7.1, 0.7, 1.5], [-1.9, 7.3, 0.4, 1.5], [0.4, 6.9, -1.8, 1.4], [-0.5, 6.7, 1.8, 1.4], [0, 9.3, 0, 1.2], [2.5, 6.1, -0.4, 0.95], [-2.5, 6.2, -0.6, 0.95]], tint: C('#76752f', '#8d7a2d', '#5f6a31', '#9a7c2c') },
  birch: { trunk: [3.2, 0.13, '#b5ad9c'], cell: 'fine', clumps: [[0, 6.4, 0, 1.15], [0.7, 5, 0.3, 1], [-0.7, 5.3, -0.2, 1], [0.1, 4, -0.5, 0.85], [0, 7.7, 0.1, 0.85], [0.3, 8.6, 0, 0.55]], tint: C('#b29a34', '#a58a2e', '#8f8a38', '#c0a23c') },
  poplar: { trunk: [1.6, 0.2, '#5d5140'], cell: 'fine', clumps: [[0, 2.6, 0, 0.85], [0.1, 3.9, 0, 1.05], [-0.1, 5.2, 0.1, 1.1], [0.1, 6.5, 0, 1], [0, 7.8, 0, 0.85], [0, 9, 0, 0.65], [0, 10, 0, 0.4]], tint: C('#8b8a36', '#a08f34', '#6f7a35') },
  street: { trunk: [2.3, 0.11, '#4a3b2b'], cell: 'broad', clumps: [[0, 4.2, 0, 1.3], [0.75, 3.6, 0.3, 0.9], [-0.7, 3.7, 0.3, 0.9], [0, 3.5, -0.75, 0.85], [0, 5.1, 0, 0.85]], tint: C('#a2702a', '#8a7a30', '#a9601f', '#6c6c30') },
  pine: { trunk: [9.6, 0.24, '#493626'], tiers: [1.7, 10.6, 2.3, 13], tint: C('#5b6b3c', '#4d5f38', '#66703f') },
  fir: { trunk: [9, 0.18, '#3f3023'], tiers: [0.9, 11, 1.7, 15], tint: C('#4c6040', '#586a44', '#50603c') },
  palm: { trunk: [0], tint: C('#7d8238', '#6f7833', '#8a8540') },
};
const NAMES = Object.keys(SPECIES);

const cellUv = (name, u, v) => { const i = LEAVES.indexOf(name), [c, r] = [i % 3, Math.floor(i / 3)], e = 0.006; return [(c + e + u * (1 - 2 * e)) / 3, 1 - (r + 1 - e - v * (1 - 2 * e)) / 2]; };
const sink = () => ({ p: [], n: [], uv: [], c: [] });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function toGeo(o) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); if (o.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); if (o.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); return g; }
// two triangles; normal(p) says which way each corner faces, so a flat card can be lit as part of a round crown
function card(o, corners, cell, normal) { for (const i of [0, 1, 2, 0, 2, 3]) { const q = corners[i], n = normal(q); o.p.push(q.x, q.y, q.z); o.n.push(n.x, n.y, n.z); o.uv.push(...cellUv(cell, +(i === 1 || i === 2), +(i > 1))); } }
function limb(o, a, b, r0, r1, col, n = 6) {
  const d = b.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), P = (i, r, e) => { const t = (i / n) * 6.2832, w = V(Math.cos(t), 0, Math.sin(t)).applyQuaternion(q); return [w.clone().multiplyScalar(r).add(e), w]; };
  for (let i = 0; i < n; i++) { const A = P(i, r0, a), B = P(i + 1, r0, a), D = P(i, r1, b), E = P(i + 1, r1, b); for (const [v, m] of [A, D, E, A, E, B]) { o.p.push(v.x, v.y, v.z); o.n.push(m.x, m.y, m.z); o.c.push(col.r, col.g, col.b); } }
}
function grow(name) {
  const s = SPECIES[name], R = rng(8 + NAMES.indexOf(name)), leaf = sink(), wood = sink(), [fork, r, hue] = s.trunk, col = new THREE.Color(hue ?? '#6b5a42');
  if (s.clumps) {
    const mid = s.clumps.reduce((m, c) => m + c[1], 0) / s.clumps.length, top = V(0.06, fork, 0.04);
    limb(wood, V(0, -0.4, 0), V(0.03, 0.4, 0), r * 1.45, r, col); limb(wood, V(0.03, 0.4, 0), top, r, r * 0.72, col);
    for (const [x, y, z, w] of s.clumps) { limb(wood, top, V(x * 0.8, y - w * 0.2, z * 0.8), r * 0.42, r * 0.12, col, 4); }
    for (const [cx, cy, cz, w] of s.clumps) for (let i = 0, m = Math.round(5 + w * 6); i < m; i++) { // cards scattered over the clump, each tipped its own way
      const a = i * 2.4 + cx, h = 1 - ((i + 0.5) / m) * 1.75, f = Math.sqrt(Math.max(0, 1 - h * h)) * 0.74, at = V(cx + Math.cos(a) * f * w, cy + h * w * 0.7, cz + Math.sin(a) * f * w), k = w * (0.62 + R() * 0.26), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 1.6 - 0.8, R() * 6.28, R() * 1.2));
      card(leaf, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => V(x * k, y * k, 0).applyQuaternion(q).add(at)), s.cell, (p) => V((p.x - cx) * 1.1 + p.x * 0.35, (p.y - cy) * 1.2 + (p.y - mid) * 0.45, (p.z - cz) * 1.1 + p.z * 0.35).normalize());
    }
  } else if (s.tiers) {
    const [y0, y1, wide, n] = s.tiers; limb(wood, V(0, -0.4, 0), V(0, fork, 0), r, 0.03, col);
    for (let j = 0; j < n; j++) { const t = j / (n - 1), y = y0 + (y1 - y0) * (t * 0.94), l = wide * (1 - t) ** 0.85 + 0.28, m = t > 0.8 ? 4 : 6; for (let i = 0; i < m; i++) { // boughs in rings, drooping, shorter towards the top
      const a = (i / m) * 6.2832 + j * 1.9 + R() * 0.3, L = l * (0.85 + R() * 0.3), c = Math.cos(a), e = Math.sin(a), half = L * 0.5 + 0.16, dip = L * (0.5 + R() * 0.2), P = (q, u) => V(c * u * L - e * q * half, y + 0.45 - dip * u - Math.abs(q) * half * 0.55, e * u * L + c * q * half);
      for (const q of [-1, 1]) { const pts = [P(0, 0), P(q, 0), P(q, 1), P(0, 1)], uv = [[0.5, 0], [0.5 + q * 0.5, 0], [0.5 + q * 0.5, 1], [0.5, 1]]; for (const k of [0, 1, 2, 0, 2, 3]) { const p = pts[k], nn = V(p.x, wide * 0.8, p.z).normalize(); leaf.p.push(p.x, p.y, p.z); leaf.n.push(nn.x, nn.y, nn.z); leaf.uv.push(...cellUv('bough', ...uv[k])); } }
    } }
    for (const a of [0.4, 2]) { const c = Math.cos(a) * 0.3, e = Math.sin(a) * 0.3; card(leaf, [V(-c, y1 - 0.9, -e), V(c, y1 - 0.9, e), V(c, y1 + 0.35, e), V(-c, y1 + 0.35, -e)], 'bough', () => V(0, 1, 0)); }
  } else { // a palm: a leaning, ringed stem and feathered fronds, each folded along its middle
    let a = V(0, -0.3, 0); for (let i = 0; i < 6; i++) { const t = (i + 1) / 6, b = V(0.55 * t * t, 7.9 * t, 0), c = col.clone().multiplyScalar(i % 2 ? 0.9 : 1.08); limb(wood, a, b, i ? 0.19 - i * 0.006 : 0.3, 0.165, c, 7); a = b; }
    for (let i = 0; i < 15; i++) { const t = i * 2.4, c = Math.cos(t), e = Math.sin(t), rise = i < 5 ? 1.2 : i < 10 ? 0.45 : -0.15, L = 3 + R() * 0.5, P = (q, u) => { const d = u * L * (1 - 0.1 * u); return V(0.55 + c * d - e * q * 0.62, 7.85 + rise * u * 1.6 - u * u * 2.3 - Math.abs(q) * 0.22, e * d + c * q * 0.62); };
      for (let k = 0; k < 3; k++) for (const q of [-1, 1]) { const u0 = k / 3, u1 = (k + 1) / 3, pts = [P(0, u0), P(q, u0), P(q, u1), P(0, u1)], uv = [[0.5, u0], [0.5 + q * 0.5, u0], [0.5 + q * 0.5, u1], [0.5, u1]]; for (const w of [0, 1, 2, 0, 2, 3]) { const p = pts[w]; const nn = V((p.x - 0.55) * 0.35, 1, p.z * 0.35).normalize(); leaf.p.push(p.x, p.y, p.z); leaf.n.push(nn.x, nn.y, nn.z); leaf.uv.push(...cellUv('frond', ...uv[w])); } } }
  }
  return { leaf: toGeo(leaf), wood: toGeo(wood) };
}

// Photographs every species once, side by side; distant trees are that picture on a card that turns to face you
const CARD = [9, 12, -0.4], WIDE = 224, TALL = 299; // metres: width, height, foot. Then pixels
function photograph(gl, models, sheet) {
  const rt = new THREE.WebGLRenderTarget(WIDE * NAMES.length, TALL, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const cam = new THREE.OrthographicCamera(-CARD[0] / 2, CARD[0] / 2, CARD[1] + CARD[2], CARD[2], 0.1, 40), scene = new THREE.Scene(), before = gl.getRenderTarget(), auto = gl.autoClear, colour = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha();
  cam.position.z = 20; scene.add(new THREE.HemisphereLight('#ffffff', '#3a3a3a', 3.4));
  const leaf = new THREE.MeshLambertMaterial({ map: sheet, alphaTest: 0.4, side: THREE.DoubleSide }), bark = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) });
  const all = models.map((g) => { const o = new THREE.Group(); o.add(new THREE.Mesh(g.leaf, leaf), new THREE.Mesh(g.wood, bark)); scene.add(o); return o; });
  gl.setRenderTarget(rt); gl.setClearColor('#6b5c3a', 0); gl.clear(); gl.autoClear = false;
  all.forEach((o, i) => { all.forEach((q) => { q.visible = q === o; }); rt.viewport.set(i * WIDE, 0, WIDE, TALL); gl.setRenderTarget(rt); gl.render(scene, cam); });
  rt.viewport.set(0, 0, WIDE * NAMES.length, TALL); gl.setRenderTarget(before); gl.autoClear = auto; gl.setClearColor(colour, alpha);
  leaf.dispose(); bark.dispose(); return rt;
}

// no two alike: some broad, some drawn up tall
const build = (t) => { if (t.palm) return t.size; const a = (t.seed * 37) % 1, w = t.size * (1.12 - a * 0.3); return [w, t.size * (0.88 + a * 0.3), w]; };
const tint = (t) => { const l = SPECIES[t.kind].tint; return l[Math.floor(((t.seed * 7.7) % 1) * l.length)]; };
const POOL = 520, moved = (last, at, by) => last.distanceToSquared(at) > by * by;
export function Trees({ reach = 130 }) {
  const gl = useThree((s) => s.gl), far = useRef(), last = useRef(new THREE.Vector3(1e6, 0, 0));
  const g = useMemo(() => {
    const models = NAMES.map(grow), sheet = leafSheet(), photo = photograph(gl, models, sheet);
    const mats = { leaf: std({ map: sheet, alphaTest: 0.45, side: THREE.DoubleSide }, { sss: 1, sway: 1 }), wood: std({ vertexColors: true }, {}) };
    const near = ['leaf', 'wood'].map((part) => { const b = new THREE.BatchedMesh(POOL, models.reduce((n, m) => n + m[part].attributes.position.count, 0), 0, mats[part]), ids = models.map((m) => b.addGeometry(m[part])); for (let i = 0; i < POOL; i++) { b.addInstance(ids[0]); b.setVisibleAt(i, false); } if (part === 'leaf') b.setColorAt(0, mats.leaf.color); b.sortObjects = false; b.frustumCulled = false; b.castShadow = b.receiveShadow = true; return { b, ids }; });
    const cards = new THREE.PlaneGeometry(CARD[0], CARD[1]).translate(0, CARD[1] / 2 + CARD[2], 0), kind = new THREE.InstancedBufferAttribute(new Float32Array(trees.length), 1); cards.setAttribute('kind', kind);
    return { near, photo, cards, kind, mat: std({ map: photo.texture, alphaTest: 0.4, side: THREE.DoubleSide }, { sss: 0.7, billboard: NAMES.length }), used: 0 };
  }, [gl]);
  useLayoutEffect(() => { far.current.setColorAt(0, g.mat.color); }, [g]); // coloured from the start, or its shader is built twice
  useEffect(() => () => { g.photo.dispose(); g.near.forEach((q) => q.b.dispose()); }, [g]);
  useFrame(({ camera }) => {
    if (!moved(last.current, camera.position, 5)) return;
    last.current.copy(camera.position);
    const { x, z } = camera.position, F = far.current, [leaf, wood] = g.near; let n = 0, c = 0;
    for (const t of trees) {
      const k = (t.species ??= NAMES.indexOf(t.kind));
      if ((t.x - x) ** 2 + (t.z - z) ** 2 > reach * reach || n === POOL) { g.kind.array[c] = k; F.setMatrixAt(c, compose(t.x, t.y - 0.1, t.z, 0, build(t))); F.setColorAt(c++, tint(t)); continue; }
      const m = compose(t.x, t.y - 0.1, t.z, t.seed * 6.28, build(t)); for (const q of [leaf, wood]) { q.b.setGeometryIdAt(n, q.ids[k]); q.b.setMatrixAt(n, m); if (n >= g.used) q.b.setVisibleAt(n, true); } leaf.b.setColorAt(n++, tint(t));
    }
    for (let i = n; i < g.used; i++) for (const q of g.near) q.b.setVisibleAt(i, false);
    g.used = n; F.count = c; F.instanceMatrix.needsUpdate = F.instanceColor.needsUpdate = g.kind.needsUpdate = true;
  });
  return <><primitive object={g.near[0].b} /><primitive object={g.near[1].b} /><instancedMesh ref={far} args={[g.cards, g.mat, trees.length]} frustumCulled={false} /></>;
}

// ---------- grass ----------
// Tufts on any bare ground around the camera, made a tile at a time as you get there, and sinking into the ground at the edge of sight
const TILE = 10, CELL = 1900 / 320, TONES = { rosewood: C('#7d9140', '#93a04a', '#6b8538', '#a39a52'), camden: C('#a8a05a', '#b0a064', '#8b8a48'), highway: C('#9c9148', '#867f3e', '#a98f55'), industrial: C('#94865a', '#a08a5c') }, THICK = { rosewood: 1, camden: 0.75, highway: 0.9, industrial: 0.3, downtown: 0 };
export function Grass({ reach, density }) {
  const last = useRef(new THREE.Vector3(1e6, 0, 0)), max = Math.round(((2 * reach) / TILE + 1) ** 2 * density * 0.8);
  const g = useMemo(() => {
    const o = new THREE.InstancedBufferGeometry(), p = [], uv = [], n = [];
    for (const a of [0, 1.05, 2.1]) { const c = Math.cos(a) * 0.42, s = Math.sin(a) * 0.42; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { p.push((u * 2 - 1) * c, v * 0.42, (u * 2 - 1) * s); uv.push(...cellUv('grass', u, v)); n.push(0, 1, 0); } }
    for (const [k, a, m] of [['position', p, 3], ['uv', uv, 2], ['normal', n, 3]]) o.setAttribute(k, new THREE.Float32BufferAttribute(a, m));
    const spot = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), tone = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); spot.usage = tone.usage = THREE.DynamicDrawUsage; o.setAttribute('spot', spot); o.setAttribute('tone', tone); o.instanceCount = 0;
    return { o, spot, tone, tiles: new Map(), mat: std({ map: leafSheet(), alphaTest: 0.35, side: THREE.DoubleSide }, { sss: 0.06, blades: reach }), paved: null };
  }, [max, reach]);
  useEffect(() => () => { g.o.dispose(); g.mat.dispose(); }, [g]);
  const make = (tx, tz) => {
    const out = [], x0 = tx * TILE, z0 = tz * TILE, d = districtAt(x0 + 5, z0 + 5), far = Math.max(Math.abs(x0), -z0) > 640, m = Math.round(density * (far ? 1 : THICK[d])), corner = new Map(), id = (tx * 7919 + tz * 104729) >>> 0;
    const at = (i, j) => { const k = i * 1000 + j; let v = corner.get(k); if (v === undefined) corner.set(k, v = land(i * CELL - 950, j * CELL - 950)); return v; };
    if (m) for (let i = 0; i < m; i++) {
      const x = x0 + HASH(id, i * 4) * TILE, z = z0 + HASH(id, i * 4 + 1) * TILE, q = HASH(id, i * 4 + 2);
      if (g.paved && g.paved[(Math.floor(((z + 950) / 1900) * 1024) * 1024 + Math.floor(((x + 950) / 1900) * 1024)) * 4] > 70) continue;
      if (roadsNear(x, z, true).some((h) => h.dist < h.road.hw + (h.walk ?? 0) + (h.walk ? 0.3 : 0.9)) || waterMask(x, z) > 0 || solidsNear(x, z).some((b) => b.kind !== 'tree' && Math.abs(b.x - x) < b.w / 2 + b.d / 2 && Math.abs(b.z - z) < b.w / 2 + b.d / 2)) continue;
      const u = (x + 950) / CELL, v = (z + 950) / CELL, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv, a = at(iu, iv), b = at(iu + 1, iv), c = at(iu, iv + 1), y = fu + fv < 1 ? a + (b - a) * fu + (c - a) * fv : at(iu + 1, iv + 1) + (c - at(iu + 1, iv + 1)) * (1 - fu) + (b - at(iu + 1, iv + 1)) * (1 - fv); // the same triangles the ground is drawn with
      const col = (TONES[d] ?? TONES.rosewood)[Math.floor(q * 97) % (TONES[d] ?? TONES.rosewood).length]; out.push(x, y - 0.03, z, q * 6.28, col.r, col.g, col.b, (0.6 + HASH(id, i * 4 + 3) ** 3 * 0.8) * (d === 'rosewood' ? 0.62 : 1));
    }
    return new Float32Array(out);
  };
  useFrame(({ camera }) => {
    const { x, z } = camera.position; if (!U.uLots.value || (!moved(last.current, camera.position, 3) && !g.owing)) return;
    if (!g.paved) { const s = document.createElement('canvas'); s.width = s.height = 1024; const c = s.getContext('2d', { willReadFrequently: true }); c.drawImage(U.uLots.value.image, 0, 0, 1024, 1024); g.paved = c.getImageData(0, 0, 1024, 1024).data; }
    last.current.copy(camera.position); let n = 0, fresh = 0; g.owing = false;
    const r = Math.ceil(reach / TILE), cx = Math.floor(x / TILE), cz = Math.floor(z / TILE);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const X = (cx + i + 0.5) * TILE - x, Z = (cz + j + 0.5) * TILE - z; if (X * X + Z * Z > (reach + 7) ** 2) continue;
      const k = `${cx + i},${cz + j}`; let t = g.tiles.get(k); if (!t) { if (fresh++ > 7) { g.owing = true; continue; } t = make(cx + i, cz + j); g.tiles.set(k, t); } // a few new tiles a frame, the rest in the next ones
      for (let q = 0; q < t.length && n < max; q += 8, n++) { const a = g.spot.array, b = g.tone.array, w = n * 4; for (let e = 0; e < 4; e++) { a[w + e] = t[q + e]; b[w + e] = t[q + 4 + e]; } }
    }
    if (g.tiles.size > 600) g.tiles.clear(); // ponytail: forget everything and start again; keep the near ones if this ever shows
    g.o.instanceCount = n; g.spot.needsUpdate = g.tone.needsUpdate = true;
  });
  return <mesh geometry={g.o} material={g.mat} frustumCulled={false} receiveShadow />;
}
