import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { SoftShadows } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, HueSaturation, BrightnessContrast, ToneMapping, SMAA, N8AO } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Ground, Buildings, Places, Trees, Lamps, Signals, Setpieces, compose } from './City';
import { HeroCar } from './Gtr';
import { Builder } from './build';
import { SUN, U, surface, sunRef } from './shading';
import { Mirrors, VolumetricFog } from './post';
import { occlude, stats } from './stream';
import { PLACES, DISCOVER_R, INTERACT_R, districtAt, roadsNear, solidsNear, ground, lamps } from '../city';
import { stepCar, resetCar, inWater } from '../physics';
import { makeTraffic, stepTraffic, KINDS } from '../traffic';
import { rig, get, set, useGame, discover, toast, save, setWaypoint } from '../store';
import { updateAudio, chime } from '../audio';

const HAZE = '#cdb387';
const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Hazy late-afternoon sky, brightest around the sun
const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, haze: { value: new THREE.Color(HAZE) } },
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 d; uniform vec3 sun, haze;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*n(p); p = p*2.1 + 3.7; a *= .5; } return s; }
    void main(){
      vec3 v = normalize(d); float y = max(v.y, 0.), s = max(dot(v, sun), 0.);
      vec3 c = mix(haze * 1.12, vec3(.36, .45, .5), smoothstep(0., .55, y));
      vec2 q = v.xz / (y + .16) * vec2(1.1, 1.7);
      float k = smoothstep(.46, .78, fbm(q + 4.)) * smoothstep(.02, .22, y);
      c = mix(c, mix(vec3(.62, .54, .44), vec3(1.35, 1.12, .8), .35 + .65 * pow(s, 2.)), k * .75);
      c += vec3(1., .72, .36) * (pow(s, 6.) * .32 + pow(s, 60.) * .7 + smoothstep(.9992, .9997, s) * 14.);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
function Sky() {
  const m = useMemo(skyMat, []);
  return <mesh material={m} frustumCulled={false} renderOrder={-1}><sphereGeometry args={[10, 32, 20]} /></mesh>;
}

// What glossy things reflect: the sky over a patch of warm ground, captured once
function Reflections() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const world = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), skyMat()), floor = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2).translate(0, -2, 0), new THREE.MeshBasicMaterial({ color: '#8a7a60' }));
    sky.frustumCulled = false; sky.renderOrder = -1; world.add(sky, floor);
    const maker = new THREE.PMREMGenerator(gl), map = maker.fromScene(world, 0, 0.1, 200);
    scene.environment = map.texture;
    maker.dispose(); for (const m of [sky, floor]) { m.geometry.dispose(); m.material.dispose(); }
    return () => { scene.environment = null; map.dispose(); };
  }, [gl, scene]);
  return null;
}

function Sun({ shadows }) {
  const ref = useRef(), { scene } = useThree();
  useEffect(() => { const l = ref.current; sunRef.light = l; scene.add(l.target); return () => { sunRef.light = null; scene.remove(l.target); }; }, [scene]);
  useFrame(() => {
    const c = rig.car, x = Math.round((c.x + Math.sin(c.yaw) * 30) / 3) * 3, z = Math.round((c.z + Math.cos(c.yaw) * 30) / 3) * 3; // move in steps so edges don't crawl
    ref.current.target.position.set(x, c.y, z); ref.current.position.set(x, c.y, z).addScaledVector(SUN, 190);
  });
  return (
    <>
      <directionalLight ref={ref} color="#ffd9a0" intensity={4.2} castShadow={shadows} shadow-mapSize={[3072, 3072]} shadow-bias={-0.0004} shadow-normalBias={0.06}
        shadow-camera-left={-85} shadow-camera-right={85} shadow-camera-top={85} shadow-camera-bottom={-85} shadow-camera-near={10} shadow-camera-far={420} />
      <hemisphereLight args={['#c9d0d4', '#94794f', 2]} />
    </>
  );
}

