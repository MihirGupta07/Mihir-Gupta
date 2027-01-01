// Shop signs, billboards and theatre boards, painted into the shopfront sheet. Every trade gets its own lettering and kind of
// sign, as on a real street in 2005. All brands are made up; the photographs are of this city (public/nfs-ads.webp).
import { SHOPS, at, FRONT } from './kit';

// ponytail: uses faces the visitor already has, so the lettering differs a little between systems; bundle fonts if that matters
export const FACE = {
  cond: 'Impact, Haettenschweiler, "Arial Narrow", sans-serif', fat: '"Cooper Black", "Arial Rounded MT Bold", "Arial Black", sans-serif', script: '"Brush Script MT", "Segoe Script", "Snell Roundhand", cursive',
  slab: '"Rockwell Extra Bold", Rockwell, "Bookman Old Style", Georgia, serif', serif: 'Georgia, "Times New Roman", serif', gothic: '"Franklin Gothic Heavy", "Franklin Gothic Medium", "Arial Black", sans-serif',
};
const TAU = Math.PI * 2, BOLD = { serif: 700 };

/** all: the sheet's four canvases (picture, height, roughness, light); photos: the contact sheet, or null */
export function paintAds([g, b, r, l], photos, R) {
  const all = [g, b, r, l], grey = (v) => `rgb(${v},${v},${v})`;
  // Draw in a w x h space of its own, squeezed into the cell
  const stage = (cell, w, h, draw) => {
    const X = cell[0] * FRONT.w - 2, Y = (-1 - cell[3]) * FRONT.h - 2, W = (cell[2] - cell[0]) * FRONT.w + 4, H = (cell[3] - cell[1]) * FRONT.h + 4;
    for (const c of all) { c.save(); c.beginPath(); c.rect(X, Y, W, H); c.clip(); c.translate(X, Y); c.scale(W / w, H / h); c.lineJoin = 'round'; }
    draw(w, h); for (const c of all) c.restore();
  };
  const both = (glow, f) => { f(g); if (glow) { l.globalAlpha = glow; f(l); l.globalAlpha = 1; } };
  const fill = (col, glow, x, y, w, h) => both(glow, (c) => { c.fillStyle = col; c.fillRect(x, y, w, h); });
  const shape = (col, glow, path) => both(glow, (c) => { c.fillStyle = col; c.beginPath(); path(c); c.fill(); });
  const disc = (x, y, q, col, glow = 0.5) => shape(col, glow, (c) => c.arc(x, y, q, 0, TAU));
  const poly = (col, glow, ...p) => shape(col, glow, (c) => { p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); });
  const fade = (x0, y0, x1, y1, ...stops) => { const v = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => v.addColorStop(i / (stops.length - 1), c)); return v; };
  const gloss = (up, ro, w, h) => { b.fillStyle = grey(up); b.fillRect(0, 0, w, h); r.fillStyle = grey(ro); r.fillRect(0, 0, w, h); };
  // Lettering: shrinks a little, then condenses, to fit `max`
  const say = (s, x, y, max, px, col, { f = 'cond', glow = 0.7, edge, line = 10, drop, slant = 0, tilt = 0, align = 'center' } = {}) => {
    const font = () => `${BOLD[f] ?? 400} ${px}px ${FACE[f]}`; g.font = font(); while (g.measureText(s).width > max * 1.22 && px > 10) { px -= 2; g.font = font(); }
    both(glow, (c) => {
      c.save(); c.translate(x, y); c.rotate(tilt); c.transform(1, 0, -slant, 1, 0, 0); c.font = font(); c.textAlign = align; c.textBaseline = 'middle';
      if (drop && c === g) { c.fillStyle = drop; c.fillText(s, px * 0.05, px * 0.06, max); }
      if (edge && c === g) { c.strokeStyle = edge; c.lineWidth = line; c.strokeText(s, 0, 0, max); }
      c.fillStyle = col; c.fillText(s, 0, 0, max); c.restore();
    });
  };
  const photo = ([x, y, w, h], W, H, { tint, glow = 0.5, mode = 'multiply', X = 0, Y = 0, grey: bw } = {}) => {
    if (!photos) return fill(fade(0, Y, 0, Y + H, '#8a7a66', '#2c2a2c'), glow, X, Y, W, H);
    both(glow, (c) => { c.filter = bw ? 'grayscale(1) contrast(1.3)' : 'contrast(1.12) saturate(1.25)'; c.drawImage(photos, x, y, w, h, X, Y, W, H); c.filter = 'none'; });
    if (tint) both(0, (c) => { c.globalCompositeOperation = mode; c.fillStyle = tint; c.fillRect(X, Y, W, H); c.globalCompositeOperation = 'source-over'; });
  };
  const rays = (x, y, n, col, glow = 0.3, q = 1500) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, d = Math.PI / n / 1.1; poly(col, glow, [x, y], [x + Math.cos(a - d) * q, y + Math.sin(a - d) * q], [x + Math.cos(a + d) * q, y + Math.sin(a + d) * q]); } };
  // (dark letters on a lit board need glow: 1, so that they block the light)
  const grime = (w, h, n) => { for (let i = 0; i < n; i++) { const x = R() * w, q = h * (0.2 + R() * 0.7), v = g.createLinearGradient(0, 0, 0, q); v.addColorStop(0, `rgba(30,22,12,${0.05 + R() * 0.13})`); v.addColorStop(1, 'rgba(30,22,12,0)'); g.fillStyle = v; g.fillRect(x, 0, 3 + R() * w * 0.025, q); } };

  // ---------- shop signs ----------
  const LOGO = {
    tyre: (x, y, q, a, c) => { disc(x, y, q, a); disc(x, y, q * 0.62, c); for (let i = 0; i < 5; i++) { const t = (i / 5) * TAU; poly(a, 0.5, [x, y], [x + Math.cos(t - 0.16) * q * 0.64, y + Math.sin(t - 0.16) * q * 0.64], [x + Math.cos(t + 0.16) * q * 0.64, y + Math.sin(t + 0.16) * q * 0.64]); } disc(x, y, q * 0.18, a); },
    slice: (x, y, q) => { poly('#d9a24a', 0.6, [x - q, y - q * 0.62], [x + q, y - q * 0.62], [x, y + q]); poly('#f2cf5a', 0.7, [x - q * 0.82, y - q * 0.4], [x + q * 0.82, y - q * 0.4], [x, y + q * 0.84]); for (const [u, v] of [[-0.36, -0.14], [0.34, -0.1], [0, 0.32]]) disc(x + u * q, y + v * q, q * 0.17, '#b3301c'); },
    record: (x, y, q, a) => { disc(x, y, q, '#08080a', 0); for (const s of [0.86, 0.72, 0.58]) { g.strokeStyle = '#3a3a42'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, q * s, 0, TAU); g.stroke(); } disc(x, y, q * 0.42, a); disc(x, y, q * 0.08, '#08080a', 0); },
    bubbles: (x, y, q, a) => { for (const [u, v, s] of [[-0.3, 0.2, 0.68], [0.5, -0.3, 0.44], [0.46, 0.5, 0.3]]) { disc(x + u * q, y + v * q, s * q, a); disc(x + (u - s * 0.3) * q, y + (v - s * 0.3) * q, s * q * 0.26, '#ffffff'); } },
    lens: (x, y, q, a, c) => { disc(x, y, q, '#17161a', 0); disc(x, y, q * 0.78, c); disc(x, y, q * 0.6, '#20304a', 0.2); disc(x - q * 0.2, y - q * 0.2, q * 0.18, '#ffffff'); },
    cross: (x, y, q, a) => { fill(a, 0.8, x - q * 0.32, y - q, q * 0.64, q * 2); fill(a, 0.8, x - q, y - q * 0.32, q * 2, q * 0.64); },
    bolt: (x, y, q, a) => poly(a, 1, [x + q * 0.3, y - q], [x - q * 0.6, y + q * 0.16], [x - q * 0.02, y + q * 0.16], [x - q * 0.3, y + q], [x + q * 0.62, y - q * 0.24], [x + q * 0.06, y - q * 0.24]),
  };
  SHOPS.forEach(([name, bg, fg, , kind, f, sub, ac, logo], i) => stage(at.sign(i), 1024, 128, (w, h) => {
    const wide = name.length > 9, slant = { KWIK: 1, HALL: 1, DRIF: 1 }[name.slice(0, 4)] ? 0.2 : 0, lit = { box: 0.62, logo: 0.62, split: 0.5, channel: 0.05, gilt: 0.06 }[kind];
    gloss(kind === 'gilt' ? 130 : 120, kind === 'gilt' ? 190 : 90, w, h); fill(bg, lit, 0, 0, w, h);
    if (lit > 0.3) { for (let q = 0; q < 6; q++) { g.fillStyle = `rgba(${q % 2 ? '255,250,230' : '60,40,20'},.09)`; g.fillRect(q * 171, 0, 171, h); } } // tubes ageing at different rates behind the plastic
    if (kind === 'gilt') {
      for (const [q, t] of [[9, 5], [19, 2]]) { g.strokeStyle = fg; g.lineWidth = t; g.strokeRect(q, q, w - q * 2, h - q * 2); }
      say(name, w / 2, sub ? 52 : 66, w * 0.74, f === 'script' ? 92 : 74, fg, { f, glow: 0.22, drop: '#000' }); if (sub) say(sub, w / 2, 100, w * 0.6, 22, fg, { f: 'serif', glow: 0.18 });
    } else if (kind === 'channel') { // separate lit letters on a dark board, rimmed in a second colour
      const X = logo ? 150 : 0; if (logo) LOGO[logo](80, 64, 50, ac, bg);
      say(name, X + (w - X) / 2, 50, (w - X) * 0.86, f === 'script' ? 100 : 84, fg, { f, glow: 1, edge: ac, line: 7 }); say(sub, X + (w - X) / 2, 107, (w - X) * 0.84, 25, ac, { f: 'gothic', glow: 0.9 });
    } else if (kind === 'split') { // a slash of a second colour carrying the small print
      const X = wide ? 700 : 610; poly(ac, 0.6, [X, 0], [w, 0], [w, h], [X - 50, h]); poly('#fffaf0', 0.7, [X - 14, 0], [X, 0], [X - 50, h], [X - 64, h]);
      say(name, (X - 30) / 2, 66, X - 90, 104, fg, { f, slant, edge: f === 'fat' ? '#4a0c08' : undefined, drop: 'rgba(0,0,0,.35)' });
      const t = sub.split('|'); t.forEach((s, k) => say(s, (X + w) / 2 - 6, 66 + (k - (t.length - 1) / 2) * 42, w - X - 50, 38, k ? '#ffffff' : bg === '#f4f1e8' ? '#ffffff' : fg === ac ? bg : fg, { f: 'gothic' }));
    } else if (kind === 'logo') {
      LOGO[logo](78, 62, 50, ac, bg); say(name, 156, 46, w - 190, 86, fg, { f, align: 'left' }); fill(ac, 0.6, 156, 88, w - 190, 4); say(sub, 158, 109, w - 200, 27, ac, { f: 'gothic', align: 'left' });
    } else { // box: one sheet of lit plastic, colour bar along the foot
      say(name, w / 2, 46, w * 0.9, f === 'script' ? 96 : 84, fg, { f, drop: 'rgba(0,0,0,.18)' }); fill(ac, 0.6, 0, 92, w, 36); say(sub, w / 2, 111, w * 0.9, 27, fg === ac || ac === '#15110d' || ac.startsWith('#b') || ac.startsWith('#c') ? '#fff6dc' : '#17130e', { f: 'gothic' });
    }
    if (kind !== 'gilt') { g.strokeStyle = '#4a4640'; g.lineWidth = 8; g.strokeRect(0, 0, w, h); g.strokeStyle = 'rgba(230,225,210,.5)'; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10); }
    grime(w, h, 12);
  }));

  // ---------- billboards: wide ones are 2 to 1, tall ones 1 to 2 ----------
  const P = { car: [0, 0, 512, 256], city: [512, 0, 512, 256], palms: [0, 256, 300, 150], wheel: [560, 262, 464, 232], nose: [0, 512, 256, 512], tower: [256, 512, 256, 512], tail: [512, 512, 512, 256], road: [512, 768, 512, 256] };
  const ball = (x, y, q, n, col) => { disc(x, y, q, col, 0.8); disc(x - q * 0.28, y - q * 0.3, q * 0.3, 'rgba(255,255,255,.55)', 0.3); disc(x, y, q * 0.56, '#fffaf0', 0.9); say(n, x, y + q * 0.04, q, q * 0.82, '#1a1712', { f: 'gothic', glow: 1 }); };
  const bottle = (x, y, k, col, band) => { const S = (v) => v * k; shape(col, 0.45, (c) => { c.moveTo(x - S(14), y - S(150)); c.lineTo(x + S(14), y - S(150)); c.bezierCurveTo(x + S(14), y - S(80), x + S(44), y - S(76), x + S(42), y - S(20)); c.bezierCurveTo(x + S(34), y + S(20), x + S(46), y + S(60), x + S(42), y + S(150)); c.lineTo(x - S(42), y + S(150)); c.bezierCurveTo(x - S(46), y + S(60), x - S(34), y + S(20), x - S(42), y - S(20)); c.bezierCurveTo(x - S(44), y - S(76), x - S(14), y - S(80), x - S(14), y - S(150)); }); fill('#d9d2c0', 0.5, x - S(17), y - S(166), S(34), S(18)); fill(band, 0.7, x - S(38), y - S(22), S(76), S(50)); fill('rgba(255,255,255,.3)', 0.2, x - S(26), y - S(70), S(8), S(210)); };
  const burger = (x, y, k) => { const S = (v) => v * k; shape('#c9772a', 0.6, (c) => { c.moveTo(x - S(150), y - S(30)); c.bezierCurveTo(x - S(150), y - S(150), x + S(150), y - S(150), x + S(150), y - S(30)); }); shape('rgba(255,226,160,.5)', 0.3, (c) => c.ellipse(x - S(50), y - S(86), S(64), S(20), -0.3, 0, TAU)); for (let i = 0; i < 16; i++) { const a = -0.3 - R() * 2.5; shape('#f6e2b0', 0.6, (c) => c.ellipse(x + Math.cos(a) * S(110) * R(), y - S(50) + Math.sin(a) * S(56), S(7), S(4), R() * 3, 0, TAU)); } const wavy = (v, col) => shape(col, 0.6, (c) => { c.moveTo(x - S(160), y + S(v)); for (let i = 0; i < 8; i++) c.quadraticCurveTo(x - S(140 - i * 40), y + S(v + (i % 2 ? 6 : 34)), x - S(120 - i * 40), y + S(v + 10)); c.lineTo(x + S(160), y + S(v - 12)); c.lineTo(x - S(160), y + S(v - 12)); }); for (const v of [0, 62]) { wavy(v - 20, '#5f9a34'); fill('#d2301c', 0.5, x - S(140), y + S(v - 16), S(280), S(12)); shape('#4a2414', 0.4, (c) => c.roundRect(x - S(152), y + S(v - 2), S(304), S(32), S(14))); poly('#f6b82a', 0.7, [x - S(150), y + S(v - 2)], [x + S(150), y + S(v - 2)], [x + S(96), y + S(v + 20)], [x + S(40), y + S(v)], [x - S(40), y + S(v + 24)], [x - S(90), y + S(v)]); } shape('#b8661f', 0.6, (c) => c.roundRect(x - S(146), y + S(92), S(292), S(44), [S(4), S(4), S(26), S(26)])); };
  const phone = (x, y, k) => { const S = (v) => v * k; for (const c of [g]) { c.save(); c.translate(x, y); c.rotate(0.16); } shape(fade(-60, 0, 70, 0, '#f2f5f8', '#8f9aa6', '#dfe6ec'), 0, (c) => c.roundRect(-S(62), -S(190), S(124), S(188), S(24))); g.fillStyle = '#0c1a2c'; g.fillRect(-S(46), -S(168), S(92), S(120)); g.fillStyle = fade(0, -S(168), 0, -S(48), '#6fd0ff', '#1e6fe0'); g.fillRect(-S(40), -S(162), S(80), S(108)); g.fillStyle = '#fff'; g.font = `400 ${S(34)}px ${FACE.gothic}`; g.textAlign = 'center'; g.fillText('3:07', 0, -S(96)); g.fillStyle = '#5b6672'; g.fillRect(-S(54), -S(6), S(108), S(12)); shape(fade(-60, 0, 70, 0, '#e6ebf0', '#7f8a96', '#d3dbe2'), 0, (c) => c.roundRect(-S(62), S(4), S(124), S(178), S(24))); for (let i = 0; i < 12; i++) { g.fillStyle = '#26507e'; g.beginPath(); g.roundRect(-S(48) + (i % 3) * S(34), S(50) + Math.floor(i / 3) * S(30), S(27), S(21), S(6)); g.fill(); } g.strokeStyle = '#26507e'; g.lineWidth = S(7); g.beginPath(); g.arc(0, S(28), S(13), 0, TAU); g.stroke(); g.restore(); };
  const watch = (x, y, q) => { fill('#1d1510', 0, x - q * 0.46, y - q * 2.6, q * 0.92, q * 5.2); disc(x, y, q * 1.16, '#c9a24a', 0.5); disc(x, y, q, '#f3ead2', 0.7); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; poly('#2a2018', 0, [x + Math.cos(a) * q * 0.74, y + Math.sin(a) * q * 0.74], [x + Math.cos(a - 0.03) * q * 0.92, y + Math.sin(a - 0.03) * q * 0.92], [x + Math.cos(a + 0.03) * q * 0.92, y + Math.sin(a + 0.03) * q * 0.92]); } g.strokeStyle = '#2a2018'; g.lineCap = 'round'; for (const [a, d, t] of [[-2.1, 0.52, 0.09], [-0.9, 0.76, 0.06]]) { g.lineWidth = q * t; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * q * d, y + Math.sin(a) * q * d); g.stroke(); } disc(x, y, q * 0.07, '#a3231a', 0); };
  const lotto = (w, h, tall) => {
    fill(fade(0, 0, 0, h, '#1f9a4e', '#06401f'), 0.7, 0, 0, w, h); rays(w / 2, h * 0.5, 18, 'rgba(190,255,150,.16)');
    if (tall) { say('LUCKY', w / 2, 110, 440, 150, '#ffe04a', { f: 'fat', edge: '#07361b', line: 20, tilt: -0.05 }); say('SEVENS', w / 2, 236, 450, 138, '#ffe04a', { f: 'fat', edge: '#07361b', line: 20, tilt: -0.05 }); fill('#04210f', 0, 44, 350, w - 88, 372); g.strokeStyle = '#ffe04a'; g.lineWidth = 10; g.strokeRect(44, 350, w - 88, 372); say('$31', w / 2, 480, 400, 230, '#ffffff', { f: 'gothic', glow: 1 }); say('MILLION', w / 2, 646, 380, 104, '#ffffff', { f: 'gothic', glow: 1 }); [['7', '#d2301c'], ['21', '#1e6fe0'], ['35', '#e8a014']].forEach(([n, c], i) => ball(112 + i * 144, 812, 62, n, c)); say('ROCKPORT LOTTERY', w / 2, 918, 440, 54, '#ffffff', { f: 'gothic' }); say('DRAWING SATURDAY 11 PM', w / 2, 972, 400, 32, '#ffe04a', { f: 'gothic' }); } else { say('LUCKY SEVENS', 330, 84, 590, 120, '#ffe04a', { f: 'fat', edge: '#07361b', line: 18, tilt: -0.03 }); say('$31 MILLION', 372, 262, 660, 200, '#ffffff', { f: 'gothic', edge: '#04210f', line: 16, glow: 1 }); say('ROCKPORT LOTTERY · SATURDAY 11 PM', 380, 432, 680, 52, '#ffe04a', { f: 'gothic' }); [['7', '#d2301c', 850, 130, 92], ['21', '#1e6fe0', 930, 300, 80], ['35', '#e8a014', 800, 360, 72]].forEach(([n, c, x, y, q]) => ball(x, y, q, n, c)); }
  };
  const WIDE = [
    (w, h) => lotto(w, h),
    (w, h) => { photo(P.tail, w, h, { glow: 0.55 }); poly('#b3161a', 0.7, [0, 0], [470, 0], [360, h], [0, h]); poly('#ffffff', 0.7, [470, 0], [492, 0], [382, h], [360, h]); say('0%', 200, 150, 330, 250, '#ffffff', { f: 'gothic', slant: 0.16, drop: '#5a0808' }); say('UNTIL SPRING', 196, 300, 320, 62, '#ffe04a', { f: 'gothic', slant: 0.16 }); say('HALLORAN MOTORS', 188, 400, 310, 56, '#ffffff', { f: 'gothic', slant: 0.16 }); say('BEACH BLVD · 555-0142', 176, 460, 280, 34, '#ffd9c8', { f: 'gothic' }); },
    (w, h) => { fill(fade(0, 0, w, h, '#071c44', '#1a5fd0', '#8fd0ff'), 0.7, 0, 0, w, h); for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(255,255,255,${0.3 - i * 0.05})`; g.lineWidth = 10; g.beginPath(); g.arc(800, 250, 150 + i * 62, 0, TAU); g.stroke(); } phone(800, 262, 1.24); say('Talk till dawn.', 332, 150, 580, 128, '#ffffff', { f: 'fat', drop: '#04122e' }); say('FREE NIGHTS & WEEKENDS', 326, 272, 560, 58, '#ffe01a', { f: 'gothic' }); say('VOLTA', 196, 420, 320, 110, '#ffe01a', { f: 'gothic', slant: 0.2, edge: '#04122e' }); LOGO.bolt(440, 418, 56, '#ffffff'); },
    (w, h) => { fill(fade(0, 0, 0, h, '#e22a1c', '#8c0f0c'), 0.75, 0, 0, w, h); shape('#fff3dc', 0.8, (c) => { c.moveTo(0, 380); c.bezierCurveTo(300, 200, 620, 560, w, 260); c.lineTo(w, 330); c.bezierCurveTo(620, 640, 300, 270, 0, 460); }); say('Bay Cola', 400, 190, 690, 250, '#fff8e8', { f: 'script', drop: '#5a0a08' }); say('COLD SINCE 1911', 250, 462, 430, 50, '#fff3dc', { f: 'gothic' }); bottle(860, 276, 1.34, '#3a120a', '#e22a1c'); },
    (w, h) => { fill(fade(0, 0, 0, h, '#ffc81e', '#f08a12'), 0.75, 0, 0, w, h); rays(720, 250, 20, 'rgba(255,244,170,.35)'); burger(740, 262, 1.5); say('THE BIG', 250, 120, 400, 130, '#a3140f', { f: 'fat', tilt: -0.05 }); say('PIER', 250, 260, 430, 190, '#a3140f', { f: 'fat', edge: '#fff6dc', line: 18, tilt: -0.05 }); fill('#a3140f', 0.6, 0, 414, w, 98); say('PIER 9 DINER · OPEN ALL NIGHT', w / 2, 466, w * 0.86, 68, '#fff6dc', { f: 'gothic' }); },
    (w, h) => { photo(P.city, w, h, { tint: '#ff8a4a' }); fill(fade(0, 0, 0, h, 'rgba(60,8,70,.75)', 'rgba(255,90,30,.15)', 'rgba(20,4,30,.85)'), 0, 0, 0, w, h); say('98.7', 360, 190, 620, 330, '#ffe01a', { f: 'cond', slant: 0.14, edge: '#1a0618', line: 20, glow: 1 }); say('THE MORNING CRASH', 410, 400, 740, 92, '#ffffff', { f: 'cond', slant: 0.14 }); say('ROCKPORT RADIO · 6 TO 10', 340, 468, 560, 40, '#ffe01a', { f: 'gothic' }); disc(880, 150, 84, '#e81e4a', 0.9); say('LIVE', 880, 154, 130, 76, '#ffffff', { f: 'cond' }); },
    (w, h) => { photo(P.wheel, w, h, { grey: 1, glow: 0.4 }); fill(fade(0, 0, w, 0, 'rgba(10,10,12,.92)', 'rgba(10,10,12,.35)', 'rgba(10,10,12,0)'), 0, 0, 0, w, h); say('GRIP', 236, 150, 400, 250, '#ffffff', { f: 'cond', slant: 0.14, glow: 0.9 }); say('IS EVERYTHING.', 236, 300, 390, 74, '#ffb01f', { f: 'cond', slant: 0.14 }); fill('#ffb01f', 0.8, 0, 404, w, 108); say('RAVENNA', 250, 460, 420, 100, '#14120f', { f: 'gothic', slant: 0.18, glow: 1 }); say('HIGH PERFORMANCE TIRES', 740, 462, 470, 50, '#14120f', { f: 'gothic', glow: 1 }); },
    (w, h) => { photo(P.palms, w, h, { tint: '#ffc27a' }); fill(fade(0, 0, 0, h, 'rgba(255,120,60,.45)', 'rgba(255,190,90,.1)', 'rgba(10,40,70,.75)'), 0, 0, 0, w, h); say('Somewhere warmer', w / 2, 150, 900, 190, '#ffffff', { f: 'script', drop: 'rgba(60,20,10,.8)' }); disc(880, 318, 92, '#ffd23c', 0.9); say('FROM', 880, 282, 120, 32, '#12305f', { f: 'gothic', glow: 1 }); say('$89', 880, 334, 150, 84, '#12305f', { f: 'gothic', glow: 1 }); say('MERIDIAN TRAVEL', 330, 448, 580, 84, '#ffffff', { f: 'gothic' }); },
  ];
  const TALL = [
    (w, h) => lotto(w, h, true),
    (w, h) => { photo(P.nose, w, h, { tint: '#8fa0c8' }); fill(fade(0, 0, 0, h, 'rgba(6,8,20,.9)', 'rgba(6,8,20,.05)', 'rgba(6,8,20,.1)', 'rgba(6,4,8,.96)'), 0, 0, 0, w, h); say('EVERY ROAD HAS A PRICE', w / 2, 60, 430, 40, '#e8dcc0', { f: 'serif' }); say('MIDNIGHT', w / 2, 748, 470, 160, '#e0281c', { f: 'cond', glow: 0.9 }); say('TOLL', w / 2, 872, 470, 190, '#e0281c', { f: 'cond', glow: 0.9 }); say('IN THEATRES NOVEMBER 18', w / 2, 984, 400, 32, '#ffffff', { f: 'gothic' }); },
    (w, h) => { photo(P.tower, w, h, { grey: 1, glow: 0.5 }); fill(fade(0, 0, 0, h, 'rgba(255,255,255,0)', 'rgba(20,20,24,.85)'), 0, 0, 0, w, h); fill('#d21f1f', 0.8, 46, 60, 210, 250); say('NL', 151, 190, 170, 190, '#ffffff', { f: 'serif' }); say('northline', w / 2, 830, 430, 130, '#ffffff', { f: 'serif', glow: 0.9 }); say('DENIM FOR THE CITY', w / 2, 930, 400, 40, '#ffffff', { f: 'gothic' }); },
    (w, h) => { fill(fade(0, 0, w, h, '#3a2214', '#b07a34', '#2a170c'), 0.45, 0, 0, w, h); watch(w / 2, 420, 176); fill(fade(0, 620, 0, h, 'rgba(20,10,4,0)', 'rgba(20,10,4,.95)'), 0, 0, 620, w, h - 620); say('Be late', w / 2, 800, 430, 120, '#ffe9b8', { f: 'serif' }); say('on purpose.', w / 2, 890, 430, 72, '#ffe9b8', { f: 'serif' }); say('KESTREL', w / 2, 976, 300, 48, '#d9a94a', { f: 'serif' }); },
    (w, h) => { fill(fade(0, 0, 0, h, '#f0b414', '#d2301c', '#2a0606'), 0.7, 0, 0, w, h); rays(w / 2, 430, 24, 'rgba(255,240,150,.25)'); for (const s of [-1, 1]) { const x = w / 2 + s * 118, c = s < 0 ? '#1a4aa8' : '#c0160f'; disc(x, 410, 124, c); shape(c, 0.5, (q) => q.roundRect(x - 64 + s * 46, 470, 128, 180, 26)); disc(x - s * 64, 380, 50, s < 0 ? '#2a62d0' : '#e22a1c'); disc(x - 36, 350, 28, 'rgba(255,255,255,.35)', 0.2); } say('FIGHT', w / 2, 130, 470, 220, '#fff3d0', { f: 'cond', edge: '#2a0606', line: 20 }); say('NIGHT', w / 2, 760, 470, 220, '#fff3d0', { f: 'cond', edge: '#2a0606', line: 20 }); say('CRANE vs. OKAFOR', w / 2, 904, 430, 56, '#ffd23c', { f: 'gothic' }); say('ROCKPORT ARENA · SAT 9 PM', w / 2, 970, 420, 34, '#ffffff', { f: 'gothic' }); },
    (w, h) => { fill(fade(0, 0, w, h, '#06140a', '#1f7a1a', '#030805'), 0.5, 0, 0, w, h); rays(w / 2, 520, 14, 'rgba(170,255,40,.2)', 0.4); shape(fade(146, 0, 366, 0, '#2c2f33', '#dfe4e8', '#17191c'), 0.4, (c) => c.roundRect(146, 250, 220, 520, 30)); fill('#0a0c0a', 0, 146, 316, 220, 390); LOGO.bolt(w / 2, 500, 150, '#a8ff2a'); say('OVERREV', w / 2, 130, 470, 170, '#a8ff2a', { f: 'cond', slant: 0.2, glow: 1, edge: '#020402' }); say('SLEEP IS', w / 2, 846, 420, 100, '#ffffff', { f: 'cond', slant: 0.2 }); say('FOR SUNDAYS', w / 2, 942, 450, 100, '#a8ff2a', { f: 'cond', slant: 0.2 }); },
    (w, h) => { fill('#efe2c4', 0.6, 0, 0, w, h); fill('#4a2412', 0.3, 0, 620, w, 404); disc(w / 2, 420, 210, '#d8632a', 0.6); shape('#fffaf0', 0.8, (c) => { c.moveTo(150, 350); c.lineTo(362, 350); c.lineTo(336, 640); c.lineTo(176, 640); }); fill('#4a2412', 0.2, 142, 326, 228, 32); fill('#7a4020', 0.3, 160, 440, 192, 110); for (const x of [200, 256, 312]) { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 12; g.beginPath(); g.moveTo(x, 300); g.bezierCurveTo(x - 30, 260, x + 30, 220, x, 170); g.stroke(); } say('Blacktop', w / 2, 90, 430, 150, '#4a2412', { f: 'script', glow: 1 }); say('COFFEE FOR', w / 2, 750, 420, 84, '#fff3d6', { f: 'slab' }); say('THE LONG WAY', w / 2, 840, 440, 84, '#fff3d6', { f: 'slab' }); say('DRIVE-THRU · FREIGHT LOOP', w / 2, 950, 420, 36, '#f0a860', { f: 'gothic' }); },
    (w, h) => { photo(P.road, w, h, { tint: '#3aa0c0' }); fill('rgba(10,20,60,.45)', 0, 0, 0, w, h); for (let i = 0; i < 7; i++) poly(i % 2 ? '#ff3a6a' : '#ffd23c', 0.6, [0, 560 + i * 34], [w, 300 + i * 34], [w, 318 + i * 34], [0, 578 + i * 34]); say('THE LATE', w / 2, 130, 460, 170, '#ffffff', { f: 'cond' }); say('SHIFTS', w / 2, 280, 460, 210, '#ffd23c', { f: 'cond' }); say('LIVE AT THE LANTERN', w / 2, 880, 440, 64, '#ffffff', { f: 'gothic' }); say('FRI & SAT · DOORS 8 PM', w / 2, 956, 400, 40, '#ffd23c', { f: 'gothic' }); },
  ];
  const paper = (w, h, n) => { gloss(140, 150, w, h); for (let i = 1; i < n; i++) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect((i * w) / n, 0, 2, h); } grime(w, h, 8); }; // pasted up in strips
  WIDE.forEach((draw, i) => stage(at.wide(i), 1024, 512, (w, h) => { draw(w, h); paper(w, h, 5); }));
  TALL.forEach((draw, i) => stage(at.tall(i), 512, 1024, (w, h) => { draw(w, h); paper(w, h, 3); }));

  // ---------- theatre boards: black letters slotted onto lit glass ----------
  [['MIDNIGHT TOLL', 'NOW SHOWING   2:10  4:45  7:20  9:55'], ['THE LATE SHIFTS', 'LIVE FRI & SAT   DOORS 8 PM   21 AND OVER']].forEach(([a, c], i) => stage(at.marquee(i), 1024, 128, (w, h) => {
    gloss(120, 90, w, h); fill('#fff2d2', 0.5, 0, 0, w, h); for (const y of [4, 44, 84, 122]) { g.fillStyle = 'rgba(60,40,20,.35)'; g.fillRect(0, y, w, 3); }
    say(a, w / 2, 46, 860, 82, i ? '#14110d' : '#b3161a', { f: 'cond', glow: 1 }); say(c, w / 2, 104, 920, 36, '#14110d', { f: 'cond', glow: 1 });
  }));
}
