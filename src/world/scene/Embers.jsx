import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { islandById } from '../data';
import toast from 'react-hot-toast';
import { rig, setState, getState, useWorld, UNLOCKS } from '../store';

const MAX = 80;
// One loop over every bridge, starting and ending at the Project Nexus. The Landing sits on the closing
// leg, so from the start the embers lead you to the Nexus first, then all the way round.
const LOOP = ['nexus', 'observatory', 'beacon', 'citadel', 'tower', 'landing', 'nexus'];

// Embers every ~5 units along each bridge deck of the route, ending at the target's rim.
function trail(path) {
  const pts = [];
  for (let s = 0; s < path.length - 1; s++) {
    const A = islandById[path[s]], B = islandById[path[s + 1]];
    const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz);
    const t0 = (A.r - 2) / L, t1 = 1 - (B.r - 3) / L, n = Math.max(2, Math.round(((t1 - t0) * L) / 5));
    for (let k = s ? 1 : 0; k <= n; k++) {
      const t = t0 + ((t1 - t0) * k) / n;
      pts.push(new THREE.Vector3(A.x + dx * t, A.y + (B.y - A.y) * t + 1.3, A.z + dz * t));
    }
  }
  return pts.slice(0, MAX);
}

// Collectible embers laid along the loop. Collect them all and the loop lights up again.
const PTS = trail(LOOP);
export default function Embers() {
  const phase = useWorld((s) => s.phase);
  const mesh = useRef();
  const o = useMemo(() => new THREE.Object3D(), []);
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.22, 0), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.1, 0.9), toneMapped: false }), []);

  const pts = phase === 'explore' ? PTS : [];
  const got = useRef(PTS.map(() => 0)); // 0 = waiting, (0,1] = collect animation

  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const t = clock.elapsedTime;
    m.count = pts.length;
    pts.forEach((p, i) => {
      const g = got.current[i] ?? 0;
      if (g === 0 && Math.hypot(rig.pos.x - p.x, rig.pos.z - p.z) < 1.8 && Math.abs(rig.pos.y - p.y) < 3) {
        got.current[i] = 1e-3;
        rig.pulse = Math.min(1, rig.pulse + 0.35);
        const n = getState().embers + 1;
        setState({ embers: n });
        const u = UNLOCKS.find(([at]) => at === n);
        if (u) { toast(`✦ ${n} embers — ${u[2]}`, { duration: 5000 }); rig.pathPulse = 1; }
      }
      if (got.current[i] > 0) got.current[i] = Math.min(1, got.current[i] + dt * 3); // rise and shrink away
      const k = got.current[i] ?? 0;
      // the next few uncollected embers ripple in sequence so the trail reads as a direction
      const wave = 0.5 + 0.5 * Math.sin(t * 3 - i * 0.7);
      o.position.set(p.x, p.y + Math.sin(t * 1.6 + i) * 0.18 + k * 2.5, p.z);
      o.rotation.set(0, t * 1.5 + i, 0);
      o.scale.setScalar((1 - k) * (0.85 + wave * 0.45));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    if (pts.length && got.current.every((g) => g >= 1)) got.current = PTS.map(() => 0); // full loop: relight it
    rig.trail = pts.filter((_, i) => !got.current[i]);
  });

  return <instancedMesh ref={mesh} args={[geo, mat, MAX]} frustumCulled={false} />;
}
