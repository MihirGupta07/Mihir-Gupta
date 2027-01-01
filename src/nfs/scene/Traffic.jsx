// Draws the traffic: one batch of bodies, one of lamps, and what the lamps do to the road.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { compose } from './City';
import { batch } from './batch';
import { U, carPaint } from './shading';
import { FLEET } from './vehicles';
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

const M = new THREE.Matrix4();
export function Traffic({ count }) {
  const pools = useRef(), lamps = useRef(), pool = useMemo(spill, []);
  const lens = useMemo(() => new THREE.BoxGeometry(0.34, 0.14, 0.08), []);
  const body = useMemo(() => batch(Object.fromEntries(Object.entries(FLEET).map(([k, f]) => [k, f.draw])), carPaint(), count, true), [count]);
  useEffect(() => { rig.traffic = makeTraffic(count, rig.car); return () => { rig.traffic = null; body.mesh.dispose(); }; }, [count, body]);
  useFrame(({ camera, clock }) => {
    if (!rig.traffic) return;
    const beam = U.uBeam.value * 0.1, tail = 0.12 + U.uBeam.value * 0.3, flash = clock.elapsedTime % 0.8 < 0.42, L = lamps.current, P = pools.current; let n = 0, q = 0;
    body.begin();
    for (const v of rig.traffic) {
      const f = FLEET[v.kind], on = v.knock > 0 ? 0 : v.v * v.idle, m = compose(v.x + Math.sin(v.yaw) * on, v.y, v.z + Math.cos(v.yaw) * on, v.yaw); // idle: time since it last moved
      const far = (v.x - camera.position.x) ** 2 + (v.z - camera.position.z) ** 2 > (NEAR * 1.4) ** 2, [lx, ly, lf, lb] = f.lamps, hazard = v.daze > 0;
      body.put(far ? `${v.kind} far` : v.kind, m, OWN[v.kind] ?? PAINT[Math.floor(v.tint * PAINT.length)]);
      P.setMatrixAt(q, m); P.setColorAt(q++, tone.setRGB(beam, v.stop ? tail : tail * 0.25, 0));
      for (const side of [-1, 1]) for (const back of [false, true]) { // x is to the left of the driver
        L.setMatrixAt(n, M.makeTranslation(side * lx, ly, back ? -lb : lf).premultiply(m));
        L.setColorAt(n++, flash && (hazard || v.blink === side) ? AMBER : back ? (v.stop ? STOP : REAR) : HEAD);
      }
    }
    body.end(); L.count = n; P.count = q;
    for (const o of [L, P]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
  });
  return <><primitive object={body.mesh} /><instancedMesh ref={lamps} args={[lens, undefined, count * 4]} frustumCulled={false}><meshBasicMaterial /></instancedMesh><instancedMesh ref={pools} args={[pool.geo, pool.mat, count]} frustumCulled={false} /></>;
}
