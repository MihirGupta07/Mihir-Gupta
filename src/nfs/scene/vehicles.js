// Every vehicle in the city, parked or moving, drawn with the building kit. k.fine is the version you drive past.
// Origin on the ground, front to +z, painted near white: the colour is multiplied in later. No three.js, so Node can use it.
// Those with `real` are drawn from a model (models.js) once it is there, and by the code below until then.
import { model } from './models.js';

const INK = [0.05, 0.05, 0.05], GREY = [0.34, 0.34, 0.32], WHITE = [0.8, 0.78, 0.7], RED = [0.45, 0.05, 0.03], GLASS = [0.045, 0.055, 0.06], BODY = [0.9, 0.9, 0.9];
export const round = (k, n, far = 5) => (k.fine ? n : far);
export const wheel = (k, x, y, z, r, w, n = 10) => { // axle along x
  const m = round(k, n, 6), P = (a, q, s) => [x + (s * w) / 2, y + Math.cos(a) * q, z + Math.sin(a) * q];
  for (let i = 0; i < m; i++) { const a = (i / m) * 6.2832, b = ((i + 1) / m) * 6.2832; k.quad('wall', P(a, r, -1), P(a, r, 1), P(b, r, 1), P(b, r, -1), k.uv('ribs', 0.4, w), [0.035, 0.034, 0.032]); for (const s of [-1, 1]) k.quad('wall', s > 0 ? [x + w / 2, y, z] : P(b, r, s), s > 0 ? P(b, r, s) : [x - w / 2, y, z], P(a, r, s), P(a, r, s), k.uv('plain', 0.3, 0.3), i % 2 ? [0.06, 0.058, 0.055] : [0.045, 0.043, 0.04]); if (k.fine) for (const s of [-1, 1]) k.quad('wall', [x + s * (w / 2 + 0.01), y, z], P(a, r * 0.55, s * 1.03), P(b, r * 0.55, s * 1.03), P(b, r * 0.55, s * 1.03), k.uv('plain', 0.3, 0.3), [0.4, 0.39, 0.37]); }
};

// Parts that keep their own colour whatever the car is painted: glass, lamps, rubber, bumpers. carPaint() in shading.js reads the marker, and takes v as the roughness
export const raw = (k, rough, draw, yes = true) => { const o = k.out.wall.uv, n = o.length; draw(); if (yes) for (let i = n; i < o.length; i += 2) { o[i] = -9; o[i + 1] = rough; } };
const RUBBER = [0.022, 0.021, 0.02], ALLOY = [0.34, 0.35, 0.36], STEEL = [0.2, 0.2, 0.2], PLASTIC = [0.05, 0.05, 0.052], CHROME = [0.55, 0.55, 0.53], HEADLAMP = [0.3, 0.33, 0.35], TAIL = [0.34, 0.012, 0.01], DARK = [0.012, 0.014, 0.016];

// A wheel on the axis x, outside towards +x, radius and width 1: scaled to fit, and turned by Traffic.jsx when it rolls
export function roller(k, spokes = 5) {
  const n = k.fine ? 20 : 8, P = (i, r, x) => { const a = (-i / n) * 6.2832; return [x, Math.cos(a) * r, Math.sin(a) * r]; };
  raw(k, 0.85, () => { for (let i = 0; i < n; i++) { k.quad('wall', P(i, 1, -0.5), P(i, 1, 0.4), P(i + 1, 1, 0.4), P(i + 1, 1, -0.5), [0, 0, 1, 1], RUBBER); k.quad('wall', P(i, 1, 0.4), P(i, 0.7, 0.5), P(i + 1, 0.7, 0.5), P(i + 1, 1, 0.4), [0, 0, 1, 1], RUBBER); } });
  raw(k, 0.3, () => { for (let i = 0; i < n; i++) { const on = Math.floor((i * spokes * 2) / n) % 2 === 0, c = k.fine ? (on ? ALLOY : DARK) : STEEL, d = on ? 0.36 : 0.05; if (k.fine) k.quad('wall', P(i, 0.7, 0.5), P(i, 0.62, 0.4), P(i + 1, 0.62, 0.4), P(i + 1, 0.7, 0.5), [0, 0, 1, 1], ALLOY); k.quad('wall', P(i, k.fine ? 0.62 : 0.7, 0.4), [d, 0, 0], [d, 0, 0], P(i + 1, k.fine ? 0.62 : 0.7, 0.4), [0, 0, 1, 1], c); } });
}
export const wheelOf = (k, name, spokes) => { if (k.plain || !model(k, `${name} wheel`)) roller(k, spokes); };
const fit = (k, list, name) => { for (const [x, r, z, w, spokes] of list) for (const s of [-1, 1]) { // the same wheel, standing still and part of the body
  const o = k.out.wall, n = o.p.length; if (k.fine) wheelOf(k, name, spokes); else roller(k, spokes); const { t } = k;
  for (let i = n; i < o.p.length; i += 3) { const q = [s * (x + (o.p[i] - t.x) * w), r + (o.p[i + 1] - t.y) * r, z + s * (o.p[i + 2] - t.z) * r], m = [s * o.n[i], o.n[i + 1], s * o.n[i + 2]]; o.p[i] = t.x + q[0]; o.p[i + 1] = t.y + q[1]; o.p[i + 2] = t.z + q[2]; o.n[i] = m[0]; o.n[i + 2] = m[2]; }
} };

