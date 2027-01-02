// Traffic: each vehicle follows a lane on the road graph, minds what is ahead, gives way at junctions and gets round what is stuck.
// Close to you it is steered every step. Further off it thinks less often and runs along its lane as if on rails.
import { adj, edges, roads, pointOnEdge, signals, greenNS, amber, nearestEdge, rng, solidsNear, canEnter, districtAt, kerbside, PARK } from './city.js';
import { bounce, CIRCLES, halfWidth } from './physics.js';
import { crossings, afoot } from './life.js';
import { FLEET } from './scene/vehicles.js';

const LIMIT = { highway: 24, boulevard: 15, avenue: 14, street: 11, industrial: 12, ramp: 12, residential: 9 };
const RANK = { highway: 4, boulevard: 3, avenue: 3, street: 2, industrial: 2, residential: 1, ramp: 0 }; // who has priority where roads meet; a ring beats everything
// What drives where; more entries, more likely
const MIX = Object.fromEntries(Object.entries({
  downtown: 'sedan sedan classic midsize midsize wagon taxi taxi taxi van stepvan bus truck police', camden: 'sedan sedan classic midsize midsize wagon pickup van stepvan bus taxi police ambulance', rosewood: 'sedan midsize classic wagon wagon pickup pickup stepvan',
  industrial: 'truck truck tipper flatbed flatbed van van pickup classic stepvan', highway: 'sedan sedan midsize midsize classic wagon pickup pickup van truck truck tipper flatbed bus police ambulance',
}).map(([k, v]) => [k, v.split(' ')]));
export const NEAR = 45, FAR = 180, GONE = 340;
const R = rng(77);
const pick = (a) => a[Math.floor(R() * a.length)], clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const signalSet = new Set(signals), barriers = new Map();
for (const c of crossings) barriers.set(c.edge, [...(barriers.get(c.edge) ?? []), c]);
const parked = new Set(edges.filter(kerbside));
const open = edges.filter((e) => roads[e.road].kind !== 'alley'), fast = open.filter((e) => roads[e.road].kind === 'highway');
const rank = (e) => (roads[e.road].ring ? 9 : RANK[roads[e.road].kind]), ahead = (v) => (v.from === v.e.a ? v.e.b : v.e.a);

