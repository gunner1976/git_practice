import { useState } from 'react';
import { addEvent } from '../lib/store.js';
import { Card, todayISO } from '../ui.jsx';
import { TEST_DATES } from '../lib/plan.mjs';
import { useActivePlan } from '../lib/usePlan.js';

const fmt = (d) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

export default function Plan({ derived, flat, go }) {
  const { plan, source, hasImported, importedName, testDate } = useActivePlan(derived, flat);
  const today = todayISO();
  const currentWeek = plan.weeks.findIndex((w) => w.days.some((d) => d.day === today));
  const [open, setOpen] = useState(currentWeek >= 0 ? currentWeek : 0);
  const aamcLink = derived.settings.aamcLink;
  const done = (key) => !!derived.planDone[key];

  return (
    <div className="stack">
      <h1 className="page-title">Study plan</h1>
      <Card>
        {hasImported && (
          <div className="seg" role="tablist" aria-label="Which plan to follow">
            <button role="tab" aria-selected={source === 'imported'} className={source === 'imported' ? 'active' : ''} onClick={() => addEvent('setting', { key: 'planSource', value: 'imported' })}>{importedName ?? 'My plan'}</button>
            <button role="tab" aria-selected={source === 'app'} className={source === 'app' ? 'active' : ''} onClick={() => addEvent('setting', { key: 'planSource', value: 'app' })}>App’s plan</button>
          </div>
        )}
        {source === 'imported' ? (
          <p className="small">{plan.weeks.length} weeks, {fmt(plan.start)} to test day <b>{fmt(plan.test)}</b>.{plan.goal ? ` Goal: ${plan.goal}.` : ''} Run mode lessons and smart practice cover the same topics.</p>
        ) : (
          <>
            <label className="field">
              <span>Test date</span>
              <select value={testDate} onChange={(e) => addEvent('setting', { key: 'testDate', value: e.target.value })}>
                {TEST_DATES.map((d) => <option key={d} value={d}>{new Date(`${d}T12:00`).toDateString()}</option>)}
              </select>
            </label>
            <p className="muted small">{plan.weeks.length} weeks from {fmt(plan.start)}. Content review runs through week {plan.weeks.filter((w) => w.phase === 'Content + CARS').length}, then practice tests and review, then a taper week.</p>
          </>
        )}
        <h3>Full-length tests</h3>
        <ul className="fl-list">
          {plan.fullLengths.map((f) => (
            <li key={f.day}>
              <span className="mono">{f.day}</span> {f.title}
            </li>
          ))}
        </ul>
        {aamcLink ? <a href={aamcLink} target="_blank" rel="noreferrer" className="small">Open AAMC materials →</a> : <p className="fine">Add a link to your AAMC materials in Settings to open them from here.</p>}
      </Card>

      {plan.weeks.map((w, i) => {
        const items = w.days.flatMap((d) => d.items);
        const n = items.filter((it) => done(it.key)).length;
        return (
          <Card key={w.week} className={i === currentWeek ? 'current-week' : ''}>
            <button className="week-head" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
              <span><b>Week {w.week}</b> · {w.phase}<br /><span className="muted small">from {w.start}{w.focus?.length ? ` · focus ${w.focus.join(', ')}` : ''}</span></span>
              <span className="muted small">{n}/{items.length} {open === i ? '▴' : '▾'}</span>
            </button>
            {open === i && w.days.map((d) => (
              <div key={d.day} className={`plan-day ${d.day === today ? 'today' : ''}`}>
                <div className="plan-date">{d.weekday} <span className="muted">{d.day.slice(5)}</span>{d.title && <span> · {d.title}</span>}</div>
                <ul className="checklist">
                  {d.items.map((it) => (
                    <li key={it.key} className={`kind-${it.kind}`}>
                      <label>
                        <input type="checkbox" checked={done(it.key)} onChange={(e) => addEvent('plan_done', { key: it.key, done: e.target.checked })} />
                        <span>{it.title}{it.books && <span className="muted small book"> · Kaplan {it.books.join(' / ')} Review{it.category ? ', or Run mode lesson' : ''}</span>}</span>
                      </label>
                      {it.kind === 'full_length' && <button className="linkbtn small" onClick={() => go('scores')}>log score</button>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Card>
        );
      })}
    </div>
  );
}
