import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { rig, setState, useWorld } from '../store';
import { loadLanterns } from '../actions';
import { lanternSeat, lanternAt } from '../data';

// Guestbook lanterns: every note a visitor left drifts somewhere over the archipelago. Click one to read it.

const MAX = 80;
export default function Lanterns() {
  const notes = useWorld((s) => s.lanterns);
  const mesh = useRef();
  const o = useMemo(() => new THREE.Object3D(), []);
  const geo = useMemo(() => new THREE.CylinderGeometry(0.75, 0.5, 1.4, 6), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.7, 0.7), toneMapped: false }), []);
  const seats = useMemo(() => notes.slice(0, MAX).map((n, k) => lanternSeat(n.id, k)), [notes]);

  useEffect(() => { loadLanterns(); }, []);

  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = (rig.time = clock.elapsedTime);
    m.count = seats.length;
    seats.forEach((s, i) => {
      lanternAt(s, t, i, o.position);
      o.rotation.set(Math.sin(t * 0.7 + i) * 0.08, 0, Math.cos(t * 0.6 + i) * 0.08);
      o.scale.setScalar(1 + Math.max(0, 1 - o.position.distanceTo(rig.pos) / 10) * 0.6); // swell as you near
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.boundingSphere = null; // they drift: let the click raycast re-measure
    mat.color.setRGB(3 + rig.night * 1.5, 1.7 + rig.night, 0.7);
  });

  if (!seats.length) return null;
  return (
    <instancedMesh
      ref={mesh} args={[geo, mat, MAX]} frustumCulled={false}
      onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); setState({ lantern: notes[e.instanceId] }); }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    />
  );
}
