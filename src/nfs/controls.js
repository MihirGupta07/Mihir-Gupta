// Everything that can drive the car ends up here: keys, a gamepad (gamepad.js), the pads on a phone's screen, and the tilt of the phone
import { rig, get, set, save } from './store';
import { click } from './audio';
import { tilt } from './touch';

export const held = new Set(); // keys
export const pad = { steer: 0, gas: 0, brake: 0, hand: false }; // thumbs, or the tilt
export const stick = { ...pad }; // a gamepad
export function apply() {
  const k = (n) => (held.has(n) ? 1 : 0), i = rig.input, gain = 0.5 + get().settings.sensitivity;
  i.gas = Math.max(k('up'), pad.gas, stick.gas); i.brake = Math.max(k('down'), pad.brake, stick.brake); i.hand = !!k('hand') || pad.hand || stick.hand;
  i.steer = Math.max(-1, Math.min(1, k('left') - k('right') + pad.steer * gain + stick.steer));
}
export const release = () => { held.clear(); for (const p of [pad, stick]) Object.assign(p, { steer: 0, gas: 0, brake: 0, hand: false }); apply(); rig.input.nitro = false; rig.lookBack = false; };
export const leave = (mode) => { release(); set({ mode }); save(); click(); };

let end, seen = false, on = false;
const turned = (e) => {
  if (e.beta === null) return;
  seen = true; const t = tilt(e.beta, e.gamma, end); end = t.end;
  if (get().mode === 'driving' && get().settings.steering === 'tilt') { pad.steer = t.steer; apply(); }
};
/** Starts listening to the tilt sensor. iPhones ask the player first, and only from a tap. Answers whether it works */
export async function startTilt() {
  try { if (await window.DeviceOrientationEvent?.requestPermission?.() === 'denied') return false; } catch { return false; }
  if (!on) { on = true; window.addEventListener('deviceorientation', turned); }
  for (let i = 0; i < 20 && !seen; i++) await new Promise((r) => setTimeout(r, 50));
  return seen;
}
