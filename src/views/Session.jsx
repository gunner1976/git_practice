import { useEffect, useRef, useState } from 'react';
import { addEvents } from '../lib/store.js';
import { mmss } from '../ui.jsx';

// Runs a practice session.
//  timed: exam conditions. Countdown, no feedback until the end, can move freely.
//  untimed (drills): pick an answer, check it, see every explanation, then continue.
export default function Session({ bank, spec, onDone, onQuit }) {
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState({});
  const [struck, setStruck] = useState({});
  const [flagged, setFlagged] = useState({});
  const [checked, setChecked] = useState({});
  const [secs, setSecs] = useState({});
  const [elapsed, setElapsed] = useState(0);
  const [pane, setPane] = useState('question');
  const [showNav, setShowNav] = useState(false);
  const [ask, setAsk] = useState(null); // 'quit' | 'finish': on-page confirmation
  const finished = useRef(false);

  const qid = spec.items[idx];
  const q = bank.questions[qid];
  const passage = q.passageId ? bank.passages[q.passageId] : null;
  const prevPassage = idx > 0 ? bank.questions[spec.items[idx - 1]].passageId : null;
  const remaining = spec.timed ? spec.limitSeconds - elapsed : null;

  // When a new passage starts, show it first on small screens.
  useEffect(() => {
    if (passage && passage.id !== prevPassage) setPane('passage');
    else setPane('question');
  }, [qid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const iv = setInterval(() => {
      if (document.hidden) return;
      setElapsed((e) => e + 1);
      setSecs((s) => ({ ...s, [qid]: (s[qid] ?? 0) + 1 }));
    }, 1000);
    return () => clearInterval(iv);
  }, [qid]);

  useEffect(() => {
    if (spec.timed && remaining <= 0 && !finished.current) finish(true);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const unanswered = spec.items.filter((id) => !chosen[id]).length;
  function finish(timeUp = false, confirmed = false) {
    if (finished.current) return;
    if (!timeUp && unanswered && !confirmed) { setAsk('finish'); return; }
    finished.current = true;
    const evts = spec.items.map((id) => [
      'answer',
      { qid: id, chosen: chosen[id] ?? null, correct: chosen[id] === bank.questions[id].answer, seconds: secs[id] ?? 0, sessionId: spec.id, flagged: !!flagged[id] },
    ]);
    evts.push(['session', { id: spec.id, mode: spec.mode, section: spec.section, title: spec.title, timed: spec.timed, limitSeconds: spec.limitSeconds, startedAt: spec.startedAt, finishedAt: Date.now(), qids: spec.items, timeUp }]);
    addEvents(evts);
    onDone(spec.id);
  }

  const pick = (k) => {
    if (checked[qid]) return;
    setChosen((c) => ({ ...c, [qid]: k }));
  };
  const toggleStrike = (k) => setStruck((s) => ({ ...s, [qid]: { ...(s[qid] ?? {}), [k]: !s[qid]?.[k] } }));
  const isLast = idx === spec.items.length - 1;
  const tutor = !spec.timed;
  const revealed = tutor && checked[qid];

  return (
    <div className={`session ${passage ? 'has-passage' : ''}`}>
      <div className="session-bar">
        <button className="btn-text" onClick={() => setAsk('quit')}>Quit</button>
        <button className="session-count" onClick={() => setShowNav((v) => !v)} aria-expanded={showNav}>
          {idx + 1} / {spec.items.length} ▾
        </button>
        <span className={`timer ${spec.timed && remaining < 60 ? 'timer-low' : ''}`} aria-live="off">
          {spec.timed ? mmss(remaining) : mmss(elapsed)}
        </span>
      </div>

      {ask && (
        <div className="confirm-bar" role="alertdialog" aria-live="assertive">
          <span>
            {ask === 'quit'
              ? 'Quit this session? Answers so far will not be saved.'
              : `${unanswered} question${unanswered > 1 ? 's are' : ' is'} unanswered and will be marked wrong.`}
          </span>
          <div className="row-actions">
            <button className="btn small" onClick={() => setAsk(null)}>{ask === 'quit' ? 'Keep going' : 'Go back'}</button>
            <button className="btn small primary" onClick={() => (ask === 'quit' ? onQuit() : finish(false, true))}>{ask === 'quit' ? 'Quit' : 'Finish anyway'}</button>
          </div>
        </div>
      )}

      {showNav && (
        <div className="qnav">
          {spec.items.map((id, i) => (
            <button key={id} className={`qnav-cell ${i === idx ? 'current' : ''} ${chosen[id] ? 'answered' : ''} ${flagged[id] ? 'flagged' : ''}`} onClick={() => { setIdx(i); setShowNav(false); }}>
              {i + 1}
            </button>
          ))}
        </div>
      )}

      {passage && (
        <div className="pane-tabs">
          <button className={pane === 'passage' ? 'active' : ''} onClick={() => setPane('passage')}>Passage</button>
          <button className={pane === 'question' ? 'active' : ''} onClick={() => setPane('question')}>Question</button>
        </div>
      )}

      <div className="session-body">
        {passage && (
          <article className={`passage ${pane === 'passage' ? 'show' : ''}`}>
            {passage.title && <h3>{passage.title}</h3>}
            {passage.body.split('\n\n').map((para, i) => <p key={i}>{para}</p>)}
            {passage.attribution && <p className="muted small">{passage.attribution}</p>}
            <button className="btn primary only-mobile" onClick={() => setPane('question')}>Go to question →</button>
          </article>
        )}

        <div className={`question ${pane === 'question' || !passage ? 'show' : ''}`}>
          <div className="q-meta">
            <span>{q.section === 'CARS' ? q.type : q.topic}</span>
            <button className={`flag ${flagged[qid] ? 'on' : ''}`} onClick={() => setFlagged((f) => ({ ...f, [qid]: !f[qid] }))} aria-pressed={!!flagged[qid]}>
              {flagged[qid] ? '⚑ Flagged' : '⚐ Flag'}
            </button>
          </div>
          <p className="stem">{q.stem}</p>
          <ul className="options">
            {Object.entries(q.options).map(([k, text]) => {
              const isChosen = chosen[qid] === k;
              const cls = [
                'option',
                isChosen && 'chosen',
                struck[qid]?.[k] && 'struck',
                revealed && k === q.answer && 'correct',
                revealed && isChosen && k !== q.answer && 'wrong',
              ].filter(Boolean).join(' ');
              return (
                <li key={k} className={cls}>
                  <button className="option-main" onClick={() => pick(k)} aria-pressed={isChosen}>
                    <b className="opt-key">{k}</b>
                    <span>{text}</span>
                  </button>
                  {!revealed && (
                    <button className="strike" onClick={() => toggleStrike(k)} aria-label={`Cross out ${k}`} title="Cross out">✕</button>
                  )}
                  {revealed && <p className="explain">{q.explanations[k]}</p>}
                </li>
              );
            })}
          </ul>

          <div className="q-actions">
            <button className="btn" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>← Back</button>
            {tutor && !checked[qid] ? (
              <button className="btn primary" disabled={!chosen[qid]} onClick={() => setChecked((c) => ({ ...c, [qid]: true }))}>Check</button>
            ) : isLast ? (
              <button className="btn primary" onClick={() => finish()}>Finish</button>
            ) : (
              <button className="btn primary" onClick={() => setIdx(idx + 1)}>Next →</button>
            )}
          </div>
          {spec.timed && !isLast && <button className="btn-text end-early" onClick={() => finish()}>End section and review</button>}
        </div>
      </div>
    </div>
  );
}
