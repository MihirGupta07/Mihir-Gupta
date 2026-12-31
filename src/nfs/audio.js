// All sound is synthesised here: engine, tyres, wind, city, UI and an original radio. No samples, no licensed music.
import { rig, get } from './store';

export const STATIONS = [
  { name: 'Overpass 88.1', track: 'Breakbeat', bpm: 132, root: 41.2, // E1
    kick: 'x..x..x...x.....', snare: '....x..x.x..x...', hat: 'x.xxx.xxx.xxx.xx', bass: [0, null, 0, null, null, 3, null, 0, null, null, 0, null, 5, null, 3, null], prog: [0, 0, 3, -2], stab: '..x.......x..x..', drive: 14 },
  { name: 'Foundry FM', track: 'Heavy rotation', bpm: 104, root: 36.7, // D1
    kick: 'x.....x.x.....x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: [0, 0, null, 0, 0, null, 3, 0, null, 0, 0, null, 6, 5, 3, null], prog: [0, 0, 0, -4], stab: 'x...............', drive: 40 },
  { name: 'Late Shift', track: 'Downtempo', bpm: 88, root: 43.7, // F1
    kick: 'x......x..x.....', snare: '....x.......x..x', hat: '..x...x...x...x.', bass: [0, null, null, null, null, null, 0, null, 7, null, null, 5, null, null, 3, null], prog: [0, -4, -2, 3], stab: 'x.........x.....', drive: 3 },
];

let ctx, out, sfx, music, wet, noise, eng, loops, voices, timer, step = 0, nextAt = 0, lastGear = 1, lastHit = 0, sirenAt = 40;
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

export function startAudio() { // must be called from a click or key press
  if (ctx) return ctx.resume();
  try { ctx = new AudioContext(); } catch { return; }
  const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
  out = gain(0.8, comp); sfx = gain(0, out); music = gain(0, out);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate); // tunnel
  for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3; }
  const conv = ctx.createConvolver(); conv.buffer = ir; conv.connect(out);
  const send = gain(0, conv); sfx.connect(send); wet = send.gain;

  const g = gain(0, sfx), lp = filter('lowpass', 500, 0.8, g), sh = shaper(5, lp), a = gain(0.5, sh), b = gain(0.45, sh), s = gain(0.3, sh);
  const o = [osc('sawtooth', 50, a), osc('square', 25, b), osc('sawtooth', 51, s)]; o.forEach((n) => n.start());
  eng = { g: g.gain, lp: lp.frequency, o };
  loops = { tyre: noiseLoop('bandpass', 1300, 5), wind: noiseLoop('lowpass', 500, 0.3), nitro: noiseLoop('highpass', 1800, 0.5), city: noiseLoop('lowpass', 170, 0.4), dirt: noiseLoop('lowpass', 260, 0.7) };
  const sq = gain(0, sfx), so = osc('triangle', 760, sq); so.start(); loops.squeal = { g: sq.gain, f: so.frequency };
  voices = [0, 1, 2].map(() => { // the three nearest traffic vehicles
    const p = new PannerNode(ctx, { distanceModel: 'inverse', refDistance: 5, rolloffFactor: 1.6 }); p.connect(sfx);
    const l = filter('lowpass', 420, 0.5, gain(0.3, p)), v = osc('sawtooth', 70, l); v.start();
    return { p, v };
  });
  timer = setInterval(schedule, 40);
  document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
}

