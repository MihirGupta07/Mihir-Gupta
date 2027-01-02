// All sound is made here. Engines, tyres, crashes and exhaust are recordings (sounds.js), with synthesised ones until they have loaded; wind, city, UI and the first three radio stations are synthesised. The other stations: tunes.js.
import { rig, get } from './store';
import { soundscape, train } from './life';
import { FLEET } from './scene/vehicles';
import { WEATHER } from './weather';
import { makeEngine } from './engine';
import { carById } from './garage';
import { ENGINES, EFFECTS } from './sounds';
import { NET, plug, tune, wake } from './tunes';

export const STATIONS = [
  { name: 'Overpass 88.1', track: 'Breakbeat', bpm: 132, root: 41.2, // E1
    kick: 'x..x..x...x.....', snare: '....x..x.x..x...', hat: 'x.xxx.xxx.xxx.xx', bass: [0, null, 0, null, null, 3, null, 0, null, null, 0, null, 5, null, 3, null], prog: [0, 0, 3, -2], stab: '..x.......x..x..', drive: 14 },
  { name: 'Foundry FM', track: 'Heavy rotation', bpm: 104, root: 36.7, // D1
    kick: 'x.....x.x.....x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: [0, 0, null, 0, 0, null, 3, 0, null, 0, 0, null, 6, 5, 3, null], prog: [0, 0, 0, -4], stab: 'x...............', drive: 40 },
  { name: 'Late Shift', track: 'Downtempo', bpm: 88, root: 43.7, // F1
    kick: 'x......x..x.....', snare: '....x.......x..x', hat: '..x...x...x...x.', bass: [0, null, null, null, null, null, 0, null, 7, null, null, 5, null, null, 3, null], prog: [0, -4, -2, 3], stab: 'x.........x.....', drive: 3 },
  null, ...NET,
]; // null: off

let beds, car, hits, tuned = 0, ctx, out, sfx, amb, spots, around, music, wet, noise, eng, loops, voices, timer, step = 0, nextAt = 0, lastGear = 1, lastHit = 0, lastGas = 0, sirenAt = 40, lookAt = 0, hoots = 0;
const ramp = (p, v, t = 0.05) => p.setTargetAtTime(v, ctx.currentTime, t);
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
const osc = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); return o; };
const shaper = (k, to) => { const s = ctx.createWaveShaper(), c = new Float32Array(257); for (let i = 0; i < 257; i++) c[i] = Math.tanh((i / 128 - 1) * k); s.curve = c; s.connect(to); return s; };
function noiseLoop(type, f, q, to = sfx) {
  const g = gain(0, to), fl = filter(type, f, q, g), s = ctx.createBufferSource();
  s.buffer = noise; s.loop = true; s.connect(fl); s.start(0, Math.random());
  return { g: g.gain, f: fl.frequency };
}

// The recordings. A sheet is fetched once; without it the synthesised sounds carry on
const sheets = {};
const sheet = (name) => (sheets[name] ??= fetch(`/nfs/sound/${name}.mp3?v=1`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => ctx.decodeAudioData(b)).catch(() => null));
function bed([[at, len]]) { const g = gain(0, sfx), s = ctx.createBufferSource(); s.buffer = hits; s.loop = true; s.loopStart = at; s.loopEnd = at + len; s.connect(g); s.start(0, at); return { g: g.gain, f: s.playbackRate }; }
/** One of the recorded effects, never quite the same twice. False if there is no recording */
function play(name, vol, rate = 1, at = ctx.currentTime) {
  if (!hits) return false;
  const all = EFFECTS[name], [from, len] = all[Math.floor(Math.random() * all.length)], s = ctx.createBufferSource(); s.buffer = hits; s.playbackRate.value = rate * (0.92 + Math.random() * 0.16);
  s.connect(gain(vol, sfx)); s.start(at, Math.max(0, from - 0.005), len + 0.02); return true;
}

