// Every texture in the game, painted on canvases at load. No image downloads, nothing borrowed.
import * as THREE from 'three';
import { rng } from '../city';

export const FONT = '"Hanken Grotesk", "Arial Narrow", Arial, sans-serif';
export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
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
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data, H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4];
  return tex(canvas(w, h, (g) => {
    const d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const nx = ((H(x - 1, y) - H(x + 1, y)) / 255) * strength, ny = ((H(x, y + 1) - H(x, y - 1)) / 255) * strength, l = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
      d.data[i] = (nx * l * 0.5 + 0.5) * 255; d.data[i + 1] = (ny * l * 0.5 + 0.5) * 255; d.data[i + 2] = (l * 0.5 + 0.5) * 255; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  }), { srgb: false });
}
const flat = (w, h, v) => canvas(w, h, (g) => { g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, w, h); });
const grey = (v) => `rgb(${v},${v},${v})`;
// Height and roughness for grainy ground: concrete, soil, slabs
export function grain(seed, { n = 12000, size = 2.4, bump = 0.5, rough = 225, slabs = 0, strength = 1.6 } = {}) {
  const S = 256, R = rng(seed), height = flat(S, S, 140), ro = flat(S, S, rough);
  speckle(height.getContext('2d'), S, S, n, R, bump, size); speckle(ro.getContext('2d'), S, S, n / 2, R, 0.3, size);
  if (slabs) for (const [c, v] of [[height, 40], [ro, 250]]) { const g = c.getContext('2d'); g.strokeStyle = grey(v); g.lineWidth = 3; for (let i = 0; i < slabs; i++) { const p = (i * S) / slabs; g.strokeRect(p, -4, S / slabs, S + 8); g.strokeRect(-4, p, S + 8, S / slabs); } }
  return { normalMap: normalMap(height, strength), roughnessMap: tex(ro, { srgb: false }), roughness: 1 };
}
function speckle(g, w, h, n, R, dark = 0.12, size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = R() < 0.55 ? `rgba(0,0,0,${R() * dark})` : `rgba(255,245,225,${R() * dark * 0.7})`;
    g.fillRect(R() * w, R() * h, 1 + R() * size, 1 + R() * size);
  }
}
function stains(g, w, h, n, R) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, l = 40 + R() * 160, gr = g.createLinearGradient(0, y, 0, y + l);
    gr.addColorStop(0, `rgba(30,20,10,${0.06 + R() * 0.16})`); gr.addColorStop(1, 'rgba(30,20,10,0)');
    g.fillStyle = gr; g.fillRect(x, y, 3 + R() * 16, l);
  }
}