export function updateAudio(dt) {
  if (!ctx || ctx.state !== 'running') return;
  const { mode, settings } = get(), c = rig.car, on = mode === 'driving', sp = Math.hypot(c.vx, c.vz);
  ramp(sfx.gain, settings.sfx * (on ? 1 : mode === 'menu' ? 0.35 : 0.08), 0.12);
  ramp(music.gain, settings.music * (mode === 'driving' || mode === 'menu' ? 0.5 : 0.22), 0.2);
  ramp(wet, rig.tunnel ? 0.55 : 0, 0.15);
  const gas = on ? rig.input.gas : 0, f = 38 + c.rpm * 175;
  eng.o[0].frequency.setTargetAtTime(f, ctx.currentTime, 0.02); eng.o[1].frequency.setTargetAtTime(f / 2, ctx.currentTime, 0.02); eng.o[2].frequency.setTargetAtTime(f * 1.504, ctx.currentTime, 0.02);
  ramp(eng.lp, 260 + c.rpm * (gas ? 2900 : 1100), 0.04); ramp(eng.g, (0.1 + c.rpm * 0.1) * (gas ? 1.25 : 0.75) * (c.shift > 0 ? 0.4 : 1), 0.03);
  const slip = c.grounded && c.paved ? Math.min(1, Math.max(0, c.slip - 0.16) * 2.6) * Math.min(1, sp / 12) : 0, lock = c.grounded && c.braking && sp > 12 ? 0.22 : 0, t = Math.max(slip, lock);
  ramp(loops.tyre.g, t * 0.34); ramp(loops.squeal.g, t * 0.05); loops.squeal.f.setTargetAtTime(640 + sp * 7 + Math.random() * 40, ctx.currentTime, 0.04);
  ramp(loops.wind.g, (sp / 70) ** 2 * 0.4); ramp(loops.wind.f, 300 + sp * 14); ramp(loops.nitro.g, c.boosting ? 0.17 : 0, 0.07);
  ramp(loops.city.g, 0.16); ramp(loops.dirt.g, c.grounded && !c.paved ? Math.min(1, sp / 18) * 0.5 : 0);
  if (c.gear > lastGear && lastGear > 0 && on) burst(2400, 0.09, 0.12, 'bandpass');
  lastGear = c.gear;
  if (c.hit > 2.5 && c.hit > lastHit + 1.5) crash(Math.min(1, c.hit / 22));
  lastHit = c.hit;
  if (c.landed > 11.5 || (c.landed > 3 && !rig.wasLanded)) burst(130, 0.3, 0.2, 'lowpass');
  rig.wasLanded = c.landed > 0;
  const L = ctx.listener;
  if (L.positionX) { L.positionX.value = c.x; L.positionZ.value = c.z; L.forwardX.value = Math.sin(c.yaw); L.forwardZ.value = Math.cos(c.yaw); }
  if (rig.traffic) {
    const near = rig.traffic.map((v) => [v, (v.x - c.x) ** 2 + (v.z - c.z) ** 2]).sort((p, q) => p[1] - q[1]);
    voices.forEach((v, i) => { const n = near[i]?.[0]; if (!n) return; v.p.positionX.value = n.x; v.p.positionZ.value = n.z; v.v.frequency.setTargetAtTime(48 + n.v * 3.4 + i * 5, ctx.currentTime, 0.1); });
  }
  if (on && (sirenAt -= dt) < 0) { sirenAt = 70 + Math.random() * 80; siren(); }
}

function burst(f, vol, len, type, to = sfx, at = ctx.currentTime) {
  const g = gain(0, to), s = ctx.createBufferSource(); s.buffer = noise; s.connect(filter(type, f, 0.8, g));
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0008, at + len); s.start(at, Math.random()); s.stop(at + len);
}
function tone(type, f0, f1, vol, len, to = sfx, at = ctx.currentTime) {
  const g = gain(0, to), o = osc(type, f0, g); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, at + len); o.start(at); o.stop(at + len + 0.02);
}
const crash = (k) => { burst(700, 0.55 * k, 0.28, 'lowpass'); burst(3400, 0.2 * k, 0.4, 'bandpass'); tone('sine', 120, 38, 0.6 * k, 0.22); };
function siren() { const t = ctx.currentTime, g = gain(0, sfx), o = osc('triangle', 600, g); for (let i = 0; i < 6; i++) { o.frequency.setValueAtTime(560, t + i); o.frequency.linearRampToValueAtTime(980, t + i + 0.5); o.frequency.linearRampToValueAtTime(560, t + i + 1); } g.gain.linearRampToValueAtTime(0.022, t + 2); g.gain.linearRampToValueAtTime(0, t + 6); o.start(t); o.stop(t + 6); }
const ui = () => ctx?.state === 'running' && gain(get().settings.sfx * 0.7, out);
export function click() { const u = ui(); if (u) { tone('square', 520, 340, 0.05, 0.05, u); burst(3000, 0.05, 0.03, 'highpass', u); } }
export function confirm() { const u = ui(); if (u) { tone('square', 330, 330, 0.06, 0.08, u); tone('square', 495, 495, 0.06, 0.16, u, ctx.currentTime + 0.07); } }
export function chime() { const u = ui(); if (u) [392, 523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.16, 0.5, u, ctx.currentTime + i * 0.08)); }

function schedule() {
  const { station } = get().settings, S = STATIONS[station];
  if (!S || ctx.state !== 'running') { nextAt = 0; return; }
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
if (import.meta.hot) import.meta.hot.dispose(() => { clearInterval(timer); ctx?.close(); });
