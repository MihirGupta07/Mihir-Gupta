// Phones: what kind of device this is, and the sums behind the two ways to steer. Nothing here needs a page, so Node can test it.
const is = (q) => typeof window !== 'undefined' && window.matchMedia(q).matches;
export const isTouch = is('(pointer: coarse)'); // a finger is the main pointer; a laptop with a touch screen is not one of these
export const canFill = isTouch && !!document.documentElement.requestFullscreen; // iPhones have no full screen for web pages
export const installed = is('(display-mode: standalone)') || is('(display-mode: fullscreen)') || (isTouch && !!navigator.standalone);

// Held upright, the whole game is turned a quarter clockwise by nfs.css, so "across the game" is down the glass
export const sideways = () => isTouch && is('(orientation: portrait)');
export const gameX = (e) => (sideways() ? e.clientY : e.clientX);
export const gameY = (e) => (sideways() ? -e.clientX : e.clientY);
export const gameSpan = (el) => { const b = el.getBoundingClientRect(); return sideways() ? [b.top, b.height] : [b.left, b.width]; };

const curve = (x, dead, bend) => { const a = Math.min(1, Math.abs(x)); return a <= dead ? 0 : -Math.sign(x) * ((a - dead) / (1 - dead)) ** bend; };
/** Thumb slider. x: thumb from the middle of the track, 1 = its right end. Positive answers steer left, as in physics.js */
export const slide = (x) => curve(x, 0.07, 1.35);

/** Tilt, from a deviceorientation event in degrees. last: which long end of the phone was up the last time it was clear (1: its right side, the top of the phone is on your left) */
const FULL = 27, RAD = Math.PI / 180;
export function tilt(beta, gamma, last = 1) {
  const long = Math.sin(beta * RAD), side = -Math.cos(beta * RAD) * Math.sin(gamma * RAD); // how much of "up" runs along the phone, and across it
  const end = sideways() ? 1 : Math.abs(side) > 0.35 ? Math.sign(side) : last;
  return { end, steer: curve(Math.asin(Math.max(-1, Math.min(1, end * long))) / RAD / FULL, 0.08, 1.2) };
}