// ---------- roads: u across, v along (12 m) ----------
// The four road types sit side by side in one texture, so every road in the city is one material
export const ROADS = ['alley', 'street', 'avenue', 'highway'];
export function roadSheet() {
  const four = ROADS.map(roadTexture), side = (pick, srgb) => tex(canvas(2048, 512, (g) => four.forEach((t, i) => g.drawImage(pick(t).image, i * 512, 0))), { srgb });
  return { map: side((t) => t.map, true), normalMap: side((t) => t.normalMap, false), roughnessMap: side((t) => t.roughnessMap, false), roughness: 1 };
}
function roadTexture(kind) {
  const R = rng(kind.length * 77), height = flat(512, 512, 130), ro = flat(512, 512, 205), hg = height.getContext('2d'), rg = ro.getContext('2d');
  speckle(hg, 512, 512, 60000, R, 0.75, 1.6); // aggregate
  const map = tex(canvas(512, 512, (g, w, h) => {
    g.fillStyle = { highway: '#58554f', avenue: '#4f4c48', street: '#4a4845', alley: '#55514a' }[kind];
    g.fillRect(0, 0, w, h);
    const lanes = { highway: 6, avenue: 4, street: 2, alley: 1 }[kind], lw = w / lanes;
    for (let i = 0; i < lanes; i++) for (const o of [0.28, 0.72]) { // tyre wear
      const x = (i + o) * lw, gr = g.createLinearGradient(x - lw * 0.16, 0, x + lw * 0.16, 0);
      gr.addColorStop(0, 'rgba(15,13,12,0)'); gr.addColorStop(0.5, 'rgba(15,13,12,.26)'); gr.addColorStop(1, 'rgba(15,13,12,0)');
      g.fillStyle = gr; g.fillRect(x - lw * 0.16, 0, lw * 0.32, h);
      const sh = rg.createLinearGradient(x - lw * 0.16, 0, x + lw * 0.16, 0); // polished by tyres
      sh.addColorStop(0, 'rgba(110,110,110,0)'); sh.addColorStop(0.5, 'rgba(110,110,110,.7)'); sh.addColorStop(1, 'rgba(110,110,110,0)');
      rg.fillStyle = sh; rg.fillRect(x - lw * 0.16, 0, lw * 0.32, h);
    }
    speckle(g, w, h, 22000, R, 0.12, 1.4);
    g.strokeStyle = 'rgba(20,18,16,.5)'; g.lineWidth = 1.5; // cracks
    for (let i = 0; i < 7; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); hg.beginPath(); hg.moveTo(x, y); for (let k = 0; k < 9; k++) { g.lineTo(x += (R() - 0.5) * 34, y += R() * 26); hg.lineTo(x, y); } g.stroke(); hg.strokeStyle = '#000'; hg.lineWidth = 2.5; hg.stroke(); }
    if (kind === 'alley') return;
    const white = 'rgba(228,222,205,.82)', yellow = 'rgba(222,166,46,.92)', t = kind === 'highway' ? 5 : 7;
    g.fillStyle = white;
    g.fillRect(w * 0.03, 0, t, h); g.fillRect(w * 0.97 - t, 0, t, h);
    for (let i = 1; i < lanes; i++) if (i !== lanes / 2) g.fillRect(i * lw - t / 2, 0, t, h * 0.36);
    g.fillStyle = yellow;
    if (kind === 'street') g.fillRect(w / 2 - t / 2, 0, t, h * 0.5);
    else { g.fillRect(w / 2 - t * 1.6, 0, t, h); g.fillRect(w / 2 + t * 0.6, 0, t, h); }
    g.globalCompositeOperation = 'multiply'; speckle(g, w, h, 2500, R, 0.3, 3);
  }));
  return { map, normalMap: normalMap(height, 0.7), roughnessMap: tex(ro, { srgb: false }), roughness: 1 };
}
export const plainTexture = (color, seed = 3, n = 9000, dark = 0.16, slabs = 0) => tex(canvas(256, 256, (g, w, h) => {
  g.fillStyle = color; g.fillRect(0, 0, w, h); speckle(g, w, h, n, rng(seed), dark, 2.5);
  if (slabs) { g.strokeStyle = 'rgba(40,34,26,.4)'; g.lineWidth = 2; for (let i = 0; i < slabs; i++) { const p = (i * w) / slabs; g.strokeRect(p, -2, w / slabs, h + 4); g.strokeRect(-2, p, w + 4, h / slabs); } }
}));

