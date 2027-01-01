// What the big things in ../structures.js look like, drawn with the building kit. Origin on the ground (or on the road for what crosses one).
import { at, mul, GLOW } from './kit.js';

const DARK = [0.1, 0.095, 0.09], STEEL = [0.2, 0.2, 0.19], RUST = [0.24, 0.085, 0.04], PALE = [0.66, 0.62, 0.53], CONC = [0.46, 0.43, 0.37], RED = [0.5, 0.075, 0.035], WHITE = [0.78, 0.75, 0.67], GREEN = [0.12, 0.2, 0.16], OCHRE = [0.5, 0.3, 0.07];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** A round bar from a to b, n sides: 4 for a girder, 8 for a pipe */
export function bar(k, a, b, r, col, n = 4, t = 'plain') {
  const u = unit(sub(b, a)), p = unit(cross(u, Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), q = cross(u, p), L = Math.hypot(...sub(b, a)), uv = k.uv(t, (r * 6.3) / n, L);
  const P = (i, e) => { const g = ((i + 0.5) / n) * 6.2832, c = Math.cos(g) * r, s = Math.sin(g) * r; return [0, 1, 2].map((j) => e[j] + p[j] * c + q[j] * s); };
  for (let i = 0; i < n; i++) k.quad('wall', P(i, a), P(i + 1, a), P(i + 1, b), P(i, b), uv, i % 2 ? col : mul(col, 0.85));
}
// A square tower of four legs, w0 wide at the foot and w1 at the top, braced in m bays
function lattice(k, w0, w1, y0, y1, m, r, col, n = 4) { // n: sides of a bar; 3 for what is only seen from afar
  const W = (y) => (w0 + ((w1 - w0) * (y - y0)) / (y1 - y0)) / 2, S = [[1, 1], [1, -1], [-1, -1], [-1, 1]], P = (i, y) => [S[i % 4][0] * W(y), y, S[i % 4][1] * W(y)], c = typeof col === 'function' ? col : () => col;
  for (let j = 0; j < m; j++) { const a = y0 + ((y1 - y0) * j) / m, b = y0 + ((y1 - y0) * (j + 1)) / m; for (let i = 0; i < 4; i++) { bar(k, P(i, a), P(i, b), k.fine ? r : r * 1.4, c(j), n); if (k.fine || (m < 7 && !(j % 2))) bar(k, P(i, a), P(i + 1, b), r * 0.55, c(j), n); if (k.fine && n > 3) { bar(k, P(i + 1, a), P(i, b), r * 0.55, c(j)); bar(k, P(i, b), P(i + 1, b), r * 0.5, c(j)); } } }
}
const ring = (k, r, y, n, w, col) => { const P = (i) => [Math.cos((i / n) * 6.2832) * r, y, Math.sin((i / n) * 6.2832) * r]; for (let i = 0; i < n; i++) bar(k, P(i), P(i + 1), w, col); };
// A box truss along x, from x0 to x1 and y0 to y1, d deep
function truss(k, x0, x1, y0, y1, d, col, r = 0.11) {
  const n = Math.max(2, Math.round((x1 - x0) / (y1 - y0) / 1.25)), X = (i) => x0 + ((x1 - x0) * i) / n;
  for (const z of [-d / 2, d / 2]) { for (const y of [y0, y1]) bar(k, [x0, y, z], [x1, y, z], r * 1.3, col); if (k.fine) for (let i = 0; i < n; i++) { bar(k, [X(i), i % 2 ? y0 : y1, z], [X(i + 1), i % 2 ? y1 : y0, z], r * 0.75, col); bar(k, [X(i), y0, z], [X(i), y1, z], r * 0.6, col); } }
  if (k.fine) for (let i = 0; i <= n; i++) for (const y of [y0, y1]) bar(k, [X(i), y, -d / 2], [X(i), y, d / 2], r * 0.6, col);
}
const foot = (s) => (s.lift > 3 ? -1.4 : -1.2 - (s.lift ?? 0)); // on a raised road things stand on its edge

export const WORKS = {
  furnace(k) { // Rockport Steel: blast furnace in its frame, three stoves, a skip hoist up the front, a flare
    const n = k.fine ? 14 : 8; k.box(1.5, -1, 1, 30, 1.22, 26, 'conc', mul(CONC, 0.7), 'fblrt'); k.box(0, 0.4, 2, 20, 9, 16, 'ribs', [0.2, 0.11, 0.07], 'fblr'); k.in(0, 9.4, 2, 0, () => k.roof(20, [[8.6, 0], [0, 2.6], [-8.6, 0]], { t: 'rust', col: [0.3, 0.16, 0.1], end: 'ribs', endCol: [0.2, 0.11, 0.07] }));
    for (const [r0, r1, y0, y1] of [[5.6, 6.3, 9, 18], [6.3, 4.1, 18, 33], [4.1, 3.1, 33, 38], [3.1, 1.6, 38, 41]]) k.drum(0, y0, 0, r0, r1, y1 - y0, n, 'rust', RUST, { cap: y1 === 41 });
    k.in(0, 0, 0, 0, () => lattice(k, 15, 11, 0, 46, k.fine ? 6 : 5, 0.34, DARK)); for (const y of [16, 25, 34, 42]) { const w = 15.4 - y * 0.085; k.box(0, y, 0, w, 0.3, w, 'steel', STEEL, 'fblrtu'); if (k.fine) for (let i = 0; i < 4; i++) k.in(0, y, 0, (i * Math.PI) / 2, () => { for (const h of [0.6, 1.15]) k.box(0, h, w / 2, w, 0.06, 0.06, 'plain', OCHRE, 'fbt'); }); }
    for (const [x, z] of [[2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]]) bar(k, [x, 36, z], [x * 0.3, 50, z * 0.3], 0.55, RUST, k.fine ? 8 : 4); k.drum(0, 49, 0, 1.3, 1.3, 2.4, n, 'plain', DARK);
    bar(k, [0, 50, 0], [-9.5, 24, -8.4], 1.15, RUST, n > 8 ? 10 : 6, 'rust'); k.drum(-9.5, 12, -9, 1.2, 3.3, 5, n, 'rust', RUST); k.drum(-9.5, 17, -9, 3.3, 3.3, 7, n, 'rust', RUST); k.drum(-9.5, 24, -9, 3.3, 0.9, 3, n, 'rust', RUST); for (const [x, z] of [[-11.6, -11], [-7.4, -11], [-11.6, -7], [-7.4, -7]]) bar(k, [x, 0, z], [x, 17, z], 0.25, DARK);
    for (const x of [3.6, 9.2, 14.6]) { k.drum(x, 0, -9, 2.5, 2.5, 25, n, 'rust', [0.3, 0.2, 0.13]); k.drum(x, 25, -9, 2.5, 1.3, 2, n, 'rust', [0.3, 0.2, 0.13]); if (k.fine) for (const y of [6, 12, 18, 24]) k.drum(x, y, -9, 2.62, 2.62, 0.18, n, 'plain', DARK, { cap: false }); } bar(k, [3.6, 21, -6.3], [14.6, 21, -6.3], 0.6, RUST, 6); bar(k, [3.6, 21, -6.3], [3, 15, -3], 0.6, RUST, 6);
    for (const s of [-1.3, 1.3]) bar(k, [s, 1, 14], [s, 47, 3], 0.26, DARK); if (k.fine) for (let i = 0; i < 14; i++) { const q = i / 14, P = (x, t) => [x, 1 + 46 * t, 14 - 11 * t]; bar(k, P(-1.3, q), P(1.3, q + 1 / 14), 0.12, DARK); bar(k, P(-1.3, q), P(1.3, q), 0.12, DARK); } k.box(0, 24, 7.9, 2, 2.2, 2.2, 'steel', OCHRE, 'fblrtu');
    k.drum(13.4, 0, 1, 1.5, 1.1, 60, n, 'brick', [0.34, 0.15, 0.1]); for (const y of [50, 54, 58]) k.drum(13.4, y, 1, 1.36 - (y - 50) * 0.01, 1.34, 1.6, n, 'plain', y === 54 ? WHITE : RED, { cap: false });
    if (k.fine) { for (const [x, y, z] of [[7.8, 16.6, 5], [-7.8, 25.6, 3], [5.8, 42.6, 5.8], [-6, 34.6, -6]]) k.in(x, y, z, 0, () => { for (const t of [0, 1.57, 3.14, 4.71]) k.in(0, 0, 0, t, () => k.pane(GLOW, -0.2, 0, 0.2, 0.4, 0.4, [1.6, 1.2, 0.7])); }); }
    return [{ x: 0, y: 5.2, z: 10.1, w: 15, h: 3.4, d: 0.2 }];
  },
  gasholder(k, s) { // a telescoping gas tank, half full, in its ring of guide columns
    const n = k.fine ? 24 : 14, m = 14, c = [0.17, 0.2, 0.17]; k.drum(0, -1, 0, 15, 15, 2.6, n, 'brick', [0.36, 0.17, 0.11]); k.drum(0, 1.6, 0, 13.4, 13.4, 9, n, 'rust', [0.28, 0.3, 0.26], { cap: false }); k.drum(0, 10.6, 0, 12.8, 12.8, 8, n, 'rust', [0.34, 0.34, 0.29], { cap: false }); k.drum(0, 18.6, 0, 12.8, 1, 2.6, n, 'metal', [0.3, 0.31, 0.28]);
    if (k.fine) for (const y of [10.4, 18.4]) k.drum(0, y, 0, 13.55, 13.55, 0.35, n, 'plain', DARK, { cap: false });
    for (let i = 0; i < m; i++) { const a = (i / m) * 6.2832, b = ((i + 1) / m) * 6.2832, P = (q, y) => [Math.cos(q) * s.r, y, Math.sin(q) * s.r]; bar(k, P(a, 0), P(a, s.h), 0.34, c); if (k.fine) for (const [y0, y1] of [[13, 25], [25, 37]]) { bar(k, P(a, y0), P(b, y1), 0.09, c); bar(k, P(b, y0), P(a, y1), 0.09, c); } }
    for (const y of [13, 25, 37.4]) ring(k, s.r, y, m, 0.26, c);
  },
  watertank(k) { // the town's name over the rooftops
    const n = k.fine ? 18 : 10, c = [0.56, 0.6, 0.55]; k.in(0, 0, 0, 0, () => lattice(k, 9.2, 7.4, -1, 27, 3, 0.32, c)); k.drum(0, -1, 0, 0.8, 0.8, 28, 8, 'plain', c, { cap: false }); k.drum(0, 24.6, 0, 1.4, 6.4, 3, n, 'plain', c, { cap: false }); k.drum(0, 27.6, 0, 6.4, 6.4, 7.6, n, 'metal', c, { cap: false }); k.drum(0, 35.2, 0, 6.9, 0.4, 3.6, n, 'metal', mul(RED, 0.9)); ring(k, 7.3, 28.5, n, 0.07, DARK); k.drum(0, 27.4, 0, 7.3, 7.3, 0.14, n, 'plain', DARK);
    if (k.fine) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; bar(k, [Math.cos(a) * 7.3, 27.4, Math.sin(a) * 7.3], [Math.cos(a) * 7.3, 28.5, Math.sin(a) * 7.3], 0.04, DARK); } for (let i = 0; i < 12; i++) k.drum(Math.sin(i * 2.4) * 6.43, 28 + ((i * 1.7) % 5), Math.cos(i * 2.4) * 6.43, 0.16, 0.1, 1.5, 5, 'plain', RUST, { cap: false }); }
    return [0, Math.PI].map((yaw) => ({ x: 0, y: 29.6, z: 6.46, w: 11, h: 2.75, d: 0.12, yaw }));
  },
  mast(k, s) { lattice(k, 2.6, 0.9, 0, s.h, k.fine ? 24 : 12, 0.09, (j) => ((k.fine ? j >> 1 : j) % 2 ? RED : WHITE)); k.box(0, s.h, 0, 0.14, 7, 0.14, 'plain', WHITE, 'fblr'); k.box(4, 0, 2, 3, 2.6, 2.4, 'conc', CONC); for (const y of [s.h, s.h * 0.55]) k.in(0, y, 0, 0, () => { for (const t of [0, 1.57, 3.14, 4.71]) k.in(0, 0, 0, t, () => k.pane(GLOW, -0.4, 0, 0.4, 0.8, 0.8, [2.4, 0.16, 0.08])); }); for (const y of [30, 52]) k.in(0, y, 0, 0.6, () => k.drum(0, 0, 0.9, 1.1, 1.1, 0.7, k.fine ? 10 : 6, 'plain', WHITE)); },
  lighthouse(k) { // on its own rocks, with a breakwater back to the beach
    const n = k.fine ? 16 : 8, H = 22; for (let i = 0; i < 16; i++) k.box(Math.sin(i * 3.1) * 1.1, -4, -8 - i * 4.4, 5 + k.r(i) * 2, 6.2 + k.r(i + 30), 5.2, 'stone', mul([0.3, 0.28, 0.25], 0.8 + k.r(i + 60) * 0.4), 'fblrt'); k.drum(0, -4, 0, 10, 7, 8, 9, 'stone', [0.3, 0.28, 0.25]); k.drum(0, 4, 0, 5.4, 5, 1.4, n, 'conc', PALE);
    for (let j = 0; j < 5; j++) { const r = (q) => 3.4 - q * 0.24; k.drum(0, 5.4 + (j * H) / 5, 0, r(j), r(j + 1), H / 5, n, 'plain', j % 2 ? RED : WHITE, { cap: false }); if (k.fine) k.in(0, 5.4 + ((j + 0.4) * H) / 5, 0, j * 1.9, () => k.box(0, 0, r(j) - 0.1, 0.7, 1.3, 0.14, 'plain', DARK, 'flrt')); }
    const y = 5.4 + H; k.drum(0, y, 0, 3.5, 3.5, 0.4, n, 'plain', DARK); ring(k, 3.4, y + 1.3, n, 0.06, DARK); k.drum(0, y + 0.4, 0, 1.7, 1.7, 2.8, 8, 'plain', [1, 1, 1], { cap: false, cell: () => GLOW }); k.drum(0, y + 3.2, 0, 2.2, 0.2, 2, n, 'metal', RED); k.box(0, y + 5, 0, 0.1, 2, 0.1, 'plain', DARK, 'fblr'); k.box(7, 4, -2, 6, 3.4, 4.6, 'plain', WHITE, 'fblr'); k.in(7, 7.4, -2, 0, () => k.roof(6, [[2.7, 0], [0, 1.7], [-2.7, 0]], { t: 'tiles', col: RED, end: 'plain', endCol: WHITE }));
  },
  pier(k, s) { // Camden Pier: deck on piles, booths, a gate and the frame of the big wheel. The wheel itself turns, so scene/Life.jsx draws it
    const W = 30, D = 66, col = [0.34, 0.25, 0.17]; k.box(0, -0.7, 0, W, 0.7, D, 'planks', col, 'fblrtu'); for (let x = -12; x <= 12; x += 8) for (let z = -30; z <= 30; z += k.fine ? 7.5 : 15) k.drum(x, -13, z, 0.32, 0.32, 12.4, k.fine ? 7 : 4, 'plain', [0.13, 0.1, 0.075], { cap: false });
    for (const q of [-1, 1]) { for (const h of [0.55, 1.1]) k.box((q * W) / 2, h, 0, 0.09, 0.09, D, 'plain', WHITE, 'lrt'); if (k.fine) for (let z = -33; z <= 33; z += 2.2) k.box((q * W) / 2, 0, z, 0.1, 1.12, 0.1, 'plain', WHITE, 'fblr'); for (let z = -28; z <= 28; z += 14) { k.box((q * W) / 2 - q * 0.6, 0, z, 0.14, 4.6, 0.14, 'plain', GREEN, 'fblr'); k.in((q * W) / 2 - q * 0.6, 4.6, z, 0, () => { for (const t of [0, 1.57, 3.14, 4.71]) k.in(0, 0, 0, t, () => k.pane(GLOW, -0.22, 0, 0.22, 0.44, 0.44, [1.3, 1, 0.6])); }); } }
    for (const [x, z] of [[-11, 14], [11, 14], [-11, 23], [11, 23], [-11, -20], [11, -20], [-11, -28], [11, -28]]) { const c = [RED, [0.1, 0.26, 0.34], OCHRE, GREEN][Math.abs(x + z) % 4]; k.in(x, 0, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, () => { k.box(0, 0, -0.4, 6, 3, 3.4, 'plain', WHITE, 'fblrt'); k.pane(at.display(x < 0 ? 'goods' : 'food'), -2.6, 1, 1.33, 5.2, 1.6); k.quad('wall', [-3.2, 2.6, 2.9], [3.2, 2.6, 2.9], [3.2, 3.5, 1.2], [-3.2, 3.5, 1.2], k.uv('stripes', 6.4, 2), mul(c, 1.6)); k.in(0, 3, -0.4, 0, () => k.roof(6, [[1.9, 0], [0, 1.5], [-1.9, 0]], { t: 'tiles', col: c, end: 'plain', endCol: WHITE })); }); }
    for (const q of [-1, 1]) { bar(k, [q * 10, 0, 4.2], [0, s.hub, 2.4], 0.42, WHITE, 6); bar(k, [q * 10, 0, -4.2], [0, s.hub, -2.4], 0.42, WHITE, 6); bar(k, [q * 5, s.hub / 2, 3.3], [q * 5, s.hub / 2, -3.3], 0.2, WHITE); } bar(k, [-5, s.hub / 2, 3.3], [5, s.hub / 2, 3.3], 0.22, WHITE); bar(k, [0, s.hub, -2.8], [0, s.hub, 2.8], 0.8, RED, 8); k.box(0, 0, 0, 9, 0.9, 9, 'plain', mul(RED, 0.8));
    for (const q of [-1, 1]) { k.box(q * 7.4, 0, 31.5, 1.6, 8.4, 1.6, 'plain', WHITE); k.drum(q * 7.4, 8.4, 31.5, 1.3, 0.1, 2.2, 6, 'metal', RED); } k.box(0, 5.5, 31.5, 13.4, 3.6, 0.6, 'plain', mul(RED, 0.8), 'fblrtu');
    return [{ x: 0, y: 5.75, z: 31.95, w: 12.4, h: 3.1, d: 0.1 }];
  },
  pylon(k, s) { const c = [0.3, 0.31, 0.3]; lattice(k, 5.2, 1.3, -1, 24, k.fine ? 5 : 2, 0.13, c, 3); lattice(k, 1.3, 1, 24, s.h, k.fine ? 4 : 1, 0.1, c, 3); for (const [y, w] of ARMS) for (const q of [-1, 1]) { bar(k, [0, y + 1.3, 0], [q * w, y, 0], 0.1, c, 3); if (k.fine) bar(k, [0, y, 0.5], [q * w, y, 0], 0.1, c, 3); if (k.fine) { bar(k, [0, y, -0.5], [q * w, y, 0], 0.1, c, 3); bar(k, [q * w, y, 0], [q * w, y - 1.5, 0], 0.11, [0.3, 0.16, 0.1], 3); } } },
  pipes(k, s) { // a steel pipe bridge between two works
    const H = s.half, c = k.pick(1, [RUST, GREEN, [0.2, 0.22, 0.24]]), e = H + 4; for (const q of [-1, 1]) for (const z of [-3, 3]) bar(k, [q * H, foot(s), z], [q * H, 7.2, z * 0.45], 0.24, c); for (const q of [-1, 1]) { bar(k, [q * H, 0.4, -2.9], [q * H, 6.6, 1.5], 0.1, c); bar(k, [q * H, 0.4, 2.9], [q * H, 6.6, -1.5], 0.1, c); }
    truss(k, -e, e, 6.9, 9, 2.8, c, 0.13); const n = k.fine ? 9 : 5; [[0.52, 7.55, -0.55, [0.42, 0.4, 0.34]], [0.36, 7.4, 0.65, OCHRE], [0.24, 8.3, 0.7, [0.3, 0.1, 0.06]], [0.3, 8.45, -0.2, [0.25, 0.3, 0.3]]].forEach(([r, y, z, col], i) => { bar(k, [-e, y, z], [e, y, z], r, col, n); for (const q of [-1, 1]) { bar(k, [q * e, y, z], [q * e, foot(s), z], r, col, n); if (k.fine && i < 2) for (const x of [0.3, 0.75]) bar(k, [q * e * x - 0.07, y, z], [q * e * x + 0.07, y, z], r * 1.3, DARK, n); } });
    k.box(0, 6.85, 1.43, 3.2, 0.8, 0.05, 'stripes', [0.8, 0.5, 0.06], 'fb'); k.box(0, 6.85, -1.43, 3.2, 0.8, 0.05, 'stripes', [0.8, 0.5, 0.06], 'fb');
  },
  conveyor(k, s) { // a covered belt climbing from one shed to another
    const H = s.half, c = [0.3, 0.3, 0.25], y0 = 6.9, y1 = 9.6; for (const q of [-1, 1]) { for (const z of [-3, 3]) bar(k, [q * H, foot(s), z], [q * H, q < 0 ? y0 : y1, z * 0.5], 0.24, RUST); bar(k, [q * H, 0.4, -2.9], [q * H, 6, 1.6], 0.1, RUST); bar(k, [q * H, 0.4, 2.9], [q * H, 6, -1.6], 0.1, RUST); }
    const P = (x, y, z) => [x, y + (x < 0 ? y0 : y1), z], L = Math.hypot(2 * H, y1 - y0), Z = 1.4, T = 2.5; k.quad('wall', P(-H, 0, Z), P(H, 0, Z), P(H, T, Z), P(-H, T, Z), k.uv('ribs', L, T), c); k.quad('wall', P(H, 0, -Z), P(-H, 0, -Z), P(-H, T, -Z), P(H, T, -Z), k.uv('ribs', L, T), c); k.quad('wall', P(-H, T, Z), P(H, T, Z), P(H, T, -Z), P(-H, T, -Z), k.uv('plain', L, 3), mul(c, 0.8)); k.quad('wall', P(-H, 0, -Z), P(H, 0, -Z), P(H, 0, Z), P(-H, 0, Z), k.uv('plain', L, 3), mul(c, 0.4));
    if (k.fine) for (const z of [Z + 0.02, -Z - 0.02]) k.quad('wall', ...(z > 0 ? [P(-H, 1.3, z), P(H, 1.3, z), P(H, 1.9, z), P(-H, 1.9, z)] : [P(H, 1.3, z), P(-H, 1.3, z), P(-H, 1.9, z), P(H, 1.9, z)]), k.uv('plain', L, 0.6), [0.05, 0.06, 0.06]);
    for (const q of [-1, 1]) { const y = q < 0 ? y0 : y1; k.box(q * (H + 0.6), y - 0.6, 0, 3.4, 4.4, 4.2, 'ribs', RUST, 'fblrtu'); k.box(q * (H + 0.6), y + 3.8, 0, 3.8, 0.2, 4.6, 'plain', DARK, 'fblrtu'); }
  },
  footbridge(k, s) { // steel footbridge with a stair tower at each end
    const H = s.half, c = s.big ? [0.2, 0.3, 0.27] : [0.28, 0.12, 0.07]; truss(k, -H, H, 6.5, 8.7, 2.5, c); k.box(0, 6.4, 0, H * 2, 0.24, 2.5, 'conc', CONC, 'fblrtu'); for (const z of [1.3, -1.3]) k.in(0, 6.5, z, z > 0 ? 0 : Math.PI, () => { k.box(0, -0.1, 0, 7.6, 1.05, 0.06, 'plain', [0.07, 0.17, 0.11], 'fb'); k.pane(at.way(Math.floor(k.r(z > 0 ? 4 : 5) * 5)), -3.7, 0, 0.05, 7.4, 0.86); });
    for (const q of [-1, 1]) { k.box(q * (H + 0.5), foot(s), 0, 1.3, 6.5 - foot(s), 1.6, 'conc', CONC); for (const d of [1, -1]) { const a = [q * (H + 0.5), 3.3, 4 * d], b = [q * (H + 0.5), d > 0 ? 6.4 : 0.1, 0.9 * d]; for (const o of [-0.6, 0.6]) bar(k, [a[0] + o, a[1], a[2]], [b[0] + o, b[1], b[2]], 0.15, c); k.box(q * (H + 0.5), 3.2, 4.3 * d, 1.5, 0.18, 1.2, 'steel', STEEL, 'fblrtu'); bar(k, [q * (H + 0.5), foot(s), 4.3 * d], [q * (H + 0.5), 3.2, 4.3 * d], 0.14, c); if (k.fine) for (let i = 1; i < 9; i++) k.box(a[0], a[1] + ((b[1] - a[1]) * i) / 9, a[2] + ((b[2] - a[2]) * i) / 9, 1.2, 0.06, 0.32, 'plain', STEEL, 'fbtu'); } }
  },
  portal(k, s) { // sign bridge: a panel for each direction, lamps under them
    const H = s.half, c = [0.33, 0.33, 0.31]; for (const q of [-1, 1]) for (const z of [-0.6, 0.6]) bar(k, [q * H, foot(s), z], [q * H, 8.6, z], 0.2, c); truss(k, -H, H, 7, 8.5, 1.2, c, 0.1);
    for (const q of [-1, 1]) k.in(q * H * 0.5, 0, q * 0.8, q > 0 ? 0 : Math.PI, () => { k.box(0, 6.5, 0, 7.8, 2.7, 0.12, 'plain', WHITE, 'fblrtu'); const first = Math.floor(k.r(q + 2) * 4); for (let i = 0; i < 2; i++) k.pane(at.way((first + i * 2 + 1) % 5), -3.8, 6.62 + i * 1.28, 0.08, 7.6, 1.18); if (k.fine) for (const x of [-2.5, 0, 2.5]) { k.box(x, 6.4, 0.7, 0.08, 0.08, 1.4, 'plain', DARK, 'lrt'); k.lamp(x, 6.5, 1.4); } });
  },
  skywalk(k, s) { // a glazed corridor from one block to the other
    const L = s.half * 2, c = k.pick(2, [[0.3, 0.3, 0.28], [0.36, 0.2, 0.13], [0.2, 0.25, 0.23]]); k.box(0, 9, 0, L, 0.6, 3.8, 'plain', c, 'fbtu'); k.box(0, 12.5, 0, L, 0.7, 4.1, 'cornice', c, 'fbtu');
    for (const t of [0, Math.PI]) k.in(0, 9.6, 0, t, () => { k.in(0, 0, 1.85, 0, () => { k.wall(-L / 2, 0, -0.1, L, 2.9, 'glass', [0.5, 0.56, 0.58]); const n = Math.round(L / 2.1); for (let i = 0; i <= n; i++) k.box((i / n - 0.5) * L, 0, 0, 0.16, 2.9, 0.16, 'plain', c, 'flr'); k.box(0, 0.9, 0, L, 0.12, 0.12, 'plain', c, 'ftu'); if (k.fine) for (let i = 0; i + 1 < n; i += 2) bar(k, [(i / n - 0.5) * L, 0, 0], [((i + 1) / n - 0.5) * L, 2.9, 0], 0.06, c); }); });
  },
  roofsign(k, s) { // a hoarding on a steel frame
    const w = s.w, h = s.look === 1 ? w / 8 + 0.5 : w / 2, y = 1.8; for (let i = 0; i <= 4; i++) { const x = (i / 4 - 0.5) * (w - 0.6); bar(k, [x, -0.4, 0], [x, y + h, 0], 0.1, DARK); if (k.fine || i % 2 === 0) bar(k, [x, -0.3, -3], [x, y + h * 0.8, -0.1], 0.09, DARK); } for (const q of [0.1, 0.95]) bar(k, [-w / 2, y * q + h * (q > 0.5 ? 1 : 0), -0.05], [w / 2, y * q + h * (q > 0.5 ? 1 : 0), -0.05], 0.08, DARK);
    k.box(0, y, 0.1, w, h, 0.16, 'plain', [0.14, 0.13, 0.12], 'fblrtu'); const i = Math.floor(k.r(3) * 24);
    if (s.look === 1) k.pane(at.sign(i), -w / 2 + 0.2, y + 0.2, 0.2, w - 0.4, (w - 0.4) / 8); else { const a = [0, 1, 2, 3, 4, 6], j = Math.floor(k.r(4) * 6); for (const q of [0, 1]) k.pane(at.ad(a[(j + q * 3) % 6]), -w / 2 + 0.15 + q * (w / 2), y + 0.15, 0.2, w / 2 - 0.3, h - 0.3); }
    if (k.fine) for (const x of [-0.3, 0, 0.3]) { bar(k, [x * w, y - 0.1, 0.1], [x * w, y - 0.2, 1.3], 0.04, DARK); k.lamp(x * w, y - 0.1, 1.3); }
  },
};
/** Where a pylon's cables hang: [height, half width] */
export const ARMS = [[23, 5], [28, 6.6], [33, 4.4]];
