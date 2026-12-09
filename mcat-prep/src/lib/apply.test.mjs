import test from 'node:test';
import assert from 'node:assert/strict';

// apply.js imports react only for the hook; stub a minimal window for the pure helpers.
globalThis.window = {};
const { ucYear, upcoming, isDone } = await import('./apply.js');

test('U of C year counts only transferable, graded courses finished Sep 1 to Apr 30', () => {
  const items = [
    { kind: 'course', title: 'A', credits: 3, transfers: 'yes', finish: '2026-12-15' },
    { kind: 'course', title: 'B', credits: 3, transfers: 'no', finish: '2026-12-15' },
    { kind: 'course', title: 'C', credits: 3, transfers: 'unknown', finish: '2027-04-20' },
    { kind: 'course', title: 'D', credits: 3, transfers: 'yes', finish: '2027-05-10' },
    { kind: 'course', title: 'E', credits: 3, transfers: 'yes', finish: '2027-03-01', graded: false },
    { kind: 'course', title: 'F', credits: '6', transfers: 'yes' },
  ];
  const y = ucYear(items);
  assert.equal(y.confirmed, 3);
  assert.equal(y.possible, 3 + 3 + 6);
  assert.ok(y.rows.find((r) => r.title === 'D').issues.some((s) => s.includes('Apr 30')));
});

test('next up lists unfinished dated items soonest first', () => {
  const items = [
    { kind: 'deadline', title: 'late', date: '2027-10-01' },
    { kind: 'task', title: 'done', date: '2027-01-01', done: true },
    { kind: 'paper', title: 'paper', date: '2027-01-29', status: 'Drafting' },
    { kind: 'paper', title: 'accepted', date: '2027-01-02', status: 'Accepted' },
    { kind: 'task', title: 'undated' },
  ];
  assert.deepEqual(upcoming(items).map((i) => i.title), ['paper', 'late']);
  assert.ok(isDone(items[3]));
});
