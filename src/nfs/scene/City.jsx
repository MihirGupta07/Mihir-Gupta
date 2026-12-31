import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { PROJECTS, PERSONAL_INFO } from '@/data/constants';
import {
  roads, roadsNear, land, base, joins, solids, trees, lamps, boards, signals, NODES, adj, PLACES, PLAZA, RAIL_LIFT, WATER_Y, waterMask,
  districtAt, greenNS, amber, rng, kerbGap,
} from '../city';
import { Builder } from './build';
import { surface, U } from './shading';
import { chunk, pack, watch, STEP, BRIGHT } from './stream';
import { bakeGround } from './bake';
import { roadSheet, ROADS, plainTexture, grain, facade, groundFloors, leafTexture, signTexture, posterTexture, trimSheet, atlas, TILE, TRIMS } from './textures';
import { projectFor } from '../content';
import { rig, get } from '../store';

const V = (p, off, dy = 0) => [p.x - p.tz * off, p.y + dy, p.z + p.tx * off];
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
// Draws a merged geometry as cells, each skipped when it is off screen or behind buildings
function Chunks({ geo, mat, size = 320, cast = false }) {
  const cells = useMemo(() => { if (mat.vertexColors) mat.color.setScalar(BRIGHT); return chunk(geo, size); }, [geo, mat, size]);
  return cells.map((c, i) => <Cell key={i} {...c} mat={mat} cast={cast} />);
}
function Cell({ geo, at, box, mat, cast }) {
  const ref = useRef();
  useEffect(() => watch(ref.current, box, cast), [box, cast]);
  return <mesh ref={ref} geometry={geo} material={mat} position={at} scale={STEP} castShadow={cast} receiveShadow />;
}
const layer = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 2 });

// ---------- ground ----------
// 8 x 8 cells, each at three levels of detail. Coarser levels sit slightly lower, so they never poke through a road, and skirts hide the seams.
const GRID = 320, PART = 40, LEVELS = [[1, 0, 0], [2, 0.3, 330], [8, 1, 620]]; // vertex step, sink, distance
function terrain(mat) {
  const N = GRID, S = 1900, g = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2), p = g.attributes.position;
  const col = new Float32Array(p.count * 3), c = new THREE.Color(), R = rng(4);
  const tone = { downtown: '#8d867a', industrial: '#8b7b62', rosewood: '#8a8248', camden: '#a59a6c', highway: '#8f8450' };
  const sand = new THREE.Color('#d6bf8e'), rock = new THREE.Color('#7d6f56');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = land(x, z);
    p.setY(i, y);
    c.set(tone[Math.max(Math.abs(x), -z) > 660 ? 'rosewood' : districtAt(x, z)]);
    if (y < 1 && z > 380) c.lerp(sand, Math.min(1, waterMask(x, z) * 6 + THREE.MathUtils.smoothstep(z, 540, 600)));
    c.lerp(rock, THREE.MathUtils.smoothstep(y, 30, 90)).multiplyScalar(0.9 + R() * 0.18);
    c.toArray(col, i * 3);
  }
  g.computeVertexNormals();
  const P = p.array, Q = g.attributes.normal.array, cells = [];
  const level = (cx, cz, step, sink, centre) => {
    const o = { p: [], n: [], uv: [], c: [], index: [] }, m = PART / step, add = (ix, iz, drop) => {
      const i = ((cz * PART + iz * step) * (N + 1) + cx * PART + ix * step) * 3;
      o.p.push(P[i], P[i + 1] - sink - drop, P[i + 2]); o.n.push(Q[i], Q[i + 1], Q[i + 2]); o.uv.push(P[i] / 9, P[i + 2] / 9); o.c.push(col[i], col[i + 1], col[i + 2]);
      return o.p.length / 3 - 1;
    };
    for (let z = 0; z <= m; z++) for (let x = 0; x <= m; x++) add(x, z, 0);
    const at = (x, z) => z * (m + 1) + x;
    for (let z = 0; z < m; z++) for (let x = 0; x < m; x++) o.index.push(at(x, z), at(x, z + 1), at(x + 1, z), at(x, z + 1), at(x + 1, z + 1), at(x + 1, z));
    for (const edge of [(k) => [k, 0], (k) => [k, m], (k) => [0, k], (k) => [m, k]]) for (let k = 0; k < m; k++) {
      const a = edge(k), b = edge(k + 1), A = at(...a), B = at(...b), C = add(...a, 5), D = add(...b, 5);
      o.index.push(A, B, C, B, D, C, A, C, B, B, C, D);
    }
    return pack(o, centre);
  };
  for (let cz = 0; cz < N / PART; cz++) for (let cx = 0; cx < N / PART; cx++) {
    const w = S / (N / PART), mid = [Math.round((cx + 0.5) * w - S / 2), Math.round(land((cx + 0.5) * w - S / 2, (cz + 0.5) * w - S / 2)), Math.round((cz + 0.5) * w - S / 2)], lod = new THREE.LOD();
    lod.position.set(...mid);
    let box;
    for (const [step, sink, from] of LEVELS) { const l = level(cx, cz, step, sink, mid), mesh = new THREE.Mesh(l.geo, mat); mesh.scale.setScalar(STEP); mesh.receiveShadow = true; lod.addLevel(mesh, from); box ??= l.box; }
    cells.push([lod, box]);
  }
  return cells;
}
function Terrain({ mat }) {
  const cells = useMemo(() => { mat.color.setScalar(BRIGHT); return terrain(mat); }, [mat]);
  useEffect(() => { const off = cells.map(([lod, box]) => watch(lod, box, false)); return () => off.forEach((f) => f()); }, [cells]);
  return cells.map(([lod], i) => <primitive key={i} object={lod} />);
}

