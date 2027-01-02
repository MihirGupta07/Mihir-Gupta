// Every menu heading can be written, and its strokes never cut holes in each other. Run: node scripts/test-nfs-menus.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gothic, splash, TAG } from '../src/nfs/ui/lettering.js';

const src = ['Menus', 'Dossiers', 'WorldMap', 'Radio'].map((f) => readFileSync(new URL(`../src/nfs/ui/${f}.jsx`, import.meta.url), 'utf8')).join('\n');
const pages = [...src.match(/const PAGE = \{([^}]+)\}/)[1].matchAll(/(\w+): '([^']+)'/g)], views = [...src.match(/const VIEWS = \{([^}]+)\}/)[1].matchAll(/(\w+):/g)].map((m) => m[1]);
assert.deepEqual(pages.map((m) => m[1]).sort(), views.sort(), 'a page has no heading');
const names = [...pages.map((m) => m[2]), ...[...src.matchAll(/<Dock title="([^"]+)"|<Gothic>([^<{]+)</g)].map((m) => m[1] ?? m[2])];
assert.ok(names.length >= 14, `only ${names.length} headings found`);

// twice the signed area of each closed piece; with one sign throughout, overlapping pieces add up
const turns = (d) => d.split('Z').filter(Boolean).map((p) => { const q = [...p.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]); return q.reduce((s, [x, y], i) => { const [u, v] = q[(i + 1) % q.length]; return s + x * v - u * y; }, 0); });
for (const [name, d] of [...names.map((n) => [n, gothic(n).d]), ['tag', TAG], ['splash', splash(5, 400, 200)]]) { assert.ok(!/NaN/.test(d), name); const t = turns(d).filter((a) => Math.abs(a) > 0.05), up = t.filter((a) => a > 0).length; assert.ok(up === 0 || up === t.length, `${name} has pieces wound both ways`); }
console.log(`${names.length} headings written: ${names.join(', ')}`);
