// Draws the background life in ../life.js: the train, people, machinery, smoke, a helicopter. Every solid thing goes through one batch.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { compose } from './City';
import { batch } from './batch';
import { MOVING } from './props';
import { mul } from './kit';
import { wheel } from './vehicles';
import { U, surface } from './shading';
import { props } from '../dressing';
import { wagons, crossings, makePeople, stepPeople, heli, stepHeli, cowls, fans, smoke } from '../life';
import { PIER } from '../structures';
import { bar } from './works';
import { rig, get, useGame } from '../store';

const INK = [0.03, 0.03, 0.03], RUST = [0.24, 0.07, 0.035], BLUE = [0.05, 0.09, 0.13], OCHRE = [0.5, 0.28, 0.05], GREY = [0.3, 0.3, 0.29];
const frame = (k, L) => { k.box(0, 0.85, 0, 2.6, 0.3, L, 'plain', INK); for (const s of [-1, 1]) { for (const o of [-0.95, 0.95]) for (const x of [-0.75, 0.75]) wheel(k, x, 0.62, s * L * 0.34 + o, 0.46, 0.12, 8); k.box(0, 0.5, s * L * 0.34, 2.1, 0.3, 2.9, 'plain', INK); k.box(0, 0.8, s * (L / 2 + 0.3), 0.3, 0.3, 0.7, 'plain', INK); } };
const ribs = (k, L, y, h, c, n) => { for (let i = 0; i <= n; i++) for (const s of [-1, 1]) k.box(s * 1.36, y, (i / n - 0.5) * (L - 0.3), 0.1, h, 0.14, 'plain', c, 'fblr'); };
const MODELS = {
  loco: (k) => { // a hood unit: long bonnet, cab near the front, walkway and rails
    frame(k, 15); k.box(0, 1.15, 0, 2.8, 0.2, 15, 'plain', OCHRE); k.box(0, 1.35, -2.4, 1.9, 2.1, 9.4, 'plain', BLUE); k.box(0, 1.35, 3.6, 2.75, 2.7, 2.5, 'plain', BLUE); k.box(0, 1.35, 6, 1.9, 1.5, 2.3, 'plain', BLUE);
    k.box(0, 2.75, 3.6, 2.78, 0.75, 1.7, 'plain', INK, 'lr'); k.box(0, 2.95, 3.6, 2.2, 0.75, 2.53, 'plain', INK, 'fb'); k.box(0, 2.2, -2.4, 1.93, 0.28, 9.42, 'plain', OCHRE, 'fblr');
    for (const z of [-5.6, -3.4, -1.2]) k.drum(0, 3.45, z, 0.7, 0.7, 0.16, 10, 'plain', INK); k.box(0, 3.45, 1, 0.5, 0.45, 0.9, 'plain', INK);
    for (const s of [-1, 1]) { k.box(s * 1.34, 2.05, -2.4, 0.05, 0.05, 9.4, 'plain', OCHRE); for (let z = -7; z < 2.4; z += 1.5) k.box(s * 1.34, 1.35, z, 0.05, 0.7, 0.05, 'plain', OCHRE, 'fblr'); k.box(s * 0.35, 2.4, 7.16, 0.26, 0.22, 0.05, 'plain', [7, 6, 4.4], 'f'); }
  },
  box: (k) => { frame(k, 13.4); k.box(0, 1.15, 0, 2.7, 2.75, 13.2, 'plain', RUST); ribs(k, 13.4, 1.15, 2.75, mul(RUST, 0.7), 12); for (const s of [-1, 1]) k.box(s * 1.39, 1.25, 0, 0.1, 2.5, 2.8, 'plain', mul(RUST, 1.3)); k.box(0, 3.9, 0, 0.7, 0.08, 13, 'plain', GREY); },
  tank: (k) => { frame(k, 13.4); k.in(0, 2.35, -6.2, 0, () => { const n = 12, P = (i, z, r) => [Math.cos((i / n) * 6.283) * r, Math.sin((i / n) * 6.283) * r, z]; for (let i = 0; i < n; i++) for (const [z0, r0, z1, r1] of [[0, 0.6, 0.5, 1.28], [0.5, 1.28, 11.9, 1.28], [11.9, 1.28, 12.4, 0.6]]) k.quad('wall', P(i, z1, r1), P(i, z0, r0), P(i + 1, z0, r0), P(i + 1, z1, r1), [0, 0, 1, 1], [0.06, 0.058, 0.055]); for (const e of [0, 12.4]) for (let i = 0; i < n; i++) k.quad('wall', [0, 0, e], e ? P(i, e, 0.6) : P(i + 1, e, 0.6), e ? P(i + 1, e, 0.6) : P(i, e, 0.6), [0, 0, e], [0, 0, 1, 1], GREY); }); k.drum(0, 3.55, 0, 0.5, 0.5, 0.5, 10, 'plain', GREY); k.box(0, 2.3, 0, 2.6, 0.12, 12.2, 'plain', [0.5, 0.46, 0.36], 'lr'); },
  hopper: (k) => { frame(k, 13.4); k.box(0, 1.5, 0, 2.7, 1.75, 13, 'plain', GREY, 'fblr'); ribs(k, 13.4, 1.4, 1.95, mul(GREY, 0.6), 10); k.box(0, 1.1, 0, 2, 0.5, 9, 'plain', mul(GREY, 0.6)); k.box(0, 3.1, 0, 2.55, 0.05, 12.8, 'plain', [0.035, 0.033, 0.03], 't'); for (const z of [-4.2, -1.4, 1.4, 4.2]) k.drum(0, 3, z, 1.2, 0.2, 0.75, 8, 'plain', [0.045, 0.042, 0.04]); },
  jib: MOVING.crane.draw, digger: MOVING.digger.draw,
  trolley: (k) => { k.box(0, 0, 0, 4.4, 1, 3.4, 'plain', INK); k.box(1.9, -2.6, 0.6, 1.5, 2.3, 1.8, 'plain', [0.66, 0.6, 0.48], 'fblrtu'); },
  load: (k) => { for (const x of [-1, 1]) for (const z of [-2.4, 2.4]) k.box(x, 2.6, z, 0.07, 40, 0.07, 'plain', INK, 'fblr'); k.box(0, 0, 0, 2.5, 2.6, 6.2, 'plain', [0.1, 0.18, 0.24], 'fblrtu'); },
  cowl: (k) => { for (const [y, a, b, h] of [[0, 0.62, 0.92, 0.35], [0.35, 0.92, 0.86, 0.3], [0.65, 0.86, 0.3, 0.3]]) for (let i = 0; i < 12; i++) k.drum(0, y, 0, a, b, h, 12, 'plain', i % 2 ? [0.5, 0.49, 0.45] : [0.14, 0.135, 0.125], { from: i, to: i + 1, cap: false }); k.drum(0, 0.95, 0, 0.3, 0.1, 0.08, 8, 'plain', GREY); },
  case: (k) => { for (const [x, y, w, h] of [[0, 0.85, 2, 0.3], [0, -1.15, 2, 0.3], [-0.95, -0.9, 0.2, 1.8], [0.95, -0.9, 0.2, 1.8]]) k.box(x, y, 0.14, w, h, 0.34, 'plain', [0.22, 0.2, 0.17], 'fblrtu'); k.box(0, -0.9, 0, 1.8, 1.8, 0.04, 'plain', [0.02, 0.02, 0.02], 'f'); },
  blades: (k) => { k.box(0, -0.16, 0.12, 0.32, 0.32, 0.14, 'plain', GREY); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), P = (r, w, z) => [c * r - s * w, s * r + c * w, z]; for (const back of [0, 1]) { const q = [P(0.14, -0.1, 0.08), P(0.84, -0.3, 0.05), P(0.84, 0.3, 0.2), P(0.14, 0.1, 0.16)]; k.quad('wall', ...(back ? q.reverse() : q), [0, 0, 1, 1], [0.42, 0.4, 0.36]); } } },
  heli: (k) => { const c = [0.1, 0.13, 0.17]; k.box(0, -0.9, 0.9, 1.9, 1.5, 3.4, 'plain', c, 'fblrtu'); k.box(0, -0.3, 2.3, 1.7, 0.95, 1.1, 'plain', [0.03, 0.04, 0.05], 'fblrtu'); k.box(0, 0.55, 0.2, 1.2, 0.55, 2.2, 'plain', c, 'fblrtu'); k.box(0, 0, -3.6, 0.42, 0.5, 6, 'plain', c, 'fblrtu'); k.box(0, 0, -6.4, 0.14, 1.9, 0.9, 'plain', [0.7, 0.66, 0.58], 'fblrtu'); k.box(0, 0.15, -3.6, 0.45, 0.14, 5, 'plain', [0.7, 0.66, 0.58], 'lr'); for (const s of [-1, 1]) { k.box(s * 1, -1.6, 0.8, 0.1, 0.1, 3.6, 'plain', INK, 'fblrtu'); k.box(s * 1, -1.5, 0.1, 0.07, 0.7, 0.07, 'plain', INK, 'fblr'); k.box(s * 1, -1.5, 1.7, 0.07, 0.7, 0.07, 'plain', INK, 'fblr'); } k.box(0, 1.05, 0.2, 0.2, 0.5, 0.2, 'plain', INK); },
  wheel: (k) => { // the big wheel on Camden Pier, without its cabins
    const n = 20, r = PIER.wheel, W = [0.78, 0.75, 0.67], P = (i, q, z) => [Math.cos((i / n) * 6.2832) * q, Math.sin((i / n) * 6.2832) * q, z];
    for (const z of [-1.3, 1.3]) for (let i = 0; i < n; i++) { bar(k, P(i, r, z), P(i + 1, r, z), 0.17, W); bar(k, P(i, r * 0.62, z), P(i + 1, r * 0.62, z), 0.1, W); bar(k, [0, 0, z * 1.4], P(i, r, z), 0.08, W); bar(k, P(i, r * 0.62, z), P(i + 1, r, z), 0.07, [0.5, 0.075, 0.035]); }
    for (let i = 0; i < n; i++) { bar(k, P(i, r, -1.3), P(i, r, 1.3), 0.11, W); bar(k, P(i, r + 0.25, 1.4), P(i, r + 0.25, 1.75), 0.24, [5, 3.3, 1.5], 4); bar(k, P(i, r + 0.25, -1.4), P(i, r + 0.25, -1.75), 0.24, [5, 3.3, 1.5], 4); }
  },
  cabin: (k) => { k.box(0, -2.5, 0, 1.9, 1.1, 1.7, 'plain', [0.9, 0.9, 0.9], 'fblrtu'); k.box(0, -0.5, 0, 2, 0.16, 1.8, 'plain', [0.9, 0.9, 0.9], 'fblrtu'); for (const x of [-0.85, 0.85]) for (const z of [-0.75, 0.75]) k.box(x, -1.4, z, 0.08, 0.95, 0.08, 'plain', INK, 'fblr'); k.box(0, -0.4, 0, 0.12, 0.4, 2, 'plain', INK, 'fblr'); },
  rotor: (k) => { for (const a of [0, Math.PI / 2]) k.in(0, 1.5, 0.2, a, () => k.box(0, 0, 0, 0.32, 0.05, 11, 'plain', INK, 'fblrtu')); },
};