// A smooth surface through loops of points, lowest first. Each loop is given as its right half, nose to tail, and mirrored; the last one is drawn together along the middle, crown higher.
// paint(band, step): [colour] for bodywork, [colour, roughness] for a part with its own
function skin(k, halves, paint, crown = 0.03) {
  const H = halves[0].length, rows = halves.map((h) => [...h, ...h.slice(1, -1).reverse().map(([x, y, z]) => [-x, y, z])]), N = rows[0].length; rows.push(rows.at(-1).map(([, y, z], i) => [0, y + (i % (H - 1) ? crown : crown * 0.3), z]));
  const sum = rows.map((r) => r.map(() => [0, 0, 0])), faces = [];
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) {
    const e = (i + 1) % N, [a, b, c, d] = [rows[j][i], rows[j][e], rows[j + 1][e], rows[j + 1][i]], u = [0, 1, 2].map((q) => c[q] - a[q]), v = [0, 1, 2].map((q) => d[q] - b[q]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...n) < 1e-5) continue;
    faces.push([j, i, e]); for (const [J, I] of [[j, i], [j, e], [j + 1, e], [j + 1, i]]) for (let q = 0; q < 3; q++) sum[J][I][q] += n[q];
  }
  for (const q of sum.at(-1)) q[0] = 0;
  for (const [j, i, e] of faces) {
    const o = k.out.wall, n = o.n.length, [col, rough] = paint(j, i < H - 1 ? i : 2 * H - 3 - i), put = () => k.quad('wall', rows[j][i], rows[j][e], rows[j + 1][e], rows[j + 1][i], k.uv('plain', 1, 1), col); if (rough) raw(k, rough, put); else put();
    if (o.n.length > n) [[j, i], [j, e], [j + 1, e], [j + 1, i]].forEach(([J, I], m) => { const q = sum[J][I], l = Math.hypot(...q); if (l > 1e-6) { const { c, s } = k.t; o.n[n + m * 3] = (q[0] * c + q[2] * s) / l; o.n[n + m * 3 + 1] = q[1] / l; o.n[n + m * 3 + 2] = (-q[0] * s + q[2] * c) / l; } });
  }
}
const along = (pts, z) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, y] = pts[i], [b, w] = pts[i + 1]; if (z >= b) return y + ((w - y) * Math.min(1, Math.max(0, a - z))) / (a - b || 1); } return pts.at(-1)[1]; };

