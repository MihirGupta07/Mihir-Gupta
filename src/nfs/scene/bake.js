// Light baked once at load into one top-down map of the city, so distant ground costs a texture read.
// Red: sunlight left after building and tree shadows. Green: light from lamps, shopfronts, entrances, floodlights and tunnel strips. Blue: sky visible beside walls, none in a tunnel.
const SHOPPY = ['walkup', 'block', 'diner', 'gas', 'plaza', 'garage', 'dealer'], GRAND = ['tower', 'deco', 'office', 'hotel'], WORKS = ['shed', 'mill', 'factory', 'storage', 'depot'];
import * as THREE from 'three';
import { solids, trees, lamps, roads, front, kerbGap } from '../city';
import { props } from '../dressing';
import { canvas } from './textures';
import { SUN } from './shading';

export const SPAN = 1900;
const foot = (b, m = 0) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([p, q]) => { const x = p * (b.w / 2 + m), z = q * (b.d / 2 + m); return [b.x + x * c + z * s, b.z - x * s + z * c]; }); };
const fill = (g, pts) => { g.beginPath(); pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x, z)); g.closePath(); g.fill(); };

// What people have paved over. Red: how much. Green: tarmac, where there is none it is concrete. Blue: fallen leaves
export function paveLots(S = 2048) {
  const k = S / SPAN;
  const c = canvas(S, S, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.setTransform(k, 0, 0, k, S / 2, S / 2); g.lineCap = 'butt';
    g.fillStyle = '#f00'; g.fillRect(-256, -236, 512, 474); // the centre has no soil left
    const way = (b, x, wide, col, most = 22) => { let far = 1; while (far < most && kerbGap(...front(b, x, far)) > 0.4) far++; if (far === most) return; g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); g.moveTo(...front(b, x, -2)); g.lineTo(...front(b, x, far + 1)); g.stroke(); }; // from the building to the street
    for (const b of solids) if (b.use) {
      if (b.use === 'house') { const s = (b.seed * 50) % 1 < 0.5 ? -1 : 1; way(b, s * b.w * 0.36, 3, (b.seed * 90) % 1 < 0.4 ? '#ff0' : '#f00'); way(b, -s * b.w * 0.1, 1.5, '#f00'); continue; }
      const works = WORKS.includes(b.use) || b.use === 'tanks'; g.fillStyle = works ? '#ff0' : '#f00'; fill(g, foot(b, works ? 6.5 : 4.5)); way(b, 0, works ? b.w * 0.8 : b.w + 4, g.fillStyle, 30);
    }
    g.globalCompositeOperation = 'lighter'; const drift = canvas(64, 64, (q) => { const r = q.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,255,.62)'); r.addColorStop(0.5, 'rgba(0,0,255,.3)'); r.addColorStop(1, 'rgba(0,0,255,0)'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); });
    for (const t of trees) if (!t.palm && t.kind !== 'pine' && t.kind !== 'fir') { const r = (3 + ((t.seed * 31) % 1) * 2.4) * t.size; g.drawImage(drift, t.x - r + 0.8, t.z - r - 0.6, r * 2, r * 2); } // the wind blows them one way
  });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}
export function bakeGround(S = 2048) {
  const k = S / SPAN, at = (v) => (v + SPAN / 2) * k, dx = -SUN.x / SUN.y, dz = -SUN.z / SUN.y; // how far a metre of height throws its shadow
  const real = solids.filter((b) => b.kind !== 'none' && b.kind !== 'tree');
  // walls block the sky; drawn small and stretched, which is the blur
  const sky = canvas(S / 8, S / 8, (g, w) => { const q = w / SPAN; g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.fillStyle = '#ffff50'; for (const b of real) fill(g, foot(b, 2.5).map(([x, z]) => [(x + SPAN / 2) * q, (z + SPAN / 2) * q])); });
  const pool = canvas(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,255,0,.9)'); r.addColorStop(0.35, 'rgba(0,255,0,.4)'); r.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const c = canvas(S, S, (g) => {
    g.fillStyle = '#f0f'; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#0ff';
    for (const b of real) {
      const parts = b.core > 0 && b.core < b.h ? [[b, b.core], [{ ...b, w: b.w * 0.72, d: b.d * 0.72 }, b.h]] : [[b, b.h + (b.use === 'house' ? 1.4 : 0)]];
      for (const [f, h] of parts) {
        const a = foot(f).map(([x, z]) => [at(x), at(z)]), e = a.map(([x, z]) => [x + dx * h * k, z + dz * h * k]);
        fill(g, a); fill(g, e); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; fill(g, [a[i], a[j], e[j], e[i]]); }
      }
    }
    g.fillStyle = 'rgba(40,255,255,.75)';
    for (const t of trees) { const h = (t.palm ? 7.6 : 5) * t.size, r = (t.palm ? 2.6 : 2.1) * t.size * k; g.beginPath(); g.ellipse(at(t.x + dx * h), at(t.z + dz * h), r * 1.7, r, Math.atan2(dz, dx), 0, 7); g.fill(); }
    g.imageSmoothingQuality = 'high'; g.drawImage(sky, 0, 0, S, S);
    const tubes = roads.flatMap((r) => r.samples.filter((p) => p.tunnel).map((p, i, all) => [r, p, all[i + 1]])).filter(([, p, q]) => q && Math.hypot(q.x - p.x, q.z - p.z) < 20);
    g.strokeStyle = '#ff0'; for (const [r, p, q] of tubes) { g.lineWidth = (r.hw + 1.4) * 2 * k; g.beginPath(); g.moveTo(at(p.x), at(p.z)); g.lineTo(at(q.x), at(q.z)); g.stroke(); }
    g.globalCompositeOperation = 'lighter';
    const shine = (x, z, r, a = 1) => { g.globalAlpha = a; g.drawImage(pool, at(x - r), at(z - r), r * 2 * k, r * 2 * k); g.globalAlpha = 1; };
    tubes.forEach(([r, p], i) => { if (i % 2) for (const s of [-1, 1]) shine(p.x - p.tz * s * (r.hw - 1.5), p.z + p.tx * s * (r.hw - 2.5), 11, 0.7); });
    for (const b of solids) if (b.use) {
      if (SHOPPY.includes(b.use)) { const n = Math.max(1, Math.round(b.w / 6.4)); for (let i = 0; i < n; i++) shine(...front(b, ((i + 0.5) / n - 0.5) * b.w, 1.6), 5, 0.6); }
      else if (GRAND.includes(b.use)) shine(...front(b, 0, 2), 6, 0.8);
      else if (WORKS.includes(b.use)) for (const s of [-1, 1]) shine(...front(b, s * b.w * 0.3, 4), 9, 0.8);
    }
    for (const p of props) if (p.t === 'flood') shine(p.x + Math.sin(p.yaw) * 6, p.z + Math.cos(p.yaw) * 6, 22, 1);
    for (const l of lamps) { const r = 9 * k, x = at(l.x + Math.sin(l.yaw) * 2), z = at(l.z + Math.cos(l.yaw) * 2); g.drawImage(pool, x - r, z - r, r * 2, r * 2); }
  });
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  return t;
}
