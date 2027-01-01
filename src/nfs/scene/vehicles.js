// Every vehicle in the city, parked or moving, drawn with the building kit. k.fine is the version you drive past.
// Origin on the ground, front to +z, painted near white: the colour is multiplied in later. No three.js, so Node can use it.
import { mul } from './kit.js';

const INK = [0.05, 0.05, 0.05], GREY = [0.34, 0.34, 0.32], PALE = [0.66, 0.63, 0.56], WHITE = [0.8, 0.78, 0.7], RED = [0.45, 0.05, 0.03], GLASS = [0.045, 0.055, 0.06], BODY = [0.9, 0.9, 0.9];
export const round = (k, n, far = 5) => (k.fine ? n : far);
export const wheel = (k, x, y, z, r, w, n = 10) => { // axle along x
  const m = round(k, n, 6), P = (a, q, s) => [x + (s * w) / 2, y + Math.cos(a) * q, z + Math.sin(a) * q];
  for (let i = 0; i < m; i++) { const a = (i / m) * 6.2832, b = ((i + 1) / m) * 6.2832; k.quad('wall', P(a, r, -1), P(a, r, 1), P(b, r, 1), P(b, r, -1), k.uv('ribs', 0.4, w), [0.035, 0.034, 0.032]); for (const s of [-1, 1]) k.quad('wall', s > 0 ? [x + w / 2, y, z] : P(b, r, s), s > 0 ? P(b, r, s) : [x - w / 2, y, z], P(a, r, s), P(a, r, s), k.uv('plain', 0.3, 0.3), i % 2 ? [0.06, 0.058, 0.055] : [0.045, 0.043, 0.04]); if (k.fine) for (const s of [-1, 1]) k.quad('wall', [x + s * (w / 2 + 0.01), y, z], P(a, r * 0.55, s * 1.03), P(b, r * 0.55, s * 1.03), P(b, r * 0.55, s * 1.03), k.uv('plain', 0.3, 0.3), [0.4, 0.39, 0.37]); }
};

// Window glass: dark at the sill, catching the sky towards the top
const SKY = [0.24, 0.285, 0.31];
const pane = (k, a, b, c, d) => { k.quad('wall', a, b, c, d, k.uv('plain', 2, 1), GLASS); const v = k.out.wall.c; for (let i = 6; i > 0; i--) v[v.length - i] = SKY[(6 - i) % 3]; };