// L, W, H: size. h: height of the bonnet. cab: where the roof runs from and to. screen, rear: how far the two windscreens lean. r: wheel radius. cp: width of the rear pillar.
// trim: bumper colour, or none for painted. strip: a rubbing strip. panel: no glass behind the front doors. nose: how far the front drops
const axles = ({ L = 4.2 }) => [L * 0.32, -L * 0.3];
function car(k, body, o) {
  const { L = 4.2, W = 1.78, h = 0.78, cab = [-0.95, 0.75], H = 1.38, screen = 0.55, rear = 0.4, r = 0.32, cp = 0.3, trim, strip, panel, nose = 0.06, twoDoor } = o, D = L / 2, X = W / 2, [z0, z1] = cab, cowl = z1 + screen, deck = Math.max(z0 - rear, -D + 0.06), [zf, zr] = axles(o), R = r + 0.055;
  const top = (z) => along([[D, h - nose - 0.03], [D - 0.22, h - nose + 0.02], [cowl, h + 0.1], [deck, h + 0.11], [-D + 0.14, h + 0.07], [-D, h + 0.03]], z);
  const arch = (z) => { let y = 0; if (k.fine) for (const c of [zf, zr]) { const d = Math.abs(z - c); if (d < R * 0.95) y = r + Math.sqrt(R * R - d * d); } return y; };
  // plan of the right-hand side, and for each level: how far in, and how far back at the nose and the tail
  const near = k.fine ? [1, 0.8, 0.35, -0.35, -0.8, -1] : [], side = [...near.map((q) => zf + q * R), (zf + zr) / 2, ...near.map((q) => zr + q * R)];
  const plan = [[0, D], [X * 0.52, D - 0.02], [X * 0.82, D - 0.07], [X * 0.965, D - 0.19], ...side.map((z) => [X, z]), [X * 0.97, -D + 0.17], [X * 0.84, -D + 0.05], [X * 0.52, -D + 0.012], [0, -D]], last = plan.length - 1;
  const level = [[0.11, 0.07, 0.08], [0.03, 0, 0.01], [0, 0, 0], [0.006, 0.035, 0.02], [0.025, 0.07, 0.04], [0.1, 0.22, 0.13]], use = k.fine ? [0, 1, 2, 3, 4, 5] : [1, 2, 4, 5];
  const y = (j, z) => { const t = top(z), q = t - 0.07; return Math.max([0.19, 0.3, 0.46, Math.max(0.47, q - 0.165), q, t][j], j < 5 ? arch(z) : 0); };
  const at = (j, x, z) => { const end = Math.max(0, (Math.abs(z) - D + 0.5) / 0.5), [i, f, b] = level[j]; return [x * (1 - i / X), y(j, z), z > 0 ? z - f * end : z + b * end]; };
  const bump = trim ? [trim, 0.35] : [body];
  skin(k, use.map((j) => plan.map(([x, z]) => at(j, x, z))), (band, i) => {
    const j = use[band], front = i < 3, back = i >= last - 3, e = front ? i : last - 1 - i;
    if (j === 0) return [PLASTIC, 0.7]; if (j === 1 && (front || back)) return bump;
    if (j === 3 || (!k.fine && j === 2)) { if (front) return e === 0 ? [DARK, 0.5] : [HEADLAMP, 0.08]; if (back && e > 0) return [TAIL, 0.15]; }
    return [body];
  });
  raw(k, 0.9, () => k.box(0, 0.17, 0, W - 0.56, k.fine ? 0.5 : 0.1, L - 0.36, 'plain', DARK, 'lru'));
  // the glasshouse: lower edge, upper edge, roof
  const x1 = X - 0.1, x2 = X - 0.235, m = panel ? z1 - 0.75 : twoDoor ? z0 + 0.45 : (z0 + z1) / 2 - 0.02, pier = Math.min(cp, (m - deck) * 0.6), lo = (z) => top(z) - 0.03;
  const low = [[0, cowl + 0.05], [x1 * 0.87, cowl], [x1, cowl - 0.1], [x1, cowl - 0.2], [x1, m + 0.05], [x1, m - 0.05], [x1, deck + pier], [x1, deck + 0.09], [x1 * 0.85, deck], [0, deck - 0.04]], high = [[0, z1 + 0.035], [x2 * 0.87, z1], [x2, z1 - 0.06], [x2, z1 - 0.13], [x2, m + 0.05], [x2, m - 0.05], [x2, Math.min(m - 0.1, z0 + pier * 0.7)], [x2, z0 + 0.06], [x2 * 0.85, z0], [0, z0 - 0.03]];
  skin(k, [low.map(([x, z]) => [x, lo(z), z]), high.map(([x, z]) => [x, H - 0.05, z]), high.map(([x, z]) => [x * 0.91, H - 0.008, z > 0 ? z - 0.07 : z + 0.06])], (j, i) => (j > 0 ? [body] : i === 0 || i === 3 ? [GLASS, 0.05] : i === 8 || i === 5 ? (panel ? [body] : [GLASS, 0.05]) : i === 4 ? (panel ? [body] : [PLASTIC, 0.4]) : [body]), 0.022);
  if (!k.fine) return;
  const mid = [(a) => at(1, X, a)[0], (a) => at(2, X, a)[0], (a) => at(3, X, a)[0], (a) => at(4, X, a)[0]];
  raw(k, 0.6, () => {
    for (const s of [-1, 1]) for (const c of [zf, zr]) for (let i = 0; i < 6; i++) { const P = (q) => { const g = (q / 6) * 3.1416; return [s * (X - 0.24), 0.18 + Math.sin(g) * (R + 0.16), c - s * Math.cos(g) * (R + 0.02)]; }; k.quad('wall', [s * (X - 0.24), 0.18, c], P(i), P(i + 1), [s * (X - 0.24), 0.18, c], [0, 0, 1, 1], DARK); } // inside the arches
    for (const z of [Math.min(cowl - 0.2, zf - R - 0.06), m, ...(twoDoor || panel ? [] : [Math.max(deck + pier * 0.6, zr + R * 0.72)])]) for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { // door gaps
      const P = (q, e) => [s * (mid[q](z) + 0.004), Math.max(y(q + 1, z), arch(z)), z - s * e], q = [P(j, -0.007), P(j, 0.007), P(j + 1, 0.007), P(j + 1, -0.007)]; k.quad('wall', ...q, [0, 0, 1, 1], DARK); }
    for (const s of [-1, 1]) { for (const z of twoDoor || panel ? [m + 0.16] : [m + 0.16, Math.max(deck + pier * 0.6, zr + R * 0.72) + 0.2]) k.box(s * (X - 0.008), h - 0.06, z, 0.035, 0.03, 0.17, 'plain', PLASTIC, 'fblrt'); k.box(s * (X + 0.06), h + 0.12, cowl - 0.3, 0.2, 0.13, 0.09, 'plain', PLASTIC); if (strip) k.box(s * (X - 0.002), 0.47, (zf + zr) / 2, 0.02, 0.07, zf - zr - 2 * R - 0.04, 'plain', strip, 'lrtu'); }
    k.box(0, 0.33, D - 0.005, 0.95, 0.09, 0.02, 'plain', DARK, 'f'); k.box(0, 0.47, -D - 0.002, 0.46, 0.13, 0.02, 'plain', WHITE, 'blrt'); k.box(-X * 0.5, 0.2, -D + 0.04, 0.07, 0.06, 0.12, 'plain', STEEL);
    for (const x of [-0.3, 0.32]) k.in(x, top(cowl) + 0.035, cowl + 0.0, 0.06, () => k.box(0, 0, 0, 0.55, 0.014, 0.02, 'plain', DARK, 'ft')); // wipers
  });
}