function buildRoads() {
  const road = new Builder(), walk = new Builder(), conc = new Builder(), rail = conc, patch = new Builder(), paint = new Builder(), mound = new Builder(), glow = new Builder();
  for (const r of roads) {
    const S = r.samples, b = road, lane = ROADS.indexOf(r.kind), rank = (lane * 2) / 128, u0 = (lane + 0.002) / 4, u1 = (lane + 0.998) / 4;
    for (let i = 0; i + 1 < S.length; i++) {
      const A = S[i], B = S[i + 1];
      b.quad(V(A, r.hw, rank), V(B, r.hw, rank), V(B, -r.hw, rank), V(A, -r.hw, rank), undefined);
      // u across, v along: rewrite the uvs the quad helper guessed
      const n = b.uv.length, va = A.s / 12, vb = B.s / 12;
      b.uv.splice(n - 12, 12, u1, va, u1, vb, u0, vb, u1, va, u0, vb, u0, va);
      const high = A.lift > RAIL_LIFT || B.lift > RAIL_LIFT;
      if (!high && !A.tunnel) {
        const w = r.hw + (r.kind === 'highway' ? 1.6 : r.kind === 'alley' ? 0.8 : 3.4), d = -0.06, u = (B.s - A.s) / 3;
        walk.quad(V(A, w, d), V(B, w, d), V(B, -w, d), V(A, -w, d), [0, 0, u, w / 1.5]);
      }
      for (const sd of high || A.tunnel ? [-1, 1] : []) {
        const face = (o1, y1, o2, y2, bb, col, uv) => { // strip between two offsets, facing outwards for sd
          const q = [V(A, o1 * sd, y1), V(B, o1 * sd, y1), V(B, o2 * sd, y2), V(A, o2 * sd, y2)];
          sd > 0 ? bb.quad(q[1], q[0], q[3], q[2], uv, col) : bb.quad(q[0], q[1], q[2], q[3], uv, col);
        };
        const u = (B.s - A.s) / 6;
        if (A.tunnel && B.tunnel) {
          const w = r.hw + 0.2;
          face(w, 6, w, -0.3, conc, [0.86, 0.8, 0.66], [0, 0, u, 1]); // inner wall
          face(0, 7.2, w, 6, conc, [0.5, 0.47, 0.42], [0, 0, u, 2]); // ceiling
          face(w - 0.05, 1.4, w - 0.05, 1.1, paint, [0.95, 0.62, 0.12]);
          if (i % 2) face(w - 0.9, 5.9, w - 2, 6.05, glow, [1, 0.72, 0.36]);
          let prev = [r.hw + 9, -1.5]; // grassy hill over the top
          for (const [o, y] of [[r.hw + 5, 5], [r.hw, 9], [r.hw * 0.5, 11], [0, 11.6]]) { face(prev[0], prev[1], o, y, mound, [0.54, 0.51, 0.28], [0, 0, u, 1]); prev = [o, y]; }
          continue;
        }
        if (A.tunnel !== B.tunnel) continue;
        const o = r.hw, e = V(A, o * sd);
        const deep = (p) => Math.max(-1.3, -(p.y - land(p.x - p.tz * o * sd, p.z + p.tx * o * sd)) - 0.3);
        const low = A.lift < 3.2 && B.lift < 3.2 && waterMask(A.x, A.z) < 0.05;
        const ya = low ? -(A.y - land(e[0], e[2])) - 0.4 : deep(A), yb = low ? -(B.y - land(B.x, B.z)) - 0.4 : deep(B);
        const q = [[...V(A, (o + 0.35) * sd, ya)], V(B, (o + 0.35) * sd, yb), V(B, (o + 0.35) * sd, 0), V(A, (o + 0.35) * sd, 0)];
        sd > 0 ? conc.quad(q[1], q[0], q[3], q[2], [0, 0, u, 1]) : conc.quad(q[0], q[1], q[2], q[3], [0, 0, u, 1]);
        if (!low) face(0, -1.3, o + 0.35, -1.3, conc, [0.5, 0.48, 0.45], [0, 0, u, 2]); // underside
        if (joins(r, e[0], e[2], A.y)) continue;
        face(o + 0.35, 0, o + 0.35, 0.85, rail, [0.86, 0.82, 0.72], [0, 0, u * 2, 0.28]); // parapet: outside, inside, top
        const w = [V(A, (o - 0.1) * sd, 0), V(B, (o - 0.1) * sd, 0), V(B, (o - 0.1) * sd, 0.85), V(A, (o - 0.1) * sd, 0.85)];
        sd > 0 ? rail.quad(w[0], w[1], w[2], w[3], [0, 0, u * 2, 0.28]) : rail.quad(w[1], w[0], w[3], w[2], [0, 0, u * 2, 0.28]);
        const t = [V(A, (o - 0.1) * sd, 0.85), V(B, (o - 0.1) * sd, 0.85), V(B, (o + 0.35) * sd, 0.85), V(A, (o + 0.35) * sd, 0.85)];
        sd > 0 ? rail.quad(t[0], t[1], t[2], t[3], [0, 0, u * 2, 0.15]) : rail.quad(t[1], t[0], t[3], t[2], [0, 0, u * 2, 0.15]);
      }
      // piers
      if (A.lift > 3.2 && i % 5 === 0) for (const o of r.kind === 'highway' ? [-6, 6] : [0]) {
        const [x, , z] = V(A, o), gy = land(x, z), under = roadsNear(x, z).some((h) => h.road !== r && h.dist < h.road.hw + 1.5 && h.lift < 1);
        if (!under) conc.box({ x, y: gy - 1, z, w: 1.6, d: 1.6, h: A.y - gy - 0.2, yaw: Math.atan2(A.tx, A.tz) }, { tile: 6, top: false });
        if (o <= 0) conc.box({ x: A.x, y: A.y - 2.3, z: A.z, w: r.hw * 1.7, d: 1.8, h: 1.1, yaw: Math.atan2(A.tx, A.tz) }, { tile: 6 });
      }
    }
  }
  // forecourts: paving draped from the kerb to each front door
  for (const p of PLACES) {
    const dx = p.bx - p.roadX, dz = p.bz - p.roadZ, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, end = l - p.d / 2 + 1, W = Math.min(p.w / 2, 13), n = 8, m = 4;
    const at = (i, j) => { const a = 5 + ((end - 5) * i) / n, o = -W + (2 * W * j) / m, x = p.roadX + ux * a - uz * o, z = p.roadZ + uz * a + ux * o; return [x, land(x, z) + 0.07, z]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) walk.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), [j * 1.2, i, j * 1.2 + 1.2, i + 1]);
  }
  // tunnel mouths
  for (const r of roads) r.samples.forEach((p, i) => {
    const q = r.samples[i + 1];
    if (!q || p.tunnel === q.tunnel) return;
    const m = p.tunnel ? p : q, yaw = Math.atan2(m.tx, m.tz);
    for (const s of [-1, 1]) conc.box({ x: m.x - m.tz * s * (r.hw + 4.8), y: m.y - 1.5, z: m.z + m.tx * s * (r.hw + 4.8), w: 9.4, d: 1.4, h: 9.4, yaw }, { tile: 6 });
    conc.box({ x: m.x, y: m.y + 6.1, z: m.z, w: r.hw * 2 + 0.6, d: 1.4, h: 5.6, yaw }, { tile: 6 });
  });
  // plain tarmac over junctions hides the lane lines crossing each other
  for (const [k, es] of Object.entries(adj)) {
    if (es.length < 3) continue;
    const [x, z, lift] = NODES[k], y = base(x, z) + lift + 0.12 + 0.05, grid = k[0] === 'g';
    const rad = Math.max(...es.map((e) => roads[e.road].hw)) * (lift ? 1 : grid ? 1.32 : 1.2), n = 28;
    for (let i = 0; i < n; i++) {
      const p = (t, q) => [x + Math.cos(t) * q, y, z + Math.sin(t) * q], a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      patch.tri([x, y, z], p(b, rad), p(a, rad), [0.5, 0.5, 0.5 + Math.cos(b), 0.5 + Math.sin(b), 0.5 + Math.cos(a), 0.5 + Math.sin(a)]);
    }
    if (grid) for (const e of es) { // zebra and stop line
      const S = roads[e.road].samples, fwd = e.a === k, q = S[fwd ? e.i0 + 2 : e.i1 - 2], hw = roads[e.road].hw;
      const dx = Math.sign(Math.round(q.x - x)), dz = Math.sign(Math.round(q.z - z));
      if (Math.abs(dx) + Math.abs(dz) !== 1) continue;
      const bar = (along, across, l, w) => {
        const cx = x + dx * along - dz * across, cz = z + dz * along + dx * across, hx = Math.abs(dx) * l / 2 + Math.abs(dz) * w / 2, hz = Math.abs(dz) * l / 2 + Math.abs(dx) * w / 2;
        paint.quad([cx - hx, y + 0.02, cz + hz], [cx + hx, y + 0.02, cz + hz], [cx + hx, y + 0.02, cz - hz], [cx - hx, y + 0.02, cz - hz], undefined, [0.88, 0.85, 0.76]);
      };
      for (let o = -hw + 0.9; o < hw - 0.3; o += 1.25) bar(11.6, o, 2.6, 0.6);
      bar(14, -hw / 2, 0.45, hw - 0.6);
    }
  }
  // railway through the industrial district
  for (let z = -150; z < 185; z += 5) {
    const x = 455, y = land(x, z) + 0.06, on = kerbGap(x, z) < 1;
    if (!on) paint.box({ x, y, z, w: 2.7, d: 0.35, h: 0.1 }, { col: [0.32, 0.24, 0.16] });
    if (!on) paint.box({ x, y, z: z + 2.5, w: 2.7, d: 0.35, h: 0.1 }, { col: [0.32, 0.24, 0.16] });
    for (const o of [-0.75, 0.75]) paint.box({ x: x + o, y: on ? y + 0.02 : y, z: z + 2.5, w: 0.12, d: 5, h: 0.2 }, { col: [0.6, 0.55, 0.48] });
  }
  return { road, walk, conc, patch, paint, mound, glow };
}

