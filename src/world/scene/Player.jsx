import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Html, useAnimations, useGLTF } from '@react-three/drei';
import { EXPERIENCE, PERSONAL_INFO } from '@/data/constants';
import { rig, getState, setState, unlocked } from '../store';
import { interact } from '../actions';
import { MODELS } from '../assets/manifest';
import { groundAt, COLLIDERS, WORLD_RADIUS, PEDESTALS, ISLANDS, destById, SECRET, TRAIL_ORDER, islandById } from '../data';

const damp = THREE.MathUtils.damp;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const angleLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Opening flight: out of the dark, down through the cloud layer, settling on the hero composition.
const INTRO_PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(60, 90, 360), new THREE.Vector3(30, 34, 170), new THREE.Vector3(4, 14, 64), new THREE.Vector3(9, 6.5, 24),
]);
const INTRO_LOOK = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 30, 0), new THREE.Vector3(0, 10, -40), new THREE.Vector3(-4, 7, -60), new THREE.Vector3(-6, 7, -70),
]);
export const INTRO_SECONDS = 5;

// Framed shots: arriving on a landmark's island eases the camera to an angle composed for it.
// pitch and dist add to your own; look lifts the aim so the landmark's top stays in frame.
const SHOTS = {
  tower: { pitch: -0.22, dist: 6, look: 4 }, // low hero angle up the tower
  nexus: { pitch: 0.5, dist: 10, look: 0 }, // high, to read the ring of pedestals
  citadel: { pitch: -0.12, dist: 5, look: 3 },
  observatory: { pitch: 0.05, dist: 5, look: 2 },
  beacon: { pitch: -0.1, dist: 7, look: 3 },
  darkroom: { pitch: 0.1, dist: 3, look: 1 },
};

const MAX_ALTITUDE = 70;
const MIN_ALTITUDE = -12; // never drops into the clouds

function nearbyAt(x, z) {
  for (const p of PEDESTALS) {
    if (Math.hypot(x - p.x, z - p.z) < 4.2) return { kind: 'project', id: p.slug, name: p.project.title, color: p.color };
  }
  for (const i of ISLANDS) {
    if (Math.hypot(x - i.x, z - i.z) > i.r + 3) continue;
    const d = Object.values(destById).find((d) => d.island === i.id);
    if (d) return { kind: 'dest', id: d.id, name: d.name, color: d.color };
    if (i.id === SECRET.island) return { kind: 'secret', id: SECRET.id, name: SECRET.name, color: SECRET.color };
  }
  return null;
}

