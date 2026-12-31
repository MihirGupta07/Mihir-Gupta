// The hero car: a wide-body touring coupe lofted from cross-sections, with its livery painted in textures.js.
// Nose points along +z, y = 0 is the road.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder } from './build';
import { surface } from './shading';
import { liveryTexture, cabinTexture, signTexture, canvas, tex, FONT } from './textures';
import { rig, get } from '../store';

// z, half width, underside, shoulder height, centre height
const STATIONS = [
  [2.26, 0.6, 0.24, 0.5, 0.54], [2.2, 0.76, 0.2, 0.56, 0.61], [2.02, 0.86, 0.17, 0.63, 0.69], [1.72, 0.905, 0.16, 0.69, 0.76], [1.36, 0.92, 0.16, 0.735, 0.815],
  [0.95, 0.89, 0.16, 0.78, 0.875], [0.4, 0.87, 0.16, 0.82, 0.9], [-0.3, 0.87, 0.16, 0.85, 0.92], [-0.95, 0.89, 0.16, 0.885, 0.95], [-1.36, 0.925, 0.17, 0.905, 0.97],
  [-1.8, 0.91, 0.2, 0.92, 0.985], [-2.12, 0.86, 0.26, 0.915, 0.975], [-2.24, 0.78, 0.32, 0.86, 0.91],
];
const AXLES = [1.36, -1.36];
const LEN = 4.7;
const sideUV = (z, y) => [(z + LEN / 2) / LEN, 0.5 + Math.min(1, Math.max(0, y / 1.4)) * 0.5];
const topUV = (z, x) => [(z + LEN / 2) / LEN, 0.25 + x * 0.25];