// ---------- facades: 4 bays x 4 floors per tile ----------
export const TILE = { glass: 14, office: 15, brick: 14, stucco: 14, shop: 16, house: 12, shed: 20 };
export function facade(kind) {
  const R = rng(kind.charCodeAt(0) * 31 + kind.length), S = 512, b = S / 4;
  const height = flat(S, S, 150), ro = flat(S, S, kind === 'glass' ? 130 : 225), hg = height.getContext('2d'), rg = ro.getContext('2d');
  const put = (x, y, w, h, up, r) => { hg.fillStyle = grey(up); hg.fillRect(x, y, w, h); if (r) { rg.fillStyle = grey(r); rg.fillRect(x, y, w, h); } };
  speckle(hg, S, S, 9000, R, 0.22, 2); speckle(rg, S, S, 4000, R, 0.25, 3);
  const lit = canvas(S, S, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); }), lg = lit.getContext('2d');
  const map = canvas(S, S, (g) => {
    g.fillStyle = { glass: '#66707a', office: '#c9bfae', brick: '#86604a', stucco: '#e2d3b6', shop: '#c4b196', house: '#ded5c2', shed: '#b5b2a6' }[kind];
    g.fillRect(0, 0, S, S);
    if (kind === 'brick') { g.fillStyle = 'rgba(60,28,16,.28)'; for (let y = 0; y < S; y += 8) { g.fillRect(0, y, S, 1.5); put(0, y, S, 2, 70); for (let x = (y / 8) % 2 ? 0 : 9; x < S; x += 18) { g.fillRect(x, y, 1.5, 8); put(x, y, 2, 8, 70); } } }
    if (kind === 'house') { g.fillStyle = 'rgba(60,45,30,.2)'; for (let y = 0; y < S; y += 14) { g.fillRect(0, y, S, 2.5); put(0, y, S, 3, 60); } }
    if (kind === 'shed') for (let x = 0; x < S; x += 12) { g.fillStyle = 'rgba(30,25,18,.24)'; g.fillRect(x, 0, 4, S); g.fillStyle = 'rgba(255,250,235,.2)'; g.fillRect(x + 5, 0, 3, S); put(x, 0, 4, S, 60, 130); put(x + 4, 0, 5, S, 205, 110); }
    speckle(g, S, S, 5000, R, 0.12);
    const pane = (x, y, w, h, chance) => {
      const v = R(), gr = g.createLinearGradient(x, y, x + w * 0.4, y + h);
      const top = kind === 'glass' ? [92 + v * 40, 112 + v * 34, 128 + v * 26] : [58 + v * 36, 64 + v * 32, 68 + v * 28];
      gr.addColorStop(0, `rgb(${top.map((n) => n + 34)})`); gr.addColorStop(0.55, `rgb(${top})`); gr.addColorStop(1, `rgb(${top.map((n) => n * 0.6)})`);
      g.fillStyle = gr; g.fillRect(x, y, w, h); put(x, y, w, h, 60, 26 + R() * 22);
      if (R() < chance) { lg.fillStyle = ['#ffcf86', '#ffdfae', '#ffb760'][Math.floor(R() * 3)]; lg.globalAlpha = 0.35 + R() * 0.5; lg.fillRect(x, y, w, h); lg.globalAlpha = 1; }
    };
    const frame = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); put(x, y, w, h, 215, 150); };
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * b, y = j * b;
      if (kind === 'glass') { for (const k of [0, 0.5]) pane(x + k * b + 2, y + 3, b / 2 - 4, b * 0.72, 0.12); frame(x, y + b * 0.76, b, b * 0.2, '#4c555e'); }
      else if (kind === 'office') { frame(x, y + b * 0.16, b, b * 0.58, '#6b6459'); for (const k of [0.04, 0.36, 0.68]) pane(x + k * b, y + b * 0.19, b * 0.28, b * 0.52, 0.16); frame(x, y + b * 0.74, b, 5, 'rgba(50,40,28,.35)'); }
      else if (kind === 'shed') { if (j === 1) { frame(x + b * 0.12, y + b * 0.15, b * 0.76, b * 0.34, '#54514a'); for (const k of [0.15, 0.4, 0.65]) pane(x + k * b, y + b * 0.18, b * 0.21, b * 0.28, 0.2); } }
      else {
        const wd = kind === 'shop' ? 0.6 : 0.4, x0 = x + b * (0.5 - wd / 2);
        frame(x0 - 5, y + b * 0.17, wd * b + 10, b * 0.6, kind === 'brick' ? '#cdbb9d' : '#f0e8d8');
        pane(x0, y + b * 0.21, wd * b, b * 0.5, 0.2);
        frame(x0 + (wd * b) / 2 - 2, y + b * 0.21, 4, b * 0.5, '#e6dcc8'); frame(x0, y + b * 0.45, wd * b, 3, '#e6dcc8');
        frame(x0 - 8, y + b * 0.76, wd * b + 16, 6, 'rgba(70,52,34,.55)');
        if (kind === 'stucco' && (i + j) % 2) { frame(x + b * 0.18, y + b * 0.72, b * 0.64, 5, '#6d5f4d'); for (let k = 0; k < 9; k++) frame(x + b * (0.18 + k * 0.078), y + b * 0.55, 2.5, b * 0.18, '#6d5f4d'); }
      }
    }
    stains(g, S, S, 90, R);
  });
  return { map: tex(map), lit: tex(lit), normalMap: normalMap(height, 2.2), roughnessMap: tex(ro, { srgb: false }) };
}