export function Ground() {
  const m = useMemo(() => {
    const B = buildRoads(), concT = plainTexture('#b3aa98', 5, 9000, 0.09), soil = plainTexture('#e6e2d8', 1, 20000, 0.12), rough = grain(5, { bump: 0.35 });
    U.uBake.value = bakeGround();
    const soilMat = surface(std({ map: soil, vertexColors: true, ...grain(1, { size: 3, bump: 0.5, strength: 0.9 }) }), { macro: 0.5, caustic: 1, bake: 1 });
    return { soilMat, parts: [
      [B.walk.geo(), surface(std({ map: plainTexture('#a9a294', 2, 5000, 0.1, 2), side: THREE.DoubleSide, ...grain(2, { slabs: 2, bump: 0.35 }), ...layer(1) }), { macro: 0.3, wet: 0.36, bake: 1 })],
      [B.road.geo(), surface(std({ ...roadSheet(), ...layer(4) }), { macro: 0.32, wet: 0.5, bake: 1 })],
      [B.patch.geo(), surface(std({ map: plainTexture('#4c4946', 7, 9000, 0.12), ...grain(7, { rough: 180, size: 1.4, bump: 0.6 }), ...layer(7) }), { macro: 0.32, wet: 0.5, bake: 1 })],
      [B.paint.geo(), std({ vertexColors: true, ...layer(9) })],
      [B.conc.geo(), surface(std({ map: concT, vertexColors: true, side: THREE.DoubleSide, ...rough }), { macro: 0.35, caustic: 1 }), true],
      [B.mound.geo(), surface(std({ map: soil, vertexColors: true, side: THREE.DoubleSide }), { macro: 0.5 }), true],
      [B.glow.geo(), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.8, 2.6), side: THREE.DoubleSide })],
    ] };
  }, []);
  useEffect(() => () => { U.uBake.value?.dispose(); }, []);
  return (
    <>
      <Terrain mat={m.soilMat} />
      {m.parts.map(([g, mat, cast], i) => <Chunks key={i} geo={g} mat={mat} cast={!!cast} size={480} />)}
      <Water />
    </>
  );
}

function Water() {
  const { geo, mat } = useMemo(() => {
    const t = plainTexture('#8080ff', 8, 0);
    const c = t.image, g = c.getContext('2d'), R = rng(12), d = g.createImageData(256, 256), waves = Array.from({ length: 14 }, () => [Math.round((R() - 0.5) * 14), Math.round((R() - 0.5) * 14), R() * 6.28, 0.3 + R() * 0.7]);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { // tileable normal map from a few sines
      let nx = 0, ny = 0;
      for (const [a, b, p, k] of waves) { const s = Math.cos(((a * x + b * y) / 256) * Math.PI * 2 + p) * k; nx += a * s; ny += b * s; }
      const i = (y * 256 + x) * 4; d.data[i] = 128 + nx * 3.2; d.data[i + 1] = 128 + ny * 3.2; d.data[i + 2] = 240; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0); t.colorSpace = THREE.NoColorSpace; t.repeat.set(70, 70); t.needsUpdate = true;
    // detail only where the shore shows through: deep water is one square per cell, and cells under dry land are left out
    const pos = [], uv = [], depth = [], index = [], deep = (x, z) => (Math.max(Math.abs(x), z) > 940 ? 9 : WATER_Y - land(x, z)), W = 80, F = 8;
    for (let x0 = -1800; x0 < 1800; x0 += W) for (let z0 = 380; z0 < 1500; z0 += W) {
      const d = []; for (let j = 0; j <= F; j++) for (let k = 0; k <= F; k++) d.push(deep(x0 + (k * W) / F, z0 + (j * W) / F));
      if (Math.max(...d) < -0.8) continue;
      const n = Math.min(...d) > 5.2 ? 1 : F, at = pos.length / 3;
      for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) { const x = x0 + (k * W) / n, z = z0 + (j * W) / n; pos.push(x, 0, z); uv.push(x / 3600 + 0.5, 1 - (z - 380) / 1120); depth.push(d[((j * F) / n) * (F + 1) + (k * F) / n]); }
      for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const a = at + j * (n + 1) + k, b = a + n + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const geo = new THREE.BufferGeometry(); geo.setIndex(index);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, q) => +(q % 3 === 1)), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
    return { geo, mat: surface(std({ transparent: true, normalMap: t, normalScale: new THREE.Vector2(0.45, 0.45) }), { water: 1 }) };
  }, []);
  useFrame((_, dt) => { mat.normalMap.offset.x += dt * 0.006; mat.normalMap.offset.y += dt * 0.011; });
  return <mesh name="sea" position-y={WATER_Y} geometry={geo} material={mat} receiveShadow />;
}

