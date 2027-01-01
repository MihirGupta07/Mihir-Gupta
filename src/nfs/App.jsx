import { Component, lazy, Suspense, useEffect, useState } from 'react';
import { rig, get, set, useGame, save, openPlace, goBack, setSetting } from './store';
import { startAudio, click, confirm } from './audio';
import Hud from './ui/Hud';
import { MainMenu, PauseMenu } from './ui/Menus';
import WorldMap from './ui/WorldMap';
import Dossier from './ui/Dossiers';

const Game = lazy(() => import('./scene/Game'));
const hasWebGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
const hasKeys = window.matchMedia('(any-pointer: fine)').matches;

// Losing the 3D layer must never lose the portfolio: the menus keep working without it.
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { console.error('3D failed, menus only', e); this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const held = new Set();
const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'nitro', ShiftRight: 'nitro' };
function applyKeys() {
  const k = (n) => (held.has(n) ? 1 : 0), i = rig.input;
  i.gas = k('up'); i.brake = k('down'); i.steer = k('left') - k('right'); i.hand = !!k('hand');
}
const release = () => { held.clear(); applyKeys(); rig.input.nitro = false; rig.lookBack = false; };

function useControls() {
  useEffect(() => {
    const leave = (mode) => { release(); set({ mode }); save(); click(); };
    const down = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const { mode, near, screen } = get();
      if (mode === 'driving') {
        const m = MAP[e.code];
        if (m) { e.preventDefault(); held.add(m); applyKeys(); if (m === 'nitro' && !e.repeat) rig.input.nitro = true; return; }
        if (e.repeat) return;
        if (e.code === 'Escape' || e.code === 'KeyP') leave('paused');
        else if (e.code === 'Tab') { e.preventDefault(); leave('map'); }
        else if (e.code === 'KeyE' || e.code === 'Enter') { if (near) { release(); confirm(); openPlace(near); } }
        else if (e.code === 'KeyM') set((s) => ({ minimap: !s.minimap }));
        else if (e.code === 'KeyC') rig.view = (rig.view + 1) % 3;
        else if (e.code === 'KeyR') rig.wantReset = true;
        else if (e.code === 'KeyB') rig.lookBack = true;
        else if (e.code === 'KeyN') setSetting('station', (get().settings.station + 1) % 4);
        return;
      }
      if (e.code === 'Escape') {
        if (mode === 'dossier') { click(); goBack(); }
        else if (mode === 'map') { click(); set((s) => ({ mode: s.mapFrom ?? 'driving', mapFrom: null })); }
        else if (screen) { click(); set({ screen: null }); }
        else if (mode === 'paused') { click(); set({ mode: 'driving' }); }
      } else if (e.code === 'Tab' && mode === 'map') { e.preventDefault(); set({ mode: 'driving', mapFrom: null }); }
      else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { // walk the open menu
        const items = [...document.querySelectorAll('[data-menu] button, [data-menu] a')], at = items.indexOf(document.activeElement);
        if (!items.length || document.activeElement?.type === 'range') return;
        e.preventDefault();
        items[(at + (e.code === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
      }
    };
    const up = (e) => { const m = MAP[e.code]; if (m) { held.delete(m); applyKeys(); if (m === 'nitro') rig.input.nitro = false; } if (e.code === 'KeyB') rig.lookBack = false; };
    const blur = () => { if (get().mode === 'driving') leave('paused'); };
    const move = (e) => {
      const { settings, mode } = get();
      if (!settings.mouse || mode !== 'driving') return;
      rig.orbit = Math.max(-2.6, Math.min(2.6, rig.orbit - e.movementX * 0.006 * settings.sensitivity)); rig.orbitIdle = 1.4;
    };
    const first = () => startAudio();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    window.addEventListener('mousemove', move); window.addEventListener('pointerdown', first); window.addEventListener('keydown', first); window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur);
      window.removeEventListener('mousemove', move); window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first); window.removeEventListener('pagehide', save);
    };
  }, []);
}

export default function App() {
  const mode = useGame((s) => s.mode), calm = useGame((s) => s.settings.reduced);
  const [fonts, setFonts] = useState(false), [broken, setBroken] = useState(!hasWebGL);
  useControls();
  useEffect(() => { // signs are painted onto canvases, so the faces and the photographs on the billboards have to be ready first
    const go = () => setFonts(true);
    Promise.race([Promise.all([document.fonts.load('900 40px "Hanken Grotesk"'), document.fonts.load('40px "Rockport HUD"'), new Promise((r) => { const i = new Image(); i.onload = () => { rig.ads = i; r(); }; i.onerror = r; i.src = '/nfs-ads.webp'; })]), new Promise((r) => setTimeout(r, 2500))]).then(go, go);
  }, []);
  useEffect(() => { if (broken) set({ mode: 'menu' }); }, [broken]);
  return (
    <div className={`nfs ${calm ? 'calm' : ''}`} data-mode={mode}>
      {!broken && fonts && <div className="stage"><Boundary onFail={() => setBroken(true)}><Suspense fallback={null}><Game /></Suspense></Boundary></div>}
      {mode === 'boot' && <Boot />}
      {mode === 'menu' && <MainMenu canDrive={!broken && hasKeys} why={broken ? 'Driving needs WebGL 2, which this browser has turned off.' : 'Driving needs a keyboard, so it is only on desktop.'} />}
      {mode === 'driving' && <Hud />}
      {mode === 'paused' && <PauseMenu />}
      {mode === 'map' && <WorldMap />}
      {mode === 'dossier' && <Dossier />}
    </div>
  );
}

function Boot() {
  return (
    <div className="boot" role="status">
      <p className="wordmark">Most Wanted<span>Mihir</span></p>
      <div className="bootbar"><i /></div>
      <p>Building the city</p>
    </div>
  );
}