// A point in the world that sounds go into. ref: metres at which it is at full strength
function place(ref, roll, to = amb) {
  const p = new PannerNode(ctx, { distanceModel: 'inverse', refDistance: ref, rolloffFactor: roll }); p.connect(to);
  return { p, in: gain(0, p), at(x, y, z) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } };
}

export function startAudio() { // must be called from a click or key press
  if (ctx) { wake(); return ctx.resume(); }
  try { ctx = new AudioContext(); } catch { return; }
  const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
  out = gain(0.8, comp); sfx = gain(0, out); amb = gain(0, out); music = gain(0, out);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate); // tunnel
  for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3; }
  const conv = ctx.createConvolver(); conv.buffer = ir; conv.connect(out);
  const send = gain(0, conv); sfx.connect(send); amb.connect(send); wet = send.gain;

  plug(ctx, music);
  eng = makeEngine(ctx, noise, sfx);
  sheet('fx').then((b) => { if (b) { hits = b; beds = { squeal: bed(EFFECTS.squeal), gravel: bed(EFFECTS.gravel) }; } });
  loops = { tyre: noiseLoop('bandpass', 1300, 5), wind: noiseLoop('lowpass', 500, 0.3), buffet: noiseLoop('bandpass', 1300, 0.6), roar: noiseLoop('lowpass', 190, 0.8), nitro: noiseLoop('highpass', 1800, 0.5), city: noiseLoop('lowpass', 170, 0.4, amb), breeze: noiseLoop('bandpass', 420, 0.5, amb), static: noiseLoop('bandpass', 2300, 0.4, music), rain: noiseLoop('highpass', 2600, 0.3, amb), tube: noiseLoop('bandpass', 92, 2.5, amb), dirt: noiseLoop('lowpass', 260, 0.7) };
  const sq = gain(0, sfx), so = osc('triangle', 760, sq); so.start(); loops.squeal = { g: sq.gain, f: so.frequency };
  // ---------- things that sound from where they are ----------
  const hum = (f, type, cut, v, to) => osc(type, f, filter('lowpass', cut, 0.5, gain(v, to))).start();
  spots = { highway: place(38, 1.1), works: place(13, 1.3), site: place(14, 1.4), train: place(18, 1.2), crossing: place(9, 1.5), heli: place(46, 1) };
  const hiss = (to, type, f, q, v) => { noiseLoop(type, f, q, to).g.value = v; };
  hiss(spots.highway.in, 'lowpass', 300, 0.3, 0.5); hiss(spots.highway.in, 'bandpass', 900, 0.6, 0.12); // tyres on the Interstate
  hum(55, 'sawtooth', 170, 0.16, spots.works.in); hum(110.6, 'triangle', 300, 0.1, spots.works.in); hiss(spots.works.in, 'bandpass', 480, 0.8, 0.1); // motors and extractor fans
  hiss(spots.train.in, 'lowpass', 190, 0.6, 1); hiss(spots.train.in, 'bandpass', 1100, 0.9, 0.12); hum(41, 'sawtooth', 210, 0.2, spots.train.in);
  const blades = gain(0.5, spots.heli.in), beat = osc('sawtooth', 15.5, gain(0.5, blades.gain)); beat.start(); hiss(blades, 'lowpass', 520, 0.5, 1); hum(92, 'sawtooth', 320, 0.06, spots.heli.in);
  voices = [0, 1, 2].map(() => { // the three nearest traffic vehicles
    const p = place(5, 1.6, sfx), l = filter('lowpass', 420, 0.5, gain(0.3, p.in)), v = osc('sawtooth', 70, l), road = noiseLoop('lowpass', 700, 0.4, p.in); v.start(); p.in.gain.value = 1;
    return { ...p, v, l, road };
  });
  timer = setInterval(schedule, 40);
  document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
}

