import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { rig, getState } from '../store';
import { askKeeper } from '../actions';

// The Keeper: a small wizard who flies at your shoulder. Click him, press T, or use the HUD button to ask anything.
const srgb = (hex) => new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
const damp = THREE.MathUtils.damp;
const ORB = '#B9A6FF';

export default function Wizard() {
  const root = useRef(), body = useRef(), light = useRef();
  const m = useMemo(() => ({
    robe: new THREE.MeshStandardMaterial({ color: srgb('#3B2F7A'), roughness: 0.7, flatShading: true }),
    trim: new THREE.MeshStandardMaterial({ color: srgb('#C9A24A'), roughness: 0.35, metalness: 0.7 }),
    skin: new THREE.MeshStandardMaterial({ color: srgb('#E8C9A8'), roughness: 0.8, flatShading: true }),
    beard: new THREE.MeshStandardMaterial({ color: srgb('#F1EEE8'), roughness: 0.9, flatShading: true }),
    wood: new THREE.MeshStandardMaterial({ color: srgb('#6B4A2E'), roughness: 0.8, flatShading: true }),
    orb: new THREE.MeshStandardMaterial({ color: '#000', emissive: srgb(ORB), emissiveIntensity: 2.5, toneMapped: false }),
    star: new THREE.MeshStandardMaterial({ color: '#000', emissive: srgb('#FFD27A'), emissiveIntensity: 2, toneMapped: false }),
  }), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    const t = clock.elapsedTime;
    const { phase, panel } = getState();
    g.visible = phase === 'explore';
    // hover off your right shoulder, as seen from the camera, a little behind
    const sy = Math.sin(rig.yaw), cy = Math.cos(rig.yaw);
    tmp.set(rig.pos.x + cy * 1.6 + sy * 0.5, rig.pos.y + 0.9, rig.pos.z - sy * 1.6 + cy * 0.5);
    if (!g.userData.placed) { g.position.copy(tmp); g.userData.placed = true; }
    const k = rig.travel ? 2.5 : 3.5; // trails a beat behind on long flights
    g.position.set(damp(g.position.x, tmp.x, k, dt), damp(g.position.y, tmp.y, k, dt), damp(g.position.z, tmp.z, k, dt));
    if (body.current) {
      body.current.position.y = Math.sin(t * 1.6) * 0.12;
      body.current.rotation.z = Math.sin(t * 0.9) * 0.05;
    }
    // faces the camera, so you see his face; turns to you while you talk
    g.rotation.y = damp(g.rotation.y, rig.yaw + (panel?.type === 'ask' ? 0 : -0.5), 4, dt);
    const talking = panel?.type === 'ask';
    m.orb.emissiveIntensity = (talking ? 4 + Math.sin(t * 6) * 1.2 : 2.2 + Math.sin(t * 2) * 0.4) * Math.min(1, rig.intro * 1.5);
    if (light.current) light.current.intensity = talking ? 14 : 7;
  });

  const click = {
    onClick: (e) => { if (e.delta > 6) return; e.stopPropagation(); askKeeper(); },
    onPointerOver: (e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; },
    onPointerOut: () => { document.body.style.cursor = ''; },
  };

  return (
    <group ref={root} scale={0.6} {...click}>
      <group ref={body}>
        {/* robe, belt, sleeves */}
        <mesh material={m.robe} position-y={0.5} castShadow><coneGeometry args={[0.46, 1.05, 7]} /></mesh>
        <mesh material={m.trim} position-y={0.62} rotation-x={Math.PI / 2}><torusGeometry args={[0.2, 0.03, 6, 14]} /></mesh>
        <mesh material={m.robe} position={[0.28, 0.82, 0.05]} rotation-z={-0.9}><coneGeometry args={[0.1, 0.42, 6]} /></mesh>
        {/* head + beard */}
        <mesh material={m.skin} position-y={1.12} castShadow><icosahedronGeometry args={[0.19, 1]} /></mesh>
        <mesh material={m.beard} position={[0, 0.9, 0.11]} rotation-x={Math.PI}><coneGeometry args={[0.16, 0.42, 6]} /></mesh>
        {/* hat: brim, band, crooked cone, star */}
        <mesh material={m.robe} position-y={1.27}><cylinderGeometry args={[0.36, 0.36, 0.04, 14]} /></mesh>
        <mesh material={m.trim} position-y={1.31}><cylinderGeometry args={[0.215, 0.215, 0.06, 14]} /></mesh>
        <mesh material={m.robe} position={[-0.06, 1.66, 0]} rotation-z={0.22} castShadow><coneGeometry args={[0.22, 0.78, 8]} /></mesh>
        <mesh material={m.star} position={[0.06, 1.5, 0.18]}><octahedronGeometry args={[0.05, 0]} /></mesh>
        {/* staff with a glowing orb */}
        <mesh material={m.wood} position={[0.42, 0.78, 0.08]} rotation-z={-0.08}><cylinderGeometry args={[0.025, 0.035, 1.6, 6]} /></mesh>
        <mesh material={m.orb} position={[0.48, 1.62, 0.08]}><icosahedronGeometry args={[0.1, 1]} /></mesh>
        <pointLight ref={light} color={ORB} position={[0.48, 1.62, 0.3]} distance={6} decay={1.6} />
      </group>
    </group>
  );
}
