// The menus' drawn parts, as SVG path data: blackletter headings, ink and spray tags. Plain functions, so they run in Node too.

// ---------- blackletter ----------
// Letters are written with a broad nib held at 40 degrees, the way the hand itself was: each is a few pen strokes, and the nib gives them their thick and thin.
// Units: x-height 5, baseline 0, y down. [advance, ...strokes]; a stroke is a run of x,y points.
const foot = (x) => `${x - 0.6},-4.7 ${x},-4.1 ${x},-.9 ${x + 0.6},-.3`;
const LETTERS = {
  a: [3.5, '.5,-3.9 1.2,-4.7 2.3,-4 2.3,-.9 2.9,-.3', '2.3,-2.7 .6,-2 .6,-1 1.2,-.3 2.3,-1.2'],
  b: [3.4, '0,-7.5 .5,-7 .5,-.9 1.2,-.3 2.4,-1.1 2.4,-3.9 1.7,-4.7 .5,-3.7'],
  c: [3, '2.3,-3.9 1.6,-4.7 .5,-3.8 .5,-1 1.2,-.3 2.4,-1'],
  d: [3.4, '.7,-7.2 2.5,-5 2.5,-1.1 1.5,-.3 .5,-1 .5,-3.7 1.6,-4.6 2.5,-3.9'],
  e: [3, '.5,-2.1 2.2,-3.2 1.6,-4.7 .5,-3.8 .5,-1 1.2,-.3 2.4,-1'],
  f: [2.5, '2.2,-6.6 1.5,-7.4 .7,-6.5 .7,.2', '-.1,-4.5 1.9,-4.5'],
  g: [3.4, '2.4,-3.9 1.6,-4.7 .5,-3.8 .5,-1.4 1.2,-.7 2.4,-1.6', '2,-4.7 2.5,-4.2 2.5,1.1 1.5,2 .2,1.2'],
  h: [3.4, '0,-7.5 .5,-7 .5,-.9 1.1,-.3', '.5,-3.7 1.7,-4.7 2.4,-3.9 2.4,-.6 1.7,.9'],
  i: [1.9, foot(0.6), '.4,-6.9 .9,-6.4'],
  k: [3.3, '0,-7.5 .5,-7 .5,-.9 1.1,-.3', '.5,-3.3 1.6,-4.7 2.2,-4 .9,-2.6 2.1,-.9 2.7,-.3'],
  l: [1.9, '0,-7.5 .5,-7 .5,-.9 1.1,-.3'],
  m: [5.3, foot(0.6), '.6,-3.8 1.7,-4.7 2.4,-4 2.4,-.9 3,-.3', '2.4,-3.8 3.5,-4.7 4.2,-4 4.2,-.9 4.8,-.3'],
  n: [3.5, foot(0.6), '.6,-3.8 1.7,-4.7 2.4,-4 2.4,-.9 3,-.3'],
  o: [3.3, '.5,-3.8 .5,-1 1.3,-.3 2.4,-1.1 2.4,-3.9 1.6,-4.7 .5,-3.8'],
  p: [3.4, '-.1,-4.8 .5,-4.2 .5,2.3', '.5,-3.7 1.6,-4.7 2.4,-3.9 2.4,-1.1 1.4,-.3 .5,-.9'],
  r: [2.6, foot(0.6), '.6,-3.7 1.6,-4.7 2.2,-4'],
  s: [3, '2.3,-3.9 1.5,-4.7 .5,-3.8 .7,-2.9 2.2,-2.1 2.4,-1.1 1.4,-.3 .2,-1.1'],
  t: [2.5, '.7,-6.1 .7,-.9 1.3,-.3 2.1,-1', '-.1,-4.5 1.9,-4.5'],
  u: [3.6, '0,-4.7 .5,-4.1 .5,-.9 1.1,-.3 2.4,-1.3', '1.9,-4.7 2.4,-4.1 2.4,-.9 3,-.3'],
  v: [3.3, '-.1,-4.8 .5,-4.2 .5,-1 1.3,-.3 2.4,-1.3 2.4,-3.9 1.7,-4.7'],
  w: [5.1, '-.1,-4.8 .5,-4.2 .5,-1 1.3,-.3 2.3,-1.3', '1.8,-4.8 2.3,-4.2 2.3,-1 3.1,-.3 4.2,-1.3 4.2,-3.9 3.5,-4.7'],
  y: [3.5, '0,-4.7 .5,-4.1 .5,-.9 1.1,-.3 2.4,-1.3', '1.9,-4.7 2.4,-4.1 2.4,1 1.5,2 .3,1.2'],
};
LETTERS['é'] = [...LETTERS.e, '1.1,-5.9 2,-7.1'];
const f = (n) => +n.toFixed(2);
/** The area a nib covers along a run of points: a nib is a short straight edge, half of it [x, y] */
function sweep(stroke, [nx, ny], x = 0) {
  const p = stroke.split(' ').map((q) => q.split(',').map(Number)); let d = '';
  for (let i = 1; i < p.length; i++) {
    const [[ax, ay], [bx, by]] = [p[i - 1], p[i]], turn = (bx - ax) * ny - (by - ay) * nx > 0 ? 1 : -1, u = nx * turn, v = ny * turn; // all wound the same way, or overlaps would cut holes
    d += `M${f(x + ax - u)} ${f(ay - v)}L${f(x + bx - u)} ${f(by - v)}L${f(x + bx + u)} ${f(by + v)}L${f(x + ax + u)} ${f(ay + v)}Z`;
  }
  return d;
}
const NIB = [Math.cos(0.7) * 0.72, -Math.sin(0.7) * 0.72];
/** Path data and box for a line of blackletter */
export function gothic(text) {
  let x = 0.8, d = '';
  for (const ch of text.toLowerCase()) {
    if (ch === ' ') { x += 2.2; continue; }
    const g = LETTERS[ch]; if (!g) throw new Error(`no blackletter ${ch}`);
    for (const s of g.slice(1)) d += sweep(s, NIB, x);
    x += g[0];
  }
  return { d, w: f(x + 0.3) };
}

