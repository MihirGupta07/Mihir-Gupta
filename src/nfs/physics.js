// Arcade car. Fixed-step and renderer-free. Forward is (sin yaw, cos yaw); positive steer = left.
import './dressing.js'; // puts the heavy street props among the solids
import { STOCK } from './garage.js';
import { ground, walls, solidsNear, land, roadsNear, nearestEdge, roads, HALF, WATER_Y } from './city.js';

export const CFG = {
  top: 67, // m/s, 241 km/h
  accel: 6.1, brake: 17, coast: 1.1, reverse: 13,
  nitroTop: 82, nitroAccel: 9, nitroTime: 3.6, nitroRefill: 13, // seconds, full to empty and back
  wheelbase: 2.7, steer: 0.56, latG: 16, latGSlide: 23,
  grip: 8.5,
  drift: { angle: 0.75, hand: 1.05, slow: 0.15, turn: 4, settle: 1.5, catch: 4.2, most: 3, tyre: 17.5, regrip: 34, cost: 0.4, from: 9, hold: 0.13 }, // see stepCar. Angles in radians, tyre and regrip in m/s²
  offroadTop: 26,
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function makeCar({ x, z, yaw }, spec = STOCK) {
  return {
    spec, x, z, yaw, y: ground(x, z, 50).y, vx: 0, vz: 0, vy: 0, yawRate: 0, steer: 0,
    vf: 0, vr: 0, ax: 0, gear: 1, rpm: 0.15, shift: 0, nitro: 1, boosting: false, slide: 0, slip: 0,
    pitch: 0, roll: 0, grounded: true, road: null, braking: false, hand: false,
    hit: 0, stuck: 0, landed: 0, wheel: 0, spool: 0, under: null, // spool: how far the turbos have come up, 0 to 1. under: height of the ground at each wheel
  };
}

// Knock the car off a surface with outward normal n; returns closing speed.
export function bounce(c, nx, nz, depth, px, pz, e = 0.25) {
  c.x += nx * depth; c.z += nz * depth;
  const vn = c.vx * nx + c.vz * nz;
  if (vn >= 0) return 0;
  c.vx -= (1 + e) * vn * nx; c.vz -= (1 + e) * vn * nz;
  const rub = 1 - Math.min(0.12, -vn * 0.012);
  c.vx *= rub; c.vz *= rub;
  // glancing hits turn the nose along the wall
  c.yawRate += clamp((pz * nx - px * nz) * -vn * 0.045, -1.6, 1.6);
  c.hit = Math.max(c.hit, -vn);
  return -vn;
}

export const CIRCLES = [-1.45, 0, 1.45]; // collision circles along the body
const RADIUS = 0.98;
export const halfWidth = (c) => RADIUS + (c.spec?.wide ?? 0);

// One circle of the car against an upright box
export function hitBox(c, b, ox, oz) {
  const px = c.x + ox - b.x, pz = c.z + oz - b.z, bc = Math.cos(b.yaw), bs = Math.sin(b.yaw);
  const lx = px * bc - pz * bs, lz = px * bs + pz * bc, hw = b.w / 2, hd = b.d / 2;
  let nx = lx - clamp(lx, -hw, hw), nz = lz - clamp(lz, -hd, hd), d = Math.hypot(nx, nz); const R = halfWidth(c);
  if (d >= R) return;
  if (d > 1e-6) { nx /= d; nz /= d; } else if (hw - Math.abs(lx) < hd - Math.abs(lz)) { nx = Math.sign(lx) || 1; nz = 0; d = -(hw - Math.abs(lx)); } else { nx = 0; nz = Math.sign(lz) || 1; d = -(hd - Math.abs(lz)); }
  bounce(c, nx * bc + nz * bs, -nx * bs + nz * bc, R - d, ox, oz);
}

export function stepCar(c, input, dt) {
  if (!(dt > 0)) return; // the first frame of a new canvas has no elapsed time
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
  let vf = c.vx * sin + c.vz * cos, vr = -c.vx * cos + c.vz * sin;
  const speed = Math.hypot(vf, vr), before = vf, was = Math.atan2(vr, vf); // was: angle between the nose and where the car is going, positive in a left-hand drift
  const off = c.grounded && !c.paved, M = c.spec;

  // engine, brakes, nitrous
  const gas = clamp(input.gas, 0, 1), brk = clamp(input.brake, 0, 1);
  c.boosting = input.nitro && c.nitro > 0 && gas > 0 && vf > 3;
  c.nitro = clamp(c.nitro + (c.boosting ? -dt / CFG.nitroTime : dt / CFG.nitroRefill), 0, 1);
  if (c.boosting && c.nitro <= 0) input.nitro = false; // must be pressed again once empty
  c.braking = brk > 0 && vf > 0.5;
  c.hand = !!input.hand;
  if (M.turbo) { const on = c.shift > 0 ? 0.5 : gas * clamp((c.rpm - 0.2) / 0.3, 0.1, 1); c.spool += (on - c.spool) * (1 - Math.exp(-dt / (on > c.spool ? M.lag : 0.2))); }
  if (c.grounded) {
    const top = off ? CFG.offroadTop * M.dirt : (c.boosting ? CFG.nitroTop : CFG.top) * M.top;
    if (gas && vf > -0.5) {
      const torque = M.pull * (1 + M.band * (c.rpm - 0.6)) * (1 - M.turbo * (1 - c.spool)) * (1 + (M.launch - 1) * Math.exp(-Math.abs(vf) / 9)); // each of these is 1 in the M3
      const pull = (CFG.accel * torque + (c.boosting ? CFG.nitroAccel : 0)) * (1 - (vf / top) ** 3);
      vf += (pull < 0 ? Math.max(pull, off ? -9 : -4) : pull * (c.shift > 0 ? 0.25 : 1)) * gas * dt;
    } else if (gas) vf += CFG.brake * M.stop * dt;
    if (brk) vf = vf > 0.5 ? Math.max(0, vf - CFG.brake * M.stop * brk * dt) : vf > -CFG.reverse ? vf - 6 * brk * dt : vf;
    const drag = (gas || brk ? 0 : (CFG.coast + vf * vf * 0.0007) / M.heavy) + (c.hand ? 4.5 : 0) + (off ? 1.5 : 0);
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), drag * dt);
  }

  // steering: less lock with speed, and the turn rate can never ask for more grip than there is
  const rate = (Math.abs(input.steer) > 0.01 ? 4.2 : 7) * M.agile;
  c.steer += clamp(input.steer - c.steer, -rate * dt, rate * dt);
  const lock = CFG.steer / (1 + (Math.abs(vf) / 26) ** 1.4);
  // the handbrake breaks the back loose; after that the gas alone keeps it loose, until the nose is back in line
  if (c.hit > 5) c.slide = Math.min(c.slide, 0.3); // and hitting something solid ends it. Lamp posts and bins that give way count as 5 at most
  const D = CFG.drift, sliding = (c.hand && speed > 6) || (c.slide > 0.4 && gas && speed > D.from && c.slip > D.hold) ? 1 : 0;
  // some cars let their tail out a little in a bend, on the gas or on letting go of it. Less than the 0.4 above, so it never turns into a drift by itself
  const wag = off ? 0 : Math.min(0.38, Math.abs(c.steer) * (M.loose * gas * (M.turbo ? c.spool : 1) * clamp((speed - 6) / 6, 0, 1) * clamp((48 - speed) / 20, 0, 1) + (gas ? 0 : M.lift * clamp((speed - 16) / 12, 0, 1))));
  c.slide += ((sliding || wag) - c.slide) * (1 - Math.exp(-(sliding ? 12 : 3.2) * dt));
  if (c.grounded) {
    const cap = ((CFG.latG + (CFG.latGSlide - CFG.latG) * c.slide) * M.grip) / Math.max(Math.abs(vf), 4);
    let want = clamp((vf * Math.tan(c.steer * lock * (1 + c.slide * 0.9))) / CFG.wheelbase, -cap, cap);
    // tyres pull sideways in proportion to the slip, up to a limit; sliding tyres have a lower one
    const hold = off ? 0.55 * M.dirt : 1, most = (D.regrip + (D.tyre - D.regrip) * c.slide) * M.grip * hold * dt, scrub = clamp(vr * (1 - Math.exp(-CFG.grip * hold * dt)), -most, most);
    // scrubbing costs speed. Next to nothing of it is lost in a light slide, more in a deep one, and never less than nothing: no slide may beat driving straight
    const deep = Math.min(1.2, Math.abs(vr) / Math.max(Math.abs(vf), 1));
    vf += Math.sign(vf) * Math.abs(scrub) * deep * (1 - D.cost * deep) * c.slide;
    vr -= scrub;
    // In a drift the steering asks for an angle, not for a turn: the nose follows the path, and closes in on that angle
    if (c.slide > 0.01 && vf > 0) {
      const now = Math.atan2(vr, vf), aim = c.steer * M.angle * ((c.hand ? D.hand : D.angle) + D.slow * clamp((20 - speed) / 12, 0, 1)) * (gas || c.hand ? 1 : 0.4);
      const pull = aim * now < 0 ? D.catch : Math.abs(aim) < Math.abs(now) ? D.settle : D.turn; // steering against it straightens fastest
      want += (clamp(wrap(was - now) / dt, -D.most, D.most) + clamp((aim - now) * pull, -D.most, D.most) - want) * c.slide;
    }
    c.yawRate += (want - c.yawRate) * (1 - Math.exp(-(10 - 2 * c.slide) * M.agile * dt));
  } else c.yawRate *= Math.exp(-0.6 * dt);

  c.yaw += c.yawRate * dt;
  const s2 = Math.sin(c.yaw), c2 = Math.cos(c.yaw);
  // velocity stays put while the body turns under it: that difference is the slip
  c.vx = vf * sin - vr * cos; c.vz = vf * cos + vr * sin;
  c.x += c.vx * dt; c.z += c.vz * dt;

  // things to hit
  c.hit = Math.max(0, c.hit - 60 * dt);
  for (const o of CIRCLES) {
    const ox = s2 * o, oz = c2 * o;
    walls(c.x + ox, c.z + oz, c.y, halfWidth(c), (nx, nz, d) => bounce(c, nx, nz, d, ox, oz, 0.12));
    for (const b of solidsNear(c.x + ox, c.z + oz)) {
      if (c.y > b.y + b.h || c.y + 1.4 < b.y) continue; // over it, or under it
      hitBox(c, b, ox, oz);
    }
  }
  for (const [axis, v] of [['x', 'vx'], ['z', 'vz']]) if (Math.abs(c[axis]) > HALF) { c[axis] = Math.sign(c[axis]) * HALF; c[v] = 0; }

  // wheels on the ground
  const h = [];
  let paved = false, road = null;
  for (const [f, r] of [[1.35, 0.8], [1.35, -0.8], [-1.35, 0.8], [-1.35, -0.8]]) {
    const q = ground(c.x + s2 * f - c2 * r, c.z + c2 * f + s2 * r, c.y);
    h.push(q.y); paved ||= q.paved; road ||= q.road;
  }
  c.under = h;
  const gy = (h[0] + h[1] + h[2] + h[3]) / 4;
  c.vy -= 24 * dt;
  const ny = c.y + c.vy * dt;
  c.landed = Math.max(0, c.landed - dt * 20);
  if (ny <= gy + (c.grounded ? 0.035 : 0)) {
    if (!c.grounded) c.landed = Math.min(12, -c.vy);
    c.vy = clamp((gy - c.y) / dt, -14, 14) * 0.5 + (c.grounded ? c.vy * 0.5 : 0);
    c.y = gy; c.grounded = true; c.paved = paved; c.road = road;
    const k = 1 - Math.exp(-14 * dt);
    c.pitch += (Math.atan2(h[2] + h[3] - h[0] - h[1], 5.4) - c.pitch) * k;
    c.roll += (Math.atan2(h[1] + h[3] - h[0] - h[2], 3.2) - c.roll) * k;
  } else { c.y = ny; c.grounded = false; }

  c.vf = c.vx * s2 + c.vz * c2; c.vr = -c.vx * c2 + c.vz * s2;
  c.slip = Math.abs(c.vf) > 4 ? Math.abs(Math.atan2(c.vr, Math.abs(c.vf))) : 0;
  c.ax += ((c.vf - before) / dt - c.ax) * (1 - Math.exp(-9 * dt));
  c.wheel += c.vf * dt / 0.34;

  // gearbox (feel and sound only)
  c.shift = Math.max(0, c.shift - dt);
  const v = Math.abs(c.vf), G = M.gears, last = G.length; // gear 1 is G[1]; the last one never runs out
  if (c.vf < -0.5) c.gear = 0;
  else if (c.gear < 1) c.gear = 1;
  else if (c.gear < last && v > G[c.gear] * M.top) { c.gear++; c.shift = M.shift; }
  else if (c.gear > 1 && v < G[c.gear - 1] * M.top * 0.82) c.gear--;
  const hi = c.gear === 0 ? CFG.reverse : (c.gear === last ? CFG.nitroTop : G[c.gear]) * M.top;
  const rev = clamp(0.14 + 0.84 * (v / hi) ** 0.9 + (gas && v < 3 ? 0.35 : 0), 0.14, 1);
  c.rpm += (rev - c.rpm) * (1 - Math.exp(-13 * dt));

  c.stuck = gas + brk > 0 && speed < 0.8 ? c.stuck + dt : 0;
}

/** How far the front wheels are turned, for the eye: in a drift they point down the road, not where the nose does */
export const wheelTurn = (c) => (c.steer * 0.48 * (1 - 0.6 * c.slide)) / (1 + Math.abs(c.vf) / 40) - Math.sign(c.vr) * Math.min(c.slip, 0.7) * 0.9 * c.slide;

export const inWater = (c) => c.y < WATER_Y - 0.2 && land(c.x, c.z) < WATER_Y;

// Back onto the nearest road, in the right-hand lane, facing the way the car was pointing.
export function resetCar(c) {
  const { edge, i } = nearestEdge(c.x, c.z), r = roads[edge.road], p = r.samples[i];
  const q = Math.sin(c.yaw) * p.tx + Math.cos(c.yaw) * p.tz >= 0 ? 1 : -1, off = r.hw * 0.45;
  const nitro = c.nitro;
  Object.assign(c, makeCar({ x: p.x - p.tz * q * off, z: p.z + p.tx * q * off, yaw: Math.atan2(p.tx * q, p.tz * q) }, c.spec), { nitro });
  c.y = p.y;
}
export const roadName = (c) => c.road?.name ?? roadsNear(c.x, c.z)[0]?.road.name ?? '';
