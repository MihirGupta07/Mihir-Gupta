import { useEffect, useRef, useState } from 'react';
import { useGame, set, drive, openDossier, setSetting, resetGame, listed, save } from '../store';
import { WEATHER } from '../weather';
import { click, confirm, startAudio, STATIONS } from '../audio';

export function MenuList({ items, label }) {
  const ref = useRef();
  useEffect(() => { ref.current?.querySelector('button')?.focus({ preventScroll: true }); }, []);
  return (
    <nav className="menu" data-menu aria-label={label} ref={ref}>
      {items.filter(Boolean).map(([name, go, note]) => (
        <button key={name} onMouseEnter={(e) => e.currentTarget.focus({ preventScroll: true })} onFocus={click} onClick={() => { startAudio(); confirm(); go(); }}>
          {name}{note && <small>{note}</small>}
        </button>
      ))}
    </nav>
  );
}

export function MainMenu({ canDrive, why }) {
  const screen = useGame((s) => s.screen), hasSave = useGame((s) => s.hasSave), found = useGame((s) => s.found);
  if (screen) return <Screen />;
  return (
    <main className="front">
      <h1 className="wordmark">Most Wanted<span>Mihir</span></h1>
      <p className="lede">Mihir Gupta, software engineer. The work is parked around the city. Go and find it.</p>
      <MenuList label="Main menu" items={[
        canDrive && hasSave && ['Continue', () => drive(false), `${found.filter((id) => listed.some((p) => p.id === id)).length} of ${listed.length} found`],
        canDrive && ['Free roam', () => drive(true)],
        ['Driver profile', () => openDossier('profile')], ['Blacklist', () => openDossier('blacklist'), 'Projects'], ['Career', () => openDossier('career')],
        ['Rap sheet', () => openDossier('rapsheet')], ['Résumé', () => openDossier('resume')], ['Contact', () => openDossier('contact')], ['Settings', () => set({ screen: 'settings' })],
      ]} />
      {!canDrive && <p className="nodrive">{why} Everything else is right here.</p>}
      <p className="foot">In a hurry? <a href="/?classic">Read the regular portfolio</a>. A fan-made homage, not affiliated with EA or BMW. Car adapted from <a href="https://sketchfab.com/3d-models/2005-bmw-m3-e46-gtr-nfs-most-wanted-2999936a393340c0a389c6bd31961a63" target="_blank" rel="noreferrer">a model by Ddiaz Design</a>, <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA</a>.</p>
    </main>
  );
}

export function PauseMenu() {
  const screen = useGame((s) => s.screen);
  if (screen) return <Screen />;
  return (
    <div className="veil" role="dialog" aria-label="Paused">
      <h2 className="title">Paused</h2>
      <MenuList label="Pause menu" items={[
        ['Resume', () => set({ mode: 'driving' })], ['World map', () => set({ mode: 'map', mapFrom: 'paused' })], ['Driver profile', () => openDossier('profile')],
        ['Blacklist', () => openDossier('blacklist'), 'Projects'], ['Résumé and contact', () => openDossier('contact')], ['Settings', () => set({ screen: 'settings' })],
        ['Main menu', () => { save(); set({ mode: 'menu' }); }],
      ]} />
    </div>
  );
}

const CONTROLS = [['W / ↑', 'Accelerate'], ['S / ↓', 'Brake, reverse'], ['A D / ← →', 'Steer'], ['Space', 'Handbrake'], ['Shift', 'Nitrous'], ['E', 'Pull in at a location'], ['Tab', 'World map'], ['M', 'Toggle minimap'], ['C', 'Change camera'], ['B', 'Look back'], ['R', 'Reset the car'], ['N', 'Next radio station'], ['Esc', 'Pause']];
const Toggle = ({ k, children, on, off }) => { const v = useGame((s) => s.settings[k]); return <label className="row"><span>{children}</span><button role="switch" aria-checked={v} aria-label={children} onClick={() => { click(); setSetting(k, !v); }}>{v ? on : off}</button></label>; };
const Slider = ({ k, children }) => { const v = useGame((s) => s.settings[k]); return <label className="row"><span>{children}</span><input type="range" min="0" max="1" step="0.05" value={v} onChange={(e) => setSetting(k, +e.target.value)} /></label>; };
function Screen() {
  const { quality, blur, station, weather } = useGame((s) => s.settings), [sure, setSure] = useState(false);
  return (
    <div className="veil wide" role="dialog" aria-label="Settings">
      <h2 className="title">Settings</h2>
      <div className="settings">
        <section>
          <Slider k="sfx">Engine and effects</Slider><Slider k="city">City sounds</Slider><Slider k="music">Radio volume</Slider>
          <label className="row"><span>Station</span><select value={station} onChange={(e) => setSetting('station', +e.target.value)}>{STATIONS.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}<option value={3}>Off</option></select></label>
          <label className="row"><span>Graphics</span><select value={quality} onChange={(e) => setSetting('quality', e.target.value)}><option value="high">High</option><option value="low">Low</option></select></label>
          {quality === 'high' && <label className="row"><span>Motion blur</span><select value={blur} onChange={(e) => setSetting('blur', e.target.value)}><option value="full">Full</option><option value="light">Light</option><option value="off">Off</option></select></label>}
          <label className="row"><span>Weather</span><select value={weather} onChange={(e) => setSetting('weather', e.target.value)}>{Object.entries(WEATHER).map(([k, w]) => <option key={k} value={k}>{w.name}</option>)}</select></label>
          <Toggle k="life" on="On" off="Off">People, train and helicopter</Toggle>
          <Toggle k="mouse" on="On" off="Off">Mouse moves the camera</Toggle><Slider k="sensitivity">Mouse sensitivity</Slider>
          <Toggle k="reduced" on="On" off="Off">Reduced motion</Toggle>
          <div className="row"><span>Discoveries and settings</span><button onClick={() => (sure ? resetGame() : setSure(true))}>{sure ? 'Erase it all?' : 'Reset game'}</button></div>
        </section>
        <dl className="controls">{CONTROLS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>
      </div>
      <button className="act" onClick={() => { click(); set({ screen: null }); }}>Back</button>
    </div>
  );
}
