// The driving HUD, laid out from measurements of the 2005 game at 16:9. Everything is sized in --u, one hundredth of the screen height.
// Whatever changes each frame is written straight to the DOM from tick(); React only draws the parts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { roads, placeById, DISTRICTS, PLACES } from '../city';
import { rig, get, set, useGame, save, listed, openDossier, openPlace, setSetting } from '../store';
import { STATIONS } from '../audio';
import { nextStation } from '../tunes';
import { roadName } from '../physics';
import { DIAL, angle, readout } from '../readout';
import { release } from '../controls';
import { isTouch } from '../touch';
import { TouchControls } from './Touch';

function useTick(draw) {
  const fn = useRef(draw); fn.current = draw;
  useEffect(() => { let id; const loop = () => { id = requestAnimationFrame(loop); fn.current(); }; loop(); return () => cancelAnimationFrame(id); }, []);
}
const at = (deg, r) => { const a = (deg * Math.PI) / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
const arc = (a, b, r) => `M${at(a, r)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 1 : 0} ${at(b, r)}`;
const spoke = (deg, r0, r1) => `M${at(deg, r0)}L${at(deg, r1)}`;

// ---------- instruments ----------
// units: the white ring has a radius of 231
const BARS = ['M4 0H42L34 8H12Z', 'M46 4V33L42 36L36 31V11Z', 'M46 67V38L42 35L36 40V60Z', 'M4 71H42L34 63H12Z', 'M0 67V38L4 35L10 40V60Z', 'M0 4V33L4 36L10 31V11Z', 'M6 35.5L11 31H35L40 35.5L35 40H11Z'];
const Digit = ({ x, y, k = 1 }) => <g className="digit" transform={`translate(${x} ${y}) scale(${k})`}>{BARS.map((d, i) => <path key={i} d={d} />)}</g>;
const light = (g, mask) => { if (g.mask !== mask) { g.mask = mask; [...g.children].forEach((p, i) => p.classList.toggle('on', !!(mask & (1 << i)))); } };

function Dial() {
  const root = useRef(), needle = useRef(), nos = useRef(), last = useRef({});
  useTick(() => {
    const r = readout(rig.car, rig.input, rig.rush), l = last.current, el = root.current, digits = (l.digits ??= el.querySelectorAll('.digit'));
    light(digits[0], r.gear); r.speed.forEach((m, i) => light(digits[i + 1], m));
    needle.current.setAttribute('transform', `rotate(${r.needle.toFixed(2)})`);
    if (l.nitro !== r.nitro) nos.current.setAttribute('stroke-dasharray', `${(l.nitro = r.nitro).toFixed(4)} 2`);
    if (l.shift !== r.shift) el.classList.toggle('shift', (l.shift = r.shift));
    if (l.bottle !== r.bottle) el.dataset.nos = l.bottle = r.bottle;
  });
  const red = angle(DIAL.red);
  return (
    <svg ref={root} className="dial" viewBox="-300 -300 600 600" role="img" aria-label="Rev counter, gear, speed and nitrous">
      <defs><radialGradient id="glass"><stop offset=".6" stopColor="#15130f" stopOpacity=".44" /><stop offset=".84" stopColor="#0a0907" stopOpacity=".74" /></radialGradient></defs>
      <circle r="228" fill="url(#glass)" /><path d={arc(DIAL.from, DIAL.to - 360, 190)} className="chin" />
      <path d={arc(DIAL.from, DIAL.to, 210)} className="band" /><path d={arc(red, DIAL.to, 210)} className="red" />
      <path d={arc(DIAL.from, DIAL.to, 227)} className="ring" />
      {Array.from({ length: DIAL.max * 2 + 1 }, (_, i) => <path key={i} d={spoke(angle(i / DIAL.max / 2), 228, i % 2 ? 205 : 189)} className="tick" />)}
      {Array.from({ length: DIAL.max + 1 }, (_, i) => { const [x, y] = at(angle(i / DIAL.max), i === DIAL.max ? 158 : 163); return <text key={i} x={x} y={y + 13} className="num">{i}</text>; })}
      <path d={arc(147, 315, 250)} className="under" /><path d={arc(147, 315, 250)} className="bezel" />
      <path d={arc(134, -29, 250)} className="under" /><path d={arc(134, -29, 250)} className="nosbed" /><path ref={nos} d={arc(134, -29, 250)} pathLength="1" className="nos" />
      <g className="bottle">
        <path d="M-176 188L-203 189L-188 209Z" className="point" />
        <g transform="translate(-9 2)">
          <path d="M-253 169H-221V179H-230V190C-217 195-212 203-212 215V276Q-212 287-223 287H-251Q-262 287-262 276V215C-262 203-257 195-244 190V179H-253Z" />
          <path d="M-229 207L-252 242H-239L-245 270L-221 233H-234Z" className="bolt" />
        </g>
      </g>
      <rect x="-45" y="-109" width="90" height="62" rx="9" className="lcd" /><path d="M-22 -92L-5 -62H-39Z" className="up" /><Digit x="8" y="-99" k=".6" />
      <circle r="25" className="hub" />
      <rect x="-97" y="50" width="194" height="92" rx="5" className="lcd" />{[-82, -23, 36].map((x) => <Digit key={x} x={x} y="61" />)}
      <text y="181" className="unit">KM/H</text>
      <g ref={needle}><path d="M-26 -6L206 -1.5V1.5L-26 6Z" className="needle" /></g>
    </svg>
  );
}

// ---------- radar ----------
const K = 1, R = 228; // px a metre on the road sheet; radius of the glass, in the same units as the dial
const ROAD = '#8b888d', MAIN = '#a19ea2', ROUTE = '#e6e3e0', INK = '#0b0a0a', SHOP = '#f2c500', HOME = '#27bfe0', GOAL = '#b4e01e', TAN = '#f0b87a';
const trail = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z))); g.stroke(); };
function roadSheet() { // the whole network painted once, then turned under the car
  const c = document.createElement('canvas'); c.width = c.height = 1500 * K;
  const g = c.getContext('2d'); g.translate(750 * K, 750 * K); g.scale(K, K); g.lineJoin = g.lineCap = 'round';
  for (const edge of [1, 0]) for (const r of [...roads].reverse()) { g.strokeStyle = edge ? INK : r.kind === 'highway' ? MAIN : ROAD; g.lineWidth = r.hw * 2 + edge * 8; trail(g, r.samples); }
  return c;
}
const HOUSE = new Path2D('M0 -15L19 1V6H13V14H5V4H-5V14H-13V6H-19V1Z'), STORE = new Path2D('M-19 -13H19V-3L15 3V14H7V4H-7V14H-15V3L-19 -3Z'), ARROW = new Path2D('M0 -25L17 19L0 12L-17 19Z');
const stamp = (g, path, fill, x, y, k = 1) => { g.save(); g.translate(x, y); g.scale(k, k); g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = INK; g.stroke(path); g.fillStyle = fill; g.fill(path); g.restore(); };