// ---------- traffic ----------
const PAINT = ['#a33b2a', '#d9d4c6', '#39485a', '#7d8288', '#29292b', '#6c7a52', '#b98f3a', '#8fa3b0'].map((c) => new THREE.Color(c));
function vehicleGeo(kind) {
  const b = new Builder(), dark = [0.05, 0.05, 0.06], w = [1, 1, 1];
  const S = { sedan: [1.8, 4.5, 0.62, 0.85, -0.25, 2.3, 1.4], taxi: [1.8, 4.6, 0.62, 0.85, -0.25, 2.4, 1.45], hatch: [1.72, 3.9, 0.66, 0.9, -0.5, 2.4, 1.45], van: [2, 5.1, 0.8, 1.15, -0.45, 3.9, 2.25] }[kind];
  const [W, L, , belt, cz, cl, top] = S;
  // lower body with sloped ends
  const P = (x, y, z) => [x, y, z], h = L / 2, q = 0.16;
  for (const [y0, y1, a0, a1, w0, w1, col] of [[0.28, 0.6, h - 0.06, h, W / 2 - 0.05, W / 2, w], [0.6, belt, h, h - q, W / 2, W / 2 - 0.06, w]]) {
    b.quad(P(-w0, y0, a0), P(w0, y0, a0), P(w1, y1, a1), P(-w1, y1, a1), undefined, col); b.quad(P(w0, y0, -a0), P(-w0, y0, -a0), P(-w1, y1, -a1), P(w1, y1, -a1), undefined, col);
    b.quad(P(w0, y0, a0), P(w0, y0, -a0), P(w1, y1, -a1), P(w1, y1, a1), undefined, col); b.quad(P(-w0, y0, -a0), P(-w0, y0, a0), P(-w1, y1, a1), P(-w1, y1, -a1), undefined, col);
  }
  const T = W / 2 - 0.06; b.quad(P(-T, belt, h - q), P(T, belt, h - q), P(T, belt, -h + q), P(-T, belt, -h + q), undefined, w);
  const f0 = cz + cl / 2, r0 = cz - cl / 2, f1 = f0 - (kind === 'van' ? 0.5 : 0.75), r1 = r0 + (kind === 'van' ? 0.05 : 0.45), t = W / 2 - 0.24;
  b.quad(P(-T, belt, f0), P(T, belt, f0), P(t, top, f1), P(-t, top, f1), undefined, dark); b.quad(P(T, belt, r0), P(-T, belt, r0), P(-t, top, r1), P(t, top, r1), undefined, dark);
  b.quad(P(T, belt, f0), P(T, belt, r0), P(t, top, r1), P(t, top, f1), undefined, dark); b.quad(P(-T, belt, r0), P(-T, belt, f0), P(-t, top, f1), P(-t, top, r1), undefined, dark);
  b.quad(P(-t, top, f1), P(t, top, f1), P(t, top, r1), P(-t, top, r1), undefined, w);
  if (kind === 'taxi') b.box({ x: 0, y: top, z: cz, w: 0.7, d: 0.25, h: 0.2 }, { col: [1.4, 1.4, 1.2] });
  for (const s of [-1, 1]) for (const z of [L * 0.31, -L * 0.31]) for (let i = 0; i < 10; i++) { // wheels: decagons standing slightly proud
    const a = (i / 10) * 6.2832, c = ((i + 1) / 10) * 6.2832, x = s * (W / 2 + 0.03), R = 0.34, A = [x, 0.34 + Math.sin(a) * R, z + Math.cos(a) * R], C = [x, 0.34 + Math.sin(c) * R, z + Math.cos(c) * R], m = [x, 0.34, z], uv = [0, 0, 1, 0, 1, 1];
    s < 0 ? b.tri(m, A, C, uv, dark) : b.tri(m, C, A, uv, dark);
    const A2 = [x - s * 0.24, A[1], A[2]], C2 = [x - s * 0.24, C[1], C[2]];
    s < 0 ? b.quad(A, A2, C2, C, undefined, dark) : b.quad(A2, A, C, C2, undefined, dark);
  }
  const l = new Builder();
  for (const s of [-1, 1]) { l.box({ x: s * W * 0.36, y: 0.62, z: h - 0.05, w: 0.32, d: 0.1, h: 0.13 }, { col: [6, 5.2, 4] }); l.box({ x: s * W * 0.37, y: 0.64, z: -h + 0.05, w: 0.3, d: 0.1, h: 0.13 }, { col: [1.1, 0.03, 0.02] }); }
  return [b.geo(), l.geo()];
}
function Traffic({ count }) {
  const refs = useRef({}), geos = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, vehicleGeo(k)])), []);
  const body = useMemo(() => surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide }), { rim: 0.55 }), []);
  useEffect(() => { rig.traffic = makeTraffic(count, rig.car); return () => { rig.traffic = null; }; }, [count]);
  useFrame(() => {
    if (!rig.traffic) return;
    for (const k of KINDS) {
      const [a, b] = refs.current[k]; let n = 0;
      for (const v of rig.traffic) if (v.kind === k) { const m = compose(v.x, v.y, v.z, v.yaw); a.setMatrixAt(n, m); b.setMatrixAt(n, m); a.setColorAt(n++, k === 'taxi' ? PAINT[6] : PAINT[Math.floor(v.tint * PAINT.length)]); }
      a.count = b.count = n;
      a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true; if (a.instanceColor) a.instanceColor.needsUpdate = true;
    }
  });
  return KINDS.map((k) => (
    <group key={k} ref={(g) => { if (g) refs.current[k] = g.children; }}>
      <instancedMesh args={[geos[k][0], body, 8]} castShadow frustumCulled={false} />
      <instancedMesh args={[geos[k][1], undefined, 8]} frustumCulled={false}><meshBasicMaterial vertexColors /></instancedMesh>
    </group>
  ));
}