// ---------- buildings ----------
const TINT = {
  glass: [[1, 1, 1], [0.86, 0.95, 1], [1, 0.93, 0.82]], office: [[1, 0.97, 0.9], [0.86, 0.82, 0.76], [1, 0.9, 0.76]],
  brick: [[1, 1, 1], [0.84, 0.76, 0.7], [1.1, 1.02, 0.86]], stucco: [[1, 1, 1], [1, 0.86, 0.72], [0.86, 0.95, 0.92], [1, 0.93, 0.7]],
  shop: [[1, 1, 1], [0.9, 0.78, 0.66], [0.82, 0.86, 0.84]], house: [[1, 1, 1], [0.82, 0.88, 0.9], [0.95, 0.85, 0.68], [0.8, 0.84, 0.72]],
  shed: [[1, 1, 1], [0.72, 0.8, 0.84], [0.95, 0.72, 0.54], [0.86, 0.84, 0.7]],
};
const ROOF = [[0.46, 0.3, 0.22], [0.36, 0.32, 0.3], [0.5, 0.38, 0.26]];

function buildCity() {
  const B = Object.fromEntries(Object.keys(TILE).map((k) => [k, new Builder()])), roof = new Builder(TRIMS), floors = new Builder(), R = rng(31);
  const junk = (b, y, w, d, n) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, q = R() * 0.32, c = Math.cos(b.yaw), s = Math.sin(b.yaw), lx = Math.cos(a) * w * q, lz = Math.sin(a) * d * q; roof.box({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c, y, w: 1.5 + R() * 2.5, d: 1.5 + R() * 2.5, h: 1 + R() * 2, yaw: b.yaw }, { col: [0.72, 0.68, 0.6], trim: 'louvre' }); } };
  const parapet = (b, y, w, d) => roof.box({ ...b, y: y - 0.7, w: w + 0.5, d: d + 0.5, h: 1.3 }, { col: [0.76, 0.69, 0.6], trim: 'cornice' });
  const cont = [[0.62, 0.26, 0.16], [0.2, 0.34, 0.46], [0.66, 0.5, 0.2], [0.34, 0.42, 0.3]];
  for (const b of solids) {
    if (b.kind === 'crate') for (let y = 0; y < b.h - 1; y += 2.6) roof.box({ ...b, y: b.y + y, h: 2.55 }, { col: cont[Math.floor(b.seed * 40 + y) % 4], trim: 'ribs' });
    if (b.kind === 'stack') { roof.box(b, { col: [0.7, 0.42, 0.28], trim: 'panel' }); roof.box({ ...b, y: b.y + b.h - 5, w: 3.6, d: 3.6, h: 2 }, { col: [0.9, 0.86, 0.78] }); }
    if (!B[b.kind]) continue;
    const t = TINT[b.kind][Math.floor(b.seed * TINT[b.kind].length)], tile = TILE[b.kind], off = Math.floor(b.seed * 4) / 4;
    if (b.kind === 'house') {
      B.house.box(b, { col: t, tile, top: false, off });
      roof.gable({ ...b, y: b.y + b.h }, 2.6 + b.seed * 1.4, 0.6, ROOF[Math.floor(b.seed * 9) % 3]);
      continue;
    }
    if (b.kind === 'shed') {
      B.shed.box(b, { col: t, tile, top: false, off });
      roof.gable({ ...b, y: b.y + b.h }, 1.8, 0.3, [0.55, 0.52, 0.47]);
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw); // loading doors
      for (let o = -b.w / 2 + 4; o < b.w / 2 - 3; o += 7) roof.box({ x: b.x + o * c + (b.d / 2 + 0.05) * s, z: b.z - o * s + (b.d / 2 + 0.05) * c, y: b.y, w: 4.4, d: 0.3, h: 4.4, yaw: b.yaw }, { col: [0.6, 0.43, 0.24], trim: 'shutter' });
      continue;
    }
    const tall = b.h > 52, h1 = tall ? b.h * (0.45 + b.seed * 0.25) : b.h, base0 = 4.2;
    B[b.kind].box({ ...b, y: b.y + base0 - 0.4, h: h1 - base0 + 0.4 }, { col: t, tile, top: false, off });
    const row = b.kind === 'shop' || (b.kind === 'brick' && b.seed > 0.45) ? 0.5 : 0;
    floors.box({ ...b, w: b.w + 0.25, d: b.d + 0.25, h: base0 }, { tile: 34, off, top: true });
    // the storefront strip is one row high whatever its length
    for (let i = floors.uv.length - 60, k = 0; k < 30; k++) { const v = i + k * 2 + 1; floors.uv[v] = row + (floors.uv[v] > 0 ? 0.497 : 0.003); }
    parapet(b, b.y + h1, b.w, b.d);
    if (tall) {
      const w = b.w * 0.72, d = b.d * 0.72;
      B[b.kind].box({ ...b, y: b.y + h1, w, d, h: b.h - h1 }, { col: t, tile, top: false, off });
      parapet(b, b.y + b.h, w, d); junk(b, b.y + b.h, w, d, 3);
      if (b.seed > 0.5) roof.box({ ...b, y: b.y + b.h, w: 0.5, d: 0.5, h: 14 }, { col: [0.5, 0.45, 0.4] });
    } else junk(b, b.y + b.h, b.w, b.d, 2 + Math.floor(b.seed * 3));
  }
  return { B, roof, floors };
}

// Everything solid that stays put, in as few materials as possible: facades by kind, shopfronts, and one trim sheet for the rest
export function Buildings() {
  const m = useMemo(() => {
    const { B, roof, floors } = buildCity(), signs = PLACES.map((p) => buildPlace(p, B, roof));
    buildSetpieces(roof);
    const lit = (t, k) => ({ map: t.map, emissiveMap: t.lit, emissive: '#ffffff', emissiveIntensity: k, ...(t.normalMap && { normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1 }) });
    // name boards share one texture: ordinary signs take a slot, the two posters take two
    let slot = 0; const pictures = [];
    for (const s of [...signs].sort((a, b) => b.image.height - a.image.height)) { const tall = s.image.height / 256; Object.assign(s, { col: Math.floor(slot / 8), row: slot % 8 }); slot += tall; pictures.push(s); }
    const board = atlas(pictures, 2, 8), names = new Builder();
    for (const s of signs) {
      const [u0, v0, u1, v1] = board.rect(s);
      for (const b of s.boxes) { const one = new Builder(); one.box(b); one.uv = one.uv.map((v, i) => (i % 2 ? v0 + v * (v1 - v0) : u0 + v * (u1 - u0))); names.add(one, s.p.bx, s.p.by, s.p.bz, s.p.yaw); }
    }
    return { names: names.geo(), board: std({ map: board.map, emissive: '#ffffff', emissiveMap: board.map, emissiveIntensity: 1.5, roughness: 0.6 }), parts: [
      ...Object.entries(B).map(([k, b]) => [b.geo(), surface(std({ ...lit(facade(k), 1.7), vertexColors: true, metalness: k === 'glass' ? 0.35 : 0, envMapIntensity: k === 'glass' ? 1.3 : 0.9 }), { macro: 0.3 })]),
      [floors.geo(), std({ ...lit(groundFloors(), 1.5), roughness: 0.65 })],
      [roof.geo(), surface(std({ ...trimSheet(), vertexColors: true, side: THREE.DoubleSide }), { macro: 0.3 })],
    ] };
  }, []);
  return <>{m.parts.map(([g, mat], i) => <Chunks key={i} geo={g} mat={mat} cast />)}<mesh geometry={m.names} material={m.board} castShadow /></>;
}