const SHOPS = [['NOODLE BAR', '#6d2a20'], ['TYRES', '#2b3a4e'], ['PAWN', '#66552a'], ['CAFÉ 07', '#36432f'], ['RECORDS', '#3d3039'], ['24H DELI', '#744021'], ['LAUNDRY', '#34494a'], ['PIZZA', '#5e2720']];
function storefront() {
  const R = rng(9), lit = canvas(2048, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }), lg = lit.getContext('2d');
  const map = canvas(2048, 128, (g, w, h) => {
    g.fillStyle = '#57493a'; g.fillRect(0, 0, w, h);
    SHOPS.forEach(([name, col], i) => {
      const x = i * 256;
      g.fillStyle = col; g.fillRect(x + 6, 6, 244, 34); lg.fillStyle = col; lg.fillRect(x + 6, 6, 244, 34);
      for (const [c, a] of [[g, 1], [lg, 0.6]]) { c.globalAlpha = a; c.fillStyle = '#f4e8cf'; c.font = `800 26px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, x + 128, 24); c.globalAlpha = 1; }
      for (const [a, b] of [[12, 92], [160, 84]]) {
        const gr = g.createLinearGradient(0, 46, 0, 118); gr.addColorStop(0, '#d9b27a'); gr.addColorStop(1, '#4e3b28');
        g.fillStyle = gr; g.fillRect(x + a, 46, b, 70);
        if (R() < 0.7) { lg.globalAlpha = 0.5; lg.fillStyle = '#ffc678'; lg.fillRect(x + a, 46, b, 70); lg.globalAlpha = 1; }
      }
      g.fillStyle = '#2f2820'; g.fillRect(x + 110, 46, 44, 82); g.fillStyle = '#8f7a5a'; g.fillRect(x + 114, 50, 36, 60);
    });
  });
  return { map: tex(map), lit: tex(lit) };
}

// ---------- signs ----------
export function signTexture(title, sub, { bg = '#14161a', fg = '#f3ead6', accent = '#f0a21c', w = 1024, h = 256 } = {}) {
  return tex(canvas(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = accent; g.fillRect(0, h - 14, w, 14);
    g.fillStyle = fg; g.textBaseline = 'middle'; g.textAlign = 'center';
    let size = h * 0.58;
    do g.font = `italic 900 ${size}px ${FONT}`; while (g.measureText(title).width > w * 0.9 && (size -= 4) > 20);
    g.fillText(title, w / 2, sub ? h * 0.41 : h * 0.48);
    if (sub) { g.font = `700 ${h * 0.14}px ${FONT}`; g.fillStyle = accent; g.fillText(sub, w / 2, h * 0.81); }
  }), { repeat: false });
}
// Billboard: a project screenshot cropped to fit, with a caption strip
export function posterTexture(title, sub, src, accent = '#f0a21c') {
  const W = 1024, H = 512;
  const c = canvas(W, H, () => {}), g = c.getContext('2d'), t = tex(c, { repeat: false });
  const paint = (img) => {
    g.fillStyle = '#17191d'; g.fillRect(0, 0, W, H);
    if (img) {
      const k = Math.max(W / img.width, (H - 120) / img.height), iw = img.width * k, ih = img.height * k;
      g.save(); g.beginPath(); g.rect(0, 0, W, H - 120); g.clip(); g.drawImage(img, (W - iw) / 2, 0, iw, ih); g.restore();
    }
    g.fillStyle = accent; g.fillRect(0, H - 120, W, 8);
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#f6eedd';
    g.font = `italic 900 ${img ? 68 : 120}px ${FONT}`; g.fillText(title, 32, img ? H - 62 : H * 0.36);
    g.textAlign = img ? 'right' : 'left'; g.font = `700 ${img ? 30 : 46}px ${FONT}`; g.fillStyle = accent; g.fillText(sub, img ? W - 32 : 34, img ? H - 58 : H * 0.6);
    t.needsUpdate = true;
  };
  paint();
  if (src) { const img = new Image(); img.onload = () => paint(img); img.src = src; }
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
export function leafTexture() {
  const R = rng(21);
  return tex(canvas(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 520; i++) {
      const a = R() * 6.28, r = Math.sqrt(R()) * 108, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, v = 120 + R() * 135;
      g.fillStyle = `rgb(${v},${v * 0.97},${v * 0.86})`; g.beginPath(); g.ellipse(x, y, 5 + R() * 7, 3 + R() * 4, R() * 3.1, 0, 7); g.fill();
    }
  }), { repeat: false });
}
// Ground floor for offices and flats: stone piers, dark glass, one lit entrance
function lobby() {
  const lit = canvas(1024, 128, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#c98f45'; g.fillRect(520, 40, 108, 88); });
  const map = canvas(1024, 128, (g) => {
    g.fillStyle = '#91836d'; g.fillRect(0, 0, 1024, 128);
    for (let i = 0; i < 8; i++) { const gr = g.createLinearGradient(0, 26, 0, 120); gr.addColorStop(0, '#59605f'); gr.addColorStop(1, '#24241f'); g.fillStyle = i === 4 ? '#c69a5c' : gr; g.fillRect(i * 128 + 14, 30, 100, 98); g.fillStyle = '#4a4336'; g.fillRect(i * 128 + 62, 30, 4, 98); }
    g.fillStyle = '#6d614e'; g.fillRect(0, 14, 1024, 9); stains(g, 1024, 128, 40, rng(15)); speckle(g, 1024, 128, 2600, rng(16), 0.16);
  });
  return { map: tex(map), lit: tex(lit) };
}

// ---------- trim sheet ----------
// One texture whose rows are the city's repeating details. Anything built from them shares a material, so it shares a draw call.
const ROWS = [['plain', 192, 8], ['cornice', 128, 4], ['ribs', 128, 3], ['tiles', 160, 4], ['panel', 128, 6], ['steel', 96, 4], ['louvre', 96, 2], ['shutter', 96, 4]]; // name, pixels, metres per repeat
export const TRIMS = {};
{ let y = 0; for (const [n, h, m] of ROWS) { TRIMS[n] = [1 - (y + h - 3) / 1024, 1 - (y + 3) / 1024, m]; y += h; } }
export function trimSheet() {
  const S = 1024, R = rng(61), height = flat(S, S, 128), ro = flat(S, S, 215), H = height.getContext('2d'), Q = ro.getContext('2d');
  const map = canvas(S, S, (g) => {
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
    for (const [n, v] of [['ribs', 130], ['steel', 120], ['louvre', 130], ['shutter', 140]]) { Q.fillStyle = grey(v); Q.fillRect(0, at[n][0], S, at[n][1]); }
    stains(g, S, S, 50, rng(62));
  });
  return { map: tex(map), normalMap: normalMap(height, 1.6), roughnessMap: tex(ro, { srgb: false }), roughness: 1 };
}
// Ground floors: shopfronts in the upper row, lobbies in the lower
export function groundFloors() {
  const a = storefront(), b = lobby(), two = (k) => tex(canvas(2048, 256, (g) => { g.drawImage(a[k].image, 0, 0, 2048, 128); g.drawImage(b[k].image, 0, 128, 2048, 128); }));
  return { map: two('map'), lit: two('lit') };
}
// Pictures of the same size gathered into one texture; rect(i) is where picture i went, as [u0, v0, u1, v1]
export function atlas(pictures, cols, rows, w = 1024, h = 256) {
  const map = tex(canvas(cols * w, rows * h, (g) => { for (const { image, col, row } of pictures) g.drawImage(image, col * w, row * h); }), { repeat: false });
  return { map, rect: ({ image, col, row }) => [col / cols + 0.0005, 1 - (row * h + image.height) / (rows * h) + 0.0005, (col + image.width / w) / cols - 0.0005, 1 - row / rows - 0.0005] };
}