// Lanes: [inner, outer] on the big roads, as a share of the half width; one each way on the rest
const LANES = { highway: [0.45, 0.76], boulevard: [0.33, 0.73], avenue: [0.25, 0.72] }, twoLanes = (e) => LANES[roads[e.road].kind] && !parked.has(e);
const usable = (e) => roads[e.road].hw - (parked.has(e) ? PARK : 0);
/** metres to the right of the centre line that a vehicle { W, outer } keeps to on edge e */
export const lane = (v, e) => { const r = roads[e.road], l = LANES[r.kind]; if (r.ring) return 0.8; return l ? r.hw * l[v.outer && twoLanes(e) ? 1 : 0] : Math.min(r.hw * 0.46, usable(e) - v.W / 2 - 0.25); };
function lanePoint(v, d) {
  const over = d - v.e.len;
  if (over > 0 && v.next) { // looking round the corner
    const p = pointOnEdge(v.next, ahead(v), Math.min(over, v.next.len)), o = lane(v, v.next); return { x: p.x - p.tz * o, z: p.z + p.tx * o, y: p.y, tx: p.tx, tz: p.tz };
  }
  const p = pointOnEdge(v.e, v.from, Math.min(d, v.e.len));
  return { x: p.x - p.tz * v.off, z: p.z + p.tx * v.off, y: p.y, tx: p.tx, tz: p.tz };
}
function choose(v) { // the road after this one, and which way that turns
  const node = ahead(v), here = roads[v.e.road].kind;
  let opts = adj[node].filter((e) => e !== v.e && roads[e.road].kind !== 'alley' && canEnter(e, node));
  const stay = opts.filter((e) => roads[e.road].kind === 'highway'), roomy = opts.filter((e) => roads[e.road].kind !== 'residential');
  if (here === 'highway' && stay.length && R() < 0.75) opts = stay; else if (v.L > 5.2 && roomy.length) opts = roomy;
  v.next = opts.length ? pick(opts) : v.e;
  const p = pointOnEdge(v.e, v.from, v.e.len), q = pointOnEdge(v.next, node, Math.min(12, v.next.len));
  v.turning = opts.length ? angle(Math.atan2(q.tx, q.tz) - Math.atan2(p.tx, p.tz)) : Math.PI; // + is left
}
function enter(v) { const node = ahead(v), over = v.d - v.e.len; v.e = v.next; v.from = node; v.d = Math.max(0, over); choose(v); }
function place(v, all, car, fresh) { // fresh: the player has only just arrived, so nobody can see it appear
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  for (let i = 0; i < 60; i++) {
    v.e = pick(R() < 0.15 ? fast : open); v.from = R() < 0.5 && canEnter(v.e, v.e.b) ? v.e.b : v.e.a; v.d = R() * v.e.len * 0.7; v.outer = R() < 0.5; v.next = null; v.off = lane({ outer: v.outer, W: 1.8 }, v.e);
    const p = lanePoint(v, v.d), dx = p.x - car.x, dz = p.z - car.z, away = Math.hypot(dx, dz);
    if (away < (fresh ? 30 : dx * fx + dz * fz > away * 0.4 ? 200 : 100) || away > (i < 40 ? 250 : GONE - 20) || all.some((o) => o !== v && Math.hypot(o.x - p.x, o.z - p.z) < 26)) continue; // never popping up in front of you
    Object.assign(v, { x: p.x, z: p.z, y: p.y, yaw: Math.atan2(p.tx, p.tz) });
    break;
  }
  const r = roads[v.e.road].kind; v.kind = pick(MIX[r === 'highway' ? 'highway' : districtAt(v.x, v.z)]);
  if (FLEET[v.kind].L > 5.2 && r === 'residential') v.kind = 'midsize';
  const { L, W, mass, go } = FLEET[v.kind];
  Object.assign(v, { L, W, mass, go, tint: R(), pace: (mass > 2.5 ? 0.82 : 0.9) + R() * 0.2, v: 8, want: 8, knock: 0, daze: 0, vx: 0, vz: 0, spin: 0, wait: 0, think: R() * 0.3, idle: 0, dodge: 0, avoid: null, block: null, blink: 0, stop: false, change: 0, horn: 0 });
  choose(v);
}
export function makeTraffic(count, car) {
  const all = [];
  for (let i = 0; i < count; i++) { const v = { id: i, x: 9999, z: 9999, y: 0, yaw: 0 }; place(v, all, car, true); all.push(v); }
  all.x = car.x; all.z = car.z; return all;
}

// Who goes first. Returns true if v has to hold back at the junction it is coming to.
function giveWay(v, node, left, all, car, lights) {
  const mine = rank(v.e), eta = left / Math.max(v.v, 4), straight = Math.abs(v.turning) < 0.5;
  for (const o of all) {
    if (o === v || o.knock > 0 || (o.e === v.e && o.from === v.from)) continue;
    if (o.from === node && o.d < 7 + o.L / 2 && o.e !== v.next && !lights) { if (o.v > 0.5) return true; continue; } // still crossing
    if (ahead(o) !== node) continue;
    const lo = o.e.len - o.d; if (lo > 60) continue;
    const facing = Math.cos(o.yaw - v.yaw) < -0.7, across = Math.abs(o.turning) < 0.5;
    if (facing && straight && across) continue; // passing each other
    if (lights) { if (!(v.turning > 0.5 && facing && o.turning < 0.5 && o.v > 2)) continue; if (lo / o.v < 3.4) return true; continue; } // turning left across the oncoming lane
    const theirs = rank(o.e), when = lo / Math.max(o.v, 4);
    if (theirs < mine || when > 3.6) continue;
    if (theirs > mine ? o.v > 1.5 || o.id < v.id : when < eta - 0.15 || (Math.abs(when - eta) <= 0.15 && o.id < v.id)) return true;
  }
  const n = pointOnEdge(v.e, node, 0), dx = n.x - car.x, dz = n.z - car.z, far = Math.hypot(dx, dz), pace = Math.hypot(car.vx, car.vz); // you
  if (Math.abs(n.y - car.y) > 4 || pace < 3) return false;
  return far < 9 ? Math.cos(car.yaw - v.yaw) < 0.8 : (dx * car.vx + dz * car.vz) / (far * pace) > 0.8 && far / pace < 2.4 && Math.cos(car.yaw - v.yaw) < 0.6 && !(facingOnly(car, v) && straight);
}
const facingOnly = (car, v) => Math.cos(car.yaw - v.yaw) < -0.8;

