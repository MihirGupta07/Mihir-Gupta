// Light baked once at load into one top-down map of the city, so distant ground costs a texture read.
// Red: sunlight left after building and tree shadows. Green: pools under street lamps. Blue: sky visible beside walls.
import * as THREE from 'three';
import { solids, trees, lamps } from '../city';
import { canvas } from './textures';
import { SUN } from './shading';

export const SPAN = 1900;
export function bakeGround(S = 2048) {
  const k = S / SPAN, at = (v) => (v + SPAN / 2) * k, dx = -SUN.x / SUN.y, dz = -SUN.z / SUN.y; // how far a metre of height throws its shadow
  const foot = (b, m = 0) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([p, q]) => { const x = p * (b.w / 2 + m), z = q * (b.d / 2 + m); return [b.x + x * c + z * s, b.z - x * s + z * c]; }); };
  const fill = (g, pts) => { g.beginPath(); pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x, z)); g.closePath(); g.fill(); };
  const real = solids.filter((b) => b.kind !== 'none' && b.kind !== 'tree');
  // walls block the sky; drawn small and stretched, which is the blur
  const sky = canvas(S / 8, S / 8, (g, w) => { const q = w / SPAN; g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(255,255,0,.85)'; for (const b of real) fill(g, foot(b, 2.5).map(([x, z]) => [(x + SPAN / 2) * q, (z + SPAN / 2) * q])); });
  const pool = canvas(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,255,0,.9)'); r.addColorStop(0.35, 'rgba(0,255,0,.4)'); r.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const c = canvas(S, S, (g) => {
    g.fillStyle = '#f0f'; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#0ff';
    for (const b of real) {
      const parts = b.h > 52 && b.kind !== 'place' && b.kind !== 'stack' ? [[b, b.h * (0.45 + b.seed * 0.25)], [{ ...b, w: b.w * 0.72, d: b.d * 0.72 }, b.h]] : [[b, b.h + (b.kind === 'house' ? 1.4 : 0)]];
      for (const [f, h] of parts) {
        const a = foot(f).map(([x, z]) => [at(x), at(z)]), e = a.map(([x, z]) => [x + dx * h * k, z + dz * h * k]);
        fill(g, a); fill(g, e); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; fill(g, [a[i], a[j], e[j], e[i]]); }
      }
    }
    g.fillStyle = 'rgba(40,255,255,.75)';
    for (const t of trees) { const h = (t.palm ? 7.6 : 5) * t.size, r = (t.palm ? 2.6 : 2.1) * t.size * k; g.beginPath(); g.ellipse(at(t.x + dx * h), at(t.z + dz * h), r * 1.7, r, Math.atan2(dz, dx), 0, 7); g.fill(); }
    g.imageSmoothingQuality = 'high'; g.drawImage(sky, 0, 0, S, S);
    g.globalCompositeOperation = 'lighter';
    for (const l of lamps) { const r = 9 * k, x = at(l.x + Math.sin(l.yaw) * 2), z = at(l.z + Math.cos(l.yaw) * 2); g.drawImage(pool, x - r, z - r, r * 2, r * 2); }
  });
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  return t;
}
