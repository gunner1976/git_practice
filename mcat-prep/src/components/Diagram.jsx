import { useEffect, useRef, useState } from 'react';
import { speak, stopSpeaking } from '../lib/voice.js';

// Step-through diagram: nodes on a grid, arrows between them. "Next" lights up
// each step's parts with a caption; tapping a part shows what it is.
const W = 168, H = 66, CX = 214, RY = 116, PAD = 24;

function layout(d) {
  const groupTop = d.groups?.length ? 30 : 12;
  const pos = {};
  for (const n of d.nodes) pos[n.id] = { x: PAD + n.col * CX, y: PAD + groupTop + n.row * RY };
  return { pos, width: PAD * 2 + (d.cols - 1) * CX + W, height: PAD * 2 + groupTop + (d.rows - 1) * RY + H, groupTop };
}

// Orthogonal connector between two boxes, plus a point for its label.
function route(a, b) {
  const ax = a.x + W / 2, ay = a.y + H / 2, bx = b.x + W / 2, by = b.y + H / 2;
  if (Math.abs(a.y - b.y) < 1) {
    const dir = bx > ax ? 1 : -1;
    const x1 = ax + dir * W / 2, x2 = bx - dir * W / 2;
    return { d: `M${x1} ${ay}H${x2}`, lx: (x1 + x2) / 2, ly: a.y - 7 };
  }
  if (Math.abs(a.x - b.x) < 1) {
    const dir = by > ay ? 1 : -1;
    const y1 = ay + dir * H / 2, y2 = by - dir * H / 2;
    return { d: `M${ax} ${y1}V${y2}`, lx: ax + 8, ly: (y1 + y2) / 2 + 4, side: 'start' };
  }
  const dir = by > ay ? 1 : -1;
  const y1 = ay + dir * H / 2, y2 = by - dir * H / 2;
  const mid = (y1 + y2) / 2;
  return { d: `M${ax} ${y1}V${mid}H${bx}V${y2}`, lx: (ax + bx) / 2, ly: mid - 7 };
}

const KIND = {
  input: { fill: 'var(--t-blue-soft)', rx: 33 },
  output: { fill: 'var(--t-green-soft)', rx: 33 },
  step: { fill: 'var(--surface)', rx: 12 },
  structure: { fill: 'var(--t-violet-soft)', rx: 12 },
  signal: { fill: 'var(--t-orange-soft)', rx: 12 },
  decision: { fill: 'var(--t-gray-soft)', rx: 12, dash: '5 4' },
};