// ---------- people ----------
const COATS = ['#6b6258', '#3c4350', '#7a3a30', '#8b8577', '#4c5a46', '#a08a62', '#2f3136', '#5d6e7e', '#74614c', '#8a5a34'].map((c) => new THREE.Color(c)), VEST = new THREE.Color('#d9651a');
function person() {
  const p = [], n = [], c = [], tag = [], index = [];
  const box = (x, y, z, w, h, d, col, limb = [0, 0], coat = 0) => { // limb: which way it swings, and from what height. coat: 1 wears the coat colour, 2 is skin
    for (const [a, b, q] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]]]) {
      const k = p.length / 3; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 1, 2].map((i) => a[i] * s + b[i] * t + q[i]); p.push(x + (v[0] * w) / 2, y + ((v[1] + 1) * h) / 2, z + (v[2] * d) / 2); n.push(...q); c.push(...col); tag.push(...limb, coat); }
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  };
  const legs = [0.045, 0.045, 0.055], W = [1, 1, 1];
  for (const s of [-1, 1]) { box(s * 0.1, 0.06, 0, 0.16, 0.8, 0.18, legs, [s, 0.86]); box(s * 0.1, 0, 0.05, 0.15, 0.08, 0.28, [0.03, 0.025, 0.02], [s, 0.86]); box(s * 0.27, 0.82, 0, 0.11, 0.6, 0.14, W, [-s * 0.8, 1.4], 1); box(s * 0.27, 0.74, 0, 0.09, 0.1, 0.1, W, [-s * 0.8, 1.4], 2); }
  box(0, 0.8, 0, 0.42, 0.64, 0.24, W, [0, 0], 1); box(0, 1.44, 0, 0.12, 0.08, 0.12, W, [0, 0], 2); box(0, 1.5, 0.01, 0.19, 0.24, 0.21, W, [0, 0], 2); box(0, 1.66, -0.01, 0.21, 0.1, 0.24, [0.05, 0.035, 0.025]);
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', p], ['normal', n], ['color', c], ['tag', tag]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  g.setIndex(index); return g;
}
function crowdMat() {
  const m = surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { rim: 0.3 }), before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, gl) => {
    before(s, gl);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tag, coat; attribute vec4 gait; varying float vGone;') // gait: step, stride, how far faded, skin tone
      .replace('#include <color_vertex>', '#include <color_vertex>\n if (tag.z > 1.5) vColor.rgb = mix(vec3(.5, .3, .2), vec3(.1, .05, .03), gait.w); else if (tag.z > .5) vColor.rgb = coat; vGone = gait.z;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float a = sin(gait.x) * tag.x * gait.y, d = max(tag.y - position.y, 0.) * step(.01, abs(tag.x)); transformed.z += sin(a) * d; transformed.y += (1. - cos(a)) * d + abs(cos(gait.x)) * .035 * gait.y; }`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vGone;\nvoid main() {\n if (vGone > fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) + .001) discard;');
  };
  m.customProgramCacheKey = () => `${key}crowd`; return m;
}
function People({ count }) {
  const ref = useRef(), list = useRef(null);
  const g = useMemo(() => { const geo = person(), gait = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), coat = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); geo.setAttribute('gait', gait); geo.setAttribute('coat', coat); return { geo, gait, coat, mat: crowdMat() }; }, [count]);
  useEffect(() => () => { g.geo.dispose(); g.mat.dispose(); }, [g]);
  useFrame((_, raw) => {
    const all = (list.current ??= makePeople(count, rig.car)), mode = get().mode, dt = Math.min(raw, 0.05); let n = 0;
    if (mode === 'driving' || mode === 'menu') stepPeople(all, rig.car, dt);
    for (const p of all) {
      if (!p.here || p.gone >= 1) continue;
      const still = !p.path, sway = still ? Math.sin(U.uTime.value * 0.7 + p.step) * 0.12 : 0;
      ref.current.setMatrixAt(n, compose(p.x, p.y, p.z, p.yaw + sway, p.size));
      g.gait.setXYZW(n, p.step, still ? 0 : Math.min(0.85, 0.28 + p.v * 0.12), p.gone ?? 0, (p.tint * 7.3) % 1); (p.hat ? VEST : COATS[Math.floor(p.tint * COATS.length)]).toArray(g.coat.array, n * 3); n++;
    }
    ref.current.count = n; ref.current.instanceMatrix.needsUpdate = g.gait.needsUpdate = g.coat.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[g.geo, g.mat, count]} castShadow receiveShadow frustumCulled={false} />;
}