function bodyGeo() {
  const rows = [];
  for (let i = 0; i < STATIONS.length - 1; i++) for (let k = 0; k < 4; k++) {
    const P = [STATIONS[Math.max(0, i - 1)], STATIONS[i], STATIONS[i + 1], STATIONS[Math.min(STATIONS.length - 1, i + 2)]], t = k / 4;
    rows.push(P[1].map((_, j) => { const [a, b, c, d] = P.map((q) => q[j]); return j === 0 ? b + (c - b) * t : 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); }));
  }
  rows.push(STATIONS.at(-1));
  const ring = ([z, w0, lo, sh, top]) => {
    const flare = Math.max(...AXLES.map((a) => Math.exp(-(((z - a) / 0.36) ** 4)))), w = w0 + flare * 0.05;
    const half = [[0, lo], [w * 0.86, lo], [w * 0.97, lo + 0.07], [w - 0.015, lo + 0.2], [w, sh - 0.2], [w * 0.985, sh - 0.07], [w * 0.93, sh], [w * 0.8, sh + (top - sh) * 0.45], [w * 0.42, top - 0.005], [0, top]];
    return [...half.map(([x, y]) => [x, y, z]), ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y, z])];
  };
  const p = [], uv = [], push = (a, b, c) => {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    for (const v of [a, b, c]) { p.push(...v); uv.push(...(Math.abs(n.y) > 0.62 ? topUV(v[2], v[0]) : sideUV(v[2], v[1]))); }
  };
  const R = rows.map(ring), n = R[0].length;
  for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < n; j++) { const a = R[i][j], b = R[i][(j + 1) % n], c = R[i + 1][(j + 1) % n], d = R[i + 1][j]; push(a, b, c); push(a, c, d); }
  for (const [r, s] of [[R[0], 1], [R.at(-1), -1]]) for (let j = 0; j < n; j++) { const m = [0, 0.42, r[0][2]], a = r[j], b = r[(j + 1) % n]; s > 0 ? push(m, b, a) : push(m, a, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return toCreasedNormals(g, 0.62);
}

// Cabin: a smooth shell. The glass is painted on (see cabinTexture) and reads as glass because the clearcoat covers everything.
const ROOF = [[1.06, 0.86], [0.8, 0.985], [0.5, 1.13], [0.24, 1.25], [0.04, 1.318], [-0.25, 1.35], [-0.55, 1.352], [-0.82, 1.325], [-1.06, 1.245], [-1.32, 1.12], [-1.56, 0.99], [-1.72, 0.9]];
const cabinSide = (z, y) => [(z + 1.72) / 2.78, 0.5 + Math.max(0, Math.min(1, (y - 0.84) / 0.54)) * 0.5];
function cabinGeo() {
  const curve = new THREE.CatmullRomCurve3(ROOF.map(([z, y]) => new THREE.Vector3(0, y, z))), rows = curve.getPoints(44), y0 = 0.84;
  const ring = ({ y, z }) => {
    const h = y - y0, ends = 1 - 0.1 * Math.abs((z + 0.33) / 1.39) ** 3, x = (t) => (0.79 - 0.235 * ((h * t) / 0.51)) * ends, r = Math.min(0.09, h * 0.5);
    const half = [[x(0), y0], [x(0.35), y0 + h * 0.35], [x(0.7), y0 + h * 0.7], [x(1) + 0.012, y - r * 0.75], [x(1) - r * 0.35, y - r * 0.28], [x(1) - r * 1.2, y - 0.012], [x(1) * 0.5, y + 0.004], [0, y + 0.01]];
    return [...half.map(([a, b]) => [a, b, z]), ...half.slice(0, -1).reverse().map(([a, b]) => [-a, b, z])];
  };
  const p = [], uv = [], R = rows.map(ring), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  const push = (a, b, c) => {
    N.crossVectors(A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), B.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    for (const v of [a, b, c]) { p.push(...v); uv.push(...(Math.abs(N.x) > 0.62 ? cabinSide(v[2], v[1]) : [(v[2] + 1.72) / 2.78, 0.25 + v[0] * 0.28])); }
  };
  for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j + 1 < R[0].length; j++) { const a = R[i][j], b = R[i][j + 1], c = R[i + 1][j + 1], d = R[i + 1][j]; push(a, b, c); push(a, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return toCreasedNormals(g, 0.9);
}

function trimGeo() {
  const b = new Builder(), k = [0.013, 0.013, 0.015], grey = [0.05, 0.05, 0.055];
  b.box({ x: 0, y: 0.11, z: 2.06, w: 1.34, d: 0.54, h: 0.035 }, { col: k }); // splitter
  b.box({ x: 0, y: 0.11, z: 1.95, w: 1.74, d: 0.4, h: 0.035 }, { col: k });
  b.box({ x: 0, y: 0.2, z: 2.2, w: 0.98, d: 0.12, h: 0.17 }, { col: k }); // lower intake
  for (const s of [-1, 1]) {
    b.box({ x: s * 0.68, y: 0.23, z: 2.16, w: 0.24, d: 0.12, h: 0.12, yaw: s * 0.25 }, { col: k });
    b.box({ x: s * 0.14, y: 0.45, z: 2.21, w: 0.2, d: 0.12, h: 0.115 }, { col: k }); // twin grille
    b.box({ x: s * 0.36, y: 0.79, z: 1.42, w: 0.24, d: 0.38, h: 0.045, yaw: s * 0.12 }, { col: k }); // bonnet vents
    b.box({ x: s * 0.9, y: 0.1, z: 0, w: 0.09, d: 1.95, h: 0.1 }, { col: k }); // skirts
    b.box({ x: s * 0.94, y: 0.93, z: 0.72, w: 0.24, d: 0.13, h: 0.13, yaw: -s * 0.15 }, { col: grey }); // mirrors
    b.box({ x: s * 0.955, y: 0.5, z: 0.82, w: 0.02, d: 0.24, h: 0.1 }, { col: k }); // wing vents
    b.box({ x: s * 0.62, y: 0.94, z: -1.98, w: 0.035, d: 0.24, h: 0.3 }, { col: k }); // wing uprights
    b.box({ x: s * 0.87, y: 1.12, z: -2.06, w: 0.025, d: 0.4, h: 0.2 }, { col: k });
    b.box({ x: s * 0.4, y: 0.24, z: -2.27, w: 0.13, d: 0.16, h: 0.1 }, { col: [0.13, 0.125, 0.12] }); // exhausts
  }
  b.box({ x: 0, y: 1.22, z: -2.06, w: 1.74, d: 0.34, h: 0.035 }, { col: k }); // wing blade
  b.box({ x: 0, y: 0.62, z: -2.235, w: 0.62, d: 0.05, h: 0.17 }, { col: [0.02, 0.05, 0.16] }); // plate recess
  b.box({ x: 0, y: 0.955, z: -2.13, w: 1.5, d: 0.1, h: 0.03, yaw: 0 }, { col: k }); // boot lip
  b.box({ x: 0, y: 0.19, z: -2.17, w: 1.3, d: 0.2, h: 0.17 }, { col: k }); // diffuser
  for (const x of [-0.4, -0.14, 0.14, 0.4]) b.box({ x, y: 0.14, z: -2.22, w: 0.02, d: 0.28, h: 0.2 }, { col: grey });
  return b.geo();
}

function wheelGeo() {
  const b = new Builder(), rim = [0.78, 0.79, 0.8];
  for (let i = 0; i < 10; i++) { // spokes lie in the y/z plane, facing +x
    const t = (i / 10) * 6.2832 + (i % 2 ? 0.11 : -0.11), s = Math.sin(t), c = Math.cos(t), w = 0.022;
    const P = (r, o, x) => [x, c * r - s * o, s * r + c * o];
    b.quad(P(0.03, w, 0.135), P(0.03, -w, 0.135), P(0.264, -w * 0.8, 0.128), P(0.264, w * 0.8, 0.128), undefined, rim);
  }
  return b.geo();
}

export function CarModel({ apiRef }) {
  const g = useMemo(() => {
        const num = tex(canvas(256, 256, (c) => { c.font = `italic 900 190px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 16; c.strokeStyle = '#0b1c46'; c.strokeText('07', 122, 138); c.fillStyle = '#fff'; c.fillText('07', 122, 138); }), { repeat: false });
    return { body: bodyGeo(), cabin: cabinGeo(), trim: trimGeo(), wheel: wheelGeo(), num, plate: signTexture('MIHIR 07', null, { bg: '#efe9d8', fg: '#1a1a1a', accent: '#1550c4', w: 256, h: 64 }), livery: liveryTexture(), cabinMap: cabinTexture() };
  }, []);
  const mats = useMemo(() => ({
    paint: surface(new THREE.MeshPhysicalMaterial({ map: g.livery, roughness: 0.32, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.25, side: THREE.DoubleSide }), { rim: 0.75 }),
    cabin: surface(new THREE.MeshPhysicalMaterial({ map: g.cabinMap, roughness: 0.3, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.35, side: THREE.DoubleSide }), { rim: 0.75 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, envMapIntensity: 0.35 }),
    tyre: new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.95 }),
    rim: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.8, roughness: 0.28, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: '#070707', roughness: 1, side: THREE.DoubleSide }),
    head: new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.2, 5) }),
    tail: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.03, 0.02) }),
    blinkL: new THREE.MeshBasicMaterial(), blinkR: new THREE.MeshBasicMaterial(),
    rev: new THREE.MeshBasicMaterial(),
    flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 4.5, 16), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  }), [g]);
  const wheels = useRef([]), hubs = useRef([]), flames = useRef();
  useFrame(({ clock }) => {
    const c = rig.car, t = clock.elapsedTime;
    hubs.current.forEach((h, i) => { if (h) h.rotation.y = i < 2 ? c.steer * 0.48 / (1 + Math.abs(c.vf) / 40) - (c.slide > 0.3 ? Math.sign(c.vr) * c.slip * 0.5 : 0) : 0; });
    wheels.current.forEach((w, i) => { if (w && !(c.hand && i > 1)) w.rotation.x = c.wheel; });
    const stop = c.braking || c.hand;
    mats.tail.color.setRGB(stop ? 6 : 0.55, stop ? 0.1 : 0.01, stop ? 0.05 : 0.008);
    mats.rev.color.setScalar(c.gear === 0 && c.vf < -0.5 ? 2.5 : 0.16);
    const slow = Math.abs(c.vf) < 14 && get().mode === 'driving', on = Math.floor(t * 3) % 2;
    mats.blinkL.color.setRGB(...(slow && c.steer > 0.5 && on ? [11, 4, 0.2] : [0.3, 0.1, 0.012]));
    mats.blinkR.color.setRGB(...(slow && c.steer < -0.5 && on ? [11, 4, 0.2] : [0.3, 0.1, 0.012]));
    flames.current.visible = c.boosting;
    flames.current.scale.z = 0.7 + Math.random() * 0.7;
  });
  return (
    <group ref={apiRef}>
      <mesh geometry={g.body} material={mats.paint} castShadow />
      <mesh geometry={g.cabin} material={mats.cabin} castShadow />
      <mesh geometry={g.trim} material={mats.trim} castShadow />
      {[1, -1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.905, 0.6, 0.12]} rotation-y={s * Math.PI / 2}><planeGeometry args={[0.52, 0.52]} /><meshStandardMaterial map={g.num} transparent alphaTest={0.3} roughness={0.4} polygonOffset polygonOffsetFactor={-4} /></mesh>
          <mesh position={[s * 0.56, 0.555, 2.13]} rotation={[-0.35, s * 0.42, 0]} material={mats.dark}><boxGeometry args={[0.44, 0.15, 0.09]} /></mesh>
          {[0.46, 0.64].map((x) => <mesh key={x} position={[s * x, 0.565, 2.185 - (x - 0.46) * 0.42]} rotation={[-0.25, s * 0.42, 0]} material={mats.head}><circleGeometry args={[0.058, 16]} /></mesh>)}
          <mesh position={[s * 0.79, 0.555, 2.075]} rotation-y={s * 0.7} material={s > 0 ? mats.blinkL : mats.blinkR}><boxGeometry args={[0.07, 0.09, 0.06]} /></mesh>
          <mesh position={[s * 0.64, 0.77, -2.2]} rotation-y={s * -0.2} material={mats.tail}><boxGeometry args={[0.38, 0.09, 0.08]} /></mesh>
          <mesh position={[s * 0.73, 0.68, -2.185]} rotation-y={s * -0.3} material={s > 0 ? mats.blinkL : mats.blinkR}><boxGeometry args={[0.17, 0.06, 0.08]} /></mesh>
          <mesh position={[s * 0.54, 0.68, -2.215]} material={mats.rev}><boxGeometry args={[0.14, 0.06, 0.06]} /></mesh>
          {AXLES.map((z) => <mesh key={z} position={[s * 0.978, 0.36, z]} rotation-y={s * Math.PI / 2} material={mats.dark}><circleGeometry args={[0.395, 24]} /></mesh>)}
          {AXLES.map((z) => <mesh key={z} position={[s * 0.965, 0.36, z]} rotation-y={Math.PI / 2} material={mats.trim}><torusGeometry args={[0.41, 0.022, 6, 24, Math.PI]} /></mesh>)}
        </group>
      ))}
      <mesh position={[0, 0.705, -2.268]} rotation-y={Math.PI}><planeGeometry args={[0.5, 0.125]} /><meshStandardMaterial map={g.plate} roughness={0.5} polygonOffset polygonOffsetFactor={-4} /></mesh>
      {[[1, 0], [-1, 0], [1, 1], [-1, 1]].map(([s, r], i) => (
        <group key={i} position={[s * 0.89, 0.335, AXLES[r]]} ref={(h) => { hubs.current[i] = h; }}>
          <group ref={(w) => { wheels.current[i] = w; }}>
            <group rotation-y={s < 0 ? Math.PI : 0}>
              <mesh rotation-z={Math.PI / 2} material={mats.tyre} castShadow><cylinderGeometry args={[0.335, 0.335, 0.25, 28]} /></mesh>
              <mesh position-x={0.1255} rotation-y={Math.PI / 2} material={mats.dark}><circleGeometry args={[0.268, 28]} /></mesh>
              <mesh geometry={g.wheel} material={mats.rim} />
              <mesh position-x={0.126} rotation-y={Math.PI / 2}><torusGeometry args={[0.266, 0.013, 6, 32]} /><meshStandardMaterial color="#c9cbce" metalness={0.85} roughness={0.25} /></mesh>
            </group>
          </group>
        </group>
      ))}
      <group ref={flames} position={[0, 0.29, -2.35]} visible={false}>
        {[-0.4, 0.4].map((x) => <mesh key={x} position={[x, 0, -0.42]} rotation-x={-Math.PI / 2} material={mats.flame}><coneGeometry args={[0.07, 0.85, 10, 1, true]} /></mesh>)}
      </group>
    </group>
  );
}
