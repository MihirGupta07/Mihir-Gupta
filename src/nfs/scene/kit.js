// The parts every building is put together from. No three.js and no DOM, so Node can test it.
// Two materials cover the whole city:
//   wall   the trim sheet: brick, concrete, siding, roofs, cornices, metal
//   front  whatever is glass or glows: window walls, shop displays, doors, signs
// Each building is built twice by the same code: `fine` with real depth and fittings, and plain for the distance.

// ---------- colours ----------
export const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
export const mul = (a, b) => (typeof b === 'number' ? a.map((v) => v * b) : a.map((v, i) => v * b[i]));

// ---------- where things are in the textures ----------
// Tiles that repeat both ways are written as 64 * column + 1 + u, and shading.js folds them back into their cell.
// Everything else has v shifted down by 2, which tells the shader to read it as it stands.
export const FOLD = 64;
export const TILES = ['brick', 'conc', 'stucco', 'siding', 'clad', 'stone', 'block', 'gravel', 'stripes', 'shingle', 'rust', 'tile', 'planks', 'glass', 'paving', 'metal'];
export const TILE = Object.fromEntries(TILES.map((n, i) => [n, { i, m: { brick: 2.4, siding: 2.4, clad: 3, block: 2.4, stripes: 1.6, shingle: 3, tile: 2, planks: 2.4, gravel: 6 }[n] ?? 4 }]));
const fold = (i, u0, v0, u1, v1) => { const x = (i % 4) * FOLD + 1, y = Math.floor(i / 4) * FOLD + 1; return [x + u0, y + v0, x + u1, y + v1]; };
export const ROWS = [['plain', 192, 8], ['cornice', 128, 4], ['ribs', 128, 3], ['tiles', 160, 4], ['panel', 128, 6], ['steel', 96, 4], ['louvre', 96, 2], ['shutter', 96, 4]]; // name, pixels, metres per repeat
export const TRIMS = {}, SHEET_H = 2048;
{ let y = 0; for (const [n, h, m] of ROWS) { TRIMS[n] = [-1 - (y + h - 3) / SHEET_H, -1 - (y + 3) / SHEET_H, m, y, h]; y += h; } }

export const FRONT = { w: 2048, h: 6144 };
const px = (x, y, w, h) => [(x + 2) / FRONT.w, -1 - (y + h - 2) / FRONT.h, (x + w - 2) / FRONT.w, -1 - (y + 2) / FRONT.h];
// Shops: name, board and letter colours, window display, then how ads.js paints the sign: kind, face, small print, second colour, logo
export const SHOPS = [
  ['LUCKY NOODLE', '#b3201a', '#ffd23c', 'cafe', 'split', 'fat', 'BOWLS & DUMPLINGS|TO GO', '#5a0f0c'], ["DUKE'S", '#f4efe0', '#b3201a', 'parts', 'logo', 'cond', 'AUTO REPAIR  ·  TIRES  ·  BRAKES', '#14346b', 'tyre'],
  ['ACE PAWN', '#ffd11a', '#14110c', 'goods', 'box', 'cond', 'CASH LOANS  ·  GOLD  ·  GUITARS', '#b3201a'], ['Café 07', '#241a14', '#f2d9a4', 'cafe', 'gilt', 'script', 'ESPRESSO  ·  BREAKFAST ALL DAY'],
  ['GROOVE', '#17141c', '#ff8a1e', 'records', 'channel', 'fat', 'NEW & USED VINYL', '#e8356a', 'record'], ['KWIK STOP', '#0d5c3a', '#ffffff', 'food', 'split', 'cond', 'OPEN|24 HOURS', '#ff6a14'],
  ['SUDS', '#e9f3f4', '#1668a8', 'laundry', 'logo', 'fat', 'COIN LAUNDRY  ·  DROP-OFF SERVICE', '#2ea3c9', 'bubbles'], ["Sal's Pizza", '#f6efdd', '#c0261c', 'cafe', 'logo', 'script', 'BY THE SLICE  ·  WE DELIVER 555-0177', '#1f6b3a', 'slice'],
  ["VIC'S BARBER SHOP", '#f3ead6', '#1d2f5c', 'goods', 'box', 'slab', 'WALK-INS WELCOME', '#b3201a'], ['KEEL HARDWARE', '#e08a14', '#15110d', 'parts', 'box', 'slab', 'LUMBER  ·  PAINT  ·  KEYS CUT', '#15110d'],
  ['HARBOR BOOKS', '#16301f', '#e6c676', 'records', 'gilt', 'serif', 'NEW  ·  USED  ·  RARE'], ['Pier 9 Diner', '#0f2f4e', '#ff5a3c', 'cafe', 'channel', 'script', 'SEAFOOD  ·  BURGERS  ·  SHAKES', '#8fd6e8'],
  ['Fern & Daughter', '#2c4a2c', '#f3e7c8', 'food', 'gilt', 'script', 'FLOWERS FOR EVERY OCCASION'], ['VOLTA', '#0b1c3c', '#ffe01a', 'screens', 'channel', 'gothic', 'CELL PHONES  ·  STEREO  ·  TV', '#5aa0ff', 'bolt'],
  ['Oven Street Bakery', '#f1dfb8', '#6a2b14', 'food', 'box', 'fat', 'FRESH BREAD DAILY', '#c4661c'], ['HALLORAN', '#f4f1e8', '#12305f', 'parts', 'split', 'gothic', 'NEW & USED|MOTORS', '#b3201a'],
  ['BAY LIQUOR', '#1a0f12', '#ff3b2e', 'food', 'channel', 'cond', 'BEER  ·  WINE  ·  LOTTO', '#ffd23c'], ['FOCAL', '#e8b80f', '#17161a', 'screens', 'logo', 'gothic', 'CAMERAS  ·  1-HOUR PHOTO', '#b3201a', 'lens'],
  ['Morrow & Sons', '#14161d', '#d9c07a', 'clothes', 'gilt', 'serif', 'TAILORS  ·  SINCE 1938'], ['CROSS PHARMACY', '#f5f6ef', '#0d7a43', 'food', 'logo', 'gothic', 'PRESCRIPTIONS  ·  COSMETICS', '#c0261c', 'cross'],
  ['DRIFT', '#e2521a', '#fff3d4', 'clothes', 'split', 'cond', 'SURF  SKATE|SNOW', '#12323c'], ['MERIDIAN TRAVEL', '#1b6fa8', '#ffffff', 'screens', 'box', 'gothic', 'FLIGHTS  ·  CRUISES  ·  VISAS', '#ffd23c'],
  ['REWIND', '#5a1a6a', '#ffd21a', 'records', 'split', 'fat', 'VIDEO & DVD|GAMES', '#d3221c'], ['GREENFIELD MARKET', '#1f6a34', '#fff6dc', 'food', 'box', 'slab', 'PRODUCE  ·  DELI  ·  LOTTO', '#f0a21c'],
];
export const DISPLAYS = ['cafe', 'parts', 'goods', 'records', 'food', 'laundry', 'screens', 'clothes'];
export const DOORS = ['lobby', 'shop', 'service', 'house', 'dock', 'roller', 'office'];
export const STRIPS = ['HOTEL', 'PARKING', 'DINER'];
export const PLATES = ['1', '2', '3', '4', '5', '6', 'OPEN', 'BAR', 'EAT', 'GAS', 'CAFÉ', '24H', '+', 'STORAGE', 'FREIGHT', 'EXIT'];
export const ADS = ['cola', 'snacks', 'watch', 'radio', 'boxing', 'neon', 'poster', 'sale']; // 256 px pictures; the neon cell holds two signs
export const NEON = ['OPEN', 'COCKTAILS'];
export const WAYS = ['DOWNTOWN', 'CAMDEN BEACH', 'ROSEWOOD', 'INDUSTRIAL', 'INTERSTATE 07', 'BUS STOP', 'ROAD WORK', 'DELIVERIES'];
export const ICONS = ['up', 'left', 'right', 'bus', 'meter', 'news', 'ice', 'danger', 'hat', 'noentry', 'lift', 'works', 'P', 'sale', 'half', 'rail'];
export const at = {
  ad: (i) => px(i * 256, 3072, 256, 256), neon: (i) => px(5 * 256, 3072 + i * 128, 256, 128), way: (i) => px((i % 4) * 512, 3328 + Math.floor(i / 4) * 64, 512, 64), icon: (n) => px(ICONS.indexOf(n) * 128, 3456, 128, 128),
  mural: (i) => px(i * 512, 3584, 512, 512), tag: (i) => px(1536, 3584 + i * 256, 512, 256),
  display: (n) => px(DISPLAYS.indexOf(n) * 256, 2048, 256, 256), door: (n) => px(DOORS.indexOf(n) * 256, 2304, 256, 256), strip: (n) => px(1792 + STRIPS.indexOf(n) * 64, 2304, 64, 256),
  sign: (i) => px((i % 2) * 1024, 4096 + Math.floor(i / 2) * 96, 1024, 96), wide: (i) => px((i % 4) * 512, i < 4 ? 2560 : 5248, 512, 256), tall: (i) => px(i * 256, 5504, 256, 512), marquee: (i) => px(i * 1024, 6016, 1024, 128), plate: (n) => px(PLATES.indexOf(n) * 128, 2944, 128, 128),
};

