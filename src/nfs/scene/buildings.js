// What each kind of building looks like, composed from kit.js. Every function draws in the building's own frame:
// ground floor at y = 0, street on the +z side, b.w wide, b.d deep, H high. No three.js, so Node can test it.
import { solids, land, GARAGE, decks, PLACES } from '../city.js';
import { dirs } from '../dressing.js';
import { structures } from '../structures.js';
import { WORKS } from './works.js';
import { Kit, at, mul, empty, styleOf, SHOPS, GLOW } from './kit.js';
import { FLEET } from './vehicles.js';

const DARK = [0.1, 0.095, 0.09], PALE = [0.74, 0.69, 0.59], CONC = [0.5, 0.46, 0.39], WARM = [[1, 1, 1], [0.86, 0.82, 0.78], [1.12, 1.06, 0.94], [0.94, 1, 1.02]];
const shopsOf = (...kinds) => SHOPS.map((s, i) => (kinds.includes(s[3]) ? i : -1)).filter((i) => i >= 0);
const plinth = (k, w, d, col = [0.34, 0.31, 0.27]) => k.box(0, -2.6, 0, w + 0.24, 2.62, d + 0.24, 'conc', col, 'fblrt');
// Ground floor on all four sides: `front` draws the street side, the others are service walls, or shop windows on the first side
function ground(k, w, d, h, wall, col, front, sideShops = false) {
  k.sides(w, d, (i, L) => { if (i === 0) front(L); else if (sideShops && i === 1 && L > 12) { k.in(0, 0, 0, 0, () => k.shops(L, h, { wall, col, first: Math.floor(k.r(11) * SHOPS.length) })); } else k.service(L, h, wall, col, i); });
  k.box(0, h - 0.22, 0, w + 0.36, 0.34, d + 0.36, 'plain', mul(col, 1.25), 'fblrtu'); // string course
}
// Paved forecourt following the ground, out to the pavement
function yard(k, b, draw) {
  const D = b.yard + b.apron, m = 5, n = 5, c = Math.cos(b.yaw), s = Math.sin(b.yaw), z0 = b.d / 2;
  const y = (x, z) => land(b.x + x * c + z * s, b.z - x * s + z * c) + 0.07 - b.fy;
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const X = (q) => (q / m - 0.5) * b.w, Z = (q) => z0 + D * (1 - q / n), P = (p, q) => [X(p), y(X(p), Z(q)), Z(q)]; k.quad('wall', P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), k.uv('conc', b.w / m, D / n), [0.2, 0.19, 0.175]); }
  draw(y, z0);
}
// A flat mark lying on the forecourt
const mark = (k, y, x, z, w, d, col = [0.85, 0.82, 0.74]) => k.quad('wall', [x - w / 2, y(x - w / 2, z + d / 2) + 0.03, z + d / 2], [x + w / 2, y(x + w / 2, z + d / 2) + 0.03, z + d / 2], [x + w / 2, y(x + w / 2, z - d / 2) + 0.03, z - d / 2], [x - w / 2, y(x - w / 2, z - d / 2) + 0.03, z - d / 2], k.uv('plain', w, d), col);
// Pole sign by the road
function pylon(k, x, z, y0, h, draw) { k.box(x, y0, z, 0.5, h, 0.5, 'steel', DARK, 'fblr'); for (const t of [0, Math.PI]) k.in(x, y0 + h, z, t, () => draw(k)); }
const gable = (k, w, d, y, rise, o = {}) => k.in(0, y, 0, 0, () => k.roof(w, [[d / 2 + (o.eave ?? 0.4), -(o.eave ?? 0.4) * rise / (d / 2)], [0, rise], [-d / 2 - (o.eave ?? 0.4), -(o.eave ?? 0.4) * rise / (d / 2)]], { ...o, base: 0 }));
const vault = (k, w, d, y, rise, o = {}, n = k.fine ? 10 : 5) => k.in(0, y, 0, 0, () => k.roof(w, Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * d / 2, Math.sin(a) * rise]; }), { over: 0.3, ...o }));

// A car standing still inside a building: part of it, so it takes the walls' material
const inside = (k, x, y, z, yaw, name, paint) => { if (!k.fine) return; const o = k.out.wall, n = o.uv.length / 2, [u0, v0] = k.uv('plain', 0, 0); k.plain = true; k.in(x, y, z, yaw, () => FLEET[name].draw(k, name)); k.plain = false; for (let i = n; i < o.uv.length / 2; i++) { if (o.uv[i * 2] > -8) for (let q = 0; q < 3; q++) o.c[i * 3 + q] *= paint[q]; o.uv[i * 2] = u0; o.uv[i * 2 + 1] = v0 - 0.002; } };

// Billboards up the face of a downtown block, over the street: one or two tall ones in neon or bulbs
const NEONS = [0, 1, 2, undefined, undefined]; // tubes, or bulbs
const hoard = (k, b, d, y, room, top) => { // y: where the windows start, top: the roof
  const w = b.w, mid = Math.hypot(b.x ?? 999, b.z ?? 999) < 190, pick = (n) => NEONS[Math.floor(k.r(n) * 5)]; if (k.r(31) > (mid ? 0.95 : 0.5) || room < 11 || w < 14) return;
  const h = Math.min(room - 1.5, 15), two = w > 20 && k.r(32) < 0.65, first = Math.floor(k.r(34) * 8), side = k.r(35) < 0.5 ? -1 : 1;
  k.in(0, 0, d / 2, 0, () => { for (const q of two ? [-1, 1] : [side]) k.poster(at.tall((first + (q > 0 ? 3 : 0)) % 8), q * w * 0.25, y + 0.9, 0.3, h / 2, h, pick(36 + q)); });
  const W = Math.min(d * 0.84, 15); for (const s of [1, -1]) if (k.r(40 + s) < 0.6) k.in((s * w) / 2, 0, 0, (s * Math.PI) / 2, () => k.poster(at.wide((first + s + 1) % 8), 0, Math.min(top, 34) - W / 2 - 1.6, 0.3, W, W / 2, pick(44 + s))); // the ends face oncoming traffic, over the roofs next door
};
// A theatre's canopy: lit boards on three sides, bulbs under the edge, and its name down the wall
const marquee = (k, d, y) => k.in(0, y - 2, d / 2, 0, () => { const i = k.r(37) < 0.5 ? 0 : 1, W = 11, D = 3.4; k.box(0, 0, D / 2, W + 0.3, 1.7, D, 'plain', [0.3, 0.03, 0.03], 'flrtu'); k.pane(at.marquee(i), -W / 2, 0.15, D + 0.03, W, 1.38, [1.2, 1.2, 1.2]); for (const s of [1, -1]) k.in((s * (W + 0.3)) / 2, 0, D / 2, (s * Math.PI) / 2, () => k.pane(at.marquee(i), -D / 2 + 0.1, 0.5, 0.03, D - 0.2, 0.7, [1.2, 1.2, 1.2])); if (!k.fine) return; for (let q = 0; q <= 22; q++) for (const v of [0.05, 1.62]) k.pane(GLOW, (q / 22 - 0.5) * W - 0.07, v - 0.07, D + 0.05, 0.15, 0.15, [1.9, 1.6, 1.1]); for (let u = 0; u < 9; u++) for (let v = 0; v < 3; v++) { const x = (u / 8 - 0.5) * (W - 1), z = 0.6 + v * 1.1; k.quad('front', [x - 0.09, -0.02, z - 0.09], [x + 0.09, -0.02, z - 0.09], [x + 0.09, -0.02, z + 0.09], [x - 0.09, -0.02, z + 0.09], GLOW, [1.9, 1.6, 1.1]); } });