// ---------- tyre marks and smoke ----------
const MARKS = 900, PUFFS = 110;
function Tyres() {
  const s = useMemo(() => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MARKS * 18), 3).setUsage(THREE.DynamicDrawUsage));
    const p = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['look', 2], ['tint', 3]]) p.setAttribute(n, new THREE.BufferAttribute(new Float32Array(PUFFS * k), k).setUsage(THREE.DynamicDrawUsage));
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute vec2 look; attribute vec3 tint; varying float a; varying vec3 c; void main(){ a = look.y; c = tint; vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = look.x * 620. / -v.z; }',
      fragmentShader: 'varying float a; varying vec3 c; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c, a * smoothstep(1., .1, d)); }',
    });
    return { g, p, pm, n: 0, last: [null, null], puffs: Array.from({ length: PUFFS }, () => ({ life: 0 })), k: 0, acc: 0 };
  }, []);
  useFrame((_, dt) => {
    const c = rig.car, sp = Math.hypot(c.vx, c.vz), driving = get().mode === 'driving';
    const skid = driving && c.grounded && sp > 5 && (c.slip > 0.2 || c.hand || (c.braking && sp > 16)) ? Math.min(1, c.slip * 2 + 0.35) : 0, dust = driving && c.grounded && !c.paved && sp > 7;
    rig.skid = skid;
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), pos = s.g.attributes.position;
    [0.78, -0.78].forEach((o, i) => {
      const at = [c.x - sn * 1.36 - cs * o, c.y + 0.03, c.z - cs * 1.36 + sn * o];
      if (skid && c.paved) {
        const l = s.last[i];
        if (l && Math.hypot(at[0] - l[0], at[2] - l[2]) > 0.25) {
          const dx = at[0] - l[0], dz = at[2] - l[2], q = Math.hypot(dx, dz), nx = (-dz / q) * 0.12, nz = (dx / q) * 0.12;
          if (q < 5) { pos.array.set([l[0] + nx, l[1], l[2] + nz, at[0] + nx, at[1], at[2] + nz, at[0] - nx, at[1], at[2] - nz, l[0] + nx, l[1], l[2] + nz, at[0] - nx, at[1], at[2] - nz, l[0] - nx, l[1], l[2] - nz], s.n * 18); s.n = (s.n + 1) % MARKS; pos.needsUpdate = true; }
          s.last[i] = at;
        } else if (!l) s.last[i] = at;
      } else s.last[i] = null;
    });
    s.acc += dt * ((skid && c.slip > 0.24) || dust ? 60 : 0);
    while (s.acc > 1) {
      s.acc--; const q = s.puffs[s.k = (s.k + 1) % PUFFS], o = s.k % 2 ? 0.78 : -0.78;
      Object.assign(q, { x: c.x - sn * 1.5 - cs * o, y: c.y + 0.25, z: c.z - cs * 1.5 + sn * o, vx: c.vx * 0.12 + Math.random() - 0.5, vz: c.vz * 0.12 + Math.random() - 0.5, life: 1, k: dust ? 0.3 : 0.12 + skid * 0.16, dust });
    }
    const { position, look, tint } = s.p.attributes;
    s.puffs.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt * 0.9; q.x += q.vx * dt; q.z += q.vz * dt; q.y += dt * 0.9; position.setXYZ(i, q.x, q.y, q.z); q.dust ? tint.setXYZ(i, 0.55, 0.43, 0.27) : tint.setXYZ(i, 0.82, 0.78, 0.72); }
      look.setXY(i, 0.6 + (1 - q.life) * 2.8, Math.max(0, q.life) ** 1.4 * (q.k ?? 0));
    });
    position.needsUpdate = look.needsUpdate = tint.needsUpdate = true;
  });
  return (
    <>
      <mesh geometry={s.g} frustumCulled={false}><meshBasicMaterial color="#14110f" transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-14} polygonOffsetUnits={-28} /></mesh>
      <points geometry={s.p} material={s.pm} frustumCulled={false} />
    </>
  );
}

