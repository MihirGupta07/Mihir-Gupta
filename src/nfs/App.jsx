import { Component, lazy, Suspense, useEffect, useState } from 'react';
import { rig, get, set, useGame, save, openPlace, goBack, openScreen, setSetting } from './store';
import { held, apply, release, leave } from './controls';
import { startGamepad } from './gamepad';
import { isTouch, canFill } from './touch';
import { startAudio, click, confirm } from './audio';
import { nextStation, skip } from './tunes';
import Hud from './ui/Hud';
import Perf from './ui/Perf';
import { MainMenu, PauseMenu, Card, begin } from './ui/Menus';
import { LightBar } from './ui/Ink';
import WorldMap from './ui/WorldMap';
import Dossier from './ui/Dossiers';

const Game = lazy(async () => { const g = await import('./scene/Game'); await g.street; return g; }); // the city is built from the models, so they come first
const hasWebGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

// Losing the 3D layer must never lose the portfolio: the menus keep working without it.
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { console.error('3D failed, menus only', e); this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'nitro', ShiftRight: 'nitro' };

function useControls() {
  useEffect(() => {
    const down = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const { mode, near, screen, card } = get();
      if (card) { e.preventDefault(); return; }
      if (mode === 'driving') {
        const m = MAP[e.code];
        if (m) { e.preventDefault(); held.add(m); apply(); if (m === 'nitro' && !e.repeat) rig.input.nitro = true; return; }
        if (e.repeat) return;
        if (e.code === 'Escape' || e.code === 'KeyP') leave('paused');
        else if (e.code === 'Tab') { e.preventDefault(); leave('map'); }
        else if (e.code === 'KeyE' || e.code === 'Enter') { if (near) { release(); confirm(); openPlace(near); } }
        else if (e.code === 'KeyM') set((s) => ({ minimap: !s.minimap }));
        else if (e.code === 'KeyC') rig.view = (rig.view + 1) % 3;
        else if (e.code === 'KeyR') rig.wantReset = true;
        else if (e.code === 'KeyF') setSetting('perf', !get().settings.perf);
        else if (e.code === 'KeyB') rig.lookBack = true;
        else if (e.code === 'KeyN') setSetting('station', nextStation(get().settings.station));
        else if (e.code === 'KeyT') skip();
        return;
      }
      if (screen === 'title') { if (e.code !== 'Tab' && !document.activeElement?.href) { e.preventDefault(); begin(); } return; } // any key
      if (e.code === 'Escape') {
        if (mode === 'dossier') { click(); goBack(); }
        else if (mode === 'map') document.querySelector('[data-key=Esc]')?.click();
        else if (screen) { click(); openScreen(screen === 'showcase' ? 'cars' : null); }
        else if (mode === 'paused') { click(); set({ mode: 'driving' }); }
      } else if (e.code === 'Tab' && mode === 'map') { e.preventDefault(); set({ mode: 'driving', mapFrom: null }); }
      else if (e.code === 'KeyQ') document.querySelector('[data-key=Q]')?.click();
      else if (/^Arrow/.test(e.code)) { // walk the open menu: a row goes sideways too, and stops at its ends
        const row = document.querySelector('[data-menu=row]'), back = e.code === 'ArrowUp' || e.code === 'ArrowLeft';
        if (!row && /Left|Right/.test(e.code)) return;
        const items = [...document.querySelectorAll('[data-menu] button, [data-menu] a, [data-menu] input, [data-menu] [role=spinbutton]')], at = items.indexOf(document.activeElement);
        if (!items.length) return;
        e.preventDefault();
        if (row && at < 0) row.querySelector('.on').focus(); else items[row ? Math.max(0, Math.min(items.length - 1, at + (back ? -1 : 1))) : (at + (back ? -1 : 1) + items.length) % items.length].focus();
      }
    };
    const up = (e) => { const m = MAP[e.code]; if (m) { held.delete(m); apply(); if (m === 'nitro') rig.input.nitro = false; } if (e.code === 'KeyB') rig.lookBack = false; };
    const blur = () => { if (get().mode === 'driving') leave('paused'); };
    const move = (e) => {
      const { settings, mode } = get();
      if (!settings.mouse || mode !== 'driving') return;
      rig.orbit = Math.max(-2.6, Math.min(2.6, rig.orbit - e.movementX * 0.006 * settings.sensitivity)); rig.orbitIdle = 1.4;
    };
    const hide = () => { if (document.hidden) blur(); }, first = () => startAudio();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    window.addEventListener('mousemove', move); window.addEventListener('pointerdown', first); window.addEventListener('pointerup', first); window.addEventListener('keydown', first); document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur);
      window.removeEventListener('mousemove', move); window.removeEventListener('pointerdown', first); window.removeEventListener('pointerup', first); window.removeEventListener('keydown', first); document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', save);
    };
  }, []);
}

// A phone plays in full screen, on its side. Browsers only allow that from a tap, so every tap asks again if it has been left. nfs.css turns the page where a browser cannot.
function useFullScreen() {
  useEffect(() => {
    if (!canFill) return;
    const fill = (e) => { if (!document.fullscreenElement && !e.target.closest('a')) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); };
    const left = () => { if (!document.fullscreenElement && get().mode === 'driving') leave('paused'); };
    window.addEventListener('click', fill, true); document.addEventListener('fullscreenchange', left);
    return () => { window.removeEventListener('click', fill, true); document.removeEventListener('fullscreenchange', left); };
  }, []);
}

export default function App() {
  const mode = useGame((s) => s.mode), perf = useGame((s) => s.settings.perf), turning = useGame((s) => s.turning), card = useGame((s) => s.card), back = useGame((s) => s.back), screen = useGame((s) => s.screen), calm = useGame((s) => s.settings.reduced);
  const [fonts, setFonts] = useState(false), [broken, setBroken] = useState(!hasWebGL);
  useControls(); useFullScreen(); useEffect(startGamepad, []);
  useEffect(() => { // signs are painted onto canvases, so the faces and the photographs on the billboards have to be ready first
    const go = () => setFonts(true);
    Promise.race([Promise.all([document.fonts.load('900 40px "Hanken Grotesk"'), document.fonts.load('40px "Rockport HUD"'), new Promise((r) => { const i = new Image(); i.onload = () => { rig.ads = i; r(); }; i.onerror = r; i.src = '/nfs-ads.webp'; })]), new Promise((r) => setTimeout(r, 2500))]).then(go, go);
  }, []);
  useEffect(() => { if (broken) set({ mode: 'menu' }); }, [broken]);
  return (
    <div className={`nfs ${calm ? 'calm' : ''} ${isTouch ? 'touch' : ''}`} data-mode={mode} data-front={mode === 'menu' || (mode === 'dossier' && back === 'menu') ? screen ?? 'main' : undefined} data-turning={turning || undefined}>
      {!broken && fonts && <div className="stage"><Boundary onFail={() => setBroken(true)}><Suspense fallback={null}><Game /></Suspense></Boundary></div>}
      {(mode === 'boot' || card?.loading) && <LightBar over={!!card} />}
      {mode === 'menu' && <MainMenu canDrive={!broken} why="Driving needs WebGL 2, which this browser has turned off." />}
      {mode === 'driving' && <Hud />}
      {mode === 'paused' && <PauseMenu />}
      {mode === 'map' && <WorldMap />}
      {mode === 'dossier' && <Dossier />}
      {perf && !broken && mode !== 'boot' && <Perf />}
      {card?.lines && <Card card={card} />}
    </div>
  );
}
