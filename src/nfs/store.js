// UI state lives here and re-renders React. Anything that changes every frame lives on `rig` instead.
import { useSyncExternalStore } from 'react';
import { SPAWN, PLACES, placeById, route } from './city';
import { makeCar, resetCar } from './physics';
import { makeRush } from './rush';
import { makeSpeed } from './speed';

const SAVE = 'mg-nfs';
const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)) ?? {}; } catch { return {}; } };
const saved = load();
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const weak = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4;

export const DEFAULTS = { sfx: 0.7, music: 0.4, station: 0, quality: weak ? 'low' : 'high', blur: 'full', weather: 'sun', life: true, city: 0.7, mouse: false, sensitivity: 0.5, reduced };
let state = {
  mode: 'boot', // boot, menu, driving, paused, map, dossier
  back: 'menu', // where a dossier, the map or settings returns to
  screen: null, // sub-screen of a menu: blacklist, settings, controls
  dossier: null, // { type, id }
  near: null, // place id within reach
  district: null,
  toast: null, // { kicker, title, key }
  miss: null, // the last near miss: { oncoming, chain }
  waypoint: null, // place id
  minimap: true,
  tutorial: !saved.tutorialDone,
  found: (saved.found ?? []).filter((id) => placeById[id]),
  settings: { ...DEFAULTS, ...saved.settings },
  hasSave: !!saved.car,
};
const subs = new Set();
export const get = () => state;
export function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  subs.forEach((f) => f());
}
export const useGame = (pick) => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => pick(state));

export const rig = {
  car: makeCar(SPAWN), rush: makeRush(), speed: makeSpeed(), time: 0, input: { gas: 0, brake: 0, steer: 0, hand: false, nitro: false },
  view: 0, lookBack: false, orbit: 0, orbitIdle: 0, path: null, traffic: null, tunnel: false, skid: 0, fps: 60, loose: new Set(), // props knocked off their feet
};

export function save() {
  const { car } = rig, { found, settings, tutorial } = state;
  try { localStorage.setItem(SAVE, JSON.stringify({ found, settings, tutorialDone: !tutorial, car: state.hasSave ? { x: car.x, z: car.z, yaw: car.yaw } : null })); } catch { /* private mode */ }
}
export const setSetting = (k, v) => { set((s) => ({ settings: { ...s.settings, [k]: v } })); save(); };

// ---------- verbs ----------
export function drive(fresh) {
  if (fresh || !state.hasSave) rig.car = makeCar(SPAWN);
  else if (state.mode === 'menu' && !rig.resumed && saved.car) { rig.car = makeCar(saved.car); resetCar(rig.car); }
  rig.resumed = true;
  set({ mode: 'driving', screen: null, dossier: null, hasSave: true });
}
let toastKey = 0, toastTimer;
export function toast(kicker, title, ms = 3600) {
  clearTimeout(toastTimer);
  set({ toast: { kicker, title, key: ++toastKey } });
  toastTimer = setTimeout(() => set({ toast: null }), ms);
}
export function nearMiss({ oncoming, chain, nitro }) {
  rig.car.nitro = Math.min(1, rig.car.nitro + nitro);
  set({ miss: { oncoming, chain } }); // the HUD takes it down when rig.rush says the run is over
}
export function discover(id) {
  if (state.found.includes(id)) return false;
  set({ found: [...state.found, id] });
  toast('Location discovered', placeById[id].name);
  save();
  return true;
}
export function openDossier(type, id) { set((s) => ({ dossier: { type, id }, back: s.mode === 'dossier' ? s.back : s.mode, mode: 'dossier' })); save(); }
export const openPlace = (id) => { const p = placeById[id]; discover(id); openDossier(p.type, p.id); };
export function goBack() { set((s) => ({ mode: s.back === 'dossier' ? 'driving' : s.back, dossier: null })); }
export function setWaypoint(id) {
  const p = id && placeById[id];
  set({ waypoint: p ? id : null });
  rig.path = p ? route(rig.car.x, rig.car.z, p.x, p.z) : null;
}
export function resetGame() {
  try { localStorage.removeItem(SAVE); } catch { /* private mode */ }
  rig.car = makeCar(SPAWN); rig.path = null;
  set({ found: [], waypoint: null, hasSave: false, tutorial: true, settings: DEFAULTS, mode: 'menu', screen: null, near: null });
}
export const listed = PLACES.filter((p) => !p.hidden);
if (import.meta.env.DEV) window.__nfs = { get, set, rig, drive, openPlace, setWaypoint, makeCar };
