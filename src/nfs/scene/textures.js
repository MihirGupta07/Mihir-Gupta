// Every texture in the game, painted on canvases at load. No image downloads, nothing borrowed.
import * as THREE from 'three';
import { rng } from '../city';
import { ROADS, EXITS, PLATES, SHEET, DECALS } from './roads';
import { STYLES, TILES, TILE, ROWS, SHEET_H, FRONT, TUBES, DISPLAYS, DOORS, STRIPS, PLATES as SQUARES, WAYS, ICONS, NEON } from './kit';
import { paintAds, FACE } from './ads';

export const FONT = '"Hanken Grotesk", "Arial Narrow", Arial, sans-serif';
// read: kept in ordinary memory, for those whose pixels are read again here. Fetching them from the graphics card would hold everything up
export function canvas(w, h, draw, read = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: read }), w, h);
  return c;
}
export function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
// Tangent-space normal map from a greyscale height canvas (tiles with it)
export function normalMap(c, strength = 2) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data, k = strength / 255;
  return tex(canvas(w, h, (g) => {
    const d = g.createImageData(w, h), out = d.data;
    for (let y = 0; y < h; y++) {
      const row = y * w, up = ((y + h - 1) % h) * w, down = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++) {
        const nx = (src[(row + (x ? x - 1 : w - 1)) * 4] - src[(row + (x + 1 < w ? x + 1 : 0)) * 4]) * k, ny = (src[(down + x) * 4] - src[(up + x) * 4]) * k, l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1), i = (row + x) * 4;
        out[i] = nx * l + 127.5; out[i + 1] = ny * l + 127.5; out[i + 2] = l + 127.5; out[i + 3] = 255;
      }
    }
    g.putImageData(d, 0, 0);
  }), { srgb: false });
}
const flat = (w, h, v, read) => canvas(w, h, (g) => { g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, w, h); }, read);
const grey = (v) => `rgb(${v},${v},${v})`;
// Height and roughness for grainy ground: concrete, soil, slabs
export function grain(seed, { n = 12000, size = 2.4, bump = 0.5, rough = 225, slabs = 0, strength = 1.6 } = {}) {
  const S = 256, R = rng(seed), height = flat(S, S, 140, true), ro = flat(S, S, rough);
  speckle(height.getContext('2d'), S, S, n, R, bump, size); speckle(ro.getContext('2d'), S, S, n / 2, R, 0.3, size);
  if (slabs) for (const [c, v] of [[height, 40], [ro, 250]]) { const g = c.getContext('2d'); g.strokeStyle = grey(v); g.lineWidth = 3; for (let i = 0; i < slabs; i++) { const p = (i * S) / slabs; g.strokeRect(p, -4, S / slabs, S + 8); g.strokeRect(-4, p, S + 8, S / slabs); } }
  return { normalMap: normalMap(height, strength), roughnessMap: tex(ro, { srgb: false }), roughness: 1 };
}
function speckle(g, w, h, n, R, dark = 0.12, size = 2) {
  let was = null; // colours are set only when they change; the strength goes in globalAlpha, which needs no parsing
  for (let i = 0; i < n; i++) {
    const black = R() < 0.55; if (black !== was) { was = black; g.fillStyle = black ? '#000' : 'rgb(255,245,225)'; }
    g.globalAlpha = R() * dark * (black ? 1 : 0.7); g.fillRect(R() * w, R() * h, 1 + R() * size, 1 + R() * size);
  }
  g.globalAlpha = 1;
}
function stains(g, w, h, n, R) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, l = 40 + R() * 160, gr = g.createLinearGradient(0, y, 0, y + l);
    gr.addColorStop(0, `rgba(30,20,10,${0.06 + R() * 0.16})`); gr.addColorStop(1, 'rgba(30,20,10,0)');
    g.fillStyle = gr; g.fillRect(x, y, 3 + R() * 16, l);
  }
}

// ---------- roads: u across, v along (12 m) ----------
// The road types sit side by side in one texture, so every road in the city is one material
export function roadSheet() {
  // the stone in the tarmac is the same everywhere: drawn once, stamped on every type
  const stones = [canvas(512, 512, (g) => speckle(g, 512, 512, 60000, rng(77), 0.75, 1.6), true), canvas(512, 512, (g) => speckle(g, 512, 512, 22000, rng(78), 0.12, 1.4))];
  const all = ROADS.map((kind) => roadTexture(kind, stones)), side = (pick, srgb) => tex(canvas(ROADS.length * 512, 512, (g) => all.forEach((t, i) => g.drawImage(pick(t).image, i * 512, 0))), { srgb });
  return { map: side((t) => t.map, true), normalMap: side((t) => t.normalMap, false), roughnessMap: side((t) => t.roughnessMap, false), roughness: 1 };
}
function roadTexture(kind, stones) {
  const R = rng(kind.length * 77), height = flat(512, 512, 130, true), ro = flat(512, 512, 228), hg = height.getContext('2d'), rg = ro.getContext('2d');
  hg.drawImage(stones[0], 0, 0);
  const map = tex(canvas(512, 512, (g, w, h) => {
    g.fillStyle = { highway: '#857f72', ramp: '#7d776a', boulevard: '#67625a', avenue: '#69645b', street: '#656058', residential: '#6e685d', industrial: '#746b5d', alley: '#6a6356' }[kind];
    g.fillRect(0, 0, w, h);
    const lanes = { highway: 6, boulevard: 4, avenue: 4, street: 2, residential: 2, industrial: 2, ramp: 2, alley: 1 }[kind], lw = w / lanes;
    for (let i = 0; i < lanes; i++) for (const o of [0.28, 0.72]) { // tyre wear
      const x = (i + o) * lw, gr = g.createLinearGradient(x - lw * 0.16, 0, x + lw * 0.16, 0);
      gr.addColorStop(0, 'rgba(15,13,12,0)'); gr.addColorStop(0.5, 'rgba(15,13,12,.26)'); gr.addColorStop(1, 'rgba(15,13,12,0)');
      g.fillStyle = gr; g.fillRect(x - lw * 0.16, 0, lw * 0.32, h);
      const sh = rg.createLinearGradient(x - lw * 0.16, 0, x + lw * 0.16, 0); // polished by tyres
      sh.addColorStop(0, 'rgba(145,145,145,0)'); sh.addColorStop(0.5, 'rgba(145,145,145,.7)'); sh.addColorStop(1, 'rgba(145,145,145,0)');
      rg.fillStyle = sh; rg.fillRect(x - lw * 0.16, 0, lw * 0.32, h);
    }
    g.drawImage(stones[1], 0, 0);
    g.strokeStyle = 'rgba(20,18,16,.5)'; g.lineWidth = 1.5; // cracks
    for (let i = 0; i < 7; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); hg.beginPath(); hg.moveTo(x, y); for (let k = 0; k < 9; k++) { g.lineTo(x += (R() - 0.5) * 34, y += R() * 26); hg.lineTo(x, y); } g.stroke(); hg.strokeStyle = '#000'; hg.lineWidth = 2.5; hg.stroke(); }
    if (kind === 'industrial' || kind === 'alley') for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '24,20,16' : '120,108,88'},${0.1 + R() * 0.16})`; g.fillRect(R() * w, R() * h, 50 + R() * 150, 40 + R() * 160); } // patched and oily
    if (kind === 'highway') { g.fillStyle = 'rgba(20,18,16,.4)'; g.fillRect(0, 0, w, 3); g.fillRect(0, h / 2, w, 3); } // concrete slabs
    if (kind === 'alley') return;
    const line = (x, y, lw, lh) => { g.fillRect(x, y, lw, lh); rg.fillStyle = grey(155); rg.fillRect(x, y, lw, lh); }; // paint is smoother than the stone it covers
    const white = 'rgba(228,222,205,.82)', yellow = 'rgba(222,166,46,.92)', t = kind === 'highway' ? 5 : 7;
    g.fillStyle = white;
    if (kind === 'residential') { g.fillStyle = yellow; line(w / 2 - t / 2, 0, t, h * 0.25); return; } // no edge lines on back streets
    line(w * 0.03, 0, t, h); line(w * 0.97 - t, 0, t, h);
    if (kind === 'highway') for (const x of [0.0, 0.982]) for (let y = 0; y < h; y += 16) line(w * x, y, w * 0.018, 4); // rumble strips
    if (kind === 'ramp') { line(w / 2 - t / 2, 0, t, h * 0.3); return; }
    if (kind === 'boulevard') { const m = w * (1.3 / 19); g.fillStyle = yellow; line(w / 2 - m - t * 2, 0, t, h); line(w / 2 + m + t, 0, t, h); g.fillStyle = white; for (const x of [0.25, 0.75]) line(w * x - t / 2, 0, t, h * 0.36); return; }
    for (let i = 1; i < lanes; i++) if (i !== lanes / 2) line(i * lw - t / 2, 0, t, h * 0.36);
    g.fillStyle = yellow;
    if (kind === 'street') line(w / 2 - t / 2, 0, t, h * 0.5);
    else { line(w / 2 - t * 1.6, 0, t, h); line(w / 2 + t * 0.6, 0, t, h); }
    g.globalCompositeOperation = 'multiply'; speckle(g, w, h, 2500, R, 0.3, 3);
  }));
  return { map, normalMap: normalMap(height, 0.7), roughnessMap: tex(ro, { srgb: false }), roughness: 1 };
}
export const plainTexture = (color, seed = 3, n = 9000, dark = 0.16, slabs = 0) => tex(canvas(256, 256, (g, w, h) => {
  g.fillStyle = color; g.fillRect(0, 0, w, h); speckle(g, w, h, n, rng(seed), dark, 2.5);
  if (slabs) { g.strokeStyle = 'rgba(40,34,26,.4)'; g.lineWidth = 2; for (let i = 0; i < slabs; i++) { const p = (i * w) / slabs; g.strokeRect(p, -2, w / slabs, h + 4); g.strokeRect(-2, p, w + 4, h / slabs); } }
}));

// ---------- facades: 4 bays x 4 floors per tile ----------
// ---------- walls ----------
// One repeat of a wall material, 256 px square, near white so that vertex colours can tint it. The trim sheet holds them all.
const tiles = {};
function wallTile(name) {
  if (tiles[name]) return tiles[name];
  const S = 256, R = rng(300 + TILES.indexOf(name)), bump = flat(S, S, 128, true), H = bump.getContext('2d');
  const map = canvas(S, S, (g) => {
    g.fillStyle = grey(222); g.fillRect(0, 0, S, S);
    const put = (x, y, w, h, shade, up) => { if (shade) { g.fillStyle = shade; g.fillRect(x, y, w, h); } if (up !== undefined) { H.fillStyle = grey(up); H.fillRect(x, y, w, h); } };
    const line = 'rgba(40,30,22,.34)', tone = (k) => `rgba(${R() < 0.55 ? '0,0,0' : '255,236,210'},${(R() * k).toFixed(3)})`;
    if (name === 'brick') for (let j = 0; j < 32; j++) for (let i = 0; i < 12; i++) { const w = S / 11, x = i * w - (j % 2 ? w / 2 : 0); put(x, j * 8, w, 8, tone(0.22), 165 + R() * 30); put(x, j * 8, 1.6, 8, line, 70); if (!i) put(0, j * 8, S, 1.6, line, 70); }
    else if (name === 'block' || name === 'stone') { const n = name === 'block' ? 12 : 5, w = name === 'block' ? S / 5 : S / 3; for (let j = 0; j < n; j++) for (let i = 0; i < 6; i++) { const h = S / n, x = i * w - (j % 2 ? w / 2 : 0); put(x, j * h, w, h, tone(0.13), 160 + R() * 20); put(x, j * h, 2.4, h, 'rgba(40,30,22,.25)', 80); if (!i) put(0, j * h, S, 2.4, 'rgba(40,30,22,.25)', 80); } }
    else if (name === 'conc') { for (const q of [0, 128]) { put(q, 0, 2, S, 'rgba(0,0,0,.2)', 90); put(0, q, S, 2, 'rgba(0,0,0,.2)', 90); } for (const x of [32, 96, 160, 224]) for (const y of [32, 96, 160, 224]) put(x - 2, y - 2, 4, 4, 'rgba(0,0,0,.35)', 60); }
    else if (name === 'siding') for (let y = 0; y < S; y += 16) { put(0, y, S, 13, tone(0.06), 190 - (y % 32)); put(0, y + 13, S, 3, 'rgba(30,22,14,.4)', 50); }
    else if (name === 'clad') for (let x = 0; x < S; x += 16) { put(x, 0, 6, S, 'rgba(20,16,10,.26)', 60); put(x + 7, 0, 5, S, 'rgba(255,250,235,.16)', 210); }
    else if (name === 'stripes') for (let x = 0; x < S; x += 64) put(x, 0, 32, S, '#fff');
    else if (name === 'shingle') for (let j = 0; j < 16; j++) { for (let i = 0; i < 12; i++) put(i * 22 + (j % 2) * 11 - 11, j * 16, 20, 16, tone(0.24), 150 + R() * 50); put(0, j * 16 + 13, S, 3, 'rgba(0,0,0,.42)', 50); }
    else if (name === 'rust') { stains(g, S, S, 60, R); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${90 + R() * 60},${40 + R() * 25},16,${R() * 0.22})`; g.beginPath(); g.ellipse(R() * S, R() * S, 4 + R() * 26, 8 + R() * 40, 0, 0, 7); g.fill(); } for (const y of [0, 128]) put(0, y, S, 2, 'rgba(0,0,0,.3)', 80); }
    else if (name === 'tile') for (let i = 0; i < 16; i++) { put(i * 16, 0, 1.5, S, 'rgba(0,0,0,.25)', 70); put(0, i * 16, S, 1.5, 'rgba(0,0,0,.25)', 70); }
    else if (name === 'planks') for (let i = 0; i < 12; i++) { put(i * 21.33, 0, 21.33, S, tone(0.25), 160 + R() * 30); put(i * 21.33, 0, 2, S, 'rgba(0,0,0,.45)', 50); }
    else if (name === 'glass') { const v = g.createLinearGradient(0, 0, 0, S); v.addColorStop(0, '#d5dde0'); v.addColorStop(1, '#8e9a9d'); g.fillStyle = v; g.fillRect(0, 0, S, S); for (const q of [0, 128]) { put(q, 0, 5, S, '#4a4d4b', 210); put(0, q, S, 5, '#4a4d4b', 210); } }
    else if (name === 'paving') for (const q of [0, 64, 128, 192]) { put(q, 0, 2, S, 'rgba(0,0,0,.22)', 90); put(0, q, S, 2, 'rgba(0,0,0,.22)', 90); }
    else if (name === 'metal') for (const q of [0, 128]) { put(q, 0, 2.5, S, 'rgba(0,0,0,.35)', 70); put(0, q, S, 2.5, 'rgba(0,0,0,.35)', 70); }
    speckle(g, S, S, name === 'gravel' ? 9000 : 2600, R, name === 'gravel' ? 0.4 : 0.1, name === 'gravel' ? 3 : 2); speckle(H, S, S, name === 'gravel' ? 7000 : 2000, R, name === 'gravel' ? 0.5 : 0.14, 2);
  });
  return tiles[name] = { map, bump, rough: { metal: 105, glass: 34, tile: 95, clad: 135, siding: 165, stripes: 190, stone: 200, conc: 228, brick: 232, block: 232 }[name] ?? 222 };
}

