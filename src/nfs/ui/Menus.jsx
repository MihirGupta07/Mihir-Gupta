import { useRef, useState, useLayoutEffect } from 'react';
import { rig, useGame, get, set, drive, openDossier, openScreen, setSetting, resetGame, listed, turn, cut, toMenu, changeCar } from '../store';
import { DISTRICTS, districtAt } from '../city';
import { WEATHER } from '../weather';
import { click, confirm, startAudio, STATIONS } from '../audio';
import { Gothic, Blot, Smear, Tag, Logo, Icon } from './Ink';
import { Steering } from './Touch';
import { PAD } from './Hud';
import Cars from './Cars';
import Radio from './Radio';
import { DIAL } from '../tunes';
import { startTilt } from '../controls';
import { isTouch, canFill, installed, gameX, gameSpan } from '../touch';

const remembered = {}; // a menu opens on the item it was left on
/** The row of icons: [name, icon, go]. One is picked and sits in the brackets; its neighbours shrink away to either side */
function Dock({ title, items: all, as }) {
  const items = all.filter(Boolean), ref = useRef(), slipped = useRef(false), [at, setAt] = useState(Math.min(remembered[title] ?? 0, items.length - 1)), turned = useRef(0);
  const pick = (i) => { if (i < 0 || i >= items.length) return; if (i !== at) { click(); remembered[title] = i; setAt(i); } ref.current.children[i].focus({ preventScroll: true }); };
  useLayoutEffect(() => { ref.current.children[at]?.focus({ preventScroll: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="dock page" onWheel={(e) => { if (e.timeStamp - turned.current > 140 && Math.abs(e.deltaY + e.deltaX) > 4) { turned.current = e.timeStamp; pick(at + Math.sign(e.deltaY + e.deltaX)); } }}
      onTouchStart={(e) => { turned.current = gameX(e.touches[0]); }} onTouchEnd={(e) => { const d = gameX(e.changedTouches[0]) - turned.current; if (Math.abs(d) > 30) pick(at - Math.sign(d)); turned.current = 0; }}>
      <Blot /><Tag className="gold" /><Tag className="black" />
      <Gothic as={as}>{title}</Gothic>
      <nav data-menu="row" aria-label={title} ref={ref}>
        {items.map(([name, icon, go], i) => {
          const o = i - at, far = Math.abs(o);
          return <button key={name} aria-label={name} title={name} className={o ? '' : 'on'} style={{ '--x': Math.sign(o) * [0, 12, 20.4][Math.min(far, 2)], '--s': [1, 0.7, 0.4][Math.min(far, 2)], '--o': [1, 0.72, 0.3][far] ?? 0 }}
            onPointerDown={() => { slipped.current = far > 0; }} onFocus={() => pick(i)}
            onClick={(e) => { startAudio(); pick(i); if (e.detail && slipped.current) return; confirm(); go(); }}><Icon name={icon} /></button>; // a first tap picks, a second one opens; keys and screen readers open at once
        })}
      </nav>
      <i className="brackets" /><i className="dots" style={{ '--l': at ? 0 : 1, '--r': at < items.length - 1 ? 0 : 1 }} />
      <button className="chev left" tabIndex={-1} aria-hidden="true" disabled={!at} onClick={() => pick(at - 1)} /><button className="chev" tabIndex={-1} aria-hidden="true" disabled={at === items.length - 1} onClick={() => pick(at + 1)} />
      <p className="what" key={at} aria-hidden="true">{items[at][0]}</p>
    </div>
  );
}
/** Bottom left: who is driving, and what the keys do. [key, label, go or href] */
const Plate = ({ name, hints }) => (
  <div className="plate page"><Smear /><p>{name}</p><div className="hints"><Hints list={hints} /></div></div>
);
export const Hints = ({ list }) => {
  const pad = PAD[useGame((s) => s.gamepad)] ?? {};
  return list.filter(Boolean).map(([k, label, go]) => {
    const all = <>{pad[k] !== null && <kbd>{pad[k] ?? k}</kbd>}{label}</>;
    return typeof go === 'string' ? <a key={k} href={go} data-key={k}>{all}</a> : !go ? <span key={k} data-key={k}>{all}</span> : <button key={k} data-key={k} onClick={go}>{all}</button>;
  });
};
const accept = () => { const el = document.querySelector('.dock .on'); el?.click(); };

const Credits = () => <p className="foot">A fan-made homage, not affiliated with EA or any car maker. Cars adapted from models by Ddiaz Design, vecarz and memoov: <a href="/nfs/car-LICENSE.txt" target="_blank" rel="noreferrer">full list, CC BY-NC-SA and CC BY</a>. Traffic and street models by Daniel Zhabotinsky, FrodoUndead, VR.Space, KMB3D, sergeilihandristov, Jotrain Models, Just8, chrisg4919, txnomod and R3indeer: <a href="/nfs/street-LICENSE.txt" target="_blank" rel="noreferrer">full list, CC BY</a>.</p>;
export async function begin() {
  startAudio(); confirm(); const { steering } = get().settings;
  openScreen(isTouch && (!steering || (steering === 'tilt' && !(await startTilt()))) ? 'steering' : null); // the sensor has to be asked for on every visit, from a tap
}
function Title() {
  return (
    <main className="titlescreen page">
      <Tag className="black one" /><Tag className="black two" /><Logo />
      <button className="begin" autoFocus onClick={begin}><span>{isTouch ? 'TAP to continue' : 'CLICK to continue'}</span></button>
      <p className="lede">Software engineer. The work is parked around the city. <a href="/?classic">In a hurry? Read the regular portfolio.</a>{isTouch && !canFill && !installed && <><br />For full screen: tap Share, then Add to Home Screen.</>}</p>
      <Credits />
    </main>
  );
}

export function MainMenu({ canDrive, why }) {
  const screen = useGame((s) => s.screen), hasSave = useGame((s) => s.hasSave), found = useGame((s) => s.found), seen = found.filter((id) => listed.some((p) => p.id === id)).length;
  if (screen === 'title') return <Title />;
  if (screen === 'steering') return <Steering />;
  if (screen === 'cars' || screen === 'showcase') return <Cars />;
  if (screen === 'radio') return <Radio />;
  if (screen) return <Options />;
  const where = () => { const d = DISTRICTS[districtAt(rig.road.x, rig.road.z)]; return d ? d.name : 'Rockport'; };
  return (
    <main className="front">
      <div className="page"><Logo /></div>
      {!canDrive && <p className="nodrive page">{why} Everything else is right here.</p>}
      <Dock title="main menu" items={[
        canDrive && hasSave && ['Continue', 'continue', () => cut({ lines: ['Back on the road...', `...in ${where()}`] }, () => drive(false))],
        canDrive && ['Free Roam', 'roam', () => cut({ lines: ['Day one...', '...entering Rockport'] }, () => drive(true))],
        canDrive && ['Select Car', 'cars', () => openScreen('cars')],
        ['Driver Profile', 'profile', () => openDossier('profile')], ['Blacklist: Projects', 'blacklist', () => openDossier('blacklist')], ['Career', 'career', () => openDossier('career')],
        ['Rap Sheet', 'rapsheet', () => openDossier('rapsheet')], ['Résumé', 'resume', () => openDossier('resume')], ['Contact', 'contact', () => openDossier('contact')], ['Radio', 'radio', () => openScreen('radio')], ['Options', 'settings', () => openScreen('settings')],
      ]} />
      <Plate name={canDrive && hasSave ? `Mihir   ${seen} of ${listed.length} found` : 'Mihir'} hints={[['Q', 'Regular Site', '/?classic'], ['Enter', 'Accept', accept]]} />
    </main>
  );
}

export function PauseMenu() {
  const screen = useGame((s) => s.screen);
  if (screen === 'radio') return <Radio />;
  if (screen) return <Options />;
  const resume = () => set({ mode: 'driving' });
  return (
    <div className="front paused" role="dialog" aria-label="Paused">
      <Dock title="pause menu" items={[
        ['Resume', 'resumeplay', resume], ['World Map', 'map', () => turn(() => set({ mode: 'map', mapFrom: 'paused' }))], ['Change Car', 'cars', changeCar], isTouch && ['Reset the Car', 'reset', () => { rig.wantReset = true; resume(); }], ['Driver Profile', 'profile', () => openDossier('profile')],
        ['Blacklist: Projects', 'blacklist', () => openDossier('blacklist')], ['Contact', 'contact', () => openDossier('contact')], ['Radio', 'radio', () => openScreen('radio')], ['Options', 'settings', () => openScreen('settings')], ['Quit to Main Menu', 'exit', toMenu],
      ]} />
      <Plate name="Mihir" hints={[['Esc', 'Resume', () => { click(); resume(); }], ['Enter', 'Accept', accept]]} />
    </div>
  );
}

const CONTROLS = [['W / ↑', 'Accelerate'], ['S / ↓', 'Brake, reverse'], ['A D / ← →', 'Steer'], ['Space', 'Handbrake'], ['Shift', 'Nitrous'], ['E', 'Pull in at a location'], ['Tab', 'World map'], ['M', 'Toggle minimap'], ['C', 'Change camera'], ['B', 'Look back'], ['R', 'Reset the car'], ['N', 'Next radio station'], ['T', 'Next song'], ['F', 'Performance panel'], ['Esc', 'Pause']];
const THUMBS = [['Left thumb', 'Steer, with the slider'], ['Turn the phone', 'Steer, with tilt'], ['Gas', 'Accelerate'], ['Brake', 'Brake, reverse'], ['Drift', 'Handbrake'], ['Nitro', 'Nitrous, and gas'], ['Small map', 'World map'], ['Name bar', 'Pull in at a location'], ['Radio', 'Next radio station']];
const BUTTONS = (s) => [['Left stick', 'Steer'], [s ? 'R2' : 'Right trigger', 'Accelerate'], [s ? 'L2' : 'Left trigger', 'Brake, reverse'], [s ? '✕' : 'A', 'Handbrake'], [s ? '○' : 'B', 'Nitrous'], [s ? '□' : 'X', 'Pull in at a location'], [s ? '△' : 'Y', 'Change camera'], ['Right stick', 'Look around'], [s ? 'L1' : 'LB', 'Look back'], [s ? 'R1' : 'RB', 'Next radio station'], ['Cross, up', 'Next song'], ['Cross, down', 'Reset the car'], [s ? 'Create' : 'View', 'World map'], [s ? 'Options' : 'Menu', 'Pause']];
const LEVELS = Array.from({ length: 11 }, (_, i) => [i / 10, `${i * 10}%`]), ONOFF = [[false, 'Off'], [true, 'On']];
const ROWS = [
  ...(isTouch ? [['steering', 'Steering', [['slider', 'Thumb slider'], ['tilt', 'Tilt the phone']]]] : []),
  ['sfx', 'Engine and Effects', LEVELS], ['city', 'City Sounds', LEVELS], ['music', 'Radio Volume', LEVELS], ['station', 'Station', DIAL.map((i) => [i, STATIONS[i]?.name ?? 'Off'])],
  ['quality', 'Graphics', [['low', 'Low'], ['high', 'High']]], ['blur', 'Motion Blur', [['off', 'Off'], ['light', 'Light'], ['full', 'Full']]], ['weather', 'Weather', Object.entries(WEATHER).map(([k, w]) => [k, w.name])],
  ['life', 'People and Trains', ONOFF], ...(isTouch ? [['sensitivity', 'Steering Sensitivity', LEVELS]] : [['mouse', 'Mouse Camera', ONOFF], ['sensitivity', 'Mouse Sensitivity', LEVELS]]), ['reduced', 'Reduced Motion', ONOFF], ['perf', 'Performance Panel', ONOFF],
];
function Row({ k, label, opts, first }) {
  const v = useGame((s) => s.settings[k]), [note, setNote] = useState(null), bar = opts === LEVELS, at = bar ? Math.round(v * 10) : Math.max(0, opts.findIndex(([o]) => o === v));
  const step = (d) => { const to = bar ? Math.min(10, Math.max(0, at + d)) : (at + d + opts.length) % opts.length; if (to === at) return; click(); setSetting(k, opts[to][0]); if (opts[to][0] === 'tilt') startTilt().then((ok) => ok || (setSetting(k, 'slider'), setNote('No tilt sensor'))); };
  return (
    <div className="opt" role="spinbutton" tabIndex={0} autoFocus={first} aria-label={label} aria-valuenow={at} aria-valuemin={0} aria-valuemax={opts.length - 1} aria-valuetext={opts[at][1]}
      ref={first ? (el) => { if (el && !el.dataset.met) { el.dataset.met = 1; el.focus({ preventScroll: true }); } } : undefined} onMouseEnter={(e) => e.currentTarget.focus({ preventScroll: true })} onFocus={click}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); } else if (e.key === 'Enter') step(1); }}>
      <span>{label}</span><i className="arrow left" onClick={() => step(-1)} />
      {bar ? <b className="level" style={{ '--v': at / 10 }} onClick={(e) => { const [from, long] = gameSpan(e.currentTarget); step(Math.round(((gameX(e) - from) / long) * 10) - at); }} /> : <b onClick={() => step(1)}>{note && !at ? note : opts[at][1]}</b>}<i className="arrow" onClick={() => step(1)} />
    </div>
  );
}
function Options() {
  const pad = useGame((s) => s.gamepad), [sure, setSure] = useState(false), back = () => { click(); openScreen(null); };
  return (
    <div className={`sheetpage page ${get().mode === 'paused' ? 'dark' : ''}`} role="dialog" aria-label="Options">
      <Gothic>options</Gothic>
      <div className="panels" data-menu>
        <section className="hatched">{ROWS.map(([k, label, opts], i) => <Row key={k} k={k} label={label} opts={opts} first={!i} />)}
          <button className="opt" onMouseEnter={(e) => e.currentTarget.focus({ preventScroll: true })} onFocus={click} onBlur={() => setSure(false)} onClick={() => (sure ? resetGame() : setSure(true))}><span>Discoveries and Options</span><i /><b>{sure ? 'Erase it all?' : 'Reset'}</b><i /></button></section>
        <dl className="controls hatched">{(pad ? BUTTONS(pad === 'sony') : isTouch ? THUMBS : CONTROLS).map(([k, v]) => <div key={k}><dt>{v}</dt><dd><kbd>{k}</kbd></dd></div>)}</dl>
      </div>
      <div className="hints"><Hints list={[['Esc', 'Back', back]]} /></div>
      <Credits />
    </div>
  );
}

/** What covers the cut between the menu and the city */
export function Card({ card }) {
  return <div className="card" role="status"><Tag className="gold" /><p>{card.lines[0]}</p><p>{card.lines[1]}</p></div>;
}