// The driver's tag: "mihir" in a hurry, with a crown over it and a tail under it
export const TAG = ['-4,44 7,2 15,34 30,-4 30,40 25,46', '43,8 37,42 42,46', '57,-6 50,46', '48,26 69,16', '72,-8 64,40 69,48', '84,10 78,40 83,45', '92,46 99,2 117,6 113,20 97,25 122,52 138,40', '-12,62 60,54 132,62 104,70', '34,-12 37,-26 44,-16 50,-30 56,-16 64,-26 64,-12', '82,0 85,-3', '43,-1 46,-4'].map((s) => sweep(s, [2.3, -3.1])).join('');

// ---------- ink ----------
const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** A splash filling about w by h around 0,0: rough blots, spray, and runs down from the underside. spiky throws it outwards */
export function splash(seed, w, h, { blots = 9, spray = 46, runs = 5, spiky = 0.3 } = {}) {
  const r = rnd(seed); let d = '';
  const blot = (x, y, rx, ry, rough) => {
    const n = Math.max(7, Math.round(9 + Math.min(rx, ry) * 0.62)), p = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 1 - rough * r() * r() + (r() > 0.84 ? rough * r() : 0); return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; });
    const mid = (i) => { const a = p[i % n], b = p[(i + 1) % n]; return `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`; }; // rounded off: ink has no corners
    d += `M${mid(0)}${p.map((_, i) => { const q = p[(i + 1) % n]; return `Q${f(q[0])} ${f(q[1])} ${mid(i + 1)}`; }).join('')}Z`;
  };
  for (let i = 0; i < blots; i++) { const t = blots > 1 ? i / (blots - 1) - 0.5 : 0; blot(t * w * 0.74 + (r() - 0.5) * w * 0.06, (r() - 0.5) * h * 0.3, w * (0.13 + r() * 0.07), h * (0.24 + r() * 0.16), spiky); }
  for (let i = 0; i < spray; i++) { const a = r() * Math.PI * 2, k = 0.42 + r() * 0.24, s = h * 0.004 + h * 0.035 * r() ** 4; blot(Math.cos(a) * w * k, Math.sin(a) * h * (k + 0.04), s, s, 0.2); }
  for (let i = 0; i < runs; i++) { const x = (r() - 0.5) * w * 0.7, l = h * (0.3 + r() * 0.34), q = h * 0.008 + h * 0.01 * r(); d += `M${f(x - q * 1.6)} 0L${f(x + q * 1.6)} 0L${f(x + q)} ${f(l)}L${f(x - q)} ${f(l)}Z`; blot(x, l, q * 1.7, q * 2.4, 0.1); }
  return d;
}
