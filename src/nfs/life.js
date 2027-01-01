// What goes on in the background: the freight train, people on the pavements, a helicopter now and then, and what the city sounds like from here.
// Pure data and steps, like traffic.js. scene/Life.jsx draws it, audio.js plays it.
import { roads, railway, edges, adj, solids, signals, greenNS, reach, pointOnEdge, roadsNear, solidsNear, kerbGap, districtAt, footing, front } from './city.js';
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
// A place to stand. pose: what they do there. Places with the same `set` fill up together, so groups are whole
export const POSES = ['stand', 'talk', 'phone', 'pockets', 'sit'];
const taken = (x, z) => solidsNear(x, z).some((b) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.w / 2 + 0.35 && Math.abs(dx * s + dz * c) < b.d / 2 + 0.35; });
const stand = (x, z, yaw, { hat = false, pose = 'pockets', set, clear = true } = {}) => { if (kerbGap(x, z) > 0.5 && !(clear && taken(x, z))) spots.push({ x, y: footing(x, z), z, yaw, hat, pose, set, busy: hat ? 1 : BUSY[districtAt(x, z)] }); };
const beside = (p, x, z, turn = 0, o) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); stand(p.x + x * c + z * s, p.z - x * s + z * c, p.yaw + turn, o); };
const loose = new Map(); for (const p of props) { const k = `${p.x >> 3},${p.z >> 3}`; loose.set(k, [...(loose.get(k) ?? []), p]); }
const bare = (x, z, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (loose.get(`${(x >> 3) + i},${(z >> 3) + j}`)?.some((p) => Math.hypot(p.x - x, p.z - z) < r + (p.t === 'car' || p.t === 'van' ? 1.6 : 0))) return false; return true; };
let sets = 0;
const group = (x, z, n, yaw) => { const id = ++sets; for (let i = 0; i < n; i++) { const a = yaw + (i / n) * 6.283, r = n === 2 ? 0.48 : 0.62; stand(x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI, { pose: i === 0 || HASH(id, i) < 0.4 ? 'talk' : 'pockets', set: id }); } };
for (const p of props) {
  const q = HASH(Math.floor(p.seed * 4294967295), 31);
  if (p.t === 'shelter') { const set = ++sets; beside(p, -1, 0.7, 0, { set, pose: 'phone', clear: false }); beside(p, 0.9, 0.5, 0.4, { set, clear: false }); beside(p, 0.2, -0.3, 0, { set, pose: 'sit', clear: false }); } // waiting for a bus
  if (p.t === 'busSign') { const set = ++sets; beside(p, 0.9, 0.2, 0.2, { set }); beside(p, 1.8, 0.4, -0.3, { set, pose: 'phone' }); }
  if (p.t === 'table') { const set = ++sets; for (const i of q < 0.5 ? [0, 1] : [1, 2]) { const a = i * 2.1 + 0.6; beside(p, Math.sin(a) * 0.7, Math.cos(a) * 0.7, a + Math.PI + 0.2 * (i - 1), { pose: 'sit', set, clear: false }); } }
  if (p.t === 'bench' && q < 0.6) { const set = ++sets; beside(p, q < 0.3 ? -0.45 : 0.4, 0.02, 0, { pose: 'sit', set, clear: false }); if (q < 0.25) beside(p, 0.4, 0.02, 0, { pose: 'sit', set, clear: false }); }
  if (p.t === 'news' && q < 0.4) beside(p, 0, 0.9, Math.PI);
  if (p.t === 'vending') beside(p, 0, 0.95, Math.PI, { pose: 'stand' });
  if ((p.t === 'car' || p.t === 'van') && p.kerb === undefined && q < 0.16) beside(p, q < 0.08 ? 1.35 : -1.35, 0.3, q < 0.08 ? -1.9 : 1.9, { pose: q < 0.05 ? 'phone' : 'stand', clear: false }); // by their car
  if (p.t === 'forklift') beside(p, 2, 0.6, -1.2, { hat: true, pose: 'stand' });
}
for (const b of solids) if (['walkup', 'block', 'hotel', 'plaza', 'diner', 'gas', 'deco', 'office', 'garage', 'dealer', 'brownstone'].includes(b.use)) { // outside shops and front doors
  const seed = Math.floor(b.seed * 4294967295);
  for (let i = 0, x = -b.w / 2 + 2.5; x < b.w / 2 - 2; x += 6.4, i++) {
    const q = HASH(seed, 300 + i), [X, Z] = front(b, x + q * 2, b.use === 'brownstone' ? 3.3 : 1.9); if (q > (b.use === 'office' || b.use === 'brownstone' ? 0.25 : 0.6) || !bare(X, Z, 1.3)) continue;
    if (q < 0.34) group(X, Z, q < 0.2 ? 2 : 3, q * 20); else stand(X, Z, b.yaw + (q < 0.45 ? Math.PI : 0.3), { pose: q < 0.45 ? 'pockets' : 'phone' }); // looking in the window, or on the phone
  }
}
for (const q of sites) for (const [x, z, a] of [[2, 1, 2.4], [3.2, 2, -2], [-3, -4.4, 0.6], [8, -1, -1.6], [-8, 5, 1]]) beside(q, x, z, a, { hat: true, pose: 'stand', clear: false });