function Radar() {
  const ref = useRef(), sheet = useMemo(roadSheet, []), found = useGame((s) => s.found), n = found.filter((id) => !placeById[id].hidden).length, step = 360 / listed.length;
  useTick(() => {
    const el = ref.current, size = Math.round(el.clientWidth * Math.min(2, devicePixelRatio)); if (!size) return; if (el.width !== size) el.width = el.height = size;
    const g = el.getContext('2d'), c = rig.car, { found: seen, waypoint } = get(), u = size / (2 * R), z = 2.05 - Math.min(0.75, Math.abs(c.vf) / 90), turn = c.yaw - Math.PI;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, size, size); g.setTransform(u, 0, 0, u, size / 2, size / 2);
    g.save(); g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip();
    g.fillStyle = 'rgba(46,44,48,.9)'; g.fillRect(-R, -R, 2 * R, 2 * R);
    g.save(); g.scale(z, z); g.rotate(turn); g.translate(-c.x, -c.z); g.drawImage(sheet, -750, -750, 1500, 1500);
    if (rig.path) { g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 19; trail(g, rig.path); g.strokeStyle = ROUTE; g.lineWidth = 12; trail(g, rig.path); }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.045)'; g.beginPath(); g.ellipse(0, -R * 1.05, R * 1.1, R * 0.62, 0, 0, 7); g.fill(); // light on the glass
    const cs = Math.cos(turn) * z, sn = Math.sin(turn) * z, edge = R - 26;
    for (const p of PLACES) {
      const goal = waypoint === p.id, old = seen.includes(p.id), home = p.type === 'profile'; if (p.hidden && !old) continue;
      const dx = p.x - c.x, dz = p.z - c.z; let x = dx * cs - dz * sn, y = dx * sn + dz * cs; const d = Math.hypot(x, y);
      if (d > edge) { if (!goal && !home) continue; x *= edge / d; y *= edge / d; } // these two wait at the rim
      g.globalAlpha = old && !goal && !home ? 0.55 : 1; stamp(g, home ? HOUSE : STORE, goal ? GOAL : home ? HOME : SHOP, x, y, goal ? 1.2 : 1); g.globalAlpha = 1;
    }
    stamp(g, ARROW, TAN, 0, 0);
    g.restore();
  });
  return (
    <div className="radar" role="img" aria-label={`Map. ${n} of ${listed.length} locations found`}>
      <canvas ref={ref} />
      <svg viewBox="-300 -300 600 600">
        <circle r="235" className="rim" /><circle r="252" className="well" />
        {listed.map((p, i) => <path key={p.id} d={arc(227 + i * step, 227 + (i + 1) * step - 2.4, 252)} className={i < n ? 'seg on' : 'seg'} />)}
        <path d="M-188 -192L-216 -196L-199 -215Z" className="point" />
        <path d="M-284 -296H-273V-288C-252 -302-239 -278-214 -291V-243C-239 -230-252 -254-273 -241V-196H-284Z" className="flag" />
        {['tally back', 'tally'].map((k) => <text key={k} x="-196" y="-249" className={k}>{n}/{listed.length}</text>)}
      </svg>
    </div>
  );
}