export const USES = {
  // ---------- downtown ----------
  tower(k, b, H, C) { // office tower: lobby, shaft, setback, one of four tops
    const { w, d } = b, st = k.pick(1, ['curtain', 'curtain', 'bronze', 'ribbon', 'frame', 'seventies']), base = 6.4, wall = k.pick(2, ['stone', 'conc']), col = k.pick(4, [[0.46, 0.42, 0.35], [0.3, 0.28, 0.25], [0.56, 0.52, 0.45]]);
    k.tint = k.pick(5, [[1, 1, 1], [0.86, 0.95, 1.04], [1.08, 0.98, 0.86]]);
    ground(k, w, d, base, wall, col, (L) => k.lobby(L, base, { wall, col }));
    k.in(0, base, 0, 0, () => k.tier(st, w, d, C - base)); hoard(k, b, d, base, C - base, C);
    if (C >= H - 1) { k.parapet(w, d, H, { col: PALE }); return k.plant(w, d, H, { mast: k.r(6) > 0.5 }); }
    k.parapet(w, d, C, { col: PALE });
    const W = w * 0.72, D = d * 0.72, top = k.r(8), crown = 7;
    k.in(0, C, 0, 0, () => k.tier(st, W, D, H - C - crown));
    const y = H - crown;
    if (top < 0.3) { k.box(0, y, 0, W * 0.94, crown - 1, D * 0.94, 'louvre', [0.34, 0.33, 0.31]); k.parapet(W * 0.94, D * 0.94, H - 1); k.plant(W * 0.9, D * 0.9, H - 1, { mast: true }); } // plant room
    else if (top < 0.55) { k.box(0, y, 0, W, 1.6, D, 'plain', PALE); k.in(0, y + 1.6, 0, 0, () => k.roof(W, [[D / 2, 0], [-D / 2, crown + 3], [-D / 2, 0]], { t: 'metal', col: [0.3, 0.33, 0.34], over: 0, end: 'metal' })); } // wedge
    else if (top < 0.8) { k.box(0, y, 0, W * 0.8, crown - 2, D * 0.8, 'louvre', [0.3, 0.29, 0.27]); k.sides(W, D, (i, L) => { for (let q = 0, n = Math.round(L / 2.4); q <= n; q++) k.box((q / n - 0.5) * L, y, -0.2, 0.4, crown, 0.7, 'plain', PALE); k.box(0, H - 0.8, -0.2, L, 0.8, 0.8, 'plain', PALE, 'fbtu'); }); } // open crown
    else { for (const [q, h] of [[0.86, 2.6], [0.66, 2.4], [0.44, 2]]) { k.box(0, H - crown + [0, 2.6, 5][[0.86, 0.66, 0.44].indexOf(q)], 0, W * q, h, D * q, 'conc', CONC); } k.mast(0, H, 0, 15); }
  },
  deco(k, b, H, C) { // older masonry tower that steps in as it climbs
    const { w, d } = b, st = k.pick(1, ['deco', 'deco', 'buffbrick', 'punched']), s = styleOf[st], base = 6.2, col = mul(s.rgb, 0.8);
    k.tint = k.pick(5, [[1, 1, 1], [0.84, 0.78, 0.7], [1.08, 0.96, 0.82]]);
    ground(k, w, d, base, 'stone', col, (L) => (k.r(9) > 0.45 ? k.shops(L, base, { wall: 'stone', col }) : k.lobby(L, base, { wall: 'stone', col, bay: 4 })));
    if (k.r(38) < 0.5) marquee(k, d, base); hoard(k, b, d, base, C - base, C);
    const steps = C >= H - 1 ? [[1, H]] : [[1, C], [0.82, C + (H - C) * 0.45], [0.62, C + (H - C) * 0.8], [0.42, H]];
    let y = base;
    for (const [q, top] of steps) {
      const W = w * q, D = d * q; k.in(0, y, 0, 0, () => k.tier(st, W, D, top - y)); k.parapet(W, D, top, { t: 'cornice', col: mul(s.rgb, 0.9), out: 0.5 });
      if (k.fine && q > 0.5) k.sides(W, D, (i, L) => { for (const e of [-1, 0, 1]) { k.box(e * (L / 2 - 0.7), top + 0.5, -0.4, 1.1, 1.7, 1.1, 'stone', col); k.drum(e * (L / 2 - 0.7), top + 2.2, -0.4, 0.5, 0.02, 1.1, 4, 'plain', col, { turn: Math.PI / 4 }); } });
      y = top;
    }
    if (steps.length > 1) { k.drum(0, H, 0, w * 0.17, w * 0.13, 3, 8, 'stone', col); k.drum(0, H + 3, 0, w * 0.14, 0.1, 8, 8, 'metal', [0.18, 0.3, 0.25]); k.mast(0, H + 9, 0, 9); } else k.plant(w, d, H, { tank: true });
  },
  office(k, b, H) { // mid-rise office: lobby, one strong facade, name on the wall
    const { w, d } = b, st = k.pick(1, ['ribbon', 'punched', 'seventies', 'frame', 'curtain', 'bronze']), s = styleOf[st], base = 4.8, col = mul(s.rgb, 0.7);
    k.tint = k.pick(5, WARM); ground(k, w, d, base, s.wall === 'metal' ? 'stone' : s.wall, col, (L) => k.lobby(L, base, { col }));
    k.in(0, base, 0, 0, () => k.tier(st, w, d, H - base)); if (k.r(39) < 0.7) hoard(k, b, d, base, H - base, H); k.parapet(w, d, H, { t: 'plain', col: mul(s.rgb, 0.85), out: 0.15 }); k.plant(w, d, H, { mast: k.r(6) > 0.7, big: 1.4 });
    if (k.r(10) > 0.4) k.in(-w / 2, 0, 0, -Math.PI / 2, () => { k.box(0, 0, 0.9, 4.4, H + 3, 2, 'conc', mul(col, 1.15)); }); // lift core up one side
  },
  walkup(k, b, H) { // flats over shops: fire escape, cornice, water tank, blind party walls
    const { w, d } = b, st = k.pick(1, ['redbrick', 'redbrick', 'loft', 'buffbrick', 'stucco']), s = styleOf[st], base = 4.6, F = (H - base) / Math.max(1, Math.round((H - base) / s.floor)), n = Math.round((H - base) / F);
    k.tint = k.pick(5, [[1, 1, 1], [0.8, 0.74, 0.7], [1.14, 1.04, 0.86], [0.92, 0.7, 0.62]]); const col = mul(mul(s.rgb, k.tint), 0.8), cc = k.pick(12, [[0.5, 0.44, 0.34], [0.13, 0.2, 0.17], [0.3, 0.14, 0.1], [0.6, 0.55, 0.45]]);
    k.trim2 = cc; ground(k, w, d, base, s.wall, col, (L) => k.shops(L, base, { wall: k.pick(13, ['stone', 'plain', s.wall]), col: cc, awn: 0.65 }));
    const blind = k.r(14) < 0.6 ? [k.r(15) < 0.5 ? 1 : 3] : [];
    k.in(0, base, 0, 0, () => { k.tier(st, w, d, H - base, { plain: blind });
      if (k.r(16) < 0.7) k.in((k.r(17) - 0.5) * (w - 8), 0, d / 2, 0, () => k.fireEscape(0, 0, F, n));
      for (const i of blind) k.in(i === 1 ? w / 2 : -w / 2, 0, 0, i === 1 ? Math.PI / 2 : -Math.PI / 2, () => k.bare(d, H - base, i)); }); // party walls left bare
    if (k.fine) k.sides(w, d, (i, L) => { if (i) k.pipe(L / 2 - 0.8, 0, H); });
    k.parapet(w, d, H, { col: cc, out: 0.7, h: 1.5 }); k.plant(w, d, H, { tank: k.r(19) < 0.6, mast: k.r(6) > 0.6, big: 0.6 });
    if (k.r(20) > 0.6) k.in(0, 0, d / 2, 0, () => k.blade(at.strip(k.r(21) > 0.4 ? 'HOTEL' : 'DINER'), w / 2 - 1.2, base + 1, 1.5, 6));
  },
  brownstone(k, b, H) { // narrow town houses in a row: stoops, raised front doors, bays, one heavy cornice
    const { w, d } = b, n = Math.max(2, Math.round(w / 5.8)), M = w / n, up = 1.5, base = 5.1, st = k.pick(1, ['deco', 'redbrick', 'buffbrick']), skin = k.pick(5, [[0.3, 0.17, 0.11], [0.36, 0.23, 0.16], [0.24, 0.13, 0.1], [0.42, 0.31, 0.21]]), wall = k.r(2) < 0.6 ? 'stone' : 'brick', s = styleOf[st]; k.tint = skin.map((v, i) => (v * 1.25) / s.rgb[i] / 0.8);
    const trim = mul(skin, 1.5), iron = [0.05, 0.05, 0.05], cc = k.pick(12, [[0.12, 0.19, 0.15], [0.2, 0.1, 0.07], [0.34, 0.29, 0.22]]);
    k.sides(w, d, (i, L) => { if (i) { k.service(L, base, 'brick', skin, i); k.wall(-L / 2, base, 0, L, H - base, 'brick', skin); k.in(0, base, 0, 0, () => k.bare(L, H - base, i)); } });
    for (let q = 0; q < n; q++) k.in((q + 0.5) * M - w / 2, 0, d / 2, 0, () => {
      const c = mul(skin, 0.85 + k.r(40 + q) * 0.35), door = (q % 2 ? 1 : -1) * (M / 2 - 1.15), win = -Math.sign(door) * 1.05, W = M - 2.5, bay = k.r(50 + q) < 0.55;
      k.wall(-M / 2, 0, 0, M, up, 'stone', mul(c, 0.8)); k.box(win, 0.35, 0.03, W * 0.7, 0.75, 0.06, 'louvre', iron, 'flrt');
      k.in(win, up, 0, 0, () => k.facade(st, W, base - up)); k.wall(door - 1.25, up, 0, 2.5, base - up, wall, c); if (M > W + 2.5) k.wall(-M / 2, up, -0.02, M, base - up, wall, c);
      k.pane(at.door('house'), door - 0.55, up, 0.05, 1.1, 2.35); k.box(door - 0.78, up, 0.1, 0.24, 2.6, 0.3, 'stone', trim); k.box(door + 0.78, up, 0.1, 0.24, 2.6, 0.3, 'stone', trim); k.box(door, up + 2.6, 0.2, 2.1, 0.34, 0.6, 'plain', trim, 'flrtu');
      const steps = k.fine ? 7 : 3; for (let j = 0; j < steps; j++) k.box(door, 0, 0.3 + (j + 0.5) * (2.1 / steps) - 0.1, 1.7, up * (1 - j / steps), 2.1 / steps, 'plain', mul(trim, j % 2 ? 0.92 : 1), 'flrt'); // the stoop
      for (const e of [-0.95, 0.95]) if (k.fine) for (let j = 0; j < 4; j++) { const z = 0.35 + j * 0.56, y = up * (1 - j / 4.2); k.box(door + e, y - up * 0.24, z + 0.26, 0.2, up * 0.24 + 0.16, 0.56, 'stone', trim, 'flrt'); k.box(door + e, y + 0.16, z + 0.26, 0.05, 0.62, 0.05, 'plain', iron, 'fblr'); } // cheek walls and railings
      if (k.fine) { k.rail(win, 0, 1.25, W + 0.4, 0.95, iron); k.lamp(door, up + 2.95, 0.5); }
      k.box(0, base - 0.2, 0.05, M, 0.26, 0.3, 'plain', trim, 'flrtu');
      k.in(0, base, 0, 0, () => k.facade(st, M, H - base));
      if (bay) { const bw = Math.min(2.9, M * 0.52), h = H - base - 1.6; k.box(win, base, 0.4, bw, h, 0.8, wall, c, 'lrt'); k.in(win, base, 0.8, 0, () => k.facade(st, bw, h)); k.box(win, base - 0.35, 0.4, bw + 0.14, 0.35, 0.95, 'plain', trim, 'flru'); k.box(win, base + h, 0.42, bw + 0.24, 0.22, 1.05, 'plain', trim, 'flrt'); }
    });
    k.parapet(w, d, H, { col: cc, out: 0.75, h: 1.3 }); k.plant(w, d, H, { big: 0.45 }); if (k.fine) for (let q = 0; q <= n; q++) k.box((q / n - 0.5) * (w - 1), H, -d * 0.2, 0.7, 1.6, 1.1, 'brick', skin);
  },
  garage(k, b, H) { // motor repairs: an office, and bays you can see into
    const { w, d } = b, h = H - 1.3, c = k.pick(5, [[0.5, 0.09, 0.05], [0.07, 0.2, 0.33], [0.62, 0.4, 0.05], [0.1, 0.25, 0.16]]), L0 = 5, m = Math.max(2, Math.floor((w - L0 - 0.6) / 4.5)), B = (w - L0) / m, flip = k.r(3) < 0.5 ? 1 : -1, top = 4.1;
    k.sides(w, d, (i, L) => { if (i) k.service(L, h, 'block', PALE, i); });
    k.in(0, 0, d / 2, 0, () => {
      k.in(flip * (w / 2 - L0 / 2), 0, 0, 0, () => k.shops(L0, top, { wall: 'block', col: PALE, n: 1, names: [1], awn: 0, signs: false })); k.wall(-w / 2, top, 0, w, h - top, 'block', PALE); k.box(0, top + 0.1, 0.06, w, 0.5, 0.1, 'stripes', c, 'f');
      for (let q = 0; q < m; q++) { const x = -flip * (w / 2 - (q + 0.5) * B), W = B - 0.9, open = k.r(30 + q) < 0.6, D = Math.min(7, d - 1.5);
        for (const e of [-1, 1]) k.box(x + e * (B / 2 - 0.225), 0, -0.1, 0.45, top, 0.4, 'block', PALE, 'flr'); k.box(x, 3.7, -0.08, B, 0.4, 0.36, 'plain', c, 'fu');
        if (!open) { k.pane(at.door('roller'), x - W / 2, 0, -0.22, W, 3.7); continue; }
        if (!k.fine) { k.quad('wall', [x - W / 2, 0, -0.3], [x + W / 2, 0, -0.3], [x + W / 2, 3.7, -0.3], [x - W / 2, 3.7, -0.3], k.uv('plain', W, 3), [0.12, 0.1, 0.075]); continue; }
        k.wall(x - B / 2, 0, -D, B, 3.7, 'block', [0.36, 0.34, 0.29]); k.flat(x, 0.02, -D / 2, B, D, 'conc', [0.16, 0.15, 0.14]); k.flat(x, 3.7, -D / 2, B, D, 'plain', [0.3, 0.28, 0.25], -1); k.quad('wall', [x - B / 2, 0, 0], [x - B / 2, 0, -D], [x - B / 2, 3.7, -D], [x - B / 2, 3.7, 0], k.uv('block', D, 3.7), [0.34, 0.32, 0.27]); k.quad('wall', [x + B / 2, 0, -D], [x + B / 2, 0, 0], [x + B / 2, 3.7, 0], [x + B / 2, 3.7, -D], k.uv('block', D, 3.7), [0.34, 0.32, 0.27]);
        for (const e of [-1, 1]) k.quad('front', [x + e - 0.15, 3.66, -D + 1], [x + e + 0.15, 3.66, -D + 1], [x + e + 0.15, 3.66, -1], [x + e - 0.15, 3.66, -1], GLOW, [1.5, 1.5, 1.4]); // strip lights
        const lift = k.r(60 + q) < 0.55 ? 1.45 : 0.05; if (lift > 1) for (const e of [-1, 1]) { k.box(x + e * 1.35, 0, -D / 2, 0.3, 3.2, 0.36, 'plain', c); k.box(x + e * 0.8, lift + 0.1, -D / 2, 1, 0.1, 0.14, 'plain', DARK, 'fbtu'); } // a two-post lift
        inside(k, x, lift, -D / 2 - 0.2, k.r(70 + q) < 0.5 ? 0 : Math.PI, ['hatch', 'sedan', 'coupe', 'wagon'][Math.floor(k.r(80 + q) * 4)], [[0.5, 0.06, 0.04], [0.08, 0.16, 0.3], [0.5, 0.47, 0.4], [0.06, 0.07, 0.08], [0.5, 0.33, 0.08]][Math.floor(k.r(90 + q) * 5)]);
        k.box(x + W * 0.36, 0, -D + 0.4, 0.8, 1.05, 0.5, 'plain', [0.45, 0.04, 0.03]); k.pane(at.ad(q % 4), x - 0.9, 1.5, -D + 0.03, 1.1, 1.1); for (let t = 0; t < 4; t++) k.drum(x - W * 0.4, t * 0.22, -D + 0.5, 0.33, 0.33, 0.2, 9, 'plain', [0.035, 0.034, 0.032]);
      }
      const W = Math.min(w * 0.72, 12); k.sign(k.r(7) < 0.75 ? 1 : 9, 0, h + 0.15, 0.3, W, W / 9); if (k.fine) for (const e of [-0.38, 0.38]) k.flood(W * e, h + 1.6);
    });
    k.parapet(w, d, H - 0.9, { t: 'plain', col: c, out: 0.12, h: 0.9 }); k.plant(w, d, h, { big: 0.9 });
  },
  dealer(k, b, H) { // new cars: a glass hall, a canopy, and rows of stock out front under bunting
    const { w, d } = b, c = [0.07, 0.15, 0.3], W = w * 0.66, h = H - 0.9, D = 6;
    k.sides(w, d, (i, L) => { if (i) k.service(L, H, 'clad', PALE, i); });
    k.in(0, 0, d / 2, 0, () => {
      k.in(w / 2 - (w - W) / 2, 0, 0, 0, () => k.lobby(w - W, h, { wall: 'plain', col: PALE, canopy: false }));
      k.in(-(w - W) / 2, 0, 0, 0, () => { const n = Math.round(W / 4.2); k.flat(0, 0.1, -D / 2, W, D, 'tile', [0.62, 0.6, 0.55]); k.flat(0, h - 0.5, -D / 2, W, D, 'plain', [0.6, 0.58, 0.52], -1); k.wall(-W / 2, 0, -D, W, h, 'plain', [0.55, 0.52, 0.46]); for (const s of [1, -1]) k.quad('wall', [(s * W) / 2, 0, s > 0 ? -D : 0], [(s * W) / 2, 0, s > 0 ? 0 : -D], [(s * W) / 2, h, s > 0 ? 0 : -D], [(s * W) / 2, h, s > 0 ? -D : 0], k.uv('plain', D, h), [0.5, 0.47, 0.42]);
        for (let i = 0; i <= n; i++) k.box((i / n - 0.5) * W, 0, 0, 0.14, h, 0.2, 'plain', [0.5, 0.5, 0.48], 'fblr'); k.box(0, 2.9, 0, W, 0.1, 0.12, 'plain', [0.5, 0.5, 0.48], 'fbtu'); k.box(0, 0, 0, W, 0.16, 0.3, 'plain', CONC, 'ft'); // glass hall: mullions only, so the cars inside show
        for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * W; k.quad('front', [x - 1.2, h - 0.52, -4.4], [x + 1.2, h - 0.52, -4.4], [x + 1.2, h - 0.52, -1.2], [x - 1.2, h - 0.52, -1.2], GLOW, [1.3, 1.3, 1.25]); if (i % 2 === 0) inside(k, x, 0.1, -3, 0.5 - (i % 4) * 0.4, ['coupe', 'sedan', 'suv', 'wagon'][(i / 2) % 4], [[0.5, 0.04, 0.03], [0.08, 0.18, 0.4], [0.55, 0.53, 0.48], [0.5, 0.34, 0.06]][(i / 2) % 4]); else k.pane(at.ad(i % 4), x - 0.8, 1, -D + 0.04, 1.6, 1.6); } });
      k.box(0, h, 0.7, w + 0.4, 0.9, 2, 'plain', PALE, 'fblrtu'); k.box(0, h + 0.1, 1.72, w + 0.5, 0.16, 0.06, 'plain', c, 'f'); k.sign(15, -(w - W) / 2, h + 0.95, 1.2, 10, 1.25);
    });
    k.flat(0, H, 0, w, d, 'gravel', [0.34, 0.32, 0.29]); k.plant(w, d, H, { big: 1.1 });
    yard(k, b, (y, z) => {
      for (let x = -w / 2 + 2; x < w / 2 - 1; x += 2.9) for (const q of [5.4, 11.6]) mark(k, y, x, z + q, 0.1, 4.8);
      const px = -w / 2 + 1.4, pz = z + b.yard - 0.9; pylon(k, px, pz, y(px, pz), 6.2, () => { k.box(0, 0, 0, 4.6, 1.5, 0.4, 'plain', c, 'flrtu'); k.sign(15, 0, 0.5, 0.26, 4.3, 0.56); });
      for (const x of [-w / 2 + 1.4, w / 2 - 1.4]) for (const q of [b.yard - 0.9, 1.6]) k.box(x, y(x, z + q), z + q, 0.1, 5.6, 0.1, 'plain', [0.55, 0.54, 0.5], 'fblr');
      if (k.fine) { const line = (a, e) => { const n = Math.round(Math.hypot(e[0] - a[0], e[2] - a[2]) / 0.62); for (let i = 0; i < n; i++) { const P = (t) => [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t - 4 * t * (1 - t) * 0.9, a[2] + (e[2] - a[2]) * t], p = P(i / n), q = P((i + 0.7) / n), o = [(p[0] + q[0]) / 2, p[1] - 0.42, (p[2] + q[2]) / 2], col = [[0.6, 0.05, 0.04], [0.75, 0.72, 0.64], [0.06, 0.16, 0.42], [0.7, 0.45, 0.05]][i % 4]; k.quad('wall', o, q, p, o, k.uv('plain', 0.4, 0.4), col); k.quad('wall', o, p, q, o, k.uv('plain', 0.4, 0.4), col); } }, T = (x, q) => [x, y(x, z + q) + 5.5, z + q], f = b.yard - 0.9, X = w / 2 - 1.4; line(T(-X, f), T(X, f)); line(T(-X, 1.6), T(-X, f)); line(T(X, 1.6), T(X, f)); } // bunting
    });
  },
  block(k, b, H) { // two to four storeys of shops and offices, each with its own top
    const { w, d } = b, st = k.pick(1, ['loft', 'buffbrick', 'stucco', 'redbrick', 'frame', 'punched', 'stucco']), s = styleOf[st], base = 4.3, top = k.r(8);
    k.tint = k.pick(5, [[1, 1, 1], [0.86, 0.94, 0.9], [1.1, 0.9, 0.74], [1.05, 1.02, 0.86], [0.78, 0.86, 0.92]]); const col = mul(mul(s.rgb, k.tint), 0.85), cc = k.pick(12, [[0.6, 0.55, 0.45], [0.16, 0.26, 0.26], [0.42, 0.2, 0.13], [0.7, 0.66, 0.56]]);
    k.trim2 = cc; ground(k, w, d, base, s.wall, col, (L) => k.shops(L, base, { wall: 'plain', col: cc, awn: 0.6 }), k.r(22) > 0.5);
    k.in(0, base, 0, 0, () => k.tier(st, w, d, H - base));
    if (top < 0.25) { gable(k, w, d, H, d * 0.22, { col: [0.32, 0.2, 0.14], end: s.wall, endCol: col, eave: 0.6 }); return; }
    k.parapet(w, d, H, { col: cc, out: 0.45 }); k.plant(w, d, H, { big: 0.8 });
    if (top < 0.6) k.in(0, H, d / 2 - 0.2, 0, () => { k.box(0, 0, 0, w * 0.42, 2.3, 0.5, s.wall, col); k.box(0, 2.3, 0, w * 0.46, 0.35, 0.8, 'plain', cc, 'fblrtu'); if (top < 0.42) k.roof(w * 0.42, [[0.3, 2.65], [0, 3.8], [-0.3, 2.65]], { t: 'plain', col: cc, over: 0, end: 'plain' }); }); // raised false front
    if (top > 0.75) k.in(0, H + 1, d / 2 - 1.4, 0, () => { const W = Math.min(w * 0.7, 12); for (const e of [-1, 0, 1]) k.box(e * W * 0.4, -1, -0.3, 0.16, 2.6, 0.16, 'plain', DARK, 'fblr'); k.sign(Math.floor(k.r(7) * SHOPS.length), 0, 0.5, 0, W); }); // sign on the roof
  },
  parking(k, b, H) { // open decks, ramp core, big vertical sign
    const { w, d } = b, col = mul(styleOf.deck.rgb, k.pick(5, [0.9, 1.05, 0.75])); k.tint = k.pick(5, [0.9, 1.05, 0.75].map((v) => [v, v, v]));
    k.sides(w, d, (i, L) => { if (i) return k.wall(-L / 2, 0, 0, L, 3.6, 'block', col); k.wall(-L / 2, 2.9, 0, L, 0.7, 'conc', col); k.pane(at.door('roller'), -L / 2 + 1, 0, -0.6, 7, 2.9, [0.3, 0.3, 0.3]); for (const x of [-L / 2 + 0.5, -L / 2 + 8.5, L / 2 - 0.5]) k.box(x, 0, -0.3, 1, 2.9, 0.7, 'conc', col, 'flr'); k.in(4.5, 0, 0, 0, () => k.shops(L - 10.4, 3.6, { board: 0.7, col })); k.box(-L / 2 + 4.5, 2.4, 0.2, 6.6, 0.24, 0.24, 'stripes', [0.7, 0.45, 0.06], 'flrtu'); });
    k.in(0, 3.6, 0, 0, () => k.tier('deck', w, d, H - 3.6 - 1.2)); k.flat(0, H - 1.15, 0, w, d, 'conc', [0.34, 0.32, 0.29]); k.sides(w, d, (i, L) => k.box(0, H - 1.2, -0.15, L, 1.2, 0.3, 'conc', col, 'fbt'));
    k.box(w / 2 - 3, 0, d / 2 + 0.2, 5.4, H + 3.4, 3, 'conc', mul(col, 0.8)); k.in(w / 2 - 3, 0, d / 2 + 1.7, 0, () => { k.pane(at.strip('PARKING'), -1.1, H - 6, 0.04, 2.2, 8.8); k.pane(at.door('service'), -0.6, 0, 0.03, 1.2, 2.2); }); for (const e of [-0.25, 0.1]) k.box(w * e, H - 1.2, 0, 0.2, 5, 0.2, 'plain', DARK, 'fblr');
  },
  // ---------- suburbs ----------
  house(k, b, H) {
    const { w, d } = b, t = k.pick(5, [[1, 1, 1], [0.72, 0.8, 0.84], [0.95, 0.82, 0.6], [0.7, 0.75, 0.6], [0.8, 0.46, 0.36], [0.98, 0.95, 0.82]]), roof = k.pick(6, [[0.26, 0.14, 0.09], [0.16, 0.15, 0.145], [0.3, 0.2, 0.13], [0.15, 0.18, 0.16]]), brick = k.r(7) < 0.28, st = brick ? 'redbrick' : 'house', plan = k.r(8), trim = [0.8, 0.76, 0.67];
    k.tint = brick ? [1.05, 1, 0.95] : t; k.trim2 = k.pick(12, [[0.08, 0.13, 0.11], [0.2, 0.06, 0.05], [0.07, 0.09, 0.15]]);
    const rise = 2.6 + k.r(9) * 1.4, wing = plan < 0.6, mainW = wing ? w * 0.66 : w, side = k.r(10) < 0.5 ? -1 : 1, X = wing ? side * (w - mainW) / 2 : 0, o = { t: 'shingle', col: roof, end: brick ? 'brick' : 'siding', endCol: mul(styleOf[st].rgb, k.tint) };
    k.in(X, 0, 0, 0, () => {
      k.tier(st, mainW, d, H); gable(k, mainW, d, H, rise, { ...o, eave: 0.5 });
      k.in(0, 0, d / 2, 0, () => { // porch
        const pw = plan < 0.35 ? mainW * 0.9 : 3.4, px = plan < 0.35 ? 0 : (k.r(13) - 0.5) * (mainW - 4);
        k.pane(at.door('house'), px - 0.62, 0.02, 0.03, 1.24, 2.45);
        k.box(px, -0.7, 0.95, pw, 0.72, 1.9, 'planks', [0.45, 0.4, 0.33], 'flrt'); k.quad('wall', [px - pw / 2 - 0.2, 2.75, 2.1], [px + pw / 2 + 0.2, 2.75, 2.1], [px + pw / 2 + 0.2, 3.35, 0], [px - pw / 2 - 0.2, 3.35, 0], k.uv('shingle', pw, 2), roof); k.box(px, 2.6, 2, pw + 0.4, 0.16, 0.14, 'plain', trim, 'flru');
        if (k.fine) { const n = Math.max(1, Math.round(pw / 2.6)); for (let i = 0; i <= n; i++) k.box(px + (i / n - 0.5) * (pw - 0.2), 0, 1.8, 0.16, 2.65, 0.16, 'plain', trim, 'fblr'); if (pw > 5) for (const q of [-1, 1]) k.rail(px + q * (pw / 4 + 0.5), 0, 1.8, pw / 2 - 1.2, 0.8, trim); for (const q of [0, 1]) k.box(px, -0.7, 2.1 + q * 0.3, 1.5, 0.45 - q * 0.22, 0.32, 'plain', CONC, 'flrt'); k.lamp(px + 0.95, 2.1); }
      });
      if (k.r(14) < 0.75) { k.box(-side * mainW * 0.32, H * 0.5, -d * 0.12, 0.95, H * 0.5 + rise + 0.7, 0.8, 'brick', [0.36, 0.15, 0.09]); if (k.fine) k.box(-side * mainW * 0.32, H + rise + 0.7, -d * 0.12, 1.15, 0.2, 1, 'plain', CONC, 'fblrtu'); }
      if (plan > 0.45) for (const q of plan > 0.75 ? [-1, 1] : [0]) k.in(q * mainW * 0.25, H + 0.35, d * 0.27, 0, () => { k.box(0, 0, 0, 1.9, 1.5, 2.2, brick ? 'siding' : 'siding', trim, 'flr'); k.pane(at.door('office'), -0.6, 0.3, 1.12, 1.2, 1); k.in(0, 1.5, 0, Math.PI / 2, () => k.roof(2.2, [[1.15, -0.1], [0, 0.8], [-1.15, -0.1]], { t: 'shingle', col: roof, over: 0.1, end: 'siding', endCol: trim })); }); // dormers
      if (k.fine) for (const q of [-1, 1]) k.pipe(q * (mainW / 2 - 0.12), 0, H, 0.05, trim);
    });
    if (wing) k.in(-side * mainW / 2, 0, d * 0.06, 0, () => { // garage wing
      const W = w - mainW, D = d * 0.72; k.sides(W, D, (i, L) => k.wall(-L / 2, 0, 0, L, 3, brick ? 'brick' : 'siding', o.endCol)); k.in(0, 3, 0, Math.PI / 2, () => k.roof(D, [[W / 2 + 0.3, -0.2], [0, 1.7], [-W / 2 - 0.3, -0.2]], { ...o, over: 0.4 }));
      k.pane(at.door('roller'), -W / 2 + 0.5, 0, D / 2 + 0.03, W - 1, 2.4, [1.2, 1.16, 1.06]);
    });
  },
  plaza(k, b, H) { // strip of shops behind their own car park
    const { w, d } = b, h = H - 1, col = k.pick(5, [[0.62, 0.53, 0.4], [0.48, 0.26, 0.17], [0.6, 0.58, 0.5]]), n = Math.round(w / 6.6);
    k.sides(w, d, (i, L) => (i ? k.service(L, H, 'block', col, i) : k.shops(L, h, { wall: 'stone', col, n, awn: 0, signs: false }))); k.parapet(w, d, H, { t: 'plain', col, out: 0.1 }); k.plant(w, d, H, { big: 1.3 });
    k.in(0, 0, d / 2, 0, () => { // covered walk, with a gabled tower over the anchor shop
      k.box(0, h - 0.15, 1.35, w, 0.9, 2.7, 'plain', mul(col, 1.15), 'flrtu'); for (let i = 0; i <= n; i++) k.box((i / n - 0.5) * (w - 0.6), 0, 2.4, 0.42, h, 0.42, 'stone', col, 'fblr');
      for (let i = 0; i < n; i++) k.sign((Math.floor(k.r(7) * 24) + i * 7) % 24, ((i + 0.5) / n - 0.5) * w, h - 0.02, 2.76, 5, 0.66);
      const x = (k.r(9) < 0.5 ? -1 : 1) * w * 0.28; k.box(x, h + 0.7, 0.9, 8, 2.4, 3.8, 'stucco', PALE, 'fblr'); k.in(x, h + 3.1, 0.9, Math.PI / 2, () => k.roof(4.4, [[4.4, -0.2], [0, 2], [-4.4, -0.2]], { t: 'shingle', col: [0.16, 0.24, 0.2], over: 0.3, end: 'stucco', endCol: PALE })); k.sign(k.pick(24, shopsOf('food')), x, h + 1.3, 2.86, 7);
    });
    yard(k, b, (y, z) => {
      for (let x = -w / 2 + 2; x < w / 2 - 1; x += 2.8) mark(k, y, x, z + 6.4, 0.12, 5);
      k.box(0, y(0, z + 9.5) - 0.3, z + 10.6, w * 0.5, 0.5, 1.2, 'conc', CONC); if (k.fine) for (const q of [-0.2, 0, 0.2]) k.drum(w * q, y(0, z + 10) + 0.2, z + 10.6, 0.7, 0.4, 0.9, 7, 'gravel', [0.1, 0.15, 0.05]);
      const px = w / 2 - 1.5, pz = z + b.yard - 1; pylon(k, px, pz, y(px, pz), 6.4, () => { k.box(0, 0, 0, 4.4, 3.2, 0.4, 'plain', [0.12, 0.1, 0.09], 'flrtu'); for (let i = 0; i < 4; i++) k.pane(at.sign((Math.floor(k.r(7) * 24) + i * 7) % 24), -2.1, 0.2 + i * 0.74, 0.22, 4.2, 0.6); });
    });
  },
  diner(k, b) { // chrome-banded diner with a lit roof sign
    const { w, d } = b, r = d / 2;
    k.box(0, 0, 0, w - d * 0.7, 1.1, d, 'tile', [0.42, 0.06, 0.045], 'fb'); for (const s of [0, 1]) k.in((w / 2 - r * 0.7) * (s ? -1 : 1), 0, 0, 0, () => { const n = k.fine ? 14 : 8; k.drum(0, 0, 0, r, r, 1.1, n, 'tile', [0.42, 0.06, 0.045], { from: s ? n / 2 : 0, to: s ? n : n / 2, sx: 0.7, cap: false }); k.drum(0, 1.1, 0, r * 0.985, r * 0.985, 1.9, n, 'plain', [1, 1, 1], { from: s ? n / 2 : 0, to: s ? n : n / 2, sx: 0.7, cap: false, cell: () => at.display('cafe') }); k.drum(0, 3, 0, r, r, 1.2, n, 'steel', [0.72, 0.72, 0.7], { from: s ? n / 2 : 0, to: s ? n : n / 2, sx: 0.7 }); });
    const W = w - d * 0.7; for (const t of [0, Math.PI]) k.in(0, 0, 0, t, () => { const n = Math.round(W / 2.8); for (let i = 0; i < n; i++) k.pane(at.display('cafe'), -W / 2 + (i * W) / n, 1.1, r - 0.08, W / n, 1.9); if (k.fine) for (let i = 0; i <= n; i++) k.box((i / n - 0.5) * W, 1.1, r, 0.12, 1.9, 0.14, 'plain', [0.7, 0.7, 0.68], 'flr'); }); k.box(0, 3, 0, W, 1.2, d, 'steel', [0.72, 0.72, 0.7], 'fbt');
    k.box(0, 0, r + 0.7, 2.8, 3.2, 1.5, 'steel', [0.62, 0.62, 0.6]); k.pane(at.door('shop'), -0.7, 0, r + 1.48, 1.4, 2.4); k.box(0, 3.2, r + 0.9, 3.4, 0.2, 2.2, 'plain', [0.42, 0.06, 0.045], 'flrtu');
    k.in(0, 4.2, r * 0.2, 0, () => { for (const e of [-1, 1]) k.box(e * 1.6, 0, -0.3, 0.16, 1.4, 0.16, 'plain', DARK, 'fblr'); }); for (const t of [0, Math.PI]) k.in(0, 4.7, r * 0.2, t, () => k.sign(k.pick(7, [0, 3, 7, 11]), 0, 0.3, 0.1, 9)); k.box(-w * 0.22, 4.2, -d * 0.2, 2, 1.2, 1.6, 'louvre', CONC);
    yard(k, b, (y, z) => { for (let x = -w / 2 + 1.4; x < w / 2; x += 2.8) if (Math.abs(x) > 2) mark(k, y, x, z + 5.6, 0.12, 4.6); const px = -w / 2 + 1.4, pz = z + b.yard - 0.8; pylon(k, px, pz, y(px, pz), 3.4, () => { k.box(0, 0, 0, 1.7, 5.6, 0.4, 'plain', [0.12, 0.1, 0.09], 'flrtu'); k.pane(at.strip('DINER'), -0.72, 0.15, 0.22, 1.44, 5.3); }); });
  },
  gas(k, b, H) { // service station: kiosk, canopy over two pump islands, price sign
    const { w, d } = b, c = k.pick(5, [[0.5, 0.07, 0.04], [0.06, 0.2, 0.34], [0.6, 0.33, 0.04]]), W = w * 0.8;
    k.sides(W, d, (i, L) => (i ? k.service(L, H, 'block', PALE, i) : k.shops(L, H, { wall: 'plain', col: PALE, names: shopsOf('parts', 'food'), awn: 0, board: 0.8 }))); k.parapet(W, d, H, { t: 'plain', col: c, out: 0.2 }); k.plant(W, d, H, { big: 1.2 });
    yard(k, b, (y, z) => {
      const m = z + 8.5, g = y(0, m); k.box(0, g + 4.9, m, 17, 1, 9, 'plain', PALE, 'fblrtu'); k.box(0, g + 5.1, m, 17.1, 0.36, 9.1, 'plain', c, 'fblr'); for (const e of [-5, 5]) k.pane(GLOW, e - 1.6, g + 4.86, m, 0.01, 0.01);
      for (const e of [-5, 5]) {
        k.quad('front', [e - 2, g + 4.88, m - 3], [e + 2, g + 4.88, m - 3], [e + 2, g + 4.88, m + 3], [e - 2, g + 4.88, m + 3], GLOW, [1.1, 1.1, 1.05]); // canopy lights
        k.box(e, g, m, 1.3, 0.2, 5, 'conc', CONC, 'fblrt'); k.box(e, g, m, 0.4, 5, 0.4, 'plain', PALE, 'fblr'); for (const q of [-1.2, 1.2]) { k.box(e, g + 0.2, m + q, 0.75, 1.6, 0.6, 'plain', c, 'fblrt'); for (const t of [Math.PI / 2, -Math.PI / 2]) k.in(e, g + 0.2, m + q, t, () => k.pane(at.door('office'), -0.24, 0.85, 0.385, 0.48, 0.55)); }
      }
      const px = w / 2 - 1, pz = z + b.yard - 0.8; pylon(k, px, pz, y(px, pz), 5.4, () => { k.box(0, 0, 0, 2.7, 3.9, 0.4, 'plain', c, 'flrtu'); k.plate('GAS', 0, 1.25, 0.22, 2.45); k.pane(at.sign(1), -1.25, 0.3, 0.22, 2.5, 0.7); });
    });
  },
  storage(k, b, H) { // rows of lock-ups
    const { w, d } = b, c = k.pick(5, [[0.5, 0.2, 0.06], [0.08, 0.2, 0.26], [0.16, 0.26, 0.12]]), h = H - 0.5;
    k.sides(w, d, (i, L) => { k.wall(-L / 2, 0, 0, L, h, 'block', PALE); if (i % 2) return; for (let n = Math.floor(L / 3.4), q = 0; q < n; q++) { const x = ((q + 0.5) / n - 0.5) * L; k.box(x, 0, 0.02, 2.6, 2.7, 0.08, 'shutter', c, k.fine ? 'flrt' : 'f'); if (k.fine && i === 0) k.plate(String((q % 6) + 1), x, 2.85, 0.04, 0.5); } });
    k.in(0, h, 0, 0, () => k.roof(w, [[d / 2 + 0.5, 0], [0, 0.8], [-d / 2 - 0.5, 0]], { t: 'clad', col: [0.42, 0.41, 0.38], end: 'clad', endCol: c })); k.in(-w / 2 + 3, h, d / 2 + 0.2, 0, () => { k.box(0, 0, -0.3, 4, 2.6, 0.4, 'plain', c); k.plate('STORAGE', 0, 0.15, -0.08, 2.3); });
  },
  // ---------- waterfront ----------
  hotel(k, b, H) { // balconies, canopy, letters down the corner
    const { w, d } = b, st = k.pick(1, ['hotel', 'hotel', 'stucco', 'deco']), s = styleOf[st], base = 4.8; k.tint = k.pick(5, [[1, 1, 1], [0.8, 0.95, 0.92], [1.06, 0.84, 0.76], [1.08, 1.04, 0.82]]); const col = mul(mul(s.rgb, k.tint), 0.85), cc = [0.72, 0.68, 0.58];
    k.trim2 = [0.1, 0.24, 0.24]; ground(k, w, d, base, 'stucco', col, (L) => k.lobby(L, base, { wall: 'stucco', col }));
    k.in(0, base, 0, 0, () => { const g = k.tier(st, w, d, H - base);
      if (g) k.in(0, 0, d / 2, 0, () => { const solid = k.r(8) < 0.5; for (let j = 0; j < g.m; j++) { if (!k.fine) { if (st === 'hotel') k.box(0, j * g.F - 0.1, 0.55, w * 0.94, solid ? 0.95 : 0.2, 1.1, 'stucco', cc, 'flrtu'); } else for (let i = 0; i < g.n; i++) if (st === 'hotel' || (i + j) % 2) { if (j < 6) k.balcony((i + 0.5) * g.B - w / 2, j * g.F + 0.12, g.B * 0.84, solid, cc); else k.box((i + 0.5) * g.B - w / 2, j * g.F - 0.06, 0.55, g.B * 0.84, solid ? 1 : 0.2, 1.1, 'stucco', cc, 'flrtu'); } } }); });
    k.parapet(w, d, H, { t: 'plain', col: cc, out: 0.5 }); k.plant(w, d, H);
    k.in(0, 0, d / 2, 0, () => k.blade(at.strip('HOTEL'), -w / 2 + 0.6, Math.min(base + 1.4, H - 9), 1.9, Math.min(H - base - 1, 9))); if (k.r(9) > 0.5) k.drum(w * 0.3, H + 0.6, d * 0.2, 2.6, 2.6, 2.6, 8, 'stucco', col), k.drum(w * 0.3, H + 3.2, d * 0.2, 3, 0.1, 2, 8, 'shingle', [0.4, 0.16, 0.09]);
  },
  // ---------- industry ----------
  mill(k, b, H) { // brick warehouse: grid windows, loading doors, stepped gable or north-light roof
    const { w, d } = b, col = mul(styleOf.mill.rgb, 0.85), h = Math.max(H - 1, 6), top = k.r(8); k.tint = k.pick(5, [[1, 1, 1], [0.8, 0.76, 0.74], [1.2, 1.1, 0.94]]); const c = mul(col, k.tint);
    k.sides(w, d, (i, L) => { if (i) return k.service(L, 4.6, 'brick', c, i); k.wall(-L / 2, 3.7, 0, L, 0.9, 'brick', c); const n = Math.max(2, Math.round(L / 5.4)); for (let q = 0; q < n; q++) { const x = ((q + 0.5) / n - 0.5) * L, M = L / n; const door = q % 3 === Math.floor(k.r(9) * 3); k.pane(at.door(door ? 'service' : 'dock'), x - M / 2 + 0.7, 0, k.fine ? -0.4 : 0, M - 1.4, 3.7); k.box(x - M / 2 + 0.35, 0, -0.18, 0.7, 3.7, 0.5, 'brick', c, 'flr'); k.box(x + M / 2 - 0.35, 0, -0.18, 0.7, 3.7, 0.5, 'brick', c, 'flr'); if (k.fine) { k.box(x, 3.5, 0.12, M - 1.1, 0.35, 0.3, 'steel', [0.2, 0.12, 0.08], 'flrtu'); k.lamp(x, 4.3, 0.3); } } });
    k.box(0, 4.45, 0, w + 0.3, 0.3, d + 0.3, 'plain', mul(c, 1.3), 'fblrtu'); if (h > 7) k.in(0, 4.6, 0, 0, () => k.tier('mill', w, d, h - 4.6));
    k.in(0, h, d / 2 + 0.7, 0, () => { const W = Math.min(w * 0.55, 13); k.sign(k.pick(7, shopsOf('parts')), 0, 0, 0, W, W / 8); }); // name along the roof edge
    if (top < 0.4) { gable(k, w, d, h, d * 0.16, { col: [0.3, 0.27, 0.24], t: 'clad', end: 'brick', endCol: c, eave: 0.2 }); for (const s of [-1, 1]) for (const [q, y] of [[0.4, 1.2], [0.24, 2.3], [0.09, d * 0.16 + 0.9]]) k.box(s * w / 2, h - 0.6, 0, 0.5, y + 0.6, d * q * 2.2, 'brick', c); } else { k.parapet(w, d, h, { col: mul(c, 1.2), out: 0.4, h: 1.4 }); k.plant(w, d, h, { tank: top > 0.65, big: 0.7 }); }
  },
  shed(k, b, H) { // freight warehouse with raised docks
    const { w, d } = b, c = k.pick(5, [[0.5, 0.49, 0.44], [0.27, 0.36, 0.4], [0.46, 0.27, 0.16], [0.52, 0.48, 0.35], [0.24, 0.32, 0.25]]), h = H - 1.4, n = Math.max(2, Math.round((w - 8) / 5.6)), top = k.r(8), roof = [0.4, 0.385, 0.35], docks = k.r(9) < 0.65; k.tint = mul(c, [1.9, 1.9, 2]);
    k.sides(w, d, (i, L) => { k.wall(-L / 2, 0, 0, L, 1.6, 'block', [0.42, 0.4, 0.35]); k.wall(-L / 2, 1.6, 0, L, h - 1.6, 'clad', c); if (h > 8.4) k.in(0, h - 3, 0.12, 0, () => k.quad('front', [-L / 2 + 1, 0.4, 0], [L / 2 - 1, 0.4, 0], [L / 2 - 1, 1.9, 0], [-L / 2 + 1, 1.9, 0], stripUv(L - 2), [0.9, 0.9, 0.85]));
      if (i === 0) for (let q = 0; q < n; q++) { const x = -L / 2 + 7.4 + ((q + 0.5) * (L - 8)) / n; if (docks) { k.pane(at.door('dock'), x - 1.7, 1.1, 0.06, 3.4, 3.6); if (k.fine) { for (const e of [-1, 1]) { k.box(x + e * 1.95, 1.1, 0.25, 0.42, 3.7, 0.5, 'plain', DARK, 'flr'); k.box(x + e * 1.2, 0.5, 0.2, 0.3, 0.6, 0.4, 'plain', DARK, 'flrt'); } k.box(x, 4.8, 0.7, 4.4, 0.16, 1.5, 'clad', c, 'flrtu'); } } else { k.box(x, 0, 0.04, 4.4, 4.6, 0.14, 'shutter', [0.52, 0.33, 0.14], k.fine ? 'flrt' : 'f'); if (k.fine) for (const e of [-1, 1]) k.box(x + e * 2.5, 0, 0.7, 0.24, 1.1, 0.24, 'plain', [0.7, 0.48, 0.05], 'fblrt'); } k.plate(String((q % 6) + 1), x + 2.5, docks ? 5 : 4.7, 0.05, 0.9); if (k.fine) k.lamp(x, docks ? 5.5 : 5.2, 0.3); }
      if (i === 0) { k.box(-L / 2 + 2.6, 0, 0.6, 4, 3.1, 1.2, 'plain', PALE); k.pane(at.door('office'), -L / 2 + 0.9, 0.05, 1.23, 2, 2.4); k.pane(at.door('service'), -L / 2 + 3.2, 0.02, 1.23, 1.1, 2.2); const W = Math.min(10, w * 0.4); k.in(0, 0, 0.2, 0, () => k.sign(k.pick(7, shopsOf('parts')), 0, h - 2.7, 0.05, W, W / 8)); } else if (k.fine) { k.pipe(L / 2 - 1, 0, h); k.pipe(-L / 2 + 1, 0, h); k.pane(at.door('service'), 2, 0, 0.05, 1.1, 2.2); } });
    if (docks && k.fine) k.box(3.8, 0, d / 2 + 0.2, w - 9, 1.1, 0.4, 'conc', CONC, 'ft');
    const o = { t: 'clad', col: roof, end: 'clad', endCol: c, over: 0.3 };
    if (top < 0.35) vault(k, w, d, h, 3.4, o); else if (top < 0.7) { gable(k, w, d, h, 2.4, o); if (k.fine) for (let x = -w / 2 + 6; x < w / 2 - 4; x += 8) { k.drum(x, h + 2.2, 0, 0.45, 0.45, 0.8, 8, 'metal', roof); k.drum(x, h + 3, 0, 0.7, 0.3, 0.35, 8, 'metal', roof); } } else { gable(k, w, d, h, 1.9, o); k.in(0, h + 1.3, 0, 0, () => { k.box(0, 0, 0, w * 0.8, 1.7, 4, 'louvre', mul(c, 0.8), 'fblr'); k.in(0, 1.7, 0, 0, () => k.roof(w * 0.8, [[2.4, 0], [0, 0.8], [-2.4, 0]], o)); }); } // raised vent along the ridge
  },
  factory(k, b, H) { // saw-tooth roof, chimney, silo, pipework
    const { w, d } = b, brick = k.r(5) < 0.5, col = brick ? mul(styleOf.mill.rgb, 0.8) : [0.36, 0.38, 0.36], h = H - 3, n = Math.max(3, Math.round(w / 8)); k.tint = brick ? [0.9, 0.86, 0.82] : [0.6, 0.66, 0.66];
    k.sides(w, d, (i, L) => { if (i === 0) { const st = brick ? 'mill' : 'clerestory'; k.wall(-L / 2, 0, 0, L, 1.2, 'block', CONC); k.in(0, 1.2, 0, 0, () => k.facade(st, L, h - 1.2, { low: true })); for (const x of [-L * 0.3, L * 0.18]) { k.box(x, 0, 0.12, 5.4, 4.9, 0.3, 'conc', CONC, 'flrt'); k.box(x, 0, 0.2, 4.6, 4.5, 0.22, 'shutter', [0.34, 0.16, 0.08], 'flrt'); } } else { k.wall(-L / 2, 0, 0, L, h, brick ? 'brick' : 'clad', col); if (k.fine) for (let y = 3; y < h - 1; y += 3) k.box(0, y, 0.25, L - 3, 0.3, 0.3, 'rust', [0.4, 0.26, 0.16], 'ftu'); } });
    for (let i = 0; i < n; i++) k.in(((i + 0.5) / n - 0.5) * w, h, 0, Math.PI / 2, () => { const W = w / n; k.roof(d, [[W / 2, 0], [-W / 2, 3], [-W / 2, 0]], { t: 'clad', col: [0.36, 0.345, 0.32], over: 0, end: brick ? 'brick' : 'clad', endCol: col }); k.in(0, 0, -W / 2 - 0.05, Math.PI, () => k.quad('front', [-d / 2 + 0.6, 0.4, 0], [d / 2 - 0.6, 0.4, 0], [d / 2 - 0.6, 2.6, 0], [-d / 2 + 0.6, 2.6, 0], stripUv(d))); });
    const s = k.r(7) < 0.5 ? -1 : 1, x = s * (w / 2 - 3.4), z = -d / 2 + 4; k.drum(x, 0, z, 1.9, 1.2, H + 16, k.fine ? 14 : 8, 'brick', [0.42, 0.18, 0.11]); k.drum(x, H + 13, z, 1.42, 1.38, 1.4, k.fine ? 14 : 8, 'plain', PALE, { cap: false });
    k.drum(-x, 0, z - 0.6, 2.4, 2.4, H + 3.4, k.fine ? 16 : 8, 'metal', [0.5, 0.49, 0.45]); k.drum(-x, H + 3.4, z - 0.6, 2.4, 0.4, 1.6, k.fine ? 16 : 8, 'metal', [0.44, 0.43, 0.4]); if (k.fine) { k.box(0, h + 3.2, z, w - 7, 0.55, 0.55, 'rust', [0.5, 0.3, 0.18], 'fbtu'); for (const q of [-0.25, 0, 0.25]) k.box(w * q, h, z, 0.2, 3.3, 0.2, 'plain', DARK, 'fblr'); }
  },
  tanks(k, b, H) { // storage tanks in a walled bund, with a pipe bridge
    const { w, d } = b, n = Math.max(2, Math.round(w / 11)), r = Math.min(w / n / 2 - 0.5, d / 2 - 0.8), seg = k.fine ? 20 : 10;
    k.sides(w, d, (i, L) => k.box(0, -0.6, -0.15, L, 1.7, 0.3, 'conc', CONC, 'fbt'));
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w, h = H * (0.72 + k.r(20 + i) * 0.28), c = k.pick(30 + i, [[0.66, 0.63, 0.55], [0.5, 0.48, 0.42], [0.56, 0.4, 0.28]]);
      k.drum(x, -0.4, 0, r, r, h, seg, 'rust', c, { cap: false }); k.drum(x, h - 0.4, 0, r, 0.1, 1.1, seg, 'metal', mul(c, 0.9));
      if (k.fine) { for (const q of [0.33, 0.66, 0.99]) k.drum(x, h * q - 0.4, 0, r + 0.07, r + 0.07, 0.14, seg, 'plain', mul(c, 0.7), { cap: false }); for (let a = 0; a < 16; a++) { const t = -0.5 + a * 0.12, y = (h * a) / 16; k.in(x + Math.sin(t) * (r + 0.4), y, Math.cos(t) * (r + 0.4), t, () => { k.box(0, 0, 0, 0.9, 0.06, 0.8, 'louvre', DARK, 'flrtu'); k.box(0.4, 0, 0.36, 0.05, 1.5, 0.05, 'plain', DARK, 'flr'); }); } } } // stair winding round
    for (const y of [2.6, 3.1]) k.box(0, y, d / 2 - 0.5, w, 0.32, 0.32, 'rust', [0.44, 0.3, 0.2], 'fbtu'); for (let i = 0; i <= n; i++) k.box((i / n - 0.5) * (w - 0.6), 0, d / 2 - 0.5, 0.26, 3.6, 0.26, 'steel', DARK, 'fblr');
  },
  depot(k, b, H) { // rail freight shed: platform, deep canopy, big sign
    const { w, d } = b, c = [0.42, 0.18, 0.11], h = H - 1; k.tint = [0.95, 0.9, 0.86];
    k.sides(w, d, (i, L) => { k.wall(-L / 2, 0, 0, L, 1.1, 'stone', CONC); if (i % 2) return k.in(0, 1.1, 0, 0, () => k.facade('mill', L, h - 1.1)); k.wall(-L / 2, 1.1, 0, L, h - 1.1, 'brick', c); for (let q = 0, n = Math.round(L / 6.5); q < n; q++) { const x = ((q + 0.5) / n - 0.5) * L; k.box(x, 1.1, 0.06, 3.4, 3.4, 0.16, 'planks', [0.12, 0.22, 0.18], 'flrt'); k.box(x, 1, 2.3, 0.22, 4, 0.22, 'steel', DARK, 'fblr'); k.quad('wall', [x - L / n / 2, 4.9, 3.6], [x + L / n / 2, 4.9, 3.6], [x + L / n / 2, 5.6, 0], [x - L / n / 2, 5.6, 0], k.uv('clad', L / n, 3.6), [0.24, 0.23, 0.21]); } k.box(0, 0, 1.4, L, 1.1, 2.8, 'conc', CONC, 'flrt'); k.box(0, 4.7, 3.6, L, 0.3, 0.12, 'plain', PALE, 'fblrtu'); });
    gable(k, w, d, h, d * 0.24, { t: 'shingle', col: [0.17, 0.16, 0.155], end: 'brick', endCol: c, eave: 0.4 }); for (const s of [0, Math.PI]) k.in(0, h + 0.2, 0, s, () => { for (const e of [-1.4, 1.4]) k.plate('FREIGHT', e * 2.2, -0.1, d / 2 + 0.6, 1.4); });
    k.box(0, h + d * 0.18, 0, 3, 2.4, 3, 'planks', PALE); k.drum(0, h + d * 0.18 + 2.4, 0, 2.6, 0.05, 1.8, 4, 'shingle', [0.17, 0.16, 0.155], { turn: Math.PI / 4 });
  },
};
// A long band of factory glazing, m metres long
const stripUv = (m) => [65, 64 * 3 + 1.115, 65 + m / 20, 64 * 3 + 1.225];