// Crossings with signals: from kerb a to kerb b while the traffic on that road is held
const groups = new Map(); for (const s of spots) if (s.set !== undefined) groups.has(s.set) ? groups.get(s.set).push(s) : groups.set(s.set, [s]);
export const zebras = [];
for (const k of signals) for (const e of adj[k]) {
  const r = roads[e.road], d = reach(e, k); if (r.hw > 7.6 || r.kind === 'alley' || e.len < d + 12 || d > 30) continue;
  const p = pointOnEdge(e, k, d + 2), at = (o) => { const x = p.x - p.tz * o, z = p.z + p.tx * o; return { x, z, y: footing(x, z) }; }, a = at(-r.hw - 0.9), b = at(r.hw + 0.9);
  if (p.lift > 0.2 || [a, b].some((q) => kerbGap(q.x, q.z) < 0.4 || taken(q.x, q.z))) continue;
  zebras.push({ a, b, tx: p.tx, tz: p.tz, ns: Math.abs(p.tz) > Math.abs(p.tx), len: 2 * r.hw + 1.8, y: p.y, busy: BUSY[districtAt(p.x, p.z)] });
}
const mayWalk = (z, time) => greenNS(time) !== z.ns && time % 9 < 1.2; // the lights have just changed in their favour
export const afoot = []; // whoever is on the road this moment, for the traffic to mind

