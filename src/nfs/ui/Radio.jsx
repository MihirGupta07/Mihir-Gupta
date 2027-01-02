// The radio: turn to a station, or look for a song and play it. The songs are on Audius: see tunes.js
import { useRef, useState } from 'react';
import { useGame, get, setSetting, openScreen } from '../store';
import { click, confirm, STATIONS } from '../audio';
import { DIAL, search, pick, drop, skip } from '../tunes';
import { isTouch } from '../touch';
import { Gothic } from './Ink';
import { Hints } from './Menus';

const time = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const hover = (e) => { if (!isTouch && document.activeElement?.tagName !== 'INPUT') e.currentTarget.focus({ preventScroll: true }); };

function Song({ song, on, kept }) {
  return (
    <li className={on ? 'on' : ''}>
      <button onClick={() => { confirm(); pick(song); }} onMouseEnter={hover} aria-label={`Play ${song.title} by ${song.by}`}><b>{song.title}</b><span>{song.by}</span><em>{on ? 'Playing' : time(song.len)}</em></button>
      {kept && <button className="drop" onClick={() => { click(); drop(song.id); }} aria-label={`Take ${song.title} off My Station`}>×</button>}
    </li>
  );
}
export default function Radio() {
  const station = useGame((s) => s.settings.station), song = useGame((s) => s.song), tuning = useGame((s) => s.tuning), mine = useGame((s) => s.mine);
  const [text, setText] = useState(''), [found, setFound] = useState(null), asked = useRef(0), st = STATIONS[station]; // found: null, wait, fail or the songs
  const look = async (e) => {
    e.preventDefault(); const q = text.trim(), n = ++asked.current; if (!q) return setFound(null);
    confirm(); setFound('wait'); if (isTouch) document.activeElement?.blur();
    const got = await search(q).catch(() => 'fail'); if (n === asked.current) setFound(got);
  };
  const list = Array.isArray(found) ? found : mine, [top, low] = !st ? ['Radio off', 'Engine only'] : song ? [song.title, song.by] : [st.name, tuning === 'on' ? 'Tuning in...' : tuning ? (st.mine ? 'Search for a song to fill it' : 'No signal. Try another station') : st.track];
  return (
    <div className={`sheetpage page radio ${get().mode === 'paused' ? 'dark' : ''}`} role="dialog" aria-label="Radio">
      <Gothic>radio</Gothic>
      <div className="panels" data-menu>
        <section className="hatched find">
          <form onSubmit={look} role="search"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Song or artist" aria-label="Song or artist" maxLength={80} enterKeyHint="search" autoComplete="off" spellCheck="false" autoFocus={!isTouch} /><button onMouseEnter={hover}>Search</button></form>
          <h2 role="status">{found === 'wait' ? 'Searching...' : found === 'fail' ? 'No answer from Audius. Try again in a moment.' : Array.isArray(found) ? (found.length ? `${found.length} songs found` : 'Nothing found. Try fewer words.') : mine.length ? 'My Station' : 'What you play is kept on My Station'}{Array.isArray(found) && mine.length > 0 && <button onClick={() => { click(); setText(''); setFound(null); }}>My Station</button>}</h2>
          <ul>{found !== 'wait' && found !== 'fail' && list.map((t) => <Song key={t.id} song={t} on={song?.id === t.id} kept={list === mine} />)}</ul>
        </section>
        <section className="hatched stations">
          <div className="now" aria-live="polite"><b>{top}</b><span>{low}</span>{song && <p><button onClick={() => { click(); skip(); }}>Next song</button><a href={song.link} target="_blank" rel="noreferrer">On Audius</a></p>}</div>
          {DIAL.map((i) => <button key={i} className={`opt ${i === station ? 'on' : ''}`} aria-pressed={i === station} onMouseEnter={hover} onClick={() => { confirm(); setSetting('station', i); }}><span>{STATIONS[i]?.name ?? 'Off'}</span><b>{STATIONS[i]?.track ?? 'Engine only'}</b></button>)}
        </section>
      </div>
      <div className="hints"><Hints list={[['Esc', 'Back', () => { click(); openScreen(null); }]]} /></div>
      <p className="foot">Songs come from <a href="https://audius.co" target="_blank" rel="noreferrer">Audius</a> and belong to their artists; some have strong language. Searching, or picking one of its stations, connects you to Audius. The first three stations are made by this page.</p>
    </div>
  );
}