// ---------- the portfolio's own buildings ----------
// Each returns where its name goes: boxes in the building's frame.
const letters = (y, z, w, x = 0) => ({ x, y, z, w, h: w / 4, d: 0.4 });
export const LANDMARKS = {
  tower(k, p) { // Mihir Tower: bronze shaft stepping up to a lit crown and spire
    const { w, d } = p, gold = [0.8, 0.5, 0.16], stone = [0.34, 0.3, 0.24], base = 9; k.tint = [0.95, 0.9, 0.84];
    k.sides(w, d, (i, L) => k.lobby(L, base, { col: stone, bay: 5.6, canopy: i === 0 }));
    k.box(0, base - 0.3, 0, w + 0.8, 0.7, d + 0.8, 'cornice', gold);
    let y = base; const T = p.h / 96, two = 70 * T; for (const [q, top] of [[1, 46 * T], [0.84, two], [0.66, 88 * T]]) { const W = w * q, D = d * q; k.in(0, y, 0, 0, () => k.tier('bronze', W - 0.6, D - 0.6, top - y)); k.sides(W, D, (i, L) => { for (const e of [-1, 1]) k.box(e * (L / 2 - 1.1), y, -0.5, 2.2, top - y + 1.6, 1.4, 'stone', stone, 'flrt'); k.box(0, y, -0.4, 1.4, top - y + 2.6, 1.2, 'stone', stone, 'flrt'); for (const e of [-1, 1]) k.pane(GLOW, e * (L / 2 - 1.1) - 0.12, y + 1, 0.22, 0.24, top - y - 2, [1, 0.72, 0.4]); }); k.parapet(W, D, top, { col: gold, out: 0.4 }); y = top; }
    for (const [r, h, c] of [[8.4, 4, stone], [6.6, 4, gold], [4.6, 5, stone]]) { k.drum(0, y, 0, r, r * 0.9, h, 8, 'stone', c, { turn: Math.PI / 8 }); k.drum(0, y + h - 0.9, 0, r * 0.94, r * 0.94, 0.6, 8, 'plain', [1.1, 0.8, 0.45], { turn: Math.PI / 8, cap: false, cell: () => GLOW }); y += h; }
    k.drum(0, y, 0, 3.6, 0.3, 9, 8, 'metal', gold); k.box(0, y + 8, 0, 0.36, 20, 0.36, 'plain', PALE, 'fblr'); k.box(0, y + 27, 0, 0.6, 0.6, 0.6, 'plain', [1.5, 0.3, 0.1]);
    return [letters(46 * T + 1.4, d / 2 + 0.7, 24), letters(9.6, d / 2 + 0.9, 15), { x: 0, y: two + 2.4, z: -(d * 0.33) - 0.6, w: 18, h: 4.5, d: 0.4 }];
  },
  police(k, p) { // Rap Sheet Records: civic hall with columns
    const { w, d, h } = p; k.tint = [1, 0.96, 0.88]; k.sides(w, d, (i, L) => { k.wall(-L / 2, 0, 0, L, 2, 'stone', CONC); }); k.in(0, 2, 0, 0, () => k.tier('deco', w, d, h - 2)); k.parapet(w, d, h, { col: PALE, out: 0.7, h: 1.6 }); k.plant(w, d, h, { mast: true });
    return portico(k, d, PALE, 12.8);
  },
  campus(k, p) { // Rosewood University: brick range with a clock tower
    const { w, d, h } = p, c = mul(styleOf.redbrick.rgb, 0.85); k.tint = [1, 1, 1]; k.tier('redbrick', w, d, h - 3); gable(k, w, d, h - 3, 5, { t: 'shingle', col: [0.17, 0.16, 0.155], end: 'brick', endCol: c });
    k.box(0, 0, -d / 2 + 5, 8, h + 14, 8, 'brick', c); for (const t of [0, 1, 2, 3]) k.in(0, h + 7, -d / 2 + 5, (t * Math.PI) / 2, () => { k.in(0, 0, 4.05, 0, () => { k.in(0, 3, 0, 0, () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, b = ((i + 1) / 12) * 6.2832; k.quad('front', [0, 0, 0.04], [Math.sin(b) * 2.3, Math.cos(b) * 2.3, 0.04], [Math.sin(a) * 2.3, Math.cos(a) * 2.3, 0.04], [0, 0, 0.04], GLOW, [0.95, 0.9, 0.8]); } k.box(0, 0, 0.08, 0.2, 1.8, 0.05, 'plain', DARK, 'f'); k.box(0.6, -0.1, 0.08, 1.3, 0.2, 0.05, 'plain', DARK, 'f'); }); }); });
    k.box(0, h + 14, -d / 2 + 5, 9, 0.8, 9, 'cornice', PALE, 'fblrtu'); k.drum(0, h + 14.8, -d / 2 + 5, 5.6, 0.1, 11, 4, 'shingle', [0.14, 0.26, 0.22], { turn: Math.PI / 4 });
    return portico(k, d, PALE, 12.8);
  },
  hq(k, p) { // Luce HQ: a glass lantern on a stone podium
    const { w, d, h } = p, n = k.fine ? 24 : 12, r = 11, st = styleOf.curtain, cell = (tier) => (i, L, hh) => { const u = (i * 24) / n / 4; return [(st.i % 4) * 64 + 1 + u, 1 + tier, (st.i % 4) * 64 + 1 + u + 24 / n / 4, 1 + tier + hh / 14.4]; }; k.tint = [1, 0.94, 0.84];
    k.sides(w, d, (i, L) => k.lobby(L, 6, { col: [0.62, 0.56, 0.46], canopy: i === 0 })); k.parapet(w, d, 6, { t: 'plain', col: PALE });
    k.drum(0, 6, -1, r, r, h - 14, n, 'plain', [1, 0.94, 0.84], { cell: cell(0) }); for (let y = 6; y < h - 8; y += 3.6) k.drum(0, y, -1, r + 0.35, r + 0.35, 0.5, n, 'plain', PALE);
    const y = h - 8; k.drum(0, y, -1, r + 1.4, r + 1.4, 1, n, 'plain', PALE); k.drum(0, y + 1, -1, r - 1.4, r - 1.4, 7, n, 'plain', [1.5, 1.02, 0.5], { cell: () => GLOW }); for (let i = 0; i < n; i += k.fine ? 2 : 1) { const a = (i / n) * 6.2832; k.in(Math.sin(a) * (r - 0.8), y + 1, -1 + Math.cos(a) * (r - 0.8), a, () => k.box(0, 0, 0, 0.4, 7, 0.7, 'plain', [0.2, 0.17, 0.13], 'fblr')); }
    k.drum(0, y + 8, -1, r + 1.2, r + 0.8, 0.9, n, 'plain', PALE); k.drum(0, y + 8.9, -1, r, 1.2, 3.4, n, 'metal', [0.3, 0.24, 0.16]); k.mast(0, y + 12, -1, 8);
    return [letters(7.4, d / 2 + 0.2, 17)];
  },
  studio(k, p) { // Vows Studio: white chapel vault with two joined rings on the roof
    const { w, d } = p, white = [0.84, 0.8, 0.71], gold = [0.85, 0.55, 0.18], h = 7; k.tint = [1, 1, 1];
    k.sides(w, d, (i, L) => (i % 2 ? k.facade('stucco', L, h) : i ? k.service(L, h, 'stucco', white, i) : (k.wall(-L / 2, 0, 0, L, h, 'stucco', white), k.pane(at.door('lobby'), -3, 0, 0.05, 6, 4.4), [-1, 1].forEach((s) => { for (const q of [6.4, 10.6]) { k.pane(at.display('clothes'), s * q - 1.6, 0.7, 0.05, 3.2, 3.6); k.box(s * q, 4.3, 0.1, 3.6, 0.3, 0.3, 'plain', gold, 'flrtu'); k.box(s * q, 0.4, 0.12, 3.6, 0.3, 0.3, 'plain', white, 'flrtu'); } }))));
    k.box(0, h - 0.2, 0, w + 0.8, 0.5, d + 0.8, 'plain', gold, 'fblrtu'); k.in(0, h + 0.3, 0, Math.PI / 2, () => { vault(k, d, w * 0.7, 0, 8, { t: 'metal', col: [0.55, 0.52, 0.45], over: 0.8, end: null }); for (const s of [1, -1]) k.in(s * d / 2, 0, 0, (s * Math.PI) / 2, () => { const n = 14, R = w * 0.35; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI; k.quad('front', [0, 0, 0], [Math.cos(a) * R, Math.sin(a) * 8, 0], [Math.cos(b) * R, Math.sin(b) * 8, 0], [0, 0, 0], GLOW, [0.72, 0.6, 0.42]); } for (let i = 0; i <= 6; i++) { const X = (i / 6 - 0.5) * 2 * R; k.box(X, 0, 0.06, 0.24, Math.sqrt(Math.max(0, 1 - (X / R) ** 2)) * 8, 0.14, 'plain', white, 'flr'); } }); });
    for (const [x, t] of [[-2.7, 0.35], [2.7, -0.35]]) k.in(x, 19.4, 0, t, () => { const n = k.fine ? 28 : 16, R = 4.4; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, P = (q, r, z) => [Math.cos(q) * r, Math.sin(q) * r, z]; for (const z of [0.4, -0.4]) z > 0 ? k.quad('wall', P(a, R - 0.7, z), P(a, R, z), P(b, R, z), P(b, R - 0.7, z), k.uv('plain', 1, 1), gold) : k.quad('wall', P(b, R - 0.7, z), P(b, R, z), P(a, R, z), P(a, R - 0.7, z), k.uv('plain', 1, 1), gold); k.quad('wall', P(a, R, 0.4), P(a, R, -0.4), P(b, R, -0.4), P(b, R, 0.4), k.uv('plain', 1, 1), gold); k.quad('wall', P(b, R - 0.7, 0.4), P(b, R - 0.7, -0.4), P(a, R - 0.7, -0.4), P(a, R - 0.7, 0.4), k.uv('plain', 1, 1), gold); } });
    return [letters(4.9, d / 2 + 0.3, 8.6)];
  },
  lab(k, p) { // Calo Labs: white laboratory with a greenhouse vault and three vent stacks
    const { w, d, h } = p, white = [0.76, 0.76, 0.7], green = [0.1, 0.36, 0.2]; k.tint = [1.05, 1.08, 1.02];
    k.sides(w, d, (i, L) => (i ? k.service(L, 4.6, 'tile', white, i) : k.lobby(L, 4.6, { wall: 'tile', col: white }))); k.in(0, 4.6, 0, 0, () => k.tier('ribbon', w, d, h - 9)); k.box(0, h - 4.6, 0, w + 0.8, 0.8, d + 0.8, 'plain', green, 'fblrtu');
    const m = k.fine ? 12 : 6; k.in(-w * 0.14, h - 3.8, 0, 0, () => { const W = w * 0.62, pts = Array.from({ length: m + 1 }, (_, i) => [Math.cos((i / m) * Math.PI) * d * 0.42, Math.sin((i / m) * Math.PI) * 7]); k.roof(W, pts, { t: 'glass', col: [0.5, 0.72, 0.6], over: 0, end: 'glass', endCol: [0.45, 0.66, 0.54] }); for (let i = 0; i <= 6; i++) k.in((i / 6 - 0.5) * W, 0, 0, 0, () => { for (let j = 0; j < m; j++) { const [za, ya] = pts[j], [zb, yb] = pts[j + 1]; k.quad('wall', [-0.14, ya * 1.02, za * 1.02], [0.14, ya * 1.02, za * 1.02], [0.14, yb * 1.02, zb * 1.02], [-0.14, yb * 1.02, zb * 1.02], k.uv('plain', 0.3, 2), white); } }); });
    for (const [i, x] of [w * 0.26, w * 0.34, w * 0.42].entries()) { k.drum(x, h - 3.8, -d * 0.2, 1, 1, 13 - i * 2.2, 12, 'metal', white); k.drum(x, h + 6.4 - i * 2.2, -d * 0.2, 1.05, 1.05, 1.2, 12, 'plain', green, { cap: false }); }
    return [letters(5.4, d / 2 + 0.55, 15)];
  },
  arena(k, p) { // GeoHide Arena: a hexagonal bowl hung from six masts
    const sx = p.w / 2, sz = p.d / 2, S = { sx: 1, sz: sz / sx }, c = [0.5, 0.47, 0.41], teal = [0.07, 0.27, 0.3], T = { turn: Math.PI / 6 };
    k.drum(0, 0, 0, sx * 0.84, sx * 0.84, 5, 6, 'plain', [1, 1, 1], { ...S, ...T, cap: false, cell: () => at.door('office') }); k.drum(0, 5, 0, sx * 0.88, sx * 1.02, 8, 6, 'ribs', teal, { ...S, ...T, cap: false }); k.drum(0, 13, 0, sx * 1.04, sx * 1.04, 1.6, 6, 'plain', [1.2, 0.85, 0.42], { ...S, ...T, cap: false, cell: () => GLOW }); k.drum(0, 14.6, 0, sx * 1.05, sx * 1.02, 2, 6, 'plain', PALE, { ...S, ...T, cap: false }); k.drum(0, 16.6, 0, sx * 1.02, sx * 0.45, 4, 6, 'metal', [0.42, 0.4, 0.36], { ...S, ...T, cap: false }); k.drum(0, 20.6, 0, sx * 0.45, sx * 0.45, 1.2, 6, 'louvre', teal, { ...S, ...T });
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i / 6) * 6.2832, X = Math.sin(a) * sx * 0.99, Z = Math.cos(a) * sz * 0.99; k.in(X, 0, Z, a, () => { k.box(0, 0, 0, 1.5, 31, 1.5, 'steel', c); k.box(0, 31, 0, 0.9, 0.6, 0.9, 'plain', [1.4, 0.5, 0.15]); for (const e of [-0.4, 0.4]) k.quad('wall', [e, 30, -0.6], [e + 0.18, 30, -0.6], [e + 0.18, 21.4, -sx * 0.56], [e, 21.4, -sx * 0.56], k.uv('plain', 1, 1), DARK); }); }
    for (let i = 0; i < 6 && k.fine; i++) for (let q = 1; q < 6; q++) { const a = Math.PI / 6 + (i / 6) * 6.2832, b = a + Math.PI / 3, X = Math.sin(a) * (1 - q / 6) + Math.sin(b) * (q / 6), Z = Math.cos(a) * (1 - q / 6) + Math.cos(b) * (q / 6); k.in(X * sx * 0.92, 0, Z * sz * 0.92, (a + b) / 2, () => k.box(0, 0, 0, 0.6, 13, 1.4, 'conc', c)); }
    k.box(0, 0, sz * 0.8, 12, 5.4, 5, 'conc', c); k.in(0, 0, sz * 0.8 + 2.55, 0, () => { for (const x of [-4, 0, 4]) k.pane(at.door('lobby'), x - 1.8, 0, 0, 3.6, 4); k.box(0, 4.6, 1, 13, 0.5, 2.6, 'plain', teal, 'flrtu'); });
    return [letters(8, sz * 0.8 + 2.8, 20)];
  },
  office(k, p) { // the three employers: one plan, three faces
    const { w, d, h } = p, i = ['ivory', 'almond', 'byjus'].indexOf(p.id), st = ['deco', 'frame', 'curtain'][i], col = [[0.72, 0.66, 0.53], [0.4, 0.24, 0.14], [0.3, 0.2, 0.36]][i]; k.tint = [[1.08, 1.06, 1], [1, 0.86, 0.72], [1, 0.96, 1.05]][i];
    k.sides(w, d, (s, L) => (s ? k.service(L, 5, 'stone', col, s) : k.lobby(L, 5, { col }))); k.in(0, 5, 0, 0, () => k.tier(st, w, d, h - 5)); k.parapet(w, d, h, { col, out: 0.6 }); k.plant(w, d, h, { big: 1.2 });
    if (i === 0) { k.drum(0, h, 0, 6, 5.4, 4, 12, 'stone', col); k.drum(0, h + 4, 0, 5.4, 0.2, 3.4, 12, 'metal', PALE); } else if (i === 1) k.box(w / 2 - 3, 0, d / 2 - 2, 6, h + 7, 6, 'brick', col); else k.in(0, h, 0, 0, () => k.roof(w * 0.7, [[d * 0.35, 0], [-d * 0.35, 6], [-d * 0.35, 0]], { t: 'metal', col, over: 0, end: 'metal' }));
    return [letters(6, d / 2 + 0.4, 16, i === 1 ? -4 : 0)];
  },
  garage(k, p) { // Engineering Workshop: roller doors, saw-tooth roof, a gear on a frame. The Lock-up is the small plain one
    const { w, d, h } = p, rust = [0.42, 0.2, 0.09], small = p.id === 'secret', n = Math.max(2, Math.round((w - 3) / 7.4)), M = (w - 2) / n, top = h - (small ? 0 : 1.6); k.tint = [0.9, 0.85, 0.75];
    k.sides(w, d, (i, L) => { if (i) return k.service(L, top, 'clad', [0.42, 0.4, 0.35], i); k.wall(-L / 2, 4.9, 0, L, top - 4.9, 'clad', [0.42, 0.4, 0.35]); for (let q = 0; q <= n; q++) k.box((q / n - 0.5) * (w - 2) + (q === 0 ? -0.2 : q === n ? 0.2 : 0), 0, -0.1, 1.4, 4.9, 0.7, 'brick', [0.36, 0.16, 0.1], 'flr'); for (let q = 0; q < n; q++) { const x = ((q + 0.5) / n - 0.5) * (w - 2), open = !small && q === 1; if (open) k.pane(at.display('parts'), x - M / 2 + 0.7, 0, -0.5, M - 1.4, 4.9); else k.box(x, 0, -0.35, M - 1.4, 4.9, 0.2, 'shutter', rust, 'f'); k.box(x, 4.75, 0.1, M - 1.1, 0.4, 0.4, 'stripes', [0.75, 0.48, 0.05], 'flrtu'); k.lamp(x, 5.6, 0.4); } });
    k.box(0, top - 0.3, 0, w + 0.5, 0.6, d + 0.5, 'steel', rust, 'fblrtu'); if (small) { k.parapet(w, d, top, { t: 'plain', col: rust, out: 0.1, h: 0.8 }); return [letters(h - 2.7, d / 2 + 0.3, 7)]; }
    const m = 5; for (let i = 0; i < m; i++) k.in(((i + 0.5) / m - 0.5) * w, top + 0.3, 0, Math.PI / 2, () => { const W = w / m; k.roof(d, [[W / 2, 0], [-W / 2, 3.6], [-W / 2, 0]], { t: 'clad', col: [0.34, 0.32, 0.29], over: 0, end: 'clad', endCol: rust }); k.in(0, 0, -W / 2 - 0.05, Math.PI, () => k.quad('front', [-d / 2 + 0.6, 0.6, 0], [d / 2 - 0.6, 0.6, 0], [d / 2 - 0.6, 3.1, 0], [-d / 2 + 0.6, 3.1, 0], stripUv(d))); });
    for (const e of [-1, 1]) k.box(e * 3.4, top, -2, 0.7, 13, 0.7, 'steel', DARK); k.box(0, top + 6, -2, 7.4, 0.6, 0.6, 'steel', DARK); // gear, 5 m across, standing on the roof
    k.in(0, top + 13, -2, 0, () => { const G = 12, R = 4.6; for (let i = 0; i < G; i++) { const a = (i / G) * 6.2832, b = ((i + 1) / G) * 6.2832, P = (q, r, z) => [Math.cos(q) * r, Math.sin(q) * r, z]; for (const s of [1, -1]) { const A = s > 0 ? a : b, B = s > 0 ? b : a; k.quad('wall', P(A, 2, s * 0.5), P(A, R, s * 0.5), P(B, R, s * 0.5), P(B, 2, s * 0.5), k.uv('steel', 2, 2), [0.75, 0.36, 0.08]); } k.quad('wall', P(b, 2, 0.5), P(b, 2, -0.5), P(a, 2, -0.5), P(a, 2, 0.5), k.uv('plain', 1, 1), rust); k.quad('wall', P(a, R, 0.5), P(a, R, -0.5), P(b, R, -0.5), P(b, R, 0.5), k.uv('plain', 1, 1), rust); const c = (a + b) / 2, X = Math.cos(c) * (R + 0.5), Y = Math.sin(c) * (R + 0.5), u = [Math.cos(c), Math.sin(c)], v = [-u[1], u[0]], T = (o, q, z) => [X + u[0] * o + v[0] * q, Y + u[1] * o + v[1] * q, z]; k.quad('wall', T(-0.8, -0.65, 0.5), T(0.6, -0.5, 0.5), T(0.6, 0.5, 0.5), T(-0.8, 0.65, 0.5), k.uv('steel', 1, 1), [0.75, 0.36, 0.08]); k.quad('wall', T(-0.8, 0.65, -0.5), T(0.6, 0.5, -0.5), T(0.6, -0.5, -0.5), T(-0.8, -0.65, -0.5), k.uv('steel', 1, 1), [0.75, 0.36, 0.08]); k.quad('wall', T(0.6, -0.5, 0.5), T(0.6, -0.5, -0.5), T(0.6, 0.5, -0.5), T(0.6, 0.5, 0.5), k.uv('plain', 1, 1), rust); k.quad('wall', T(-0.8, -0.65, -0.5), T(0.6, -0.5, -0.5), T(0.6, -0.5, 0.5), T(-0.8, -0.65, 0.5), k.uv('plain', 1, 1), rust); k.quad('wall', T(0.6, 0.5, -0.5), T(-0.8, 0.65, -0.5), T(-0.8, 0.65, 0.5), T(0.6, 0.5, 0.5), k.uv('plain', 1, 1), rust); } });
    return [letters(top - 3.7, d / 2 + 0.3, 14)];
  },
  billboard(k) {
    for (const x of [-7, 7]) { k.box(x, -1, 0, 0.7, 9, 0.7, 'steel', DARK); k.box(x, 7, -1.2, 0.3, 10, 0.3, 'steel', DARK, 'fblr'); } k.box(0, 7, 0, 21, 10.6, 0.8, 'plain', DARK, 'fblrtu'); k.box(0, 6.3, 1.1, 21, 0.12, 1.4, 'louvre', DARK, 'flrtu'); if (k.fine) for (const x of [-7, -2.4, 2.4, 7]) { k.box(x, 6.4, 1.6, 0.1, 0.1, 1.2, 'plain', DARK, 'flrt'); k.lamp(x, 6.9, 2.1); }
    return [{ x: 0, y: 7.3, z: 0.45, w: 20, h: 10, d: 0.1 }];
  },
};
function portico(k, d, col, y) {
  k.in(0, 0, d / 2, 0, () => {
    k.pane(at.door('lobby'), -2.6, 0.7, 0.05, 5.2, 5.6); for (const s of [-1, 1]) k.pane(at.door('office'), s * 7 - 1.6, 1, 0.05, 3.2, 5);
    for (let x = -12; x <= 12; x += 4.8) { k.drum(x, 0.75, 2.6, 0.62, 0.5, 8.1, k.fine ? 12 : 6, 'stone', col, { cap: false }); if (k.fine) { k.box(x, 0.6, 2.6, 1.5, 0.35, 1.5, 'plain', col, 'fblrt'); k.box(x, 8.75, 2.6, 1.4, 0.35, 1.4, 'plain', col, 'fblru'); } }
    k.box(0, 9.1, 1.7, 28, 1.2, 3.6, 'cornice', col, 'flrtu'); k.in(0, 10.3, 1.7, Math.PI / 2, () => k.roof(3.6, [[14.2, 0], [0, 3.4], [-14.2, 0]], { t: 'metal', col, over: 0.2, end: 'stone', endCol: col })); for (let i = 0; i < 3; i++) k.box(0, 0, 2, 30 - i, 0.25 * (i + 1), 6.4 - i, 'plain', col, 'flrt');
  });
  return [letters(y - 2.9, d / 2 + 3.8, 9.6)];
}
// Rockport Garage: the car park you can drive up gets a stair tower and its name in lights
export function rockportGarage(k) {
  const { w, d, levels, rise } = GARAGE, x = w / 2 + 2.9, z = -d / 2 + 3, col = [0.5, 0.46, 0.38], top = (levels - 1) * rise + 1.1;
  k.box(x, -1, z, 5, 25, 6, 'conc', col); k.box(x, 24, z, 5.8, 0.7, 6.8, 'plain', [0.75, 0.48, 0.06], 'fblrtu'); k.mast(x, 24.7, z, 7);
  for (const [t, D] of [[0, 3], [Math.PI / 2, 2.5], [Math.PI, 3], [-Math.PI / 2, 2.5]]) k.in(x, 0, z, t, () => { k.pane(at.strip('PARKING'), -1.7, 9, D + 0.06, 3.4, 13.6); if (D === 3) k.pane(at.door('service'), -0.6, 0, D + 0.04, 1.2, 2.2); });
  k.sides(w, d, (i, L) => { for (let q = 1, n = Math.round(L / 6); q < n; q++) k.box((q / n - 0.5) * L, i === 1 || i === 3 ? 3.4 : 0, 0.3, 0.5, i === 1 || i === 3 ? top - 3.4 : top, 0.5, 'conc', col); k.box(0, top - 0.3, 0.3, L + 0.8, 0.45, 0.7, 'plain', [0.75, 0.48, 0.06], 'fblrtu'); });
  return [[0, d / 2 + 0.7], [Math.PI, d / 2 + 0.7]].map(([yaw, zz]) => ({ ...letters(top - 0.4, zz, 22), yaw }));
}