export function updateAudio(dt) {
  if (!ctx || ctx.state !== 'running') return;
  const { mode, settings, screen } = get(), c = rig.car, on = mode === 'driving', sp = Math.hypot(c.vx, c.vz);
  ramp(sfx.gain, settings.sfx * (on ? 1 : mode === 'menu' ? 0.35 : 0.08), 0.12);
  ramp(music.gain, settings.music * (mode === 'driving' || mode === 'menu' || screen === 'radio' ? 0.5 : 0.22), 0.2);
  if (settings.station !== tuned) { tuned = settings.station; tune(STATIONS[tuned]); }
  ramp(loops.static.g, get().tuning === 'on' ? 0.05 * (0.7 + 0.3 * Math.sin(ctx.currentTime * 7) * Math.sin(ctx.currentTime * 2.3)) : 0, 0.06); // a few seconds pass before a station comes in
  ramp(wet, rig.tunnel ? 0.55 : 0, 0.15);
  const gas = on ? rig.input.gas : 0, q = sp / 70;
  const mine = carById[get().showing ?? settings.car];
  if (mine !== car) { car = mine; eng.voice(mine); sheet(mine.sound).then((b) => { if (car === mine) eng.record(b, b && ENGINES[mine.sound]); }); }
  eng(c.rpm, gas, sp, c.shift > 0, dt, c.spool);
  if (on && lastGas > 0.5 && gas < 0.1 && c.spool > 0.6 && mine.turbo > 0.1) burst(3200, mine.turbo * 0.5, 0.28, 'bandpass'); // the turbos let go of their air
  if (on && lastGas > 0.5 && gas < 0.1 && c.rpm > 0.55) for (let i = 0, at = ctx.currentTime + 0.08; i < 2 + Math.random() * 4; i++) { const v = 0.16 + Math.random() * 0.2; play('pop', v, 1, at) || burst(420 + Math.random() * 500, v, 0.05, 'bandpass', sfx, at); at += 0.05 + Math.random() * 0.13; } // unburnt fuel going off in the exhaust
  lastGas = gas;
  const slip = c.grounded && c.paved ? Math.min(1, Math.max(0, c.slip - 0.16) * 2.6) * Math.min(1, sp / 12) : 0, lock = c.grounded && c.braking && sp > 12 ? 0.22 : 0, t = Math.max(slip, lock);
  ramp(loops.tyre.g, t * (beds ? 0.06 : 0.34)); ramp(loops.squeal.g, beds ? 0 : t * 0.05); if (beds) { ramp(beds.squeal.g, t * 0.5); ramp(beds.squeal.f, 0.84 + Math.min(1, sp / 60) * 0.3 + t * 0.06, 0.08); } loops.squeal.f.setTargetAtTime(640 + sp * 7 + Math.random() * 40, ctx.currentTime, 0.04);
  ramp(loops.wind.g, q ** 2 * 0.5); ramp(loops.wind.f, 300 + sp * 14); ramp(loops.buffet.g, q ** 3 * 0.2 * (0.75 + 0.25 * Math.sin(ctx.currentTime * 9) * Math.sin(ctx.currentTime * 5.3)), 0.08); ramp(loops.buffet.f, 700 + sp * 16);
  ramp(loops.roar.g, c.grounded && c.paved ? Math.min(1, sp / 50) * 0.4 : 0); ramp(loops.roar.f, 120 + sp * 3.2); ramp(loops.nitro.g, c.boosting ? 0.17 : 0, 0.07);
  const dirt = c.grounded && !c.paved ? Math.min(1, sp / 18) : 0; ramp(loops.dirt.g, dirt * (beds ? 0.25 : 0.5)); if (beds) { ramp(beds.gravel.g, dirt * 0.5); ramp(beds.gravel.f, 0.7 + Math.min(1, sp / 40) * 0.7, 0.1); }
  if (c.gear > lastGear && lastGear > 0 && on) { burst(2400, 0.09, 0.1, 'bandpass'); if (c.rpm > 0.6) burst(380, 0.34, 0.09, 'bandpass'); }
  lastGear = c.gear;
  if (c.hit > 2.5 && c.hit > lastHit + 1.5) crash(Math.min(1, c.hit / 22));
  lastHit = c.hit;
  if (c.landed > 11.5 || (c.landed > 3 && !rig.wasLanded)) burst(130, 0.3, 0.2, 'lowpass');
  rig.wasLanded = c.landed > 0;
  const L = ctx.listener;
  if (L.positionX) { L.positionX.value = c.x; L.positionY.value = c.y; L.positionZ.value = c.z; L.forwardX.value = Math.sin(c.yaw); L.forwardZ.value = Math.cos(c.yaw); }
  if (rig.traffic) {
    const near = rig.traffic.map((v) => [v, (v.x - c.x) ** 2 + (v.z - c.z) ** 2]).sort((p, q) => p[1] - q[1]), now = ctx.currentTime;
    voices.forEach((v, i) => {
      const [n, d2] = near[i] ?? []; if (!n) return;
      const big = FLEET[n.kind].mass > 2.5, d = Math.sqrt(d2) || 1, away = ((Math.sin(n.yaw) * n.v - c.vx) * (n.x - c.x) + (Math.cos(n.yaw) * n.v - c.vz) * (n.z - c.z)) / d; // how fast the gap opens
      v.at(n.x, n.y, n.z); v.v.frequency.setTargetAtTime(((big ? 30 : 48) + n.v * (big ? 2 : 3.4) + i * 4) * (1 - Math.max(-60, Math.min(60, away)) / 340), now, 0.1);
      ramp(v.l.frequency, big ? 300 : 420, 0.3); ramp(v.road.g, Math.min(0.5, n.v * 0.022), 0.15);
    });
    for (const v of rig.traffic) if (v.honk) { v.honk = false; if (on && Math.hypot(v.x - c.x, v.z - c.z) < 90) horn(v); }
  }
  surroundings(dt, c, on, mode, settings);
}
// Beds that come from everywhere, points that come from somewhere, and the odd noise from either
function surroundings(dt, c, on, mode, settings) {
  ramp(amb.gain, settings.city * (on ? 1 : mode === 'menu' ? 0.6 : 0.12), 0.2);
  if ((lookAt -= dt) < 0 || !around) { lookAt = 0.25; around = soundscape(c, rig.tunnel); }
  const a = around, t = ctx.currentTime, life = settings.life, wet = (WEATHER[settings.weather] ?? WEATHER.sun).rain, { highway, works, site, crossing, train: loco, heli: chopper } = a;
  ramp(loops.city.g, 0.3 * a.city, 0.4); ramp(loops.breeze.g, 0.09 * a.wind * (1 + 0.6 * Math.sin(t * 0.37) + 0.35 * Math.sin(t * 1.13)), 0.5); ramp(loops.breeze.f, 380 + 130 * Math.sin(t * 0.29), 0.6);
  ramp(loops.rain.g, 0.05 * wet * a.open, 0.4); ramp(loops.tube.g, 0.75 * a.tunnel, 0.3);
  for (const [k, q, v] of [['highway', highway, 0.75 * a.open], ['works', works, 0.8 * a.open], ['site', site, a.open], ['crossing', crossing, life ? 1 : 0], ['train', loco, life ? (0.12 + train.v / 15) * a.open : 0], ['heli', chopper, life && chopper ? a.open : 0]]) { if (q) spots[k].at(q.x, q.y ?? c.y, q.z); ramp(spots[k].in.gain, q ? v : 0, 0.25); }
  if (!on) return;
  if (life && train.hoots !== hoots) { hoots = train.hoots; [0, 1.1, 2.2].forEach((d, i) => [311, 370, 440].forEach((f) => tone('sawtooth', f, f * 0.985, 0.13, i === 2 ? 1.9 : 0.8, spots.train.in, t + d))); } // the driver sounds the horn
  const chance = (every) => Math.random() < dt / every;
  if (life && crossing && Math.floor(t * 2.2) !== Math.floor((t - dt) * 2.2)) tone('triangle', 1040, 1010, 0.4, 0.32, spots.crossing.in); // the bell
  if (chance(5)) { const f = 300 + Math.random() * 500; tone('triangle', f, f * 0.96, 0.3, 0.5, spots.works.in); burst(1500, 0.25, 0.12, 'bandpass', spots.works.in); } // something dropped in a yard
  if (chance(3)) for (let i = 0, n = 1 + Math.random() * 4; i < n; i++) { tone('square', 820, 790, 0.09, 0.07, spots.site.in, t + i * 0.34); burst(2200, 0.3, 0.05, 'bandpass', spots.site.in, t + i * 0.34); } // hammering
  if (chance(16)) for (let i = 0; i < 6; i++) tone('square', 1180, 1180, 0.06, 0.28, spots.site.in, t + i * 0.7); // something reversing
  if ((sirenAt -= dt) < 0) { sirenAt = 70 + Math.random() * 80; siren(c); }
}
function horn(v) { const q = place(9, 1.5, sfx), big = FLEET[v.kind].mass > 2.5, t = ctx.currentTime; q.in.gain.value = 1; q.at(v.x, v.y, v.z); for (const [at, len] of Math.random() < 0.5 ? [[0, 0.5]] : [[0, 0.16], [0.26, 0.4]]) for (const f of big ? [185, 233] : [392, 494]) tone('sawtooth', f, f, 0.1, len, q.in, t + at); setTimeout(() => q.p.disconnect(), 1500); }

