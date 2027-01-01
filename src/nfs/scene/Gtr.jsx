// The hero car from public/nfs/car.glb (credit and licence beside it). If that file is missing, the hand-built car in Car.jsx drives instead.
// The full car is 68k triangles. Mirrors and shadows draw a 13k stand-in instead (lite, liteWheel0-3); post.jsx swaps them with rig.lite().
// Parts in the file: body, wheel0-3 and caliper0-3 (front left, front right, rear left, rear right), head/tail lamps for each side.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { surface } from './shading';
import { signTexture } from './textures';
import { rig, get } from '../store';

const CarModel = lazy(() => import('./Car').then((m) => ({ default: m.CarModel }))); // only downloaded when needed
export const file = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/nfs/car.glb?v=3').then((g) => g.scene, () => null); // eslint-disable-line react-refresh/only-export-components
const HUBS = [[0.806, 1.3805], [-0.806, 1.3805], [0.806, -1.3805], [-0.806, -1.3805]], HUB_Y = 0.335;

function dress(source) {
  const scene = source.clone(), P = (n) => scene.getObjectByName(n), map = (m) => ({ map: m.map, normalMap: m.normalMap, side: THREE.DoubleSide });
  const make = {
    paint: (m) => surface(new THREE.MeshPhysicalMaterial({ ...map(m), roughness: 0.34, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.25 }), { rim: 0.6 }),
    glass: () => new THREE.MeshPhysicalMaterial({ color: '#0b1012', roughness: 0.04, transparent: true, opacity: 0.55, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
    redglass: () => new THREE.MeshPhysicalMaterial({ color: '#7a0505', roughness: 0.05, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    lamp: (m) => new THREE.MeshStandardMaterial({ ...map(m), roughness: 0.3, emissive: '#ffffff', emissiveMap: m.emissiveMap, emissiveIntensity: 0.1 }),
    tyre: (m) => new THREE.MeshStandardMaterial({ normalMap: m.normalMap, color: '#141414', roughness: 0.92 }),
    rim: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.6, side: THREE.DoubleSide }),
    plain: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.6, side: THREE.DoubleSide }),
    carbon: (m) => new THREE.MeshPhysicalMaterial({ ...map(m), roughness: 0.45, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.08 }),
  };
  const shared = {}, lamps = {};
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, k = m.name, part = o.name.split('_')[0];
    if (k === 'lamp') { o.material = lamps[part] = make.lamp(m); if (/tail/.test(part)) o.material.emissive.set('#ff4a30'); } // each lamp lights on its own
    else o.material = shared[k] ??= k === 'paint' ? make[k](m) : surface(make[k](m), {});
    o.castShadow = !/glass/.test(k);
  });
  return { body: ['body', 'headL', 'headR', 'tailL', 'tailR'].map(P).filter(Boolean), wheels: HUBS.map((_, i) => P(`wheel${i}`)), calipers: HUBS.map((_, i) => P(`caliper${i}`)), lite: P('lite'), liteWheels: HUBS.map((_, i) => P(`liteWheel${i}`)), lamps };
}

function Gtr({ apiRef, source }) {
  const car = useMemo(() => dress(source), [source]);
  const plate = useMemo(() => signTexture('MIHIR 07', null, { bg: '#efe9d8', fg: '#1a1a1a', accent: '#1550c4', w: 256, h: 64 }), []);
  useEffect(() => {
    const full = [...car.body, ...car.wheels, ...car.calipers], light = [car.lite, ...car.liteWheels];
    rig.lite = (on) => { for (const o of full) o.visible = !on; for (const o of light) o.visible = on; };
    rig.lite(false);
    return () => { rig.lite = null; };
  }, [car]);
  const hubs = useRef([]), wheels = useRef([]), flames = useRef(), rev = useRef();
  useFrame(({ clock }) => {
    const c = rig.car, L = car.lamps, stop = c.braking || c.hand, on = Math.floor(clock.elapsedTime * 3) % 2;
    const steer = c.steer * 0.48 / (1 + Math.abs(c.vf) / 40) - (c.slide > 0.3 ? Math.sign(c.vr) * c.slip * 0.5 : 0);
    hubs.current.forEach((h, i) => { if (h) h.rotation.y = i < 2 ? steer : 0; });
    wheels.current.forEach((w, i) => { if (w && !(c.hand && i > 1)) w.rotation.x = c.wheel; });
    const slow = Math.abs(c.vf) < 14 && get().mode === 'driving';
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const blink = slow && c.steer * s > 0.5 && on;
      L[`tail${side}`].emissiveIntensity = (stop ? 7 : c.boosting ? 6 : 0.7) + (blink ? 4 : 0);
      L[`head${side}`].emissiveIntensity = blink ? 6 : 3.2;
    }
    rev.current.visible = c.gear === 0 && c.vf < -0.5;
    flames.current.visible = c.boosting; flames.current.scale.z = 0.3 + Math.random() * 0.3;
  });
  return (
    <group ref={apiRef}>
      {[...car.body, car.lite].map((o) => <primitive key={o.name} object={o} />)}
      {HUBS.map(([x, z], i) => (
        <group key={i} position={[x, HUB_Y, z]} ref={(h) => { hubs.current[i] = h; }}>
          <primitive object={car.calipers[i]} />
          <group ref={(w) => { wheels.current[i] = w; }}><primitive object={car.wheels[i]} /><primitive object={car.liteWheels[i]} /></group>
        </group>
      ))}
      <mesh position={[0, 0.69, -2.312]} rotation-y={Math.PI}><planeGeometry args={[0.5, 0.125]} /><meshStandardMaterial map={plate} roughness={0.5} /></mesh>
      <group ref={rev} visible={false}>{[-0.52, 0.52].map((x) => <mesh key={x} position={[x, 0.67, -2.27]}><boxGeometry args={[0.12, 0.04, 0.04]} /><meshBasicMaterial color={[2.5, 2.5, 2.4]} /></mesh>)}</group>
      <group ref={flames} position={[0, 0.25, -2.3]} visible={false}>
        {[-0.4, 0.4].map((x) => <mesh key={x} position={[x, 0, -0.42]} rotation-x={-Math.PI / 2}><coneGeometry args={[0.07, 0.85, 10, 1, true]} /><meshBasicMaterial color={[2, 4.5, 16]} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>)}
      </group>
    </group>
  );
}

export function HeroCar({ apiRef }) {
  const [source, setSource] = useState();
  useEffect(() => { let live = true; file.then((s) => live && setSource(s)); return () => { live = false; }; }, []);
  if (source === undefined) return <group ref={apiRef} />;
  return source ? <Gtr apiRef={apiRef} source={source} /> : <Suspense fallback={<group ref={apiRef} />}><CarModel apiRef={apiRef} /></Suspense>;
}
