// Tiny global store. React state for UI (useWorld), plus a mutable `rig` read every frame by the scene.
import { useSyncExternalStore } from 'react';
import * as THREE from 'three';

let state = {
  phase: 'loading', // loading → intro → explore
  panel: null, // { type: 'about'|'projects'|'experience'|'research'|'contact'|'home'|'darkroom', slug? }
  nearby: null, // { kind: 'dest'|'project'|'secret', id, name, color }
  visited: [],
  embers: 0, // trail embers collected
  tourStep: null,
  audio: false,
  onboarding: false,
  quality: 'high',
  focus: null, // experience id highlighted on the Citadel
  climb: null, // experience id you are hovering beside on the Citadel (fly up = forward in time)
  night: false,
  bigMap: false,
  race: null, // { next, start } while a ring run is on
  lantern: null, // guestbook note being read
  lanterns: [], // every guestbook note, newest first
  chat: [], // conversation with the Keeper: { role: 'user'|'assistant', content, go? }
};
// Embers unlock things: [count, key, message]
export const UNLOCKS = [
  [5, 'trail', 'Your allay now leaves a trail of light'],
  [10, 'bridge', 'A hidden bridge has risen west of the Tower'],
  [15, 'gold', 'Your allay glows gold'],
];
export const unlocked = (key, embers = state.embers) => embers >= UNLOCKS.find((u) => u[1] === key)[0];
const listeners = new Set();

export const getState = () => state;
export function setState(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((l) => l());
}
export function useWorld(selector = (s) => s) {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => selector(state),
  );
}

// Per-frame mutable state (never triggers React renders).
export const rig = {
  pos: new THREE.Vector3(0, 1.4, 6),
  yaw: 0, // camera orbit yaw around player (0 = looking toward -z)
  pitch: 0.32,
  distance: 13,
  travel: null, // { from, to, t, dur, onArrive }
  stick: { x: 0, y: 0 }, // touch joystick, -1..1 each axis (y down = backward)
  lift: 0, // touch up/down buttons: 1 up, -1 down, 0 neither
  intro: 0, // 0..1 intro flight progress
  pulse: 0, // light pulse on arrival/discovery
  moving: false, // avatar is flying (drives its animation)
  pathPulse: 0, // every bridge flares (landing stone easter egg)
  spin: 0, // allay's little twirl when it speaks, 1 → 0
  night: 0, // 0 dusk .. 1 night, eased toward state.night
  time: 0, // scene clock, for things the HUD mirrors (lantern drift)
  trail: [], // ember positions still waiting to be collected (minimap)
};

export function markVisited(id) {
  if (!state.visited.includes(id)) setState({ visited: [...state.visited, id] });
}