export const GLOW = px(1994, 2314, 44, 100), TUBES = ['#18f0c8', '#ff2a24', '#ffc028'], tube = (i) => px(1990, 2432 + i * 42, 52, 38); // patches of plain light, and of each colour of neon

// ---------- window walls ----------
// One bay of one floor: where the opening is (win: left, right, bottom, top as fractions), how deep it sits, how far the
// bands between floors stand back from the piers (band), what the wall is made of, and how textures.js paints the glass.
export const STYLES = [
  { name: 'curtain', wall: 'metal', col: '#66717a', bay: 3.4, floor: 3.6, win: [0.04, 0.96, 0.26, 0.98], dep: 0.2, band: 0.5, glass: 'blue', panes: 2 },
  { name: 'bronze', wall: 'metal', col: '#5a4c3e', bay: 2.6, floor: 3.6, win: [0.12, 0.88, 0.16, 0.98], dep: 0.4, band: 0.75, glass: 'bronze', panes: 1 },
  { name: 'ribbon', wall: 'conc', col: '#d6cab6', bay: 5, floor: 3.6, win: [0.05, 0.95, 0.32, 0.84], dep: 0.4, band: 0.05, glass: 'grey', panes: 4 },
  { name: 'punched', wall: 'conc', col: '#b9ae9a', bay: 3.2, floor: 3.5, win: [0.2, 0.8, 0.24, 0.8], dep: 0.5, band: 0.08, glass: 'grey', panes: 2, sill: true },
  { name: 'frame', wall: 'conc', col: '#c4b7a2', bay: 4.8, floor: 3.7, win: [0.09, 0.91, 0.13, 0.94], dep: 0.8, band: 0.12, glass: 'blue', panes: 3 },
  { name: 'deco', wall: 'stone', col: '#d9c9a8', bay: 2.8, floor: 3.5, win: [0.25, 0.75, 0.16, 0.9], dep: 0.6, band: 0.6, glass: 'grey', panes: 2 },
  { name: 'redbrick', wall: 'brick', col: '#8c5f4b', bay: 3.1, floor: 3.5, win: [0.28, 0.72, 0.22, 0.78], dep: 0.3, band: 0.1, glass: 'sash', panes: 1, sill: true },
  { name: 'loft', wall: 'brick', col: '#7d5a48', bay: 4.2, floor: 3.8, win: [0.13, 0.87, 0.2, 0.82], dep: 0.38, band: 0.12, glass: 'sash', panes: 3, sill: true },
  { name: 'buffbrick', wall: 'brick', col: '#c9ab82', bay: 3, floor: 3.5, win: [0.26, 0.74, 0.18, 0.84], dep: 0.34, band: 0.3, glass: 'sash', panes: 1, sill: true },
  { name: 'stucco', wall: 'stucco', col: '#e9dcc2', bay: 3.4, floor: 3.4, win: [0.3, 0.7, 0.2, 0.78], dep: 0.28, band: 0.1, glass: 'sash', panes: 1, shutters: true, sill: true },
  { name: 'hotel', wall: 'stucco', col: '#ecd3b4', bay: 4, floor: 3.4, win: [0.12, 0.88, 0.05, 0.8], dep: 0.6, band: 0.1, glass: 'grey', panes: 2 },
  { name: 'house', wall: 'siding', col: '#e8e0ce', bay: 2.9, floor: 2.9, win: [0.29, 0.71, 0.26, 0.76], dep: 0.12, band: 0.1, glass: 'sash', panes: 1, sill: true },
  { name: 'mill', wall: 'brick', col: '#84604f', bay: 4.6, floor: 4.6, win: [0.14, 0.86, 0.2, 0.84], dep: 0.45, band: 0.25, glass: 'grid', panes: 1, sill: true },
  { name: 'clerestory', wall: 'clad', col: '#bcb8aa', bay: 5, floor: 5, win: [0.08, 0.92, 0.5, 0.86], dep: 0.14, band: 0.3, glass: 'grid', panes: 1 },
  { name: 'deck', wall: 'conc', col: '#c0b6a4', bay: 6, floor: 3.2, win: [0.05, 0.95, 0.36, 0.9], dep: 1.3, band: 0.02, glass: 'void', panes: 1 },
  { name: 'seventies', wall: 'conc', col: '#cfc3ab', bay: 2.4, floor: 3.4, win: [0.16, 0.84, 0.1, 0.94], dep: 0.45, band: 0.4, glass: 'panel', panes: 1 },
];
export const styleOf = Object.fromEntries(STYLES.map((s, i) => [s.name, { ...s, i, rgb: hex(s.col) }]));

