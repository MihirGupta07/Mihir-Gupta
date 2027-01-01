// What goes on in the background: the freight train, people on the pavements, a helicopter now and then, and what the city sounds like from here.
// Pure data and steps, like traffic.js. scene/Life.jsx draws it, audio.js plays it.
import { roads, railway, edges, solids, roadsNear, solidsNear, kerbGap, districtAt, footing, front } from './city.js';
import { props, sites } from './dressing.js';
import { CIRCLES, hitBox } from './physics.js';
import { HASH } from './scene/kit.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- the freight train ----------
// One train shuttles between the edge of the map and the coal pier, engine at the southern end.
const T = railway.samples, END = T.at(-1).s;
export function railAt(s) {
  let a = 0, b = T.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[m].s <= s) a = m; else b = m; }
  const A = T[a], B = T[b], t = clamp((s - A.s) / (B.s - A.s || 1), 0, 1), f = (k) => A[k] + (B[k] - A[k]) * t;
  return { x: f('x'), y: f('y'), z: f('z') };
}
export const wagons = ['loco', 'hopper', 'hopper', 'box', 'tank', 'box', 'hopper', 'tank', 'box', 'hopper'].map((t) => ({ t, len: t === 'loco' ? 15 : 13.4, off: 0, x: 0, y: -50, z: 0, yaw: 0, pitch: 0 }));
let long = 0; for (const w of wagons) { w.off = long + w.len / 2; long += w.len + 1.1; }
export const TRAIN = { long, top: 14, from: long + 4, to: END - 9 };
export const train = { s: 560, v: 10, dir: 1, wait: 0, hoots: 0 }; // s: where the engine's nose is
// Where the track crosses a road at street level: { s on the track, edge, d from edge.a, shut }
export const crossings = [];
for (const p of T) {
  const h = p.lift < 1 && roadsNear(p.x, p.z).find((q) => q.dist < 3 && Math.abs(q.y - p.y) < 1); if (!h) continue;
  const last = crossings.at(-1), edge = edges.find((e) => e.road === h.road.id && e.i0 <= h.i && h.i < e.i1); if (!edge || (last && p.s - last.s < 30)) continue;
  crossings.push({ s: p.s, x: p.x, y: p.y, z: p.z, edge, d: h.road.samples[h.i].s - h.road.samples[edge.i0].s, shut: false });
}
export function stepTrain(dt, car) {
  const t = train, left = t.dir > 0 ? TRAIN.to - t.s : t.s - TRAIN.from, front = () => (t.dir > 0 ? t.s : t.s - TRAIN.long);
  if (t.wait > 0) { if ((t.wait -= dt) <= 0) { t.dir = -t.dir; t.wait = 0; } } else {
    let want = Math.min(TRAIN.top, Math.sqrt(1.4 * Math.max(0, left)) + 0.3);
    const on = car && Math.abs(car.x - 460) < 40 && roadsNear(car.x, car.z, true).find((h) => h.road === railway && h.dist < 3.4 && Math.abs(h.y - car.y) < 2.5); // you, on the track: the driver brakes
    if (on) { const gap = (T[on.i].s - front()) * t.dir; if (gap > -4 && gap < 90) want = Math.min(want, Math.sqrt(5 * Math.max(0, gap - 9))); }
    t.v += clamp(want - t.v, -3 * dt, 0.7 * dt); t.s += t.v * t.dir * dt;
    if (left < 0.5) { t.v = 0; t.wait = t.dir > 0 ? 24 : 40; }
  }
  for (const c of crossings) {
    const gap = (c.s - front()) * t.dir, shut = t.wait < 9 && ((gap > 0 && gap < 100) || (gap <= 0 && gap > -TRAIN.long - 5)); // about seven seconds of warning
    if (shut && !c.shut) t.hoots++;
    c.shut = shut;
  }
  for (const w of wagons) {
    const a = railAt(t.s - w.off + w.len * 0.34), b = railAt(t.s - w.off - w.len * 0.34);
    w.x = (a.x + b.x) / 2; w.y = (a.y + b.y) / 2; w.z = (a.z + b.z) / 2; w.yaw = Math.atan2(a.x - b.x, a.z - b.z); w.pitch = -Math.atan2(a.y - b.y, w.len * 0.68);
  }
}
export function hitTrain(car) { // solid, and it does not stop for you
  for (const w of wagons) {
    if (Math.abs(w.z - car.z) > 12 || Math.abs(w.x - car.x) > 12 || Math.abs(w.y - car.y) > 3.5) continue;
    const vx = Math.sin(w.yaw) * train.v * train.dir, vz = Math.cos(w.yaw) * train.v * train.dir, b = { x: w.x, z: w.z, w: 2.9, d: w.len + 1, yaw: w.yaw };
    car.vx -= vx; car.vz -= vz;
    for (const o of CIRCLES) hitBox(car, b, Math.sin(car.yaw) * o, Math.cos(car.yaw) * o);
    car.vx += vx; car.vz += vz;
  }
}