// ---------- messages ----------
const shown = {}; // what has had its time on screen, so coming back from a menu does not repeat it
function Flash({ name, value, ms, rest = null, children }) { // give it a key of value. rest: what stays
  const [on, setOn] = useState(shown[name] !== value);
  useEffect(() => { if (!on) return; const id = setTimeout(() => { shown[name] = value; setOn(false); }, ms); return () => clearTimeout(id); }, [on, name, value, ms]);
  return on ? children : rest;
}

function Radio() {
  const station = useGame((s) => s.settings.station), song = useGame((s) => s.song), tuning = useGame((s) => s.tuning), pad = useGame((s) => s.gamepad), st = STATIONS[station], id = `${station} ${song?.id ?? tuning}`;
  const [top, low] = !st ? ['Radio off', 'Engine only'] : song ? [song.title, song.by] : [st.name, tuning === 'on' ? 'Tuning in...' : tuning ? 'No signal' : st.track];
  const badge = <i>{st ? 'FM' : 'OFF'}</i>, change = isTouch ? () => setSetting('station', nextStation(station)) : undefined; // on a phone the badge stays, to be tapped
  return (
    <Flash key={id} name="radio" value={id} ms={6000} rest={isTouch && <div className="trax" onClick={change}>{badge}</div>}>
      <div className="trax" onClick={change}>{badge}<div><p><b>{top}</b><span>{low}</span><span>{song && st && `${st.name} · `}{pad ? (pad === 'sony' ? 'R1' : 'RB') : isTouch ? 'Tap' : 'N'} to change</span></p><em>RADIO</em></div></div>
    </Flash>
  );
}

