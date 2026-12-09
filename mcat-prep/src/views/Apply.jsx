import { useState } from 'react';
import { Icon, Group, Row, daysBetween, todayISO } from '../ui.jsx';
import {
  useApply, saveItem, removeItem, isDone, upcoming, ucYear, UC_YEAR,
  PAPER_STATUS, PERSON_STATUS, FUNDING_STATUS, COURSE_STATUS, TRANSFER,
} from '../lib/apply.js';

// Apply: Rayne's own tracker for med school applications. Shared with
// everyone the page is shared with, and edited by her.
const SECTIONS = [
  ['next', 'Next up'],
  ['schools', 'Schools'],
  ['courses', 'Courses'],
  ['papers', 'Papers'],
  ['people', 'People'],
  ['funding', 'Funding'],
];
export const SCHOOLS = ['All schools', 'U of C', 'Lethbridge (SAMP)', 'U of A', 'Simon Fraser'];
const DOCS = [
  ['Med school applications', 'Every school, step by step', 'https://claude.ai/artifact/Ng5kwoy1Sh7vggZDETrHfa'],
  ['Funding opportunities', 'Scholarships and bursaries', 'https://claude.ai/artifact/29vwZBhUt9qUZur9ifVB7d'],
];

const short = (d) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const full = (d) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const safeUrl = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);

export function DueChip({ date }) {
  const n = daysBetween(todayISO(), date);
  const cls = n < 0 ? 'due-over' : n <= 14 ? 'due-soon' : 'due-later';
  const label = n < 0 ? `${-n}d late` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n <= 60 ? `${n} days` : short(date);
  return <span className={`chip ${cls}`}>{label}</span>;
}

function kindLabel(it) {
  if (it.kind === 'paper') return `Paper · ${it.status ?? 'Drafting'}`;
  if (it.kind === 'funding') return `Funding · ${it.status ?? 'To apply'}`;
  if (it.kind === 'person') return `${it.role || 'Referee'} · ${it.status ?? 'Not asked'}`;
  if (it.kind === 'course') return 'Course finishes';
  return it.group && it.group !== 'All schools' ? it.group : it.kind === 'deadline' ? 'Deadline' : 'To do';
}

// A tickable row for deadlines and to-dos; other kinds open the editor.
function ItemRow({ it, onEdit, showGroup = true }) {
  const tickable = it.kind === 'deadline' || it.kind === 'task';
  const sub = [showGroup ? kindLabel(it) : null, it.date ? full(it.date) : null, it.note ? 'Has notes' : null].filter(Boolean).join(' · ');
  if (!tickable) {
    return <Row title={it.title} sub={sub} right={it.date && !isDone(it) ? <DueChip date={it.date} /> : null} onClick={() => onEdit(it)} />;
  }
  return (
    <div className="apply-row">
      <label className="check-row">
        <input type="checkbox" checked={!!it.done} onChange={(e) => saveItem({ ...it, done: e.target.checked })} aria-label={`Done: ${it.title}`} />
        <span><span className="apply-title">{it.title}</span>{sub && <span className="row-sub">{sub}</span>}</span>
      </label>
      {it.date && !it.done && <DueChip date={it.date} />}
      <button className="apply-more" onClick={() => onEdit(it)} aria-label={`Edit ${it.title}`}><Icon name="chevron" size={18} /></button>
    </div>
  );
}

function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