// Decides how fast to go (v.want) and where in the road to be (v.dodge). Called a few times a second.
function decide(v, all, car, time, dt) {
  const road = roads[v.e.road], left = v.e.len - v.d, node = ahead(v), s = Math.sin(v.yaw), c = Math.cos(v.yaw), turn = Math.abs(v.turning);
  let want = LIMIT[road.kind] * v.pace, hold = Infinity; // hold: metres to where it must stop
  const here = lanePoint(v, v.d), on = lanePoint(v, v.d + 14 + v.v * 0.6), bend = Math.abs(angle(Math.atan2(on.tx, on.tz) - Math.atan2(here.tx, here.tz)));
  if (bend > 0.12 && left > 14 + v.v * 0.6) want = Math.min(want, Math.sqrt((4.6 * (14 + v.v * 0.6)) / bend)); // slow into bends
  if (turn > 0.45) want = Math.min(want, Math.sqrt((v.mass > 2.5 ? 20 : 36) + 5 * Math.max(0, left - 6)));
  v.blink = left < 42 && turn > 0.5 && turn < 2.8 ? Math.sign(v.turning) : 0;

  const lights = signalSet.has(node), patient = v.wait < 7;
  if (left > 8 && left < 50) {
    if (lights) {
      const ns = Math.abs(here.tz) > Math.abs(here.tx), line = left - 12.5;
      if (greenNS(time) !== ns || (amber(time) && line > (v.v * v.v) / 11)) { hold = line; v.wait = 0; }
      else if (patient && left < 24 && turn > 0.45 && giveWay(v, node, left, all, car, true)) hold = left - 9;
    } else if (adj[node].length > 2 && patient && left < 36 && giveWay(v, node, left, all, car, false)) hold = left - 10 - road.hw * 0.2;
  }
  if (patient && left > 8 && left < 40 && adj[node].length > 2 && all.some((o) => o !== v && o.e === v.next && o.from === node && o.d < 9 + o.L / 2 + v.L * 0.6 && o.v < 2)) hold = Math.min(hold, left - 11); // no room on the far side: don't block the junction
  for (const q of barriers.get(v.e) ?? []) if (q.shut) { const d = (v.from === v.e.a ? q.d : v.e.len - q.d) - v.d - 8 - v.L / 2; if (d > -2 && d < 70) hold = Math.min(hold, d); } // a train
  if (hold < Infinity) want = Math.min(want, hold < 0.4 ? 0 : Math.sqrt(7 * hold));

  let block = null, gapTo = Infinity;
  const reach = 12 + v.v * 2.3, mind = (o, long, wide, speed, yaw) => {
    if (Math.abs(o.y - v.y) > 3) return;
    const dx = o.x - v.x, dz = o.z - v.z, lat = -dx * c + dz * s, same = o.e === v.e && o.from === v.from; // lat: + is to the right
    const f = same && Math.hypot(dx, dz) > 16 ? o.d - v.d : dx * s + dz * c, l = // along the lane, but by eye when close
       Math.abs(same ? o.off - v.off : lat), along = Math.cos(yaw - v.yaw), side = Math.abs(Math.sin(yaw - v.yaw)), hl = Math.abs(along) * long + side * wide, hw = side * long + Math.abs(along) * wide; if (o !== car && ((o.block === v && v.id < o.id && (!same || v.wait > 4)) || (v.wait > (along < 0.5 ? 9 : 18) && v.wait > o.wait))) return; // each waiting for the other, or it has gone on long enough: whoever has waited longest goes
    if (f <= 0 || f > reach || l > v.W / 2 + hw + (along < -0.5 ? 0 : 0.35) || (along < -0.5 && f > 14 && l > 0.8)) return;
    const gap = f - v.L / 2 - hl; if (gap < -1.5) return; // already on top of each other: waiting will not help
    if (o === v.avoid) { want = Math.min(want, 3.5); return; }
    want = Math.min(want, Math.max(0, Math.max(0, speed * along) + (gap - (speed < 0.6 && o.knock === undefined ? 5 : 2.4) - v.v * 0.75) * 0.75));
    if (gap < gapTo) { gapTo = gap; block = o; block.seen = speed; }
  };
  const pace = Math.hypot(car.vx, car.vz);
  mind(car, 2.2, 0.92, pace, car.yaw);
  for (const o of all) if (o !== v && Math.abs(o.x - v.x) < reach && Math.abs(o.z - v.z) < reach) mind(o, o.L / 2, o.W / 2, o.knock > 0 ? 0 : o.v, o.yaw);
  for (const o of afoot) if (Math.abs(o.x - v.x) < reach && Math.abs(o.z - v.z) < reach) mind(o, 0.5, 0.9, 0, o.yaw); // people crossing

  // Room to one side? No one in it for as far as it takes, and it is still our side of any barrier
  const room = (to) => {
    const o = lane(v, v.e) + to; if (o > usable(v.e) - v.W / 2 - 0.3 || (road.median ? o < v.W / 2 + road.median + 0.4 : o < -road.hw * 0.5)) return false;
    return !all.some((q) => { if (q === v || q === v.avoid || q === block || Math.abs(q.y - v.y) > 3) return false; const dx = q.x - v.x, dz = q.z - v.z, f = dx * s + dz * c, l = -dx * c + dz * s, on = Math.cos(q.yaw - v.yaw) < 0; return f > -14 && f < (on ? 55 : 24) && Math.abs(l - (o - v.off)) < 2.2; });
  };
  const giveUp = v.wait > 12 && block && (block === car || block.wait > 12) && (!road.median || left < 14) && canEnter(v.e, node);
  if (giveUp) { v.from = node; v.d = v.e.len - v.d; v.off = -v.off; v.avoid = block; v.dodge = v.change = v.wait = 0; choose(v); v.block = null; v.want = 3; v.stop = false; return; } // the way is shut: turn round and go back
  if (v.avoid) { const o = v.avoid, f = (o.x - v.x) * s + (o.z - v.z) * c; if (f < -v.L / 2 - 3 || Math.hypot(o.x - v.x, o.z - v.z) > 30 || (v.change -= dt) < -14) { v.avoid = null; v.dodge = 0; } } else {
    const stuck = block && block.seen < 0.8 && (block === car || block.knock > 0 || block.daze > 0), late = v.wait > (left > 22 ? 1.3 : 7);
    if (stuck && late) { const way = [-3, 2.6].find(room); if (way) { v.avoid = block; v.dodge = way; v.change = 0; } } // round whoever is stuck there
    else if (twoLanes(v.e) && !lights && left > 60 && block && v.v < LIMIT[road.kind] * v.pace - 4 && v.change <= 0 && room(lane({ outer: !v.outer, W: v.W }, v.e) - lane(v, v.e))) { v.outer = !v.outer; v.change = 7; }
    else if (twoLanes(v.e) && road.kind !== 'highway' && turn > 0.5 && turn < 2.8 && left > 25 && left < 90 && v.outer === v.turning > 0 && room(lane({ outer: !v.outer, W: v.W }, v.e) - lane(v, v.e))) v.outer = !v.outer; // into the lane it will turn from
    else { // pull over a little for a fast car behind
      const dx = car.x - v.x, dz = car.z - v.z, f = dx * s + dz * c, l = Math.abs(-dx * c + dz * s), pushing = f < -4 && f > -42 && l < 3 && Math.cos(car.yaw - v.yaw) > 0.8 && pace > v.v + 4 && Math.abs(car.y - v.y) < 3;
      v.dodge = pushing && ['avenue', 'boulevard', 'highway'].includes(road.kind) ? Math.max(0, Math.min(1.1, usable(v.e) - v.W / 2 - 0.4 - lane(v, v.e))) : 0;
    }
    v.change -= dt;
  }
  v.wait = (block || hold < 3) && v.v < 0.6 ? v.wait + dt : v.v > 4 ? 0 : v.wait; // give up waiting rather than gridlock
  if (block === car && v.wait > 2.2 && (v.horn -= dt) < 0) { v.horn = 5 + R() * 5; v.honk = true; }
  v.block = block; v.want = want; v.stop = want < v.v - 0.5 || v.v < 0.5; // brake lights
}

