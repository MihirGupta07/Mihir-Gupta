import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { rig } from '../store';

// Ambient life: flocks circling the islands that scatter when you fly through them,
// and fish that leap out of the cloud sea. Two instanced meshes, two draw calls.
const FLOCKS = [
  { x: 0, z: -20, y: 14, r: 22 },
  { x: -40, z: -90, y: 20, r: 28 },
  { x: 40, z: -70, y: 26, r: 24 },
];
const PER_FLOCK = 8;
const BIRDS = FLOCKS.length * PER_FLOCK;
const FISH = 5;
const SEA = -26;
const away = new THREE.Vector3();

const birdGeo = () => {
  // a flat chevron: two wings meeting at the body
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, -0.6, 0, -0.15, 0, 0.05, -0.05, 0, 0, 0.35, 0, 0.05, -0.05, 0.6, 0, -0.15], 3));
  g.computeVertexNormals();
  return g;
};

export default function Wildlife() {
  const birds = useRef(), fish = useRef();
  const o = useMemo(() => new THREE.Object3D(), []);
  const geo = useMemo(birdGeo, []);
  const birdMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#2a2440', side: THREE.DoubleSide }), []);
  const fishGeo = useMemo(() => new THREE.OctahedronGeometry(0.5, 0).scale(0.45, 0.45, 1.4), []);
  const fishMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.9, 2.2), toneMapped: false }), []);
  const state = useMemo(() => ({
    birds: Array.from({ length: BIRDS }, (_, i) => ({
      f: FLOCKS[Math.floor(i / PER_FLOCK)], phase: (i % PER_FLOCK) * 0.35 + Math.random() * 0.2,
      dr: (Math.random() - 0.5) * 4, dy: (Math.random() - 0.5) * 2, scare: new THREE.Vector3(),
    })),
    fish: Array.from({ length: FISH }, () => ({ t: Math.random() * -6, x: 0, z: 0, dir: 0 })),
  }), []);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (birds.current) {
      state.birds.forEach((b, i) => {
        const a = t * 0.18 + b.phase;
        const r = b.f.r + b.dr;
        o.position.set(b.f.x + Math.cos(a) * r, b.f.y + b.dy + Math.sin(t * 0.7 + b.phase * 3) * 0.6, b.f.z + Math.sin(a) * r);
        // scatter: flee away and up from the player, then drift back
        const dx = o.position.x - rig.pos.x, dy = o.position.y - rig.pos.y, dz = o.position.z - rig.pos.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < 7) b.scare.add(away.set(dx, Math.abs(dy) + 4, dz).normalize().multiplyScalar((7 - d) * dt * 6));
        b.scare.multiplyScalar(1 - dt * 0.4);
        o.position.add(b.scare);
        o.rotation.set(0, -a, Math.sin(t * 9 + i) * 0.15); // fly tangent to the circle
        o.scale.set(1, 1, 1);
        o.scale.x = 0.6 + 0.4 * Math.abs(Math.sin(t * (b.scare.lengthSq() > 0.5 ? 22 : 9) + i)); // flap, frantic when scared
        o.updateMatrix();
        birds.current.setMatrixAt(i, o.matrix);
      });
      birds.current.instanceMatrix.needsUpdate = true;
    }
    if (fish.current) {
      state.fish.forEach((f, i) => {
        f.t += dt;
        if (f.t > 1.6) { // splashed down: wait, then leap somewhere new
          f.t = -2 - Math.random() * 6;
          const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 110;
          f.x = -10 + Math.cos(a) * r; f.z = -60 + Math.sin(a) * r; f.dir = Math.random() * Math.PI * 2;
        }
        const k = Math.max(0, f.t) / 1.6; // 0..1 through the arc
        o.position.set(f.x + Math.sin(f.dir) * k * 8, SEA + Math.sin(k * Math.PI) * 6, f.z + Math.cos(f.dir) * k * 8);
        o.rotation.set(-Math.cos(k * Math.PI) * 1.1, f.dir, 0);
        o.scale.setScalar(f.t > 0 ? 1.4 : 0);
        o.updateMatrix();
        fish.current.setMatrixAt(i, o.matrix);
      });
      fish.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={birds} args={[geo, birdMat, BIRDS]} frustumCulled={false} />
      <instancedMesh ref={fish} args={[fishGeo, fishMat, FISH]} frustumCulled={false} />
    </>
  );
}