// Bottom sheet for adding or editing one item.
function Editor({ item, onClose }) {
  const [it, setIt] = useState(item);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setIt((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const save = async () => {
    if (!it.title?.trim()) { setError('Give it a name.'); return; }
    const ok = await saveItem({ ...it, title: it.title.trim() });
    if (ok) onClose(); else setError("Couldn't save. You may only have view access.");
  };
  const del = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    const ok = await removeItem(it.id);
    if (ok) onClose(); else setError("Couldn't delete. You may only have view access.");
  };
  const select = (k, options) => (
    <select value={it[k] ?? options[0]} onChange={set(k)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
  );
  const titleLabel = { course: 'Course (e.g. HLST 320)', paper: 'Paper title', person: 'Name', funding: 'Award name' }[it.kind] ?? 'What';

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={item.id ? 'Edit item' : 'Add item'} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="btn-text" onClick={onClose}>Cancel</button>
          <b>{item.id ? 'Edit' : 'Add'}</b>
          <button className="btn-text strong" onClick={save}>Save</button>
        </div>
        <div className="form">
          <Field label={titleLabel}><input value={it.title ?? ''} onChange={set('title')} autoFocus={!item.id} /></Field>

          {(it.kind === 'deadline' || it.kind === 'task') && (
            <>
              <Field label="School">{select('group', SCHOOLS)}</Field>
              <Field label="Due (optional)"><input type="date" value={it.date ?? ''} onChange={set('date')} /></Field>
            </>
          )}

          {it.kind === 'course' && (
            <>
              <div className="field-pair">
                <Field label="Credits"><input type="number" inputMode="numeric" min="0" max="12" value={it.credits ?? 3} onChange={set('credits')} /></Field>
                <Field label="Status">{select('status', COURSE_STATUS)}</Field>
              </div>
              <Field label="Term">{select('term', ['Fall 2026', 'Winter 2027', 'Spring/Summer 2027', 'Other'])}</Field>
              <Field label="Transfers to U of C?">
                <select value={it.transfers ?? 'unknown'} onChange={set('transfers')}>
                  {Object.entries(TRANSFER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Finishes on"><input type="date" value={it.finish ?? ''} onChange={(e) => setIt((x) => ({ ...x, finish: e.target.value, date: e.target.value }))} /></Field>
              <label className="check-row inline"><input type="checkbox" checked={it.graded !== false} onChange={set('graded')} /><span>Letter grade (not pass/fail)</span></label>
            </>
          )}

          {it.kind === 'paper' && (
            <>
              <Field label="Journal">{<input value={it.journal ?? ''} onChange={set('journal')} />}</Field>
              <Field label="Backup journals">{<input value={it.backups ?? ''} onChange={set('backups')} />}</Field>
              <div className="field-pair">
                <Field label="Target date"><input type="date" value={it.date ?? ''} onChange={set('date')} /></Field>
                <Field label="Status">{select('status', PAPER_STATUS)}</Field>
              </div>
              <Field label="Manuscript ID (once submitted)"><input value={it.manuscript ?? ''} onChange={set('manuscript')} /></Field>
            </>
          )}

          {it.kind === 'person' && (
            <>
              <div className="field-pair">
                <Field label="Role">{select('role', ['Referee', 'Verifier', 'Mentor'])}</Field>
                <Field label="Status">{select('status', PERSON_STATUS)}</Field>
              </div>
              <Field label="How they know you"><input value={it.relation ?? ''} onChange={set('relation')} /></Field>
              <Field label="For (school or reference form)"><input value={it.forWhat ?? ''} onChange={set('forWhat')} /></Field>
              <Field label="Work email"><input type="email" value={it.email ?? ''} onChange={set('email')} /></Field>
              <Field label="Follow up by (optional)"><input type="date" value={it.date ?? ''} onChange={set('date')} /></Field>
            </>
          )}

          {it.kind === 'funding' && (
            <>
              <div className="field-pair">
                <Field label="Amount"><input value={it.amount ?? ''} onChange={set('amount')} /></Field>
                <Field label="Status">{select('status', FUNDING_STATUS)}</Field>
              </div>
              <Field label="Deadline"><input type="date" value={it.date ?? ''} onChange={set('date')} /></Field>
            </>
          )}

          <Field label="Link (optional, https://)"><input type="url" value={it.link ?? ''} onChange={set('link')} placeholder="Google Drive, journal guidelines…" /></Field>
          <Field label="Notes"><textarea rows={3} value={it.note ?? ''} onChange={set('note')} /></Field>
          {safeUrl(it.link) && <a className="text-link" href={safeUrl(it.link)} target="_blank" rel="noopener noreferrer">Open link</a>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {item.id && <button className={`btn block ${confirmDelete ? 'danger' : ''}`} onClick={del}>{confirmDelete ? 'Tap again to delete' : 'Delete'}</button>}
        </div>
      </div>
    </div>
  );
}

function AddButton({ label, onClick }) {
  return <button className="add-row" onClick={onClick}><span className="add-plus">+</span>{label}</button>;
}

export default function Apply({ go }) {
  const { items, status } = useApply();
  const [section, setSection] = useState('next');
  const [editing, setEditing] = useState(null);
  const add = (kind, extra = {}) => setEditing({ kind, ...extra });
  const edit = (it) => setEditing(it);

  if (status === 'loading') return <div className="screen"><p className="empty">Loading your tracker…</p></div>;

  const next = upcoming(items);
  const year = ucYear(items);
  const of = (kind) => items.filter((it) => it.kind === kind);
  const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.title ?? '').localeCompare(b.title ?? '');

  let body;
  if (section === 'next') {
    const soon = next.slice(0, 12);
    body = (
      <>
        <Group title="Coming up">
          {soon.length ? soon.map((it) => <ItemRow key={it.id} it={it} onEdit={edit} />) : <Row title="Nothing dated yet" sub="Add deadlines in Schools, or dates to courses and papers" />}
        </Group>
        {next.length > soon.length && <p className="muted small apply-note">{next.length - soon.length} more later. See each section.</p>}
        <Group title="Reference">
          {DOCS.map(([t, s, u]) => (
            <a key={u} className="row tappable" href={u} target="_blank" rel="noopener noreferrer">
              <span className="row-icon tone-blue"><Icon name="book" size={18} /></span>
              <span className="row-main"><span className="row-title">{t}</span><span className="row-sub">{s}</span></span>
              <span className="row-chev"><Icon name="chevron" size={18} /></span>
            </a>
          ))}
          <Row icon="plan" title="MCAT study plan" sub="Day by day to the test" onClick={() => go('plan')} />
        </Group>
      </>
    );
  } else if (section === 'schools') {
    body = SCHOOLS.map((g) => {
      const list = items.filter((it) => (it.kind === 'task' || it.kind === 'deadline') && (it.group || 'All schools') === g).sort((a, b) => (a.done - b.done) || byDate(a, b));
      const done = list.filter((it) => it.done).length;
      return (
        <Group key={g} title={g} action={list.length ? <span className="muted small">{done} of {list.length} done</span> : null}>
          {list.map((it) => <ItemRow key={it.id} it={it} onEdit={edit} showGroup={false} />)}
          <AddButton label={`Add to ${g}`} onClick={() => add('task', { group: g })} />
        </Group>
      );
    });
  } else if (section === 'courses') {
    const pctDone = Math.min(1, year.confirmed / UC_YEAR.credits);
    body = (
      <>
        <section className="card meter-card">
          <div className="meter-top">
            <span><b className="meter-num">{year.confirmed}</b><span className="muted"> / {UC_YEAR.credits} credits</span></span>
            <span className={`chip ${year.confirmed >= UC_YEAR.credits ? 'status-strong' : year.possible >= UC_YEAR.credits ? 'due-soon' : 'status-struggling'}`}>
              {year.confirmed >= UC_YEAR.credits ? 'Full-time year met' : year.possible >= UC_YEAR.credits ? 'On track if confirmed' : 'Short of 24'}
            </span>
          </div>
          <div className="meter-bar" role="img" aria-label={`${year.confirmed} of ${UC_YEAR.credits} confirmed credits`}>
            <i style={{ width: `${pctDone * 100}%` }} />
            <i className="maybe" style={{ width: `${Math.max(0, Math.min(1, year.possible / UC_YEAR.credits) - pctDone) * 100}%` }} />
          </div>
          <p className="small muted">U of C counts these courses toward your GPA only as a full-time year: at least {UC_YEAR.credits} transferable, graded credits finished between Sep 1, 2026 and Apr 30, 2027. Confirmed: {year.confirmed}. Possible once checked: {year.possible}.</p>
        </section>
        {['Fall 2026', 'Winter 2027', 'Spring/Summer 2027', 'Other'].map((term) => {
          const list = year.rows.filter((r) => (r.term || 'Other') === term);
          if (!list.length && term !== 'Winter 2027') return null;
          return (
            <Group key={term} title={term}>
              {list.map((c) => (
                <button key={c.id} className="row tappable course-row" onClick={() => edit(c)}>
                  <span className={`row-icon ${c.counts ? 'tone-green' : c.transfers === 'no' ? 'tone-red' : 'tone-orange'}`}><Icon name={c.counts ? 'check' : 'book'} size={18} /></span>
                  <span className="row-main">
                    <span className="row-title">{c.title}</span>
                    <span className="row-sub">{c.credits} credits · {c.status ?? 'Planned'} · {c.counts ? `counts, finishes ${short(c.finish)}` : c.issues.join(' · ')}</span>
                  </span>
                  <span className="row-chev"><Icon name="chevron" size={18} /></span>
                </button>
              ))}
              <AddButton label="Add a course" onClick={() => add('course', { term, credits: 3, transfers: 'unknown', status: 'Planned', graded: true })} />
            </Group>
          );
        })}
      </>
    );
  } else if (section === 'papers') {
    body = (
      <Group title="Papers">
        {of('paper').sort(byDate).map((p) => (
          <Row key={p.id} title={p.title} sub={[p.journal, p.date ? `target ${full(p.date)}` : null].filter(Boolean).join(' · ')}
            right={<span className={`chip ${isDone(p) ? 'status-strong' : ['Submitted', 'Under review', 'Revising'].includes(p.status) ? 'due-soon' : ''}`}>{p.status ?? 'Drafting'}</span>} onClick={() => edit(p)} />
        ))}
        <AddButton label="Add a paper" onClick={() => add('paper', { status: 'Drafting' })} />
      </Group>
    );
  } else if (section === 'people') {
    const list = of('person').sort((a, b) => (a.title ?? '').localeCompare(b.title ?? ''));
    body = (
      <>
        <Group title="Referees and verifiers">
          {list.length ? list.map((p) => (
            <Row key={p.id} title={p.title} sub={[p.role || 'Referee', p.relation, p.forWhat].filter(Boolean).join(' · ')}
              right={<span className={`chip ${p.status === 'Submitted' ? 'status-strong' : p.status === 'Agreed' ? 'due-soon' : ''}`}>{p.status ?? 'Not asked'}</span>} onClick={() => edit(p)} />
          )) : <Row title="No one yet" sub="U of C needs 3 referees (4 for Lethbridge), U of A 2, Simon Fraser 5 at interview" />}
          <AddButton label="Add a person" onClick={() => add('person', { role: 'Referee', status: 'Not asked' })} />
        </Group>
        <p className="muted small apply-note">No family, family friends or classmates as referees. Each should know her well and use a work email.</p>
      </>
    );
  } else {
    body = (
      <Group title="Scholarships and awards">
        {of('funding').sort(byDate).map((f) => (
          <Row key={f.id} title={f.title} sub={[f.amount, f.date ? `due ${full(f.date)}` : null].filter(Boolean).join(' · ')}
            right={<span className={`chip ${f.status === 'Won' ? 'status-strong' : f.status === 'Applied' ? 'due-soon' : ''}`}>{f.status ?? 'To apply'}</span>} onClick={() => edit(f)} />
        ))}
        <AddButton label="Add funding" onClick={() => add('funding', { status: 'To apply' })} />
      </Group>
    );
  }

  return (
    <div className="screen apply">
      {status === 'unavailable' && <p className="notice-bar">The shared tracker isn't reachable right now. Changes can't be saved until it is.</p>}
      {status === 'local' && <p className="notice-bar">Saving on this device only (open the hosted page to share it).</p>}
      <div className="seg-scroll" role="tablist">
        {SECTIONS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={section === id} className={section === id ? 'on' : ''} onClick={() => setSection(id)}>{label}</button>
        ))}
      </div>
      {body}
      {editing && <Editor item={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