function move(v, dt, rails) {
  v.v = Math.max(0, v.v + clamp(v.want - v.v, -(v.want < v.v - 5 ? 11 : 6) * dt, v.go * (v.v > 12 ? 0.5 : 1) * dt));
  v.off += clamp(lane(v, v.e) + v.dodge - v.off, -1.9 * dt, 1.9 * dt);
  if (rails) {
    v.d += v.v * dt; if (v.d >= v.e.len) enter(v);
    const p = lanePoint(v, v.d), k = Math.min(1, 5 * dt); v.x += (p.x - v.x) * k + Math.sin(v.yaw) * v.v * dt * (1 - k); v.z += (p.z - v.z) * k + Math.cos(v.yaw) * v.v * dt * (1 - k); v.y += (p.y - v.y) * Math.min(1, 10 * dt);
    v.yaw += angle(Math.atan2(p.tx, p.tz) - v.yaw) * Math.min(1, 4 * dt); return 0;
  }
  const aim = lanePoint(v, v.d + (v.avoid ? 4 : 5 + v.L * 0.25) + v.v * 0.25), turn = angle(Math.atan2(aim.x - v.x, aim.z - v.z) - v.yaw);
  v.yaw += Math.max(-1.9 * dt, Math.min(1.9 * dt, turn * 5 * dt)) * Math.min(1, v.v / 3);
  v.x += Math.sin(v.yaw) * v.v * dt; v.z += Math.cos(v.yaw) * v.v * dt;
  const at = lanePoint(v, v.d);
  v.y += (at.y - v.y) * Math.min(1, 10 * dt);
  const lead = (at.x - v.x) * at.tx + (at.z - v.z) * at.tz; // keep the lane marker level with the car
  v.d += Math.max(0, v.v - lead * 2) * dt;
  if (v.d >= v.e.len) enter(v);
  return Math.hypot(at.x - v.x, at.z - v.z);
}
function slide(v, all, car, dt) { // shunted: slide, sit there for a moment, then rejoin the nearest lane
  if (v.daze > 0) { if ((v.daze -= dt) <= 0) { v.daze = 0; v.knock = 0; rejoin(v, all, car); } return; }
  v.knock -= dt;
  const f = Math.exp(-1.7 * dt); v.vx *= f; v.vz *= f; v.spin *= Math.exp(-2 * dt);
  const nx = v.x + v.vx * dt, nz = v.z + v.vz * dt;
  const blocked = solidsNear(nx, nz).some((b) => { if (b.y > v.y + 2 || b.y + b.h < v.y) return false; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), px = nx - b.x, pz = nz - b.z; return Math.abs(px * c - pz * s) < b.w / 2 + 1 && Math.abs(px * s + pz * c) < b.d / 2 + 1; });
  if (blocked) { v.vx *= -0.3; v.vz *= -0.3; } else { v.x = nx; v.z = nz; }
  v.yaw += v.spin * dt;
  for (const o of all) if (o !== v && Math.abs(o.x - v.x) < 9 && Math.abs(o.z - v.z) < 9 && Math.abs(o.y - v.y) < 2) shunt(v, o);
  if (v.knock <= 0) { v.knock = 0.01; v.daze = 1.2 + R() * 1.6; v.v = 0; v.stop = true; }
}
function rejoin(v, all, car) {
  const q = nearestEdge(v.x, v.z); if (roads[q.edge.road].kind === 'alley') return place(v, all, car);
  const p = pointOnEdge(q.edge, q.edge.a, q.d), on = !canEnter(q.edge, q.edge.b) || Math.sin(v.yaw) * p.tx + Math.cos(v.yaw) * p.tz >= 0;
  v.e = q.edge; v.from = on ? q.edge.a : q.edge.b; v.d = on ? q.d : q.edge.len - q.d; v.v = 0; v.avoid = null; v.dodge = 0; choose(v);
  const a = pointOnEdge(v.e, v.from, v.d); v.off = clamp(-(v.x - a.x) * a.tz + (v.z - a.z) * a.tx, -roads[v.e.road].hw + 1, roads[v.e.road].hw - 1);
}
const along = (v) => { const n = Math.ceil(v.L / v.W), a = v.L / 2 - v.W / 2; return Array.from({ length: n }, (_, i) => (i / (n - 1) - 0.5) * 2 * a); }; // circles down the length of it
function shunt(v, o) {
  for (const a of along(v)) for (const b of along(o)) {
    const dx = o.x + Math.sin(o.yaw) * b - v.x - Math.sin(v.yaw) * a, dz = o.z + Math.cos(o.yaw) * b - v.z - Math.cos(v.yaw) * a, d = Math.hypot(dx, dz) || 1, r = (v.W + o.W) / 2; if (d >= r) continue;
    const nx = dx / d, nz = dz / d, ox = o.knock > 0 ? o.vx : Math.sin(o.yaw) * o.v, oz = o.knock > 0 ? o.vz : Math.cos(o.yaw) * o.v, close = (v.vx - ox) * nx + (v.vz - oz) * nz, k = v.mass / (v.mass + o.mass);
    if (close > 0) { v.vx -= nx * close * (1 - k) * 1.2; v.vz -= nz * close * (1 - k) * 1.2; if (close > 2.5) { o.vx = ox + nx * close * k * 1.1; o.vz = oz + nz * close * k * 1.1; o.knock = Math.max(o.knock, 1.6); o.daze = 0; } }
    v.x -= nx * (r - d) * (1 - k); v.z -= nz * (r - d) * (1 - k); if (o.knock > 0) { o.x += nx * (r - d) * k; o.z += nz * (r - d) * k; }
  }
}