// ---------- fronts: everything that is glass or glows ----------
// Sixteen window walls (4 bays by 4 floors each) above, then shop displays, doors, signs. Laid out by kit.js.
const GLASS = { blue: [[104, 126, 142], [40, 32, 24]], bronze: [[86, 68, 48], [30, 24, 16]], grey: [[70, 76, 80], [34, 30, 26]], sash: [[58, 64, 68], [36, 32, 26]], grid: [[84, 92, 88], [40, 36, 26]], void: [[26, 24, 22], [8, 6, 4]], panel: [[74, 82, 84], [34, 30, 24]] };
export function fronts(photos = null) {
  const { w: W, h: H } = FRONT, R = rng(77), half = (v, read) => { const c = flat(W / 2, H / 2, v, read), g = c.getContext('2d'); g.scale(0.5, 0.5); return [c, g]; };
  const [bump, b] = half(150, true), [rough, r] = half(222), [lit, l] = half(0);
  const map = canvas(W, H, (g) => {
    // up: height, ro: roughness, glow: 0..1 of the same colour
    const put = (x, y, w, h, col, up, ro, glow) => { g.fillStyle = col; g.fillRect(x, y, w, h); if (up !== undefined) { b.fillStyle = grey(up); b.fillRect(x, y, w, h); } if (ro !== undefined) { r.fillStyle = grey(ro); r.fillRect(x, y, w, h); } if (glow) { l.globalAlpha = glow; l.fillStyle = col; l.fillRect(x, y, w, h); l.globalAlpha = 1; } };
    const clip = (x, y, w, h, draw) => { for (const c of [g, b, r, l]) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); } draw(); for (const c of [g, b, r, l]) c.restore(); };
    const pane = (x, y, w, h, kind, chance) => {
      const v = R(), top = GLASS[kind][0].map((n, i) => n + v * GLASS[kind][1][i]), gr = g.createLinearGradient(x, y, x + w * 0.4, y + h);
      gr.addColorStop(0, `rgb(${top.map((n) => n + (kind === 'void' ? 0 : 34))})`); gr.addColorStop(0.55, `rgb(${top})`); gr.addColorStop(1, `rgb(${top.map((n) => n * 0.6)})`);
      put(x, y, w, h, gr, 60, kind === 'void' ? 240 : 22 + R() * 24);
      if (kind !== 'void' && R() < 0.45) { g.fillStyle = `rgba(${R() < 0.6 ? '222,208,178' : '150,140,124'},${0.35 + R() * 0.35})`; g.fillRect(x, y, w, h * (0.15 + R() * 0.6)); } // blinds
      if (R() < chance) { l.fillStyle = ['#ffcf86', '#ffdfae', '#ffb760'][Math.floor(R() * 3)]; l.globalAlpha = 0.3 + R() * 0.5; l.fillRect(x, y, w, h); l.globalAlpha = 1; }
    };
    STYLES.forEach((s, i) => {
      const X = (i % 4) * 512, Y = Math.floor(i / 4) * 512, t = wallTile(s.wall), n = Math.max(1, Math.round((s.bay * 4) / TILE[s.wall].m)), m = Math.max(1, Math.round((s.floor * 4) / TILE[s.wall].m)), [x0, x1, y0, y1] = s.win, q = 128;
      clip(X, Y, 512, 512, () => {
        for (let a = 0; a < n; a++) for (let c = 0; c < m; c++) { g.drawImage(t.map, X + (a * 512) / n, Y + (c * 512) / m, 512 / n, 512 / m); b.drawImage(t.bump, X + (a * 512) / n, Y + (c * 512) / m, 512 / n, 512 / m); }
        g.globalCompositeOperation = 'multiply'; g.fillStyle = s.col; g.fillRect(X, Y, 512, 512); g.globalCompositeOperation = 'source-over';
        for (let a = 0; a < 4; a++) for (let c = 0; c < 4; c++) {
          const x = X + (a + x0) * q, y = Y + (c + 1 - y1) * q, w = (x1 - x0) * q, h = (y1 - y0) * q, bar = { sash: '#e4dac6', grid: '#4c4a42', blue: '#3e464c', bronze: '#2a211a', grey: '#5c564c', panel: '#4a463e', void: '#8d8577' }[s.glass];
          if (s.glass === 'void') { pane(x, y, w, h, 'void', 0); l.fillStyle = '#ffd9a0'; l.globalAlpha = 0.55; l.fillRect(x + w * 0.3, y + 5, w * 0.16, 4); l.globalAlpha = 1; if (R() < 0.7) { const cw = w * 0.34, cx = x + w * (R() < 0.5 ? 0.08 : 0.54); put(cx, y + h * 0.62, cw, h * 0.38, ['#6a6a68', '#5a2c24', '#2f3d4a', '#8a857a'][Math.floor(R() * 4)]); put(cx + cw * 0.15, y + h * 0.4, cw * 0.7, h * 0.24, '#26282a'); } continue; }
          put(x, y, w, h, bar, 205, 150);
          if (s.glass === 'grid') { for (let u = 0; u < 5; u++) for (let v = 0; v < 4; v++) pane(x + 3 + (u * (w - 3)) / 5, y + 3 + (v * (h - 3)) / 4, (w - 3) / 5 - 3, (h - 3) / 4 - 3, 'grid', 0.1); continue; }
          if (s.glass === 'panel') { put(x, y + h * 0.62, w, h * 0.38, '#4f6a66', 190, 150); pane(x + 4, y + 4, w - 8, h * 0.56, 'grey', 0.2); continue; }
          for (let p = 0; p < s.panes; p++) {
            const pw = w / s.panes, px = x + p * pw;
            pane(px + 3, y + 4, pw - 6, h - 8, s.glass, s.glass === 'sash' ? 0.24 : 0.17);
            if (s.glass === 'sash') { put(px + 3, y + h * 0.47, pw - 6, 5, bar, 215, 180); if (s.panes === 1) put(px + pw / 2 - 1.5, y + 4, 3, h - 8, bar, 200, 180); }
          }
        }
      });
    });
    // shop displays: a lit room behind glass
    DISPLAYS.forEach((n, i) => clip(i * 256, 2048, 256, 256, () => {
      const X = i * 256, Y = 2048, room = g.createLinearGradient(0, Y, 0, Y + 256); room.addColorStop(0, '#f0cf98'); room.addColorStop(0.6, '#b98f5c'); room.addColorStop(1, '#5a4128');
      put(X, Y, 256, 256, room, 90, 60); l.globalAlpha = 0.42; l.fillStyle = room; l.fillRect(X, Y, 256, 256); l.globalAlpha = 1;
      for (let k = 0; k < 4; k++) put(X + 24 + k * 60, Y + 14, 26, 5, '#fff2d0', undefined, undefined, 0.95);
      const any = (a) => a[Math.floor(R() * a.length)];
      const shelf = (y, cols, w, h) => { put(X, Y + y, 256, 6, '#4b3826'); for (let x = 6; x < 250; x += w + 3 + R() * 4) put(X + x, Y + y - h * (0.6 + R() * 0.4), w, h, any(cols), undefined, undefined, 0.16); };
      if (n === 'cafe') { for (let k = 0; k < 4; k++) { put(X + 16 + k * 62, Y + 176, 42, 6, '#3a281a'); put(X + 35 + k * 62, Y + 180, 4, 60, '#2b1e14'); put(X + 12 + k * 62, Y + 156, 14, 70, '#6a2c1e'); g.fillStyle = '#2c2119'; g.beginPath(); g.arc(X + 52 + k * 62, Y + 142, 10, 0, 7); g.fill(); put(X + 42 + k * 62, Y + 152, 20, 30, any(['#39475a', '#5d4a34', '#7a3a2c'])); } put(X, Y + 60, 256, 34, '#3d2a1c'); for (let k = 0; k < 3; k++) put(X + 14 + k * 82, Y + 64, 66, 25, '#efe3c6', undefined, undefined, 0.5); }
      else if (n === 'laundry') for (let j = 0; j < 2; j++) for (let k = 0; k < 4; k++) { const x = X + 8 + k * 62, y = Y + 80 + j * 82; put(x, y, 56, 76, '#dcdad2', undefined, undefined, 0.2); g.fillStyle = '#39454d'; g.beginPath(); g.arc(x + 28, y + 42, 20, 0, 7); g.fill(); g.strokeStyle = '#8f9498'; g.lineWidth = 4; g.stroke(); put(x + 6, y + 6, 44, 8, '#6a6f73'); }
      else if (n === 'screens') for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) { put(X + 8 + k * 62, Y + 58 + j * 62, 54, 44, '#17181a'); put(X + 13 + k * 62, Y + 62 + j * 62, 44, 32, any(['#5f8ea6', '#a8b9b4', '#7892a8', '#c9a86a']), undefined, undefined, 0.55); }
      else if (n === 'clothes') for (let k = 0; k < 5; k++) { const x = X + 26 + k * 50, c = any(['#4d5a6b', '#8a3b2a', '#c9b98f', '#3b4a38', '#6b5474']); g.fillStyle = '#d8c3a0'; g.beginPath(); g.arc(x, Y + 92, 10, 0, 7); g.fill(); put(x - 18, Y + 104, 36, 58, c); put(x - 13, Y + 162, 11, 70, '#2e2f33'); put(x + 2, Y + 162, 11, 70, '#2e2f33'); }
      else for (const y of [92, 144, 196, 246]) shelf(y, { food: ['#c4532e', '#d8a83a', '#6f8f43', '#e0d3b0', '#8f3427'], parts: ['#23262a', '#3d4248', '#a33524', '#c49a2c', '#6d747a'], goods: ['#b08a3c', '#6a4a30', '#8a8f94', '#40352a', '#c9b98f'], records: ['#7a2c34', '#2f4a5c', '#c98c2e', '#3b3b3b', '#a89a7a'] }[n], n === 'records' ? 9 : n === 'parts' ? 26 : 15, 32);
      const sheen = g.createLinearGradient(X, Y, X + 256, Y + 200); sheen.addColorStop(0.2, 'rgba(210,225,235,0)'); sheen.addColorStop(0.42, 'rgba(210,225,235,.2)'); sheen.addColorStop(0.6, 'rgba(210,225,235,0)'); g.fillStyle = sheen; g.fillRect(X, Y, 256, 256);
    }));
    DOORS.forEach((n, i) => clip(i * 256, 2304, 256, 256, () => {
      const X = i * 256, Y = 2304, box = (x, y, w, h, c, up, ro, gl) => put(X + x, Y + y, w, h, c, up, ro, gl);
      if (n === 'lobby') { box(0, 0, 256, 256, '#2e2a25', 200, 130); box(8, 8, 240, 66, '#e2b878', 90, 40, 0.6); for (const x of [8, 68, 130, 190]) { box(x, 82, 56, 174, '#c69a62', 90, 40, 0.42); box(x + 14, 150, 30, 60, '#7a5a38'); } for (const x of [60, 122, 182]) box(x + 2, 160, 4, 40, '#d8cba8', 230); }
      else if (n === 'office') { box(0, 0, 256, 256, '#3a352e', 200, 130); for (const x of [6, 90, 174]) { const v = g.createLinearGradient(0, Y, 0, Y + 256); v.addColorStop(0, '#7e8b90'); v.addColorStop(0.5, '#454c4e'); v.addColorStop(1, '#26241f'); box(x, 8, 76, 60, v, 90, 30); box(x, 76, 76, 176, v, 90, 30); } }
      else if (n === 'shop') { box(0, 0, 256, 256, '#2f2820', 200, 160); box(26, 20, 204, 40, '#d9b27a', 90, 40, 0.4); box(26, 74, 204, 120, '#a88254', 90, 40, 0.34); box(26, 206, 204, 34, '#3d3226', 150); box(200, 120, 14, 50, '#cdbf9f', 240); box(96, 100, 66, 30, '#efe3c6', undefined, undefined, 0.5); }
      else if (n === 'service') { box(0, 0, 256, 256, '#8c8576', 190); box(20, 12, 216, 244, '#5b625c', 120, 150); box(200, 130, 16, 30, '#c9c4b4', 230); box(60, 40, 136, 44, '#4a504b', 90); for (let y = 200; y < 244; y += 8) box(60, y, 136, 4, '#3a3f3b', 70); }
      else if (n === 'house') { box(0, 0, 256, 256, '#efe7d5', 200); box(38, 16, 180, 240, '#6b2f25', 130, 150); for (const y of [40, 146]) for (const x of [58, 138]) box(x, y, 60, 84, y < 100 ? '#c99c62' : '#58261e', 90, 120, y < 100 ? 0.4 : 0); box(196, 140, 12, 12, '#d8b45c', 240); }
      else if (n === 'dock') { box(0, 0, 256, 256, '#25221e', 90); box(18, 14, 220, 242, '#c9c2ae', 150, 170); for (let y = 14; y < 250; y += 40) box(18, y, 220, 4, 'rgba(60,50,36,.5)', 90); for (const x of [70, 150]) box(x, 100, 38, 18, '#4a5356', 60, 40, 0.2); box(18, 236, 220, 14, '#2b2a28', 200); }
      else { box(0, 0, 256, 256, '#7f7768', 190); box(10, 8, 236, 248, '#9a8f78', 140, 140); for (let y = 8; y < 250; y += 11) { box(10, y, 236, 4, 'rgba(40,32,22,.42)', 60); } box(100, 232, 56, 10, '#3a352c', 200); }
    }));
    const text = (s, x, y, max, size, col, glow, weight = 400, face = FACE.gothic) => { let px = size; do g.font = `${weight} ${px}px ${face}`; while (g.measureText(s).width > max && (px -= 2) > 8); for (const [c, a] of [[g, 1], [l, glow]]) { c.font = g.font; c.globalAlpha = a; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y); c.globalAlpha = 1; } };
    paintAds([g, b, r, l], photos, R);
    STRIPS.forEach((n, i) => clip(1792 + i * 64, 2304, 64, 256, () => { const X = 1792 + i * 64, bg = ['#7a1f1a', '#1f4a80', '#1d2b33'][i], fg = ['#ffe9b8', '#ffffff', '#ff9d6a'][i]; put(X, 2304, 64, 256, bg, 120, 140, 0.2); [...n].forEach((c, k) => text(c, X + 32, 2304 + (256 * (k + 0.55)) / n.length, 50, Math.min(48, 236 / n.length), fg, 0.95)); }));
    put(1984, 2304, 64, 124, '#ffe2b0', 120, 200, 1); TUBES.forEach((c, i) => put(1984, 2430 + i * 42, 64, 42, c, 120, 200, 1));
    SQUARES.forEach((n, i) => clip(i * 128, 2944, 128, 128, () => { const X = i * 128, num = i < 6, bg = num ? '#d9a21f' : ['#8c2a1e', '#1f3a4c', '#a4401f', '#2f6b46', '#4a3323', '#1d1b19', '#e6e2d4', '#355f78', '#6a3a22', '#2f5a3c'][i - 6], fg = num ? '#1c1a16' : n === '+' ? '#2f6b46' : '#f8efda'; put(X, 2944, 128, 128, bg, 120, 150, num ? 0 : 0.25); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(X + 7, 2951, 114, 114); text(n, X + 64, 3010, 100, 96, fg, num ? 0 : 0.8); }));
    // street furniture: machines, posters, neon, warnings, direction signs
    const ad = (i, draw) => clip(i * 256, 3072, 256, 256, () => draw(i * 256, 3072)), disc = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    ad(0, (X, Y) => { put(X, Y, 256, 256, '#a8241a', 120, 90, 0.42); g.fillStyle = '#e9dfc8'; g.beginPath(); g.moveTo(X, Y + 150); g.bezierCurveTo(X + 90, Y + 90, X + 150, Y + 200, X + 256, Y + 110); g.lineTo(X + 256, Y + 150); g.bezierCurveTo(X + 150, Y + 230, X + 90, Y + 130, X, Y + 184); g.fill(); text('KOLA', X + 112, Y + 74, 190, 76, '#fff3dc', 0.9); put(X + 204, Y + 60, 38, 120, '#2b2b2c'); for (let k = 0; k < 5; k++) put(X + 210, Y + 66 + k * 20, 26, 12, '#d9d2bf', undefined, undefined, 0.5); put(X + 60, Y + 212, 130, 34, '#1b1a19'); });
    ad(1, (X, Y) => { put(X, Y, 256, 256, '#22384d', 120, 120, 0.1); put(X + 14, Y + 14, 176, 210, '#d9c79c', 90, 40, 0.55); for (let j = 0; j < 5; j++) { put(X + 14, Y + 50 + j * 42, 176, 5, '#6a5a44'); for (let k = 0; k < 7; k++) put(X + 19 + k * 24, Y + 22 + j * 42, 18, 27, ['#b5412b', '#d9a53a', '#587a3f', '#3d6b86', '#7a4a6b'][Math.floor(R() * 5)], undefined, undefined, 0.3); } put(X + 202, Y + 60, 40, 110, '#1d1d1f'); for (let k = 0; k < 4; k++) put(X + 208, Y + 66 + k * 22, 28, 14, '#cfc7b2', undefined, undefined, 0.4); });
    const bill = (i, top, bottom, a, b, big, small, shape) => ad(i, (X, Y) => { const v = g.createLinearGradient(X, Y, X, Y + 256); v.addColorStop(0, top); v.addColorStop(1, bottom); put(X, Y, 256, 256, v, 120, 150, 0.32); shape?.(X, Y); text(big, X + 128, Y + 196, 230, 66, a, 0.6, 400, FACE.cond); text(small, X + 128, Y + 234, 220, 20, b, 0.4, 700); });
    bill(2, '#d9a24a', '#4a2a18', '#fff0cf', '#f1d7a0', 'ON TIME', 'KESTREL WATCHES', (X, Y) => { disc(g, X + 128, Y + 90, 66, '#2b2118'); disc(g, X + 128, Y + 90, 56, '#efe3c6'); g.strokeStyle = '#2b2118'; g.lineWidth = 7; g.beginPath(); g.moveTo(X + 128, Y + 48); g.lineTo(X + 128, Y + 90); g.lineTo(X + 158, Y + 104); g.stroke(); });
    bill(3, '#1f3a4c', '#0e1a22', '#f6d27a', '#d8e2e4', '98.7 FM', 'ROCKPORT RADIO', (X, Y) => { for (let r = 5; r > 0; r--) { g.strokeStyle = `rgba(246,210,122,${0.2 + r * 0.12})`; g.lineWidth = 8; g.beginPath(); g.arc(X + 128, Y + 110, r * 16, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); } disc(g, X + 128, Y + 110, 12, '#f6d27a'); });
    bill(4, '#c23a22', '#3a0f0a', '#ffe9b8', '#ffe9b8', 'FIGHT NIGHT', 'GEOHIDE ARENA', (X, Y) => { disc(g, X + 88, Y + 84, 40, '#f0e0c0'); disc(g, X + 172, Y + 84, 40, '#1d1b19'); g.fillStyle = '#ffd35c'; for (let k = 0; k < 8; k++) { g.save(); g.translate(X + 130, Y + 84); g.rotate(k * 0.785); g.fillRect(-4, -52, 8, 104); g.restore(); } });
    ad(5, (X, Y) => NEON.forEach((n, k) => { const y = Y + k * 128, c = ['#ff5a3c', '#5fd8ff'][k]; put(X, y, 256, 128, '#15100e', 120, 60); for (const q of [g, l]) { q.strokeStyle = ['#ffb347', '#ff6fa8'][k]; q.lineWidth = 6; q.beginPath(); q.roundRect(X + 12, y + 14, 232, 100, 40); q.stroke(); } text(n, X + 128, y + 68, 190, 62, c, 1, 700); }));
    bill(6, '#e8dcc0', '#bfae88', '#5a2118', '#3a322a', 'TONIGHT', 'LIVE AT THE LANTERN', (X, Y) => { g.fillStyle = '#5a2118'; g.fillRect(X + 78, Y + 34, 14, 100); g.fillRect(X + 150, Y + 22, 14, 100); g.fillRect(X + 78, Y + 22, 86, 18); disc(g, X + 68, Y + 134, 22, '#5a2118'); disc(g, X + 140, Y + 122, 22, '#5a2118'); });
    ad(7, (X, Y) => { put(X, Y, 256, 256, '#d8b52a', 120, 150, 0.2); text('CLOSING', X + 128, Y + 70, 230, 54, '#1c1a16', 0.2); text('DOWN', X + 128, Y + 130, 230, 66, '#a3231a', 0.3); text('EVERYTHING MUST GO', X + 128, Y + 206, 230, 26, '#1c1a16', 0.2); });
    // painted on bare walls, 512 px each: two old adverts, a mural, and two patches of graffiti
    const wallArt = (i, bg, draw) => { const X = i * 512, Y = 3584; clip(X, Y, 512, 512, () => { put(X, Y, 512, 512, bg, 150, 235); g.save(); g.translate(X, Y); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(); g.restore(); }); };
    const word = (t, x, y, px, col, w = 470, f = FONT) => { g.fillStyle = col; g.font = `900 ${px}px ${f}`; g.fillText(t, x, y, w); };
    const flake = (n, cols) => { const q = lumps(512, 14, 14, R); for (let i = 0; i < n; i++) { const x = R() * 512, y = R() * 512, e = Math.min(x, y, 512 - x, 512 - y); if (q[Math.floor(y) * 512 + Math.floor(x)] + (e < 26 ? 0.3 : 0) < 0.62) continue; g.fillStyle = cols[Math.floor(R() * cols.length)]; g.fillRect(x, y, 2 + R() * 9, 1 + R() * 3); } for (let y = 0; y < 512; y += 9) { g.fillStyle = 'rgba(20,14,10,.16)'; g.fillRect(0, y, 512, 1.5); } };
    const BRICK = ['#6d4a3b', '#5c3d31', '#7a5546'];
    wallArt(0, '#3c4a48', () => { g.strokeStyle = '#c9bc99'; g.lineWidth = 8; g.strokeRect(24, 24, 464, 464); word('ROCKPORT', 256, 130, 98, '#d2c5a2', 420); g.fillStyle = '#a8492f'; g.fillRect(40, 196, 432, 118); word('STEEL', 256, 260, 112, '#dccfab', 400); word('BUILT THIS TOWN', 256, 372, 50, '#d2c5a2', 410); word('· SINCE 1911 ·', 256, 436, 36, '#a99c7c', 400); flake(5200, BRICK); });
    wallArt(1, '#8e2f22', () => { disc(g, 256, 210, 168, '#d8c48f'); disc(g, 256, 210, 148, '#8e2f22'); word('BAY', 256, 158, 84, '#e6d9b2', 250); word('COLA', 256, 250, 110, '#e6d9b2', 270); word('ICE COLD  ·  10 CENTS', 256, 444, 44, '#e6d9b2', 440); flake(5600, BRICK); });
    wallArt(2, '#c98a4a', () => { ['#31506a', '#54697a', '#8d7a72', '#c07a4c', '#dd9a50'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 62, 512, 64); }); disc(g, 256, 262, 84, '#f0cf86'); g.fillStyle = '#26313a'; for (let i = 0; i < 17; i++) g.fillRect(i * 31, 330 - [60, 92, 48, 120, 170, 96, 208, 132, 88, 184, 110, 70, 142, 64, 100, 54, 80][i], 29, 210); g.fillStyle = '#16191c'; g.fillRect(0, 330, 512, 182); g.fillStyle = '#b5402c'; g.beginPath(); g.moveTo(96, 420); g.quadraticCurveTo(110, 384, 176, 378); g.quadraticCurveTo(218, 336, 290, 338); g.quadraticCurveTo(340, 344, 366, 380); g.quadraticCurveTo(420, 386, 424, 420); g.fill(); disc(g, 162, 420, 25, '#0c0d0e'); disc(g, 360, 420, 25, '#0c0d0e'); disc(g, 162, 420, 12, '#b8b2a2'); disc(g, 360, 420, 12, '#b8b2a2'); g.fillStyle = '#7e98a4'; g.beginPath(); g.moveTo(198, 378); g.quadraticCurveTo(226, 350, 284, 350); g.quadraticCurveTo(322, 354, 340, 380); g.fill(); word('ROCKPORT', 256, 480, 54, '#ead9ac', 440); flake(2400, BRICK); });
    wallArt(3, '#77736a', () => {
      const tag = (t, x, y, px, fill, edge, tilt) => { g.save(); g.translate(x, y); g.rotate(tilt); g.transform(1, 0, -0.18, 1, 0, 0); g.font = `italic 900 ${px}px Impact, ${FONT}`; g.lineJoin = 'round'; g.strokeStyle = '#131313'; g.lineWidth = 24; g.strokeText(t, 5, 6); g.strokeStyle = edge; g.lineWidth = 13; g.strokeText(t, 0, 0); g.fillStyle = fill; g.fillText(t, 0, 0); g.restore(); }, scrawl = (x, y, col) => { g.strokeStyle = col; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 9; i++) g.quadraticCurveTo(x + 8 + R() * 16, y - 34 + R() * 68, x += 12 + R() * 10, y + (R() - 0.5) * 34); g.stroke(); };
      for (const y of [0, 256]) { g.fillStyle = y ? '#857c6c' : '#6f7270'; g.fillRect(0, y, 512, 256); for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(${y ? '150,140,122' : '128,132,130'},.5)`; g.fillRect(R() * 400, y + R() * 190, 90 + R() * 120, 40 + R() * 50); } }
      tag('BLOK', 190, 130, 150, '#c9d3d6', '#2f6f96', -0.05); scrawl(372, 80, '#1b1b1b'); scrawl(366, 196, '#a8321f'); tag('RAZE', 300, 388, 150, '#dca032', '#8c2a1e', 0.04); scrawl(20, 330, '#1b1b1b'); scrawl(26, 440, '#e3ded0'); g.lineCap = 'butt';
    });
    WAYS.forEach((n, i) => { const X = (i % 4) * 512, Y = 3328 + Math.floor(i / 4) * 64; clip(X, Y, 512, 64, () => { put(X, Y, 512, 64, ['#1f5a3a', '#1f5a3a', '#1f5a3a', '#1f5a3a', '#1d4470', '#1d4470', '#c4641a', '#2b2a28'][i], 120, 130, 0.1); text(n, X + 256, Y + 34, 480, 46, '#f4f0e2', 0.3); }); });
    const icon = { P: ['#1d4f8c', 'P'], sale: ['#a3231a', 'SALE'], half: ['#d8b52a', '50%'], ice: ['#dfe9ec', 'ICE'], bus: ['#1d4470', 'BUS'], news: ['#e9e4d4', 'NEWS'], rail: ['#e9e4d4', 'RR'], danger: ['#d9a21f', '!'], hat: ['#1d4f8c', 'HARD HATS'], noentry: ['#e9e4d4', 'KEEP OUT'], lift: ['#d9a21f', 'TRUCKS'] };
    ICONS.forEach((n, i) => { const X = i * 128, Y = 3456; clip(X, Y, 128, 128, () => {
      const dark = ['half', 'ice', 'news', 'rail', 'danger', 'noentry', 'lift'].includes(n);
      if (n in icon) { put(X, Y, 128, 128, icon[n][0], 120, 150, 0.1); g.strokeStyle = n === 'noentry' ? '#a3231a' : dark ? '#1c1a16' : '#f4f0e2'; g.lineWidth = 6; g.strokeRect(X + 6, Y + 6, 116, 116); if (n === 'danger') { g.beginPath(); g.moveTo(X + 64, Y + 16); g.lineTo(X + 114, Y + 108); g.lineTo(X + 14, Y + 108); g.closePath(); g.stroke(); } const t = icon[n][1].split(' '); t.forEach((s, k) => text(s, X + 64, Y + 66 + (k - (t.length - 1) / 2) * 38 + (n === 'danger' ? 10 : 0), 100, t.length > 1 ? 36 : 84, n === 'noentry' ? '#a3231a' : dark ? '#1c1a16' : '#f4f0e2', 0.25)); if (n === 'news') for (let k = 0; k < 4; k++) put(X + 16, Y + 92 + k * 7, 96, 3, '#6b665c'); }
      else if (n === 'meter') { put(X, Y, 128, 128, '#2a2c2e', 120, 90); put(X + 14, Y + 12, 100, 56, '#9fb08a', 90, 40, 0.3); text('2:00', X + 64, Y + 42, 90, 40, '#1c2a16', 0); put(X + 50, Y + 84, 28, 8, '#0b0b0b'); }
      else if (n === 'works') { put(X, Y, 128, 128, '#d9731a', 120, 130, 0.14); g.strokeStyle = '#1c1a16'; g.lineWidth = 6; g.strokeRect(X + 7, Y + 7, 114, 114); text('ROAD', X + 64, Y + 46, 100, 40, '#1c1a16', 0); text('WORK', X + 64, Y + 86, 100, 40, '#1c1a16', 0); }
      else { put(X, Y, 128, 128, '#1f5a3a', 120, 130, 0.1); for (const q of [g, l]) { q.save(); q.globalAlpha = q === l ? 0.3 : 1; q.fillStyle = '#f4f0e2'; q.translate(X + 64, Y + 64); q.rotate({ up: 0, left: -Math.PI / 2, right: Math.PI / 2 }[n]); q.beginPath(); q.moveTo(0, -46); q.lineTo(34, -6); q.lineTo(12, -6); q.lineTo(12, 44); q.lineTo(-12, 44); q.lineTo(-12, -6); q.lineTo(-34, -6); q.closePath(); q.fill(); q.restore(); } }
    }); });
  });
  return { map: tex(map), emissiveMap: tex(lit), normalMap: normalMap(bump, 1.8), roughnessMap: tex(rough, { srgb: false }), roughness: 1 };
}

// ---------- signs ----------
const HOUSE = [ // board, letters, second colour, face: a landmark keeps the one its name falls on
  ['#f4efe2', '#b3161a', '#16305c', 'gothic'], ['#16305c', '#ffffff', '#ffc21e', 'gothic'], ['#7c1414', '#ffe9b8', '#ffc21e', 'slab'], ['#14171d', '#ffd23c', '#ff5a2c', 'cond'], ['#0f4a33', '#fff6dc', '#ffb01f', 'slab'],
];
export function signTexture(title, sub, { bg, fg, accent, w = 1024, h = 256 } = {}) {
  const look = HOUSE[[...title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % HOUSE.length], face = bg ? 'gothic' : look[3];
  bg ??= look[0]; fg ??= look[1]; accent = fg === look[1] ? look[2] : accent ?? fg;
  return tex(canvas(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'center';
    const fit = (t, size, max) => { do g.font = `400 ${size}px ${FACE[face]}`; while (g.measureText(t).width > max * 1.15 && (size -= 4) > 20); return size; }, q = h * 0.28;
    if (sub) { g.fillStyle = accent; g.fillRect(0, h - q, w, q); }
    const size = fit(title, h * (sub ? 0.56 : 0.66), w * 0.9), y = sub ? (h - q) * 0.53 : h * 0.52;
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillText(title, w / 2 + size * 0.04, y + size * 0.05, w * 0.9); g.fillStyle = fg; g.fillText(title, w / 2, y, w * 0.9);
    if (sub) { const light = ['#16305c', '#ff5a2c'].includes(accent); g.font = `400 ${h * 0.17}px ${FACE.gothic}`; g.fillStyle = light ? '#ffffff' : '#17130e'; g.fillText(sub, w / 2, h - q * 0.47, w * 0.9); }
    g.strokeStyle = '#3c3833'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
  }), { repeat: false });
}
// Billboard: a picture filling the whole board, the title on a slanted slab of colour. src: an address, or [picture, x, y, w, h]
export function posterTexture(title, sub, src, accent = '#ffb01f') {
  const W = 1024, H = 512;
  const c = canvas(W, H, () => {}), g = c.getContext('2d'), t = tex(c, { repeat: false });
  const paint = (img, x = 0, y = 0, w = img?.width, h = img?.height) => {
    g.fillStyle = '#17191d'; g.fillRect(0, 0, W, H);
    if (img) { const k = Math.max(W / w, H / h); g.drawImage(img, x + (w - W / k) / 2, y, W / k, H / k, 0, 0, W, H); }
    const v = g.createLinearGradient(0, H * 0.35, 0, H); v.addColorStop(0, 'rgba(8,8,10,0)'); v.addColorStop(0.75, 'rgba(8,8,10,.85)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
    g.textAlign = 'left'; g.textBaseline = 'middle'; let size = 168; do g.font = `400 ${size}px ${FACE.cond}`; while (g.measureText(title).width > 820 && (size -= 4) > 60);
    const wide = Math.min(g.measureText(title).width, 820) + 110, top = H - 92 - size * 1.06;
    g.fillStyle = accent; g.beginPath(); g.moveTo(0, top); g.lineTo(wide + 40, top); g.lineTo(wide, H - 84); g.lineTo(0, H - 84); g.fill();
    g.save(); g.transform(1, 0, -0.14, 1, 0, 0); g.fillStyle = '#14120f'; const y0 = (top + H - 84) / 2 + size * 0.03; g.fillText(title, 40 + y0 * 0.14, y0, 820); g.restore();
    g.font = `400 42px ${FACE.gothic}`; g.fillStyle = '#ffffff'; g.fillText(sub, 40, H - 42, W - 80);
    t.needsUpdate = true;
  };
  paint(...(Array.isArray(src) && src[0] ? src : []));
  if (typeof src === 'string') { const img = new Image(); img.onload = () => paint(img); img.src = src; }
  return t;
}

// ---------- car livery ----------
// Upper half: side view (u = length, nose right). Lower half: plan view (nose right).
export function liveryTexture() {
  return tex(canvas(2048, 1024, (g, w) => {
    const silver = g.createLinearGradient(0, 0, 0, 512);
    silver.addColorStop(0, '#d9dde2'); silver.addColorStop(1, '#a9b0b9');
    g.fillStyle = silver; g.fillRect(0, 0, w, 512); g.fillStyle = '#ced3d9'; g.fillRect(0, 512, w, 512);
    const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
    const blue = '#1550c4', deep = '#0a2f86';
    // side: a blade that starts thin at the nose, breaks at the door and floods the rear quarter
    poly(blue, [[0, 150], [430, 140], [760, 215], [1130, 262], [1760, 292], [1500, 330], [1180, 338], [1330, 392], [960, 372], [800, 410], [560, 392], [380, 512], [0, 512]]);
    poly(deep, [[0, 300], [320, 290], [620, 318], [900, 330], [560, 352], [330, 430], [250, 512], [0, 512]]);
    poly(blue, [[1960, 330], [1690, 352], [1480, 400], [1640, 402], [1500, 452], [1980, 430]]);
    poly('#eef1f4', [[430, 140], [760, 215], [1130, 262], [1760, 292], [1130, 274], [750, 230], [420, 156]]);
    // shut lines, handles, filler cap: u is (z + 2.35) / 4.7, v is height / 1.4
    const X = (z) => ((z + 2.35) / 4.7) * w, Y = (y) => 512 - (y / 1.4) * 512;
    g.strokeStyle = 'rgba(12,14,20,.75)'; g.lineWidth = 3.5;
    for (const pts of [[[0.74, 0.86], [0.76, 0.5], [0.7, 0.24], [-0.56, 0.24], [-0.6, 0.55], [-0.82, 0.9]], [[1.86, 0.2], [1.82, 0.5], [2.1, 0.55]], [[-1.88, 0.2], [-1.8, 0.62], [-2.2, 0.68]]]) { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b)))); g.stroke(); }
    g.fillStyle = 'rgba(12,14,20,.8)'; g.fillRect(X(-0.56), Y(0.745), 74, 11); g.fillRect(X(-2.3), Y(0.42), w * 0.98, 3);
    g.beginPath(); g.arc(X(-1.72), Y(0.76), 24, 0, 7); g.stroke();
    // plan: two blades along the bonnet, roof and boot, mirrored
    for (const m of [1, -1]) {
      const y = (v) => 768 + m * v;
      poly(blue, [[2048, y(60)], [1780, y(76)], [1500, y(160)], [1660, y(166)], [1380, y(228)], [1000, y(180)], [620, y(172)], [300, y(236)], [0, y(256)], [0, y(110)], [280, y(92)], [640, y(58)], [1040, y(66)], [1420, y(92)], [1660, y(44)], [2048, y(24)]]);
      poly(deep, [[1560, y(84)], [1300, y(134)], [1010, y(118)], [640, y(112)], [300, y(150)], [0, y(166)], [0, y(110)], [280, y(92)], [640, y(58)], [1040, y(66)], [1420, y(92)]]);
    }
    const Px = (z) => ((z + 2.35) / 4.7) * 2048;
    g.strokeStyle = 'rgba(12,14,20,.7)'; g.lineWidth = 3.5; // bonnet and boot
    g.beginPath(); g.moveTo(Px(1.0), 768 - 200); g.lineTo(Px(1.95), 768 - 186); g.lineTo(Px(2.12), 768 - 120); g.lineTo(Px(2.12), 768 + 120); g.lineTo(Px(1.95), 768 + 186); g.lineTo(Px(1.0), 768 + 200); g.stroke();
    g.beginPath(); g.moveTo(Px(-1.62), 768 - 176); g.lineTo(Px(-2.12), 768 - 176); g.moveTo(Px(-1.62), 768 + 176); g.lineTo(Px(-2.12), 768 + 176); g.stroke();
  }), { repeat: false });
}
// Cabin atlas, same idea: upper half side view, lower half plan view, nose right. Glass is painted near-black.
export function cabinTexture() {
  return tex(canvas(1024, 1024, (g) => {
    const X = (z) => ((z + 1.72) / 2.78) * 1024, Y = (y) => 512 - ((y - 0.84) / 0.54) * 512, P = (x) => 768 - x * 0.28 * 1024;
    const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    g.fillStyle = '#c6ccd3'; g.fillRect(0, 0, 1024, 1024);
    poly('#1550c4', [[0, 512], [X(-0.95), 512], [X(-1.25), Y(1.1)], [X(-1.0), Y(1.4)], [0, 0]]); // rear pillar
    const glass = '#07090c', seal = '#15171a';
    const side = (m) => [[[0.8 - m, 0.885 + m * 0.6], [0.13 + m * 0.3, 1.262 - m * 0.6], [-0.33, 1.285 - m * 0.6], [-0.36, 0.885 + m * 0.6]], [[-0.43, 0.885 + m * 0.6], [-0.4, 1.285 - m * 0.6], [-0.82 + m * 0.2, 1.262 - m * 0.6], [-1.22 + m, 1.03], [-1.27 + m, 0.9 + m * 0.6]]];
    for (const [c, m] of [[seal, 0], [glass, 0.03]]) for (const q of side(m)) poly(c, q.map(([z, y]) => [X(z), Y(y)]));
    for (const s of [1, -1]) { poly('#1550c4', [[X(0.02), P(0.1 * s)], [X(-0.86), P(0.13 * s)], [X(-0.86), P(0.44 * s)], [X(-0.4), P(0.34 * s)], [X(0.02), P(0.4 * s)]]); }
    for (const [c, m] of [[seal, 0], [glass, 0.025]]) {
      poly(c, [[X(0.98 - m), P(0.7 - m)], [X(0.14 + m), P(0.51 - m)], [X(0.1 + m), P(0)], [X(0.14 + m), P(-0.51 + m)], [X(0.98 - m), P(-0.7 + m)], [X(1.03 - m), P(0)]]);
      poly(c, [[X(-1.62 + m), P(0.62 - m)], [X(-0.95 - m), P(0.5 - m)], [X(-0.93 - m), P(0)], [X(-0.95 - m), P(-0.5 + m)], [X(-1.62 + m), P(-0.62 + m)], [X(-1.66 + m), P(0)]]);
    }
  }), { repeat: false });
}
// Everything that grows, 512 px a cell, pale so that each tree can be given its own colour
export const LEAVES = ['broad', 'fine', 'bough', 'frond', 'grass'];
let leaves;
export function leafSheet() {
  if (leaves) return leaves;
  const R = rng(21), S = 512, shade = (v) => { const w = R(); return `rgb(${v * (0.94 + w * 0.22)},${v * (0.9 + R() * 0.12)},${v * (0.62 + (1 - w) * 0.3)})`; };
  const map = canvas(S * 3, S * 2, (g) => {
    const cell = (name, draw) => { const i = LEAVES.indexOf(name); g.save(); g.translate((i % 3) * S, Math.floor(i / 3) * S); g.beginPath(); g.rect(4, 4, S - 8, S - 8); g.clip(); draw(); g.restore(); };
    const leaf = (x, y, l, w, a) => { g.beginPath(); g.ellipse(x, y, l, w, a, 0, 7); g.fill(); };
    const sprays = (n, m, l, w, spread) => { // twigs of leaves with sky between them
      const at = Array.from({ length: n }, () => { const a = R() * 6.28, r = Math.sqrt(R()) * S * 0.36; return [S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r]; });
      g.strokeStyle = 'rgb(84,66,48)'; g.lineWidth = 3; for (const [x, y] of at) { g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(x, y); g.stroke(); }
      for (let i = 0; i < m; i++) { const [X, Y] = at[i % n], a = R() * 6.28, r = Math.sqrt(R()) * spread; g.fillStyle = shade(88 + (i / m) * 90 + R() * 62 + (S / 2 - Y) * 0.12); leaf(X + Math.cos(a) * r, Y + Math.sin(a) * r, l * (0.6 + R() * 0.7), w * (0.6 + R() * 0.7), R() * 3.1); }
    };
    cell('broad', () => sprays(17, 2100, 12, 7, 74)); cell('fine', () => sprays(26, 2300, 7, 4, 52));
    cell('bough', () => { // a branch of needles, stem at the bottom
      for (let k = 0; k < 2; k++) for (let y = 8; y < S - 10; y += 7) for (const q of [-1, 1]) { const t = y / S, l = (S * 0.47) * Math.sin(Math.min(1, (1 - t) * 1.25) * 1.45) * (0.7 + R() * 0.35), Y = S - y, X = S / 2; g.strokeStyle = shade(60 + R() * 70 + k * 45); g.lineWidth = 2.4 + R() * 2; for (let j = 0; j < 9; j++) { const u = (j + R()) / 9; const x = X + q * l * u, yy = Y - l * u * 0.42; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + q * (12 + R() * 16), yy - 12 - R() * 14 + (R() < 0.5 ? 26 : 0)); g.stroke(); } g.beginPath(); g.moveTo(X, Y); g.lineTo(X + q * l, Y - l * 0.42); g.stroke(); }
      g.strokeStyle = 'rgb(80,62,44)'; g.lineWidth = 7; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, 40); g.stroke();
    });
    cell('frond', () => { for (let y = 4; y < S - 6; y += 6) for (const q of [-1, 1]) { const t = y / S, l = S * 0.48 * Math.sin(0.35 + t * 2.5) ** 0.7, Y = S - y; g.fillStyle = shade(95 + R() * 95); g.beginPath(); g.moveTo(S / 2, Y + 4); g.quadraticCurveTo(S / 2 + q * l * 0.6, Y - 18, S / 2 + q * l, Y - 34 + R() * 20); g.quadraticCurveTo(S / 2 + q * l * 0.5, Y - 6, S / 2, Y - 5); g.fill(); } g.strokeStyle = 'rgb(150,138,92)'; g.lineWidth = 6; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, 14); g.stroke(); });
    cell('grass', () => { for (let i = 0; i < 230; i++) { const x = 40 + R() * (S - 80), h = (0.35 + R() * 0.6) * S * (1 - Math.abs(x / S - 0.5) * 0.9), to = x + (R() - 0.5) * 190, w = 4 + R() * 6, v = g.createLinearGradient(0, S, 0, S - h), k = 105 + R() * 85; v.addColorStop(0, shade(k * 0.55)); v.addColorStop(1, shade(k * 1.15)); g.fillStyle = v; g.beginPath(); g.moveTo(x - w, S); g.quadraticCurveTo(x, S - h * 0.6, to, S - h); g.quadraticCurveTo(x + w, S - h * 0.5, x + w, S); g.fill(); } });
  }, true);
  // the colour of see-through pixels still counts once the picture is shrunk, so give them the colour of leaves, not black
  const c = map.getContext('2d'), d = c.getImageData(0, 0, map.width, map.height), q = d.data; for (let i = 0; i < q.length; i += 4) if (q[i + 3] < 8) { q[i] = 128; q[i + 1] = 120; q[i + 2] = 92; q[i + 3] = 1; }
  c.putImageData(d, 0, 0); leaves = tex(map, { repeat: false }); return leaves;
}
// ---------- trim sheet ----------
// One texture whose rows are the city's repeating details. Anything built from them shares a material, so it shares a draw call.
export function trimSheet() {
  const S = 1024, R = rng(61), height = flat(S, SHEET_H, 128, true), ro = flat(S, SHEET_H, 215), H = height.getContext('2d'), Q = ro.getContext('2d');
  const map = canvas(S, SHEET_H, (g) => {
    g.fillStyle = grey(222); g.fillRect(0, 0, S, S); speckle(g, S, S, 26000, R, 0.12, 2.5); speckle(H, S, S, 16000, R, 0.14, 2);
    const at = {}; let y = 0; for (const [n, h] of ROWS) { at[n] = [y, h]; y += h; }
    // shade: colour, relief: height, both as rectangles
    const put = (x, yy, w, h, shade, relief) => { if (shade !== null) { g.fillStyle = shade; g.fillRect(x, yy, w, h); } if (relief !== undefined) { H.fillStyle = grey(relief); H.fillRect(x, yy, w, h); } };
    let [t, h] = at.cornice;
    put(0, t, S, 22, 'rgba(255,255,255,.25)', 225); put(0, t + 22, S, 10, 'rgba(0,0,0,.4)', 60); put(0, t + 32, S, 16, null, 180); put(0, t + 48, S, 8, 'rgba(0,0,0,.28)', 90);
    for (let x = 0; x < S; x += 32) put(x, t + 56, 18, 24, 'rgba(255,255,255,.12)', 190), put(x + 18, t + 56, 14, 24, 'rgba(0,0,0,.35)', 60);
    put(0, t + h - 14, S, 14, 'rgba(0,0,0,.16)', 105);
    [t, h] = at.ribs;
    for (let x = 0; x < S; x += 32) { put(x, t, 16, h, 'rgba(255,255,255,.1)', 200); put(x + 16, t, 16, h, 'rgba(0,0,0,.24)', 60); }
    put(0, t, S, 9, 'rgba(0,0,0,.2)', 210); put(0, t + h - 9, S, 9, 'rgba(0,0,0,.3)', 210);
    [t, h] = at.tiles;
    for (let j = 0; j < 10; j++) { put(0, t + j * 16 + 12, S, 4, 'rgba(0,0,0,.42)', 50); for (let i = 0; i < 32; i++) put(i * 32 + (j % 2) * 16, t + j * 16, 30, 12, `rgba(${R() < 0.5 ? '0,0,0' : '255,240,220'},${R() * 0.16})`, 150 + R() * 50); }
    [t, h] = at.panel;
    for (let x = 0; x < S; x += 256) put(x, t, 5, h, 'rgba(0,0,0,.35)', 50); put(0, t + h - 5, S, 5, 'rgba(0,0,0,.35)', 50);
    [t, h] = at.steel;
    put(0, t, S, 14, 'rgba(255,255,255,.1)', 200); put(0, t + h - 14, S, 14, 'rgba(0,0,0,.2)', 200); for (let x = 16; x < S; x += 32) for (const yy of [t + 5, t + h - 10]) put(x, yy, 5, 5, 'rgba(0,0,0,.35)', 250);
    [t, h] = at.louvre;
    for (let yy = 6; yy < h - 6; yy += 10) { put(14, t + yy, S - 28, 5, 'rgba(0,0,0,.5)', 50); put(14, t + yy + 5, S - 28, 5, 'rgba(255,255,255,.08)', 190); } for (let x = 0; x < S; x += 256) put(x, t, 14, h, 'rgba(0,0,0,.1)', 200);
    [t, h] = at.shutter;
    for (let yy = 0; yy < h; yy += 12) put(0, t + yy, S, 3, 'rgba(0,0,0,.38)', 60); for (let x = 0; x < S; x += 256) put(x, t, 10, h, 'rgba(0,0,0,.4)', 230);
    Q.fillStyle = 'rgb(0,222,0)'; Q.fillRect(0, 0, S, S); // green: roughness, blue: how much of it is bare metal rather than paint
    for (const [n, v, m] of [['ribs', 140, 70], ['steel', 125, 90], ['louvre', 135, 110], ['shutter', 130, 120]]) { Q.fillStyle = `rgb(0,${v},${m})`; Q.fillRect(0, at[n][0], S, at[n][1]); }
    stains(g, S, S, 50, rng(62));
    TILES.forEach((n, i) => { const t = wallTile(n), x = (i % 4) * 256, y = S + Math.floor(i / 4) * 256; g.drawImage(t.map, x, y); H.drawImage(t.bump, x, y); Q.fillStyle = `rgb(0,${t.rough},${{ metal: 165, clad: 60, rust: 40 }[n] ?? 0})`; Q.fillRect(x, y, 256, 256); });
  });
  const surfaces = tex(ro, { srgb: false });
  return { map: tex(map), normalMap: normalMap(height, 1.6), roughnessMap: surfaces, metalnessMap: surfaces, roughness: 1, metalness: 1 };
}
// Pictures of the same size gathered into one texture; rect(i) is where picture i went, as [u0, v0, u1, v1]
export function atlas(pictures, cols, rows, w = 1024, h = 256) {
  const map = tex(canvas(cols * w, rows * h, (g) => { for (const { image, col, row } of pictures) g.drawImage(image, col * w, row * h); }), { repeat: false });
  return { map, rect: ({ image, col, row }) => [col / cols + 0.0005, 1 - (row * h + image.height) / (rows * h) + 0.0005, (col + image.width / w) / cols - 0.0005, 1 - row / rows - 0.0005] };
}

// Road signs: eight exit panels above, a row of small plates below. Laid out to match bigCell and smallCell in roads.js
let signs;
export const roadSigns = () => signs ??= tex(canvas(SHEET.w, SHEET.h, (g, w, h) => {
  g.fillStyle = '#6b6860'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle';
  EXITS.forEach(([, to, via], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 160;
    g.fillStyle = '#1f5136'; g.fillRect(x, y, 512, 160); g.strokeStyle = '#e8e4d4'; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 494, 142);
    g.fillStyle = '#ece8da'; g.textAlign = 'left'; g.font = `700 ${to.length > 12 ? 44 : 54}px ${FONT}`; g.fillText(to, x + 30, y + 56); g.font = `600 32px ${FONT}`; g.fillText(via, x + 30, y + 114);
    g.lineWidth = 11; g.strokeStyle = '#ece8da'; g.beginPath(); g.moveTo(x + 420, y + 122); g.lineTo(x + 470, y + 66); g.moveTo(x + 432, y + 62); g.lineTo(x + 474, y + 62); g.lineTo(x + 474, y + 104); g.stroke();
  });
  PLATES.forEach((n, i) => {
    const x = i * 128, y = h - 128, c = x + 64, m = y + 64;
    const word = (t, px, col, dy = 0) => { g.fillStyle = col; g.textAlign = 'center'; g.font = `800 ${px}px ${FONT}`; g.fillText(t, c, m + dy); };
    const fill = (col) => { g.fillStyle = col; g.fillRect(x, y, 128, 128); };
    if (n === 'stop') { fill('#a8281e'); g.strokeStyle = '#efe9db'; g.lineWidth = 5; g.strokeRect(x + 7, y + 7, 114, 114); word('STOP', 42, '#efe9db', 3); }
    else if (n === 'yield') { fill('#e9e4d6'); g.strokeStyle = '#a8281e'; g.lineWidth = 13; g.beginPath(); g.moveTo(x + 14, y + 18); g.lineTo(x + 114, y + 18); g.lineTo(c, y + 108); g.closePath(); g.stroke(); }
    else if (n === '50' || n === '90') { fill('#e9e4d6'); g.strokeStyle = '#26241f'; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, 116, 116); word('SPEED LIMIT', 16, '#26241f', -36); word(n, 66, '#26241f', 14); }
    else if (n === 'right' || n === 'left') { fill('#d9a21f'); const s = n === 'right' ? 1 : -1; g.strokeStyle = '#1e1c18'; g.lineWidth = 24; g.beginPath(); g.moveTo(c - 22 * s, y + 14); g.lineTo(c + 26 * s, m); g.lineTo(c - 22 * s, y + 114); g.stroke(); }
    else if (n === 'ring') { fill('#d9a21f'); g.strokeStyle = '#1e1c18'; g.lineWidth = 11; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(c, m, 34, k * 2.094, k * 2.094 + 1.4); g.stroke(); } }
    else { fill('#24508c'); word('P', 104, '#efe9db', 6); }
  });
}));

// Cut-outs: wire mesh on the left half, two clumps of weeds on the right
export function cutouts() {
  const R = rng(91), map = canvas(1024, 256, (g) => {
    g.strokeStyle = '#d5d5d0'; g.lineWidth = 3.4; g.save(); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); g.beginPath(); for (let i = -11; i < 12; i++) { g.moveTo(i * 23.3, 0); g.lineTo(i * 23.3 + 256, 256); g.moveTo(i * 23.3, 256); g.lineTo(i * 23.3 + 256, 0); } g.stroke(); g.restore();
    for (let k = 0; k < 2; k++) for (let i = 0; i < 90; i++) { const x = 512 + k * 256 + 128 + (R() - 0.5) * 120, to = x + (R() - 0.5) * 130, h = 80 + R() * 165, w = 3 + R() * 6; g.fillStyle = `rgb(${120 + R() * 90},${125 + R() * 80},${60 + R() * 50})`; g.beginPath(); g.moveTo(x - w, 256); g.quadraticCurveTo(x, 256 - h * 0.6, Math.max(514 + k * 256, Math.min(766 + k * 256, to)), 256 - h); g.quadraticCurveTo(x + w, 256 - h * 0.5, x + w, 256); g.fill(); if (k && R() < 0.4) for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(x + (to - x) * 0.7 + (R() - 0.5) * 40, 256 - h * 0.7 + (R() - 0.5) * 40, 9, 5, R() * 3, 0, 7); g.fill(); } }
  });
  const t = tex(map); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// Smooth random lumps, nx by ny of them across an S x S field, 0 to 1
function lumps(S, nx, ny, R) {
  const W = nx + 2, v = Array.from({ length: W * (ny + 2) }, R), o = new Float32Array(S * S), e = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < S; y++) { const q = (y / S) * ny, j = Math.floor(q), t = e(q - j); for (let x = 0; x < S; x++) { const p = (x / S) * nx, i = Math.floor(p), u = e(p - i), k = j * W + i; o[y * S + x] = (v[k] * (1 - u) + v[k + 1] * u) * (1 - t) + (v[k + W] * (1 - u) + v[k + W + 1] * u) * t; } }
  return o;
}

// Wear on the road, as see-through marks: laid out by DECALS in roads.js, 4 x 4 cells
export function wear() {
  const S = 256, R = rng(123), blur = (g, x, y, r, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const paint = {
    skid: (g) => { for (const x of [58, 198]) for (let i = 0; i < 26; i++) { const o = (R() - 0.5) * 38, q = g.createLinearGradient(0, 0, 0, S), a = 0.1 + R() * 0.24, b = R() * 0.25; q.addColorStop(b, 'rgba(8,7,6,0)'); q.addColorStop(Math.min(0.9, b + 0.25), `rgba(8,7,6,${a})`); q.addColorStop(0.94, `rgba(8,7,6,${a * 0.9})`); q.addColorStop(1, 'rgba(8,7,6,0)'); g.fillStyle = q; g.fillRect(x + o, 0, 3 + R() * 5, S); } },
    arc: (g) => { for (const r of [120, 208]) for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(8,7,6,${0.05 + R() * 0.16})`; g.lineWidth = 2 + R() * 5; g.beginPath(); g.arc(0, S, r + (R() - 0.5) * 26, -Math.PI / 2 + 0.12 + R() * 0.3, -0.12 - R() * 0.3); g.stroke(); } },
    oil: (g) => { for (let i = 0; i < 26; i++) { const a = R() * 7, d = R() * R() * 80; blur(g, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 10 + R() * 34, '8,7,6', 0.12 + R() * 0.24); } for (let i = 0; i < 40; i++) { const a = R() * 7, d = 40 + R() * 74; blur(g, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + R() * 6, '8,7,6', 0.5); } },
    drip: (g) => { for (let i = 0; i < 90; i++) blur(g, 128 + (R() - 0.5) * 60 * R() * 2, R() * S, 3 + R() * 12, '10,8,6', 0.16 + R() * 0.3); },
    pothole: (g) => { const pts = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 6.2832, r = 56 + R() * 40; return [128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.8]; }), shape = (k) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](128 + (x - 128) * k, 128 + (y - 128) * k)); g.closePath(); }; g.fillStyle = 'rgba(120,112,98,.75)'; shape(1.14); g.fill(); g.fillStyle = '#1c1916'; shape(1); g.fill(); g.fillStyle = '#3a342c'; g.save(); g.translate(6, 9); shape(0.84); g.fill(); g.restore(); shape(1); g.save(); g.clip(); speckle(g, S, S, 1400, R, 0.6, 5); g.restore(); for (let i = 0; i < 7; i++) { const a = R() * 7; g.strokeStyle = 'rgba(12,10,9,.75)'; g.lineWidth = 2; g.beginPath(); let x = 128 + Math.cos(a) * 70, y = 128 + Math.sin(a) * 56; g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x += Math.cos(a) * 12 + (R() - 0.5) * 12, y += Math.sin(a) * 12 + (R() - 0.5) * 12); g.stroke(); } },
    crazed: (g) => { g.strokeStyle = 'rgba(12,10,9,.62)'; for (let i = 0; i < 46; i++) { let a = R() * 7, x = 128 + (R() - 0.5) * 150, y = 128 + (R() - 0.5) * 150; g.lineWidth = 0.8 + R() * 1.8; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { a += (R() - 0.5) * 1.6; g.lineTo(x += Math.cos(a) * 14, y += Math.sin(a) * 14); } g.stroke(); } },
    trench: (g) => { g.fillStyle = 'rgba(24,22,20,.86)'; g.fillRect(26, 0, 204, S); g.save(); g.beginPath(); g.rect(26, 0, 204, S); g.clip(); speckle(g, S, S, 3600, R, 0.3, 3); g.restore(); g.fillStyle = 'rgba(8,7,6,.9)'; for (const x of [22, 226]) for (let y = 0; y < S; y += 6) g.fillRect(x + (R() - 0.5) * 4, y, 8, 7); },
    seal: (g) => { for (let j = 0; j < 3; j++) { let x = 60 + j * 66, y = 0; g.strokeStyle = 'rgba(10,9,8,.6)'; g.lineWidth = 2.5 + R() * 2.5; g.beginPath(); g.moveTo(x, y); while (y < S) g.lineTo(x += (R() - 0.5) * 30, y += 12 + R() * 18); g.stroke(); } },
    leaves: (g) => { // life size, in drifts
      const COL = ['92,66,34', '118,84,40', '74,54,32', '132,102,52', '104,58,30', '62,48,32'], at = Array.from({ length: 7 }, () => [40 + R() * 176, 50 + R() * 156, 18 + R() * 34]);
      for (let i = 0; i < 620; i++) { const [cx, cz, r] = at[Math.floor(R() * 7)], a = R() * 7, q = (R() + R()) * r; g.save(); g.translate(cx + Math.cos(a) * q, cz + Math.sin(a) * q * 0.8); g.rotate(R() * 7); g.fillStyle = `rgba(${COL[Math.floor(R() * 6)]},${0.6 + R() * 0.4})`; g.beginPath(); g.ellipse(0, 0, 2 + R() * 2.2, 1 + R() * 1.1, 0, 0, 7); g.fill(); g.restore(); }
    },
    litter: (g) => { for (let i = 0; i < 20; i++) { g.save(); g.translate(24 + R() * 208, 24 + R() * 208); g.rotate(R() * 7); g.fillStyle = ['#d8d2c2', '#c9b98f', '#a03a2a', '#8c98a0', '#e4e0d4', '#6f5a40'][Math.floor(R() * 6)]; const w = 7 + R() * 16; g.beginPath(); g.moveTo(-w / 2, -w / 3); g.lineTo(w / 2, -w / 3 + R() * 4); g.lineTo(w / 2 - R() * 5, w / 3); g.lineTo(-w / 2 + R() * 4, w / 3); g.fill(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.stroke(); g.restore(); } for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(60,48,34,${0.3 + R() * 0.5})`; g.fillRect(R() * S, R() * S, 1 + R() * 3, 1 + R() * 3); } },
    grit: (g) => { for (let i = 0; i < 900; i++) { const a = R() * 7, d = Math.sqrt(R()) * 124; g.fillStyle = `rgba(${90 + R() * 90},${80 + R() * 80},${60 + R() * 60},${(1 - d / 124) * 0.9})`; g.fillRect(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1 + R() * 4, 1 + R() * 4); } },
    scrape: (g) => { for (let i = 0; i < 70; i++) { const x = R() * S; g.fillStyle = R() < 0.65 ? `rgba(14,12,11,${0.2 + R() * 0.5})` : `rgba(210,204,190,${0.2 + R() * 0.4})`; g.fillRect(100 + (R() - 0.5) * 70, x, 3 + R() * 16, 6 + R() * 50); } },
    worn: (g) => { // paint rubbed down to the tarmac: patchy, longer along the road, and fading out at the edges
      const a = lumps(S, 9, 4, R), b = lumps(S, 34, 15, R), d = g.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, e = Math.min(1, Math.min(x, y, S - x, S - y) / 46), f = a[i] * 0.5 + b[i] * 0.32 + R() * 0.18; d.data.set([46, 44, 42, 225 * Math.max(0, Math.min(1, (f - 0.44) * 5)) * e], i * 4); }
      g.putImageData(d, 0, 0);
    },
    stain: (g) => { for (let i = 0; i < 14; i++) blur(g, 128 + (R() - 0.5) * 120, 128 + (R() - 0.5) * 120, 20 + R() * 50, R() < 0.5 ? '24,18,12' : '90,60,34', 0.1 + R() * 0.12); },
    slow: (g) => { g.fillStyle = 'rgba(222,216,198,.85)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.scale(1, 1.9); g.font = `900 82px ${FONT}`; g.fillText('SLOW', 128, 68, 236); g.restore(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.8})`; g.fillRect(R() * S, R() * S, 1 + R() * 3, 1 + R() * 3); } g.globalCompositeOperation = 'source-over'; },
    chalk: (g) => { g.strokeStyle = 'rgba(214,96,34,.8)'; g.lineWidth = 7; g.beginPath(); g.moveTo(60, 60); g.lineTo(190, 60); g.lineTo(160, 34); g.moveTo(190, 60); g.lineTo(160, 88); g.stroke(); g.strokeRect(70, 130, 120, 80); },
  };
  const map = canvas(1024, 1024, (g) => DECALS.forEach((n, i) => { const c = canvas(S, S, paint[n]); g.drawImage(c, (i % 4) * S, Math.floor(i / 4) * S); }));
  const t = tex(map); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
