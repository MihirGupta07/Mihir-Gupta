// The big steel and concrete things that are not buildings: landmarks, what crosses over the roads, pylons, signs on roofs.
// Pure data, like city.js, and placed after it, so no building moves because of them. How each kind looks is in scene/works.js.
import { roads, solids, solidsNear, trees, land, kerbGap, roadsNear, obstacle, waterMask, drives, rng, PLACES } from './city.js';

/** { t, x, y, z, yaw, seed, ... }; local +z is the front, or along the road for what crosses one */
export const structures = [];
const R = rng(4242);
const leg = (s, x, z, w, h, d = w) => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), X = s.x + x * c + z * n, Z = s.z - x * n + z * c, y = land(X, Z) - 1; obstacle({ x: X, z: Z, w, d, h: s.y - y + h, y, yaw: s.yaw, kind: 'none' }); };
const add = (t, x, z, yaw, more = {}) => { const s = { t, x, z, yaw, y: land(x, z), seed: R(), ...more }; structures.push(s); return s; };
const room = (x, z, r) => waterMask(x, z) < 0.02 && kerbGap(x, z, true) > Math.min(13, r + 1.5) && !solids.some((b) => b.kind !== 'tree' && Math.hypot(b.x - x, b.z - z) < r + Math.hypot(b.w, b.d) * 0.43) && !trees.some((t) => Math.hypot(t.x - x, t.z - z) < r) && !PLACES.some((p) => Math.hypot(p.x - x, p.z - z) < r + 16);
const nearest = (x, z, r, far) => { for (let q = 0; q <= far; q += 4) for (let a = 0; a < 6.28; a += 0.4) { const X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (room(X, Z, r)) return [X, Z]; } return null; };

// ---------- landmarks: one for each part of town ----------
const mark = (t, x, z, r, yaw, legs, more) => { const q = nearest(x, z, r, 60); if (!q) throw new Error(`no room for the ${t}`); const s = add(t, ...q, yaw, more); for (const l of legs) leg(s, ...l); return s; };
{ const s = add('furnace', 540, -205, 4.72, { h: 62 }); for (const l of [[0, 2, 20.4, 46, 16.4], [-9.5, -9, 6.8, 26], [9, -9, 17, 26, 5.6], [0, 12, 3.4, 12, 6], [13.4, 1, 3.2, 60]]) leg(s, ...l); } // a big footprint: placed by hand
mark('gasholder', 308, 146, 16, 0, [[0, 0, 24, 16]], { h: 38, r: 15 });
mark('watertank', -226, -280, 9, 0.5, [[-4.6, -4.6, 0.9, 30], [4.6, -4.6, 0.9, 30], [-4.6, 4.6, 0.9, 30], [4.6, 4.6, 0.9, 30], [0, 0, 1.6, 30]], { h: 40 });
mark('mast', -690, -470, 6, 0, [[0, 0, 2.4, 80]], { h: 84 });
add('lighthouse', -292, 684, 0, { y: -3, h: 34 });
export const PIER = add('pier', 0, 447, Math.PI, { y: 1.6, h: 50, wheel: 20, hub: 24.5 }); // at the head of the bay, closing the view down Central Boulevard

// ---------- across the roads ----------
const over = []; // so that they keep apart
function across(id, f, t, more = {}) { // over road `id`, as near as possible to share f of the way along it
  const r = roads[id], S = r.samples, want = f * (S.length - 1);
  for (const i of S.map((_, n) => n).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))) {
    const p = S[i], a = S[Math.max(0, i - 2)], b = S[Math.min(S.length - 1, i + 2)], big = r.kind === 'highway', half = r.hw + (big ? 2 : Math.max(p.walk, 1) + 0.9);
    if (p.tunnel || (!big && p.lift > 0.3) || a.tunnel || b.tunnel || Math.abs(a.tx * b.tz - a.tz * b.tx) > 0.14 || over.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 75)) continue;
    const feet = [-1, 1].map((s) => [p.x - p.tz * s * half, p.z + p.tx * s * half]);
    if (feet.some(([x, z]) => kerbGap(x, z, true) < (big ? 1.4 : 0.7) || waterMask(x, z) > (big ? 2 : 0.02) || solidsNear(x, z).some((q) => Math.hypot(q.x - x, q.z - z) < Math.hypot(q.w, q.d) / 2 + 1 && q.kind !== 'prop') || drives.some((d) => Math.hypot(d.x - x, d.z - z) < 16))) continue;
    if (roadsNear(p.x, p.z).some((h) => h.road !== r && h.dist < h.road.hw + half + 4)) continue; // not at a junction
    const s = add(t, p.x, p.z, Math.atan2(p.tx, p.tz), { y: p.y, half, lift: p.lift, big, ...more }); over.push(s);
    for (const q of [-1, 1]) { // as deep along the road as the trestle, the stairs or the posts are
      if (t === 'footbridge') leg(s, q * (half + 0.5), 0, 1.5, 8, 9.8); else leg(s, q * half, 0, 0.8, 8, t === 'portal' ? 1.8 : 6.6);
      if (t === 'pipes') leg(s, q * (half + 4), 0, 1.1, 8, 2.4);
    }
    return s;
  }
  return null;
}
for (const [id, f] of [[45, 0.28], [44, 0.3], [46, 0.45], [43, 0.35], [47, 0.5], [45, 0.72], [43, 0.62], [44, 0.75]]) across(id, f, R() < 0.35 ? 'conveyor' : 'pipes'); // industry
for (const [id, f] of [[34, 0.3], [30, 0.25], [35, 0.72], [25, 0.25], [0, 0.07], [0, 0.72], [0, 0.9]]) across(id, f, 'footbridge');
for (const f of [0.03, 0.13, 0.2, 0.27, 0.34, 0.41, 0.58, 0.65, 0.8, 0.96]) across(0, f, 'portal');
for (const [id, f] of [[1, 0.3], [1, 0.62], [2, 0.5]]) across(id, f, 'portal', { big: true });

