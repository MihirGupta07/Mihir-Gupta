import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { PROJECTS, PERSONAL_INFO } from '@/data/constants';
import {
  roads, land, trees, lamps, boards, signals, NODES, adj, pointOnEdge, PLACES, PLAZA, WATER_Y, waterMask,
  districtAt, greenNS, amber, rng, kerbGap,
} from '../city';
import { Builder } from './build';
import { buildRoads } from './roads';
import { buildAll } from './buildings';
import { TRIMS, SHEET_H, FRONT } from './kit';
import { surface, carPaint, U } from './shading';
import { chunk, pack, watch, STEP, BRIGHT } from './stream';
import { bakeGround, paveLots } from './bake';
import { buildProps, LOOKS } from './props';
import { props, wires, KINDS } from '../dressing';
import { pylons } from '../structures';
import { ARMS } from './works';
import { cutouts, wear, roadSheet, roadSigns, plainTexture, grain, fronts, leafTexture, signTexture, posterTexture, trimSheet, atlas } from './textures';
import { projectFor } from '../content';
import { rig, get } from '../store';

const std = (o) => surface(new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }), {}); // plain, but lit and hazed like everything else
// Draws a merged geometry as cells, each skipped when it is off screen or behind buildings
function Chunks({ geo, mat, size = 320, cast = false, reach }) {
  const cells = useMemo(() => { if (mat.vertexColors) mat.color.setScalar(BRIGHT); return chunk(geo, size); }, [geo, mat, size]);
  return cells.map((c, i) => <Cell key={i} {...c} mat={mat} cast={cast} reach={reach} />);
}
function Cell({ geo, at, box, mat, cast, reach }) {
  const ref = useRef();
  useEffect(() => watch(ref.current, box, cast, reach), [box, cast, reach]);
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

export function Ground() {
  const m = useMemo(() => {
    const B = buildRoads(), concT = plainTexture('#b3aa98', 5, 9000, 0.09), soil = plainTexture('#e6e2d8', 1, 20000, 0.12), rough = grain(5, { bump: 0.35 });
    U.uBake.value = bakeGround(); U.uLots.value = paveLots();
    const soilMat = surface(std({ map: soil, vertexColors: true, ...grain(1, { size: 3, bump: 0.5, strength: 0.9 }) }), { macro: 0.5, caustic: 1, bake: 1, lots: 1 });
    return { soilMat, parts: [
      [B.walk.geo(), surface(std({ map: plainTexture('#a9a294', 2, 5000, 0.1, 2), side: THREE.DoubleSide, ...grain(2, { slabs: 2, bump: 0.35 }), ...layer(1) }), { macro: 0.3, wet: 0.36, bake: 1 })],
      [B.road.geo(), surface(std({ ...roadSheet(), ...layer(4) }), { macro: 0.32, wet: 0.5, bake: 1 })],
      [B.patch.geo(), surface(std({ map: plainTexture('#4c4946', 7, 9000, 0.12), ...grain(7, { rough: 180, size: 1.4, bump: 0.6 }), ...layer(7) }), { macro: 0.32, wet: 0.5, bake: 1 }), false, 150],
      [B.paint.geo(), surface(std({ vertexColors: true, roughness: 0.62, ...layer(9) }), { wet: 0.5, bake: 1 })],
      [B.decal.geo(), surface(std({ map: wear(), vertexColors: true, transparent: true, depthWrite: false, ...layer(11) }), { wet: 0.5, bake: 1 }), false, 140],
      [B.conc.geo(), surface(std({ map: concT, vertexColors: true, side: THREE.DoubleSide, ...rough }), { macro: 0.35, caustic: 1 }), true],
      [B.mound.geo(), surface(std({ map: soil, vertexColors: true, side: THREE.DoubleSide }), { macro: 0.5, open: 1 }), true],
      [B.prop.geo(), std({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, metalness: 0.2 }), true, 340],
      [B.sign.geo(), std({ map: roadSigns(), roughness: 0.55, emissive: '#ffffff', emissiveMap: roadSigns(), emissiveIntensity: 0.18 }), false, 340],
      [B.glow.geo(), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.8, 2.6), side: THREE.DoubleSide })],
    ] };
  }, []);
  useEffect(() => () => { U.uBake.value?.dispose(); U.uLots.value?.dispose(); }, []);
  return (
    <>
      <Terrain mat={m.soilMat} />
      {m.parts.map(([g, mat, cast, reach], i) => <Chunks key={i} geo={g} mat={mat} cast={!!cast} reach={reach} size={240} />)}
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
// Built by buildings.js in two levels of detail; each cell shows one or the other. Two materials cover all of it.
function BuildingCell({ cell, size, mats, reach }) {
  const refs = useRef([]);
  const { parts, box } = useMemo(() => {
    const box = new THREE.Box3(), at = [Math.round((cell.cx + 0.5) * size), 45, Math.round((cell.cz + 0.5) * size)];
    const parts = ['near', 'far'].flatMap((lod) => ['wall', 'front'].map((m) => { const g = cell[lod][m]; if (!g.index.length) return null; const o = pack(g, at); box.union(o.box); return { ...o, lod, m }; })).filter(Boolean);
    return { parts, box };
  }, [cell, size]);
  useEffect(() => { const off = parts.map((p, i) => watch(refs.current[i], box, true, p.lod === 'near' ? reach : Infinity, p.lod === 'near' ? 0 : reach)); return () => off.forEach((f) => f()); }, [parts, box, reach]);
  return parts.map((p, i) => <mesh key={i} ref={(o) => { refs.current[i] = o; }} geometry={p.geo} material={mats[p.m]} position={p.at} scale={STEP} castShadow receiveShadow />);
}

export function Buildings({ reach = 90 }) {
  const m = useMemo(() => {
    const { cells, names, size } = buildAll(), bright = new THREE.Color().setScalar(BRIGHT), props = new Builder(TRIMS);
    buildSetpieces(props);
    const wall = surface(std({ ...trimSheet(), vertexColors: true, color: bright, side: THREE.DoubleSide }), { macro: 0.3, fold: [1 / 4, 256 / SHEET_H], foldAt: 4 });
    const front = surface(std({ ...fronts(), vertexColors: true, color: bright, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 1.6, metalness: 0.12, envMapIntensity: 1.2 }), { fold: [1 / 4, 512 / FRONT.h], glow: 1 });
    // name boards share one texture: ordinary signs take a slot, the two posters take two
    const signs = names.map(({ p, o, boxes, title }) => ({ o, boxes, image: nameBoard(p, title) }));
    let slot = 0; const pictures = [];
    for (const s of [...signs].sort((a, b) => b.image.height - a.image.height)) { Object.assign(s, { col: Math.floor(slot / 10), row: slot % 10 }); slot += s.image.height / 256; pictures.push(s); }
    const board = atlas(pictures, 2, 10), plates = new Builder();
    for (const s of signs) {
      const [u0, v0, u1, v1] = board.rect(s);
      for (const b of s.boxes) { const one = new Builder(), turned = new Builder(); one.box({ ...b, yaw: 0 }); one.uv = one.uv.map((v, i) => (i % 2 ? v0 + v * (v1 - v0) : u0 + v * (u1 - u0))); turned.add(one, 0, 0, 0, b.yaw ?? 0); plates.add(turned, s.o.x, s.o.y, s.o.z, s.o.yaw); }
    }
    return { cells, size, mats: { wall, front }, props: props.geo(), names: plates.geo(), board: surface(std({ map: board.map, emissive: '#ffffff', emissiveMap: board.map, emissiveIntensity: 1.1, roughness: 0.6 }), { glow: 1 }) };
  }, []);
  return <>{m.cells.map((c) => <BuildingCell key={`${c.cx},${c.cz}`} cell={c} size={m.size} mats={m.mats} reach={reach} />)}<Chunks geo={m.props} mat={m.mats.wall} cast /><Props mats={m.mats} reach={reach} /><mesh geometry={m.names} material={m.board} castShadow /></>;
}

// ---------- street props ----------
// One batch per material holds every version of every prop in both levels of detail; the slots are handed to whatever is close.
const SLOTS = 3200, CARS = ['#a9aaa6', '#1d1f22', '#6e1a15', '#1e3a5c', '#7f8486', '#37402f', '#b08a3c', '#d6d2c6', '#4c3022', '#1b443f', '#5d6a72', '#8a2f1c', '#c4bca8', '#2b2c30'].map((c) => new THREE.Color(c).multiplyScalar(1.1)), PARKED = ['car', 'van', 'truck'];
const pose = new THREE.Object3D();
function Props({ mats, reach }) {
  const last = useRef(new THREE.Vector3(1e6, 0, 0));
  const g = useMemo(() => {
    const list = buildProps(), all = { ...mats, paint: carPaint({ color: new THREE.Color().setScalar(BRIGHT) }), cut: std({ map: cutouts(), alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, color: new THREE.Color().setScalar(BRIGHT) }) }, ids = {};
    for (const p of list) for (const lod of ['near', 'far']) { p[lod].paint = { p: [], index: [] }; if (PARKED.includes(p.name)) [p[lod].paint, p[lod].wall] = [p[lod].wall, p[lod].paint]; } // vehicles shine
    const batches = ['wall', 'front', 'cut', 'paint'].map((m) => {
      const size = list.reduce((a, p) => { for (const lod of ['near', 'far']) { a[0] += p[lod][m].p.length / 3; a[1] += p[lod][m].index.length; } return a; }, [0, 0]), b = new THREE.BatchedMesh(SLOTS, size[0], size[1], all[m]);
      for (const p of list) for (const lod of ['near', 'far']) {
        const q = p[lod][m]; if (!q.index.length) continue;
        const o = new THREE.BufferGeometry(); for (const [k, src, n] of [['position', 'p', 3], ['normal', 'n', 3], ['uv', 'uv', 2], ['color', 'c', 3]]) o.setAttribute(k, new THREE.Float32BufferAttribute(k === 'color' ? q[src].map((v) => v / BRIGHT) : q[src], n));
        o.setIndex(q.index); (ids[`${p.name}${p.v}${lod}`] ??= {})[m] = b.addGeometry(o);
      }
      const any = Object.values(ids).find((i) => m in i)[m];
      for (let i = 0; i < SLOTS; i++) { b.addInstance(any); b.setVisibleAt(i, false); }
      b.sortObjects = false; b.frustumCulled = false; b.castShadow = b.receiveShadow = true;
      return { b, m, used: 0 };
    });
    for (const p of props) {
      const v = Math.floor(p.seed * LOOKS); p.near = ids[`${p.t}${v}near`]; p.far = ids[`${p.t}${v}far`]; p.slots = [-1, -1, -1, -1];
      p.m = compose(p.x, p.y, p.z, p.yaw, p.s).clone(); p.see = KINDS[p.t].see ?? 125;
      const f = (p.seed * 977) % 1; p.col = PARKED.includes(p.t) ? CARS[Math.floor(f * CARS.length)] : new THREE.Color().setScalar(0.78 + f * 0.3);
    }
    return batches;
  }, [mats]);
  useEffect(() => () => g.forEach((q) => q.b.dispose()), [g]);
  useFrame(({ camera }, dt) => {
    for (const p of rig.loose) { // knocked flying; back in place once you have gone
      const l = p.loose; l.t += dt;
      if (l.t > 12 && Math.hypot(p.x - rig.car.x, p.z - rig.car.z) > 110) { p.loose = null; rig.loose.delete(p); p.m.copy(compose(p.x, p.y, p.z, p.yaw, p.s)); last.current.x = 1e6; continue; }
      if (l.done) continue;
      l.vy -= 15 * dt; l.y += l.vy * dt; l.x += l.vx * dt; l.z += l.vz * dt; l.tip = Math.min(1.5, l.tip + l.spin * dt);
      if (l.y < p.y) { l.y = p.y; l.vy = Math.abs(l.vy) > 1.6 ? -l.vy * 0.35 : 0; const k = Math.exp(-5 * dt); l.vx *= k; l.vz *= k; if (l.t > 0.6 && Math.hypot(l.vx, l.vz) < 0.25 && l.tip >= 1.5) l.done = true; }
      pose.position.set(l.x, l.y + 0.12 * l.tip, l.z); pose.quaternion.setFromAxisAngle(P3.set(l.az, 0, -l.ax), l.tip).multiply(Q.setFromAxisAngle(S3.set(0, 1, 0), p.yaw)); pose.scale.setScalar(p.s); pose.updateMatrix(); p.m.copy(pose.matrix);
      g.forEach((q, i) => { if (p.slots[i] >= 0) q.b.setMatrixAt(p.slots[i], p.m); });
    }
    if (!moved(last.current, camera.position, 4)) return;
    last.current.copy(camera.position); const { x, y, z } = camera.position, close = (reach * 0.42) ** 2, far = reach < 60 ? 0.6 : 1;
    const n = [0, 0, 0, 0];
    for (const p of props) {
      p.slots.fill(-1); const d = (p.x - x) ** 2 + (p.z - z) ** 2 + (p.y - y) ** 2, see = p.see * far;
      if (d > see * see) continue;
      const which = d < close * (p.see > 150 ? 2 : 1) ? p.near : p.far;
      g.forEach((q, i) => { const id = which[q.m]; if (id === undefined || n[i] >= SLOTS) return; const s = n[i]++; p.slots[i] = s; q.b.setGeometryIdAt(s, id); q.b.setMatrixAt(s, p.m); q.b.setColorAt(s, p.col); if (s >= q.used) q.b.setVisibleAt(s, true); });
    }
    g.forEach((q, i) => { for (let s = n[i]; s < q.used; s++) q.b.setVisibleAt(s, false); q.used = n[i]; });
  });
  return <>{g.map((q) => <primitive key={q.m} object={q.b} />)}<Wires /></>;
}
function Wires() { // power lines, sagging between the poles
  const geo = useMemo(() => {
    const p = [];
    for (const [a, b] of wires) for (const o of [-1, -0.45, 1]) {
      const end = (q) => [q.x + Math.sin(q.yaw) * o, q.y + 8.68, q.z + Math.cos(q.yaw) * o], A = end(a), B = end(b), at = (t) => [0, 1, 2].map((i) => A[i] + (B[i] - A[i]) * t - (i === 1 ? 4 * t * (1 - t) * 0.9 : 0));
      for (let i = 0; i < 7; i++) p.push(...at(i / 7), ...at((i + 1) / 7));
    }
    for (const line of pylons) for (let j = 0; j + 1 < line.length; j++) for (const [y, w] of ARMS) for (const s of [-1, 1]) { // the high lines, pylon to pylon
      const end = (q) => [q.x + Math.cos(q.yaw) * w * s, q.y + y - 1.5, q.z - Math.sin(q.yaw) * w * s], A = end(line[j]), B = end(line[j + 1]), at = (t) => [0, 1, 2].map((i) => A[i] + (B[i] - A[i]) * t - (i === 1 ? 4 * t * (1 - t) * 4.5 : 0));
      for (let i = 0; i < 10; i++) p.push(...at(i / 10), ...at((i + 1) / 10));
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }, []);
  return <lineSegments geometry={geo}><lineBasicMaterial color="#1c1a17" /></lineSegments>;
}

// ---------- portfolio places ----------
const ACCENT = { profile: '#f0a21c', rapsheet: '#4d86ff', project: '#f0a21c', career: '#e8d8b0', education: '#e8d8b0', skills: '#ff6a2a', resume: '#f0a21c', contact: '#f0a21c', secret: '#7dff9a' };
function nameBoard(p, title) { // no place: the car park, or a landmark with its own [name, line, colour]
  if (title) return signTexture(title[0], title[1], { accent: title[2], ...(title[1] ? {} : { bg: '#8d958b', fg: '#8c2419', accent: '#8d958b' }) }).image;
  if (!p) return signTexture('ROCKPORT GARAGE', 'Open to the roof', { accent: '#f0a21c' }).image;
  const project = projectFor(p.id), a = ACCENT[p.type];
  const sub = { profile: 'Driver profile', rapsheet: 'Education and milestones', career: 'Career', education: 'Education and research', skills: 'Skills and tuning', secret: 'Knock twice' }[p.type];
  return (p.look === 'billboard' ? posterTexture(p.type === 'resume' ? 'RÉSUMÉ' : 'HIRE THE DRIVER', p.type === 'resume' ? `${PERSONAL_INFO.name} · pull over to download` : 'Next exit: contact', null, a)
    : signTexture(p.name.toUpperCase(), project ? project.title : sub, { accent: a })).image;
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

// Crossed leaf cards gathered into a few uneven clumps on forked branches, each lit as its own round mass with the whole crown behind it
const CLUMPS = [[0.1, 5.5, 0, 1.5], [1.35, 4.5, 0.5, 1.15], [-1.2, 4.75, 0.75, 1.1], [-0.5, 4.2, -1.3, 1.1], [0.85, 5.2, -1, 1], [-0.45, 6.55, 0.25, 0.95]];
function canopy() {
  const R = rng(8), p = [], n = [], uv = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [cx, cy, cz, r] of CLUMPS) for (let i = 0, m = Math.round(r * 5.2); i < m; i++) {
    const a = i * 2.4 + cx, h = 1 - ((i + 0.5) / m) * 1.7, f = Math.sqrt(Math.max(0, 1 - h * h)) * 0.72, c = [cx + Math.cos(a) * f * r, cy + h * r * 0.66, cz + Math.sin(a) * f * r], s = r * (0.72 + R() * 0.3);
    q.setFromEuler(e.set(R() * 1.6 - 0.8, R() * 6.28, R() * 1.2));
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set(x * s, y * s, 0).applyQuaternion(q); p.push(c[0] + v.x, c[1] + v.y, c[2] + v.z); uv.push((x + 1) / 2, (y + 1) / 2);
      const X = c[0] + v.x, Y = c[1] + v.y, Z = c[2] + v.z; v.set((X - cx) * 1.1 + X * 0.35, (Y - cy) * 1.2 + (Y - 4.6) * 0.45, (Z - cz) * 1.1 + Z * 0.35).normalize(); n.push(v.x, v.y, v.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const limb = ([ax, ay, az], [bx, by, bz], r) => { const d = new THREE.Vector3(bx - ax, by - ay, bz - az), l = d.length(); return new THREE.CylinderGeometry(r * 0.5, r, l, 5, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(ax, ay, az); };
const AUTUMN = ['#7d6a2c', '#8c5524', '#5f6630', '#8f7030', '#6a4a24', '#4f5c2e', '#56602f', '#736a34'].map((c) => new THREE.Color(c));
// no two alike: some broad, some drawn up tall
const build = (t) => { if (t.palm) return t.size; const a = (t.seed * 37) % 1, w = t.size * (1.15 - a * 0.45); return [w, t.size * (0.85 + a * 0.5), w]; };
const treeAt = (t) => compose(t.x, t.y - 0.1, t.z, t.seed * 6.28, build(t));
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
      leaf: canopy(), trunk: join([limb([0, -0.3, 0], [0.06, 2.9, 0.04], 0.27), ...CLUMPS.slice(0, 5).map(([x, y, z], i) => limb([0.05, 1.9 + i * 0.25, 0.03], [x * 0.8, y, z * 0.8], 0.12))]),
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
      if ((t.x - x) ** 2 + (t.z - z) ** 2 > reach * reach || (t.palm ? b : a) === POOL) { g.kind.array[c] = +t.palm; fill(far, c++, compose(t.x, t.y - 0.1, t.z, 0, build(t)), t.palm ? WHITE : treeTint(t)); continue; }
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
    for (const k of signals) for (const e of adj[k]) { // one per approach, on the far side of the junction if there is a kerb to stand on
      const p = pointOnEdge(e, k, 13), q = roads[e.road], dx = -p.tx, dz = -p.tz, rx = -dz, rz = dx, [nx, nz] = NODES[k], off = q.hw + 1.5;
      let x = nx + dx * 11 + rx * off, z = nz + dz * 11 + rz * off;
      if (kerbGap(x, z) < 0.7) { x = p.x + rx * off; z = p.z + rz * off; }
      const m = { x, z, yaw: Math.atan2(-dx, -dz), ns: Math.abs(dz) > Math.abs(dx) };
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
    b.box({ x: PLAZA.x, z: PLAZA.z, y: 0.02, w: 74, d: 60, h: 0.1 }, { col: [0.78, 0.7, 0.58] });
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
  // three-sided billboards: every few seconds the slats turn, one after another, and the next project is showing
  const mats = useRef([]), posters = useMemo(() => PROJECTS.map((p) => posterTexture(p.title, p.technologies.slice(0, 2).join(' · '), p.image)), []);
  const turn = useRef(-1);
  const slats = useMemo(() => {
    const u = { uTurn: { value: 0 } };
    return { u, next: boards.map((_, i) => ({ value: posters[(i + 1) % posters.length] })), patch: (i) => (s) => {
      Object.assign(s.uniforms, u, { uNext: slats.next[i] });
      s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uTurn; uniform sampler2D uNext;
        vec3 slat(vec2 p){ // the old face swings away to one side of each slat while the new one swings in from the other
          float q = p.x * 26., c = fract(q), a = clamp(uTurn * 2.2 - floor(q) / 26. * 1.2, 0., 1.) * 1.5708, w = cos(a) / (cos(a) + sin(a));
          bool old = c < w; float u = (floor(q) + (old ? c / w : (c - w) / (1. - w))) / 26.;
          return (old ? texture2D(map, vec2(u, p.y)).rgb * mix(.35, 1., cos(a)) : texture2D(uNext, vec2(u, p.y)).rgb * mix(.35, 1., sin(a)));
        }
        void main() {`).replace('#include <map_fragment>', 'diffuseColor.rgb *= slat(vMapUv);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= slat(vMapUv);');
    } };
  }, [posters]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime / 8, n = Math.floor(t);
    slats.u.uTurn.value = Math.max(0, (t - n - 0.8) * 5);
    if (n === turn.current) return;
    turn.current = n; slats.u.uTurn.value = 0;
    mats.current.forEach((m, i) => { if (m) { m.map = m.emissiveMap = posters[(n + i) % posters.length]; slats.next[i].value = posters[(n + i + 1) % posters.length]; } });
  });
  useEffect(() => () => posters.forEach((t) => t.dispose()), [posters]);
  return (
    <>
      <lineSegments geometry={cable}><lineBasicMaterial color="#5a2f1c" /></lineSegments>
      {boards.map((t, i) => (
        <group key={i} position={[t.x, t.y + 8.6, t.z]} rotation-y={t.yaw}>
          <mesh position-z={0.23}><planeGeometry args={[12, 6]} /><meshStandardMaterial ref={(m) => { mats.current[i] = m; }} map={posters[i % posters.length]} emissiveMap={posters[i % posters.length]} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.6} onBeforeCompile={slats.patch(i)} customProgramCacheKey={() => 'slats'} /></mesh>
        </group>
      ))}
    </>
  );
}
