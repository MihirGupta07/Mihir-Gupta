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
const TAG_RANGE = 16;
export default function Lanterns() {
  const notes = useWorld((s) => s.lanterns);
  const mesh = useRef(), tag = useRef();
  const [near, setNear] = useState(-1);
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
    let best = -1, bd = TAG_RANGE;
    m.count = seats.length;
    seats.forEach((s, i) => {
      lanternAt(s, t, i, o.position);
      const d = o.position.distanceTo(rig.pos);
      if (d < bd) { bd = d; best = i; }
      o.rotation.set(Math.sin(t * 0.7 + i) * 0.08, 0, Math.cos(t * 0.6 + i) * 0.08);
      o.scale.setScalar(1 + Math.max(0, 1 - d / 10) * 0.6); // swell as you near
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      pos.setXYZ(i, o.position.x, o.position.y, o.position.z);
      const f = 0.75 + 0.15 * Math.sin(t * 7 + i * 3.1) + 0.1 * Math.sin(t * 13 + i); // candle flicker
      col.setXYZ(i, f, f * 0.55, f * 0.2);
      if (i === best && tag.current) tag.current.position.set(o.position.x, o.position.y + 1.6, o.position.z);
    });
    m.instanceMatrix.needsUpdate = true;
    m.boundingSphere = null; // they drift: let the click raycast re-measure
    halo.g.setDrawRange(0, seats.length);
    pos.needsUpdate = col.needsUpdate = true;
    halo.g.computeBoundingSphere();
    mat.color.setRGB(3 + rig.night * 1.5, 1.7 + rig.night, 0.7);
    halo.m.size = 7 + rig.night * 3;
    if (getState().phase !== 'explore' || getState().panel) best = -1;
    if (best !== near) setNear(best);
  });

  if (!seats.length) return null;
  const note = notes[near];
  return (
    <>
      <instancedMesh
        ref={mesh} args={[geo, mat, MAX]} frustumCulled={false}
        onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); setState({ lantern: notes[e.instanceId] }); }}
        onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}
      />
      <points geometry={halo.g} material={halo.m} frustumCulled={false} raycast={() => null} />
      <group ref={tag}>
        {note && (
          <Html center zIndexRange={[20, 0]}>
            <button className="world-label" style={{ '--c': '#FFB45A' }} onClick={() => setState({ lantern: note })}>
              <span className="world-label__name">A lantern</span>
              <span className="world-label__sub">from {note.name || 'a visitor'} · read</span>
            </button>
          </Html>
        )}
      </group>
    </>
  );
}
