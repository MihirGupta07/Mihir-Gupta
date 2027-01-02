// The car you drive: any of garage.js, from public/nfs (credits and licences in car-LICENSE.txt). If its file is missing, the hand-built car in Car.jsx drives instead.
// The full cars are 40-148k triangles. Mirrors and shadows draw a light stand-in instead (lite, liteWheel0-3); post.jsx swaps them with rig.lite().
// Parts in the file: body, wheel0-3 and caliper0-3 (front left, front right, rear left, rear right), head/tail lamps for each side.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { surface } from './shading';
import { signTexture } from './textures';
import { wheelTurn } from '../physics';
import { rig, get, useGame } from '../store';
import { carById, step } from '../garage';

const CarModel = lazy(() => import('./Car').then((m) => ({ default: m.CarModel }))); // only downloaded when needed
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), kept = new Map(); // the cars in memory, the latest last
function load(id) {
  const one = kept.get(id) ?? loader.loadAsync(`/nfs/${carById[id].file}`).then((g) => ({ source: g.scene, car: dress(g.scene) }), () => { kept.delete(id); return null; });
  kept.delete(id); kept.set(id, one); if (kept.size > 4) kept.delete(kept.keys().next().value);
  return one;
}
export const file = load(get().settings.car); // eslint-disable-line react-refresh/only-export-components
const HUBS = [[0.806, 0.335, 1.3805, 0.335], [-0.806, 0.335, 1.3805, 0.335], [0.806, 0.335, -1.3805, 0.335], [-0.806, 0.335, -1.3805, 0.335]]; // across, up, along, radius, and how far it leans (camber). The M3's; the other files bring their own

function dress(source) {
  const scene = source.clone(), P = (n) => scene.getObjectByName(n), map = (m) => ({ map: m.map, color: m.color, normalMap: m.normalMap, side: THREE.DoubleSide }), own = !!source.userData.hubs; // the newer files say how rough and how metallic each thing is
  const make = {
    paint: (m) => surface(new THREE.MeshPhysicalMaterial({ ...map(m), roughness: own && !m.roughnessMap ? Math.max(0.26, m.roughness) : 0.34, metalness: own ? Math.min(0.6, m.metalness) : 0.5, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.25 }), { rim: 0.2, street: 1 }),
    glass: () => new THREE.MeshPhysicalMaterial({ color: '#0b1012', roughness: 0.04, transparent: true, opacity: 0.55, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
    redglass: () => new THREE.MeshPhysicalMaterial({ color: '#7a0505', roughness: 0.05, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    lamp: (m) => new THREE.MeshStandardMaterial({ ...map(m), roughness: 0.3, emissive: '#ffffff', emissiveMap: m.emissiveMap, emissiveIntensity: 0.1 }),
    tyre: (m) => new THREE.MeshStandardMaterial({ map: m.map, normalMap: m.normalMap, color: m.map ? '#8c8c8c' : '#141414', roughness: 0.86 }),
    rim: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.6, side: THREE.DoubleSide }),
    plain: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.6, side: THREE.DoubleSide }),
    tread: (m) => new THREE.MeshStandardMaterial({ ...map(m), roughness: m.roughnessMap ? m.roughness : 0.55, metalness: m.metalnessMap ? m.metalness : 0.3, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap }), // wheel and tyre in one picture
    grille: (m) => new THREE.MeshStandardMaterial({ ...map(m), roughness: 0.6, metalness: 0.3 }),
    carbon: (m) => new THREE.MeshPhysicalMaterial({ ...map(m), roughness: 0.45, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.08 }),
  };
  const shared = {}, lamps = {};
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, k = m.name.split('.')[0], part = o.name.split('_')[0];
    if (k === 'lamp') { o.material = make.lamp(m); (lamps[part] ??= []).push(o.material); if (/tail/.test(part)) { o.material.emissive.set('#ff4a30'); if (source.userData.hubs) o.material.color.multiply(RED); } } // each lamp lights on its own
    else o.material = shared[m.name] ??= k === 'paint' ? make[k](m) : surface(make[k](m), { ...(own && /^(plain|rim)$/.test(k) && { own: 1 }), ...(k !== 'tyre' && { street: 1 }) });
    o.castShadow = !/glass/.test(k);
  });
  return { body: ['body', 'headL', 'headR', 'tailL', 'tailR'].map(P).filter(Boolean), wheels: HUBS.map((_, i) => P(`wheel${i}`)), calipers: HUBS.map((_, i) => P(`caliper${i}`)), lite: P('lite'), liteWheels: HUBS.map((_, i) => P(`liteWheel${i}`)), lamps, scene, at: source.userData.hubs ?? HUBS, nose: source.userData.nose ?? 2.2 };
}

// Shaders and pictures go up while the yard is empty, and the page stays free meanwhile. Without this, a new car stops everything for a second and a half
async function upload({ gl, scene, camera }, car) {
  const was = gl.getRenderTarget(); gl.setRenderTarget(rig.target); gl.compile(car.scene, camera, scene); gl.setRenderTarget(was);
  const pictures = new Set(); car.scene.traverse((o) => { if (o.isMesh) for (const k of MAPS) if (o.material[k]) pictures.add(o.material[k]); });
  for (const t of pictures) { await new Promise(requestAnimationFrame); gl.initTexture(t); }
  for (let i = 0; i < 300 && gl.info.programs.some((p) => !p.isReady()); i++) await new Promise((r) => setTimeout(r, 10));
}
const RED = new THREE.Color('#ff5a48'); // the newer files have pale tail lamps under red glass
const MAPS = ['map', 'normalMap', 'emissiveMap', 'roughnessMap']; // the metal is in the same picture as the roughness