// A body lofted through a few cross-sections, a cabin, wheels in their arches, lights
function car(k, body, { L = 4.2, W = 1.78, h = 0.78, cab = [-0.95, 0.75], H = 1.38, screen = 0.55, rear = 0.4 } = {}) {
  const D = L / 2, X = W / 2, [z0, z1] = cab, cowl = z1 + screen, deck = Math.max(z0 - rear, -D + 0.06);
  // how far along, how high the bonnet or boot is there, and how far the sides are drawn in
  const all = [[D, h - 0.17, 0.17], [D - 0.16, h - 0.07, 0.07], [Math.max(cowl, D * 0.55), h + 0.03, 0], [cowl, h + 0.12, 0], [deck, h + 0.12, 0], [Math.min(deck, -D + 0.16), h + 0.06, 0.05], [-D, h - 0.03, 0.12]], S = k.fine ? all : [all[0], all[3], all[4], all[6]];
  for (let i = 0; i + 1 < S.length; i++) {
    const [za, ya, ia] = S[i], [zb, yb, ib] = S[i + 1], A = X - ia, B = X - ib, rows = k.fine ? [[0.24, 0.24, 0.07], [0.52, 0.52, 0], [ya, yb, 0.08]] : [[0.24, 0.24, 0], [ya, yb, 0.05]];
    for (let j = 0; j + 1 < rows.length; j++) { const [pa, pb, pi] = rows[j], [qa, qb, qi] = rows[j + 1]; for (const s of [-1, 1]) { const q = [[s * (A - pi), pa, za], [s * (B - pi), pb, zb], [s * (B - qi), qb, zb], [s * (A - qi), qa, za]]; k.quad('wall', ...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), k.uv('plain', 1, 1), j ? body : mul(body, 0.86)); } }
    const e = rows.at(-1)[2]; k.quad('wall', [-A + e, ya, za], [A - e, ya, za], [B - e, yb, zb], [-B + e, yb, zb], k.uv('plain', W, 1), body);
  }
  for (const s of [1, -1]) { const [, y, i] = s > 0 ? S[0] : S.at(-1), q = X - i - 0.03; k.quad('wall', [-q * s, 0.24, D * s], [q * s, 0.24, D * s], [q * s, y, D * s], [-q * s, y, D * s], k.uv('plain', W, 0.5), mul(body, 0.92)); }
  k.box(0, 0.15, 0, W - 0.24, 0.12, L - 0.3, 'plain', INK, 'fblr');
  const lo = h + 0.1, x1 = X - 0.09, x2 = X - 0.25, a = [cowl, z1 - 0.1], b = [deck, z0 + 0.1];
  pane(k, [-x1, lo, a[0]], [x1, lo, a[0]], [x2, H, a[1]], [-x2, H, a[1]]); pane(k, [x1, lo, b[0]], [-x1, lo, b[0]], [-x2, H, b[1]], [x2, H, b[1]]);
  for (const s of [-1, 1]) { const q = [[s * x1, lo, a[0]], [s * x1, lo, b[0]], [s * x2, H, b[1]], [s * x2, H, a[1]]]; pane(k, ...(s > 0 ? q : [q[1], q[0], q[3], q[2]])); }
  k.box(0, H - 0.02, (a[1] + b[1]) / 2, x2 * 2 + 0.05, 0.06, a[1] - b[1] + 0.1, 'plain', body, k.fine ? 'fblrt' : 't');
  const axles = [D * 0.64, -D * 0.6];
  for (const z of axles) for (const s of [-1, 1]) {
    if (k.fine) for (let i = 0; i < 6; i++) { const P = (q) => { const g = (q / 6) * 3.1416; return [s * (X + 0.006), 0.3 + Math.sin(g) * 0.41, z - s * Math.cos(g) * 0.41]; }; k.quad('wall', [s * (X + 0.006), 0.22, z], P(i), P(i + 1), [s * (X + 0.006), 0.22, z], k.uv('plain', 0.3, 0.3), [0.02, 0.02, 0.02]); } // the arch
    wheel(k, s * (X - 0.07), 0.32, z, 0.32, 0.2);
  }
  if (!k.fine) return;
  for (const s of [-1, 1]) {
    for (const [u, z] of [[a[0], a[1]], [(a[1] + b[1]) / 2 + 0.05, (a[1] + b[1]) / 2], [b[0], b[1]]]) { const t = 0.05, P = (x, y, q, e) => [s * (x + 0.012), y, q + e]; const q = [P(x1, lo, u, t), P(x1, lo, u, -t), P(x2, H, z, -t), P(x2, H, z, t)]; k.quad('wall', ...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), k.uv('plain', 0.1, 0.5), body); } // pillars
    k.box(s * (X - 0.37), h - 0.35, D, 0.36, 0.15, 0.05, 'plain', [0.42, 0.45, 0.46], 'flrt'); k.box(s * (X - 0.33), h - 0.28, -D, 0.38, 0.16, 0.05, 'plain', [0.5, 0.03, 0.02], 'blrt'); k.box(s * (X + 0.05), h + 0.12, a[0] - 0.28, 0.18, 0.13, 0.1, 'plain', body);
    for (const z of [a[0] - 0.34, (a[1] + b[1]) / 2, Math.max(b[1] - 0.05, axles[1] + 0.42)]) k.box(s * (X - 0.04), 0.3, z, 0.094, h - 0.24, 0.018, 'plain', INK, s > 0 ? 'r' : 'l'); k.box(s * (X - 0.02), h - 0.1, (a[1] + b[1]) / 2 + 0.14, 0.06, 0.035, 0.16, 'plain', INK, 'lrt'); // door gaps and a handle
    k.box(0, 0.24, s * (D - 0.01), W - 0.36, 0.2, 0.14, 'plain', mul(body, 0.6), 'fblrt');
  }
  k.box(0, h - 0.33, D + 0.005, 0.72, 0.12, 0.03, 'louvre', INK, 'f'); k.box(0, 0.5, -D - 0.005, 0.5, 0.12, 0.03, 'plain', WHITE, 'b');
}

