// How strongly speed shows in the picture. Numbers only, so it runs in Node; post.jsx and the camera's lens use them.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const TOP = 67; // m/s
export const TAPS = { full: 14, light: 7 }; // samples a pixel, by the Motion blur setting

/** Targets for a steady speed in m/s. shutter: seconds of true movement smeared; streak: share of its distance from the vanishing point a pixel is dragged; fov: degrees */
export const look = (speed) => ({ shutter: 0.013 * ease(speed, 7, 48), streak: 0.17 * clamp((speed - 16) / (TOP - 16), 0, 1.1) ** 1.5, fov: 57 + 13 * ease(speed, 12, TOP + 3) });
export const NITROUS = { streak: 0.15, fov: 15, jolt: 5 }; // added while it burns; jolt is an extra push of the lens that fades in half a second

export const makeSpeed = () => ({ shutter: 0, streak: 0, boost: 0, jolt: 0, on: false });
export function stepSpeed(s, speed, boosting, braking, dt) {
  const t = look(speed), rate = braking ? 9 : 5; // the picture clears quickly under braking
  if (boosting && !s.on) s.jolt = 1; s.on = boosting;
  s.jolt = damp(s.jolt, 0, 5, dt); s.boost = damp(s.boost, boosting ? 1 : 0, boosting ? 9 : 3.2, dt);
  s.shutter = damp(s.shutter, t.shutter * (braking ? 0.7 : 1), rate, dt);
  s.streak = damp(s.streak, t.streak * (braking ? 0.5 : 1), rate, dt);
  return s;
}
/** The streak to draw, nitrous included */
export const streak = (s) => s.streak + NITROUS.streak * s.boost * (1 + 0.5 * s.jolt);
export const lens = (s, speed) => look(speed).fov + NITROUS.fov * s.boost + NITROUS.jolt * s.jolt;