function burst(f, vol, len, type, to = sfx, at = ctx.currentTime) {
  const g = gain(0, to), s = ctx.createBufferSource(); s.buffer = noise; s.connect(filter(type, f, 0.8, g));
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0008, at + len); s.start(at, Math.random()); s.stop(at + len);
}
function tone(type, f0, f1, vol, len, to = sfx, at = ctx.currentTime) {
  const g = gain(0, to), o = osc(type, f0, g); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, at + len); o.start(at); o.stop(at + len + 0.02);
}
// Something goes by: air pushed aside on that side of the car. size 0..1.7, side -1 left, 1 right, 0 all round
export function whoosh(size, side, sp) {
  if (ctx?.state !== 'running' || size < 0.08) return;
  const t = ctx.currentTime, len = 0.14 + 0.16 * Math.min(1.5, size), pan = new StereoPannerNode(ctx, { pan: side * 0.8 }), g = gain(0, pan), f = filter('bandpass', 500 + sp * 16, 0.9, g), s = ctx.createBufferSource(); pan.connect(sfx);
  f.frequency.setValueAtTime(500 + sp * 16, t); f.frequency.exponentialRampToValueAtTime(260, t + len); s.buffer = noise; s.connect(f);
  g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(Math.min(0.9, size * (sp / 60) ** 1.3 * 0.75), t + len * 0.3); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.start(t, Math.random()); s.stop(t + len); s.onended = () => pan.disconnect();
}
export function missed(chain) { const u = ui(); if (u) { const f = 440 * 2 ** (Math.min(chain - 1, 7) / 12); tone('triangle', f * 1.5, f * 1.5, 0.14, 0.12, u); tone('triangle', f * 2, f * 2, 0.14, 0.3, u, ctx.currentTime + 0.07); } }
const crash = (k) => { if (!play(k > 0.45 ? 'crash' : 'knock', 0.25 + 0.75 * k)) { burst(700, 0.55 * k, 0.28, 'lowpass'); burst(3400, 0.2 * k, 0.4, 'bandpass'); } tone('sine', 120, 38, 0.6 * k, 0.22); };
function siren(c) { // a few streets away, going somewhere else
  const t = ctx.currentTime, q = place(70, 1), a = Math.random() * 6.28, b = a + (Math.random() < 0.5 ? 1.2 : -1.2), P = (k, r) => [c.x + Math.sin(k) * r, c.z + Math.cos(k) * r], [x0, z0] = P(a, 210), [x1, z1] = P(b, 330), o = osc('triangle', 600, filter('lowpass', 1500, 0.4, q.in));
  q.at(x0, c.y, z0); q.p.positionX.linearRampToValueAtTime(x1, t + 11); q.p.positionZ.linearRampToValueAtTime(z1, t + 11);
  for (let i = 0; i < 11; i++) { o.frequency.setValueAtTime(560, t + i); o.frequency.linearRampToValueAtTime(980, t + i + 0.5); o.frequency.linearRampToValueAtTime(560, t + i + 1); }
  q.in.gain.linearRampToValueAtTime(0.13, t + 2); q.in.gain.setValueAtTime(0.13, t + 8); q.in.gain.linearRampToValueAtTime(0, t + 11); o.start(t); o.stop(t + 11); o.onended = () => q.p.disconnect();
}
const ui = () => ctx?.state === 'running' && gain(get().settings.sfx * 0.7, out);
export function click() { const u = ui(); if (u) { tone('square', 520, 340, 0.05, 0.05, u); burst(3000, 0.05, 0.03, 'highpass', u); } }
export function swing() { const u = ui(); if (u) { const t = ctx.currentTime; [[420, 0.1, 0], [900, 0.17, 0.06], [1500, 0.13, 0.13], [700, 0.08, 0.2]].forEach(([f, v, d]) => burst(f, v, 0.24, 'bandpass', u, t + d)); tone('sine', 95, 42, 0.2, 0.3, u, t + 0.16); } } // the menu camera on the move
export function confirm() { const u = ui(); if (u) { tone('square', 330, 330, 0.06, 0.08, u); tone('square', 495, 495, 0.06, 0.16, u, ctx.currentTime + 0.07); } }
export function chime() { const u = ui(); if (u) [392, 523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.16, 0.5, u, ctx.currentTime + i * 0.08)); }