export default function Player() {
  const { camera, gl, size, scene } = useThree();
  const keys = useRef(new Set());
  const vel = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3(0, 6, -40));
  const introT = useRef(0);
  const introStart = useRef(null);
  const viewX = useRef(0);
  const wisp = useRef();
  const light = useRef();
  const heading = useRef(Math.PI);
  const lastPos = useRef(new THREE.Vector3());
  const airborne = useRef(false); // flying under the player's control, not following the ground
  const dragAt = useRef(-1e9); // last time the player turned the camera by hand
  const cam = useRef({ lead: new THREE.Vector3(), shoulder: 0, roll: 0, trauma: 0, lastPulse: 0, extra: 0, tilt: 0, shot: { id: null, until: 0 } });

  useEffect(() => {
    const el = gl.domElement;
    const pointers = new Map();
    let pinch = 0;
    const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName);
    const down = (e) => { pointers.set(e.pointerId, [e.clientX, e.clientY]); };
    const move = (e) => {
      if (!pointers.has(e.pointerId)) return;
      const [px, py] = pointers.get(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) rig.distance = THREE.MathUtils.clamp(rig.distance * (pinch / d), 4, 45);
        pinch = d;
        return;
      }
      if (getState().phase !== 'explore') return;
      if (px !== e.clientX || py !== e.clientY) dragAt.current = performance.now();
      rig.yaw -= (e.clientX - px) * 0.0052;
      rig.pitch = THREE.MathUtils.clamp(rig.pitch + (e.clientY - py) * 0.004, -0.08, 1.25);
    };
    const up = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = 0; };
    const wheel = (e) => { e.preventDefault(); rig.distance = THREE.MathUtils.clamp(rig.distance * (1 + e.deltaY * 0.0012), 4, 45); };
    // Ctrl/Cmd+W can't be blocked, only questioned: while Ctrl or Cmd is down in the world, closing asks "Leave site?"
    const guard = (e) => { e.preventDefault(); e.returnValue = ''; };
    const kd = (e) => {
      if (typing(e) || getState().phase !== 'explore') return;
      if (e.ctrlKey || e.metaKey) addEventListener('beforeunload', guard);
      const k = e.key.toLowerCase();
      // Space still presses a button reached by keyboard, and the one in the controls dialog
      if (k === ' ' && (getState().onboarding || e.target.matches?.('button:focus-visible'))) return;
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' ', 'control', 'c'].includes(k) && !getState().panel) {
        keys.current.add(k);
        // stray Ctrl+A/S/D while flying would select all, save or bookmark; browsers never let a page stop Ctrl+W
        if (k.startsWith('arrow') || k === ' ' || (e.ctrlKey && 'asd'.includes(k))) e.preventDefault();
        if (k === ' ') document.activeElement?.blur?.(); // a clicked button keeps focus and would catch the next press
        rig.travel = null; // taking control cancels any auto-travel
      }
      if (k === 'e' || (k === 'enter' && e.target === document.body)) interact();
    };
    const ku = (e) => { keys.current.delete(e.key.toLowerCase()); if (!e.ctrlKey && !e.metaKey) removeEventListener('beforeunload', guard); };
    const blur = () => { keys.current.clear(); removeEventListener('beforeunload', guard); };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      window.removeEventListener('beforeunload', guard);
    };
  }, [gl]);

  const tmp = useMemo(() => ({ off: new THREE.Vector3(), want: new THREE.Vector3(), tgt: new THREE.Vector3(), dir: new THREE.Vector3(), ray: new THREE.Raycaster() }), []);
  const solids = useRef({ list: [], at: -1 });

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const { phase, panel } = getState();
    const t = clock.elapsedTime;

    // ---- intro flight
    if (phase !== 'explore') {
      // wall-clock driven so a throttled or janky tab never stalls the reveal
      if (phase === 'intro') {
        introStart.current ??= performance.now();
        introT.current = reduced() ? 1 : Math.min(1, (performance.now() - introStart.current) / 1000 / INTRO_SECONDS);
      }
      const e = ease(introT.current);
      rig.intro = e;
      camera.position.copy(INTRO_PATH.getPoint(e));
      if (e >= 1) camera.position.y += Math.sin(t * 0.4) * 0.15; // hero shot breathes
      look.current.copy(INTRO_LOOK.getPoint(e));
      camera.lookAt(look.current);
      return;
    }
    rig.intro = 1;

    // ---- movement
    const k = keys.current;
    const ix = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + rig.stick.x;
    const iz = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0) + rig.stick.y;
    const speed = k.has('shift') ? 22 : 11;
    const sy = Math.sin(rig.yaw), cy = Math.cos(rig.yaw);
    const wantX = (ix * cy + iz * sy) * speed, wantZ = (-ix * sy + iz * cy) * speed;
    const len = Math.max(1, Math.hypot(ix, iz)); // caps diagonals; a half-pushed stick walks at half speed
    vel.current.x = damp(vel.current.x, wantX / len, 6, dt);
    vel.current.z = damp(vel.current.z, wantZ / len, 6, dt);
    const lift = THREE.MathUtils.clamp((k.has(' ') ? 1 : 0) - (k.has('control') || k.has('c') ? 1 : 0) + rig.lift, -1, 1);
    vel.current.y = damp(vel.current.y, lift * speed * 0.8, 6, dt);

    const p = rig.pos;
    if (rig.travel) {
      const tr = rig.travel;
      tr.t = Math.min(1, tr.t + Math.min(rawDt, 0.25) / tr.dur);
      const e = ease(tr.t);
      p.lerpVectors(tr.from, tr.to, e);
      p.y += Math.sin(Math.PI * e) * Math.min(9, tr.from.distanceTo(tr.to) * 0.12);
      rig.yaw = angleLerp(tr.yaw0, tr.yaw1, ease(Math.min(1, tr.t * 1.3)));
      airborne.current = false;
      vel.current.y = 0;
      if (tr.t >= 1) { rig.travel = null; tr.onArrive?.(); }
    } else {
      p.x += vel.current.x * dt;
      p.z += vel.current.z * dt;
      for (const [cx, cz, r, top] of COLLIDERS) {
        if (p.y > top) continue;
        const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), min = r + 0.7;
        if (d < min && d > 0.0001) { p.x = cx + (dx / d) * min; p.z = cz + (dz / d) * min; }
      }
      const r = Math.hypot(p.x + 10, p.z + 60);
      if (r > WORLD_RADIUS) { p.x = -10 + ((p.x + 10) / r) * WORLD_RADIUS; p.z = -60 + ((p.z + 60) / r) * WORLD_RADIUS; }
      const g = groundAt(p.x, p.z);
      const floor = g !== null ? g + 1.4 : MIN_ALTITUDE;
      if (lift) airborne.current = true;
      if (airborne.current) {
        // holds its altitude until told otherwise; drifting into an island's side lifts it onto the top
        p.y = p.y >= floor ? THREE.MathUtils.clamp(p.y + vel.current.y * dt, floor, MAX_ALTITUDE) : damp(p.y, floor, 5, dt);
        if (g !== null && p.y <= floor + 0.01 && lift <= 0) { airborne.current = false; vel.current.y = 0; } // landed
      } else {
        // over open air the wisp keeps its altitude; it never drops into the clouds
        p.y = damp(p.y, g !== null ? floor : Math.max(p.y, MIN_ALTITUDE), 5, dt);
      }
    }

    rig.pulse = Math.max(0, rig.pulse - dt * 0.8);

    // ---- avatar
    if (wisp.current) {
      wisp.current.position.set(p.x, p.y + Math.sin(t * 2) * 0.12, p.z);
      // face the way it's moving; when still, keep the last heading
      const mx = rig.travel ? p.x - lastPos.current.x : vel.current.x, mz = rig.travel ? p.z - lastPos.current.z : vel.current.z;
      if (Math.hypot(mx, mz) > (rig.travel ? 1e-3 : 0.5)) heading.current = Math.atan2(mx, mz);
      wisp.current.rotation.y = angleLerp(wisp.current.rotation.y, heading.current, Math.min(1, dt * 8));
    }
    lastPos.current.copy(p);
    rig.moving = rig.travel !== null || vel.current.length() > 0.5;
    if (light.current) {
      light.current.intensity = 14 + rig.pulse * 40;
      light.current.color.set(unlocked('gold') ? '#FFD27A' : '#A8E4FF');
    }

    // ---- proximity
    const n = nearbyAt(p.x, p.z);
    const cur = getState().nearby;
    if ((n?.id ?? null) !== (cur?.id ?? null)) setState({ nearby: n });

    // ---- Citadel: altitude beside it scrubs through the career, oldest role at the bottom
    const ci = islandById.citadel;
    let climb = null;
    if (!panel && Math.hypot(p.x - ci.x, p.z - ci.z) < ci.r + 6) {
      const k = Math.floor((p.y - ci.y - 1.4) / 3);
      climb = EXPERIENCE[Math.max(0, EXPERIENCE.length - 1 - Math.max(0, k))].id;
    }
    if (climb !== getState().climb) setState({ climb, focus: climb });

    // ---- camera
    const { off, want, tgt, dir, ray } = tmp;
    const c = cam.current;
    const calm = reduced();
    const hv = Math.hypot(vel.current.x, vel.current.z);
    const handHeld = performance.now() - dragAt.current < 1000; // a drag wins over every automatic turn for a second

    // framed shot: entering a landmark island eases toward a composed angle, the landmark behind you
    const isle = panel ? null : ISLANDS.find((i) => SHOTS[i.id] && Math.hypot(p.x - i.x, p.z - i.z) < i.r + 3);
    if ((isle?.id ?? null) !== c.shot.id) {
      c.shot = { id: isle?.id ?? null, until: t + 1.8 };
      if (isle && Math.hypot(p.x - isle.x, p.z - isle.z) > 2) c.shot.yaw = Math.atan2(p.x - isle.x, p.z - isle.z);
    }
    const sh = SHOTS[c.shot.id];
    if (sh && rig.travel) c.shot.until = t + 1.8; // the shot starts once the flight lands
    const framing = sh && !rig.travel && !handHeld && t < c.shot.until;
    if (framing && c.shot.yaw != null) rig.yaw = angleLerp(rig.yaw, c.shot.yaw, Math.min(1, dt * 2.2));
    // follow: flying forward swings the camera in behind the direction of travel; strafing and backing up don't
    if (!framing && !rig.travel && !panel && !handHeld && hv > 3) {
      const fwd = -(vel.current.x * sy + vel.current.z * cy) / hv; // 1 = straight away from the camera
      if (fwd > 0.3) rig.yaw = angleLerp(rig.yaw, Math.atan2(-vel.current.x, -vel.current.z), Math.min(1, dt * 1.4 * fwd * Math.min(1, hv / 11)));
    }
    const ys = Math.sin(rig.yaw), yc = Math.cos(rig.yaw);

    // over the shoulder: the wisp sits left of centre, the view ahead stays open
    c.shoulder = damp(c.shoulder, panel ? 0 : camera.aspect < 1 ? 0.5 : 1.2, 3, dt);
    tgt.set(p.x + yc * c.shoulder, p.y + 1.6, p.z - ys * c.shoulder);
    // look ahead of where you're flying
    c.lead.x = damp(c.lead.x, rig.travel ? 0 : vel.current.x * 0.3, 3, dt);
    c.lead.z = damp(c.lead.z, rig.travel ? 0 : vel.current.z * 0.3, 3, dt);
    c.extra = damp(c.extra, sh ? sh.dist + (camera.aspect < 1 ? 4 : 0) : 0, 2, dt); // phones have a taller header
    c.tilt = damp(c.tilt, sh ? sh.pitch : 0, 2, dt);
    const pitch = THREE.MathUtils.clamp(rig.pitch + c.tilt, -0.05, 1.3);
    const dist = panel ? Math.max(rig.distance, 16) : rig.distance + c.extra;
    off.set(ys * Math.cos(pitch), Math.sin(pitch), yc * Math.cos(pitch)).multiplyScalar(dist);
    want.copy(tgt).add(off);
    const floor = groundAt(want.x, want.z);
    want.y = Math.max(want.y, (floor ?? -22) + 0.8);

    // keep the camera out of rocks, trees and buildings: stop it in front of the first opaque surface
    // between the player and the camera, or the view fills with the inside of a mesh (reads as a black frame)
    if (t - solids.current.at > 1) {
      solids.current.at = t;
      solids.current.list = [];
      scene.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        if (ms.some((m) => !m.transparent)) solids.current.list.push(o); // faded colosseum walls are transparent: skipped
      });
    }
    // tight sideways, loose vertically: the camera has some weight
    camera.position.x = damp(camera.position.x, want.x, 5, dt);
    camera.position.y = Math.max(damp(camera.position.y, want.y, 2.5, dt), (groundAt(camera.position.x, camera.position.z) ?? -22) + 0.6);
    camera.position.z = damp(camera.position.z, want.z, 5, dt);
    // test the eased position, not the goal: easing toward the goal can cut a chord through a landmark
    dir.subVectors(camera.position, tgt);
    const reach = dir.length();
    ray.set(tgt, dir.divideScalar(reach));
    ray.near = 0.3; ray.far = reach + 0.5;
    const hit = ray.intersectObjects(solids.current.list, false)[0];
    if (hit) camera.position.copy(tgt).addScaledVector(dir, Math.max(0.6, hit.distance - 0.5));
    look.current.x = damp(look.current.x, tgt.x + c.lead.x, 6, dt);
    look.current.y = damp(look.current.y, tgt.y + (panel ? 3 : sh ? sh.look : 0), 6, dt);
    look.current.z = damp(look.current.z, tgt.z + c.lead.z, 6, dt);
    camera.lookAt(look.current);

    // bank into sideways motion; shake when something lands (rings, embers, arrivals all bump rig.pulse)
    const lateral = rig.travel ? 0 : vel.current.x * yc - vel.current.z * ys;
    c.roll = damp(c.roll, calm ? 0 : THREE.MathUtils.clamp(-lateral * 0.004, -0.07, 0.07), 4, dt);
    if (rig.pulse > c.lastPulse + 0.05) c.trauma = Math.min(1, c.trauma + (rig.pulse - c.lastPulse) * 0.6);
    c.lastPulse = rig.pulse;
    c.trauma = Math.max(0, c.trauma - dt * 1.6);
    const sk = calm ? 0 : c.trauma * c.trauma;
    camera.rotateZ(c.roll + sk * 0.05 * Math.sin(t * 41));
    if (sk) { camera.rotateX(sk * 0.03 * Math.sin(t * 29 + 1)); camera.rotateY(sk * 0.03 * Math.sin(t * 33 + 2)); }

    // widen the lens with speed: boosting, or an auto-flight
    const fov = 50 + (calm ? 0 : rig.travel ? 7 : keys.current.has('shift') && hv > 12 ? 12 : 0);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = damp(camera.fov, fov, 3, dt); camera.updateProjectionMatrix(); }

    // ---- when a panel is open on desktop, shift the projection so the world stays visible beside it
    const wantOffset = panel && size.width > 900 ? Math.min(600, size.width * 0.46) / 2 : 0;
    viewX.current = damp(viewX.current, wantOffset, 5, dt);
    if (viewX.current > 0.5) camera.setViewOffset(size.width, size.height, viewX.current, 0, size.width, size.height);
    else if (camera.view?.enabled) camera.clearViewOffset();
  });

  return (
    <>
      <group ref={wisp}>
        <Suspense fallback={null}><Allay /></Suspense>
        <pointLight ref={light} color="#A8E4FF" distance={14} decay={1.6} position-y={2.6} />
        <Chatter />
      </group>
      <Sparkles />
    </>
  );
}

