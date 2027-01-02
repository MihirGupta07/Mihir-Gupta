import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { SoftShadows } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, ToneMapping, SMAA, N8AO } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Ground, Buildings, Places, Lamps, Signals, Setpieces } from './City';
import { Trees } from './Trees';
import { Traffic } from './Traffic';
import { Life } from './Life';
import { HeroCar, file } from './Gtr';
export { street } from './shading'; // eslint-disable-line react-refresh/only-export-components
import { SUN, U, NOISE, HAZE, sunRef } from './shading';
import { Mirrors, Street, VolumetricFog, MotionBlur, Grade } from './post';
import { WEATHER } from '../weather';
import { occlude, stats } from './stream';
import { PLACES, DISCOVER_R, INTERACT_R, districtAt, roadsNear, solidsNear, ground, ceiling, lamps } from '../city';
import { softNear, KINDS as PROP_KINDS } from '../dressing';
import { stepCar, resetCar, inWater } from '../physics';
import { makeRide, stepRide } from '../ride';
import { stepTraffic } from '../traffic';
import { stepTrain, hitTrain, crossings } from '../life';
import { isTouch } from '../touch';
import { makePerf, addFrame, ease } from '../perf';
import { rig, get, set, useGame, discover, toast, nearMiss, save, setWaypoint } from '../store';
import { stepRush } from '../rush';
import { stepSpeed, lens } from '../speed';
import { updateAudio, chime, whoosh, missed } from '../audio';

const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// The sky, lit and clouded by the weather. Its horizon is the haze that everything else fades into.
const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, sun: { value: SUN } },
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 d; uniform vec3 sun, uSky, uCloudLo, uCloudHi; uniform float uCloud, uDisc, uTime; ${NOISE} ${HAZE}
    void main(){
      vec3 v = normalize(d); float y = max(v.y, 0.), s = max(dot(v, sun), 0.);
      vec3 c = mix(hazeAt(v), uSky, smoothstep(0., .5, y));
      vec2 q = v.xz / (y + .16) * vec2(1.1, 1.7) + uTime * .004;
      float n = fbm(q + 4.), k = smoothstep(.72 - uCloud * .6, .98 - uCloud * .5, n + .12) * smoothstep(.0, .2, y);
      c = mix(c, mix(uCloudLo, uCloudHi, clamp(.15 + .9 * fbm(q * 2.3 + 11.) + uDisc * pow(s, 3.) * .5 - y * .25, 0., 1.)), k * .85);
      c += vec3(1., .74, .42) * uDisc * (pow(s, 7.) * .22 + pow(s, 70.) * .6 + smoothstep(.9992, .9997, s) * 12.);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
function Sky() {
  const m = useMemo(skyMat, []);
  return <mesh name="sky" material={m} frustumCulled={false} renderOrder={-1}><sphereGeometry args={[10, 32, 20]} /></mesh>;
}

// Hands the chosen weather to the shaders, and captures its sky over a patch of ground for glossy things to reflect
function Weather({ w }) {
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    U.uHazeCool.value.set(w.haze[0]); U.uHazeWarm.value.set(w.haze[1]); U.uSky.value.set(w.sky); U.uCloudLo.value.set(w.cloud[1]); U.uCloudHi.value.set(w.cloud[2]);
    for (const [u, v] of [['uCloud', w.cloud[0]], ['uDisc', w.disc], ['uMist', w.mist], ['uShaft', w.shaft], ['uLamp', w.lamp], ['uGlow', w.glow], ['uPuddle', w.puddle], ['uDamp', w.damp], ['uRain', w.rain]]) U[u].value = v;
    const world = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), skyMat()), floor = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2).translate(0, -2, 0), new THREE.MeshBasicMaterial({ color: w.hemi[1] }));
    sky.frustumCulled = false; sky.renderOrder = -1; world.add(sky, floor);
    const maker = new THREE.PMREMGenerator(gl), map = maker.fromScene(world, 0, 0.1, 200);
    scene.environment = map.texture; scene.environmentIntensity = w.env;
    maker.dispose(); for (const m of [sky, floor]) { m.geometry.dispose(); m.material.dispose(); }
    return () => { scene.environment = null; map.dispose(); };
  }, [gl, scene, w]);
  return null;
}