// ---------- the loop ----------
function Loop() {
  const body = useRef(), cam = useRef({ yaw: rig.car.yaw, dist: 6, y: 0, shake: 0, fov: 60, roll: 0, ready: false }), clock = useRef({ save: 0, near: 0, route: 0, slow: 0 });
  const { camera } = useThree(), sight = useMemo(() => ({ view: new THREE.Frustum(), m: new THREE.Matrix4() }), []);
  useFrame((state, raw) => {
    const dt = Math.min(raw, 0.05), c = rig.car, s = get(), driving = s.mode === 'driving', t = clock.current;
    rig.fps += (1 / Math.max(raw, 0.001) - rig.fps) * 0.05;
    // about six seconds of slow driving lowers the graphics; one long frame counts for little, so a loading hitch doesn't
    t.slow = driving && s.settings.quality === 'high' && raw > 1 / 32 ? t.slow + Math.min(raw, 0.25) : Math.max(0, t.slow - raw * 3);
    if (t.slow > 6) { t.slow = 0; set((v) => ({ settings: { ...v.settings, quality: 'low' } })); toast('Graphics', 'Lowered to keep things smooth'); }
    if (driving || s.mode === 'menu') {
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      for (let i = 0; i < n; i++) {
        rig.time += h;
        if (driving) stepCar(c, rig.input, h);
        if (rig.traffic) stepTraffic(rig.traffic, c, rig.time, h);
      }
    }
    if (driving) {
      if (rig.wantReset) { rig.wantReset = false; resetCar(c); }
      if (c.stuck > 3 || inWater(c)) { const wet = inWater(c); resetCar(c); toast(wet ? 'Out of the water' : 'Unstuck', 'Back on the road', 2200); }
      for (const l of lamps) if (!l.hit && !l.solid && Math.abs(l.x - c.x) < 3 && Math.abs(l.z - c.z) < 3) {
        const dx = l.x - c.x, dz = l.z - c.z, f = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw), r = -dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw);
        if (Math.abs(f) < 2.5 && Math.abs(r) < 1.1 && Math.hypot(c.vx, c.vz) > 3) { l.hit = 0.01; l.yaw = Math.atan2(c.vx, c.vz); c.vx *= 0.93; c.vz *= 0.93; c.hit = Math.max(c.hit, 5); }
      }
      if ((t.near += dt) > 0.1) { t.near = 0; sense(s, c); }
      if ((t.save += dt) > 6) { t.save = 0; save(); }
      if (s.waypoint && (t.route += dt) > 1.2) { t.route = 0; setWaypoint(s.waypoint); }
    }

    // body: position from physics, lean and squat from the forces on it
    const b = body.current, lat = clamp(c.yawRate * c.vf * 0.0042, -0.075, 0.075), jolt = c.landed * 0.006;
    b.position.set(c.x, c.y - jolt, c.z);
    b.rotation.set(-c.pitch * -1 - clamp(c.ax * 0.0026, -0.045, 0.04), c.yaw, c.roll + lat, 'YXZ');
    camPose(camera, cam.current, c, s, dt, state.clock.elapsedTime);
    U.uTime.value = state.clock.elapsedTime;
    camera.updateMatrixWorld();
    const sun = sunRef.light, eye2 = sun?.castShadow && sun.shadow.camera; // cells whose shadows could reach us stay in
    if (eye2) sight.view.setFromProjectionMatrix(sight.m.multiplyMatrices(eye2.projectionMatrix, eye2.matrixWorldInverse));
    if (sun) U.uShadowAt.value.set(sun.target.position.x, sun.target.position.z); U.uLive.value = eye2 ? 1 : 0;
    occlude(camera.position, eye2 ? sight.view : null);
    U.uSunView.value.copy(SUN).transformDirection(camera.matrixWorldInverse); U.uUpView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    updateAudio(dt);
  });
  return <HeroCar apiRef={body} />;
}

