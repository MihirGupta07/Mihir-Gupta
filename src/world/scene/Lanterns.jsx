import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { rig, setState, getState, useWorld } from '../store';
import { loadLanterns } from '../actions';
import { lanternSeat, lanternAt } from '../data';
import { glowTexture } from './glow';

// Guestbook lanterns: every note a visitor left drifts somewhere over the archipelago. Click one to read it.
// Each wears a flickering halo so it reads from afar; the nearest one gets a label you can click.

const MAX = 80;
const TAG_RANGE = 90; // labels fade in from here...
const TAG_CLEAR = 25; // ...and are fully clear inside this
const TAGS = 8; // only the nearest few get a label, to keep the DOM light
export default function Lanterns() {
  const notes = useWorld((s) => s.lanterns);
  const mesh = useRef(), tags = useRef({}), dist = useRef([]);
  const [shown, setShown] = useState([]);
  const o = useMemo(() => new THREE.Object3D(), []);
  const geo = useMemo(() => new THREE.CylinderGeometry(0.75, 0.5, 1.4, 6), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.7, 0.7), toneMapped: false }), []);
  const halo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    const m = new THREE.PointsMaterial({ map: glowTexture(), size: 7, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    return { g, m };
  }, []);
  const seats = useMemo(() => notes.slice(0, MAX).map((n, k) => lanternSeat(n.id, k)), [notes]);

  useEffect(() => { loadLanterns(); }, []);

  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = (rig.time = clock.elapsedTime);
    const pos = halo.g.attributes.position, col = halo.g.attributes.color;
    m.count = seats.length;
    seats.forEach((s, i) => {
      lanternAt(s, t, i, o.position);
      const d = o.position.distanceTo(rig.pos);
      dist.current[i] = d;
      o.rotation.set(Math.sin(t * 0.7 + i) * 0.08, 0, Math.cos(t * 0.6 + i) * 0.08);
      o.scale.setScalar(1 + Math.max(0, 1 - d / 10) * 0.6); // swell as you near
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      pos.setXYZ(i, o.position.x, o.position.y, o.position.z);
      const f = 0.75 + 0.15 * Math.sin(t * 7 + i * 3.1) + 0.1 * Math.sin(t * 13 + i); // candle flicker
      col.setXYZ(i, f, f * 0.55, f * 0.2);
      const tag = tags.current[i];
      if (tag?.g) tag.g.position.set(o.position.x, o.position.y + 1.6, o.position.z);
      if (tag?.b) tag.b.style.opacity = (1 - THREE.MathUtils.smoothstep(d, TAG_CLEAR, TAG_RANGE)).toFixed(3);
    });
    m.instanceMatrix.needsUpdate = true;
    m.boundingSphere = null; // they drift: let the click raycast re-measure
    halo.g.setDrawRange(0, seats.length);
    pos.needsUpdate = col.needsUpdate = true;
    halo.g.computeBoundingSphere();
    mat.color.setRGB(3 + rig.night * 1.5, 1.7 + rig.night, 0.7);
    halo.m.size = 7 + rig.night * 3;
    const want = getState().phase !== 'explore' || getState().panel ? [] :
      seats.map((_, i) => i).filter((i) => dist.current[i] < TAG_RANGE).sort((a, b) => dist.current[a] - dist.current[b]).slice(0, TAGS).sort((a, b) => a - b);
    if (want.join() !== shown.join()) setShown(want);
  });

  if (!seats.length) return null;
  return (
    <>
      <instancedMesh
        ref={mesh} args={[geo, mat, MAX]} frustumCulled={false}
        onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); setState({ lantern: notes[e.instanceId] }); }}
        onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}
      />
      <points geometry={halo.g} material={halo.m} frustumCulled={false} raycast={() => null} />
      {shown.map((i) => notes[i] && (
        <group key={notes[i].id} ref={(g) => { tags.current[i] = { ...tags.current[i], g }; }}>
          <Html center zIndexRange={[20, 0]}>
            <button
              ref={(b) => { tags.current[i] = { ...tags.current[i], b }; }}
              className="world-label" style={{ '--c': '#FFB45A', opacity: 0 }} onClick={() => setState({ lantern: notes[i] })}
            >
              <span className="world-label__name">A lantern</span>
              <span className="world-label__sub">from {notes[i].name || 'a visitor'} · read</span>
            </button>
          </Html>
        </group>
      ))}
    </>
  );
}