// Light rain: streaks in a box that travels with the camera, moved entirely on the graphics card
const DROPS = 1500, BOX = [28, 13, 28];
function Rain({ count }) {
  const ref = useRef(), t = useRef({ cover: 0, open: 1, last: new THREE.Vector3() });
  const g = useMemo(() => {
    const p = [], end = []; for (let i = 0; i < count; i++) { const v = BOX.map((s) => Math.random() * s); p.push(...v, ...v); end.push(0, 1); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('end', new THREE.Float32BufferAttribute(end, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, eye: { value: new THREE.Vector3() }, go: { value: new THREE.Vector3() }, open: { value: 1 } },
      vertexShader: `attribute float end; uniform float uTime; uniform vec3 eye, go; varying float a; const vec3 B = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')});
        void main(){ vec3 fall = vec3(1.4, -14., .9), p = mod(position + fall * uTime - eye, B) - B * .5 + eye; a = smoothstep(.5, .25, length((p - eye).xz) / B.x) * smoothstep(1., 3., length(p - eye)) * (1. - end * .8);
        p -= end * (fall - go) * .03; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'uniform float open; varying float a; void main(){ gl_FragColor = vec4(.5, .56, .62, a * open * .42); }',
    });
    return { o, m };
  }, [count]);
  useEffect(() => () => { g.o.dispose(); g.m.dispose(); }, [g]);
  useFrame(({ camera }, dt) => {
    const k = t.current, e = camera.position, u = g.m.uniforms;
    if ((k.cover += dt) > 0.15) { k.cover = 0; k.dry = rig.tunnel || ceiling(e.x, e.z, e.y) < 1e3 || roadsNear(e.x, e.z).some((h) => h.dist < h.road.hw && h.y > e.y + 1); } // under a roof or a bridge
    k.open = damp(k.open, k.dry ? 0 : 1, 7, dt); u.open.value = k.open; ref.current.visible = k.open > 0.02;
    u.go.value.copy(e).sub(k.last).divideScalar(Math.max(dt, 0.004)).clampLength(0, 45); u.eye.value.copy(e); k.last.copy(e);
  });
  return <lineSegments ref={ref} geometry={g.o} material={g.m} frustumCulled={false} renderOrder={5} />;
}

function Sun({ shadows, w }) {
  const ref = useRef(), { scene } = useThree();
  useEffect(() => { const l = ref.current; sunRef.light = l; scene.add(l.target); return () => { sunRef.light = null; scene.remove(l.target); }; }, [scene]);
  useFrame(() => {
    const c = rig.car, x = Math.round((c.x + Math.sin(c.yaw) * 30) / 3) * 3, z = Math.round((c.z + Math.cos(c.yaw) * 30) / 3) * 3; // move in steps so edges don't crawl
    ref.current.target.position.set(x, c.y, z); ref.current.position.set(x, c.y, z).addScaledVector(SUN, 190);
  });
  return (
    <>
      <directionalLight ref={ref} color={w.sun[0]} intensity={w.sun[1]} castShadow={shadows} shadow-mapSize={[3072, 3072]} shadow-bias={-0.0004} shadow-normalBias={0.06}
        shadow-camera-left={-85} shadow-camera-right={85} shadow-camera-top={85} shadow-camera-bottom={-85} shadow-camera-near={10} shadow-camera-far={420} />
      <hemisphereLight color={w.hemi[0]} groundColor={w.hemi[1]} intensity={w.hemi[2]} />
    </>
  );
}

// ---------- tyre marks and smoke ----------
const MARKS = 900, PUFFS = 110;
function Tyres() {
  const s = useMemo(() => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MARKS * 18), 3).setUsage(THREE.DynamicDrawUsage));
    const p = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['look', 3], ['tint', 3]]) p.setAttribute(n, new THREE.BufferAttribute(new Float32Array(PUFFS * k), k).setUsage(THREE.DynamicDrawUsage));
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTall: { value: 1 } },
      vertexShader: 'attribute vec3 look, tint; varying float a, s, h; varying vec3 c; void main(){ a = look.y; s = look.x; h = look.z; c = tint; vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = look.x * 620. / -v.z; }',
      // h: how high the puff's middle is above the ground, uTall: how tall one of size 1 is. Smoke thins out towards the ground, so that no hard line shows where the two meet
      fragmentShader: 'uniform float uTall; varying float a, s, h; varying vec3 c; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c, a * smoothstep(1., .1, d) * smoothstep(0., .2 + .25 * s, h + (.5 - gl_PointCoord.y) * s * uTall)); }',
    });
    return { g, p, pm, n: 0, last: [null, null], puffs: Array.from({ length: PUFFS }, () => ({ life: 0 })), k: 0, acc: 0 };
  }, []);
  useFrame(({ gl, camera }, dt) => {
    const c = rig.car, sp = Math.hypot(c.vx, c.vz), driving = get().mode === 'driving';
    const skid = driving && c.grounded && sp > 5 && (c.slip > 0.2 || c.hand || (c.braking && sp > 16)) ? Math.min(1, c.slip * 2 + 0.35) : 0, dust = driving && c.grounded && !c.paved && sp > 7;
    rig.skid = skid;
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), pos = s.g.attributes.position;
    const [ax, , az] = rig.axle ?? [0.78, 0, -1.36];
    [ax, -ax].forEach((o, i) => {
      const at = [c.x + sn * az - cs * o, c.y + 0.03, c.z + cs * az + sn * o];
      if (skid && c.paved) {
        const l = s.last[i];
        if (l && Math.hypot(at[0] - l[0], at[2] - l[2]) > 0.25) {
          const dx = at[0] - l[0], dz = at[2] - l[2], q = Math.hypot(dx, dz), nx = (-dz / q) * 0.12, nz = (dx / q) * 0.12;
          if (q < 5) { pos.array.set([l[0] + nx, l[1], l[2] + nz, at[0] + nx, at[1], at[2] + nz, at[0] - nx, at[1], at[2] - nz, l[0] + nx, l[1], l[2] + nz, at[0] - nx, at[1], at[2] - nz, l[0] - nx, l[1], l[2] - nz], s.n * 18); s.n = (s.n + 1) % MARKS; pos.needsUpdate = true; }
          s.last[i] = at;
        } else if (!l) s.last[i] = at;
      } else s.last[i] = null;
    });
    const burn = rig.front, near = get().screen === 'showcase'; s.pm.uniforms.uTall.value = (1240 * Math.tan((camera.fov * Math.PI) / 360)) / gl.domElement.height;
    if (s.burn && !burn) for (const q of s.puffs) q.life = 0; s.burn = burn; // the yard's smoke stays in the yard
    s.veil = damp(s.veil ?? 1, near ? 0 : 1, 7, dt); // the menus' car stands in its own smoke, which clears when the camera walks round it
    s.acc += dt * ((skid && c.slip > 0.24) || dust ? 60 : burn ? 26 : 0);
    while (s.acc > 1) {
      s.acc--; const q = s.puffs[s.k = (s.k + 1) % PUFFS], o = s.k % 2 ? ax : -ax;
      if (burn) { const far = Math.random(), wide = (Math.random() - 0.5) * 16; Object.assign(q, { x: c.x - sn * (2.8 + far * 5) + cs * (1 + wide), y: c.y + 0.5, z: c.z - cs * (2.8 + far * 5) - sn * (1 + wide), vx: cs * 0.5, vz: -sn * 0.5, life: 1, k: 0.2, dust: false, slow: 0.28, floor: c.y }); continue; }
      Object.assign(q, { x: c.x - sn * 1.5 - cs * o, y: c.y + 0.25, z: c.z - cs * 1.5 + sn * o, vx: c.vx * 0.12 + Math.random() - 0.5, vz: c.vz * 0.12 + Math.random() - 0.5, life: 1, k: dust ? 0.3 : 0.12 + skid * 0.16, dust, slow: 0, floor: c.y });
    }
    const { position, look, tint } = s.p.attributes;
    s.puffs.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt * (q.slow || 0.9); q.x += q.vx * dt; q.z += q.vz * dt; q.y += dt * (q.slow ? 0.12 : 0.9); position.setXYZ(i, q.x, q.y, q.z); q.dust ? tint.setXYZ(i, 0.55, 0.43, 0.27) : tint.setXYZ(i, 0.82, 0.78, 0.72); }
      look.setXYZ(i, q.slow ? 3 + (1 - q.life) * 3 : 0.6 + (1 - q.life) * 2.8, (q.slow ? Math.sin(Math.PI * Math.min(1, Math.max(0, q.life))) : Math.max(0, q.life) ** 1.4) * (q.k ?? 0) * (q.slow ? s.veil : 1), q.y - q.floor);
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
  const body = useRef(), cam = useRef({ yaw: rig.car.yaw, lag: 0, kick: 0, boost: false, y: 0, shake: 0, fov: 60, roll: 0, ready: false }), clock = useRef({ save: 0, near: 0, route: 0, slow: 0 });
  const { camera } = useThree(), sight = useMemo(() => ({ view: new THREE.Frustum(), m: new THREE.Matrix4() }), []);
  useFrame((state, raw) => {
    const dt = Math.min(raw, 0.05), c = rig.car, s = get(), driving = s.mode === 'driving', t = clock.current;
    rig.fps += (1 / Math.max(raw, 0.001) - rig.fps) * 0.05;
    // about six seconds of slow driving lowers the graphics; one long frame counts for little, so a loading hitch doesn't
    t.slow = driving && s.settings.quality === 'high' && raw > 1 / 32 ? t.slow + Math.min(raw, 0.25) : Math.max(0, t.slow - raw * 3);
    if (t.slow > 6) { t.slow = 0; set((v) => ({ settings: { ...v.settings, quality: 'low' } })); toast('Graphics', 'Lowered to keep things smooth'); }
    if (rig.ride?.car !== c) rig.ride = makeRide(c);
    if (driving || s.mode === 'menu') {
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      for (let i = 0; i < n; i++) {
        rig.time += h;
        if (driving) { stepCar(c, rig.input, h); stepRide(rig.ride, c, h, s.settings.reduced); }
        if (rig.traffic) stepTraffic(rig.traffic, c, rig.time, h);
        if (s.settings.life) { stepTrain(h, c); if (driving) hitTrain(c); } else for (const q of crossings) q.shut = false;
      }
    }
    if (driving) {
      if (rig.wantReset) { rig.wantReset = false; resetCar(c); }
      if (c.stuck > 3 || inWater(c)) { const wet = inWater(c); resetCar(c); toast(wet ? 'Out of the water' : 'Unstuck', 'Back on the road', 2200); }
      const pace = Math.hypot(c.vx, c.vz);
      for (const e of stepRush(rig.rush, c, rig.traffic, dt)) if (e.miss) { nearMiss(e); missed(e.chain); } else whoosh(e.whoosh, e.side, pace);
      if (pace > 1.5) softNear(c.x, c.z, (p) => { // bins, fences, cones: they give way
        if (p.loose || Math.abs(p.y - c.y) > 1.6) return;
        const k = PROP_KINDS[p.t], sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), hit = (k.long ? [-1.2, 0, 1.2] : [0]).some((o) => { const dx = p.x + Math.cos(p.yaw) * o - c.x, dz = p.z - Math.sin(p.yaw) * o - c.z; return Math.abs(dx * sin + dz * cos) < 2.3 + k.r * 0.5 && Math.abs(dx * cos - dz * sin) < 0.95 + k.r * 0.6; });
        if (!hit) return;
        const f = k.long ? 0.35 : 0.75, a = Math.atan2(p.x - c.x, p.z - c.z), side = Math.random() * pace * 0.2;
        p.loose = { t: 0, x: p.x, y: p.y, z: p.z, vx: c.vx * f + Math.sin(a) * side, vz: c.vz * f + Math.cos(a) * side, vy: k.long ? 1 : Math.min(6, 1 + pace * 0.14), tip: 0, spin: 3 + Math.random() * 4, ax: c.vx / pace, az: c.vz / pace };
        rig.loose.add(p); c.vx *= 1 - k.soft / c.spec.heavy; c.vz *= 1 - k.soft / c.spec.heavy; c.hit = Math.max(c.hit, Math.min(5, 1 + k.soft * 50));
      });
      for (const l of lamps) if (!l.hit && !l.solid && Math.abs(l.x - c.x) < 3 && Math.abs(l.z - c.z) < 3) {
        const dx = l.x - c.x, dz = l.z - c.z, f = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw), r = -dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw);
        if (Math.abs(f) < 2.5 && Math.abs(r) < 1.1 && Math.hypot(c.vx, c.vz) > 3) { l.hit = 0.01; l.yaw = Math.atan2(c.vx, c.vz); c.vx *= 0.93; c.vz *= 0.93; c.hit = Math.max(c.hit, 5); }
      }
      if ((t.near += dt) > 0.1) { t.near = 0; sense(s, c); }
      if ((t.save += dt) > 6) { t.save = 0; save(); }
      if (s.waypoint && (t.route += dt) > 1.2) { t.route = 0; setWaypoint(s.waypoint); }
    }

    // body: position from physics, and on its springs from ride.js
    const b = body.current, q = rig.ride;
    rig.body = b; b.position.set(c.x, c.y + q.heave, c.z);
    b.rotation.set(c.pitch + q.pitch, c.yaw, c.roll + q.roll, 'YXZ');
    camPose(camera, cam.current, c, s, dt, state.clock.elapsedTime);
    U.uTime.value = state.clock.elapsedTime;
    const w = WEATHER[s.settings.weather] ?? WEATHER.sun, hs = Math.sin(c.yaw), hc = Math.cos(c.yaw);
    const nose = (rig.nose ?? 2.2) - 0.1; U.uHead.value.set(c.x + hs * nose, c.y + 0.62, c.z + hc * nose); U.uHeadDir.value.set(hs, 0, hc); U.uFloor.value = c.y;
    U.uBeam.value = damp(U.uBeam.value, rig.tunnel ? 1.3 : w.beam, 4, dt); U.uTail.value = damp(U.uTail.value, (c.braking || c.hand ? 1.5 : 0.18) * (0.45 + U.uBeam.value * 0.6), 18, dt);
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
// Where the menu cameras stand. a: bearing round the car from its nose, r: metres out, h: height; side, up: the point looked at; roll: tilt; fov
const MARKS_2005 = {
  title: { a: 0.66, r: 4.9, h: 0.62, side: 0.75, up: 0.62, roll: 0, fov: 44 },
  main: { a: -0.74, r: 6.5, h: 1.5, side: 0.95, up: 0.3, roll: 0, fov: 42 },
  settings: { a: -1.05, r: 3.3, h: 0.7, side: -0.35, up: 0.5, roll: 0.1, fov: 40 }, radio: { a: -1.05, r: 3.3, h: 0.7, side: -0.35, up: 0.5, roll: 0.1, fov: 40 },
  cars: { a: -0.82, r: 6.3, h: 1.25, side: 0.5, up: 0.85, roll: 0, fov: 42 },
  showcase: { a: -2.5, r: 5.8, h: 1.3, side: 0, up: 0.6, roll: 0, fov: 42 }, // and from there the player moves it
  low: { a: 0.5, r: 4.6, h: 0.45, side: -1, up: 0.9, roll: -0.3, fov: 46 }, // nose down to the left
  tail: { a: 2.55, r: 5.6, h: 1.2, side: 1.2, up: 0.8, roll: 0.08, fov: 42 },
  flank: { a: -1.5, r: 5, h: 0.8, side: 0.9, up: 0.9, roll: 0.34, fov: 46 }, // the whole car on a slope
};
const PAGE_MARK = { profile: 'tail', blacklist: 'low', project: 'low', career: 'flank', rapsheet: 'flank', resume: 'tail', contact: 'tail' };
// The showcase: arrows, or a drag, take the camera round the car and up, 9 and 0 in and out. It stops short of anything solid
function show(to, c, dt) {
  const w = rig.show, on = (k) => +w.keys.has(k);
  w.a += (on('ArrowRight') - on('ArrowLeft')) * 1.7 * dt; w.h = clamp(w.h + (on('ArrowUp') - on('ArrowDown')) * 1.6 * dt, -0.95, 2.2); w.z = clamp(w.z + (on('Digit0') - on('Digit9')) * 0.6 * dt, 0.6, 1.25);
  to.a += w.a; to.h += w.h; to.r *= w.z;
  const a = c.yaw + to.a; let r = 2.8; while (r < to.r && !blockedAt(c.x + Math.sin(a) * (r + 0.4), c.y + to.h, c.z + Math.cos(a) * (r + 0.4))) r += 0.2;
  to.r = Math.min(r, to.r);
}
function camPose(camera, k, c, s, dt, time) {
  const speed = Math.hypot(c.vx, c.vz), calm = s.settings.reduced, fast = calm ? 0 : clamp(speed / 67, 0, 1.15) ** 1.4;
  let fov = 62;
  rig.front = s.mode === 'menu' || s.mode === 'boot' || (s.mode === 'dossier' && s.back === 'menu');
  if (rig.front) { // held still on its mark; a new page sends it round to another in a third of a second
    const to = { ...MARKS_2005[s.mode === 'dossier' ? PAGE_MARK[s.dossier?.type] ?? 'low' : s.screen ?? (s.mode === 'boot' ? 'title' : 'main')] }, m = (k.mark ??= { ...to });
    if (s.screen === 'showcase') show(to, c, dt); else if (s.screen === 'cars') m.a = to.a + angle(m.a - to.a); // back by the short way round
    for (const key in to) m[key] = k.ready || calm ? to[key] : damp(m[key], to[key], 11, dt);
    const a = c.yaw + m.a + (calm ? 0 : Math.sin(time * 0.21) * 0.012);
    eye.set(c.x + Math.sin(a) * m.r, c.y + m.h, c.z + Math.cos(a) * m.r);
    aim.set(c.x + Math.cos(a) * m.side, c.y + m.up, c.z - Math.sin(a) * m.side);
    fov = m.fov; k.ready = false; k.fov = fov; k.roll = m.roll; stepSpeed(rig.speed, 0, false, true, dt); rig.speed.shutter = calm ? 0 : 0.02;
  } else {
    k.mark = null;
    if (rig.orbitIdle > 0) rig.orbitIdle -= dt; else rig.orbit = damp(rig.orbit, 0, 2.5, dt);
    // lead slightly towards where the car is actually travelling
    const drift = c.vf > 6 ? angle(Math.atan2(c.vx, c.vz) - c.yaw) * 0.55 : 0, want = c.yaw + drift;
    if (!k.ready) { k.yaw = want; k.y = c.y; k.ready = true; }
    k.yaw += angle(want - k.yaw) * (1 - Math.exp(-(rig.view === 2 ? 22 : 5.2) * dt));
    k.y = damp(k.y, c.y, 14, dt);
    const yaw = k.yaw + rig.orbit + (rig.lookBack ? Math.PI : 0), [d0, h0] = [[5.1, 1.62], [7.8, 2.5], [0, 0]][rig.view];
    // The faster, the wider the lens, with the camera lower and closer so the car stays the same size and the road opens up around it.
    // The car pulls away from the camera under power and runs back at it under braking.
    if (c.boosting && !k.boost && !calm) k.kick = 1; k.boost = c.boosting; k.kick = damp(k.kick, 0, 3.2, dt);
    k.lag = damp(k.lag, calm ? 0 : clamp(c.ax, -14, 16) * 0.06, c.ax < 0 ? 7 : 3.5, dt);
    const dist = d0 * (1 - 0.11 * fast) + k.lag + k.kick * 0.35, up = h0 - 0.26 * fast;
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    if (rig.view === 2) {
      eye.set(c.x + Math.sin(c.yaw) * 0.45, c.y + 1.22, c.z + Math.cos(c.yaw) * 0.45);
      aim.set(eye.x + sn * 10, eye.y - 0.45 - Math.sin(c.pitch) * 10, eye.z + cs * 10);
    } else {
      let d = 1.2;
      while (d < dist && !blockedAt(c.x - sn * (d + 0.4), c.y + up, c.z - cs * (d + 0.4))) d += 0.3;
      d = Math.min(d, dist);
      eye.set(c.x - sn * d, k.y + up + (dist - d) * 0.4 + Math.sin(c.pitch) * d * 0.8, c.z - cs * d);
      eye.y = Math.max(Math.min(eye.y, ceiling(eye.x, eye.z, c.y + 1) - 0.4), ground(eye.x, eye.z, c.y + 2).y + 0.6);
      const far = 4 + 7 * fast; aim.set(c.x + sn * far, k.y + 0.72 - Math.sin(c.pitch) * far * 0.75, c.z + cs * far);
    }
    fov = calm ? 60 : lens(stepSpeed(rig.speed, speed, c.boosting, c.braking || c.hand, dt), speed);
    k.shake = Math.max(damp(k.shake, 0, 7, dt), c.hit > 4 ? Math.min(0.22, c.hit * 0.012) : 0);
    const sh = calm ? 0 : k.shake + (speed / 80) ** 2.2 * 0.02 + (c.boosting ? 0.014 : 0) + k.kick * 0.03 + (!c.paved && c.grounded ? speed * 0.0009 : 0);
    const shiver = (n) => (Math.sin(time * 61 + n) + Math.sin(time * 89 + n * 2.3) + Math.sin(time * 143 + n * 4.1)) * 0.22 * sh; // smooth, unlike a new random number each frame
    eye.x += shiver(0) * cs; eye.z -= shiver(0) * sn; eye.y += shiver(5); aim.y += shiver(9) * 0.6;
  }
  k.fov = damp(k.fov, fov, 9, dt); // the easing is in speed.js; this only softens cuts
  if (!rig.front) k.roll = damp(k.roll, k.ready && !calm ? clamp(c.yawRate * c.vf * 0.0024, -0.045, 0.045) : 0, 4, dt); // leans into the bend
  if (import.meta.env.DEV && rig.fly) { eye.fromArray(rig.fly); aim.fromArray(rig.fly, 3); } // inspection camera: __nfs.rig.fly = [x, y, z, look x, y, z]
  camera.position.copy(eye); camera.lookAt(aim); if (k.roll) camera.rotateZ(k.roll);
  if (Math.abs(camera.fov - k.fov) > 0.02) { camera.fov = k.fov; camera.updateProjectionMatrix(); }
}

function Shadow() { // soft contact shadow, also what grounds the car when shadow maps are off
  const ref = useRef(), map = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 18, 64, 64, 62); r.addColorStop(0, 'rgba(0,0,0,.8)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }, []);
  useFrame(() => { const c = rig.car, y = ground(c.x, c.z, c.y).y; ref.current.position.set(c.x, y + 0.05, c.z); ref.current.visible = !(get().showing && !rig.lite); ref.current.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ'); });
  return <group ref={ref}><mesh rotation-x={-Math.PI / 2}><planeGeometry args={[2.7, 5.5]} /><meshBasicMaterial map={map} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-16} polygonOffsetUnits={-32} /></mesh></group>;
}
// What one whole frame costs, mirrors, shadows and effects included, for the performance panel. In development it always runs, and adds __nfs.rig.cost
const Meter = () => {
  const m = useRef({ last: 0, from: 0, asked: [] }), gl = useThree((s) => s.gl), ctx = gl.getContext(), timer = useMemo(() => ctx.getExtension('EXT_disjoint_timer_query_webgl2'), [ctx]);
  useEffect(() => { const info = gl.info; info.autoReset = false; rig.perf = makePerf(); return () => { info.autoReset = true; }; }, [gl]);
  useFrame(() => { // before everything else
    const t = m.current, p = rig.perf; t.from = performance.now(); if (t.last) addFrame(p, t.from - t.last); t.last = t.from; gl.info.reset();
    if (!timer) return;
    while (t.asked.length && ctx.getQueryParameter(t.asked[0], ctx.QUERY_RESULT_AVAILABLE)) { const q = t.asked.shift(), ns = ctx.getQueryParameter(q, ctx.QUERY_RESULT); if (!ctx.getParameter(timer.GPU_DISJOINT_EXT) && p.n > 0) p.gpu = ease(p.gpu, ns / 1e6); ctx.deleteQuery(q); }
    if (t.asked.length < 5) { t.open = ctx.createQuery(); ctx.beginQuery(timer.TIME_ELAPSED_EXT, t.open); } // the card answers a few frames late
  }, -1000);
  useFrame(() => { // after the effects have drawn it all
    const t = m.current, p = rig.perf, { render, memory } = gl.info; if (t.open) { ctx.endQuery(timer.TIME_ELAPSED_EXT); t.asked.push(t.open); t.open = null; }
    if (p.n > 0) p.cpu = ease(p.cpu, performance.now() - t.from); p.calls = render.calls; p.tris = render.triangles;
    if (import.meta.env.DEV) rig.cost = { calls: p.calls, tris: p.tris, geometries: memory.geometries, textures: memory.textures, hidden: stats.hidden, cells: stats.watched };
  }, 1000);
  return null;
};
// Shaders are built for the kind of surface they draw to. Because of the effects that is an off-screen one, so point at one before anything is built
// (SoftShadows builds the lot as it starts) or every shader is built twice.
const Aim = ({ at }) => { const gl = useThree((s) => s.gl); useEffect(() => { gl.setRenderTarget(rig.target = at); }, [gl, at]); return null; };
// The graphics card builds the shaders side by side while the page stays free, and nothing is drawn until they and the car are ready. Eight seconds at most.
function Warm({ at, done }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let live = true; const wait = (ms) => new Promise((r) => setTimeout(r, ms)), build = async () => { gl.setRenderTarget(at); gl.compile(scene, camera); gl.setRenderTarget(null); while (live && gl.info.programs.some((p) => !p.isReady())) await wait(10); }; // all of them: compileAsync only waits for one shader per material
    const all = async () => { build(); await file; for (let i = 0; i < 100 && !rig.lite; i++) await wait(10); if (live) await build(); }; // rig.lite: the car is in the scene
    Promise.race([all().catch(() => {}), wait(8000)]).then(() => live && done());
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
// A phone, or anything on Low, that cannot keep up gets a coarser picture, a step at a time. 27: a phone saving power holds itself to 30. ponytail: only ever goes down; a phone that cools off stays coarse until the next visit
function Ease({ fx }) {
  const setDpr = useThree((s) => s.setDpr), gl = useThree((s) => s.gl), dpr = useThree((s) => s.viewport.dpr), size = useThree((s) => s.size), slow = useRef(0);
  useEffect(() => { fx.current?.setSize(size.width, size.height); }, [fx, dpr, size]); // the effects only follow the size of the page, not how finely it is drawn
  useFrame((_, dt) => { slow.current = rig.fps < 27 && dt < 0.2 ? slow.current + dt : 0; if (slow.current > 2.5 && gl.getPixelRatio() > 0.75) { slow.current = 0; setDpr(Math.max(0.7, gl.getPixelRatio() * 0.8)); } });
  return null;
}
const Ready = () => { const n = useRef(0); useFrame(() => { if (++n.current === 3 && get().mode === 'boot') set({ mode: 'menu', screen: 'title' }); }); return null; };

export default function Game() {
  const high = useGame((s) => s.settings.quality === 'high'), perf = useGame((s) => s.settings.perf), blur = useGame((s) => !s.settings.reduced && s.settings.blur !== 'off'), w = useGame((s) => WEATHER[s.settings.weather]) ?? WEATHER.sun, [warm, setWarm] = useState(false), at = useMemo(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), []), fx = useRef();
  return (
    <Canvas key={high ? 'hi' : 'lo'} frameloop={warm ? 'always' : 'never'} resize={{ offsetSize: true }} dpr={high ? [1, 1.75] : [0.7, isTouch ? 1.5 : 1]} shadows={high} gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 60, near: 0.25, far: 2600 }} aria-hidden="true">
      <fogExp2 attach="fog" color={w.haze[0]} density={w.fog * (high ? 1 : 1.45)} />
      <Aim at={at} />{high && <SoftShadows size={14} samples={12} focus={0.35} />}
      <Weather w={w} /><Sky /><Sun shadows={high && w.shadows} w={w} />{w.rain > 0 && <Rain count={high ? DROPS : DROPS / 2} />}
      <Ground blades={high ? [46, 150] : [24, 70]} /><Buildings reach={high ? 90 : 40} /><Places /><Trees reach={high ? 130 : 70} /><Lamps /><Signals /><Setpieces />
      <Traffic count={high ? 34 : 20} /><Life people={high ? 130 : 50} />
      {(import.meta.env.DEV || perf) && <Meter />}<Loop /><Street fine={high} />{high && <Mirrors />}<Shadow /><Tyres /><Ready />
      <EffectComposer ref={fx} multisampling={high ? 0 : 4}>
        {high && <N8AO halfRes aoRadius={3.2} distanceFalloff={0.6} intensity={2.4} color="#0d131a" quality="medium" />}
        {blur ? <MotionBlur /> : <></>}
        {high && <VolumetricFog />}
        {high && <Bloom mipmapBlur intensity={0.8} luminanceThreshold={2.1} luminanceSmoothing={0.5} radius={0.76} />}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Grade />
        {high && <Vignette offset={0.3} darkness={0.5} />}
        {high && <SMAA />}
      </EffectComposer>
      {(isTouch || !high) && <Ease fx={fx} />}<Warm at={at} done={() => setWarm(true)} />
    </Canvas>
  );
}