// Glazed bridges between office blocks, from wall to wall, three storeys up
const GRAND = ['tower', 'deco', 'office', 'walkup', 'hotel'];
{
  const hit = (x, z, ux, uz) => { for (let d = 2; d < 34; d += 0.5) { const X = x + ux * d, Z = z + uz * d; for (const b of solidsNear(X, Z)) { const dx = X - b.x, dz = Z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c; if (b.kind !== 'none' && Math.abs(lx) < b.w / 2 && Math.abs(lz) < b.d / 2) return { b, d, lx, square: Math.abs(Math.sin(b.yaw) * ux + Math.cos(b.yaw) * uz) }; } } return null; };
  for (const id of [11, 7, 12, 10, 14, 8, 31, 32]) {
    const S = roads[id].samples; let n = 0;
    for (let i = 3; i < S.length - 3 && n < 1; i++) {
      const p = S[i], ux = -p.tz, uz = p.tx, A = hit(p.x, p.z, ux, uz), B = hit(p.x, p.z, -ux, -uz);
      if (p.lift > 0.3 || !A || !B || [A, B].some((q) => !GRAND.includes(q.b.use) || q.b.h < 17 || q.square < 0.985 || Math.abs(q.lx) > q.b.w / 2 - 4) || over.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 60)) continue;
      const m = (A.d - B.d) / 2; over.push(add('skywalk', p.x + ux * m, p.z + uz * m, Math.atan2(p.tx, p.tz), { y: p.y, half: (A.d + B.d) / 2 + 0.3 })); n++;
    }
  }
}

// ---------- power lines over the hills and round the back of the works ----------
export const pylons = []; // lines of them, in order
for (const path of [[[-690, -540], [-350, -620], [0, -640], [330, -600], [600, -480], [700, -260], [716, 0], [690, 260], [640, 430]], [[330, -250], [420, -262], [520, -268], [640, -250]]]) {
  const line = []; let left = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], l = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    for (; left < l; left += 104) { const q = nearest(ax + ((bx - ax) * left) / l, az + ((bz - az) * left) / l, 5, 24); if (!q) continue; const s = add('pylon', ...q, yaw, { h: 36 }); for (const x of [-2.6, 2.6]) for (const z of [-2.6, 2.6]) leg(s, x, z, 0.5, 9); line.push(s); }
    left -= l;
  }
  pylons.push(line);
}

// ---------- signs on roofs, over the busy roads ----------
{
  const busy = ['highway', 'avenue', 'boulevard'], seen = [];
  for (const b of solids) {
    if (!['block', 'walkup', 'office', 'mill'].includes(b.use) || b.w < 15 || b.h > 34 || (b.use === 'mill' && R() < 0.5)) continue;
    const near = roadsNear(b.x, b.z).filter((h) => busy.includes(h.road.kind) && h.dist < h.road.hw + b.d / 2 + 30)[0];
    if (!near || R() < 0.35 || seen.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < 105)) continue;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), z = b.d / 2 - 2.2; seen.push(b);
    add('roofsign', b.x + z * s, b.z + z * c, b.yaw, { y: b.y + b.h + (b.use === 'mill' ? 1.2 : 0.3), w: Math.min(b.w - 3, 15), look: seen.length % 3 });
  }
}
