import { useState } from 'react';
import { Card, Empty } from '../ui.jsx';
import { SECTIONS, SECTION_NAMES } from '../lib/bank-core.mjs';
import { errorRetest } from '../lib/select.mjs';
import { QuestionReview } from './Review.jsx';

export default function Errors({ derived, bank, start, go }) {
  const [section, setSection] = useState('ALL');
  const [open, setOpen] = useState(null);
  const items = derived.errorLog.filter((e) => bank.questions[e.qid] && (section === 'ALL' || bank.questions[e.qid].section === section));
  const lastAnswer = (qid) => [...derived.answers].reverse().find((a) => a.qid === qid);

  return (
    <div className="stack">
      <h1 className="page-title">Error log</h1>
      <p className="muted small">Every question you've missed stays here until you get it right twice in a row on re-tests.</p>
      <div className="seg">
        {['ALL', ...SECTIONS].map((s) => (
          <button key={s} className={s === section ? 'active' : ''} onClick={() => setSection(s)}>{s === 'ALL' ? 'All' : s}</button>
        ))}
      </div>
      {items.length > 0 && (
        <button className="btn primary block" onClick={() => start(errorRetest({ bank, derived, section: section === 'ALL' ? null : section, count: 15 }))}>
          Re-test {Math.min(15, items.length)} of {items.length}
        </button>
      )}
      {items.length === 0 && <Empty>No open errors{section !== 'ALL' ? ` in ${SECTION_NAMES[section]}` : ''}.</Empty>}
      {items.map((e) => {
        const q = bank.questions[e.qid];
        const isOpen = open === e.qid;
        return (
          <Card key={e.qid} className="err">
            <button className="err-head" onClick={() => setOpen(isOpen ? null : e.qid)} aria-expanded={isOpen}>
              <span className="muted small">{q.section} · {q.section === 'CARS' ? q.type : q.topic} · missed {e.misses}× {e.streak === 1 ? '· 1 correct re-test' : ''}</span>
              <span className="err-stem">{q.stem}</span>
              {derived.notes[q.id] && <span className="small note-preview">📝 {derived.notes[q.id]}</span>}
            </button>
            {isOpen && <QuestionReview q={q} bank={bank} chosen={lastAnswer(q.id)?.chosen} note={derived.notes[q.id]} go={go} />}
          </Card>
        );
      })}
    </div>
  );
}
