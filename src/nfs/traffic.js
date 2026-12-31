// Lightweight traffic: each vehicle follows a lane on the road graph and minds what is ahead of it.
import { adj, edges, roads, pointOnEdge, signals, greenNS, amber, nearestEdge, rng, solidsNear } from './city.js';
import { bounce, CIRCLES } from './physics.js';

const LIMIT = { highway: 24, avenue: 14, street: 11 };
const R = rng(77);
const pick = (a) => a[Math.floor(R() * a.length)];
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const signalSet = new Set(signals);
const open = edges.filter((e) => roads[e.road].kind !== 'alley');
export const KINDS = ['sedan', 'van', 'taxi', 'hatch'];

const lane = (v) => { const r = roads[v.e.road]; return r.hw * (r.kind === 'highway' ? (v.outer ? 0.76 : 0.45) : r.kind === 'avenue' ? 0.6 : 0.46); };
function lanePoint(v, d) {
  const p = pointOnEdge(v.e, v.from, Math.min(d, v.e.len)), o = lane(v);
  return { x: p.x - p.tz * o, z: p.z + p.tx * o, y: p.y, tx: p.tx, tz: p.tz };
}
function place(v, all, car) {
  for (let i = 0; i < 40; i++) {
    v.e = pick(open); v.from = R() < 0.5 ? v.e.a : v.e.b; v.d = R() * v.e.len * 0.7; v.outer = R() < 0.5;
    const p = lanePoint(v, v.d), away = Math.hypot(p.x - car.x, p.z - car.z);
    if (away < 130 || away > 420 || all.some((o) => o !== v && Math.hypot(o.x - p.x, o.z - p.z) < 22)) continue;
    Object.assign(v, { x: p.x, z: p.z, y: p.y, yaw: Math.atan2(p.tx, p.tz) });
    break;
  }
  Object.assign(v, { v: 8, knock: 0, vx: 0, vz: 0, spin: 0, wait: 0 });
}
export function makeTraffic(count, car) {
  const all = [];
  for (let i = 0; i < count; i++) {
    const v = { kind: KINDS[i % KINDS.length], tint: R(), x: 9999, z: 9999, y: 0, yaw: 0 };
    place(v, all, car); all.push(v);
  }
  return all;
}
function nextEdge(v) {
  const node = v.from === v.e.a ? v.e.b : v.e.a, here = roads[v.e.road].kind;
  let opts = adj[node].filter((e) => e !== v.e && roads[e.road].kind !== 'alley');
  const stay = opts.filter((e) => roads[e.road].kind === 'highway');
  if (here === 'highway' && stay.length && R() < 0.75) opts = stay;
  v.e = opts.length ? pick(opts) : v.e; v.from = node; v.d = 0;
}

