// UI state lives here and re-renders React. Anything that changes every frame lives on `rig` instead.
import { useSyncExternalStore } from 'react';
import { SPAWN, PLACES, placeById, route } from './city';
import { makeCar, resetCar } from './physics';
import { carById } from './garage';
import { makeRush } from './rush';
import { makeSpeed } from './speed';
import { swing } from './audio';
import { isTouch } from './touch';
import { makePerf } from './perf';

const SAVE = 'mg-nfs';
const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)) ?? {}; } catch { return {}; } };
const saved = load();
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const weak = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4;

export const DEFAULTS = { sfx: 0.7, music: 0.4, station: 0, quality: weak || isTouch ? 'low' : 'high', blur: 'full', weather: 'sun', life: true, city: 0.7, mouse: false, sensitivity: 0.5, steering: null, reduced, perf: false, car: 'm3' }; // steering: slider or tilt, on a phone. Null until it has been asked
let state = {
  mode: 'boot', // boot, menu, driving, paused, map, dossier
  turning: false, // a menu page is fading out
  card: null, // what covers the screen between places: { lines } or { loading: true }
  back: 'menu', // where a dossier, the map or settings returns to
  screen: null, // sub-screen of a menu: title, settings, radio, cars, showcase
  showing: null, // the car in the yard while one is being chosen
  dossier: null, // { type, id }
  near: null, // place id within reach
  district: null,
  toast: null, // { kicker, title, key }
  miss: null, // the last near miss: { oncoming, chain }
  waypoint: null, // place id
  song: null, // what a station of tunes.js is playing: { id, title, by, link, len }
  tuning: null, // on: nothing heard yet. none: nothing came
  mine: Array.isArray(saved.mine) ? saved.mine : [], // the songs on My Station
  minimap: true,
  gamepad: null, // xbox or sony, while one is what the player uses
  parked: false, // the car page was opened from the pause menu
  tutorial: !saved.tutorialDone,
  found: (saved.found ?? []).filter((id) => placeById[id]),
  settings: { ...DEFAULTS, ...saved.settings },
  hasSave: !!saved.car,
};
if (!carById[state.settings.car]) state.settings.car = 'm3';
const mine = () => carById[state.settings.car];
const subs = new Set();
export const get = () => state;
export function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  subs.forEach((f) => f());
}
export const useGame = (pick) => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => pick(state));

const YARD = { x: 638.7, z: -577.7, yaw: Math.PI + 0.72 }; // where the car stands for the menus: a dirt yard under rusty tanks, off the road
const road = makeCar(saved.car ?? SPAWN, mine()); if (saved.car) resetCar(road);
export const rig = {
  car: makeCar(YARD), road, front: true, // car: the one on screen; road: the one in the city; front: the menu cameras are on
  rush: makeRush(), speed: makeSpeed(), time: 0, input: { gas: 0, brake: 0, steer: 0, hand: false, nitro: false },
  view: 0, lookBack: false, orbit: 0, orbitIdle: 0, path: null, traffic: null, tunnel: false, skid: 0, fps: 60, perf: makePerf(), show: { a: 0, h: 0, z: 1, keys: new Set() }, loose: new Set(), // show: where the showcase camera has been moved to; loose: props knocked off their feet
};

export function save() {
  const car = rig.road, { found, settings, tutorial, mine: songs } = state;
  try { localStorage.setItem(SAVE, JSON.stringify({ found, settings, mine: songs, file: mine().file, tutorialDone: !tutorial, car: state.hasSave ? { x: car.x, z: car.z, yaw: car.yaw } : null })); } catch { /* private mode */ }
}
export const setSetting = (k, v) => { set((s) => ({ settings: { ...s.settings, [k]: v }, ...(k === 'station' && { song: null, tuning: null }) })); save(); };
export const pickCar = (id) => { setSetting('car', id); const c = rig.road; c.spec = mine(); c.gear = Math.min(c.gear, c.spec.gears.length); c.spool = 0; };

// ---------- moving between pages ----------
// As in 2005: the page fades out, the camera swings to its next mark, and the next page fades in on the way.
export const OUT = 240, CARD = 1900;
export function turn(fn) {
  if (state.turning || state.card) return;
  if (state.settings.reduced || state.mode === 'driving') return fn();
  set({ turning: true }); swing();
  setTimeout(() => { fn(); set({ turning: false }); }, OUT);
}
/** Between the menu and the city the screen goes black, with a card on it. fn runs once it is covered */
export function cut(card, fn) {
  if (state.turning || state.card) return;
  set({ card });
  setTimeout(fn, state.settings.reduced ? 0 : 380); setTimeout(() => set({ card: null }), CARD);
}
export const toMenu = () => cut({ loading: true }, () => { save(); rig.car = makeCar(YARD); set({ mode: 'menu', screen: null, dossier: null }); });

// ---------- verbs ----------
export function drive(fresh) {
  if (fresh || !state.hasSave) rig.road = makeCar(SPAWN, mine());
  rig.car = rig.road;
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
export const openDossier = (type, id) => turn(() => { set((s) => ({ dossier: { type, id }, back: s.mode === 'dossier' ? s.back : s.mode, mode: 'dossier' })); save(); });
export const openPlace = (id) => { const p = placeById[id]; discover(id); openDossier(p.type, p.id); };
export const goBack = () => turn(() => set((s) => ({ mode: s.back === 'dossier' ? 'driving' : s.back, dossier: null })));
export const openScreen = (screen) => turn(() => {
  if (!state.parked || screen === 'cars' || screen === 'showcase') return set({ screen });
  rig.car = rig.road; set({ screen: null, mode: 'paused', parked: false }); // back to where the car was left
});
/** From the pause menu to the yard, where cars are chosen. The one in the city waits as it is */
export const changeCar = () => turn(() => { save(); rig.car = makeCar(YARD); set({ mode: 'menu', screen: 'cars', parked: true }); });
export function setWaypoint(id) {
  const p = id && placeById[id];
  set({ waypoint: p ? id : null });
  rig.path = p ? route(rig.car.x, rig.car.z, p.x, p.z) : null;
}
export function resetGame() {
  try { localStorage.removeItem(SAVE); } catch { /* private mode */ }
  rig.road = makeCar(SPAWN); rig.car = makeCar(YARD); rig.path = null;
  set({ found: [], mine: [], waypoint: null, hasSave: false, tutorial: true, settings: DEFAULTS, mode: 'menu', screen: isTouch ? 'steering' : null, near: null });
}
export const listed = PLACES.filter((p) => !p.hidden);
if (import.meta.env.DEV) window.__nfs = { get, set, rig, drive, turn, cut, toMenu, openPlace, setWaypoint, makeCar };
