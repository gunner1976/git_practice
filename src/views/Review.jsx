import { useState } from 'react';
import { addEvent } from '../lib/store.js';
import { Card, mmss, pct, Empty } from '../ui.jsx';
import { masteryKeys } from '../lib/bank-core.mjs';
import { topicDrill } from '../lib/select.mjs';

// One question with her answer, the key, and every explanation.
export function QuestionReview({ q, bank, chosen, seconds, note, showPassage = false, index, go }) {
  const [openPassage, setOpenPassage] = useState(showPassage);
  const [draft, setDraft] = useState(note ?? '');
  const passage = q.passageId ? bank.passages[q.passageId] : null;
  const correct = chosen === q.answer;
  return (
    <div className={`qreview ${chosen == null ? 'skipped' : correct ? 'right' : 'wrong'}`}>
      <div className="q-meta">
        <span>{index != null && <b>{index}. </b>}{q.section === 'CARS' ? `${q.type} · ${q.skill}` : `${q.category} · ${q.topic}`}</span>
        <span>{chosen == null ? 'Skipped' : correct ? '✓ Correct' : '✗ Wrong'}{seconds != null && ` · ${mmss(seconds)}`}</span>
      </div>
      {passage && (
        <button className="btn-text small" onClick={() => setOpenPassage((v) => !v)}>
          {openPassage ? 'Hide passage' : `Show passage: ${passage.title ?? ''}`}
        </button>
      )}
      {openPassage && passage && (
        <div className="passage inline">{passage.body.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div>
      )}
      <p className="stem">{q.stem}</p>
      <ul className="options review">
        {Object.entries(q.options).map(([k, text]) => (
          <li key={k} className={`option ${k === q.answer ? 'correct' : ''} ${k === chosen && k !== q.answer ? 'wrong' : ''}`}>
            <div className="option-main static">
              <b className="opt-key">{k}</b>
              <span>{text}{k === chosen && <em className="yours"> your answer</em>}</span>
            </div>
            <p className="explain">{q.explanations[k]}</p>
          </li>
        ))}
      </ul>
      {go && (
        <div className="row-actions">
          {q.category && <button className="btn small" onClick={() => go('lesson', `L-${q.category}:see`)}>See it visually</button>}
          <button className="btn small" onClick={() => go('tutor', q.id)}>Ask the tutor about this</button>
        </div>
      )}
      <label className="note">
        <span>Why I missed it / what to remember</span>
        <textarea value={draft} rows={2} onChange={(e) => setDraft(e.target.value)} onBlur={() => draft !== (note ?? '') && addEvent('note', { qid: q.id, text: draft })} placeholder="e.g. picked an answer that was true but didn't answer the question" />
      </label>
    </div>
  );
}

export default function Review({ derived, bank, sessionId, go, start }) {
  const [filter, setFilter] = useState('all');
  const session = derived.sessions.find((s) => s.id === sessionId);
  if (!session) return <Empty>Session not found. It may still be syncing.</Empty>;
  const answers = derived.answers.filter((a) => a.sessionId === sessionId);
  const byQ = Object.fromEntries(answers.map((a) => [a.qid, a]));
  const right = answers.filter((a) => a.correct).length;
  const total = answers.reduce((s, a) => s + a.seconds, 0);

  // Per-passage time, and the weakest topic in this session for a follow-up drill.
  const passages = {};
  for (const a of answers) {
    const q = bank.questions[a.qid];
    if (!q.passageId) continue;
    const p = (passages[q.passageId] ??= { title: bank.passages[q.passageId].title, seconds: 0, n: 0, right: 0 });
    p.seconds += a.seconds; p.n++; if (a.correct) p.right++;
  }
  const missesByKey = {};
  for (const a of answers) if (!a.correct) for (const k of masteryKeys(bank.questions[a.qid]).slice(0, 1)) missesByKey[k] = (missesByKey[k] ?? 0) + 1;
  const worstKey = Object.entries(missesByKey).sort((a, b) => b[1] - a[1])[0]?.[0];

  const shown = session.qids.filter((id) => filter === 'all' || (filter === 'wrong' && !byQ[id]?.correct) || (filter === 'flagged' && byQ[id]?.flagged));

  return (
    <div className="stack">
      <Card title={session.title ?? 'Session review'}>
        <div className="tiles">
          <div className="tile"><div className="tile-value">{right}/{answers.length}</div><div className="tile-label">correct ({pct(right / answers.length)})</div></div>
          <div className="tile"><div className="tile-value">{mmss(total)}</div><div className="tile-label">{session.timed ? `of ${mmss(session.limitSeconds)} allowed` : 'total time'}</div></div>
          <div className="tile"><div className="tile-value">{mmss(total / answers.length)}</div><div className="tile-label">per question</div></div>
        </div>
        {session.timeUp && <p className="warn">Time ran out before you finished.</p>}
        {Object.values(passages).length > 0 && (
          <table className="table">
            <thead><tr><th>Passage</th><th>Score</th><th>Time</th></tr></thead>
            <tbody>
              {Object.values(passages).map((p) => (
                <tr key={p.title}><td>{p.title}</td><td>{p.right}/{p.n}</td><td className={session.section === 'CARS' && p.seconds > 600 ? 'over' : ''}>{mmss(p.seconds)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="row-actions">
          {worstKey && <button className="btn" onClick={() => start(topicDrill({ bank, derived, key: worstKey }))}>Drill: {worstKey.split('|')[1]}</button>}
          <button className="btn" onClick={() => go('practice')}>Back to practice</button>
        </div>
      </Card>
      <div className="seg">
        {['all', 'wrong', 'flagged'].map((f) => (
          <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>
        ))}
      </div>
      {shown.length === 0 && <Empty>Nothing here.</Empty>}
      {shown.map((id) => (
        <QuestionReview key={id} q={bank.questions[id]} bank={bank} chosen={byQ[id]?.chosen} seconds={byQ[id]?.seconds} note={derived.notes[id]} index={session.qids.indexOf(id) + 1} go={go} />
      ))}
    </div>
  );
}
