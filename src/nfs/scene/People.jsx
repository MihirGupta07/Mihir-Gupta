// Draws the people in ../life.js. One body for everybody, in one draw: clothes, hair and bags are parts of it that each person wears or not,
// and the walk, with hips, knees, shoulders and elbows, is worked out on the graphics card.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { compose } from './City';
import { surface } from './shading';
import { makePeople, stepPeople } from '../life';
import { rig, get } from '../store';

const C = (list) => list.map((c) => new THREE.Color(c));
const TOPS = C(['#5f574c', '#39404d', '#74382f', '#8b8577', '#4c5a46', '#a08a62', '#2a2c31', '#5d6e7e', '#7c6a52', '#8a5a34', '#c2bba9', '#3d2b34', '#45623f', '#b0913f']), LEGS = C(['#2b3a52', '#36465f', '#25262a', '#4a4134', '#6c6350', '#1d2230', '#55524c']), VEST = new THREE.Color('#d9651a');
const HIP = 0.88, KNEE = 0.47, SHOULDER = 1.4, ELBOW = 1.12;
// What a corner belongs to. joint: [0 body, 1 leg, 2 arm], side; skin: which colour; part: always there, or only if worn
const SKIN = 1, TOP = 2, LEG = 3, HAIR = 4, SHOE = 5, BAG = 6, LONG = 1, HAT = 2, COAT = 3, SACK = 4;
function person(sides) {
  const p = [], n = [], tag = [], kind = [], index = [];
  // a limb, a body, a head: rings of [height, x, z, half width, half depth], bottom first
  const tube = (rings, colour, { limb = 0, side = 0, part = 0 } = {}) => {
    const k = p.length / 3, m = sides;
    rings.forEach(([y, x, z, w, d], j) => { const a = rings[Math.max(0, j - 1)], b = rings[Math.min(rings.length - 1, j + 1)], lean = ((a[3] + a[4]) - (b[3] + b[4])) / 2 / Math.max(0.01, b[0] - a[0]); for (let i = 0; i < m; i++) { const t = (i / m) * 6.2832, c = Math.sin(t), s = Math.cos(t), l = Math.hypot(c / w, s / d); p.push(x + c * w, y, z + s * d); const v = new THREE.Vector3(c / w / l, lean, s / d / l).normalize(); n.push(v.x, v.y, v.z); tag.push(limb, side, colour); kind.push(part); } });
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < m; i++) { const a = k + j * m + i, b = k + j * m + ((i + 1) % m); index.push(a, b, b + m, a, b + m, a + m); }
    for (const [j, up] of [[0, false], [rings.length - 1, true]]) for (let i = 1; i + 1 < m; i++) { const o = k + j * m; index.push(...(up ? [o, o + i, o + i + 1] : [o, o + i + 1, o + i])); }
  };
  for (const s of [-1, 1]) {
    const x = s * 0.088, a = s * 0.215;
    tube([[0.07, x, -0.005, 0.045, 0.05], [0.3, x, -0.02, 0.058, 0.064], [0.47, x, 0.005, 0.06, 0.066], [0.7, x, 0.005, 0.078, 0.086], [0.92, x * 0.95, 0, 0.088, 0.105]], LEG, { limb: 1, side: s });
    tube([[0, x, 0.045, 0.048, 0.13], [0.055, x, 0.035, 0.046, 0.115], [0.1, x, -0.005, 0.042, 0.058]], SHOE, { limb: 1, side: s });
    tube([[0.85, a + s * 0.03, 0, 0.032, 0.04], [0.97, a + s * 0.02, 0, 0.036, 0.042], [1.12, a + s * 0.012, 0, 0.044, 0.048], [1.3, a, 0, 0.052, 0.058], [1.42, a - s * 0.025, 0, 0.05, 0.056], [1.46, a - s * 0.055, 0, 0.03, 0.035]], TOP, { limb: 2, side: s });
    tube([[0.74, a + s * 0.032, 0.012, 0.018, 0.03], [0.8, a + s * 0.032, 0.008, 0.026, 0.04], [0.87, a + s * 0.03, 0, 0.022, 0.028]], SKIN, { limb: 2, side: s });
  }
  tube([[0.86, 0, 0, 0.158, 0.108], [0.96, 0, 0, 0.162, 0.112], [1.08, 0, 0.005, 0.146, 0.1], [1.26, 0, 0.008, 0.178, 0.118], [1.39, 0, 0, 0.185, 0.105], [1.455, 0, -0.005, 0.12, 0.08], [1.49, 0, -0.008, 0.066, 0.064]], TOP);
  tube([[1.46, 0, -0.005, 0.05, 0.052], [1.53, 0, 0.002, 0.046, 0.05]], SKIN);
  tube([[1.5, 0, 0.03, 0.034, 0.036], [1.535, 0, 0.022, 0.056, 0.066], [1.6, 0, 0.012, 0.071, 0.088], [1.67, 0, 0.008, 0.074, 0.092], [1.72, 0, 0.004, 0.066, 0.083]], SKIN);
  tube([[1.585, 0, 0.1, 0.012, 0.018], [1.63, 0, 0.096, 0.008, 0.01]], SKIN); // a nose
  tube([[1.6, 0, -0.03, 0.073, 0.072], [1.66, 0, -0.018, 0.082, 0.09], [1.705, 0, 0.0, 0.082, 0.1], [1.75, 0, -0.004, 0.064, 0.08], [1.775, 0, -0.008, 0.03, 0.04]], HAIR);
  tube([[1.38, 0, -0.085, 0.07, 0.03], [1.5, 0, -0.07, 0.085, 0.05], [1.64, 0, -0.03, 0.09, 0.085], [1.7, 0, -0.01, 0.084, 0.095]], HAIR, { part: LONG });
  tube([[1.69, 0, 0.055, 0.075, 0.13], [1.7, 0, 0.01, 0.09, 0.108], [1.76, 0, -0.005, 0.08, 0.095], [1.795, 0, -0.008, 0.04, 0.05]], TOP, { part: HAT });
  tube([[0.5, 0, 0, 0.215, 0.18], [0.72, 0, 0, 0.19, 0.155], [0.95, 0, 0, 0.17, 0.122], [1.1, 0, 0.004, 0.155, 0.11]], TOP, { part: COAT });
  tube([[0.36, 0.262, 0.03, 0.05, 0.15], [0.62, 0.262, 0.03, 0.045, 0.145], [0.76, 0.25, 0.02, 0.006, 0.04]], BAG, { part: SACK });
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', p, 3], ['normal', n, 3], ['tag', tag, 3], ['part', kind, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m));
  return g.setIndex(index);
}
// gait: step, stride, how far faded, pose. look: skin tone, hair, colour of the bag, time offset. wear: long hair, hat, coat, bag
function bodyMat() {
  const m = surface(new THREE.MeshStandardMaterial({ roughness: 0.92 }), { rim: 0.3 }), before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, gl) => {
    before(s, gl);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 tag, top, legs; attribute float part; attribute vec4 gait, look, wear; uniform float uTime; varying float vGone; varying vec3 vCol;
      vec2 turn(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, c * v.y + s * v.x); } // v is z, y: + swings what hangs down forwards
      float bend(float y, float joint){ return smoothstep(joint + .05, joint - .05, y); }`)
      .replace('#include <beginnormal_vertex>', `
        vec3 at = position, objectNormal = normal; float pose = gait.w, phase = gait.x + (tag.y > 0. ? 3.1416 : 0.), moving = step(.01, gait.y), breath = sin(uTime * 1.6 + look.w * 20.), chat = sin(uTime * 2.3 + look.w * 40.) * sin(uTime * .9 + look.w * 9.);
        float worn = part < .5 ? 1. : part < 1.5 ? wear.x : part < 2.5 ? wear.y : part < 3.5 ? wear.z : wear.w;
        float talk = step(abs(pose - 1.), .1), phone = step(abs(pose - 2.), .1), tucked = step(abs(pose - 3.), .1), sit = step(abs(pose - 4.), .1), right = step(tag.y, 0.), up = 0., low = 0., root = 1e3, mid = 0.;
        if (tag.x == 1.) { root = ${HIP.toFixed(2)}; mid = ${KNEE.toFixed(2)};
          up = sin(phase) * .52 * gait.y + sit * 1.45; low = -(.08 + .95 * max(0., cos(phase - .3))) * gait.y * moving - sit * 1.5; }
        else if (tag.x == 2. || part > 3.5) { float ph = part > 3.5 ? gait.x + 3.1416 : phase; root = ${SHOULDER.toFixed(2)}; mid = ${ELBOW.toFixed(2)};
          up = -sin(ph) * .5 * gait.y * (part > 3.5 ? .4 : 1.) + (1. - moving) * (breath * .02 + talk * (.35 + .2 * chat * (right * 2. - 1.)) + phone * right * .5 - tucked * .12 + sit * .5);
          low = part > 3.5 ? 0. : .22 + moving * (.25 * gait.y + .35 * gait.y * gait.y) + (1. - moving) * (talk * (1. + .5 * chat) + phone * right * 2.05 + tucked * .62 + sit * .75); }
        if (root < 100.) { float b = bend(at.y, mid);
          vec2 q = vec2(at.z, at.y - mid); q = mix(q, turn(q, low), b); q.y += mid - root; q = turn(q, up); at.z = q.x; at.y = q.y + root;
          objectNormal.zy = turn(objectNormal.zy, up + low * b); }
        if (part > 2.5 && part < 3.5) at.z += sin(gait.x * 2.) * .03 * gait.y * (1.1 - at.y); // the hem
        if (tag.x == 0. && part < 3.5) { at.x += sin(gait.x) * .012 * gait.y; at.z += (at.y - ${HIP.toFixed(2)}) * (.05 * moving * (1. + gait.y) + phone * .02); if (at.y > 1.5) at.z += phone * .02; }
        at.y += abs(cos(gait.x)) * .035 * gait.y - .02 * gait.y - sit * .41;
        at = mix(vec3(0., 1., 0.), at, worn);`)
      .replace('#include <begin_vertex>', `vec3 transformed = at; vGone = gait.z;
        vec3 skin = mix(vec3(.56, .34, .23), vec3(.11, .055, .032), look.x), hair = look.y < .75 ? mix(vec3(.02, .014, .01), vec3(.12, .06, .025), look.y / .75) : look.y < .9 ? vec3(.34, .22, .09) : vec3(.3, .29, .27);
        vCol = tag.z < 1.5 ? skin : tag.z < 2.5 ? top : tag.z < 3.5 ? legs : tag.z < 4.5 ? hair : tag.z < 5.5 ? vec3(.03, .025, .02) : mix(vec3(.5, .42, .3), vec3(.1, .05, .04), look.z);
        if (tag.z > 1.5 && tag.z < 2.5 && part < .5 && tag.x < .5 && position.z > .03 && abs(position.x) < .05 && wear.z > .5) vCol = mix(top, vec3(.5), .6); // a shirt under the coat`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vGone; varying vec3 vCol;\nvoid main() {\n if (vGone > fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) + .001) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vCol;');
  };
  m.customProgramCacheKey = () => `${key}people`; return m;
}
const SHAPE = [['gait', 4], ['look', 4], ['wear', 4], ['top', 3], ['legs', 3]], rnd = (p, n) => { const v = Math.sin(p.tint * 917.3 + n * 78.23) * 43758.5453; return v - Math.floor(v); };
export function People({ count }) {
  const near = useRef(), far = useRef(), list = useRef(null);
  const g = useMemo(() => { const mat = bodyMat(), make = (sides) => { const geo = person(sides); for (const [k, n] of SHAPE) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(count * n), n)); return geo; }; return { mat, near: make(8), far: make(4) }; }, [count]);
  useEffect(() => () => { g.near.dispose(); g.far.dispose(); g.mat.dispose(); }, [g]);
  useFrame(({ camera }, raw) => {
    const all = (rig.people = list.current ??= makePeople(count, rig.car)), mode = get().mode, dt = Math.min(raw, 0.05), n = [0, 0], out = [[near.current, g.near], [far.current, g.far]];
    if (mode === 'driving' || mode === 'menu') stepPeople(all, rig.car, dt, rig.time);
    for (const p of all) {
      if (!p.here || p.gone >= 1) continue;
      const which = (p.x - camera.position.x) ** 2 + (p.z - camera.position.z) ** 2 > 900 ? 1 : 0, [mesh, geo] = out[which], i = n[which]++, a = geo.attributes, moving = p.v > 0.2;
      const woman = rnd(p, 1) < 0.5, coat = rnd(p, 2) < 0.3, hat = p.hat || (!woman && rnd(p, 3) < 0.25);
      mesh.setMatrixAt(i, compose(p.x, p.y, p.z, p.yaw, woman ? [p.size * 0.9, p.size * 0.95, p.size * 0.92] : [p.size * 1.04, p.size * 1.02, p.size * 1.04]));
      a.gait.setXYZW(i, p.step, moving ? Math.min(1.25, 0.42 + p.v * 0.3) : 0, p.gone ?? 0, moving ? 0 : p.pose); a.look.setXYZW(i, rnd(p, 4) ** 1.5, rnd(p, 5), rnd(p, 6), p.tint); a.wear.setXYZW(i, woman && rnd(p, 7) < 0.75 ? 1 : 0, hat ? 1 : 0, coat && p.pose !== 4 && !p.hat ? 1 : 0, rnd(p, 8) < 0.35 && p.pose !== 4 && !p.hat ? 1 : 0);
      (p.hat ? VEST : TOPS[Math.floor(p.tint * TOPS.length)]).toArray(a.top.array, i * 3); LEGS[Math.floor(rnd(p, 9) * LEGS.length)].toArray(a.legs.array, i * 3);
    }
    out.forEach(([mesh, geo], k) => { mesh.count = n[k]; mesh.instanceMatrix.needsUpdate = true; for (const [name] of SHAPE) geo.attributes[name].needsUpdate = true; });
  });
  return <><instancedMesh ref={near} args={[g.near, g.mat, count]} castShadow receiveShadow frustumCulled={false} /><instancedMesh ref={far} args={[g.far, g.mat, count]} castShadow receiveShadow frustumCulled={false} /></>;
}