function Gtr({ apiRef, source, car, spec }) {
  const [up, out, lean, wide, tall = wide / 4] = spec.plate, [tx, ty, tz] = spec.tail, [rx, ry, rz] = spec.rev ?? spec.tail;
  const plate = useMemo(() => signTexture('MIHIR 07', null, { bg: '#efe9d8', fg: '#1a1a1a', accent: '#1550c4', w: 256, h: Math.round((256 * tall) / wide) }), [tall, wide]);
  useEffect(() => {
    const full = [...car.body, ...car.wheels, ...car.calipers], light = [car.lite, ...car.liteWheels];
    rig.lite = (on) => { for (const o of full) o.visible = !on; for (const o of light) o.visible = on; };
    rig.lite(false); rig.axle = car.at[2]; rig.nose = car.nose; rig.tail = [tx, ty, tz];
    return () => { rig.lite = null; source.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const k of MAPS) o.material[k]?.dispose(); } }); }; // off the graphics card; it goes back up if the car returns
  }, [car, source, tx, ty, tz]);
  const hubs = useRef([]), wheels = useRef([]), flames = useRef(), rev = useRef();
  useFrame(({ clock }) => {
    const c = rig.car, L = car.lamps, stop = c.braking || c.hand, on = Math.floor(clock.elapsedTime * 3) % 2;
    const steer = wheelTurn(c);
    hubs.current.forEach((h, i) => { if (h) { h.rotation.set(0, i < 2 ? steer : 0, car.at[i][4] ?? 0, 'YXZ'); h.position.y = car.at[i][1] + (rig.ride?.wheels[i] ?? 0); } }); // the lean stays put while the wheel turns inside it
    wheels.current.forEach((w, i) => { if (w && !(c.hand && i > 1)) w.rotation.x = (c.wheel * 0.34) / car.at[i][3]; });
    const slow = Math.abs(c.vf) < 14 && get().mode === 'driving';
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const blink = slow && c.steer * s > 0.5 && on;
      for (const l of L[`tail${side}`] ?? []) l.emissiveIntensity = (stop ? 7 : c.boosting ? 6 : 0.7) + (blink ? 4 : 0);
      for (const l of L[`head${side}`] ?? []) l.emissiveIntensity = blink ? 6 : 3.2;
    }
    rev.current.visible = c.gear === 0 && c.vf < -0.5;
    flames.current.visible = c.boosting; flames.current.scale.z = 0.3 + Math.random() * 0.3;
  });
  return (
    <group ref={apiRef}>
      {[...car.body, car.lite].map((o) => <primitive key={o.name} object={o} />)}
      {car.at.map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]} ref={(h) => { hubs.current[i] = h; }}>
          <primitive object={car.calipers[i]} />
          <group ref={(w) => { wheels.current[i] = w; }}><primitive object={car.wheels[i]} /><primitive object={car.liteWheels[i]} /></group>
        </group>
      ))}
      <mesh position={[0, up, out]} rotation={[lean, Math.PI, 0]}><planeGeometry args={[wide, tall]} /><meshStandardMaterial map={plate} roughness={0.5} /></mesh>
      <group ref={rev} visible={false}>{[-rx, rx].map((x) => <mesh key={x} position={[x, ry, rz]}><boxGeometry args={[0.12, 0.04, 0.04]} /><meshBasicMaterial color={[2.5, 2.5, 2.4]} /></mesh>)}</group>
      <group ref={flames} position={[0, 0, spec.tips[0][2]]} visible={false}>
        {spec.tips.map(([x, y]) => <mesh key={x} position={[x, y, -0.42]} rotation-x={-Math.PI / 2}><coneGeometry args={[0.07, 0.85, 10, 1, true]} /><meshBasicMaterial color={[2, 4.5, 16]} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>)}
      </group>
    </group>
  );
}

export function HeroCar({ apiRef }) {
  const id = useGame((s) => s.showing ?? s.settings.car), [car, setCar] = useState({}), first = useRef(true), three = useThree((s) => s.get);
  useEffect(() => {
    let live = true; const start = first.current; first.current = false; // as in 2005, the yard stands empty for a moment between two cars
    Promise.all([load(id).then(async (got) => { if (got && !start && live) await upload(three(), got.car); return got; }), new Promise((r) => setTimeout(r, start ? 0 : 380))]).then(([got]) => { if (!live) return; setCar({ id, ...got }); if (get().showing) { load(step(id, 1)); load(step(id, -1)); } });
    return () => { live = false; };
  }, [id, three]);
  if (car.id !== id) return <group ref={apiRef} />;
  return car.source ? <Gtr key={id} apiRef={apiRef} source={car.source} car={car.car} spec={carById[id]} /> : <Suspense fallback={<group ref={apiRef} />}><CarModel apiRef={apiRef} /></Suspense>;
}