// ---------- chimney smoke ----------
const PUFFS = 16;
function Smoke() {
  const g = useMemo(() => {
    const at = [], k = [], corner = [], index = [];
    smoke.forEach((s, j) => { for (let i = 0; i < PUFFS; i++) { const n = at.length / 3; for (const c of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(s.x, s.y, s.z); k.push(i / PUFFS + j * 0.37, s.r); corner.push(...c); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); } });
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); o.setAttribute('k', new THREE.Float32BufferAttribute(k, 2)); o.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2)); o.setIndex(index);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uHazeCool: U.uHazeCool },
      vertexShader: `attribute vec2 k, corner; uniform float uTime; varying vec2 c; varying float a, far;
        void main(){ float t = fract(uTime * .035 + k.x), r = k.y * (.9 + t * 7.); c = corner; a = smoothstep(0., .05, t) * (1. - t) * (1. - t);
          vec3 p = position + vec3(t * 26. + sin(uTime * .3 + k.x * 9.) * t * 2., t * 24. - t * t * 7., t * 13. + cos(k.x * 31.) * t * 3.);
          vec4 e = viewMatrix * vec4(p, 1.); float s = sin(k.x * 40. + t * 2.), q = cos(k.x * 40. + t * 2.); far = exp(-pow(length(e.xyz) * .0016, 2.)); e.xy += mat2(q, s, -s, q) * corner * r; gl_Position = projectionMatrix * e; }`,
      fragmentShader: 'uniform vec3 uHazeCool; varying vec2 c; varying float a, far; void main(){ float d = length(c), lump = .75 + .25 * sin(c.x * 5. + c.y * 3.) * sin(c.y * 6.); gl_FragColor = vec4(mix(uHazeCool, vec3(.2, .19, .18) + uHazeCool * .35, far), smoothstep(1., .15, d) * lump * a * .5 * far); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    });
    return { o, m };
  }, []);
  return <mesh geometry={g.o} material={g.m} frustumCulled={false} renderOrder={3} />;
}