// Flat-fronted things: a tall box with a band of glass
function coach(k, { L, W, H, sill, top, bars, doors = 1 }) {
  const X = W / 2, D = L / 2;
  k.box(0, 0.3, 0, W, H - 0.3, L, 'plain', BODY); k.box(0, sill, 0, W + 0.02, top - sill, L - 0.5, 'plain', mul(GLASS, 1.8), 'lr');
  k.box(0, sill - 0.1, 0, W - 0.16, top - sill + 0.2, L + 0.02, 'plain', GLASS, 'fb'); k.box(0, 0.5, 0, W + 0.03, 0.22, L + 0.03, 'plain', [0.16, 0.15, 0.14], 'fblr');
  for (const z of [D * 0.6, -D * 0.56]) for (const s of [-1, 1]) wheel(k, s * (X - 0.12), 0.44, z, 0.44, 0.26);
  if (!k.fine) return;
  for (const s of [-1, 1]) { for (let i = 1; i < bars; i++) k.box(s * (X + 0.005), sill, (i / bars - 0.5) * (L - 0.5), 0.03, top - sill, 0.1, 'plain', BODY, 'fblr'); k.box(s * (X + 0.14), sill + 0.3, D - 0.1, 0.16, 0.42, 0.1, 'plain', INK); }
  for (let i = 0; i < doors; i++) k.box(-X - 0.012, 0.42, D - 1 - i * (D + 0.4), 0.03, top - 0.42, 1, 'plain', [0.1, 0.11, 0.115], 'l'); // on the kerb side
}
// Cab and frame of a lorry; what it carries is drawn by the caller
function lorry(k) {
  k.box(0, 0.5, 0, 1.3, 0.24, 6.4, 'plain', INK, 'fblr'); k.box(0, 0.55, 2.35, 2.2, 1.05, 1.6, 'plain', BODY); k.box(0, 1.6, 2.2, 2.1, 0.85, 1.25, 'plain', BODY); k.box(0, 1.65, 2.22, 2.12, 0.62, 1.24, 'plain', GLASS, 'flr');
  for (const s of [-1, 1]) { wheel(k, s * 0.98, 0.44, 2.3, 0.44, 0.28); wheel(k, s * 0.96, 0.44, -2, 0.44, 0.44); }
  if (!k.fine) return;
  for (const s of [-1, 1]) { k.box(s * 0.8, 0.8, 3.16, 0.34, 0.2, 0.03, 'plain', PALE); k.box(s * 1.24, 1.6, 2.8, 0.2, 0.42, 0.08, 'plain', INK); k.box(s * 1, 0.6, -3.22, 0.24, 0.14, 0.05, 'plain', RED, 'b'); }
  k.box(0, 0.45, 3.18, 2.2, 0.22, 0.14, 'plain', INK); k.box(0, 0.95, 3.16, 1, 0.34, 0.02, 'louvre', INK, 'f');
}