// Stand still for a while and the allay pipes up with a hint (and a little spin).
function hint() {
  const { visited, embers } = getState();
  const next = TRAIL_ORDER.find((id) => !visited.includes(id));
  const lines = [
    next && `${destById[next].name} is still undiscovered. Follow the embers there and press E`,
    'the embers loop through every island, starting at the Nexus',
    embers < 5 && 'collect 5 embers, something nice happens',
    embers >= 5 && embers < 10 && `${10 - embers} more embers and a hidden bridge appears`,
    !visited.includes(SECRET.id) && 'something glows far to the west…',
    `the wizard flying with you knows all about ${PERSONAL_INFO.name.split(' ')[0]}. Press T`,
    'fly through the rings near the Landing and I’ll time you',
    'leave a lantern for the next visitor. Press L',
  ].filter(Boolean);
  return lines[Math.floor(Math.random() * lines.length)];
}

function Chatter() {
  const [line, setLine] = useState(null);
  const idle = useRef(0);
  useFrame((_, dt) => {
    const { phase, panel } = getState();
    if (phase !== 'explore' || panel || rig.moving) { idle.current = 0; if (line && rig.moving) setLine(null); return; }
    idle.current += dt;
    if (idle.current > 10 && !line) { setLine(hint()); rig.spin = 1; }
    if (idle.current > 17 && line) { setLine(null); idle.current = -8; } // pause before the next one
  });
  if (!line) return null;
  return (
    <Html position-y={3.4} center zIndexRange={[19, 0]} style={{ pointerEvents: 'none' }}>
      <p className="allay-bubble">{line}</p>
    </Html>
  );
}