function sense(s, c) {
  const patch = {}, d = districtAt(c.x, c.z);
  if (d !== s.district) patch.district = d;
  rig.tunnel = roadsNear(c.x, c.z).some((h) => h.tunnel && h.dist < h.road.hw);
  let best = null, score = Infinity;
  for (const p of PLACES) {
    const dx = p.x - c.x, dz = p.z - c.z, q = Math.hypot(dx, dz);
    if (q < (p.hidden ? 18 : DISCOVER_R) && discover(p.id)) chime();
    if (q > INTERACT_R) continue;
    const ahead = (dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) / (q || 1), k = q - ahead * 3; // nearest first, ties go to what is in front
    if (k < score) { score = k; best = p.id; }
  }
  if (best !== s.near) patch.near = best;
  if (best && best === s.waypoint) { patch.waypoint = null; rig.path = null; }
  if (Object.keys(patch).length) set(patch);
}

const eye = new THREE.Vector3(), aim = new THREE.Vector3();
function blockedAt(x, y, z) {
  return solidsNear(x, z).some((b) => { if (b.kind === 'tree' || y > b.y + b.h || y < b.y - 1) return false; const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), px = x - b.x, pz = z - b.z; return Math.abs(px * cs - pz * sn) < b.w / 2 + 0.5 && Math.abs(px * sn + pz * cs) < b.d / 2 + 0.5; });
}
function camPose(camera, k, c, s, dt, time) {
  const speed = Math.hypot(c.vx, c.vz), calm = s.settings.reduced;
  let fov = 62;
  if (s.mode === 'menu' || s.mode === 'boot') { // slow showroom orbit
    const a = c.yaw + 0.62 + Math.sin(time * 0.09) * 0.42, r = 6.6;
    eye.set(c.x + Math.sin(a) * r, c.y + 1.15 + Math.sin(time * 0.13) * 0.25, c.z + Math.cos(a) * r);
    // the car sits right of centre, clear of the menu
    aim.set(c.x - Math.cos(a) * 1.7, c.y + 0.85, c.z + Math.sin(a) * 1.7);
    fov = 42; k.ready = false;
  } else {
    if (rig.orbitIdle > 0) rig.orbitIdle -= dt; else rig.orbit = damp(rig.orbit, 0, 2.5, dt);
    // lead slightly towards where the car is actually travelling
    const drift = c.vf > 6 ? angle(Math.atan2(c.vx, c.vz) - c.yaw) * 0.55 : 0, want = c.yaw + drift;
    if (!k.ready) { k.yaw = want; k.y = c.y; k.ready = true; }
    k.yaw += angle(want - k.yaw) * (1 - Math.exp(-(rig.view === 2 ? 22 : 5.2) * dt));
    k.y = damp(k.y, c.y, 14, dt);
    const yaw = k.yaw + rig.orbit + (rig.lookBack ? Math.PI : 0), [d0, h0] = [[5.1, 1.62], [7.8, 2.5], [0, 0]][rig.view];
    k.dist = damp(k.dist, d0 + (calm ? 0 : speed * 0.012 + clamp(c.ax, -8, 14) * 0.05), 4, dt);
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    if (rig.view === 2) {
      eye.set(c.x + Math.sin(c.yaw) * 0.45, c.y + 1.22, c.z + Math.cos(c.yaw) * 0.45);
      aim.set(eye.x + sn * 10, eye.y - 0.45 - Math.sin(c.pitch) * 10, eye.z + cs * 10);
    } else {
      let d = 1.2;
      while (d < k.dist && !blockedAt(c.x - sn * (d + 0.4), c.y + h0, c.z - cs * (d + 0.4))) d += 0.3;
      d = Math.min(d, k.dist);
      eye.set(c.x - sn * d, k.y + h0 + (k.dist - d) * 0.4 + Math.sin(c.pitch) * d * 0.8, c.z - cs * d);
      eye.y = Math.max(eye.y, ground(eye.x, eye.z, c.y + 2).y + 0.6);
      aim.set(c.x + sn * 4, k.y + 0.72 - Math.sin(c.pitch) * 3, c.z + cs * 4);
    }
    fov = 60 + (calm ? 0 : speed * 0.2 + (c.boosting ? 9 : 0));
    k.shake = Math.max(damp(k.shake, 0, 7, dt), c.hit > 4 ? Math.min(0.22, c.hit * 0.012) : 0);
    const sh = calm ? 0 : k.shake + (speed / 80) ** 3 * 0.012 + (c.boosting ? 0.012 : 0) + (!c.paved && c.grounded ? speed * 0.0007 : 0);
    eye.x += (Math.random() - 0.5) * sh; eye.y += (Math.random() - 0.5) * sh; eye.z += (Math.random() - 0.5) * sh;
  }
  k.fov = damp(k.fov, fov, 4, dt);
  camera.position.copy(eye); camera.lookAt(aim);
  if (Math.abs(camera.fov - k.fov) > 0.02) { camera.fov = k.fov; camera.updateProjectionMatrix(); }
}