// ---------- portfolio places ----------
const ACCENT = { profile: '#f0a21c', rapsheet: '#4d86ff', project: '#f0a21c', career: '#e8d8b0', education: '#e8d8b0', skills: '#ff6a2a', resume: '#f0a21c', contact: '#f0a21c', secret: '#7dff9a' };
// Adds a place to the shared builders, and returns its name board to be packed with the others
function buildPlace(p, B, roof) {
  const g = new Builder(TRIMS), s = new Builder(), at = { x: 0, z: 0, y: 0, w: p.w, d: p.d, h: p.h };
  const project = projectFor(p.id), a = ACCENT[p.type];
  const pale = [0.92, 0.88, 0.8], dark = [0.24, 0.24, 0.26];
  if (p.look === 'tower') {
    s.box({ ...at, y: 6, h: 54 }, { tile: 14, top: false }); s.box({ ...at, y: 62, w: p.w * 0.8, d: p.d * 0.8, h: 34 }, { tile: 14, top: false });
    g.box({ ...at, w: p.w - 3, d: p.d - 3, h: 6 }, { col: dark }); g.box({ ...at, y: 60, h: 2.2, w: p.w + 1, d: p.d + 1 }, { col: pale, trim: 'cornice' }); g.box({ ...at, y: 96, h: 2, w: p.w * 0.84, d: p.d * 0.84 }, { col: pale }); g.box({ ...at, y: 98, w: 0.7, d: 0.7, h: 22 }, { col: dark });
    for (const x of [-15, -5, 5, 15]) g.box({ ...at, x, z: p.d / 2 - 0.8, w: 1.4, d: 1.4, h: 6 }, { col: pale });
  } else if (p.look === 'billboard') {
    for (const x of [-7, 7]) g.box({ ...at, x, w: 0.7, d: 0.7, h: 8 }, { col: dark });
    g.box({ ...at, y: 7, w: 21, d: 0.8, h: 10.6 }, { col: dark });
  } else if (p.look === 'arena') {
    for (let i = 0; i < 24; i++) { const t = (i / 24) * 6.2832; g.box({ x: Math.cos(t) * p.w * 0.47, z: Math.sin(t) * p.d * 0.47, y: 0, w: 0.9, d: 2.4, h: p.h, yaw: Math.PI / 2 - t + Math.PI / 2 }, { col: pale }); }
    const ring = (r, y0, y1, r1, c) => { for (let i = 0; i < 32; i++) { const P = (k, q, y) => [Math.cos((k / 32) * 6.2832) * p.w * q, y, -Math.sin((k / 32) * 6.2832) * p.d * q]; g.quad(P(i, r, y0), P(i + 1, r, y0), P(i + 1, r1, y1), P(i, r1, y1), undefined, c); } };
    ring(0.44, 0, 14, 0.46, dark); ring(0.49, 14, 17, 0.5, pale); ring(0.5, 17, 22, 0.2, [0.55, 0.5, 0.44]); ring(0.2, 22, 22.5, 0.001, pale);
  } else {
    s.box({ ...at }, { tile: 15, top: false }); g.box({ ...at, y: p.h - 0.4, w: p.w + 1.2, d: p.d + 1.2, h: 1.3 }, { col: p.look === 'garage' ? [0.6, 0.3, 0.14] : pale, trim: 'cornice' });
    if (p.look === 'hq') { s.box({ ...at, y: p.h, w: p.w * 0.55, h: 12, x: -p.w * 0.18 }, { tile: 15, top: false }); g.box({ ...at, y: p.h + 12, w: p.w * 0.58, x: -p.w * 0.18, h: 1 }, { col: pale }); }
    if (p.look === 'campus' || p.look === 'police') {
      for (let x = -12; x <= 12; x += 4.8) g.box({ ...at, x, z: p.d / 2 + 2.4, w: 1, d: 1, h: 9 }, { col: pale });
      g.box({ ...at, z: p.d / 2 + 1.6, w: 28, d: 4.4, y: 9, h: 1.2 }, { col: pale }); g.gable({ x: 0, y: 10.2, z: p.d / 2 + 1.6, w: 4, d: 28, yaw: Math.PI / 2 }, 3.4, 0.2, pale);
      for (let i = 0; i < 3; i++) g.box({ ...at, z: p.d / 2 + 2, w: 30 - i, d: 6.4 - i, h: 0.25 * (i + 1) }, { col: pale });
    } else g.box({ ...at, z: p.d / 2 + 1.4, y: 4.2, w: p.w * 0.6, d: 3, h: 0.35 }, { col: dark }); // entrance canopy
    if (p.look === 'garage') for (let x = -p.w / 2 + 5; x < p.w / 2 - 3; x += 7.4) { g.box({ ...at, x, z: p.d / 2 + 0.1, w: 5.6, d: 0.2, h: 4.6 }, { col: [0.75, 0.42, 0.16], trim: 'shutter' }); for (let y = 0.8; y < 4.4; y += 0.9) g.box({ ...at, x, y, z: p.d / 2 + 0.2, w: 5.6, d: 0.1, h: 0.08 }, { col: dark }); }
  }
  const sub = { profile: 'Driver profile', rapsheet: 'Education and milestones', career: 'Career', education: 'Education and research', skills: 'Skills and tuning', secret: 'Knock twice' }[p.type];
  const sign = p.look === 'billboard' ? posterTexture(p.type === 'resume' ? 'RÉSUMÉ' : 'HIRE THE DRIVER', p.type === 'resume' ? `${PERSONAL_INFO.name} · pull over to download` : 'Next exit: contact', null, a)
    : signTexture(p.name.toUpperCase(), project ? project.title : sub, { accent: a });
  const kind = { tower: 'glass', hq: 'glass', studio: 'stucco', lab: 'office', office: 'glass', campus: 'brick', police: 'office', garage: 'shed' }[p.look];
  roof.add(g, p.bx, p.by, p.bz, p.yaw); if (s.p.length) B[kind].add(s, p.bx, p.by, p.bz, p.yaw);
  const y = { tower: 63, arena: 11, police: 12.8, campus: 12.8, garage: p.h - 2.6 }[p.look] ?? Math.min(p.h - 3.4, 8.4), w = Math.min(p.w * 0.72, 26);
  const z = p.d / 2 + ({ tower: 0.6, arena: 0.6, police: 5, campus: 5 }[p.look] ?? 0.3), boxes = [{ x: 0, y: y - w / 8, z, w, h: w / 4, d: 0.4 }];
  if (p.look === 'tower') boxes.push({ x: 0, y: 6.2, z: p.d / 2 + 0.5, w: 22, h: 4.4, d: 0.4 });
  return { p, image: sign.image, boxes: p.look === 'billboard' ? [{ x: 0, y: 7.3, z: 0.45, w: 20, h: 10, d: 0.1 }] : boxes };
}

