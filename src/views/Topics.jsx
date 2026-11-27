import { useState } from 'react';
import { Card, Status, Bar, pct } from '../ui.jsx';
import { SECTIONS, SECTION_NAMES } from '../lib/bank-core.mjs';
import { estimate, status } from '../lib/mastery.mjs';
import { topicDrill } from '../lib/select.mjs';
import { outline } from '../lib/bank.js';

export default function Topics({ derived, bank, flat, start, go, section: initial }) {
  const [section, setSection] = useState(SECTIONS.includes(initial) ? initial : 'BB');
  const [open, setOpen] = useState({});
  const counts = {};
  for (const q of bank.list) {
    const k = q.section === 'CARS' ? `type|${q.type}` : `${q.category}|${q.topic}`;
    counts[k] = (counts[k] ?? 0) + 1;
  }
  const row = (key, label) => {
    const st = derived.mastery[key];
    const n = counts[key] ?? 0;
    const stat = st ? status(st) : 'not started';
    return (
      <li key={key} className="topic-row">
        <div className="topic-name">
          <span>{label}</span>
          <span className="muted small">
            {n ? `${n} question${n > 1 ? 's' : ''}` : 'no questions yet'}
            {st ? ` · ${st.attempts} tried · ${pct(estimate(st).mastery)} est.` : ''}
          </span>
        </div>
        <Status value={stat} />
        <button className="btn small" disabled={!n} onClick={() => start(topicDrill({ bank, derived, key }))}>Drill</button>
      </li>
    );
  };

  const sec = outline.sections.find((s) => s.id === section);

  return (
    <div className="stack">
      <div className="seg" role="tablist">
        {SECTIONS.map((s) => (
          <button key={s} role="tab" aria-selected={s === section} className={s === section ? 'active' : ''} onClick={() => { setSection(s); go('topics', s); }}>
            {s === 'CARS' ? 'CARS' : s === 'BB' ? 'Bio' : s === 'CP' ? 'Chem/Phys' : 'Psych/Soc'}
          </button>
        ))}
      </div>
      <h1 className="page-title">{SECTION_NAMES[section]}</h1>

      {section === 'CARS' ? (
        <>
          {sec.skills.map((sk) => (
            <Card key={sk.id} title={`${sk.id} ${sk.name}`} action={<span className="muted small">{Math.round(sk.weight * 100)}% of section</span>}>
              <ul className="list">{sk.questionTypes.map((t) => row(`type|${t}`, t))}</ul>
            </Card>
          ))}
          <Card title="Passage areas">
            {sec.passageAreas.map((a) => (
              <p key={a.id} className="small"><b>{a.name}</b> ({Math.round(a.weight * 100)}%): {a.disciplines.join(', ')}</p>
            ))}
          </Card>
        </>
      ) : (
        sec.foundationalConcepts.map((fc) => (
          <Card key={fc.id} title={fc.id} className="fc">
            <p className="muted small">{fc.name}</p>
            {fc.categories.map((c) => {
              const topics = flat.topics.filter((t) => t.category === c.id && t.section === section);
              const tried = topics.filter((t) => derived.mastery[t.key]?.attempts).length;
              const isOpen = open[c.id] ?? false;
              return (
                <div key={c.id} className="category">
                  <button className="category-head" onClick={() => setOpen((o) => ({ ...o, [c.id]: !isOpen }))} aria-expanded={isOpen}>
                    <span><b>{c.id}</b> {c.name}</span>
                    <span className="muted small">{tried}/{topics.length} {isOpen ? '▴' : '▾'}</span>
                  </button>
                  <Bar value={tried / topics.length} label={`${tried} of ${topics.length} topics practised`} />
                  {isOpen && <ul className="list">{topics.map((t) => row(t.key, t.topic))}</ul>}
                </div>
              );
            })}
          </Card>
        ))
      )}
    </div>
  );
}