export function stepTraffic(all, car, time, dt) {
  if (!(dt > 0)) return;
  const jumped = Math.hypot(car.x - all.x, car.z - all.z) > 40; all.x = car.x; all.z = car.z; // fast travel: fill the streets where you land
  for (const v of all) {
    const away = Math.hypot(v.x - car.x, v.z - car.z);
    if (away > GONE) { place(v, all, car, jumped); continue; }
    if (v.knock > 0) slide(v, all, car, dt);
    else {
      const every = away < NEAR ? 0.08 : away < FAR ? 0.16 : 0.45;
      if ((v.think += dt) >= every) { decide(v, all, car, time, v.think); v.think = 0; }
      if ((v.idle += dt) >= (away < NEAR ? 0 : away < FAR ? 0.03 : 0.11)) { // drawn where it will have got to, so this does not show
        const lost = move(v, v.idle, away > FAR); v.idle = 0;
        if (lost > 30 && away > 120) place(v, all, car);
      }
    }
    if (away < 4 + v.L / 2 && Math.abs(v.y - car.y) < 2) hitCar(v, car);
  }
}
function hitCar(v, car) {
  const r = halfWidth(car) + v.W / 2 + 0.06;
  for (const a of CIRCLES) for (const b of along(v)) {
    const ox = Math.sin(car.yaw) * a, oz = Math.cos(car.yaw) * a;
    const dx = car.x + ox - v.x - Math.sin(v.yaw) * b, dz = car.z + oz - v.z - Math.cos(v.yaw) * b, d = Math.hypot(dx, dz) || 1;
    if (d >= r) continue;
    const nx = dx / d, nz = dz / d;
    const wx = v.knock > 0 ? v.vx : Math.sin(v.yaw) * v.v, wz = v.knock > 0 ? v.vz : Math.cos(v.yaw) * v.v;
    const close = (wx - car.vx) * nx + (wz - car.vz) * nz;
    if (close > 0) { // share the momentum; the player keeps more of theirs, it is their game
      const ours = Math.sqrt(car.spec.heavy), give = (0.85 * ours) / Math.sqrt(v.mass), take = Math.min(0.8, (0.35 * Math.sqrt(v.mass)) / ours);
      if (close > 1.5 || v.knock > 0) { v.vx = wx - nx * close * give; v.vz = wz - nz * close * give; v.knock = 2.8; v.daze = 0; v.spin += ((Math.cos(v.yaw) * b * nx - Math.sin(v.yaw) * b * nz) * -close * 0.09) / v.mass; }
      const kx = car.vx, kz = car.vz;
      bounce(car, nx, nz, 0, ox, oz, 0);
      car.vx = kx + nx * close * take; car.vz = kz + nz * close * take;
      car.hit = Math.max(car.hit, close * 0.8);
    }
    const k = 0.5 / v.mass; car.x += nx * (r - d) * (1 - k); car.z += nz * (r - d) * (1 - k); v.x -= nx * (r - d) * k; v.z -= nz * (r - d) * k;
  }
}
