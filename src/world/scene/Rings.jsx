import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import toast from 'react-hot-toast';
import { RINGS } from '../data';
import { rig, getState, setState } from '../store';
import { pluck } from '../audio';
import { bestTime, saveBest } from '../actions';

const GIVE_UP = 120; // seconds; a run left half-done quietly resets

// Time trial: fly through the first ring to start the clock, then every ring in order.
export default function Rings() {
  const refs = useRef([]);
  const mats = useMemo(() => RINGS.map(() => new THREE.MeshStandardMaterial({ color: '#000', emissive: new THREE.Color('#7FFFD0'), emissiveIntensity: 0.4, toneMapped: false })), []);
  // each ring faces along the course, toward the next one
  const turns = useMemo(() => RINGS.map((p, k) => {
    const n = RINGS[(k + 1) % RINGS.length];
    return Math.atan2(n[0] - p[0], n[2] - p[2]);
  }), []);

  useFrame(({ clock }, dt) => {
    const race = getState().race;
    const next = race ? race.next : 0;
    const now = performance.now() / 1000;
    if (race && now - race.start > GIVE_UP) setState({ race: null });
    const [x, y, z] = RINGS[next];
    if (getState().phase === 'explore' && Math.hypot(rig.pos.x - x, rig.pos.y - y, rig.pos.z - z) < 3) {
      pluck(392 * Math.pow(2, (next * 2) / 12), 0.22);
      rig.pulse = Math.min(1, rig.pulse + 0.4);
      if (!race) setState({ race: { next: 1, start: now } });
      else if (next + 1 < RINGS.length) setState({ race: { ...race, next: next + 1 } });
      else {
        const time = now - race.start, best = bestTime();
        const record = !best || time < best;
        if (record) saveBest(time);
        toast(`${record ? 'New best! ' : ''}Ring run: ${time.toFixed(2)}s${!record ? ` (best ${best.toFixed(2)}s)` : ''}`, { duration: 5000 });
        setState({ race: null });
      }
    }
    const t = clock.elapsedTime;
    mats.forEach((m, k) => {
      const want = k === next ? 2.6 + Math.sin(t * 5) * 0.8 : race && k > next ? 0.6 : 0.25;
      m.emissiveIntensity = THREE.MathUtils.damp(m.emissiveIntensity, want * Math.min(1, rig.intro * 1.5), 6, dt);
    });
    refs.current.forEach((r, k) => { if (r) r.rotation.z = t * (k === next ? 1.2 : 0.2); });
  });

  return RINGS.map(([x, y, z], k) => (
    <group key={k} position={[x, y, z]} rotation-y={turns[k]}>
      <mesh ref={(r) => (refs.current[k] = r)} material={mats[k]}>
        <torusGeometry args={[2.6, 0.1, 8, 40]} />
      </mesh>
    </group>
  ));
}
