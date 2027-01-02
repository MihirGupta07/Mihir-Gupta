// Music from Audius, an open catalogue that anyone may search and play from, without a key. It is not contacted until a player searches or picks one of its stations.
import { get, set, save, setSetting } from './store';

// lists: public playlists there. They are their owners' and change as they like
export const NET = [
  { name: 'Redline Rock', track: 'Rock and metal', lists: ['79OKv', 'LKZz2'] },
  { name: 'Corner Store FM', track: 'Hip-hop', lists: ['e4WZj'] },
  { name: 'Subframe', track: 'Drum and bass', lists: ['Lx8gx'] },
  { name: 'Neon Mile', track: 'Electronic', lists: ['LWxav'] },
  { name: 'My Station', track: 'Songs you picked', mine: true },
];
const OFF = 3, FIRST = 4, MINE = FIRST + NET.length - 1; // where they are in STATIONS. 3 has always been silence, also in saved games
export const DIAL = [0, 1, 2, ...NET.map((_, i) => FIRST + i), OFF];
export const nextStation = (s) => { const to = DIAL[(DIAL.indexOf(s) + 1) % DIAL.length]; return to === MINE && !get().mine.length ? OFF : to; };

const ask = async (path, q) => { const r = await fetch(`https://api.audius.co/v1${path}?${new URLSearchParams({ ...q, app_name: 'webradio' })}`); if (!r.ok) throw new Error(`Audius: ${r.status}`); return (await r.json()).data ?? []; };
/** What can be played by anyone, and is a song rather than a jingle or an hour of mix */
export const songs = (list) => list.filter((t) => t.is_streamable && !t.is_stream_gated && !t.is_unlisted && !t.is_delete && t.duration > 60 && t.duration < 720)
  .map((t) => ({ id: t.id, title: t.title.trim(), by: t.user.name.trim(), link: `https://audius.co${t.permalink}`, len: t.duration }));
export const search = async (query) => songs(await ask('/tracks/search', { query, limit: 30 }));
export function shuffle(a, random = Math.random) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

let el, queue = [], at = -1, misses = 0, tuned = 0;
/** Into the sound of the game: to is where the radio goes in */
export function plug(ctx, to) {
  el = new Audio(); el.crossOrigin = 'anonymous'; const g = ctx.createGain(); g.gain.value = 0.5; g.connect(to); ctx.createMediaElementSource(el).connect(g); // finished records are louder than the stations made here
  el.onended = () => skip(); el.onplaying = () => { misses = 0; set({ tuning: null }); };
  el.onerror = () => { if (!el.getAttribute('src')) return; if (++misses < 4) skip(); else { quiet(); set({ tuning: 'none' }); } };
  document.addEventListener('visibilitychange', () => (document.hidden ? el.pause() : wake()));
}
const quiet = () => { el.pause(); el.removeAttribute('src'); set({ song: null, tuning: null }); };
/** Plays on, if it should be playing. Some browsers only allow that from a tap or a key, so every one of those asks again */
export function wake() { if (el?.paused && el.getAttribute('src') && !document.hidden) el.play().catch(() => {}); }
/** The next song of this station */
export function skip() {
  if (!queue.length || !el) return;
  at = (at + 1) % queue.length; el.src = `https://api.audius.co/v1/tracks/${queue[at].id}/stream?app_name=webradio`;
  set({ song: queue[at] }); wake();
}
/** To a station of NET, or to anything else for silence */
export async function tune(station) {
  const mine = ++tuned; quiet(); queue = []; at = -1; misses = 0;
  if (!station?.lists && !station?.mine) return;
  set({ tuning: 'on' });
  if (station.mine) queue = get().mine;
  else {
    if (!station.songs) { const all = await Promise.all(station.lists.map((id) => ask(`/playlists/${id}/tracks`).then(songs, () => []))); station.songs = all.flat(); if (!station.songs.length) station.songs = null; }
    if (mine !== tuned) return;
    queue = shuffle(station.songs ?? []);
  }
  if (queue.length) skip(); else set({ tuning: 'none' });
}
/** Plays a song now, and keeps it on My Station */
export function pick(song) {
  set((s) => ({ mine: [song, ...s.mine.filter((t) => t.id !== song.id)].slice(0, 60) })); save();
  if (get().settings.station !== MINE) setSetting('station', MINE); else tune(NET.at(-1));
}
export function drop(id) {
  const playing = get().song?.id === id; set((s) => ({ mine: s.mine.filter((t) => t.id !== id) })); save();
  if (get().settings.station !== MINE) return;
  if (playing) tune(NET.at(-1)); else { queue = get().mine; at = queue.findIndex((t) => t.id === get().song?.id); }
}