// The markers you pull into: a ring on the ground and a beam you can see down the street. All of them in two draws.
const DIM = new THREE.Color('#c78a2a'), AMBER = new THREE.Color('#ffb01f'), WHITE = new THREE.Color('#ffffff'), GREEN = new THREE.Color('#5dff8c');
export function Places() {
  const ring = useRef(), beam = useRef();
  const g = useMemo(() => {
    const tube = new THREE.CylinderGeometry(2.6, 2.6, 1, 20, 1, true).translate(0, 0.5, 0), k = new THREE.InstancedBufferAttribute(new Float32Array(PLACES.length), 1);
    tube.setAttribute('k', k);
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(PLACES.length * 3), 3); tube.setAttribute('tint', tint);
    return { k, tint, tube, ring: new THREE.RingGeometry(3.2, 3.7, 6, 1).rotateX(-Math.PI / 2), flat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, ...layer(12) }), light: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float k; attribute vec3 tint; varying float h, a; varying vec3 n, v, c; void main(){ h = uv.y; a = k; c = tint; n = normalMatrix * normal; vec4 e = modelViewMatrix * instanceMatrix * vec4(position, 1.); v = e.xyz; gl_Position = projectionMatrix * e; }',
      fragmentShader: 'varying float h, a; varying vec3 n, v, c; void main(){ float soft = abs(dot(normalize(n.xz), normalize(v.xz))); gl_FragColor = vec4(c, pow(1. - h, 1.8) * .75 * a * soft * soft); }',
    }) };
  }, []);
  useFrame(({ clock }) => {
    const { found, waypoint } = get(), t = clock.elapsedTime, pulse = 0.85 + 0.15 * Math.sin(t * 3);
    PLACES.forEach((p, i) => {
      const seen = found.includes(p.id), target = waypoint === p.id, c = target ? WHITE : p.type === 'secret' ? GREEN : seen ? DIM : AMBER;
      ring.current.setMatrixAt(i, compose(p.x, p.y + 0.2, p.z, t * 0.5)); ring.current.setColorAt(i, c);
      beam.current.setMatrixAt(i, compose(p.x, p.y + 0.2, p.z, 0, [1, target ? 90 : 28, 1])); c.toArray(g.tint.array, i * 3);
      g.k.array[i] = p.hidden && !seen ? 0 : (target ? 1.5 : seen ? 0.55 : 1) * pulse;
    });
    g.k.needsUpdate = g.tint.needsUpdate = beam.current.instanceMatrix.needsUpdate = true;
    ring.current.instanceMatrix.needsUpdate = ring.current.instanceColor.needsUpdate = true;
  });
  return <><instancedMesh ref={ring} args={[g.ring, g.flat, PLACES.length]} frustumCulled={false} /><instancedMesh ref={beam} args={[g.tube, g.light, PLACES.length]} frustumCulled={false} /></>;
}

// ---------- repeated props ----------
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
// eslint-disable-next-line react-refresh/only-export-components
export const compose = (x, y, z, yaw, s = 1, pitch = 0, roll = 0) => M.compose(P3.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), typeof s === 'number' ? S3.set(s, s, s) : S3.set(...s));