function Shadow() { // soft contact shadow, also what grounds the car when shadow maps are off
  const ref = useRef(), map = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 18, 64, 64, 62); r.addColorStop(0, 'rgba(0,0,0,.8)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }, []);
  useFrame(() => { const c = rig.car, y = ground(c.x, c.z, c.y).y; ref.current.position.set(c.x, y + 0.05, c.z); ref.current.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ'); });
  return <group ref={ref}><mesh rotation-x={-Math.PI / 2}><planeGeometry args={[2.7, 5.5]} /><meshBasicMaterial map={map} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-16} polygonOffsetUnits={-32} /></mesh></group>;
}
// Development only: what one whole frame costs, mirrors, shadows and effects included. Read it from __nfs.rig.cost
const Cost = () => {
  useFrame(({ gl }) => { gl.info.autoReset = false; rig.cost = { calls: gl.info.render.calls, tris: gl.info.render.triangles, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, hidden: stats.hidden, cells: stats.watched }; gl.info.reset(); });
  return null;
};
const Ready = () => { const n = useRef(0); useFrame(() => { if (++n.current === 3 && get().mode === 'boot') set({ mode: 'menu' }); }); return null; };

export default function Game() {
  const high = useGame((s) => s.settings.quality === 'high');
  return (
    <Canvas key={high ? 'hi' : 'lo'} dpr={high ? [1, 1.75] : [0.7, 1]} shadows={high} gl={{ antialias: !high, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 60, near: 0.25, far: 2600 }} aria-hidden="true">
      <fogExp2 attach="fog" args={[HAZE, high ? 0.00125 : 0.0022]} />
      {high && <SoftShadows size={14} samples={12} focus={0.35} />}
      <Sky /><Sun shadows={high} />
      <Reflections />
      <Ground /><Buildings /><Places /><Trees reach={high ? 130 : 70} /><Lamps /><Signals /><Setpieces />
      <Traffic count={high ? 15 : 6} />
      {import.meta.env.DEV && <Cost />}<Loop />{high && <Mirrors />}<Shadow /><Tyres /><Ready />
      {high && (
        <EffectComposer multisampling={0}>
          <N8AO halfRes aoRadius={3.2} distanceFalloff={0.6} intensity={2.6} color="#1c1308" quality="medium" />
          <VolumetricFog />
          <Bloom mipmapBlur intensity={0.8} luminanceThreshold={2.1} luminanceSmoothing={0.5} radius={0.76} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <HueSaturation saturation={-0.2} />
          <BrightnessContrast brightness={0.01} contrast={0.16} />
          <Vignette offset={0.28} darkness={0.55} />
          <SMAA />
        </EffectComposer>
      )}
    </Canvas>
  );
}