function schedule() {
  const { station } = get().settings, S = STATIONS[station];
  if (!S?.bpm || ctx.state !== 'running') { nextAt = 0; return; }
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.06;
  while (nextAt < ctx.currentTime + 0.14) {
    const i = step % 16, bar = Math.floor(step / 16), at = nextAt, sec = 60 / S.bpm / 4, semi = (n) => 2 ** (n / 12), p = S.prog[Math.floor(bar / 2) % 4], quiet = bar % 16 < 2, fill = bar % 8 === 7 && i > 11;
    if (S.kick[i] === 'x' && !quiet) tone('sine', 150, 42, 0.75, 0.2, music, at);
    if ((S.snare[i] === 'x' && !quiet) || fill) { burst(1900, 0.3, 0.13, 'bandpass', music, at); tone('triangle', 210, 130, 0.25, 0.09, music, at); }
    if (S.hat[i] === 'x') burst(8000, i % 4 ? 0.07 : 0.12, 0.045, 'highpass', music, at);
    if (S.bass[i] !== null) voice(S.root * semi(S.bass[i] + p), S.drive, 0.24, sec * 1.7, 300 + (S.drive > 20 ? 1500 : 500) + Math.sin(bar) * 200, at);
    if (S.stab[i] === 'x' && bar % 8 > 3) for (const n of [12, 15, 19, 22]) voice(S.root * 2 * semi(n + p), 1.5, 0.045, sec * (S.bpm < 95 ? 7 : 2.4), 1700, at);
    if (bar % 16 > 7 && i % 4 === 2) voice(S.root * 8 * semi([0, 3, 7, 10, 12][(bar * 3 + i) % 5] + p), 2, 0.05, sec * 3, 2300, at);
    nextAt += sec * (S.bpm < 95 ? (i % 2 ? 0.86 : 1.14) : 1); step++;
  }
}
function voice(f, drive, vol, len, cut, at) {
  const g = gain(0, music), l = filter('lowpass', cut, 3, g), s = shaper(drive, l), a = gain(0.6, s), o = [osc('sawtooth', f, a), osc('square', f * 1.004, a)];
  l.frequency.setValueAtTime(cut * 2, at); l.frequency.exponentialRampToValueAtTime(cut * 0.5, at + len);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, at + len);
  o.forEach((n) => { n.start(at); n.stop(at + len + 0.02); });
}
if (import.meta.hot) import.meta.hot.dispose(() => { clearInterval(timer); tune(); ctx?.close(); });