function Inst({ items, geometry, material, at, color, cast = true, meshRef }) {
  const own = useRef(), ref = meshRef ?? own;
  useLayoutEffect(() => {
    items.forEach((it, i) => { ref.current.setMatrixAt(i, at(it)); if (color) ref.current.setColorAt(i, color(it)); });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [items, at, color, ref]);
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={cast} receiveShadow />;
}

// Crossed leaf cards around an ellipsoid, lit as if the canopy were one round mass
function canopy() {
  const R = rng(8), p = [], n = [], uv = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4, h = 1 - (i / 21) * 1.75, r = Math.sqrt(Math.max(0, 1 - h * h)), c = [Math.cos(a) * r * 1.5, 5 + h * 1.35, Math.sin(a) * r * 1.5], s = 1.25 + R() * 0.5;
    q.setFromEuler(e.set(R() * 1.6 - 0.8, R() * 6.28, R() * 1.2));
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set(x * s, y * s, 0).applyQuaternion(q); p.push(c[0] + v.x, c[1] + v.y, c[2] + v.z); uv.push((x + 1) / 2, (y + 1) / 2);
      v.set(c[0] + v.x, (c[1] + v.y - 4.4) * 1.1, c[2] + v.z).normalize(); n.push(v.x, v.y, v.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const AUTUMN = ['#8f6a26', '#a2551f', '#6f6b2c', '#b07a24', '#7c4a1e', '#5f6a30'].map((c) => new THREE.Color(c));
const treeAt = (t) => compose(t.x, t.y - 0.1, t.z, t.seed * 6.28, t.size);
const treeTint = (t) => AUTUMN[Math.floor(t.seed * AUTUMN.length)];

// A fixed set of instances handed out again to whatever is close, whenever the camera has moved far enough to matter.
// Nothing is created or thrown away while driving.
const POOL = 220, moved = (last, at, by) => last.distanceToSquared(at) > by * by;
function fill(mesh, i, matrix, color) { mesh.setMatrixAt(i, matrix); if (color) mesh.setColorAt(i, color); }
function done(mesh, n) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }

// Photographs both trees once, side by side; distant trees are that picture on a card that turns to face you
const CARD = [9, 10.4, -0.4]; // width, height, foot, in metres
function photograph(gl, g) {
  const rt = new THREE.WebGLRenderTarget(512, 296, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const cam = new THREE.OrthographicCamera(-CARD[0] / 2, CARD[0] / 2, CARD[1] + CARD[2], CARD[2], 0.1, 40), scene = new THREE.Scene(), before = gl.getRenderTarget(), auto = gl.autoClear, colour = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha();
  cam.position.z = 20;
  const leaf = new THREE.MeshBasicMaterial({ map: g.leaves.map, alphaTest: 0.45, side: THREE.DoubleSide }), bark = new THREE.MeshBasicMaterial({ color: '#8a6a48' }), frond = new THREE.MeshBasicMaterial({ color: '#66702f', side: THREE.DoubleSide });
  const pair = [[[g.leaf, leaf], [g.trunk, bark]], [[g.palm, frond], [g.stem, bark]]].map((list) => { const o = new THREE.Group(); for (const [geo, m] of list) o.add(new THREE.Mesh(geo, m)); scene.add(o); return o; });
  gl.setRenderTarget(rt); gl.setClearColor('#6b5c3a', 0); gl.clear(); gl.autoClear = false;
  pair.forEach((o, i) => { pair.forEach((q) => { q.visible = q === o; }); rt.viewport.set(i * 256, 0, 256, 296); gl.setRenderTarget(rt); gl.render(scene, cam); });
  rt.viewport.set(0, 0, 512, 296); gl.setRenderTarget(before); gl.autoClear = auto; gl.setClearColor(colour, alpha);
  for (const m of [leaf, bark, frond]) m.dispose();
  return rt;
}
export function Trees({ reach = 130 }) {
  const gl = useThree((s) => s.gl), refs = useRef([]), last = useRef(new THREE.Vector3(1e6, 0, 0));
  const g = useMemo(() => {
    const join = (list) => { const p = []; for (const q of list) p.push(...(q.index ? q.toNonIndexed() : q).attributes.position.array); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.computeVertexNormals(); return o; };
    const frond = [];
    for (let i = 0; i < 9; i++) { const f = new THREE.PlaneGeometry(0.8, 3.4, 1, 3), a = f.attributes.position; for (let k = 0; k < a.count; k++) { const t = a.getY(k) / 3.4 + 0.5; a.setXYZ(k, a.getX(k) * (1 - t * 0.8), 0.7 * Math.sin(t * 2.2) - t * t * 1.9, t * 3.2); } f.rotateY((i / 9) * 6.283); f.translate(0.5, 7.8, 0); frond.push(f); }
    const o = {
      leaf: canopy(), trunk: new THREE.CylinderGeometry(0.14, 0.26, 4.4, 6).translate(0, 2.1, 0),
      palm: join(frond), stem: new THREE.CylinderGeometry(0.15, 0.27, 8, 6).translate(0.25, 3.9, 0),
      bark: std({ color: '#5c4630' }), leaves: surface(std({ map: leafTexture(), alphaTest: 0.45, side: THREE.DoubleSide }), { sss: 1 }), palms: surface(std({ color: '#66702f', side: THREE.DoubleSide }), { sss: 0.8 }),
    };
    o.photo = photograph(gl, o);
    o.card = new THREE.PlaneGeometry(CARD[0], CARD[1]).translate(0, CARD[1] / 2 + CARD[2], 0);
    o.kind = new THREE.InstancedBufferAttribute(new Float32Array(trees.length), 1); o.card.setAttribute('kind', o.kind);
    o.far = surface(std({ map: o.photo.texture, alphaTest: 0.4, side: THREE.DoubleSide }), { sss: 0.7, billboard: 1 });
    return o;
  }, [gl]);
  useEffect(() => () => g.photo.dispose(), [g]);
  useFrame(({ camera }) => {
    if (!moved(last.current, camera.position, 5)) return;
    last.current.copy(camera.position);
    const [leaf, trunk, palm, stem, far] = refs.current, { x, z } = camera.position;
    let a = 0, b = 0, c = 0;
    for (const t of trees) {
      if ((t.x - x) ** 2 + (t.z - z) ** 2 > reach * reach || (t.palm ? b : a) === POOL) { g.kind.array[c] = +t.palm; fill(far, c++, compose(t.x, t.y - 0.1, t.z, 0, t.size), t.palm ? WHITE : treeTint(t)); continue; }
      const m = treeAt(t);
      if (t.palm) { fill(palm, b, m); fill(stem, b++, m); } else { fill(leaf, a, m, treeTint(t)); fill(trunk, a++, m); }
    }
    done(leaf, a); done(trunk, a); done(palm, b); done(stem, b); done(far, c); g.kind.needsUpdate = true;
  });
  return (
    <>
      {[[g.leaf, g.leaves], [g.trunk, g.bark], [g.palm, g.palms], [g.stem, g.bark]].map(([geo, m], i) => <instancedMesh key={i} ref={(o) => { refs.current[i] = o; }} args={[geo, m, POOL]} castShadow receiveShadow frustumCulled={false} />)}
      <instancedMesh ref={(o) => { refs.current[4] = o; }} args={[g.card, g.far, trees.length]} frustumCulled={false} />
    </>
  );
}

// Street lamps fall over when you clip them, and are back on their feet once you have left.
// The lit heads show from afar; the poles come from a pool.
const lampAt = (l) => { const k = l.fall ?? 0; return compose(l.x, l.y, l.z, l.yaw, 1, k * 1.45, 0); };
export function Lamps() {
  const pole = useRef(), head = useRef(), last = useRef(new THREE.Vector3(1e6, 0, 0));
  const g = useMemo(() => {
    const b = new Builder(); b.box({ x: 0, y: 0, z: 0, w: 0.17, d: 0.17, h: 7.4 }); b.box({ x: 0, y: 7.3, z: 1.1, w: 0.13, d: 2.4, h: 0.13 });
    const h = new Builder(); h.box({ x: 0, y: 7.12, z: 2, w: 0.36, d: 0.9, h: 0.16 });
    return { pole: b.geo(), head: h.geo(), m: std({ color: '#5b5548', metalness: 0.4, roughness: 0.6 }), l: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6, 2.9) }) };
  }, []);
  useFrame(({ camera }, dt) => {
    let dirty = moved(last.current, camera.position, 8);
    for (const l of lamps) if (l.hit) {
      l.fall = Math.min(1, (l.fall ?? 0) + dt * 3.4); l.hit += dt; dirty = true;
      if (l.hit > 12 && Math.hypot(l.x - rig.car.x, l.z - rig.car.z) > 90) { l.hit = 0; l.fall = 0; }
    }
    if (!dirty) return;
    last.current.copy(camera.position);
    let a = 0, b = 0;
    for (const l of lamps) {
      const d = (l.x - camera.position.x) ** 2 + (l.z - camera.position.z) ** 2;
      if (d > 810000) continue;
      const m = lampAt(l); fill(head.current, b++, m);
      if (d < 78400 && a < POOL) fill(pole.current, a++, m);
    }
    done(pole.current, a); done(head.current, b);
  });
  return <><instancedMesh ref={pole} args={[g.pole, g.m, POOL]} castShadow receiveShadow frustumCulled={false} /><instancedMesh ref={head} args={[g.head, g.l, lamps.length]} frustumCulled={false} /></>;
}