// ---------- everything, sorted into cells ----------
// Cells keep whole buildings, so both levels of detail of a cell show exactly the same ones.
export function buildAll(size = 110) {
  const cells = new Map(), names = [];
  const add = (b, draw) => {
    const cx = Math.floor(b.x / size), cz = Math.floor(b.z / size), id = `${cx},${cz}`;
    if (!cells.has(id)) { const draws = []; cells.set(id, { cx, cz, draws, far: { wall: empty(), front: empty() }, near() { const out = { wall: empty(), front: empty() }; for (const [b, draw] of draws) draw(new Kit(out, b, true)); return out; } }); }
    const c = cells.get(id); c.draws.push([b, draw]); return draw(new Kit(c.far, b, false)); // the detailed version is most of the work, and only asked for when it is wanted
  };
  const cont = [[0.34, 0.07, 0.035], [0.05, 0.1, 0.17], [0.4, 0.23, 0.05], [0.1, 0.16, 0.08], [0.4, 0.38, 0.33]];
  for (const b of solids) {
    if (b.use) add({ ...b, y: b.fy }, (k) => { plinth(k, b.w, b.d); USES[b.use](k, b, b.y + b.h - b.fy, b.y + b.core - b.fy); if (['shed', 'mill', 'factory', 'storage', 'depot'].includes(b.use)) k.in(0, 0, b.d / 2, 0, () => { for (const s of [-1, 1]) k.flood(s * b.w * 0.3, Math.min(b.y + b.core - b.fy, b.y + b.h - b.fy, 8.5) - 0.9); }); });
    else if (b.kind === 'crate') add(b, (k) => { for (let y = 0; y < b.h - 1; y += 2.6) { const c = cont[Math.floor(b.seed * 40 + y) % 5]; k.box(0, y, 0, b.w, 2.55, b.d, 'ribs', c); if (k.fine) { for (const s of [-1, 1]) for (const e of [-1, 1]) k.box((s * b.w) / 2, y, e * (b.d / 2 - 0.08), 0.14, 2.6, 0.2, 'plain', mul(c, 0.6), 'fblrt'); k.box(0, y + 0.1, b.d / 2 + 0.03, 0.08, 2.3, 0.06, 'plain', [0.5, 0.48, 0.44], 'flr'); } } });
    else if (b.kind === 'stack') add(b, (k) => { const n = k.fine ? 16 : 8; k.drum(0, 0, 0, 2.1, 1.3, b.h, n, 'brick', [0.42, 0.18, 0.11]); k.drum(0, b.h - 5, 0, 1.5, 1.45, 2, n, 'plain', PALE, { cap: false }); k.box(0, -1, 0, 4.6, 3, 4.6, 'brick', [0.34, 0.15, 0.09]); if (k.fine) for (const q of [0.3, 0.55, 0.8]) k.drum(0, b.h * q, 0, 2.2 - 0.8 * q, 2.2 - 0.8 * q, 0.2, n, 'plain', DARK, { cap: false }); });
  }
  for (const p of PLACES) { const o = { x: p.bx, z: p.bz, y: p.by + (p.look === 'billboard' ? 0 : 0.06), yaw: p.yaw, seed: 0.37 }; names.push({ p, o, boxes: add(o, (k) => { if (p.look !== 'billboard') plinth(k, p.w * (p.look === 'arena' ? 0.8 : 1), p.d * (p.look === 'arena' ? 0.8 : 1)); return LANDMARKS[p.look](k, p); }) }); }
  for (const s of dirs) add(s, (k) => { // which way to which part of town
    const n = s.rows.length, W = 3.1, H = n * 0.52 + 0.12, y = 2.3; for (const x of [-1.2, 1.2]) k.box(x, -0.3, -0.06, 0.1, y + H + 0.3, 0.1, 'plain', [0.2, 0.2, 0.19], 'fblr'); k.box(0, y, 0, W, H, 0.05, 'plain', [0.62, 0.61, 0.56], 'fblrt');
    s.rows.forEach((r, i) => { const Y = y + H - 0.56 - i * 0.52; k.pane(at.icon(r.turn), r.turn === 'right' ? W / 2 - 0.54 : -W / 2 + 0.06, Y, 0.035, 0.48, 0.48); k.pane(at.way(r.way), r.turn === 'right' ? -W / 2 + 0.06 : -W / 2 + 0.56, Y, 0.035, W - 0.62, 0.48); });
  });
  const named = { furnace: ['ROCKPORT STEEL', 'No. 2 furnace', '#c8b184'], watertank: ['ROCKPORT', '', '#a8352a'], pier: ['CAMDEN PIER', 'Rides · Arcade · Fish & chips', '#f0c25a'] };
  for (const s of structures) { const boxes = add(s, (k) => WORKS[s.t](k, s)); if (named[s.t]) names.push({ title: named[s.t], o: s, boxes }); }
  const g = { x: GARAGE.x, z: GARAGE.z, y: decks[0].y0, yaw: 0, seed: 0.5 }; names.push({ garage: true, o: g, boxes: add(g, rockportGarage) });
  return { cells: [...cells.values()], names, size };
}
