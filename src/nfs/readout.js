// What the instruments show, worked out from the car. No drawing in here, so it runs in Node.
import { MISS } from './rush.js';

export const DIAL = { from: 158, to: 382, max: 10, red: 0.86 }; // degrees clockwise from three o'clock; the needle is upright at 5
export const angle = (rpm) => DIAL.from + Math.min(1, Math.max(0, rpm)) * (DIAL.to - DIAL.from);

// seven-segment digits, one bit a segment: top, top right, bottom right, bottom, bottom left, top left, middle
const SEG = { 0: 63, 1: 6, 2: 91, 3: 79, 4: 102, 5: 109, 6: 125, 7: 7, 8: 127, 9: 111, R: 80, N: 84, ' ': 0 };
export const segments = (text, width) => [...String(text).padStart(width).slice(-width)].map((ch) => SEG[ch] ?? 0);

export function readout(car, input, rush) {
  const speed = Math.round(Math.hypot(car.vx, car.vz) * 3.6), chain = rush?.chain ?? 0;
  return {
    speed: segments(speed, 3),
    gear: segments(car.gear === 0 ? 'R' : speed < 1 && !input.gas ? 'N' : car.gear, 1)[0],
    needle: angle(car.rpm), shift: car.gear > 0 && car.gear < car.spec.gears.length && car.rpm > DIAL.red,
    nitro: car.nitro, bottle: car.boosting ? 'on' : car.nitro < 0.04 ? 'empty' : 'ready',
    run: chain ? Math.max(0, 1 - rush.since / MISS.chain) : 0, // how long there is to chain another near miss
  };
}