// Flat-fronted things: a tall box with a band of glass
function coach(k, { L, W, H, sill, top, bars, doors = 1 }) {
  const X = W / 2, D = L / 2;
  k.box(0, 0.34, 0, W, H - 0.44, L, 'plain', BODY, 'fblr'); k.box(0, H - 0.1, 0, W - 0.14, 0.1, L - 0.14, 'plain', BODY); raw(k, 0.06, () => { k.box(0, sill, 0, W + 0.02, top - sill, L - 0.5, 'plain', GLASS, 'lr'); k.box(0, sill - 0.1, 0, W - 0.16, top - sill + 0.2, L + 0.02, 'plain', GLASS, 'fb'); }); k.box(0, 0.5, 0, W + 0.03, 0.22, L + 0.03, 'plain', [0.16, 0.15, 0.14], 'fblr');
  raw(k, 0.9, () => { for (const z of [D * 0.6, -D * 0.56]) k.box(0, 0.3, z, W + 0.008, 0.66, 1.06, 'plain', DARK, 'lrt'); });
  if (!k.fine) return;
  for (const s of [-1, 1]) { for (let i = 1; i < bars; i++) k.box(s * (X + 0.005), sill, (i / bars - 0.5) * (L - 0.5), 0.03, top - sill, 0.1, 'plain', BODY, 'fblr'); k.box(s * (X + 0.14), sill + 0.3, D - 0.1, 0.16, 0.42, 0.1, 'plain', INK); }
  for (let i = 0; i < doors; i++) raw(k, 0.1, () => k.box(-X - 0.012, 0.42, D - 1 - i * (D + 0.4), 0.03, top - 0.42, 1, 'plain', GLASS, 'l')); // on the kerb side
}
// Cab and frame of a lorry; what it carries is drawn by the caller
function lorry(k) {
  k.box(0, 0.5, 0, 1.3, 0.24, 6.4, 'plain', INK, 'fblr'); k.box(0, 0.55, 2.35, 2.2, 1.05, 1.6, 'plain', BODY); k.box(0, 1.6, 2.2, 2.1, 0.85, 1.25, 'plain', BODY); raw(k, 0.06, () => k.box(0, 1.65, 2.22, 2.12, 0.62, 1.26, 'plain', GLASS, 'flr'));
  raw(k, 0.9, () => k.box(0, 0.42, 2.3, 2.21, 0.6, 1.04, 'plain', DARK, 'lrt'));
  if (!k.fine) return;
  for (const s of [-1, 1]) { raw(k, 0.1, () => k.box(s * 0.8, 0.8, 3.16, 0.34, 0.2, 0.03, 'plain', HEADLAMP)); k.box(s * 1.24, 1.6, 2.8, 0.2, 0.42, 0.08, 'plain', INK); k.box(s * 1, 0.6, -3.22, 0.24, 0.14, 0.05, 'plain', RED, 'b'); }
  k.box(0, 0.45, 3.18, 2.2, 0.22, 0.14, 'plain', INK); k.box(0, 0.95, 3.16, 1, 0.34, 0.02, 'louvre', INK, 'f');
}