// L, W: size. mass: how hard it is to shove, a car being 1. go: acceleration, m/s2. lamps: [x, height, how far forward, how far back]
const shape = (o) => ({ L: 4.2, W: 1.78, mass: 1, go: 3.6, ...o });
const saloon = (o, more) => { const s = shape({ L: o.L, W: o.W, ...more }); return { ...s, lamps: [s.W / 2 - 0.27, 0.6, s.L / 2, s.L / 2], draw: (k) => car(k, BODY, o) }; };
export const FLEET = {
  sedan: saloon({ L: 4.5, W: 1.78 }), hatch: saloon({ L: 3.8, W: 1.7, cab: [-1.05, 0.55], rear: 0.3 }), coupe: saloon({ L: 4.3, W: 1.78, H: 1.28, cab: [-0.8, 0.3], rear: 0.75, screen: 0.7 }, { go: 5 }),
  wagon: saloon({ L: 4.6, W: 1.78, cab: [-1.55, 0.65], rear: 0.12, H: 1.44 }), suv: saloon({ L: 4.6, W: 1.88, h: 0.95, cab: [-1.6, 0.7], rear: 0.14, H: 1.76, screen: 0.4 }, { mass: 1.4 }),
  pickup: (() => { const s = saloon({ L: 5, W: 1.86, h: 0.95, cab: [-0.2, 0.75], H: 1.7, rear: 0.12 }, { mass: 1.4 }); return { ...s, draw: (k) => { s.draw(k); k.box(0, 0.98, -1.45, 1.62, 0.14, 1.9, 'plain', INK, 't'); } }; })(),
  taxi: (() => { const s = saloon({ L: 4.6, W: 1.8 }); return { ...s, paint: [0.85, 0.5, 0.06], draw: (k) => { s.draw(k); k.box(0, 1.4, -0.1, 0.75, 0.2, 0.26, 'plain', [1.2, 1.2, 1.1]); if (k.fine) for (const q of [-1, 1]) k.box(q * 0.895, 0.66, 0, 0.02, 0.1, 3.9, 'stripes', INK, 'lr'); } }; })(),
  van: saloon({ L: 4.9, W: 1.94, h: 1.05, cab: [-2.35, 1.2], H: 2.1, rear: 0.05, screen: 0.6 }, { mass: 1.6, go: 2.8 }),
  stepvan: { ...shape({ L: 5.6, W: 2.05, mass: 2, go: 2.4 }), paint: [0.5, 0.42, 0.33], lamps: [0.78, 0.75, 2.8, 2.8], draw: (k) => { coach(k, { L: 5.6, W: 2.05, H: 2.65, sill: 1.35, top: 2, bars: 2 }); k.box(0, 1.3, -0.75, 2.1, 0.75, 4, 'plain', BODY, 'lr'); if (k.fine) for (const s of [-1, 1]) k.box(0, 1.45, -0.9, 2.12, 0.3, 2.4, 'plain', [0.3, 0.12 + s * 0.02, 0.05], 'lr'); } },
  bus: { ...shape({ L: 10.4, W: 2.46, mass: 5, go: 1.5 }), paint: [0.72, 0.68, 0.56], lamps: [0.95, 0.72, 5.2, 5.2], draw: (k) => { coach(k, { L: 10.4, W: 2.46, H: 2.95, sill: 1.25, top: 2.25, bars: 8, doors: 2 }); k.box(0, 0.75, 0, 2.48, 0.34, 10.42, 'plain', [0.08, 0.2, 0.17], 'fblr'); k.box(0, 2.42, 5.2, 1.7, 0.34, 0.05, 'plain', [0.9, 0.5, 0.08], 'f'); k.box(0, 2.95, -2.6, 1.6, 0.24, 2.2, 'plain', GREY); } },
  truck: { ...shape({ L: 6.6, W: 2.4, mass: 3.4, go: 1.7 }), lamps: [0.8, 0.9, 3.2, 3.24], draw: (k) => { lorry(k); k.box(0, 0.85, -0.85, 2.36, 2.35, 4.7, 'ribs', [0.75, 0.73, 0.67]); if (k.fine) for (const s of [-1, 1]) k.box(s * 0.6, 0.95, -3.22, 1.1, 2.1, 0.04, 'plain', [0.62, 0.6, 0.55], 'blrt'); } },
  tipper: { ...shape({ L: 6.6, W: 2.4, mass: 4, go: 1.5 }), lamps: [0.8, 0.9, 3.2, 3.24], draw: (k) => { lorry(k); const c = [0.42, 0.24, 0.07]; for (const s of [-1, 1]) k.box(s * 1.12, 0.9, -0.95, 0.12, 1.15, 4.5, 'steel', c); for (const z of [-3.15, 1.25]) k.box(0, 0.9, z, 2.34, 1.25, 0.12, 'steel', c); k.box(0, 0.86, -0.95, 2.2, 0.75, 4.4, 'gravel', [0.3, 0.26, 0.2], 't'); k.box(0, 2.1, 1.7, 2.1, 0.08, 1.1, 'plain', c, 'fblrtu'); } },
  flatbed: { ...shape({ L: 6.6, W: 2.4, mass: 3, go: 1.8 }), lamps: [0.8, 0.9, 3.2, 3.24], draw: (k) => { lorry(k); k.box(0, 0.85, -0.9, 2.36, 0.2, 4.6, 'planks', [0.36, 0.24, 0.14]); k.box(0, 1.05, 1.3, 2.3, 0.9, 0.1, 'steel', GREY); for (let i = 0; i < 3; i++) k.box((i - 1) * 0.72, 1.05, -1, 0.6, 0.5 + (i % 2) * 0.35, 3.6, 'steel', [0.3, 0.2, 0.13]); } },
};
export const draw = (k, name) => FLEET[name].draw(k);
