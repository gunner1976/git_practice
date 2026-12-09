// Shared application tracker: deadlines, school checklists, courses, papers,
// people and funding. Stored as shared documents in the hosted page's store
// (collection "apply"), so everyone the page is shared with sees the same list.
// Off the hosted page it falls back to this device's storage.
import { useEffect, useState } from 'react';

const COL = 'apply';
const LOCAL_KEY = 'mcat-apply-items';

// The U of C full-time year her Athabasca courses must fit into.
export const UC_YEAR = { start: '2026-09-01', end: '2027-04-30', credits: 24, graded: 18 };

export const KINDS = {
  deadline: 'Deadline',
  task: 'To do',
  course: 'Course',
  paper: 'Paper',
  person: 'Person',
  funding: 'Funding',
};

export const PAPER_STATUS = ['Drafting', 'Getting feedback', 'Submitted', 'Under review', 'Revising', 'Accepted', 'Published'];
export const PERSON_STATUS = ['Not asked', 'Asked', 'Agreed', 'Submitted'];
export const FUNDING_STATUS = ['To apply', 'Applied', 'Won', 'Not this time'];
export const COURSE_STATUS = ['Planned', 'In progress', 'Done'];
export const TRANSFER = { yes: 'Transfers to U of C', no: 'No U of C transfer', unknown: 'Transfer not checked' };

let memo = null; // { db, col }
async function store() {
  if (memo) return memo;
  if (!window.claude?.use) return null;
  const db = await window.claude.use('db');
  if (!db) return null;
  memo = { db, col: db.collection(COL) };
  return memo;
}

const readLocal = () => {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch { return []; }
};
const writeLocal = (items) => {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(items)); } catch { /* storage blocked */ }
};
const listeners = new Set();
const emitLocal = () => listeners.forEach((fn) => fn(readLocal()));

// Returns { items, status: 'loading' | 'ready' | 'local' | 'unavailable' }.
export function useApply() {
  const [state, setState] = useState({ items: [], status: 'loading' });
  useEffect(() => {
    let unsub = null;
    let cancelled = false;
    const goLocal = () => {
      if (cancelled) return;
      setState({ items: readLocal(), status: 'local' });
      const fn = (items) => setState({ items, status: 'local' });
      listeners.add(fn);
      unsub = () => listeners.delete(fn);
    };
    if (!window.claude?.use) { goLocal(); return () => unsub?.(); }
    const timer = setTimeout(() => !cancelled && setState((s) => (s.status === 'loading' ? { items: [], status: 'unavailable' } : s)), 10_000);
    store().then((s) => {
      if (cancelled) return;
      if (!s) { clearTimeout(timer); setState({ items: [], status: 'unavailable' }); return; }
      unsub = s.col.onSnapshot(
        (snap) => {
          clearTimeout(timer);
          setState({ items: snap.docs.map((d) => ({ ...d.data(), id: d.id })), status: 'ready' });
        },
        () => { clearTimeout(timer); setState({ items: [], status: 'unavailable' }); },
      );
    }).catch(() => { clearTimeout(timer); setState({ items: [], status: 'unavailable' }); });
    return () => { cancelled = true; clearTimeout(timer); unsub?.(); };
  }, []);
  return state;
}

// Save one item (creates it when it has no id). Resolves true when saved.
export async function saveItem(item) {
  const id = item.id || crypto.randomUUID();
  const { id: _drop, ...data } = item;
  const clean = { ...data, updatedAt: Date.now() };
  const s = window.claude?.use ? await store() : null;
  if (!s) {
    const items = readLocal().filter((x) => x.id !== id);
    writeLocal([...items, { ...clean, id }]);
    emitLocal();
    return true;
  }
  try { await s.col.doc(id).set(clean); return true; } catch { return false; }
}

export async function removeItem(id) {
  const s = window.claude?.use ? await store() : null;
  if (!s) { writeLocal(readLocal().filter((x) => x.id !== id)); emitLocal(); return true; }
  try { await s.col.doc(id).delete(); return true; } catch { return false; }
}

// Is this item finished?
export function isDone(it) {
  if (it.kind === 'paper') return ['Accepted', 'Published'].includes(it.status);
  if (it.kind === 'person') return it.status === 'Submitted';
  if (it.kind === 'funding') return ['Applied', 'Won', 'Not this time'].includes(it.status);
  if (it.kind === 'course') return it.status === 'Done';
  return !!it.done;
}

// Every dated, unfinished item, soonest first.
export function upcoming(items) {
  return items
    .filter((it) => it.date && !isDone(it))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.title ?? '').localeCompare(b.title ?? ''));
}

// Courses that count toward the U of C full-time year, and why others don't.
export function ucYear(items) {
  const courses = items.filter((it) => it.kind === 'course').sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.title ?? '').localeCompare(b.title ?? ''));
  const rows = courses.map((c) => {
    const credits = Number(c.credits) || 0;
    const issues = [];
    if (c.transfers === 'no') issues.push("Won't count: no U of C transfer");
    else if (c.transfers !== 'yes') issues.push('Check that it transfers to U of C');
    if (!c.finish) issues.push('Add the date it finishes');
    else if (c.finish < UC_YEAR.start || c.finish > UC_YEAR.end) issues.push('Must finish Sep 1 to Apr 30 to count');
    if (c.graded === false) issues.push("Won't count: pass/fail");
    const counts = c.transfers === 'yes' && !!c.finish && c.finish >= UC_YEAR.start && c.finish <= UC_YEAR.end && c.graded !== false;
    const possible = c.transfers !== 'no' && c.graded !== false && (!c.finish || (c.finish >= UC_YEAR.start && c.finish <= UC_YEAR.end));
    return { ...c, credits, issues, counts, possible };
  });
  const sum = (f) => rows.filter(f).reduce((a, r) => a + r.credits, 0);
  return { rows, confirmed: sum((r) => r.counts), possible: sum((r) => r.possible) };
}
