// The springs, for the eye: each wheel follows the ground under it while the body moves above them. physics.js neither knows nor needs any of it. Runs in Node.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const AT = [[0.8, 1.35], [-0.8, 1.35], [0.8, -1.35], [-0.8, -1.35]]; // the wheels: front left, front right, rear left, rear right, as in the car files. Across (+ is left) and along
const UNDER = [1, 0, 3, 2]; // where c.under has them
export const UP = 0.07, DOWN = 0.1; // how far a wheel can go into its arch, and hang out of it
/** Small bumps in a surface, in metres: a few millimetres on a road, a few centimetres on grass */
const bumps = (x, z, paved) => (Math.sin(x * 2.3 + z * 1.1) + Math.sin(z * 2.9 - x * 0.7) + Math.sin(x * 5.3 + z * 6.1) * 0.5) * (paved ? 0.0018 : 0.014);

/** heave, pitch and roll: of the body, on top of where physics.js puts it. wheels: how far each is from its place on the body */
export const makeRide = (car = null) => ({ car, y: 0, vy: 0, vp: 0, vr: 0, from: null, heave: 0, pitch: 0, roll: 0, wheels: [0, 0, 0, 0] });

export function stepRide(s, c, dt, calm = false) {
  const { soft } = c.spec, w = 14 / Math.sqrt(soft), damp = 0.9 * w; // about two bounces a second, gone after one
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), k = calm || !c.grounded ? 0 : Math.min(1, Math.hypot(c.vx, c.vz) / 8);
  const under = AT.map(([x, z], i) => c.under[UNDER[i]] + (k && k * bumps(c.x + x * cos + z * sin, c.z - x * sin + z * cos, c.paved)));
  const floor = c.grounded ? (under[0] + under[1] + under[2] + under[3]) / 4 : c.y;
  if (s.from === null || Math.abs(floor - s.from) > 1) { s.y = s.from = floor; s.vy = 0; } // put back on the road
  s.vy += (w * w * (floor - s.y) + damp * ((floor - s.from) / dt - s.vy)) * dt; s.y += s.vy * dt; s.from = floor;
  const off = clamp(s.y - c.y, -UP, 0.05); if (off !== s.y - c.y) { s.y = c.y + off; s.vy = (c.vy || 0); } // down on its stops
  s.heave = off;
  // it squats, dives and leans with the forces on it
  const nose = -clamp(c.ax * 0.0026 * soft, -0.045, 0.04), lean = clamp(c.yawRate * c.vf * 0.0042 * soft, -0.075, 0.075);
  s.vp += (w * w * (nose - s.pitch) - 1.3 * w * s.vp) * dt; s.pitch += s.vp * dt;
  s.vr += (w * w * (lean - s.roll) - 1.3 * w * s.vr) * dt; s.roll += s.vr * dt;
  const P = Math.tan(c.pitch + s.pitch), R = Math.tan(c.roll + s.roll), ease = 1 - Math.exp(-35 * dt);
  AT.forEach(([x, z], i) => { s.wheels[i] += (clamp(under[i] - (c.y + s.heave + R * x - P * z), -DOWN, UP) - s.wheels[i]) * ease; });
}