// ---------- people ----------
// Runs of pavement someone can walk along without crossing a road, and places people stand about
const BUSY = { downtown: 1, camden: 0.7, rosewood: 0.35, industrial: 0.25, highway: 0.1 };
export const paths = [], spots = [];
for (const r of roads) for (const side of [-1, 1]) {
  let run = [];
  const end = () => { if (run.length > 7) paths.push({ pts: run, busy: BUSY[districtAt(run[0].x, run[0].z)] }); run = []; };
  for (const p of r.samples) {
    const off = r.hw + Math.max(1.35, p.walk * 0.48), x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
    const ok = p.walk > 2.4 && p.lift < 0.2 && !p.tunnel && kerbGap(x, z) > 1.1 && !solidsNear(x, z).some((b) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.w / 2 + 0.5 && Math.abs(dx * s + dz * c) < b.d / 2 + 0.5; });
    if (ok) run.push({ x, y: footing(x, z), z }); else end();
  }
  end();
}
const beside = (p, x, z, turn = 0, hat = false) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), X = p.x + x * c + z * s, Z = p.z - x * s + z * c; if (kerbGap(X, Z) > 0.5) spots.push({ x: X, y: footing(X, Z), z: Z, yaw: p.yaw + turn, hat, busy: hat ? 1 : BUSY[districtAt(X, Z)] }); };
for (const p of props) {
  if (p.t === 'shelter') { beside(p, -1, 0.7); beside(p, 0.9, 0.5, 0.4); } // waiting for a bus
  if (p.t === 'table') { beside(p, 1.1, 0.2, -Math.PI / 2); beside(p, -1.1, -0.1, Math.PI / 2); }
  if (p.t === 'news') beside(p, 0, 0.9, Math.PI);
  if (p.t === 'forklift') beside(p, 2, 0.6, -1.2, true);
}
for (const q of sites) for (const [x, z, a] of [[2, 1, 2.4], [3.2, 2, -2], [-3, -4.4, 0.6], [8, -1, -1.6], [-8, 5, 1]]) beside(q, x, z, a, true);

const WIDE = 125;
function settle(p, car, fresh = !p.born) { // somewhere new, and out of sight unless the player has only just arrived (fresh)
  for (let i = 0; i < 24; i++) {
    const still = Math.random() < 0.3, at = still ? pick(spots) : pick(paths), k = still ? 0 : Math.floor(Math.random() * (at.pts.length - 1)), q = still ? at : at.pts[k], away = Math.hypot(q.x - car.x, q.z - car.z);
    if (away > WIDE || away < (fresh ? 9 : 55) || Math.random() > at.busy || (still && at.by)) continue;
    if (p.spot) p.spot.by = null;
    Object.assign(p, { path: still ? null : at, spot: still ? at : null, k, t: 0, dir: Math.random() < 0.5 ? 1 : -1, x: q.x, y: q.y, z: q.z, yaw: q.yaw ?? 0, v: still ? 0 : p.pace, hat: !!at.hat, age: fresh ? 1 : 0, born: true, here: true });
    if (still) at.by = p; return;
  }
  p.here = false;
}
export const makePeople = (n, car) => Array.from({ length: n }, () => { const p = { pace: 1.1 + Math.random() * 0.6, tint: Math.random(), size: 0.92 + Math.random() * 0.14, step: Math.random() * 6, jit: (Math.random() - 0.5) * 1.1, v: 0 }; settle(p, car); return p; });
export function stepPeople(list, car, dt) {
  const fast = Math.hypot(car.vx, car.vz), loose = fast > 3 && kerbGap(car.x, car.z) > -1.5; // a car on, or nearly on, the pavement
  const jumped = Math.hypot(car.x - list.x, car.z - list.z) > 40; list.x = car.x; list.z = car.z; // fast travel
  for (const p of list) {
    if (jumped) settle(p, car, true);
    const dx = p.x - car.x, dz = p.z - car.z, away = Math.hypot(dx, dz);
    if (!p.here || away > WIDE + 25) { if (Math.random() < 0.2) settle(p, car); continue; }
    p.age = Math.min(1, p.age + dt); p.gone = clamp(Math.max((6.5 - away) / 3, 1 - p.age * 1.4), 0, 1); // never there to be hit: they are out of the way before you arrive
    if (!p.path) continue;
    const pts = p.path.pts, run = loose && away < 22;
    if (run && !p.ran) { const a = pts[p.k], b = pts[Math.min(p.k + 1, pts.length - 1)]; p.dir = (b.x - a.x) * dx + (b.z - a.z) * dz > 0 ? 1 : -1; }
    p.ran = run; p.v += ((run ? 5 : p.pace) - p.v) * Math.min(1, 4 * dt);
    let a = pts[p.k], b = pts[p.k + 1]; const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.t += (p.v * p.dir * dt) / l; p.step += p.v * dt * 2.9;
    if (p.t > 1) { if (p.k + 2 < pts.length) { p.k++; p.t -= 1; } else { p.t = 1; p.dir = -1; } } else if (p.t < 0) { if (p.k > 0) { p.k--; p.t += 1; } else { p.t = 0; p.dir = 1; } }
    a = pts[p.k]; b = pts[p.k + 1]; const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, yaw = Math.atan2(tx * p.dir, tz * p.dir), jit = p.jit * 0.7;
    p.x = a.x + (b.x - a.x) * p.t - tz * jit; p.z = a.z + (b.z - a.z) * p.t + tx * jit; p.y = a.y + (b.y - a.y) * p.t;
    p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * Math.min(1, 6 * dt);
  }
}