const WIDE = 125;
function settle(p, car, list, fresh = !p.born) { // somewhere new, and out of sight unless the player has only just arrived (fresh)
  const free = (q) => !q.by && q.busy > Math.random(), put = (at, q, more) => {
    if (p.spot) p.spot.by = null;
    Object.assign(p, { path: null, spot: null, zebra: null, k: 0, t: 0, dir: Math.random() < 0.5 ? 1 : -1, x: q.x, y: q.y, z: q.z, yaw: q.yaw ?? 0, v: 0, side: 0, hat: !!at.hat, pose: 0, age: fresh ? 1 : 0, born: true, here: true }, more);
    if (p.spot) at.by = p;
  }, far = (q) => { const d = Math.hypot(q.x - car.x, q.z - car.z); return d < WIDE && d > (fresh ? 9 : 55); };
  const sit = (at) => put(at, at, { spot: at, pose: POSES.indexOf(at.pose) });
  for (const o of list ?? []) { const seat = o.here && o.spot && groups.get(o.spot.set)?.find((s) => !s.by && far(s)); if (seat) return sit(seat); } // complete a group first
  for (let i = 0; i < 30; i++) {
    const q = Math.random();
    if (q < 0.45) { const at = pick(spots); if (far(at) && free(at)) return sit(at); continue; }
    if (q < 0.58 && zebras.length) { const z = pick(zebras), s = Math.random() < 0.5 ? 1 : -1, from = s > 0 ? z.a : z.b, o = (Math.random() - 0.5) * 2; if ([z.a, z.b].some((c) => kerbGap(c.x + z.tx * o, c.z + z.tz * o) < 0.35)) continue; if (far(from) && z.busy > Math.random()) return put(z, { x: from.x + z.tx * o, y: from.y, z: from.z + z.tz * o, yaw: Math.atan2((z.b.x - z.a.x) * s, (z.b.z - z.a.z) * s) }, { zebra: z, dir: s, off: o, pose: 3, walk: false }); continue; }
    const at = pick(paths), k = Math.floor(Math.random() * (at.pts.length - 1)); if (!far(at.pts[k]) || Math.random() > at.busy) continue;
    return put(at, at.pts[k], { path: at, k, v: p.pace });
  }
  p.here = false;
}
export const makePeople = (n, car) => { const list = []; for (let i = 0; i < n; i++) { const p = { pace: 1.15 + Math.random() * 0.5, tint: Math.random(), size: 0.93 + Math.random() * 0.13, step: Math.random() * 6, jit: (Math.random() - 0.5) * 1.1, v: 0 }; settle(p, car, list); list.push(p); } return list; };
export function stepPeople(list, car, dt, time = 0) {
  const fast = Math.hypot(car.vx, car.vz), wild = fast > 3 && kerbGap(car.x, car.z) > -1.5, sx = Math.sin(car.yaw), sz = Math.cos(car.yaw); // wild: a car on, or nearly on, the pavement
  const jumped = Math.hypot(car.x - list.x, car.z - list.z) > 40; list.x = car.x; list.z = car.z; afoot.length = 0; // fast travel
  if (jumped) for (const p of list) { if (p.spot) p.spot.by = null; p.spot = null; }
  for (const p of list) {
    if (jumped) settle(p, car, list, true);
    const dx = p.x - car.x, dz = p.z - car.z, away = Math.hypot(dx, dz);
    if (!p.here || away > WIDE + 25) { if (Math.random() < dt * 2) settle(p, car, list); continue; }
    // Never there to be hit: whoever is right in front of the car, or under it, has got out of the way
    const f = dx * sx + dz * sz, l = Math.abs(dx * sz - dz * sx), safe = Math.max((l - 1.5) / 0.8, f > 0 ? (f - 3.2 - fast * 0.2) / (1 + fast * 0.15) : -f - 3.2);
    p.age = Math.min(1, p.age + dt); p.gone = clamp(Math.max(1 - safe, (3 - away) * 2, 1 - p.age * 1.4), 0, 1);
    if (p.zebra) {
      const z = p.zebra, from = p.dir > 0 ? z.a : z.b, to = p.dir > 0 ? z.b : z.a;
      if (!p.walk) { p.v = 0; if (mayWalk(z, time) && (p.hold ??= Math.random()) < time % 9) { p.walk = true; p.t = 0; p.hold = null; } continue; }
      p.v += (Math.max(p.pace * 1.1, z.len / 7.2) - p.v) * Math.min(1, 4 * dt); p.t += (p.v * dt) / z.len; p.step += p.v * dt * 2.9;
      const t = Math.min(1, p.t), curb = Math.min(t, 1 - t) * z.len; p.x = from.x + (to.x - from.x) * t + z.tx * p.off; p.z = from.z + (to.z - from.z) * t + z.tz * p.off; p.y = curb < 1 ? from.y + (to.y - from.y) * Math.round(t) : z.y; p.yaw = Math.atan2(to.x - from.x, to.z - from.z);
      if (curb > 0.9) afoot.push(p); if (p.t >= 1) { p.walk = false; p.dir = -p.dir; p.yaw += Math.PI; } // and back again later
      continue;
    }
    if (!p.path) continue;
    const pts = p.path.pts, run = wild && away < 22;
    if (run && !p.ran) { const a = pts[p.k], b = pts[Math.min(p.k + 1, pts.length - 1)]; p.dir = (b.x - a.x) * dx + (b.z - a.z) * dz > 0 ? 1 : -1; }
    p.ran = run; p.v += ((run ? 5 : p.pace) - p.v) * Math.min(1, 4 * dt);
    let a = pts[p.k], b = pts[p.k + 1]; const l2 = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.t += (p.v * p.dir * dt) / l2; p.step += p.v * dt * 2.9;
    if (p.t > 1) { if (p.k + 2 < pts.length) { p.k++; p.t -= 1; } else { p.t = 1; p.dir = -1; } } else if (p.t < 0) { if (p.k > 0) { p.k--; p.t += 1; } else { p.t = 0; p.dir = 1; } }
    a = pts[p.k]; b = pts[p.k + 1]; const tx = (b.x - a.x) / l2, tz = (b.z - a.z) / l2, yaw = Math.atan2(tx * p.dir, tz * p.dir);
    let pass = 0; if (away < 60) for (const o of list) if (o !== p && o.here) { const ox = o.x - p.x, oz = o.z - p.z, ahead = (ox * tx + oz * tz) * p.dir, lat = -ox * tz + oz * tx; if (ahead > 0 && ahead < 2.4 && Math.abs(lat) < 0.7) { pass = lat > 0 ? -0.55 : 0.55; break; } } // step round whoever is in the way
    p.side += (clamp(p.jit * 0.7 + pass, -0.85, 0.85) - p.side) * Math.min(1, 3 * dt);
    p.x = a.x + (b.x - a.x) * p.t - tz * p.side; p.z = a.z + (b.z - a.z) * p.t + tx * p.side; p.y = a.y + (b.y - a.y) * p.t;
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
