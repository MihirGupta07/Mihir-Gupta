// The car's engine, synthesised as a sum of its firing orders, with intake roar and the whine of straight-cut gears.
// Takes its audio context as an argument, so it can be rendered offline and measured.

// One engine cycle is two turns of the crank. In a V8 eight cylinders fire in it, so every 8th harmonic is loud, every 4th (one bank) less so, and the rest is roughness. n: how many cylinders
function wave(ac, fall, rough, n = 8) {
  const N = 97, re = new Float32Array(N), im = new Float32Array(N); let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 1; k < N; k++) { const a = (k % n === 0 ? 1 : k % (n / 2) === 0 ? 0.5 : rough * (0.4 + r())) / (1 + k / 8) ** fall, p = k % (n / 2) ? r() * 6.283 : 0; re[k] = a * Math.sin(p); im[k] = a * Math.cos(p); }
  return ac.createPeriodicWave(re, im);
}
export function makeEngine(ac, noise, to) {
  const gain = (v, out) => { const g = ac.createGain(); g.gain.value = v; g.connect(out); return g; };
  const filter = (type, f, q, out, db = 0) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = db; n.connect(out); return n; };
  const osc = (w, out, type) => { const o = ac.createOscillator(); if (w) o.setPeriodicWave(w); else o.type = type; o.connect(out); o.start(); return o; };
  const out = gain(0, to), low = filter('lowpass', 800, 0.7, out), pipe = filter('peaking', 210, 1, low, 7), throat = filter('peaking', 820, 1.1, pipe, 5), scream = filter('peaking', 2300, 1.4, throat, 0);
  const shape = ac.createWaveShaper(), curve = new Float32Array(513); for (let i = 0; i < 513; i++) curve[i] = Math.tanh((i / 256 - 1) * 2.6); shape.curve = curve; shape.connect(scream);
  const load = gain(0, shape), coast = gain(0, scream), hard = wave(ac, 0.75, 0.16), soft = wave(ac, 1.7, 0.3);
  const A = osc(hard, load), B = osc(hard, load), C = osc(soft, coast); B.detune.value = 7;
  // intake: noise let through in gulps, one for each cylinder
  const suck = gain(0, scream), gulp = gain(0.5, suck), air = filter('bandpass', 900, 0.7, gulp), src = ac.createBufferSource(); src.buffer = noise; src.loop = true; src.connect(air); src.start();
  const beat = osc(null, gain(0.5, gulp.gain), 'sine');
  const body = gain(0, out), deep = osc(null, body, 'triangle'); // the weight underneath: one bank firing
  const gears = gain(0, out), cog = osc(null, gears, 'triangle'), cog2 = osc(null, gain(0.4, gears), 'sine');
  let pull = 0, cyl = 8, red = 8200, now;
  /** rpm 0..1, gas 0..1, speed in m/s, cut: between gears */
  const set = function (rpm, gas, speed, cut, dt = 0.016, t = ac.currentTime) {
    const go = (p, v, k = 0.03) => p.setTargetAtTime(v, t, k);
    pull += ((cut ? 0 : gas) - pull) * (1 - Math.exp(-14 * dt));
    const f = (900 + rpm * (red - 900)) / 120 * (1 + (Math.random() - 0.5) * 0.006); // turns a minute to cycles a second
    for (const o of [A, B, C]) go(o.frequency, f, 0.02);
    go(deep.frequency, (f * cyl) / 2, 0.02); go(body.gain, 0.3 + pull * 0.5);
    go(beat.frequency, f * cyl, 0.02); go(air.frequency, 500 + rpm * 1500);
    go(load.gain, 0.1 + pull * 0.75); go(coast.gain, 0.95 * (1 - pull) + 0.12); go(suck.gain, pull * (0.05 + rpm * 0.22));
    go(low.frequency, 500 + rpm * 1500 + pull * (900 + rpm * 4200), 0.04); go(scream.gain, rpm * rpm * 6 * (0.3 + 0.7 * pull), 0.05); go(throat.frequency, 620 + rpm * 520, 0.05);
    go(out.gain, (0.12 + rpm * 0.045) * (0.85 + 0.2 * pull) * (cut ? 0.55 : 1), 0.025);
    go(cog.frequency, 120 + speed * 21, 0.03); go(cog2.frequency, (120 + speed * 21) * 2.01, 0.03); go(gears.gain, Math.min(1, speed / 30) * (0.05 + 0.09 * pull), 0.05);
  };
  /** Another engine: a car from garage.js */
  set.voice = (car) => { if (car === now) return; now = car; ({ cyl, red } = car); const w = wave(ac, 0.75, car.rough, cyl); A.setPeriodicWave(w); B.setPeriodicWave(w); C.setPeriodicWave(wave(ac, 1.7, car.rough + 0.14, cyl)); };
  return set;
}