export default function Diagram({ d }) {
  const [step, setStep] = useState(-1); // -1 = overview
  const [picked, setPicked] = useState(null);
  const [narrating, setNarrating] = useState(false);
  const wrap = useRef(null);
  const narr = useRef({ on: false });
  const { pos, width, height, groupTop } = layout(d);
  const s = step >= 0 ? d.steps[step] : null;
  const lit = new Set(s?.show ?? []);
  const isLit = (id) => !s || lit.has(id);

  // Bring the lit parts into view on narrow screens.
  useEffect(() => {
    if (!s || !wrap.current) return;
    const xs = s.show.map((id) => pos[id]?.x ?? 0);
    const scale = wrap.current.scrollWidth / width;
    const left = (Math.min(...xs) - PAD) * scale;
    const right = (Math.max(...xs) + W + PAD) * scale;
    const el = wrap.current;
    if (left < el.scrollLeft || right > el.scrollLeft + el.clientWidth) el.scrollTo({ left: Math.max(0, (left + right) / 2 - el.clientWidth / 2), behavior: 'smooth' });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { narr.current.on = false; stopSpeaking(); }, []);

  async function narrate() {
    if (narrating) { narr.current.on = false; setNarrating(false); stopSpeaking(); return; }
    narr.current = { on: true };
    setNarrating(true);
    for (let i = Math.max(0, step); i < d.steps.length && narr.current.on; i++) {
      setStep(i);
      setPicked(null);
      await speak([`${d.steps[i].title}. ${d.steps[i].text}`]);
    }
    narr.current.on = false;
    setNarrating(false);
  }

  const node = d.nodes.find((n) => n.id === picked);

  return (
    <figure className="diagram">
      <figcaption className="diagram-title">{d.title}</figcaption>
      <div className="diagram-scroll" ref={wrap}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ minWidth: Math.min(width * 0.82, 700) }} role="img" aria-label={d.title}>
          <defs>
            <marker id={`arr-${d.id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="var(--muted)" />
            </marker>
            <marker id={`arr-on-${d.id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="var(--accent)" />
            </marker>
          </defs>
          {(d.groups ?? []).map((g, i) => {
            const x = PAD + g.col * CX - 12, y = PAD + groupTop + g.row * RY - 30;
            const w = (g.cols - 1) * CX + W + 24, h = (g.rows - 1) * RY + H + 42;
            return (
              <g key={i} className="dg-group">
                <rect x={x} y={y} width={w} height={h} rx="16" />
                <text x={x + 14} y={y + 19}>{g.label}</text>
              </g>
            );
          })}
          {d.edges.map((e, i) => {
            const r = route(pos[e.from], pos[e.to]);
            const on = s && lit.has(e.from) && lit.has(e.to);
            const dim = s && !on;
            return (
              <g key={i} className={`dg-edge ${on ? 'on' : ''} ${dim ? 'dim' : ''}`}>
                <path d={r.d} markerEnd={`url(#${on ? 'arr-on-' : 'arr-'}${d.id})`} />
                {e.label && <text x={r.lx} y={r.ly} textAnchor={r.side === 'start' ? 'start' : 'middle'}>{e.label}</text>}
              </g>
            );
          })}
          {d.nodes.map((n) => {
            const p = pos[n.id];
            const k = KIND[n.kind] ?? KIND.step;
            const on = s && lit.has(n.id);
            return (
              <g key={n.id} className={`dg-node ${on ? 'on' : ''} ${isLit(n.id) ? '' : 'dim'} ${picked === n.id ? 'picked' : ''}`}
                role="button" tabIndex={0} aria-label={`${n.label}${n.sub ? `, ${n.sub}` : ''}`}
                onClick={() => setPicked(picked === n.id ? null : n.id)}
                onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setPicked(n.id); } }}>
                <rect x={p.x} y={p.y} width={W} height={H} rx={k.rx} style={{ fill: on ? 'var(--accent-soft)' : k.fill }} strokeDasharray={k.dash} />
                <text x={p.x + W / 2} y={p.y + (n.sub ? 28 : 38)} textAnchor="middle" className="dg-label">{n.label}</text>
                {n.sub && <text x={p.x + W / 2} y={p.y + 47} textAnchor="middle" className="dg-sub">{n.sub}</text>}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="diagram-panel" aria-live="polite">
        {node ? (
          <>
            <b>{node.label}</b>
            <p>{node.detail}</p>
          </>
        ) : s ? (
          <>
            <b>{step + 1}. {s.title}</b>
            <p>{s.text}</p>
          </>
        ) : (
          <p className="muted">Tap <b>Start</b> to walk through it step by step, or tap any part to see what it does.</p>
        )}
      </div>

      <div className="diagram-controls">
        <button className="btn" onClick={() => { setPicked(null); setStep((x) => Math.max(-1, x - 1)); }} disabled={step < 0}>Back</button>
        <div className="dots" aria-label={`Step ${step + 1} of ${d.steps.length}`}>
          {d.steps.map((_, i) => <button key={i} className={i === step ? 'on' : ''} onClick={() => { setPicked(null); setStep(i); }} aria-label={`Step ${i + 1}`} />)}
        </div>
        {step < d.steps.length - 1 ? (
          <button className="btn primary" onClick={() => { setPicked(null); setStep((x) => x + 1); }}>{step < 0 ? 'Start' : 'Next'}</button>
        ) : (
          <button className="btn" onClick={() => { setPicked(null); setStep(-1); }}>Overview</button>
        )}
      </div>
      <button className="narrate" onClick={narrate}>{narrating ? 'Stop narration' : 'Narrate the steps'}</button>
    </figure>
  );
}
