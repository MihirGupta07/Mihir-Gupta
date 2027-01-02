// What the radio takes from Audius, and the order the stations come in. Run: node scripts/test-nfs-radio.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// tunes.js reads the game's state, which needs a browser: give it a stand-in
const src = readFileSync(new URL('../src/nfs/tunes.js', import.meta.url), 'utf8').replace(/^import .*'\.\/store';$/m, 'let state = { mine: [], settings: {} }; const get = () => state, set = (p) => { state = { ...state, ...(typeof p === "function" ? p(state) : p) }; }, save = () => {}, setSetting = () => {}; export { set };');
const { NET, DIAL, nextStation, songs, shuffle, set } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

const track = (o) => ({ id: 'a', title: ' Song ', user: { name: ' Someone ' }, permalink: '/someone/song', duration: 200, is_streamable: true, ...o });
assert.deepEqual(songs([track()]), [{ id: 'a', title: 'Song', by: 'Someone', link: 'https://audius.co/someone/song', len: 200 }]);
for (const bad of [{ is_streamable: false }, { is_stream_gated: true }, { is_unlisted: true }, { is_delete: true }, { duration: 20 }, { duration: 4400 }]) assert.equal(songs([track(bad)]).length, 0, `${JSON.stringify(bad)} should be left out`);

const round = (from, n) => Array.from({ length: n }, () => (from = nextStation(from)));
assert.ok(!round(3, 20).includes(8), 'an empty My Station should be passed over'); assert.equal(new Set(round(3, 8)).size, 8, 'a station cannot be reached');
set({ mine: [{ id: 'a' }] }); assert.deepEqual(round(3, 9), DIAL); assert.equal(NET.length + 4, DIAL.length);
const deck = Array.from({ length: 50 }, (_, i) => i), cut = shuffle(deck); assert.deepEqual([...cut].sort((a, b) => a - b), deck); assert.notDeepEqual(cut, deck);
console.log(`${DIAL.length - 1} stations, ${NET.length} of them from Audius`);
