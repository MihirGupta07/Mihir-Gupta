import { useEffect, useRef } from 'react';
import posthog from 'posthog-js';
import { ArrowDown, ArrowUp, Compass, Flame, HelpCircle, Map as MapIcon, Maximize2, MessageCircle, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { PERSONAL_INFO, EXPERIENCE } from '@/data/constants';
import { useWorld, setState, getState, rig, unlocked } from '../store';
import { DESTINATIONS, ISLANDS, BRIDGES, SECRET_BRIDGE, RINGS, islandById, destById, SECRET, lanternSeat, lanternAt } from '../data';
import { travelTo, travelToPoint, openPanel, interact, tourGo, TOUR_STOPS, askKeeper, bestTime } from '../actions';
import { setAudio } from '../audio';
import { CREDITS } from '../assets/manifest';

const TOUR = TOUR_STOPS;
const startTour = () => {
  if (import.meta.env.VITE_POSTHOG_KEY && import.meta.env.VITE_POSTHOG_HOST) {
    posthog.capture('guided_tour_started');
  }
  tourGo(0);
};

// Bounds of the playable map, in world units
const MAP = { x0: -125, x1: 62, z0: -152, z1: 30 };
const mx = (x) => x - MAP.x0;
const mz = (z) => z - MAP.z0;
const SHORT = { landing: 'Landing', tower: 'About', nexus: 'Projects', citadel: 'Experience', observatory: 'Research', beacon: 'Contact' };

// One map, two sizes: the corner minimap, and the full map (M) where clicking anywhere flies you there.
function MapSvg({ big }) {
  const svg = useRef(), me = useRef(), embersPath = useRef(), ring = useRef(), lanternsPath = useRef();
  const visited = useWorld((s) => s.visited);
  const bridge = useWorld((s) => unlocked('bridge', s.embers));
  const race = useWorld((s) => s.race);
  useEffect(() => {
    let raf;
    const v = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
    const tick = () => {
      const notes = getState().lanterns.slice(0, 80);
      lanternsPath.current?.setAttribute('d', notes.map((n, k) => {
        const p = lanternAt(lanternSeat(n.id, k), rig.time, k, v);
        return `M${mx(p.x).toFixed(1)} ${mz(p.z).toFixed(1)}h.01`;
      }).join(''));
      me.current?.setAttribute('transform', `translate(${mx(rig.pos.x)} ${mz(rig.pos.z)}) rotate(${(-rig.yaw * 180) / Math.PI})`);
      embersPath.current?.setAttribute('d', rig.trail.map((p) => `M${mx(p.x).toFixed(1)} ${mz(p.z).toFixed(1)}h.01`).join(''));
      const [x, , z] = RINGS[getState().race?.next ?? 0];
      ring.current?.setAttribute('transform', `translate(${mx(x)} ${mz(z)})`);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  const flyTo = (e) => {
    if (!big) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    setState({ bigMap: false });
    travelToPoint(pt.x + MAP.x0, pt.y + MAP.z0);
  };
  const go = (e, id) => { e.stopPropagation(); setState({ bigMap: false }); travelTo(id); };
  const bridges = bridge ? [...BRIDGES, SECRET_BRIDGE] : BRIDGES;
  return (
    <svg ref={svg} viewBox={`0 0 ${MAP.x1 - MAP.x0} ${MAP.z1 - MAP.z0}`} onClick={flyTo} className={big ? 'map__svg map__svg--big' : 'map__svg'}>
      <defs>
        <radialGradient id="map-cone"><stop offset="0" stopColor="#fff8ea" stopOpacity="0.35" /><stop offset="1" stopColor="#fff8ea" stopOpacity="0" /></radialGradient>
      </defs>
      {bridges.map(([a, b]) => (
        <line key={a + b} x1={mx(islandById[a].x)} y1={mz(islandById[a].z)} x2={mx(islandById[b].x)} y2={mz(islandById[b].z)} className={b === 'darkroom' ? 'minimap__path minimap__path--secret' : 'minimap__path'} />
      ))}
      {ISLANDS.map((i) => {
        const d = DESTINATIONS.find((d) => d.island === i.id);
        if (i.id === SECRET.island) {
          const seen = visited.includes(SECRET.id) || bridge;
          return seen
            ? <g key={i.id} className="minimap__dest" onClick={(e) => go(e, SECRET.id)}><title>{SECRET.name}</title><circle cx={mx(i.x)} cy={mz(i.z)} r={i.r} fill={SECRET.color} opacity="0.8" /></g>
            : <text key={i.id} x={mx(i.x)} y={mz(i.z) + 3} className="minimap__q">?</text>;
        }
        return (
          <g key={i.id} className={d ? 'minimap__dest' : undefined} onClick={d ? (e) => go(e, d.id) : undefined}>
            {d && <title>{d.name}</title>}
            <circle cx={mx(i.x)} cy={mz(i.z)} r={i.r} fill={d ? d.color : '#5A5370'} opacity={d ? (visited.includes(d.id) ? 0.95 : 0.55) : 0.35} />
            {d && visited.includes(d.id) && <circle cx={mx(i.x)} cy={mz(i.z)} r={i.r + 2} className="minimap__visited" />}
            {big && d && <text x={mx(i.x)} y={mz(i.z) + i.r + 7} className="minimap__label">{SHORT[i.id]}</text>}
          </g>
        );
      })}
      <path ref={lanternsPath} className="minimap__lanterns" />
      <path ref={embersPath} className="minimap__embers" />
      <g ref={ring}><circle r="3" className={race ? 'minimap__ring minimap__ring--on' : 'minimap__ring'} /></g>
      <g ref={me}>
        <path d="M0 0 L-12 -26 A28 28 0 0 1 12 -26 Z" fill="url(#map-cone)" />
        <path d="M0 -5 L3.6 4 L0 2.2 L-3.6 4 Z" className="minimap__me" />
      </g>
      <text x={MAP.x1 - MAP.x0 - 6} y="10" className="minimap__n">N</text>
    </svg>
  );
}

function Minimap() {
  const open = useWorld((s) => s.map ?? true);
  if (!open) return null;
  return (
    <div className="minimap">
      <MapSvg />
      <button className="minimap__expand" onClick={() => setState({ bigMap: true })} aria-label="Open the full map (M)" title="Full map (M)"><Maximize2 size={13} /></button>
    </div>
  );
}

function BigMap() {
  const open = useWorld((s) => s.bigMap);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setState({ bigMap: false });
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;
  return (
    <div className="bigmap" role="dialog" aria-label="Map" onClick={() => setState({ bigMap: false })}>
      <div className="bigmap__card" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>The Archipelago</h2>
          <button className="btn-text" onClick={() => setState({ bigMap: false })}>Close · Esc</button>
        </header>
        <MapSvg big />
        <p className="bigmap__legend">
          <span><i className="lg lg--me" /> You</span>
          <span><i className="lg lg--ember" /> Embers</span>
          <span><i className="lg lg--ring" /> Next ring</span>
          <span><i className="lg lg--lantern" /> Lanterns</span>
          <span>Click a place, or anywhere, to fly there</span>
        </p>
      </div>
    </div>
  );
}

// Flying beside the Citadel: which chapter of the career you're level with.
function ClimbCard() {
  const id = useWorld((s) => (s.panel ? null : s.climb));
  const e = EXPERIENCE.find((x) => x.id === id);
  if (!e) return null;
  const k = EXPERIENCE.indexOf(e);
  return (
    <div className="climb" style={{ '--c': destById.experience.color }} role="status">
      <p className="tour__n">Chapter {EXPERIENCE.length - k} / {EXPERIENCE.length}</p>
      <h2>{e.title}</h2>
      <p>{e.company} · {e.period}</p>
      <p className="climb__hint">{k > 0 ? 'Fly up (Space) for the next chapter' : 'The current chapter'} · <button className="btn-text" onClick={() => openPanel('experience')}>Read it all</button></p>
    </div>
  );
}

function RaceTimer() {
  const race = useWorld((s) => s.race);
  const t = useRef();
  useEffect(() => {
    if (!race) return;
    let raf;
    const tick = () => { if (t.current) t.current.textContent = `${(performance.now() / 1000 - race.start).toFixed(1)}s`; raf = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [race]);
  const best = bestTime();
  if (!race) return null;
  return (
    <p className="race" role="status">
      Ring {race.next + 1} / {RINGS.length} · <span ref={t} />{best && <span className="race__best"> · best {best.toFixed(2)}s</span>}
    </p>
  );
}

function LanternCard() {
  const note = useWorld((s) => s.lantern);
  if (!note) return null;
  return (
    <div className="tour lantern-card" style={{ '--c': '#FFB45A' }} role="status">
      <p className="tour__n">A lantern from {note.name || 'a passing visitor'}{note.at && ` · ${new Date(note.at).toLocaleDateString()}`}</p>
      <p className="lantern-card__msg">{note.message}</p>
      <div className="tour__actions">
        <button className="btn-text" onClick={() => setState({ lantern: null })}>Let it drift</button>
        <button className="btn-text" onClick={() => { setState({ lantern: null }); openPanel('guestbook'); }}>Leave your own</button>
      </div>
    </div>
  );
}

function Onboarding() {
  const show = useWorld((s) => s.onboarding && !s.panel);
  if (!show) return null;
  const close = () => setState({ onboarding: false });
  return (
    <div className="onboard" role="dialog" aria-labelledby="onboard-t">
      <h2 id="onboard-t">How to explore</h2>
      <dl>
        <div><dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows</dt><dd>Move. Hold <kbd>Shift</kbd> to go faster</dd></div>
        <div><dt><kbd>Space</kbd> / <kbd>Ctrl</kbd> or <kbd>C</kbd></dt><dd>Fly up / down. On a phone, use the arrow buttons</dd></div>
        <div><dt>Drag</dt><dd>Look around</dd></div>
        <div><dt>Scroll / pinch</dt><dd>Move the camera closer or farther</dd></div>
        <div><dt>Click</dt><dd>Travel to any landmark or spot on the ground</dd></div>
        <div><dt><kbd>E</kbd></dt><dd>Discover or enter the island you are on</dd></div>
        <div><dt><kbd>T</kbd></dt><dd>Talk to the wizard flying with you, from anywhere</dd></div>
        <div><dt><kbd>M</kbd> · <kbd>N</kbd> · <kbd>L</kbd></dt><dd>Full map · night sky · leave a lantern</dd></div>
        <div><dt><kbd>Esc</kbd></dt><dd>Close a panel and return to the world</dd></div>
      </dl>
      <p>Prefer to skip the walking? The bar at the top goes straight to every section.</p>
      <div className="onboard__actions">
        <button className="btn-gold" onClick={close} autoFocus>Start exploring</button>
        <button className="btn-text" onClick={startTour}>Take the 60-second tour</button>
      </div>
      <p className="onboard__credits">
        3D models:{' '}
        {CREDITS.map((c, k) => (
          <span key={c.url}>{k > 0 && ' · '}<a href={c.url} target="_blank" rel="noreferrer">{c.what}</a> by {c.who} ({c.license})</span>
        ))}
      </p>
    </div>
  );
}

function TourCard() {
  const step = useWorld((s) => s.tourStep);
  if (step === null) return null;
  const d = destById[TOUR[step]];
  return (
    <div className="tour" style={{ '--c': d.color }} role="status">
      <p className="tour__n">Tour · {step + 1} / {TOUR.length}</p>
      <h2>{d.name}</h2>
      <p>{d.blurb}</p>
      <div className="tour__actions">
        <button className="btn-gold" onClick={() => openPanel(d.id)}>Open {d.section}</button>
        <button className="btn-text" onClick={() => tourGo(step + 1)}>{step + 1 < TOUR.length ? 'Next stop' : 'Finish'}</button>
        <button className="btn-text" onClick={() => setState({ tourStep: null })}>End tour</button>
      </div>
    </div>
  );
}

// Touch-only movement stick (CSS hides it unless the primary pointer is coarse).
const STICK_R = 44;
function Joystick() {
  const knob = useRef();
  const id = useRef(null);
  const set = (x, y) => {
    rig.stick.x = x; rig.stick.y = y;
    if (knob.current) knob.current.style.transform = `translate(${x * STICK_R}px, ${y * STICK_R}px)`;
  };
  const move = (e) => {
    if (e.pointerId !== id.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / STICK_R, y = (e.clientY - r.top - r.height / 2) / STICK_R;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    set(x, y);
  };
  const end = (e) => { if (e.pointerId === id.current) { id.current = null; set(0, 0); } };
  useEffect(() => () => set(0, 0), []);
  return (
    <div className="joystick" aria-hidden="true"
      onPointerDown={(e) => {
        id.current = e.pointerId; rig.travel = null; move(e);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <span ref={knob} className="joystick__knob" />
    </div>
  );
}

// Touch-only fly up/down buttons, held like the stick (CSS hides them unless the primary pointer is coarse).
function LiftButtons() {
  useEffect(() => () => { rig.lift = 0; }, []);
  const hold = (dir) => ({
    onPointerDown: (e) => {
      rig.lift = dir; rig.travel = null;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    },
    onPointerUp: () => { rig.lift = 0; },
    onPointerCancel: () => { rig.lift = 0; },
    onContextMenu: (e) => e.preventDefault(), // a long press would otherwise open the menu mid-flight
  });
  return (
    <div className="lift">
      <button type="button" aria-label="Fly up" {...hold(1)}><ArrowUp size={24} aria-hidden /></button>
      <button type="button" aria-label="Fly down" {...hold(-1)}><ArrowDown size={24} aria-hidden /></button>
    </div>
  );
}

export default function Hud({ onClassic }) {
  const phase = useWorld((s) => s.phase);
  const nearby = useWorld((s) => s.nearby);
  const panel = useWorld((s) => s.panel);
  const audio = useWorld((s) => s.audio);
  const tourStep = useWorld((s) => s.tourStep);
  const visitedCount = useWorld((s) => s.visited.filter((v) => TOUR.includes(v)).length);
  const embers = useWorld((s) => s.embers);
  const night = useWorld((s) => s.night);

  useEffect(() => {
    const onKey = (e) => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName) || getState().phase !== 'explore') return;
      if (e.key === 'm' || e.key === 'M') setState((s) => ({ bigMap: !s.bigMap }));
      if (e.key === 'n' || e.key === 'N') setState((s) => ({ night: !s.night }));
      if ((e.key === 'l' || e.key === 'L') && !getState().panel) openPanel('guestbook');
      if ((e.key === 't' || e.key === 'T') && !getState().panel) { e.preventDefault(); askKeeper(); }
      if (e.key === '?' || e.key === 'h') setState((s) => ({ onboarding: !s.onboarding }));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (phase !== 'explore') return null;
  const toggleAudio = () => { setAudio(!audio); setState({ audio: !audio }); };
  const go = (e, id) => { e.preventDefault(); setState({ tourStep: null }); travelTo(id); };

  return (
    <>
      <header className="hud-top">
        <button className="hud-brand" onClick={() => travelTo('home')}>
          <span>{PERSONAL_INFO.name}</span>
          <span className="hud-where" aria-live="polite">{nearby?.name ?? 'Open sky'}</span>
        </button>
        <nav className="hud-nav" aria-label="Destinations">
          {DESTINATIONS.map((d) => (
            <a key={d.id} href={d.id === 'home' ? '#' : `#${d.id}`} style={{ '--c': d.color }}
              aria-current={panel?.type === d.id ? 'page' : undefined} onClick={(e) => go(e, d.id)}>
              {d.section}
            </a>
          ))}
        </nav>
        <div className="hud-tools">
          <button onClick={startTour} title="A guided tour of every island" aria-pressed={tourStep !== null}><Compass size={17} aria-hidden /><span>Tour</span></button>
          <button onClick={() => setState({ bigMap: true })} title="Full map (M)"><MapIcon size={17} aria-hidden /><span>Map</span></button>
          <button onClick={askKeeper} title="Ask the wizard anything (T)"><MessageCircle size={17} aria-hidden /><span>Ask</span></button>
          <button onClick={() => openPanel('guestbook')} title="Leave a lantern for the next visitor (L)"><Flame size={17} aria-hidden /><span>Guestbook</span></button>
          <i className="hud-tools__sep" aria-hidden />
          <button onClick={() => setState({ night: !night })} title="Day / night (N)" aria-pressed={night}>
            {night ? <Moon size={17} aria-hidden /> : <Sun size={17} aria-hidden />}<span>{night ? 'Night' : 'Dusk'}</span>
          </button>
          <button onClick={toggleAudio} title="Ambient sound" aria-pressed={audio}>
            {audio ? <Volume2 size={17} aria-hidden /> : <VolumeX size={17} aria-hidden />}<span>Sound</span>
          </button>
          <button onClick={() => setState({ onboarding: true })} title="Controls (H)"><HelpCircle size={17} aria-hidden /><span>Help</span></button>
        </div>
      </header>

      <p className="hud-progress" aria-label={`${visitedCount} of 5 places discovered`}>
        {TOUR.map((id) => <span key={id} style={{ '--c': destById[id].color }} data-on={getState().visited.includes(id)} />)}
        <span className="hud-progress__t">{visitedCount === 5 ? 'Every region discovered — the Beacon burns brighter' : `${visitedCount}/5 discovered · follow the embers, press E at each island`}</span>
        {embers > 0 && <span className="hud-progress__t hud-embers" key={embers}>✦ {embers}</span>}
      </p>

      {nearby && !panel && nearby.id !== 'home' && tourStep === null && (
        <button className="hud-prompt" style={{ '--c': nearby.color }} onClick={interact}>
          <kbd>E</kbd> {getState().visited.includes(nearby.kind === 'project' ? 'projects' : nearby.id) ? 'Enter' : 'Discover'} <strong>{nearby.name}</strong>
        </button>
      )}

      <button className="hud-classic" onClick={onClassic}>← Classic site</button>
      <Minimap />
      <BigMap />
      <RaceTimer />
      {tourStep === null && <ClimbCard />}
      <LanternCard />
      {!panel && <Joystick />}
      {!panel && <LiftButtons />}
      <TourCard />
      <Onboarding />
    </>
  );
}
