import { useEffect, useMemo, useRef } from 'react';
import { roads, placeById, DISTRICTS, PLACES } from '../city';
import { rig, get, set, useGame, save, listed, openDossier, openPlace } from '../store';
import { STATIONS } from '../audio';
import { roadName } from '../physics';

const MM = 200, K = 0.5; // minimap size in px, px per metre
function roadSheet() { // the whole network painted once, then rotated under the car
  const c = document.createElement('canvas'); c.width = c.height = 1500 * K;
  const g = c.getContext('2d'); g.translate(750 * K, 750 * K); g.scale(K, K); g.lineJoin = g.lineCap = 'round';
  for (const [grow, col] of [[8, 'rgba(12,11,9,.9)'], [0, null]]) for (const r of [...roads].reverse()) {
    g.strokeStyle = col ?? (r.kind === 'highway' ? '#e8b04a' : '#d8cfbb'); g.lineWidth = r.hw * 2 + grow;
    g.beginPath(); r.samples.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z))); g.stroke();
  }
  return c;
}

function Minimap() {
  const ref = useRef(), sheet = useMemo(roadSheet, []);
  useEffect(() => {
    let id; const g = ref.current.getContext('2d'), dpr = 2, R = MM / 2;
    const draw = () => {
      id = requestAnimationFrame(draw);
      const c = rig.car, { found, waypoint } = get(), z = 1.5 - Math.min(0.6, Math.abs(c.vf) / 110);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, MM, MM);
      g.save(); g.beginPath(); g.arc(R, R, R - 4, 0, 7); g.clip();
      g.fillStyle = 'rgba(24,21,16,.72)'; g.fillRect(0, 0, MM, MM);
      g.translate(R, R + 24); g.scale(z, z); g.rotate(c.yaw - Math.PI); g.translate(-c.x * K, -c.z * K);
      g.drawImage(sheet, -750 * K, -750 * K);
      if (rig.path) { g.strokeStyle = '#3f8bff'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); rig.path.forEach((p, i) => (i ? g.lineTo(p.x * K, p.z * K) : g.moveTo(p.x * K, p.z * K))); g.stroke(); }
      g.restore();
      const cs = Math.cos(c.yaw - Math.PI), sn = Math.sin(c.yaw - Math.PI);
      for (const p of PLACES) {
        const on = waypoint === p.id, seen = found.includes(p.id);
        if (p.hidden && !seen) continue;
        const dx = (p.x - c.x) * K * z, dy = (p.z - c.z) * K * z; let x = dx * cs - dy * sn, y = dx * sn + dy * cs + 24;
        const d = Math.hypot(x, y), m = R - 12;
        if (d > m) { if (!on) continue; x *= m / d; y *= m / d; }
        g.fillStyle = on ? '#3f8bff' : seen ? '#8f7a4e' : '#ffb01f'; g.strokeStyle = '#14110c'; g.lineWidth = 2;
        g.beginPath(); g.arc(R + x, R + y, on ? 7 : 5, 0, 7); g.fill(); g.stroke();
      }
      g.fillStyle = '#fff'; g.strokeStyle = '#14110c'; g.lineWidth = 2; g.beginPath(); g.moveTo(R, R + 13); g.lineTo(R + 8, R + 33); g.lineTo(R, R + 28); g.lineTo(R - 8, R + 33); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#e9dfc9'; g.lineWidth = 3; g.beginPath(); g.arc(R, R, R - 3, 0, 7); g.stroke();
    };
    draw(); return () => cancelAnimationFrame(id);
  }, [sheet]);
  return <canvas ref={ref} className="minimap" width={MM * 2} height={MM * 2} aria-hidden="true" />;
}