// ---------- everything solid that moves ----------
const M = new THREE.Matrix4(), N = new THREE.Matrix4(), RED = new THREE.Color(9, 0.25, 0.1), OFF = new THREE.Color(0.05, 0.015, 0.01);
const CABINS = ['#b5402c', '#d9a53a', '#3f6f7c', '#d8d0bc'].map((c) => new THREE.Color(c));
const turning = props.filter((p) => p.t === 'crane' || p.t === 'digger'), bucks = props.filter((p) => p.t === 'crossbuck'), docks = [[-190, 640], [205, 645], [300, 640]];
const swing = (t) => { const k = t % 1, s = (v) => v * v * (3 - 2 * v); return k < 0.3 ? 0 : k < 0.5 ? s((k - 0.3) / 0.2) : k < 0.8 ? 1 : 1 - s((k - 0.8) / 0.2); }; // dig, turn, tip, turn back
function Machines({ on }) {
  const lights = useRef(), t = useRef(0);
  const g = useMemo(() => batch(MODELS, surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15 }), {}), 150), []);
  useEffect(() => () => g.mesh.dispose(), [g]);
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05), live = on && ['driving', 'menu'].includes(get().mode), e = camera.position, L = lights.current; let n = 0;
    if (live) { t.current += dt; stepHeli(dt, rig.car); }
    const now = t.current, near = (q, d) => (q.x - e.x) ** 2 + (q.z - e.z) ** 2 < d * d, lamp = (x, y, z, lit) => { L.setMatrixAt(n, M.makeTranslation(x, y, z)); L.setColorAt(n++, lit ? RED : OFF); };
    g.begin();
    for (const p of turning) { const seed = p.seed * 20; if (p.t === 'crane') { g.put('jib', compose(p.x, p.y + MOVING.crane.lift, p.z, p.yaw + 0.7 + Math.sin(now * 0.06 + seed) * 1.3)); lamp(p.x, p.y + 51.2, p.z, now % 1.6 < 0.8); } else if (near(p, 260)) g.put('digger', compose(p.x, p.y, p.z, p.yaw + swing(now / 14 + seed) * 1.7)); }
    if (e.z > 150) docks.forEach(([x, z], i) => { const q = z + 12 + Math.sin(now * 0.09 + i * 2) * 21; g.put('trolley', compose(x, 28.9, q, 0)); g.put('load', compose(x, 5 + (Math.sin(now * 0.13 + i) * 0.5 + 0.5) * 12, q, 0)); });
    for (const c of cowls) if (near(c, 230)) g.put('cowl', compose(c.x, c.y, c.z, now * 2.4 + c.x, c.s));
    for (const f of fans) if (near(f, 120)) { const m = compose(f.x, f.y, f.z, f.yaw); g.put('case', m); g.put('blades', N.makeRotationZ(now * f.v).premultiply(m)); }
    { const turn = now * 0.1, r = PIER.wheel, y = PIER.y + PIER.hub; // Camden Pier
      g.put('wheel', N.makeRotationZ(turn).premultiply(M.makeTranslation(PIER.x, y, PIER.z)));
      for (let i = 0; i < 20; i++) { const a = turn + (i / 20) * 6.2832; g.put('cabin', compose(PIER.x + Math.cos(a) * r, y + Math.sin(a) * r, PIER.z, 0), CABINS[i % 4]); } }
    if (on) {
      for (const w of wagons) if (near(w, 900)) g.put(w.t, compose(w.x, w.y + 0.05, w.z, w.yaw, 1, w.pitch));
      if (heli.on) { const m = compose(heli.x, heli.y, heli.z, heli.yaw, 1, 0.1).clone(); g.put('heli', m); g.put('rotor', N.makeRotationY(now * 31).premultiply(m)); lamp(heli.x, heli.y - 1.1, heli.z, now % 1.2 < 0.15); }
      const shut = crossings.some((c) => c.shut); // wig-wag lights on the crossing signs
      for (const p of bucks) if (near(p, 300)) for (const s of [-1, 1]) lamp(p.x + Math.cos(p.yaw) * s * 0.42 + Math.sin(p.yaw) * 0.16, p.y + 1.94, p.z - Math.sin(p.yaw) * s * 0.42 + Math.cos(p.yaw) * 0.16, shut && (now % 1 < 0.5) === s > 0);
    }
    g.end(); L.count = n; L.instanceMatrix.needsUpdate = true; if (L.instanceColor) L.instanceColor.needsUpdate = true;
  });
  return <><primitive object={g.mesh} /><instancedMesh ref={lights} args={[undefined, undefined, 20]} frustumCulled={false}><sphereGeometry args={[0.13, 8, 6]} /><meshBasicMaterial /></instancedMesh></>;
}

export function Life({ people }) {
  const on = useGame((s) => s.settings.life);
  return <><Machines on={on} />{on && <People count={people} />}{on && <Smoke />}</>;
}