export function stepTraffic(all, car, time, dt) {
  if (!(dt > 0)) return;
  for (const v of all) {
    const away = Math.hypot(v.x - car.x, v.z - car.z);
    if (away > 460) { place(v, all, car); continue; }
    if (v.knock > 0) { // shunted: slide, then rejoin the nearest lane
      v.knock -= dt;
      const f = Math.exp(-1.7 * dt); v.vx *= f; v.vz *= f; v.spin *= Math.exp(-2 * dt);
      const nx = v.x + v.vx * dt, nz = v.z + v.vz * dt;
      const blocked = solidsNear(nx, nz).some((b) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), px = nx - b.x, pz = nz - b.z; return Math.abs(px * c - pz * s) < b.w / 2 + 1 && Math.abs(px * s + pz * c) < b.d / 2 + 1; });
      if (blocked) { v.vx *= -0.3; v.vz *= -0.3; } else { v.x = nx; v.z = nz; }
      v.yaw += v.spin * dt;
      if (v.knock <= 0) { const q = nearestEdge(v.x, v.z); if (roads[q.edge.road].kind === 'alley') place(v, all, car); else { v.e = q.edge; const p = pointOnEdge(q.edge, q.edge.a, q.d), f0 = Math.sin(v.yaw) * p.tx + Math.cos(v.yaw) * p.tz >= 0; v.from = f0 ? q.edge.a : q.edge.b; v.d = f0 ? q.d : q.edge.len - q.d; v.v = 0; } }
    } else {
      const road = roads[v.e.road], left = v.e.len - v.d, node = v.from === v.e.a ? v.e.b : v.e.a;
      let want = LIMIT[road.kind];
      if (road.kind !== 'highway' && left < 24) want = Math.min(want, 7);
      if (signalSet.has(node) && left < 34 && left > 9) { // red or amber: stop short of the junction
        const p = pointOnEdge(v.e, v.from, v.d), ns = Math.abs(p.tz) > Math.abs(p.tx);
        if (greenNS(time) !== ns || amber(time)) want = Math.min(want, Math.max(0, (left - 13) * 0.7));
      }
      const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
      let blocked = false;
      const mind = (x, z, y, half) => {
        const dx = x - v.x, dz = z - v.z, f = dx * s + dz * c, l = Math.abs(-dx * c + dz * s);
        if (f > 0 && f < 9 + v.v * 1.1 && l < half && Math.abs(y - v.y) < 3) { want = Math.min(want, Math.max(0, (f - 7) * 0.8)); blocked = true; }
      };
      mind(car.x, car.z, car.y, 2.1);
      if (v.wait < 6) for (const o of all) if (o !== v) mind(o.x, o.z, o.y, 1.9);
      v.wait = blocked && v.v < 0.6 ? v.wait + dt : v.v > 5 ? 0 : v.wait; // give up waiting rather than gridlock
      v.v += Math.max(-13 * dt, Math.min(4.5 * dt, want - v.v));
      const aim = lanePoint(v, v.d + 6 + v.v * 0.25), turn = angle(Math.atan2(aim.x - v.x, aim.z - v.z) - v.yaw);
      v.yaw += Math.max(-1.9 * dt, Math.min(1.9 * dt, turn * 5 * dt)) * Math.min(1, v.v / 3);
      v.turn = turn;
      v.x += Math.sin(v.yaw) * v.v * dt; v.z += Math.cos(v.yaw) * v.v * dt;
      const at = lanePoint(v, v.d);
      v.y += (at.y - v.y) * Math.min(1, 10 * dt);
      const lead = (at.x - v.x) * at.tx + (at.z - v.z) * at.tz; // keep the lane marker level with the car
      v.d += Math.max(0, v.v - lead * 2) * dt;
      if (v.d >= v.e.len) nextEdge(v);
      if (Math.hypot(at.x - v.x, at.z - v.z) > 30 && away > 120) place(v, all, car);
    }
    if (away < 6 && Math.abs(v.y - car.y) < 2) hitCar(v, car);
  }
}
function hitCar(v, car) {
  for (const a of CIRCLES) for (const b of [-1.25, 1.25]) {
    const ox = Math.sin(car.yaw) * a, oz = Math.cos(car.yaw) * a;
    const dx = car.x + ox - v.x - Math.sin(v.yaw) * b, dz = car.z + oz - v.z - Math.cos(v.yaw) * b, d = Math.hypot(dx, dz) || 1;
    if (d >= 2) continue;
    const nx = dx / d, nz = dz / d;
    const wx = v.knock > 0 ? v.vx : Math.sin(v.yaw) * v.v, wz = v.knock > 0 ? v.vz : Math.cos(v.yaw) * v.v;
    const close = (wx - car.vx) * nx + (wz - car.vz) * nz;
    if (close > 0) { // share the momentum; the player keeps more of theirs, it is their game
      v.vx = wx - nx * close * 0.85; v.vz = wz - nz * close * 0.85;
      if (close > 1.5) { v.knock = 2.8; v.spin += (Math.cos(v.yaw) * b * nx - Math.sin(v.yaw) * b * nz) * -close * 0.09; }
      const kx = car.vx, kz = car.vz;
      bounce(car, nx, nz, 0, ox, oz, 0);
      car.vx = kx + nx * close * 0.35; car.vz = kz + nz * close * 0.35;
      car.hit = Math.max(car.hit, close * 0.8);
    }
    car.x += nx * (2 - d) * 0.5; car.z += nz * (2 - d) * 0.5; v.x -= nx * (2 - d) * 0.5; v.z -= nz * (2 - d) * 0.5;
  }
}
