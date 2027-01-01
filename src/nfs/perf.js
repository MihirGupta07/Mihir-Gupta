// Sums behind the performance panel. No page and no drawing in here, so it runs in Node.
export const SPAN = 120; // frames looked back on, two seconds at full speed
export const SMOOTH = 1000 / 60, SLOW = 1000 / 30; // ms a frame
export const makePerf = () => ({ frames: new Float32Array(SPAN), n: -10, cpu: 0, gpu: null, calls: 0, tris: 0 });
export const ease = (was, now) => (was ? was + (now - was) * 0.08 : now);

/** One more frame. A gap of a second is a hidden tab, not a slow game. The first ten, where n is below nothing, are still loading and do not count */
export function addFrame(p, ms) { if (ms > 0 && ms < 1000 && p.n++ >= 0) p.frames[(p.n - 1) % SPAN] = ms; }

/** What is holding it back. Time is only missing from the game if the processor or the graphics card is busy for most of a 60th of a second */
export function verdict(ms, cpu, gpu) {
  if (ms < SMOOTH * 1.12) return 'Smooth';
  if (gpu > SMOOTH * 0.85 && cpu < gpu * 1.3) return 'Graphics limit'; // a full card keeps the processor waiting, so the two read much the same
  if (cpu > (gpu === null ? Math.min(SMOOTH * 1.05, ms * 0.8) : SMOOTH * 0.85)) return 'Processor limit'; // with the card's time unknown, some of this may be waiting for it, so ask for more
  return gpu === null ? 'Graphics or cap' : 'Frame cap'; // gpu null: this browser does not tell. A cap: the screen, or a phone saving power
}
export function summary(p) {
  const n = Math.min(p.n, SPAN); if (n <= 0) return null;
  let sum = 0, worst = 0; for (let i = 0; i < n; i++) { sum += p.frames[i]; worst = Math.max(worst, p.frames[i]); }
  return { fps: Math.round((1000 * n) / sum), worst, says: verdict(sum / n, p.cpu, p.gpu) };
}