// Traffic lights: one mast per approach, three lenses each
const LENS = { r: new THREE.Color(16, 0.8, 0.4), a: new THREE.Color(13, 5.5, 0.4), g: new THREE.Color(0.6, 10, 2.6), off: new THREE.Color(0.07, 0.06, 0.05) };
const mastAt = (m) => compose(m.x, 0, m.z, m.yaw);
const lensAt = (l) => compose(l.x, l.y, l.z, l.yaw);
export function Signals() {
  const ref = useRef(), last = useRef('');
  const g = useMemo(() => {
    const masts = [], lens = [];
    for (const k of signals) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // travel direction
      const [x, z] = NODES[k], rx = -dz, rz = dx, m = { x: x + dx * 10 + rx * 9.2, z: z + dz * 10 + rz * 9.2, yaw: Math.atan2(-dx, -dz), ns: dz !== 0 };
      masts.push(m);
      for (let i = 0; i < 3; i++) lens.push({ x: m.x - rx * 4.6 - dx * 0.2, z: m.z - rz * 4.6 - dz * 0.2, y: 6.5 - i * 0.42, yaw: m.yaw, i, ns: m.ns });
    }
    const b = new Builder(); b.box({ x: 0, y: 0, z: 0, w: 0.2, d: 0.2, h: 6.9 }); b.box({ x: 2.4, y: 6.75, z: 0, w: 5, d: 0.14, h: 0.14 }); b.box({ x: 4.6, y: 5.4, z: 0, w: 0.5, d: 0.3, h: 1.4 });
    return { masts, lens, mast: b.geo(), disc: new THREE.CircleGeometry(0.17, 12), mm: std({ color: '#3b3a35' }), lm: new THREE.MeshBasicMaterial({ color: '#ffffff' }) };
  }, []);
  useFrame(() => {
    const ns = greenNS(rig.time), am = amber(rig.time), key = `${ns}${am}`;
    if (key === last.current) return;
    last.current = key;
    g.lens.forEach((l, i) => { const go = l.ns === ns; ref.current.setColorAt(i, l.i === 0 && !go ? LENS.r : l.i === 1 && go && am ? LENS.a : l.i === 2 && go && !am ? LENS.g : LENS.off); });
    ref.current.instanceColor.needsUpdate = true;
  });
  return <><Inst items={g.masts} geometry={g.mast} material={g.mm} at={mastAt} /><Inst meshRef={ref} items={g.lens} geometry={g.disc} material={g.lm} at={lensAt} cast={false} /></>;
}

// ---------- one-offs: plaza, suspension bridge, harbour cranes, roadside posters ----------
function buildSetpieces(b) {
    const red = [0.62, 0.3, 0.16], pale = [0.86, 0.8, 0.68];
    b.box({ x: PLAZA.x, z: PLAZA.z, y: 0.02, w: 84, d: 68, h: 0.1 }, { col: [0.78, 0.7, 0.58] });
    for (const [w, h, y] of [[14, 0.9, 0], [6, 1.4, 0.9], [2.4, 3.2, 2.3]]) b.box({ x: PLAZA.x, z: PLAZA.z, y, w, d: w, h, yaw: Math.PI / 4 }, { col: pale });
    // bridge towers on Interstate 07 over the bay, with a hanging cable either side
    const hw = 12.6, deck = deckAt;
    for (const x of [-72, 72]) {
      const p = deck(x), yaw = Math.atan2(p.tx, p.tz);
      for (const s of [-1, 1]) b.box({ x: p.x - p.tz * s * hw, z: p.z + p.tx * s * hw, y: -11, w: 2, d: 2.6, h: p.y + 41, yaw }, { col: red, trim: 'steel' });
      for (const y of [12, 27]) b.box({ x: p.x, z: p.z, y: p.y + y, w: hw * 2, d: 1.6, h: 1.8, yaw }, { col: red, trim: 'steel' });
    }
    for (const [x, z] of [[-190, 640], [205, 645], [300, 640]]) { // harbour cranes standing in the shallows
      for (const o of [-6, 6]) for (const q of [-5, 5]) b.box({ x: x + o, z: z + q, y: -8, w: 1.1, d: 1.1, h: 38 }, { col: red, trim: 'steel' });
      b.box({ x, z: z + 12, y: 30, w: 4, d: 58, h: 2 }, { col: red, trim: 'steel' }); b.box({ x, z, y: 32, w: 5, d: 8, h: 6 }, { col: pale });
    }
    for (const t of boards) for (const o of [-4, 4]) b.box({ x: t.x + Math.cos(t.yaw) * o, z: t.z - Math.sin(t.yaw) * o, y: t.y, w: 0.4, d: 0.4, h: 6 }, { col: [0.3, 0.28, 0.25] });
    for (const t of boards) b.box({ x: t.x, z: t.z, y: t.y + 5.3, w: 12.4, h: 6.6, d: 0.4, yaw: t.yaw }, { col: [0.17, 0.155, 0.14] });
}
const DECK = roads[0].samples.filter((p) => p.z > 400), deckAt = (x) => DECK.reduce((m, p) => (Math.abs(p.x - x) < Math.abs(m.x - x) ? p : m));
export function Setpieces() {
  const cable = useMemo(() => {
    const pts = [], hw = 12.6;
    for (const s of [-1, 1]) {
      let prev = null;
      for (let x = -170; x <= 170; x += 7) {
        const p = deckAt(x), a = Math.abs(x), y = a < 72 ? 4 + 25 * (a / 72) ** 2 : Math.max(1, 29 - 28 * ((a - 72) / 98)), q = [p.x - p.tz * s * hw, p.y + y, p.z + p.tx * s * hw];
        if (prev) pts.push(...prev, ...q);
        pts.push(...q, q[0], p.y, q[2]); prev = q;
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  // animated billboards: every project takes a turn
  const mats = useRef([]), posters = useMemo(() => PROJECTS.map((p) => posterTexture(p.title, p.technologies.slice(0, 2).join(' · '), p.image)), []);
  const turn = useRef(-1);
  useFrame(({ clock }) => {
    const n = Math.floor(clock.elapsedTime / 7);
    if (n === turn.current) return;
    turn.current = n;
    mats.current.forEach((m, i) => { if (m) m.map = m.emissiveMap = posters[(n + i) % posters.length]; });
  });
  useEffect(() => () => posters.forEach((t) => t.dispose()), [posters]);
  return (
    <>
      <lineSegments geometry={cable}><lineBasicMaterial color="#5a2f1c" /></lineSegments>
      {boards.map((t, i) => (
        <group key={i} position={[t.x, t.y + 8.6, t.z]} rotation-y={t.yaw}>
          <mesh position-z={0.23}><planeGeometry args={[12, 6]} /><meshStandardMaterial ref={(m) => { mats.current[i] = m; }} map={posters[i % posters.length]} emissiveMap={posters[i % posters.length]} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.6} /></mesh>
        </group>
      ))}
    </>
  );
}