function NearMiss() {
  const miss = useGame((s) => s.miss), ref = useRef(), fill = useRef();
  useTick(() => { const el = ref.current; if (!el) return; const { run } = readout(rig.car, rig.input, rig.rush); el.hidden = !run; if (run) fill.current.style.transform = `scaleX(${run.toFixed(3)})`; });
  return miss && <div className="event" ref={ref} hidden><u><i ref={fill} /></u><p>{miss.oncoming ? 'Oncoming near miss' : 'Near miss'}{miss.chain > 1 && ` x${miss.chain}`}</p></div>;
}

function Target({ id }) { // ponytail: as the crow flies; measure along rig.path if the difference ever matters
  const p = placeById[id], ref = useRef();
  useTick(() => { const d = `${(Math.round(Math.hypot(p.x - rig.car.x, p.z - rig.car.z) / 10) * 10).toLocaleString('en')} M`; if (ref.current.textContent !== d) ref.current.textContent = d; });
  return <div className="target"><span>{p.name}:</span><b ref={ref} /></div>;
}

export const PAD = { xbox: { Enter: 'A', Esc: 'B', E: 'X', 3: 'X', 9: 'RT', 0: 'LT', Q: null }, sony: { Enter: '✕', Esc: '○', E: '□', 3: '□', 9: 'R2', 0: 'L2', Q: null } }; // what a gamepad calls the keys; null: it has no such button
const Key = ({ children }) => <kbd>{children}</kbd>;
function Tutorial() {
  const on = useGame((s) => s.tutorial), pad = useGame((s) => s.gamepad), sony = pad === 'sony';
  useEffect(() => {
    if (!on) return;
    let moved = 0; const id = setInterval(() => { if (Math.abs(rig.car.vf) > 5 && (moved += 0.5) > 11) { set({ tutorial: false }); save(); } }, 500);
    return () => clearInterval(id);
  }, [on]);
  if (!on) return null;
  return (
    <div className="tutorial">
      {pad ? <><div><Key>{sony ? 'R2' : 'RT'}</Key> Gas</div><div><Key>{sony ? 'L2' : 'LT'}</Key> Brake</div><div><Key>{PAD[pad].Enter}</Key> Handbrake</div><div><Key>{PAD[pad].Esc}</Key> Nitrous</div></> : !isTouch && <><div><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key> Drive</div>
        <div><Key>Space</Key> Handbrake</div>
        <div><Key>Shift</Key> Nitrous</div>
        <div><Key>Tab</Key> Map</div></>}
      <p>Pull up to any amber beam to see what is inside.{isTouch && ' Tap the small map for all of them.'}</p>
    </div>
  );
}

export default function Hud() {
  const district = useGame((s) => s.district), near = useGame((s) => s.near), toast = useGame((s) => s.toast), minimap = useGame((s) => s.minimap), waypoint = useGame((s) => s.waypoint), pad = useGame((s) => s.gamepad), place = near && placeById[near];
  return (
    <div className="hud">
      <Radio />
      {!isTouch && <div className="panel"><button onClick={() => openDossier('resume')}>Résumé &gt;</button><button onClick={() => openDossier('contact')}>Contact &gt;</button></div>}
      <div className="call" role="status">
        {toast ? <p key={toast.key}><span>{toast.kicker}</span><b>{toast.title}</b></p>
          : district && <Flash key={district} name="district" value={district} ms={3200}><p><b>{DISTRICTS[district].name}</b><span>{roadName(rig.car)}</span></p></Flash>}
      </div>
      <div className="events">
        <NearMiss />
        {place && <button className="event prompt" onClick={() => { release(); openPlace(place.id); }}><p>{pad ? <Key>{PAD[pad].E}</Key> : isTouch ? 'Visit ' : <Key>E</Key>}{place.name}</p></button>}
      </div>
      {waypoint && <Target id={waypoint} />}
      {minimap && <Radar />}
      <Dial />
      <Tutorial />
      {isTouch && <TouchControls />}
    </div>
  );
}
