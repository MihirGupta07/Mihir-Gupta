// Choosing a car, laid out as in 2005: the yard, one car, its name between chevrons and three bars. Showcase puts the camera in your hands.
import { useEffect, useRef } from 'react';
import { rig, useGame, get, set, openScreen, pickCar } from '../store';
import { CARS, CLASSES, carById, bars, step } from '../garage';
import { click, confirm } from '../audio';
import { isTouch, gameX, gameY } from '../touch';
import { Smear, Icon } from './Ink';
import { Hints } from './Menus';

const on = () => get().showing ?? get().settings.car;
const SIDE = { ArrowLeft: ['left', -1], ArrowRight: ['right', 1], ArrowUp: ['up', -1, true], ArrowDown: ['down', 1, true] };
const zoom = (by) => { rig.show.z = Math.min(1.25, Math.max(0.6, rig.show.z * by)); };

export default function Cars() {
  const show = useGame((s) => s.screen === 'showcase'), mine = useGame((s) => s.settings.car), car = carById[useGame((s) => s.showing ?? s.settings.car)], root = useRef(), from = useRef(null);
  const go = (key) => {
    const [name, by, whole] = SIDE[key]; click(); set({ showing: step(on(), by, whole) });
    root.current.querySelector(`[data-go=${name}]`)?.animate([{ filter: 'grayscale(1) brightness(2.6)' }, { filter: 'none' }], 200);
  };
  const accept = () => { confirm(); pickCar(on()); openScreen(null); }, back = () => { click(); openScreen(show ? 'cars' : null); }, look = () => { confirm(); Object.assign(rig.show, { a: 0, h: 0, z: 1 }); openScreen('showcase'); };
  useEffect(() => () => set({ showing: null }), []);
  useEffect(() => {
    const keys = rig.show.keys; root.current.focus({ preventScroll: true });
    const down = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || get().turning) return;
      if (show) { if (SIDE[e.code] || /^Digit[09]$/.test(e.code)) { e.preventDefault(); keys.add(e.code); } return; }
      if (SIDE[e.code]) { e.preventDefault(); if (!e.repeat) go(e.code); }
      else if (e.code === 'Digit3') look();
      else if (e.code === 'Enter' && !e.target.closest?.('button, a')) { e.preventDefault(); accept(); }
    };
    const up = (e) => keys.delete(e.code), drop = () => keys.clear();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', drop);
    return () => { drop(); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', drop); };
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
  const still = (e) => e.preventDefault(); // a click on an arrow leaves the focus alone, so that Enter still accepts
  const arrow = (key, label, cls) => <button className={cls} data-go={SIDE[key][0]} aria-label={label} onMouseDown={still} onClick={() => go(key)} />;
  const title = <><div className="maker"><i className="brackets" />{car.maker}</div><h2 aria-live="polite">{car.name}{car.by && <small>{car.by}</small>}</h2></>;
  return (
    <main className={`front cars ${show ? 'show' : ''}`} ref={root} tabIndex={-1} aria-label={show ? 'Showcase' : 'Select a car'}
      onWheel={(e) => show && zoom(e.deltaY > 0 ? 1.06 : 0.94)}
      onPointerDown={(e) => { from.current = e.target.closest('button') ? null : [gameX(e), gameY(e)]; }}
      onPointerMove={(e) => { const f = from.current; if (!show || !f) return; rig.show.a -= (gameX(e) - f[0]) * 0.008; rig.show.h += (gameY(e) - f[1]) * 0.008; from.current = [gameX(e), gameY(e)]; }}
      onPointerUp={(e) => { const d = from.current && gameX(e) - from.current[0]; from.current = null; if (!show && Math.abs(d) > 40) go(d < 0 ? 'ArrowRight' : 'ArrowLeft'); }} onPointerCancel={() => { from.current = null; }}>
      {show ? <div className="page whole">{title}</div> : <>
        <div className="page band" aria-hidden="true"><Smear /></div>
        <section className="page kind">{arrow('ArrowUp', 'Previous class', 'chev up')}{arrow('ArrowDown', 'Next class', 'chev down')}<i className="tile"><Icon name="cars" /></i><p aria-live="polite">{CLASSES[car.kind]}</p></section>
        <section className="page pick">
          <p className="count">{car.id === mine && <em>Your car</em>}<span>{CARS.indexOf(car) + 1}/{CARS.length}</span></p>
          <div className="name">{arrow('ArrowLeft', 'Previous car', 'chev left')}{title}{arrow('ArrowRight', 'Next car', 'chev')}</div>
          <dl>{bars(car).map((v, i) => <div key={i}><dt>{['Top Speed', 'Acceleration', 'Handling'][i]}</dt><dd style={{ '--v': v }} role="meter" aria-label={['Top Speed', 'Acceleration', 'Handling'][i]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} /></div>)}</dl>
          <p className="spec"><b>{[`${car.kg.toLocaleString('en')} kg`, car.drive === 'all' ? 'All-wheel drive' : 'Rear-wheel drive', `${car.gears.length} gears`, car.air].join(' · ')}</b><span>{car.says}</span></p>
        </section>
      </>}
      <div className="page keys"><Smear /><div className="hints"><Hints list={show ? [['Esc', 'Back', back], ['9', 'Zoom In', () => zoom(0.88)], ['0', 'Zoom Out', () => zoom(1.14)], !isTouch && ['← → ↑ ↓', 'View Car']]
        : [['Esc', 'Back', back], ['Enter', 'Accept', accept], ['3', 'Showcase', look]]} /></div></div>
    </main>
  );
}
