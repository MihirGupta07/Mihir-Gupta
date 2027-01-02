// A gamepad. Sticks and triggers drive the car; every other button presses the key that does the same, so the menus need to know nothing of it.
import { rig, get, set, toast } from './store';
import { stick, apply, leave } from './controls';
import { slide } from './touch';

// Buttons by their number in the browser's "standard" layout: 0-3 A B X Y, 4 5 shoulders, 6 7 triggers, 8 9 Back and Start, 12-15 the cross
const ROAD = { 2: 'KeyE', 3: 'KeyC', 4: 'KeyB', 5: 'KeyN', 8: 'Tab', 9: 'Escape', 12: 'KeyT', 13: 'KeyR' };
const MENU = { 0: 'Enter', 1: 'Escape', 2: 'Digit3', 6: 'Digit0', 7: 'Digit9', 8: 'Tab', 9: 'Enter', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
/** What the pad asks of the car. fresh: whether a button was pressed since the driving began; the A that chose Free Roam is not a handbrake */
export const drive = ({ axes, buttons }, fresh) => {
  const v = (i) => (fresh(i) && buttons[i]?.value > 0.06 ? buttons[i].value : 0);
  return { steer: slide(axes[0] ?? 0), gas: v(7), brake: v(6), hand: !!(fresh(0) && buttons[0]?.pressed), nitro: !!(fresh(1) && buttons[1]?.pressed), look: Math.abs(axes[2] ?? 0) > 0.2 ? axes[2] : 0 };
};

const down = new Map(); // button: { code, at, road }, as long as it is held
const send = (type, code, repeat = false) => {
  const el = document.activeElement ?? document.body, go = el.dispatchEvent(new KeyboardEvent(type, { code, key: code.replace(/^(Key|Digit)/, ''), repeat, bubbles: true, cancelable: true }));
  if (type === 'keydown' && code === 'Enter' && go && !repeat) el.closest('button, a')?.click(); // which a real Enter does by itself
};
let nitro = false, hit = 0;
function read(pad, now) {
  const road = get().mode === 'driving' && !get().card, [x = 0, y = 0] = pad.axes;
  const on = (i) => pad.buttons[i]?.value > 0.5 || (!road && ((i === 14 && x < -0.6) || (i === 15 && x > 0.6) || (i === 12 && y < -0.6) || (i === 13 && y > 0.6))); // the stick walks the menus too
  if (!get().gamepad && (pad.buttons.some((b) => b.pressed) || Math.abs(x) > 0.5)) set({ gamepad: /sony|054c|dual/i.test(pad.id) ? 'sony' : 'xbox' });
  for (let i = 0; i < 16; i++) {
    const was = down.get(i);
    if (on(i) && !was) { const code = (road ? ROAD : MENU)[i]; down.set(i, { code, road, at: now + 420 }); if (code) send('keydown', code); }
    else if (!on(i) && was) { down.delete(i); if (was.code) send('keyup', was.code); }
    else if (was && i > 11 && !was.road && !road && now > was.at) { was.at = now + 130; send('keydown', was.code, true); }
  }
  if (!road || get().mode !== 'driving') { nitro = false; return; }
  const d = drive(pad, (i) => down.get(i)?.road ?? !(pad.buttons[i]?.value > 0.5));
  if (['steer', 'gas', 'brake', 'hand'].some((k) => stick[k] !== d[k])) { Object.assign(stick, { steer: d.steer, gas: d.gas, brake: d.brake, hand: d.hand }); apply(); }
  if (d.nitro !== nitro) rig.input.nitro = nitro = d.nitro;
  if (d.look) { rig.orbit = -d.look * 2.4; rig.orbitIdle = 0.3; }
  const c = rig.car; if (c.hit > 2.5 && c.hit > hit + 1.5) pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: 90 + c.hit * 9, strongMagnitude: Math.min(1, c.hit / 20), weakMagnitude: Math.min(1, c.hit / 12) })?.catch?.(() => {});
  hit = c.hit;
}

/** Listens until the answer is called */
export function startGamepad() {
  let id = 0;
  const pads = () => [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected && p.mapping === 'standard');
  const tick = (now) => { const all = pads(); id = all.length ? requestAnimationFrame(tick) : 0; if (all.length && document.hasFocus()) read(all.find((p) => p.buttons.some((b) => b.pressed)) ?? all[0], now); };
  const met = () => { if (!id && pads().length) { toast('Gamepad', 'Connected'); id = requestAnimationFrame(tick); } };
  const lost = () => { if (pads().length) return; down.clear(); set({ gamepad: null }); if (get().mode === 'driving') leave('paused'); };
  const typed = (e) => { if (e.isTrusted && get().gamepad) set({ gamepad: null }); }; // the prompts name whatever was used last
  window.addEventListener('gamepadconnected', met); window.addEventListener('gamepaddisconnected', lost); window.addEventListener('keydown', typed); met();
  return () => { cancelAnimationFrame(id); window.removeEventListener('gamepadconnected', met); window.removeEventListener('gamepaddisconnected', lost); window.removeEventListener('keydown', typed); };
}