const polar = (a, r) => [120 + Math.cos(a) * r, 120 + Math.sin(a) * r];
const A0 = Math.PI * 0.75, A1 = Math.PI * 2.05; // dial sweep
const arc = (a, b, r) => { const [x, y] = polar(a, r), [u, v] = polar(b, r); return `M${x} ${y}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${u} ${v}`; };
function Dial() {
  const needle = useRef(), speed = useRef(), gear = useRef(), nitro = useRef(), root = useRef();
  useEffect(() => {
    let id; const len = nitro.current.getTotalLength(); nitro.current.style.strokeDasharray = len;
    const draw = () => {
      id = requestAnimationFrame(draw); const c = rig.car, v = Math.round(Math.hypot(c.vx, c.vz) * 3.6);
      needle.current.setAttribute('transform', `rotate(${((A0 + c.rpm * (A1 - A0)) * 180) / Math.PI} 120 120)`);
      speed.current.textContent = v; gear.current.textContent = c.gear === 0 ? 'R' : v < 1 && !rig.input.gas ? 'N' : c.gear;
      nitro.current.style.strokeDashoffset = len * (1 - c.nitro);
      root.current.classList.toggle('boost', c.boosting);
    };
    draw(); return () => cancelAnimationFrame(id);
  }, []);
  return (
    <svg ref={root} className="dial" viewBox="0 0 240 240" role="img" aria-label="Speedometer">
      <circle cx="120" cy="120" r="108" className="face" />
      <path d={arc(A0 + (A1 - A0) * 0.86, A1, 97)} className="red" />
      {Array.from({ length: 41 }, (_, i) => { const a = A0 + ((A1 - A0) * i) / 40, big = i % 5 === 0, [x, y] = polar(a, 101), [u, v] = polar(a, big ? 87 : 94); return <line key={i} x1={x} y1={y} x2={u} y2={v} className={big ? 'big' : ''} />; })}
      {Array.from({ length: 9 }, (_, i) => { const [x, y] = polar(A0 + ((A1 - A0) * i) / 8, 75); return <text key={i} x={x} y={y + 5} className="tick">{i}</text>; })}
      <path d={arc(A0, A1, 113)} className="nosbed" /><path ref={nitro} d={arc(A0, A1, 113)} className="nos" />
      <g ref={needle}><path d="M108 117.5L212 119.4V120.6L108 122.5Z" className="needle" /></g>
      <circle cx="120" cy="120" r="9" className="hub" />
      <text ref={gear} x="120" y="92" className="gear">N</text>
      <text ref={speed} x="196" y="196" className="speed">0</text>
      <text x="198" y="215" className="unit">km/h</text>
    </svg>
  );
}

const Key = ({ children }) => <kbd>{children}</kbd>;
function Tutorial() {
  const on = useGame((s) => s.tutorial);
  useEffect(() => {
    if (!on) return;
    let moved = 0; const id = setInterval(() => { if (Math.abs(rig.car.vf) > 5 && (moved += 0.5) > 11) { set({ tutorial: false }); save(); } }, 500);
    return () => clearInterval(id);
  }, [on]);
  if (!on) return null;
  return (
    <div className="tutorial">
      <div><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key> Drive</div>
      <div><Key>Space</Key> Handbrake</div>
      <div><Key>Shift</Key> Nitrous</div>
      <div><Key>Tab</Key> Map</div>
      <p>Pull up to any amber beam to see what is inside.</p>
    </div>
  );
}

function Street() {
  const ref = useRef();
  useEffect(() => { const id = setInterval(() => { if (ref.current) ref.current.textContent = roadName(rig.car); }, 400); return () => clearInterval(id); }, []);
  return <span ref={ref} />;
}

export default function Hud() {
  const district = useGame((s) => s.district), near = useGame((s) => s.near), toast = useGame((s) => s.toast), found = useGame((s) => s.found), minimap = useGame((s) => s.minimap), station = useGame((s) => s.settings.station), waypoint = useGame((s) => s.waypoint);
  const place = near && placeById[near], st = STATIONS[station];
  return (
    <div className="hud">
      <div className="radio" key={`r${station}`}><b>{st ? st.name : 'Radio off'}</b><span>{st ? st.track : 'Engine only'} · N to change</span></div>
      <div className="district" key={district}>
        <b>{DISTRICTS[district]?.name}</b><Street />
        <em>{found.filter((id) => !placeById[id].hidden).length} of {listed.length} found</em>
      </div>
      <div className="express">
        <button onClick={() => openDossier('resume')}>Résumé</button><button onClick={() => openDossier('contact')}>Contact</button>
      </div>
      {toast && <div className="toast" key={toast.key} role="status"><span>{toast.kicker}</span><b>{toast.title}</b></div>}
      {place && <button className="prompt" onClick={() => openPlace(place.id)}><Key>E</Key><span><b>{place.name}</b>Pull in</span></button>}
      {minimap && <Minimap />}
      {waypoint && minimap && <p className="heading">To {placeById[waypoint].name}</p>}
      <Dial />
      <Tutorial />
    </div>
  );
}
