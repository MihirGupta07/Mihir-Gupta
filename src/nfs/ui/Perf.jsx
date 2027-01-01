// The performance panel: F, or Options. Scene/Game.jsx does the measuring (Meter); this only shows it
import { useEffect, useRef } from 'react';
import { rig, get } from '../store';
import { SPAN, SMOOTH, SLOW, summary } from '../perf';

const ms = (v) => (v === null ? 'n/a' : `${v.toFixed(1)} ms`);
export default function Perf() {
  const graph = useRef(), text = useRef();
  useEffect(() => {
    const show = () => {
      const p = rig.perf, s = summary(p), [fps, says, cpu, gpu, worst, calls, tris, size] = text.current.querySelectorAll('b'), c = document.querySelector('.stage canvas');
      if (!s) { fps.textContent = '-'; says.textContent = 'Measuring'; says.dataset.ok = false; return; } // just switched on, or the city is being rebuilt for another graphics level
      fps.textContent = s.fps; says.textContent = s.says; says.dataset.ok = s.says === 'Smooth';
      cpu.textContent = ms(p.cpu); gpu.textContent = ms(p.gpu); worst.textContent = ms(s.worst); calls.textContent = p.calls; tris.textContent = `${(p.tris / 1e6).toFixed(2)}M`;
      size.textContent = `${c?.width}×${c?.height} ${get().settings.quality === 'high' ? 'High' : 'Low'}`;
      const g = graph.current.getContext('2d'), h = graph.current.height, y = (v) => Math.min(h, (v / (SLOW * 1.5)) * h); g.clearRect(0, 0, SPAN, h);
      for (let i = 0; i < Math.min(p.n, SPAN); i++) { const v = p.frames[(p.n - 1 - i) % SPAN]; g.fillStyle = v > SLOW * 1.05 ? '#e0523f' : v > SMOOTH * 1.3 ? '#e7a51f' : '#b4e01e'; g.fillRect(SPAN - 1 - i, h - y(v), 1, y(v)); }
      g.fillStyle = 'rgba(255, 255, 255, .45)'; for (const v of [SMOOTH, SLOW]) g.fillRect(0, h - y(v), SPAN, 0.5);
    };
    const id = setInterval(show, 250); show(); return () => clearInterval(id);
  }, []);
  return (
    <aside className="perf" aria-label="Performance" ref={text}>
      <p><span><b className="fps">-</b> FPS</span><b className="says">Measuring</b></p>
      <canvas ref={graph} width={SPAN} height="30" />
      <p>Processor<b>-</b></p><p>Graphics<b>-</b></p><p>Slowest<b>-</b></p><p className="more">Draws<b>-</b></p><p className="more">Triangles<b>-</b></p><p>Picture<b>-</b></p>
    </aside>
  );
}
