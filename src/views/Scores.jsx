import { useState } from 'react';
import { addEvent } from '../lib/store.js';
import { Card, Empty, todayISO } from '../ui.jsx';

const TESTS = ['AAMC Sample Test', 'AAMC Practice Exam 1', 'AAMC Practice Exam 2', 'AAMC Practice Exam 3', 'AAMC Practice Exam 4', 'AAMC CARS Diagnostic Tool', 'Real MCAT', 'Other'];
const FIELDS = [['cars', 'CARS'], ['bb', 'Bio/Biochem'], ['cp', 'Chem/Phys'], ['ps', 'Psych/Soc']];

export default function Scores({ derived }) {
  const [del, setDel] = useState(null); // score id awaiting a second tap
  const [form, setForm] = useState({ test: TESTS[0], other: '', date: todayISO(), cars: '', bb: '', cp: '', ps: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const valid = (v) => v === '' || (Number(v) >= 118 && Number(v) <= 132);
  const ok = FIELDS.every(([k]) => valid(form[k])) && FIELDS.some(([k]) => form[k] !== '');

  const save = (e) => {
    e.preventDefault();
    if (!ok) return;
    const data = { test: form.test === 'Other' ? form.other || 'Other' : form.test, date: form.date };
    for (const [k] of FIELDS) if (form[k] !== '') data[k] = Number(form[k]);
    addEvent('score', data);
    setForm({ ...form, cars: '', bb: '', cp: '', ps: '' });
  };
  const total = (s) => (FIELDS.every(([k]) => s[k]) ? FIELDS.reduce((sum, [k]) => sum + s[k], 0) : null);

  return (
    <div className="stack">
      <h1 className="page-title">Official scores</h1>
      <Card title="Log a score">
        <form onSubmit={save} className="form">
          <label className="field"><span>Test</span>
            <select value={form.test} onChange={set('test')}>{TESTS.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          {form.test === 'Other' && <label className="field"><span>Name</span><input value={form.other} onChange={set('other')} /></label>}
          <label className="field"><span>Date</span><input type="date" value={form.date} onChange={set('date')} /></label>
          <div className="score-grid">
            {FIELDS.map(([k, label]) => (
              <label key={k} className={`field ${valid(form[k]) ? '' : 'invalid'}`}>
                <span>{label}</span>
                <input inputMode="numeric" placeholder="118–132" value={form[k]} onChange={set(k)} />
              </label>
            ))}
          </div>
          <button className="btn primary" disabled={!ok}>Save</button>
        </form>
        <p className="fine">U of C uses your best CARS (target 127+). U of A wants 124+ in every section. Leave sections blank if you only did part of a test.</p>
      </Card>
      <Card title="History">
        {derived.scores.length === 0 ? <Empty>No official scores yet.</Empty> : (
          <div className="scroll"><table className="table compact">
            <thead><tr><th>Test</th><th>CARS</th><th>B/B</th><th>C/P</th><th>P/S</th><th>Total</th><th><span className="sr-only">Delete</span></th></tr></thead>
            <tbody>
              {derived.scores.map((s) => (
                <tr key={s.id}>
                  <td>{s.test}<div className="muted small">{s.date}</div></td>
                  <td className={s.cars >= 127 ? 'good' : ''}><b>{s.cars ?? '–'}</b></td>
                  {['bb', 'cp', 'ps'].map((k) => <td key={k} className={s[k] && s[k] < 124 ? 'over' : ''}>{s[k] ?? '–'}</td>)}
                  <td>{total(s) ?? '–'}</td>
                  <td>{del === s.id
                    ? <button className="btn-text small danger" onClick={() => { addEvent('score_del', { id: s.id }); setDel(null); }}>Delete?</button>
                    : <button className="btn-text small" aria-label={`Delete ${s.test} score`} onClick={() => setDel(s.id)}>✕</button>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