// ---------- a helicopter now and then ----------
export const heli = { next: 50, on: false, x: 0, y: 0, z: 0, yaw: 0, t: 0 };
const TRIP = 46, KNOTS = 33;
export function stepHeli(dt, car) {
  const h = heli;
  if (!h.on) { if ((h.next -= dt) < 0) { const a = Math.random() * 6.28, off = (Math.random() < 0.5 ? -1 : 1) * (130 + Math.random() * 120); Object.assign(h, { on: true, t: 0, yaw: a, y: 92 + Math.random() * 40, x0: car.x + Math.cos(a) * off, z0: car.z - Math.sin(a) * off }); } else return; }
  h.t += dt; const d = (h.t - TRIP / 2) * KNOTS; h.x = h.x0 + Math.sin(h.yaw) * d; h.z = h.z0 + Math.cos(h.yaw) * d;
  if (h.t > TRIP) { h.on = false; h.next = 110 + Math.random() * 120; }
}

// ---------- machinery ----------
// Roof cowls, extractor fans and smoking chimneys. Where they sit follows the roofs drawn in scene/buildings.js.
export const cowls = [], fans = [], smoke = [];
for (const b of solids) {
  if (b.kind === 'stack') smoke.push({ x: b.x, y: b.y + b.h, z: b.z, r: 1.1 });
  if (!['shed', 'factory'].includes(b.use)) continue;
  const seed = Math.floor(b.seed * 4294967295), H = b.y + b.h - b.fy, roof = HASH(seed, 8), at = (x, z) => front(b, x, z - b.d / 2);
  if (b.use === 'shed' && roof >= 0.35 && roof < 0.7) for (let x = -b.w / 2 + 6; x < b.w / 2 - 4; x += 8) { const [X, Z] = at(x, 0); cowls.push({ x: X, y: b.fy + H - 1.4 + 3.3, z: Z, s: 0.8 }); }
  if (b.use === 'factory') { const [X, Z] = at((HASH(seed, 7) < 0.5 ? -1 : 1) * (b.w / 2 - 3.4), -b.d / 2 + 4); smoke.push({ x: X, y: b.fy + H + 16, z: Z, r: 1.2 }); }
  for (const s of [-1, 1]) for (const z of [0.3, -0.1]) { const [X, Z] = at(s * (b.w / 2 + 0.16), b.d * z); fans.push({ x: X, y: b.fy + Math.min(5.6, H * 0.52), z: Z, yaw: b.yaw + (s * Math.PI) / 2, v: 3 + HASH(seed, 60 + s) * 6 }); }
}

// ---------- what you can hear from here ----------
const works = solids.filter((b) => ['factory', 'mill', 'tanks', 'shed'].includes(b.use)), ring = roads[0].samples.filter((_, i) => i % 4 === 0), LOUD = { downtown: 1, camden: 0.6, rosewood: 0.3, industrial: 0.55, highway: 0.6 };
const nearest = (list, c) => { let best = null, d = Infinity; for (const q of list) { const k = (q.x - c.x) ** 2 + (q.z - c.z) ** 2; if (k < d) { d = k; best = q; } } return best; };
/** Places a sound comes from (x, y, z), and how strong the sounds are that come from everywhere (0 to 1) */
export function soundscape(c, tunnel) {
  const open = tunnel ? 0.12 : 1;
  return { highway: nearest(ring, c), works: nearest(works, c), site: nearest(sites, c), crossing: nearest(crossings.filter((q) => q.shut), c), train: wagons[0], heli: heli.on ? heli : null, city: LOUD[districtAt(c.x, c.z)] * open, wind: clamp(0.25 + c.y / 14 + (districtAt(c.x, c.z) === 'downtown' ? -0.1 : 0.12), 0, 1) * open, tunnel: tunnel ? 1 : 0, open };
}