// Unlocked at 5 embers: a fading trail of light behind the allay.
const TRAIL = 40;
function Sparkles() {
  const mesh = useRef();
  const o = useMemo(() => new THREE.Object3D(), []);
  const pts = useMemo(() => Array.from({ length: TRAIL }, () => ({ p: new THREE.Vector3(), age: 1 })), []);
  const head = useRef(0), last = useRef(new THREE.Vector3());
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.09, 0), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.6, 3.2), toneMapped: false }), []);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const on = unlocked('trail');
    m.visible = on;
    if (!on) return;
    mat.color.setRGB(...(unlocked('gold') ? [3.2, 2.4, 1] : [1.6, 2.6, 3.2]));
    if (rig.pos.distanceTo(last.current) > 0.35) {
      last.current.copy(rig.pos);
      const s = pts[head.current++ % TRAIL];
      s.p.set(rig.pos.x + (Math.random() - 0.5) * 0.5, rig.pos.y + 0.2 + (Math.random() - 0.5) * 0.5, rig.pos.z + (Math.random() - 0.5) * 0.5);
      s.age = 0;
    }
    pts.forEach((s, i) => {
      s.age = Math.min(1, s.age + dt * 0.9);
      o.position.copy(s.p); o.position.y -= s.age * 0.6;
      o.scale.setScalar(1 - s.age);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[geo, mat, TRAIL]} frustumCulled={false} />;
}