// L, W: size. mass: how hard it is to shove, a car being 1. go: acceleration, m/s2. lamps: [x, height, how far forward, how far back]
// wheels: [x, radius, z, width, spokes] of each axle's pair. Whoever moves the vehicle sets k.noWheels and draws them itself
// k.plain: always the one drawn in code, for a car that is part of a building
const shape = ({ draw: body, ...o }) => ({ L: 4.2, W: 1.78, mass: 1, go: 3.6, ...o, draw(k, name) { if (k.plain || !this.real || !model(k, k.fine ? name : `${name} far`)) body(k); if (!k.noWheels) fit(k, o.wheels, name); } });
// Where the wheels and lamps of the models are, as measured from them. lamps: [x, height, forward, back, height at the back, x at the back]
const real = (L, W, axles, lamps, o = {}) => ({ real: true, L, W, wheels: axles.map(([x, r, z, w]) => [x, r, z, w, 10]), lamps, ...o });
const saloon = (o, { more, ...rest } = {}) => { const r = o.r ?? 0.32, X = o.W / 2; return shape({ L: o.L, W: o.W, wheels: axles(o).map((z) => [X - 0.115, r, z, 0.2, o.spokes ?? 5]), lamps: [X * 0.69, (o.h ?? 0.78) - (o.nose ?? 0.06) - 0.15, o.L / 2 - 0.07, o.L / 2 - 0.06, (o.h ?? 0.78) - 0.15], ...rest, draw: (k) => { car(k, BODY, o); more?.(k); } }); };
const heavy = [[0.98, 0.46, 2.3, 0.28, 8], [0.98, 0.46, -2, 0.42, 8]], rides = (D, X) => [[X - 0.13, 0.46, D * 0.6, 0.26, 8], [X - 0.13, 0.46, -D * 0.56, 0.26, 8]];
const MID = [[0.759, 0.312, 1.45, 0.232], [0.759, 0.312, -1.338, 0.232]], BIG = [[0.773, 0.32, 1.523, 0.25], [0.773, 0.32, -1.333, 0.25]], BOX = [[0.833, 0.351, 1.804, 0.27], [0.833, 0.351, -1.331, 0.27]];
export const FLEET = {
  sedan: saloon({ L: 4.55, W: 1.78, H: 1.4 }, real(4.54, 1.74, [[0.724, 0.298, 1.303, 0.208], [0.724, 0.298, -1.293, 0.208]], [0.48, 0.63, 2.06, 2.13, 0.68, 0.56])),
  midsize: saloon({ L: 4.95, W: 1.82, h: 0.8, cab: [-1.05, 0.5], H: 1.39, rear: 0.6, screen: 0.6 }, real(4.95, 1.82, MID, [0.53, 0.645, 2.24, 2.27, 0.73, 0.6])), hatch: saloon({ L: 3.85, W: 1.7, cab: [-1.2, 0.5], rear: 0.34, H: 1.42, cp: 0.24, spokes: 7, strip: PLASTIC }), coupe: saloon({ L: 4.35, W: 1.8, H: 1.27, cab: [-0.85, 0.2], rear: 0.85, screen: 0.78, cp: 0.34, nose: 0.1, twoDoor: true }, { go: 5 }),
  wagon: saloon({ L: 5.02, W: 1.78, cab: [-2.1, 0.55], rear: 0.22, H: 1.41, cp: 0.16, trim: PLASTIC, strip: PLASTIC, spokes: 8 }, real(5.02, 1.78, [[0.731, 0.303, 1.418, 0.223], [0.731, 0.303, -1.234, 0.223]], [0.6, 0.695, 2.15, 2.36, 0.68, 0.65])), suv: saloon({ L: 4.6, W: 1.9, h: 0.96, cab: [-1.95, 0.6], rear: 0.16, H: 1.78, screen: 0.5, r: 0.38, cp: 0.2, nose: 0.04, trim: PLASTIC, strip: PLASTIC, spokes: 6 }, { mass: 1.4 }),
  pickup: saloon({ L: 5.1, W: 1.9, h: 0.96, cab: [-0.5, 0.75], H: 1.74, rear: 0.1, screen: 0.5, r: 0.38, cp: 0.14, nose: 0.04, trim: CHROME, spokes: 6, twoDoor: true }, { mass: 1.4, ...real(5.15, 1.82, [[0.713, 0.351, 1.713, 0.269], [0.713, 0.351, -1.301, 0.269]], [0.59, 0.87, 2.42, 2.49, 0.87, 0.74]), more: (k) => raw(k, 0.8, () => k.box(0, 1.03, -1.55, 1.55, 0.075, 1.75, 'plain', DARK, 't')) }),
  classic: saloon({ L: 5.15, W: 1.88, h: 0.82, cab: [-1.05, 0.55], H: 1.4, rear: 0.5, screen: 0.5, cp: 0.42, nose: 0.01, trim: CHROME, strip: CHROME, spokes: 10 }, { go: 2.8, ...real(5.15, 1.88, BIG, [0.58, 0.66, 2.36, 2.42, 0.69, 0.67]) }), // a long American saloon, twenty years old
  taxi: saloon({ L: 5.05, W: 1.86, h: 0.82, cab: [-1.05, 0.55], H: 1.42, rear: 0.5, cp: 0.34, nose: 0.02, trim: PLASTIC, spokes: 10 }, { paint: [0.85, 0.5, 0.06], ...real(5.18, 1.88, BIG, [0.58, 0.66, 2.36, 2.42, 0.69, 0.67]), more: (k) => raw(k, 0.3, () => { k.box(0, 1.43, -0.15, 0.7, 0.17, 0.24, 'plain', [1.2, 1.2, 1.1]); if (k.fine) for (let i = 0; i < 20; i++) k.box(0, 0.62 + (i % 2) * 0.055, 0.52 - i * 0.055, 1.866, 0.055, 0.055, 'plain', DARK, 'lr'); }) }),
  van: saloon({ L: 4.95, W: 1.96, h: 1.02, cab: [-2.3, 1.2], H: 2.12, rear: 0.06, screen: 0.66, r: 0.34, cp: 0.1, nose: 0.02, trim: PLASTIC, panel: true, spokes: 9 }, { mass: 1.6, go: 2.8, ...real(4.9, 1.96, BOX, [0.67, 0.965, 2.41, 2.38, 0.88, 0.76]) }),
  police: saloon({ L: 5, W: 1.84, h: 0.8, cab: [-1.05, 0.5], H: 1.4, rear: 0.6, screen: 0.6 }, { paint: [0.5, 0.5, 0.52], go: 5, ...real(5, 1.84, MID, [0.5, 0.645, 2.26, 2.27, 0.73, 0.6]) }),
  ambulance: saloon({ L: 5, W: 1.98, h: 1.02, cab: [-2.3, 1.2], H: 2.26, rear: 0.06, screen: 0.66, r: 0.34, cp: 0.1, panel: true }, { paint: [0.85, 0.85, 0.83], mass: 1.8, go: 3, ...real(5, 1.98, BOX, [0.66, 0.965, 2.41, 2.38, 0.87, 0.75]) }),
  stepvan: shape({ L: 5.6, W: 2.05, mass: 2, go: 2.4, wheels: rides(2.8, 1.025), paint: [0.5, 0.42, 0.33], lamps: [0.78, 0.75, 2.8, 2.8], draw: (k) => { coach(k, { L: 5.6, W: 2.05, H: 2.65, sill: 1.35, top: 2, bars: 2 }); k.box(0, 1.3, -0.75, 2.1, 0.75, 4, 'plain', BODY, 'lr'); if (k.fine) for (const s of [-1, 1]) k.box(0, 1.45, -0.9, 2.12, 0.3, 2.4, 'plain', [0.3, 0.12 + s * 0.02, 0.05], 'lr'); } }),
  bus: shape({ L: 10.4, W: 2.46, mass: 5, go: 1.5, wheels: rides(5.2, 1.23), paint: [0.72, 0.68, 0.56], lamps: [0.95, 0.72, 5.2, 5.2], draw: (k) => { coach(k, { L: 10.4, W: 2.46, H: 2.95, sill: 1.25, top: 2.25, bars: 8, doors: 2 }); k.box(0, 0.75, 0, 2.48, 0.34, 10.42, 'plain', [0.08, 0.2, 0.17], 'fblr'); k.box(0, 2.42, 5.2, 1.7, 0.34, 0.05, 'plain', [0.9, 0.5, 0.08], 'f'); k.box(0, 2.95, -2.6, 1.6, 0.24, 2.2, 'plain', GREY); } }),
  truck: shape({ mass: 3.4, go: 1.7, ...real(5.88, 2.16, [[0.899, 0.356, 1.873, 0.251], [0.876, 0.356, -1.472, 0.436]], [0.8, 0.915, 2.78, 2.77, 0.6, 0.66]), draw: (k) => { lorry(k); k.box(0, 0.85, -0.85, 2.36, 2.35, 4.7, 'ribs', [0.75, 0.73, 0.67]); if (k.fine) for (const s of [-1, 1]) k.box(s * 0.6, 0.95, -3.22, 1.1, 2.1, 0.04, 'plain', [0.62, 0.6, 0.55], 'blrt'); } }), // without its model it is a little longer than it says
  tipper: shape({ L: 6.6, W: 2.4, mass: 4, go: 1.5, wheels: heavy, lamps: [0.8, 0.9, 3.2, 3.24], draw: (k) => { lorry(k); const c = [0.42, 0.24, 0.07]; for (const s of [-1, 1]) k.box(s * 1.12, 0.9, -0.95, 0.12, 1.15, 4.5, 'steel', c); for (const z of [-3.15, 1.25]) k.box(0, 0.9, z, 2.34, 1.25, 0.12, 'steel', c); k.box(0, 0.86, -0.95, 2.2, 0.75, 4.4, 'gravel', [0.3, 0.26, 0.2], 't'); k.box(0, 2.1, 1.7, 2.1, 0.08, 1.1, 'plain', c, 'fblrtu'); } }),
  flatbed: shape({ L: 6.6, W: 2.4, mass: 3, go: 1.8, wheels: heavy, lamps: [0.8, 0.9, 3.2, 3.24], draw: (k) => { lorry(k); k.box(0, 0.85, -0.9, 2.36, 0.2, 4.6, 'planks', [0.36, 0.24, 0.14]); k.box(0, 1.05, 1.3, 2.3, 0.9, 0.1, 'steel', GREY); for (let i = 0; i < 3; i++) k.box((i - 1) * 0.72, 1.05, -1, 0.6, 0.5 + (i % 2) * 0.35, 3.6, 'steel', [0.3, 0.2, 0.13]); } }),
};
export const draw = (k, name) => FLEET[name].draw(k, name);
