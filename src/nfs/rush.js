// What rushes past the car: near misses with traffic, which earn nitrous, and the posts, trees and bridges whose air you hear.
// Plain data, so it runs in Node. Game.jsx acts on the events.
import { trees, lamps } from './city.js';
import { structures } from './structures.js';

export const MISS = { gap: 1.2, speed: 22, closing: 12, wait: 0.35, chain: 4 }; // metres between the two cars, m/s, m/s, seconds untouched before it counts, seconds a run lasts
const CELL = 24, posts = new Map(), key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
const put = (p) => { const k = key(p.x, p.z); if (!posts.has(k)) posts.set(k, []); posts.get(k).push(p); };
for (const l of lamps) put({ x: l.x, z: l.z, y: l.y, reach: 6, size: 0.6 });
for (const t of trees) put({ x: t.x, z: t.z, y: t.y, reach: 6.5, size: 0.8 });
for (const s of structures) if (s.half) put({ x: s.x, z: s.z, y: s.y, reach: s.half, size: 1.7, over: true });

export const makeRush = () => ({ x: null, z: null, chain: 0, since: 9, open: [] });
/** Call once a frame. Returns what happened: { miss, oncoming, chain, nitro } or { whoosh: 0..1.7, side: -1 left, 1 right, 0 overhead } */
export function stepRush(r, c, traffic, dt) {
  const out = [], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), speed = Math.hypot(c.vx, c.vz);
  const px = r.x ?? c.x, pz = r.z ?? c.z, step = Math.hypot(c.x - px, c.z - pz); r.x = c.x; r.z = c.z; r.since += dt;
  if (step > 12) { r.open.length = 0; for (const v of traffic ?? []) v.ahead = null; return out; } // fast travel
  if (c.hit > 3) r.chain = 0;
  if (r.since > MISS.chain) r.chain = 0;

  for (const v of traffic ?? []) {
    const dx = v.x - c.x, dz = v.z - c.z, was = v.ahead;
    if (Math.abs(dx) + Math.abs(dz) > 40 || Math.abs(v.y - c.y) > 2) { v.ahead = null; continue; }
    v.ahead = dx * sn + dz * cs;
    if (!(was > 0 && v.ahead <= 0) || speed < 8) continue; // it has just gone by
    const side = -dx * cs + dz * sn, turn = v.yaw - c.yaw, gap = Math.abs(side) - 0.95 - (Math.abs(Math.cos(turn)) * v.W + Math.abs(Math.sin(turn)) * v.L) / 2, closing = (was - v.ahead) / dt;
    if (gap < 6) out.push({ whoosh: Math.min(1.5, (v.L / 4.5) * (1 - gap / 7) * Math.min(1, closing / 40)), side: Math.sign(side) });
    if (gap < MISS.gap && c.vf > MISS.speed && closing > MISS.closing && !(v.knock > 0)) r.open.push({ v, t: 0, oncoming: Math.cos(turn) < -0.5 });
  }
  r.open = r.open.filter((m) => {
    if (c.hit > 1 || m.v.knock > 0) return false; // touched it, or something else
    if ((m.t += dt) < MISS.wait) return true;
    r.chain++; r.since = 0;
    out.push({ miss: true, oncoming: m.oncoming, chain: r.chain, nitro: Math.min(0.3, 0.1 + (m.oncoming ? 0.05 : 0) + (r.chain - 1) * 0.03) });
    return false;
  });

  if (speed > 14) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of posts.get(key(c.x + i * CELL, c.z + j * CELL)) ?? []) {
    const now = (p.x - c.x) * sn + (p.z - c.z) * cs; if (now > 0 || (p.x - px) * sn + (p.z - pz) * cs <= 0 || Math.abs(p.y - c.y) > 3) continue;
    const side = -(p.x - c.x) * cs + (p.z - c.z) * sn, d = Math.abs(side);
    if (d < p.reach) out.push({ whoosh: p.size * (p.over ? 1 : 1 - d / (p.reach + 1)), side: p.over ? 0 : Math.sign(side) });
  }
  return out;
}