// Allay (redesigned) by Master Galanodel, CC BY 4.0. Pixel-art texture, so sample it unfiltered.
function Allay() {
  const { scene, animations } = useGLTF(MODELS.allay);
  const { actions } = useAnimations(animations, scene);
  const playing = useRef(null);
  useMemo(() => scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.map) { m.map.magFilter = THREE.NearestFilter; m.map.minFilter = THREE.NearestFilter; m.map.needsUpdate = true; }
    m.emissive = new THREE.Color('#9FDcff'); m.emissiveMap = m.map; m.emissiveIntensity = 0.18; // allays glow, faintly
  }), [scene]);
  const root = useRef();
  useFrame((_, dt) => {
    const gold = unlocked('gold');
    if (gold !== root.gold) {
      root.gold = gold;
      scene.traverse((o) => { if (o.isMesh) { o.material.emissive.set(gold ? '#FFD27A' : '#9FDcff'); o.material.emissiveIntensity = gold ? 0.45 : 0.18; } });
    }
    rig.spin = Math.max(0, (rig.spin ?? 0) - dt * 1.2);
    if (root.current) root.current.rotation.y = (1 - rig.spin) * Math.PI * 2 * (rig.spin > 0 ? 1 : 0);
    const name = rig.moving ? 'animation.master_galanodels_allay.fly' : 'animation.master_galanodels_allay.idle';
    if (playing.current === name) return;
    actions[playing.current]?.fadeOut(0.3);
    actions[name]?.reset().fadeIn(0.3).play();
    playing.current = name;
  });
  return <group ref={root}><primitive object={scene} scale={1.6} position-y={-0.75} /></group>;
}
