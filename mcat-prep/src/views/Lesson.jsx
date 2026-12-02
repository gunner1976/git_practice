import { useEffect, useState } from 'react';
import { addEvents } from '../lib/store.js';
import { Icon } from '../ui.jsx';
import Diagram from '../components/Diagram.jsx';
import { GRAPHS_BY_CATEGORY } from '../components/Graphs.jsx';
import { speak, stopSpeaking } from '../lib/voice.js';
import { anatomyFor } from '../lib/anatomy.js';

// One topic, three ways in: see it, read it, hear it.
export default function Lesson({ lessons, diagrams, bank, derived, go, lessonId, initialMode }) {
  const lesson = lessons[lessonId];
  const visuals = lesson ? [...(GRAPHS_BY_CATEGORY[lesson.category] ?? []), ...(diagrams[lesson.category] ?? [])] : [];
  const anatomy = lesson ? anatomyFor(lesson.category) : [];
  const [mode, setMode] = useState(initialMode || (visuals.length ? 'see' : 'read'));
  const [playing, setPlaying] = useState(null); // segment index being read aloud
  const [revealed, setRevealed] = useState({});
  useEffect(() => () => stopSpeaking(), []);
  if (!lesson) return <p className="empty">Lesson not found.</p>;

  const play = async (i) => {
    if (playing === i) { stopSpeaking(); setPlaying(null); return; }
    setPlaying(i);
    const seg = lesson.segments[i];
    const res = await speak([`${seg.title}.`, ...seg.paragraphs]);
    setPlaying((p) => (p === i && res !== 'stopped' ? null : p));
  };

  const answer = (q, k) => {
    if (revealed[q.id]) return;
    setRevealed((r) => ({ ...r, [q.id]: k }));
    addEvents([['answer', { qid: q.id, chosen: k, correct: k === q.answer, seconds: 30, sessionId: `read-${lesson.id}`, mode: 'read' }]]);
  };

  return (
    <div className="screen lesson">
      <div className="lesson-head">
        <span className="muted small">{lesson.category} · {lesson.segments.length} parts</span>
        <h2 className="section-title">{lesson.title}</h2>
      </div>

      <div className="mode-tabs" role="tablist">
        {[['see', 'See', 'map'], ['read', 'Read', 'book'], ['listen', 'Listen', 'listen']].map(([id, label, icon]) => (
          <button key={id} role="tab" aria-selected={mode === id} className={mode === id ? 'on' : ''} onClick={() => { stopSpeaking(); setPlaying(null); setMode(id); }}>
            <Icon name={icon} size={18} /> {label}
          </button>
        ))}
      </div>

      {mode === 'see' && anatomy.length > 0 && (
        <div className="anatomy-links">
          <span className="checks-title">Explore in 3D</span>
          <div className="chips">
            {anatomy.map((a) => <a key={a.id} className="chip" href={a.href} target="_blank" rel="noopener noreferrer">{a.label}</a>)}
          </div>
        </div>
      )}
      {mode === 'see' && (
        visuals.length ? visuals.map((V, i) => (typeof V === 'function' ? <V key={`g${i}`} /> : <Diagram key={V.id} d={V} />))
          : <p className="empty">Visuals for this topic are on the way. Try Read or Listen.</p>
      )}

      {mode === 'read' && lesson.segments.map((seg, i) => (
        <article key={i} className="read-seg">
          <div className="read-head"><span className="part">Part {i + 1}</span><h3>{seg.title}</h3></div>
          {seg.paragraphs.map((p, j) => <p key={j}>{p}</p>)}
          <div className="checks">
            <span className="checks-title">Check yourself</span>
            {seg.checks.map((q) => {
              const chosen = revealed[q.id];
              return (
                <div key={q.id} className="check-q">
                  <p className="stem">{q.stem}</p>
                  {['A', 'B', 'C', 'D'].map((k) => (
                    <button key={k} className={`check-opt ${chosen && k === q.answer ? 'correct' : ''} ${chosen === k && k !== q.answer ? 'wrong' : ''}`} onClick={() => answer(q, k)} disabled={!!chosen}>
                      <b>{k}</b><span>{q.options[k]}</span>
                    </button>
                  ))}
                  {chosen && <p className="check-explain">{q.explanations[q.answer]}</p>}
                </div>
              );
            })}
          </div>
        </article>
      ))}

      {mode === 'listen' && (
        <>
          <button className="cta" onClick={() => go('run', lesson.id)}>
            <span className="cta-icon"><Icon name="run" size={26} /></span>
            <span className="cta-text"><b>Run mode with this lesson</b><span>Listen while you run, quiz while you walk</span></span>
            <Icon name="chevron" />
          </button>
          <div className="group-body">
            {lesson.segments.map((seg, i) => (
              <div key={i} className="row">
                <span className="row-icon tone-blue"><Icon name="listen" size={18} /></span>
                <span className="row-main"><span className="row-title">{seg.title}</span><span className="row-sub">Part {i + 1} · about 3 minutes</span></span>
                <button className="play-btn" onClick={() => play(i)}>{playing === i ? 'Stop' : 'Play'}</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
