import { useEffect, useRef, useState } from 'react';
import { rig, useGame, setSetting, openScreen } from '../store';
import { confirm } from '../audio';
import { pad, apply, leave, release, startTilt } from '../controls';
import { slide, gameX, gameSpan } from '../touch';
import { Gothic } from './Ink';

function Slider() {
  const knob = useRef(), finger = useRef(null);
  const put = (x) => { pad.steer = slide(x); apply(); knob.current.style.setProperty('--x', x); };
  const move = (e) => { if (finger.current !== e.pointerId) return; const [from, long] = gameSpan(e.currentTarget.querySelector('.track')); put(Math.max(-1, Math.min(1, ((gameX(e) - from) / long - 0.5) / 0.36))); }; // 0.36 of the track each way: the knob stays on it
  const end = (e) => { if (finger.current === e.pointerId) { finger.current = null; put(0); } };
  return (
    <div className="slider" role="slider" aria-label="Steering" aria-valuemin={-1} aria-valuemax={1} aria-valuenow={0} onPointerDown={(e) => { if (finger.current === null) { finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); } }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <div className="track"><i ref={knob} /></div>
    </div>
  );
}

const PADS = [['gas', 'Gas'], ['brake', 'Brake'], ['nitro', 'Nitro'], ['hand', 'Drift']];
/** What is under each finger counts, so a thumb can slide from one pad to the next. Off the edge, it still holds the last one */
function Pads() {
  const ref = useRef(), fingers = useRef(new Map());
  const press = (id, k) => {
    const was = new Set(fingers.current.values()), f = fingers.current; if (k) f.set(id, k); else f.delete(id);
    const now = new Set(f.values());
    pad.gas = +(now.has('gas') || now.has('nitro')); pad.brake = +now.has('brake'); pad.hand = now.has('hand'); apply();
    if (was.has('nitro') !== now.has('nitro')) rig.input.nitro = now.has('nitro');
    for (const b of ref.current.children) b.classList.toggle('on', now.has(b.dataset.pad));
  };
  const under = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pad]')?.dataset.pad, up = (e) => press(e.pointerId, null);
  return (
    <div className="pads" ref={ref} onPointerDown={(e) => press(e.pointerId, e.target.closest('[data-pad]')?.dataset.pad)} onPointerUp={up} onPointerCancel={up}
      onPointerMove={(e) => { const was = fingers.current.get(e.pointerId), k = was && under(e); if (k && k !== was) press(e.pointerId, k); }}>
      {PADS.map(([k, name]) => <button key={k} data-pad={k} tabIndex={-1}>{name}</button>)}
    </div>
  );
}

export function TouchControls() {
  const tilting = useGame((s) => s.settings.steering === 'tilt');
  useEffect(() => { // the screen must not go dark on someone who steers by tilting
    let lock, gone = false; navigator.wakeLock?.request('screen').then((l) => { lock = l; if (gone) l.release(); }, () => {});
    return () => { gone = true; lock?.release(); release(); };
  }, []);
  return (
    <div className={`thumbs ${tilting ? 'tilting' : ''}`} onContextMenu={(e) => e.preventDefault()}>
      <button className="mapkey" aria-label="World map" onClick={() => leave('map')} />
      <button className="key cam" aria-label="Change camera" onClick={() => { rig.view = (rig.view + 1) % 3; }}><svg viewBox="0 0 24 24"><path d="M3 7H7L9 4H15L17 7H21V19H3Z" /><circle cx="12" cy="13" r="3.6" /></svg></button>
      <button className="key stop" aria-label="Pause" onClick={() => leave('paused')}><svg viewBox="0 0 24 24"><path d="M8 5V19M16 5V19" /></svg></button>
      {!tilting && <Slider />}
      <Pads />
    </div>
  );
}

const WAYS = [
  ['slider', 'Thumb slider', 'Slide your left thumb to steer.', <><rect x="8" y="34" width="84" height="24" rx="12" /><circle cx="64" cy="46" r="11" className="full" /><path d="M36 18L26 24L36 30M64 18L74 24L64 30" /></>],
  ['tilt', 'Tilt the phone', 'Turn the phone like a steering wheel.', <><g transform="rotate(-16 50 40)"><rect x="18" y="22" width="64" height="36" rx="6" /><path d="M74 36V44" /></g><path d="M10 28C6 38 8 50 14 58M8 52L14 59L20 52M90 52C94 42 92 30 86 22M92 28L86 21L80 28" /></>],
];
/** Asked on the first visit, and again if tilting was chosen but stops working */
export function Steering() {
  const was = useGame((s) => s.settings.steering), [failed, setFailed] = useState(was === 'tilt'), [busy, setBusy] = useState(false);
  const pick = async (k) => {
    if (busy) return; confirm();
    if (k === 'tilt') { setBusy(true); const ok = await startTilt(); setBusy(false); if (!ok) { setSetting('steering', 'slider'); return setFailed(true); } }
    setSetting('steering', k); openScreen(null);
  };
  return (
    <main className="sheetpage page steering" role="dialog" aria-label="Choose how to steer">
      <Gothic>steering</Gothic>
      <div className="ways">{WAYS.map(([k, name, what, art]) => <button key={k} className="hatched" onClick={() => pick(k)}><svg viewBox="0 0 100 80" aria-hidden="true">{art}</svg><b>{name}</b><span>{what}</span></button>)}</div>
      <p role="status">{busy ? 'Looking for the tilt sensor...' : failed ? 'Tilt is not available: the sensor is missing, or motion access was turned down. The slider works everywhere.' : 'You can change this later in Options.'}</p>
    </main>
  );
}
