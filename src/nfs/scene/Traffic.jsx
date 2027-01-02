// Draws the traffic: one batch of bodies, one of lamps, and what the lamps do to the road.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { compose } from './City';
import { batch } from './batch';
import { U, carPaint } from './shading';
import { FLEET, wheelOf } from './vehicles';
import { makeTraffic, NEAR } from '../traffic';
import { rig } from '../store';

const PAINT = ['#a33b2a', '#d9d4c6', '#39485a', '#7d8288', '#29292b', '#6c7a52', '#b98f3a', '#8fa3b0', '#5a2a24', '#c9c2b0', '#2d4038', '#9a9c9c'].map((c) => new THREE.Color(c));
const OWN = Object.fromEntries(Object.entries(FLEET).filter(([, f]) => f.paint).map(([k, f]) => [k, new THREE.Color(...f.paint)])); // taxis, buses and couriers are always the same colour
const HEAD = new THREE.Color(6, 5.2, 4), STOP = new THREE.Color(7, 0.16, 0.08), REAR = new THREE.Color(1, 0.03, 0.02), AMBER = new THREE.Color(8, 2.6, 0.1), tone = new THREE.Color();
// One flat card per vehicle, white ahead and red behind, added to the tarmac
const spill = () => ({
  geo: new THREE.PlaneGeometry(9, 26).rotateX(-Math.PI / 2).translate(0, 0.07, 6.5),
  mat: new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -18, polygonOffsetUnits: -36,
    vertexShader: 'varying vec3 c; varying vec2 p; void main(){ c = instanceColor; p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 c; varying vec2 p; void main(){ float a = p.y - 2.2, b = -p.y - 2.1;
      float white = smoothstep(1., .2, abs(p.x) / (1. + max(a, 0.) * .2)) * smoothstep(0., 2.5, a) * smoothstep(17.3, 5., a), red = smoothstep(0., .7, b) * exp(-(b * b * .25 + p.x * p.x * .5));
      gl_FragColor = vec4(vec3(1., .9, .72) * white * c.r + vec3(1., .06, .03) * red * c.g, 1.); }`,
  }),
});

const M = new THREE.Matrix4(), N = new THREE.Matrix4(), W = new THREE.Matrix4(), ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = (v, m) => Math.min(m, Math.max(-m, v));
// The body rides on springs: it dips under braking, squats when it pulls away, leans out of a corner and trembles a little at speed
function ride(v, dt, t) {
  const r = (v.ride ??= { v: v.v, yaw: v.yaw, turn: 0, pitch: 0, roll: 0, steer: 0, slope: 0, x: v.x, y: v.y, z: v.z }), far = Math.hypot(v.x - r.x, v.z - r.z), jump = far > 6 || dt < 1e-4;
  if (!jump) {
    const push = (v.v - r.v) / dt, rate = Math.atan2(Math.sin(v.yaw - r.yaw), Math.cos(v.yaw - r.yaw)) / dt;
    r.pitch = ease(r.pitch, clamp(-push * 0.006, 0.032), 6, dt); r.roll = ease(r.roll, clamp(rate * v.v * 0.006, 0.05), 6, dt); r.steer = ease(r.steer, clamp((rate * v.L * 0.62) / Math.max(v.v, 1.5), 0.55), 9, dt); r.turn += v.v * dt;
    if (far > 0.02) r.slope = ease(r.slope, clamp(Math.atan2(r.y - v.y, far), 0.2), 10, dt); // nose up when the road climbs
  }
  r.v = v.v; r.yaw = v.yaw; r.x = v.x; r.y = v.y; r.z = v.z; r.bob = Math.sin(t * 9 + v.id * 2) * 0.004 * Math.min(1, v.v / 12); return r;
}
export function Traffic({ count }) {
  const pools = useRef(), lamps = useRef(), pool = useMemo(spill, []);
  const lens = useMemo(() => new THREE.BoxGeometry(0.34, 0.14, 0.08), []);
  const body = useMemo(() => batch(Object.fromEntries(Object.entries(FLEET).map(([k, f]) => [k, (q) => { q.noWheels = q.fine; f.draw(q, k); }])), carPaint(), count, true), [count]);
  useEffect(() => { body.mesh.userData.traffic = true; }, [body]); // big enough to show in the paint of your car
  const wheels = useMemo(() => { const b = batch(Object.fromEntries(Object.keys(FLEET).map((k) => [k, (q) => wheelOf(q, k)])), carPaint(), count * 4); b.mesh.castShadow = false; return b; }, [count]);
  useEffect(() => { rig.traffic = makeTraffic(count, rig.car); return () => { rig.traffic = null; body.mesh.dispose(); wheels.mesh.dispose(); }; }, [count, body, wheels]);
  useFrame(({ camera, clock }, raw) => {
    if (!rig.traffic) return;
    const beam = U.uBeam.value * 0.1, tail = 0.12 + U.uBeam.value * 0.3, flash = clock.elapsedTime % 0.8 < 0.42, L = lamps.current, P = pools.current, dt = Math.min(raw, 0.05); let n = 0, q = 0;
    body.begin(); wheels.begin();
    for (const v of rig.traffic) {
      const f = FLEET[v.kind], on = v.knock > 0 ? 0 : v.v * v.idle, x = v.x + Math.sin(v.yaw) * on, z = v.z + Math.cos(v.yaw) * on, r = ride(v, dt, clock.elapsedTime), m = N.copy(compose(x, v.y + r.bob, z, v.yaw, 1, r.slope + r.pitch, r.roll)); // idle: time since it last moved
      const far = (v.x - camera.position.x) ** 2 + (v.z - camera.position.z) ** 2 > (NEAR * 1.4) ** 2, [lx, ly, lf, lb, by = ly, bx = lx] = f.lamps, hazard = v.daze > 0;
      body.put(far ? `${v.kind} far` : v.kind, m, OWN[v.kind] ?? PAINT[Math.floor(v.tint * PAINT.length)]);
      if (!far) f.wheels.forEach(([wx, wr, wz, ww], i) => { for (const s of [-1, 1]) { W.copy(compose(x, v.y, z, v.yaw, 1, r.slope)).multiply(M.makeTranslation(s * wx, wr, wz)).multiply(M.makeRotationY((s < 0 ? Math.PI : 0) + (i ? 0 : r.steer))).multiply(M.makeRotationX((s * r.turn) / wr)).multiply(M.makeScale(ww, wr, wr)); wheels.put(v.kind, W); } });
      P.setMatrixAt(q, m); P.setColorAt(q++, tone.setRGB(beam, v.stop ? tail : tail * 0.25, 0));
      for (const side of [-1, 1]) for (const back of [false, true]) { // x is to the left of the driver
        L.setMatrixAt(n, M.makeTranslation(side * (back ? bx : lx), back ? by : ly, back ? -lb : lf).premultiply(m));
        L.setColorAt(n++, flash && (hazard || v.blink === side) ? AMBER : back ? (v.stop ? STOP : REAR) : HEAD);
      }
    }
    body.end(); wheels.end(); L.count = n; P.count = q;
    for (const o of [L, P]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
  });
  return <><primitive object={body.mesh} /><primitive object={wheels.mesh} /><instancedMesh ref={lamps} args={[lens, undefined, count * 4]} frustumCulled={false}><meshBasicMaterial /></instancedMesh><instancedMesh ref={pools} args={[pool.geo, pool.mat, count]} frustumCulled={false} /></>;
}
