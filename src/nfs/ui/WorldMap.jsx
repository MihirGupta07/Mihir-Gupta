import { useState } from 'react';
import { roads, DISTRICTS, PLACES, placeById } from '../city';
import { rig, set, turn, useGame, setWaypoint, listed } from '../store';
import { click, confirm } from '../audio';
import { Gothic } from './Ink';
import { Hints } from './Menus';

const path = (r) => r.samples.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(0)} ${p.z.toFixed(0)}`).join('');
const ZONES = { highway: 'M-345 -700H345V-235H-345Z', rosewood: 'M-700 -700H-345V-235H-255V250H-700Z', industrial: 'M700 -700H345V-235H255V250H700Z', downtown: 'M-255 -235H255V250H-255Z', camden: 'M-700 250H700V615Q520 600 380 612T110 610Q100 430 0 402Q-100 430 -110 610Q-260 600 -400 612T-700 600Z' };
const SVG_ROADS = [...roads].reverse().map((r) => [r.name, path(r), r]);

export default function WorldMap() {
  const found = useGame((s) => s.found), waypoint = useGame((s) => s.waypoint), from = useGame((s) => s.mapFrom), [hover, setHover] = useState(null);
  const c = rig.car, shown = PLACES.filter((p) => !p.hidden || found.includes(p.id));
  const go = (id) => { confirm(); setWaypoint(waypoint === id ? null : id); };
  const close = () => { click(); turn(() => set({ mode: from ?? 'driving', mapFrom: null })); };
  return (
    <div className="mapview page" role="dialog" aria-label="World map">
      <svg viewBox="-720 -640 1440 1290" aria-hidden="true">
        {Object.entries(ZONES).map(([k, d]) => <path key={k} d={d} className={`zone ${k}`} />)}
        {SVG_ROADS.map(([, d, r]) => <path key={r.id} d={d} className="kerb" strokeWidth={r.hw * 2 + 9} />)}
        {SVG_ROADS.map(([, d, r]) => <path key={r.id} d={d} className={`road ${r.kind}`} strokeWidth={r.hw * 2} />)}
        {rig.path && waypoint && <path className="route" d={path({ samples: rig.path })} />}
        {Object.entries(DISTRICTS).map(([k, d]) => <text key={k} x={k === 'downtown' ? 0 : d.x} y={k === 'downtown' ? 222 : d.z + (k === 'highway' ? 8 : k === 'camden' ? 90 : 0)} className="zname">{d.name}</text>)}
        {shown.map((p) => (
          <g key={p.id} transform={`translate(${p.x} ${p.z})`} className={`pin ${found.includes(p.id) ? 'seen' : ''} ${waypoint === p.id ? 'on' : ''} ${hover === p.id ? 'hot' : ''}`} onClick={() => go(p.id)} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}>
            <circle r="26" className="hit" /><path d="M0 -17L15 0L0 17L-15 0Z" />
            {(hover === p.id || waypoint === p.id) && <text y="-26">{p.name}</text>}
          </g>
        ))}
        <g transform={`translate(${c.x} ${c.z}) rotate(${180 - (c.yaw * 180) / Math.PI})`} className="you"><path d="M0 -26L17 20L0 10L-17 20Z" /></g>
      </svg>
      <aside>
        <Gothic>world map</Gothic>
        <p>Pick a place to set a route. Nothing is locked, only undiscovered.</p>
        <ol data-menu>
          {shown.map((p) => (
            <li key={p.id}><button className={waypoint === p.id ? 'on' : ''} onClick={() => go(p.id)} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}>
              <b>{p.name}</b><span>{DISTRICTS[p.district].name}</span><em>{waypoint === p.id ? 'Routed' : found.includes(p.id) ? 'Discovered' : 'Undiscovered'}</em>
            </button></li>
          ))}
        </ol>
        <p className="count">{found.filter((id) => !placeById[id].hidden).length} of {listed.length} discovered</p>
        <div className="hints"><Hints list={[['Esc', waypoint ? 'Drive there' : 'Back', close]]} /></div>
      </aside>
    </div>
  );
}