// ---------- the pen ----------
export const HASH = (a, n) => { let t = Math.imul((a ^ (n * 374761393)) >>> 0, 668265263); t = Math.imul(t ^ (t >>> 15), 2246822519); return ((t ^ (t >>> 13)) >>> 0) / 4294967296; };
export const empty = () => ({ p: [], n: [], uv: [], c: [], index: [] });
export class Kit {
  // out: { wall, front }, each { p, n, uv, c, index }. The origin is the middle of the building at ground floor level, +z to the street.
  constructor(out, { x, y, z, yaw, seed = 0 }, fine) { this.out = out; this.fine = fine; this.seed = Math.floor(seed * 4294967295); this.t = { x, y, z, c: Math.cos(yaw), s: Math.sin(yaw) }; this.stack = []; this.tint = [1, 1, 1]; }
  r(n) { return HASH(this.seed, n); } // the n-th random number of this building: the same one in both levels of detail
  pick(n, list) { return list[Math.floor(this.r(n) * list.length)]; }
  in(x, y, z, yaw, draw) { // draw something in its own frame
    const t = this.t, c = Math.cos(yaw), s = Math.sin(yaw); this.stack.push(t);
    this.t = { x: t.x + x * t.c + z * t.s, y: t.y + y, z: t.z - x * t.s + z * t.c, c: t.c * c - t.s * s, s: t.s * c + t.c * s };
    draw(this); this.t = this.stack.pop(); return this;
  }
  sides(w, d, draw) { for (let i = 0; i < 4; i++) this.in(...[[0, 0, d / 2], [w / 2, 0, 0], [0, 0, -d / 2], [-w / 2, 0, 0]][i], (i * Math.PI) / 2, () => draw(i, i % 2 ? d : w)); } // front, right, back, left; +z always faces out
  // corners anticlockwise seen from outside
  quad(m, a, b, c, d, [u0, v0, u1, v1], col = [1, 1, 1]) {
    const o = this.out[m], { t } = this, k = o.p.length / 3;
    // from the diagonals, so a triangle (two corners the same) works too
    const e0 = c[0] - a[0], e1 = c[1] - a[1], e2 = c[2] - a[2], f0 = d[0] - b[0], f1 = d[1] - b[1], f2 = d[2] - b[2];
    let nx = e1 * f2 - e2 * f1, ny = e2 * f0 - e0 * f2, nz = e0 * f1 - e1 * f0; const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-7) return; // no area, nothing to draw; a zero normal would turn the whole screen black
    nx /= l; ny /= l; nz /= l;
    const X = nx * t.c + nz * t.s, Z = -nx * t.s + nz * t.c;
    for (let i = 0; i < 4; i++) { const q = i === 0 ? a : i === 1 ? b : i === 2 ? c : d; o.p.push(t.x + q[0] * t.c + q[2] * t.s, t.y + q[1], t.z - q[0] * t.s + q[2] * t.c); o.n.push(X, ny, Z); o.c.push(col[0], col[1], col[2]); }
    o.uv.push(u0, v0, u1, v0, u1, v1, u0, v1); o.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  uv(t, w, h, u = 0, v = 0) { const q = TILE[t]; if (q) return fold(q.i, u / q.m, v / q.m, (u + w) / q.m, (v + h) / q.m); const [v0, v1, m] = TRIMS[t]; return [u / m, v0, (u + w) / m, v1]; }
  // Upright rectangle facing +z, from (x, y), and a flat one facing up
  wall(x, y, z, w, h, t, col) { this.quad('wall', [x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], this.uv(t, w, h, x + 60, Math.max(0, y)), col); }
  flat(x, y, z, w, d, t, col, up = 1) { const a = [x - w / 2, y, z + (up * d) / 2], b = [x + w / 2, y, z + (up * d) / 2]; this.quad('wall', a, b, [b[0], y, z - (up * d) / 2], [a[0], y, z - (up * d) / 2], this.uv(t, w, d), col); }
  pane(cell, x, y, z, w, h, col) { this.quad('front', [x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], cell, col); }
  // Box centred on x, z and standing on y. sides: any of front, back, left, right, top, underside
  box(x, y, z, w, h, d, t = 'plain', col, sides = 'fblrt') {
    const X = w / 2, Z = d / 2, P = (a, b, c) => [x + a * X, y + b * h, z + c * Z], has = (q) => sides.includes(q), V = Math.max(0, y);
    if (has('f')) this.quad('wall', P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), this.uv(t, w, h, 0, V), col);
    if (has('b')) this.quad('wall', P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), this.uv(t, w, h, 0, V), col);
    if (has('r')) this.quad('wall', P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), this.uv(t, d, h, 0, V), col);
    if (has('l')) this.quad('wall', P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), this.uv(t, d, h, 0, V), col);
    const f = TILE[t] ? t : 'plain';
    if (has('t')) this.quad('wall', P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), this.uv(f, w, d), col);
    if (has('u')) this.quad('wall', P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1), this.uv(f, w, d), col);
  }
  // Round or many-sided: radius r0 at the bottom, r1 at the top; sx and sz squash it
  drum(x, y, z, r0, r1, h, n, t = 'plain', col, { cap = true, turn = 0, sx = 1, sz = 1, cell, from = 0, to = n } = {}) {
    const P = (k, r, q) => { const a = turn + (k / n) * Math.PI * 2; return [x + Math.sin(a) * r * sx, y + q, z + Math.cos(a) * r * sz]; }, len = 2 * Math.PI * Math.max(r0, r1) / n, sl = Math.hypot(h, r1 - r0);
    for (let k = from; k < to; k++) {
      this.quad(cell ? 'front' : 'wall', P(k, r0, 0), P(k + 1, r0, 0), P(k + 1, r1, h), P(k, r1, h), cell ? cell(k, len, h) : this.uv(t, len, sl, k * len), col);
      if (cap && r1 > 0.05) this.quad('wall', [x, y + h, z], P(k, r1, h), P(k + 1, r1, h), [x, y + h, z], this.uv(TILE[t] ? t : 'plain', len, r1), col);
    }
  }
  // Roof running along x: a list of [z, y] points from the street side to the back, with end walls
  roof(w, pts, { t = 'tiles', col, over = 0.4, end = 'plain', endCol = col, base = 0 } = {}) {
    let run = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [z0, y0] = pts[i], [z1, y1] = pts[i + 1], l = Math.hypot(z1 - z0, y1 - y0), X = w / 2 + over;
      if (l > 0.01) this.quad('wall', [-X, y0, z0], [X, y0, z0], [X, y1, z1], [-X, y1, z1], this.uv(t, w, l, 0, run), col); run += l;
      if (end) for (const s of [1, -1]) { const A = [s * w / 2, base, z0], B = [s * w / 2, base, z1], C = [s * w / 2, y1, z1], D = [s * w / 2, y0, z0], u = this.uv(end, Math.abs(z1 - z0), Math.max(y0, y1) - base); s > 0 ? this.quad('wall', A, B, C, D, u, endCol) : this.quad('wall', B, A, D, C, u, endCol); }
    }
  }

  // ---------- facades ----------
  // A wall of windows w wide and h high, standing on the frame's origin and facing +z
  facade(name, w, h, { tint = this.tint, low = false, u = 0 } = {}) {
    const s = styleOf[name], n = Math.max(1, Math.round(w / s.bay)), m = Math.max(1, Math.round(h / s.floor)), B = w / n, F = h / m, off = (Math.floor(this.r(3) * 4) + u) % 4, z = this.fine ? -s.dep : 0, X = w / 2, [x0, x1, y0, y1] = s.win, col = mul(s.rgb, tint);
    this.quad('front', [-X, 0, z], [X, 0, z], [X, h, z], [-X, h, z], fold(s.i, off / 4, 0, (off + n) / 4, m / 4), tint);
    if (!this.fine) return { n, m, B, F };
    for (let i = 0; i <= n; i++) { // piers
      const l = i ? (i - 1 + x1) * B - X : -X, r = i < n ? (i + x0) * B - X : X;
      this.wall(l, 0, 0, r - l, h, s.wall, col);
      if (i) this.quad('wall', [l, 0, z], [l, 0, 0], [l, h, 0], [l, h, z], this.uv(s.wall, s.dep, h), mul(col, 0.9));
      if (i < n) this.quad('wall', [r, 0, 0], [r, 0, z], [r, h, z], [r, h, 0], this.uv(s.wall, s.dep, h), mul(col, 0.9));
    }
    const b = -s.dep * s.band - 0.015, k = mul(col, s.name === 'curtain' ? 0.8 : 0.95);
    for (let j = 0; j <= m; j++) { // bands
      const lo = j ? (j - 1 + y1) * F : 0, hi = j < m ? (j + y0) * F : h;
      if (hi - lo < 0.02) continue;
      this.wall(-X, lo, b, w, hi - lo, s.wall, k);
      if (j < m && hi < 14) this.quad('wall', [-X, hi, b], [X, hi, b], [X, hi, z], [-X, hi, z], this.uv(s.wall, w, s.dep), k);
      if (j) this.quad('wall', [-X, lo, z], [X, lo, z], [X, lo, b], [-X, lo, b], this.uv(s.wall, w, s.dep), mul(k, 0.8));
    }
    if (low) for (let j = 0; j < Math.min(m, 4); j++) for (let i = 0; i < n; i++) { // the storeys people see up close
      const l = (i + x0) * B - X, ww = (x1 - x0) * B, y = (j + y0) * F;
      if (s.sill) { this.box(l + ww / 2, y - 0.14, 0.07, ww + 0.3, 0.14, 0.2, 'plain', [0.72, 0.68, 0.6], 'flrtu'); this.box(l + ww / 2, (j + y1) * F, 0.04, ww + 0.36, 0.22, 0.12, 'plain', [0.7, 0.66, 0.58], 'flru'); }
      if (s.shutters) for (const q of [l - 0.32, l + ww + 0.32]) this.box(q, y, 0.04, 0.52, (y1 - y0) * F, 0.08, 'louvre', this.trim2 ?? [0.12, 0.2, 0.17], 'flr');
      if (['sash', 'grey'].includes(s.glass) && s.sill && this.r(400 + i * 7 + j * 31) > 0.86) this.box(l + ww / 2, y, 0.24, 0.72, 0.46, 0.5, 'louvre', [0.5, 0.49, 0.45], 'flrtu'); // air conditioner
    }
    return { n, m, B, F };
  }
  // Four walls of it. plain: which sides are blind party walls
  tier(name, w, d, h, { plain = [], ...o } = {}) {
    let grid; const s = styleOf[name];
    this.sides(w, d, (i, L) => { if (plain.includes(i)) this.wall(-L / 2, 0, 0, L, h, s.wall, mul(mul(s.rgb, o.tint ?? this.tint), 0.92)); else { const g = this.facade(name, L, h, { ...o, low: i === 0, u: i }); if (!i) grid = g; } });
    return grid;
  }

  // ---------- roofs ----------
  parapet(w, d, y, { t = 'cornice', col = [0.62, 0.56, 0.47], out = 0.35, h = 1.2, deck = [0.3, 0.28, 0.25] } = {}) {
    if (!this.fine) return this.box(0, y - h * 0.45, 0, w + out * 2, h, d + out * 2, t, col);
    this.flat(0, y + 0.03, 0, w, d, 'gravel', deck);
    this.sides(w, d, (i, L) => {
      this.in(0, y, 0, 0, () => {
        this.box(0, -h * 0.45, out / 2 - 0.12, L + out * 2, h * 0.55, out + 0.24, t, col, 'flrtu'); // the moulding
        this.box(0, h * 0.1, -0.12, L, h * 0.45, 0.3, 'plain', mul(col, 1.06), 'fbt');
        if (out > 0.3) this.box(0, -h * 0.45 - 0.26, out * 0.2, L + out * 0.8, 0.26, out * 0.4 + 0.1, 'plain', mul(col, 0.86), 'flru');
      });
    });
  }
  // What flat roofs carry. Placed on a grid, so nothing overlaps
  plant(w, d, y, { tank = false, mast = false, big = 1 } = {}) {
    const nx = Math.max(1, Math.floor(w / 6)), nz = Math.max(1, Math.floor(d / 6)), cell = (i, j) => [((i + 0.5) / nx - 0.5) * (w - 2), ((j + 0.5) / nz - 0.5) * (d - 2)], grey = [0.5, 0.49, 0.45];
    let n = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++, n++) {
      const [x, z] = cell(i, j), q = this.r(50 + n), v = this.r(90 + n);
      if (n === Math.floor(this.r(48) * nx * nz)) { // stair head, and a water tank beside or on it
        this.box(x, y, z, 3.6, 2.9, 3.2, 'block', [0.5, 0.45, 0.38]); if (this.fine) { this.box(x, y + 2.9, z, 4, 0.18, 3.6, 'plain', [0.4, 0.37, 0.32], 'fblrtu'); this.pane(at.door('service'), x - 0.6, y, z + 1.63, 1.2, 2.2); }
        if (tank) this.waterTank(x, y + 2.9, z);
      } else if (q < 0.42 * big) { // air handling unit
        const L = 1.8 + v * 1.8; this.box(x, y + 0.25, z, L, 1.5, 1.7, 'louvre', grey);
        if (this.fine) { this.box(x, y, z, L - 0.3, 0.25, 1.3, 'plain', [0.2, 0.2, 0.19], 'fblr'); this.drum(x - L / 4, y + 1.75, z, 0.6, 0.6, 0.22, 10, 'plain', [0.28, 0.28, 0.27]); if (v > 0.4) this.box(x, y + 0.6, z - 1.5, 0.7, 0.6, 1.6, 'metal', [0.62, 0.61, 0.57], 'blrtu'); }
      } else if (this.fine && q < 0.55) { this.drum(x, y, z, 0.28, 0.28, 1.1, 8, 'metal', grey); this.drum(x, y + 1.1, z, 0.5, 0.2, 0.3, 8, 'metal', grey); }
      else if (this.fine && q < 0.66) { this.box(x, y, z, 2.6, 0.5, 1.8, 'plain', [0.42, 0.4, 0.36], 'fblr'); this.quad('front', [x - 1.3, y + 0.5, z + 0.9], [x + 1.3, y + 0.5, z + 0.9], [x + 1.3, y + 0.95, z - 0.9], [x - 1.3, y + 0.95, z - 0.9], at.door('office')); }
      else if (this.fine && q < 0.74) for (const o of [0, 0.5]) this.box(x + o, y, z, 0.18, 0.7, Math.min(5, d / nz), 'metal', [0.45, 0.42, 0.36], 'fblrt');
    }
    if (mast) this.mast(w * 0.3, y, -d * 0.25, 6 + this.r(47) * 8);
  }
  waterTank(x, y, z, k = 1) {
    const wood = [0.3, 0.19, 0.11];
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(x + a * 1.1 * k, y, z + b * 1.1 * k, 0.18, 2 * k, 0.18, 'plain', [0.12, 0.11, 0.1], 'fblr');
    this.drum(x, y + 2 * k, z, 1.75 * k, 1.65 * k, 3 * k, this.fine ? 12 : 7, 'planks', wood, { cap: false }); this.drum(x, y + 5 * k, z, 1.95 * k, 0.05, 1.3 * k, this.fine ? 12 : 7, 'metal', [0.26, 0.22, 0.18]); this.drum(x, y + 2 * k - 0.02, z, 1.75 * k, 0.05, -0.02, 7, 'plain', [0.1, 0.09, 0.08], { cap: false });
    if (this.fine) for (const q of [0.5, 1.5, 2.4]) this.drum(x, y + (2 + q) * k, z, 1.79 * k, 1.77 * k, 0.07, 12, 'plain', [0.12, 0.11, 0.1], { cap: false });
  }
  mast(x, y, z, h) { const c = [0.36, 0.34, 0.31]; this.box(x, y, z, 0.22, h, 0.22, 'plain', c, 'fblr'); if (this.fine) for (const q of [0.55, 0.72, 0.88]) this.box(x, y + h * q, z, 1.8 - q, 0.08, 0.08, 'plain', c, 'fblrtu'); }

  // ---------- fittings ----------
  sign(i, x, y, z, w, h = w / 8) { const k = this.fine ? 'flrtu' : 'f'; if (this.fine) this.box(x, y - 0.06, z - 0.12, w + 0.14, h + 0.12, 0.2, 'plain', [0.1, 0.095, 0.09], k); this.pane(at.sign(i), x - w / 2, y, z, w, h); }
  // A billboard fixed to a wall, edged with a neon tube (one of TUBES), with light bulbs, or (null) with nothing
  poster(cell, x, y, z, w, h, neon) {
    if (this.fine) this.box(x, y - 0.25, z - 0.1, w + 0.5, h + 0.5, 0.3, 'plain', [0.07, 0.068, 0.065], 'flrtu');
    this.pane(cell, x - w / 2, y, z + 0.07, w, h, [1.15, 1.15, 1.15]);
    const bar = (X, Y, W, H, c, cell = GLOW) => this.pane(cell, x + X - W / 2, y + Y - H / 2, z + 0.1, W, H, c);
    if (neon >= 0) { const c = [1.6, 1.6, 1.6]; for (const s of [0, 1]) { bar(0, s * h, w + 0.3, 0.22, c, tube(neon)); bar((s - 0.5) * w, h / 2, 0.22, h, c, tube(neon)); } return; }
    if (neon === null) return;
    if (!this.fine) return;
    for (const s of [0, 1]) { for (let i = 0, n = Math.round(w / 0.75); i <= n; i++) bar((i / n - 0.5) * w, s * (h + 0.24) - 0.12, 0.15, 0.15, [1.9, 1.7, 1.3]); for (let i = 1, n = Math.round(h / 0.75); i < n; i++) bar((s - 0.5) * (w + 0.24), (i / n) * h, 0.15, 0.15, [1.9, 1.7, 1.3]); }
  }
  plate(n, x, y, z, w) { this.pane(at.plate(n), x - w / 2, y, z, w, w); }
  // Sign standing out from the wall, read from both directions along the street
  blade(cell, x, y, w, h) {
    this.box(x, y, 0.35 + w / 2, 0.3, h, w, 'plain', [0.09, 0.09, 0.09], 'ftu');
    for (const s of [1, -1]) this.in(x + s * 0.16, y, 0.35 + w / 2, (s * Math.PI) / 2, () => this.pane(cell, -w / 2 + 0.06, 0.06, 0.01, w - 0.12, h - 0.12));
    if (this.fine) for (const q of [0.15, 0.85]) this.box(x, y + h * q, 0.2, 0.08, 0.08, 0.4, 'plain', [0.09, 0.09, 0.09], 'lrtu');
  }
  awning(x, y, w, col, out = 1.3) {
    this.quad('wall', [x - w / 2, y - 0.75, out], [x + w / 2, y - 0.75, out], [x + w / 2, y, 0.05], [x - w / 2, y, 0.05], this.uv('stripes', w, 1.5), col);
    this.quad('wall', [x - w / 2, y - 1, out], [x + w / 2, y - 1, out], [x + w / 2, y - 0.75, out], [x - w / 2, y - 0.75, out], this.uv('stripes', w, 0.25), col);
    this.quad('wall', [x - w / 2, y, 0.04], [x + w / 2, y, 0.04], [x + w / 2, y - 0.75, out - 0.01], [x - w / 2, y - 0.75, out - 0.01], this.uv('plain', w, 1.5), mul(col, 0.4));
  }
  rail(x, y, z, w, h = 1, col = [0.09, 0.085, 0.08]) { for (const q of [0.12, 0.5, 1]) this.box(x, y + h * q - 0.05, z, w, 0.05, 0.05, 'plain', col, 'fbt'); const n = Math.max(1, Math.round(w / 0.9)); for (let i = 0; i <= n; i++) this.box(x + (i / n - 0.5) * w, y, z, 0.04, h, 0.04, 'plain', col, 'fblr'); }
  balcony(x, y, w, solid, col = [0.66, 0.6, 0.5]) {
    this.box(x, y - 0.18, 0.6, w, 0.18, 1.2, 'plain', col, 'flrtu');
    if (solid) { this.box(x, y, 1.14, w, 0.95, 0.1, 'stucco', col, 'fbt'); for (const s of [-1, 1]) this.box(x + s * (w / 2 - 0.05), y, 0.57, 0.1, 0.95, 1.14, 'stucco', col, 'lrt'); }
    else { this.rail(x, y, 1.14, w); for (const s of [-1, 1]) this.in(x + s * (w / 2), y, 0.57, Math.PI / 2, () => this.rail(0, 0, 0, 1.14)); }
  }
  // Iron stairs down the front: a landing on every floor and a flight between each pair
  fireEscape(x, y0, F, floors) {
    const c = [0.1, 0.085, 0.075], W = 4.4;
    for (let j = 0; j < floors; j++) {
      const y = y0 + j * F + 0.1, s = j % 2 ? -1 : 1;
      if (!this.fine) { if (j < 9) this.box(x, y, 0.6, W, 0.12, 1.2, 'plain', c, 'ftu'); continue; }
      this.box(x, y, 0.62, W, 0.08, 1.2, 'louvre', c, 'flrtu'); this.rail(x, y + 0.08, 1.2, W, 0.95, c);
      for (const q of [-1, 1]) { this.box(x + (q * W) / 2, y + 1, 0.62, 0.05, 0.05, 1.2, 'plain', c, 'lrtu'); this.box(x + q * (W / 2 - 0.3), y - 0.7, 0.3, 0.06, 0.7, 0.06, 'plain', c, 'fblr'); }
      if (j + 1 < floors) for (const z of [0.4, 0.95]) this.quad('wall', [x - s * 1.5, y + 0.05, z], [x - s * 1.5, y + 0.05, z + 0.12], [x + s * 1.3, y + F, z + 0.12], [x + s * 1.3, y + F, z], this.uv('steel', 4, 0.2), c);
      if (j + 1 < floors) for (let k = 1; k < 9; k++) this.box(x + s * (-1.5 + (2.8 * k) / 9), y + (F * k) / 9, 0.72, 0.26, 0.04, 0.6, 'plain', c, 'ftu');
    }
    if (this.fine) for (const o of [-0.25, 0.25]) this.box(x - W / 2 + 0.6 + o, y0 - 1.9, 1, 0.05, 2, 0.05, 'plain', c, 'fblr');
  }
  pipe(x, y, h, r = 0.09, col = [0.2, 0.18, 0.16]) { this.box(x, y, r + 0.05, r * 2, h, r * 2, 'plain', col, 'flr'); for (let q = 1.5; q < Math.min(h, 14); q += 3) this.box(x, y + q, 0.1, r * 3.4, 0.1, 0.26, 'plain', col, 'flrt'); }
  lamp(x, y, z = 0.2) { this.box(x, y, z, 0.3, 0.22, 0.4, 'plain', [0.1, 0.1, 0.1], 'flrt'); this.quad('front', [x - 0.13, y - 0.01, z - 0.18], [x + 0.13, y - 0.01, z - 0.18], [x + 0.13, y - 0.01, z + 0.18], [x - 0.13, y - 0.01, z + 0.18], GLOW, [1.5, 1.5, 1.5]); }

  // Floodlight on an arm, aimed at the yard
  flood(x, y) { this.box(x, y, 0.5, 0.08, 0.08, 1, 'plain', [0.12, 0.12, 0.11]); this.box(x, y - 0.05, 1, 0.6, 0.34, 0.16, 'plain', [0.14, 0.14, 0.13], 'blrtu'); this.quad('front', [x - 0.27, y - 0.06, 1.0], [x + 0.27, y - 0.06, 1.0], [x + 0.27, y + 0.24, 1.1], [x - 0.27, y + 0.24, 1.1], GLOW, [1.5, 1.38, 1.15]); }

  // ---------- ground floors ----------
  // Row of shops: glass set back between piers, stall riser, recessed door, sign board, sometimes an awning
  shops(w, h, { wall = 'stone', col = [0.5, 0.45, 0.37], n = Math.max(1, Math.round(w / 6.4)), names, first = Math.floor(this.r(7) * SHOPS.length), awn = 0.5, board = 0.95, signs = true } = {}) {
    const M = w / n, pier = 0.55, top = h - board - 0.35, tops = [[0.42, 0.08, 0.05], [0.06, 0.16, 0.11], [0.09, 0.13, 0.26], [0.5, 0.3, 0.07], [0.4, 0.37, 0.3]];
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * M, id = names ? names[i % names.length] : (first + i * 7) % SHOPS.length, inner = M - pier, sh = SHOPS[id], left = this.r(200 + i) < 0.5 ? -1 : 1, dw = 1.25, bg = hex(sh[1]), tone = mul(bg[0] + bg[1] + bg[2] > 1.2 ? hex(sh[7]) : bg, 0.8);
      const sw = Math.min(inner - 0.3, board * 7.2), z = this.fine ? -0.55 : 0;
      this.pane(at.display(sh[3]), x - inner / 2, this.fine ? 0.55 : 0, z, inner, top - (this.fine ? 0.55 : 0));
      this.box(x, top, -0.2, M, h - top, 0.5, wall, col, 'fu');
      if (signs) this.sign(id, x, top + 0.2, this.fine ? 0.24 : 0.06, sw, board);
      if (this.r(350 + i) < 0.34) this.pane(at.neon(sh[3] === 'cafe' || this.r(351 + i) < 0.3 ? +(this.r(352 + i) < 0.4) : 0), x - left * inner * 0.12 - 0.55, top - 1, z + 0.05, 1.1, 0.55, [1.5, 1.5, 1.5]); // neon in the window
      if (!this.fine) continue;
      for (let q = 0; q < 3; q++) if (this.r(360 + i * 3 + q) < 0.45) { const w = 0.5 + this.r(380 + i * 3 + q) * 0.3; this.pane(this.pick(400 + i * 3 + q, [at.icon('sale'), at.icon('half'), at.ad(2), at.ad(3), at.ad(4), at.ad(6), at.ad(7)]), x - left * inner * (0.36 - q * 0.22) - w / 2, 0.72 + this.r(420 + i * 3 + q) * 0.3, z + 0.03 + q * 0.004, w, w, [0.75, 0.73, 0.68]); } // bills stuck on the glass
      this.box(x, 0, -0.42, inner, 0.55, 0.3, 'tile', tone, 'ft'); // stall riser
      const dx = x + left * (inner / 2 - dw / 2 - 0.2);
      this.box(dx, 0, -0.3, dw + 0.2, top, 0.36, 'plain', tone, 'flr'); this.pane(at.door('shop'), dx - dw / 2, 0.02, -0.1, dw, Math.min(2.5, top - 0.1));
      for (const q of [0.33, 0.66]) this.box(x - left * (dw + 0.3) / 2 + (q - 0.5) * (inner - dw - 0.3), 0.55, -0.48, 0.08, top - 0.55, 0.12, 'plain', tone, 'flr');
      this.flat(x, 0.02, -0.28, inner, 0.6, 'tile', [0.4, 0.37, 0.32]);
      if (this.r(230 + i) < awn) this.awning(x, top + 0.12, inner - 0.1, mul(tops[Math.floor(this.r(260 + i) * 5)], 1.6)); else this.lamp(x, top + board + 0.24, 0.42);
      if (this.r(290 + i) > 0.72) this.blade(at.plate(this.pick(320 + i, ['OPEN', 'BAR', 'EAT', 'CAFÉ', '24H', '+'])), x + left * (M / 2 - 0.1), top + board + 0.5, 0.9, 0.9);
    }
    for (let i = 0; i <= n; i++) { const e = i === 0 ? 0.5 : i === n ? -0.5 : 0; if (this.fine) { this.box(-w / 2 + i * M + e * pier * 0.5, 0, -0.27, e ? pier / 2 : pier, h, 0.62, wall, col, 'flr'); } else this.wall(-w / 2 + i * M + (e < 0 ? -pier / 2 : e > 0 ? 0 : -pier / 2), 0, 0.03, e ? pier / 2 : pier, h, wall, col); }
  }
  // Tall glass between columns with a way in under a canopy
  lobby(w, h, { wall = 'stone', col = [0.5, 0.45, 0.37], bay = 4.6, canopy = true } = {}) {
    const n = Math.max(3, Math.round(w / bay) | 1), B = w / n, z = this.fine ? -0.9 : 0;
    for (let i = 0; i < n; i++) { const mid = i === n >> 1; this.pane(at.door(mid ? 'lobby' : 'office'), -w / 2 + i * B, 0, z, B, h - 0.7); }
    this.wall(-w / 2, h - 0.7, 0, w, 0.7, wall, col);
    if (!this.fine) { for (let i = 0; i <= n; i++) this.wall(-w / 2 + i * B - (i === n ? 0.7 : i ? 0.35 : 0), 0, 0.02, 0.7, h - 0.7, wall, col); return; }
    this.quad('wall', [-w / 2, h - 0.7, z], [w / 2, h - 0.7, z], [w / 2, h - 0.7, 0], [-w / 2, h - 0.7, 0], this.uv('plain', w, 1), mul(col, 0.7)); this.flat(0, 0.02, -0.45, w, 0.9, 'paving', [0.5, 0.47, 0.42]);
    for (let i = 0; i <= n; i++) { const x = -w / 2 + i * B + (i === n ? -0.35 : i ? 0 : 0.35); this.box(x, 0, -0.4, 0.7, h - 0.7, 0.8, wall, col, 'flr'); this.box(x, 0, -0.38, 0.86, 0.5, 0.92, 'plain', mul(col, 0.8), 'flrt'); }
    for (let i = 0; i < n; i++) if (i !== n >> 1) { this.box(-w / 2 + (i + 0.5) * B, 0, -0.8, B - 0.7, 0.45, 0.24, 'plain', mul(col, 0.7), 'ft'); this.box(-w / 2 + (i + 0.5) * B, 0.45, -0.86, 0.08, h - 1.15, 0.1, 'plain', [0.14, 0.13, 0.12], 'flr'); }
    if (canopy) { this.box(0, h - 1.7, 0.6, B * 1.3, 0.3, 2.6, 'steel', [0.16, 0.15, 0.14], 'flrtu'); for (const s of [-1, 1]) { this.lamp(s * B * 0.35, h - 1.72, 0.8); this.box(s * B * 0.95, 0, 0.8, 1.3, 0.6, 1.3, 'conc', [0.5, 0.47, 0.42]); this.drum(s * B * 0.95, 0.6, 0.8, 0.55, 0.3, 0.9, 7, 'gravel', [0.12, 0.17, 0.06]); } }
  }
  // Backs and sides: a blank wall with the doors, vents and pipes that keep a building running
  service(w, h, wall, col, id = 0) {
    this.wall(-w / 2, 0, 0, w, h, wall, col);
    if (!this.fine) return;
    const a = this.r(500 + id), x = (a - 0.5) * (w - 9);
    if (w > 9) { this.pane(at.door('roller'), x - 1.7, 0, 0.03, 3.4, Math.min(3.2, h - 0.5)); this.box(x, Math.min(3.2, h - 0.5), 0.12, 3.8, 0.34, 0.3, 'plain', [0.16, 0.15, 0.14], 'flrtu'); }
    const y = x + (a > 0.5 ? -3.4 : 3.4);
    this.pane(at.door('service'), y - 0.55, 0, 0.03, 1.1, 2.2); this.lamp(y, 2.5); this.box(y + 1.5, 1, 0.14, 0.5, 0.8, 0.28, 'plain', [0.36, 0.37, 0.35], 'flrtu');
    this.box(-w / 2 + 1.3, h - 1.3, 0.05, 1, 0.6, 0.1, 'louvre', [0.4, 0.39, 0.36], 'flrt');
    const t = this.r(520 + id); if (w > 11 && h > 3.4 && t < 0.3) { const side = x > 0 ? -1 : 1, W = Math.min(4.8, w / 2 - 3); this.pane(at.tag(t < 0.15 ? 0 : 1), side * (w / 4 + 0.6) - W / 2, 0.25, 0.025, W, W / 2); }
    if (h > 9) this.in(0, 4.4, 0, 0, () => this.bare(w, h - 4.4, id));
  }
  // A wall with no windows, as the years leave it: an old advert or a mural, bricked-up openings, patched render, pipes and vents
  bare(w, h, id = 0) {
    const r = (n) => this.r(600 + id * 24 + n), W = Math.min(w * 0.82, h * 0.86, 11), big = W > 5 && r(0) < 0.72, x = (r(2) - 0.5) * (w - W) * 0.7;
    if (big && r(5) < 0.45) { const B = Math.min(w * 0.86, 13), y = Math.max(0.6, h - B / 2 - 1.2); this.poster(at.wide(Math.floor(r(1) * 8)), 0, y, 0.12, B, B / 2, null); if (this.fine) for (const q of [-0.3, 0, 0.3]) this.lamp(q * B, y - 0.3, 1); }
    else if (big) this.pane(at.mural(Math.floor(r(1) * 2.6)), x - W / 2, h - W - 0.7 - r(3) * Math.max(0, h - W - 1.6) * 0.5, 0.03, W, W, [0.82, 0.8, 0.76]);
    if (!this.fine) return;
    if (!big) for (let i = 0, n = Math.floor(w / 4.2), m = Math.floor(h / 3.6); i < n * m; i++) if (r(4 + (i % 9)) + this.r(700 + i) > 0.95) { const X = ((i % n) + 0.5) * (w / n) - w / 2, Y = Math.floor(i / n) * 3.6 + 1; this.wall(X - 0.55, Y, 0.015, 1.1, 1.7, i % 3 ? 'block' : 'brick', i % 3 ? [0.42, 0.4, 0.36] : [0.34, 0.24, 0.19]); this.box(X, Y - 0.14, 0.05, 1.3, 0.14, 0.1, 'plain', [0.5, 0.47, 0.41], 'flrt'); }
    for (let i = 0; i < 2; i++) { const pw = 1.4 + r(14 + i) * 2.6; this.wall((r(16 + i) - 0.5) * (w - pw) - pw / 2, r(18 + i) * (h - 2.4), 0.012, pw, 1 + r(20 + i) * 1.4, 'stucco', i ? [0.5, 0.46, 0.4] : [0.36, 0.33, 0.3]); }
    this.pipe((r(22) < 0.5 ? -1 : 1) * (w / 2 - 0.7), 0, h, 0.1, [0.2, 0.17, 0.14]); if (!big) this.box((r(23) - 0.5) * w * 0.7, h * 0.3, 0.14, 0.9, 0.7, 0.28, 'louvre', [0.42, 0.41, 0.38], 'flrtu');
  }
}
