import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { flattenOutline, buildBank, validateBank } from './bank-core.mjs';
import { derive, carsScoreFromAccuracy, streak, dayKey } from './derive.mjs';
import { adaptive, passageSet, errorRetest, topicDrill } from './select.mjs';
import { buildPlan, importedPlan } from './plan.mjs';
import { lessonsToBankFile, indexLessons } from './lessons-core.mjs';
import { quizFor, questionScript, feedbackScript, rankLessons } from './run.mjs';

const root = new URL('../../content/', import.meta.url);
const outline = JSON.parse(readFileSync(new URL('outline.json', root)));
const flat = flattenOutline(outline);
const files = [];
for (const dir of ['bank', 'generated']) {
  let names = [];
  try { names = readdirSync(new URL(`${dir}/`, root)); } catch { continue; }
  for (const n of names.filter((n) => n.endsWith('.json'))) files.push(JSON.parse(readFileSync(new URL(`${dir}/${n}`, root))));
}
const lessonFiles = [];
try {
  for (const n of readdirSync(new URL('lessons/', root)).filter((n) => n.endsWith('.json'))) lessonFiles.push(JSON.parse(readFileSync(new URL(`lessons/${n}`, root))));
} catch { /* no lessons yet */ }
files.push(...lessonFiles.map(lessonsToBankFile));
const lessons = indexLessons(lessonFiles);
const bank = buildBank(files);

const T0 = Date.UTC(2027, 1, 3, 15);
let n = 0;
const ev = (kind, data, at) => ({ id: `e${n++}`, kind, data, at });
const answer = (qid, correct, at, seconds = 80) => ev('answer', { qid, correct, chosen: correct ? bank.questions[qid].answer : 'X', seconds, sessionId: 's1' }, at);

test('every bank question is well formed and mapped to the outline', () => {
  assert.deepEqual(validateBank(bank, flat), []);
  assert.ok(bank.list.length >= 60);
  for (const s of ['CARS', 'BB', 'CP', 'PS']) assert.ok(bank.list.some((q) => q.section === s), s);
});

test('every outline topic has at least one question, and CARS can fill a full section', () => {
  const have = new Set(bank.list.filter((q) => q.section !== 'CARS').map((q) => `${q.category}|${q.topic}`));
  const missing = flat.topics.filter((t) => !have.has(t.key)).map((t) => t.key);
  assert.deepEqual(missing, []);
  const carsPassages = Object.values(bank.passages).filter((p) => p.section === 'CARS');
  assert.ok(carsPassages.length >= 9, `CARS passages: ${carsPassages.length}`);
  const types = new Set(bank.list.filter((q) => q.section === 'CARS').map((q) => q.type));
  for (const t of flat.carsSkills.flatMap((s) => s.questionTypes)) assert.ok(types.has(t), `no CARS "${t}" questions`);
});

test('question ids are unique across files', () => {
  const ids = files.flatMap((f) => [...(f.passages ?? []).flatMap((p) => p.questions.map((q) => q.id)), ...(f.discretes ?? []).map((q) => q.id)]);
  assert.equal(new Set(ids).size, ids.length);
});

test('no answer letter is over-used in any section (guessing one letter must not pay)', () => {
  for (const s of ['CARS', 'BB', 'CP', 'PS']) {
    const qs = bank.list.filter((q) => q.section === s);
    const counts = { A: 0, B: 0, C: 0, D: 0 };
    qs.forEach((q) => counts[q.answer]++);
    for (const [k, v] of Object.entries(counts)) {
      assert.ok(v / qs.length <= 0.35, `${s}: ${k} is the answer ${v}/${qs.length} times ${JSON.stringify(counts)}`);
      assert.ok(v / qs.length >= 0.15, `${s}: ${k} is the answer only ${v}/${qs.length} times ${JSON.stringify(counts)}`);
    }
  }
});

test('error log keeps a missed question until it is right twice in a row', () => {
  const q = 'bb-d001';
  let d = derive([answer(q, false, T0)], bank, T0);
  assert.equal(d.errorLog.length, 1);
  d = derive([answer(q, false, T0), answer(q, true, T0 + 1000)], bank, T0);
  assert.equal(d.errorLog.length, 1, 'one correct re-test is not enough');
  d = derive([answer(q, false, T0), answer(q, true, T0 + 1000), answer(q, true, T0 + 2000)], bank, T0);
  assert.equal(d.errorLog.length, 0);
});

test('CARS score band needs enough answers and rises with accuracy', () => {
  const carsQs = bank.list.filter((q) => q.section === 'CARS').map((q) => q.id);
  const few = derive(carsQs.slice(0, 10).map((id, i) => answer(id, true, T0 + i)), bank, T0);
  assert.equal(few.cars.band, null);
  const evs = [];
  for (let i = 0; i < 40; i++) evs.push(answer(carsQs[i % carsQs.length], i % 5 !== 0, T0 + i * 1000));
  const d = derive(evs, bank, T0);
  assert.ok(d.cars.band.low <= d.cars.band.mid && d.cars.band.mid <= d.cars.band.high);
  assert.equal(Math.round(carsScoreFromAccuracy(0.8)), 128);
  assert.ok(carsScoreFromAccuracy(0.5) < carsScoreFromAccuracy(0.75));
  assert.ok(d.cars.byType.length > 0);
});

test('streak counts consecutive practice days and tolerates an unfinished today', () => {
  const days = new Set([dayKey(T0 - 86_400_000), dayKey(T0 - 2 * 86_400_000)]);
  assert.equal(streak(days, T0), 2);
  days.add(dayKey(T0));
  assert.equal(streak(days, T0), 3);
});

test('adaptive picks lean toward weak topics', () => {
  const weak = bank.list.filter((q) => q.section === 'BB' && q.category === '1A');
  const strong = bank.list.filter((q) => q.section === 'BB' && q.category !== '1A');
  const evs = [];
  weak.forEach((q, i) => evs.push(answer(q.id, false, T0 + i), answer(q.id, false, T0 + 100 + i)));
  strong.forEach((q, i) => { for (let k = 0; k < 4; k++) evs.push(answer(q.id, true, T0 + 1000 + i * 10 + k)); });
  const d = derive(evs, bank, T0 + 5000);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let weakHits = 0;
  for (let r = 0; r < 50; r++) {
    const s = adaptive({ bank, derived: d, section: 'BB', count: 4, rand, now: T0 + 5000 });
    weakHits += s.items.filter((id) => bank.questions[id].category === '1A').length;
  }
  // 1A holds 4 of 16 BB questions (25%); weakness should push its share well above that.
  assert.ok(weakHits / 200 > 0.4, `weak share ${weakHits / 200}`);
});

test('session builders keep passage questions together and in order', () => {
  const d = derive([], bank, T0);
  const p = passageSet({ bank, derived: d, count: 2 });
  assert.equal(p.items.length, 12);
  assert.ok(p.timed && p.limitSeconds > 0);
  const passages = p.items.map((id) => bank.questions[id].passageId);
  assert.deepEqual(passages, [...passages].sort((a, b) => passages.indexOf(a) - passages.indexOf(b)));
  const drill = topicDrill({ bank, derived: d, key: '1A|Control of Enzyme Activity' });
  assert.ok(drill.items.length >= 2);
  const retest = errorRetest({ bank, derived: derive([answer('cp-d003', false, T0)], bank, T0) });
  assert.deepEqual(retest.items, ['cp-d003']);
});

test('plan runs from the start date to test day with full-lengths, a taper week and every category', () => {
  const categories = Object.values(flat.categories);
  for (const testDay of ['2027-05-07', '2027-05-13', '2027-06-11']) {
    const plan = buildPlan({ test: testDay, categories });
    const days = plan.weeks.flatMap((w) => w.days);
    assert.equal(days[0].day, '2027-01-03');
    assert.equal(days.at(-1).day, testDay);
    assert.equal(plan.weeks.at(-1).phase, 'Taper');
    assert.ok(plan.fullLengths.length >= 6, `full-lengths: ${plan.fullLengths.length}`);
    assert.ok(plan.fullLengths[0].title.includes('Sample'));
    assert.ok(plan.fullLengths.at(-1).title.includes('Exam 4'));
    const lastFL = plan.fullLengths.at(-1).day;
    assert.ok((Date.parse(testDay) - Date.parse(lastFL)) / 86_400_000 >= 6, 'last FL at least 6 days out');
    const covered = new Set(days.flatMap((d) => d.items.map((i) => i.category).filter(Boolean)));
    assert.equal(covered.size, 31, `categories covered: ${covered.size}`);
  }
});

test('every content category has a spoken lesson, and Run mode quizzes on what was just heard', { skip: Object.keys(lessons).length === 0 && 'no lessons yet' }, () => {
  const covered = new Set(Object.values(lessons).map((l) => l.category));
  const missing = Object.keys(flat.categories).filter((c) => !covered.has(c));
  assert.deepEqual(missing, [], 'categories without a lesson');
  const d = derive([], bank, T0);
  const ranked = rankLessons(lessons, bank, d, T0);
  assert.equal(ranked.length, Object.keys(lessons).length);
  const l = ranked[0];
  const ids = quizFor({ lesson: l, segmentIndexes: [0], bank, derived: d, count: 4 });
  const own = l.segments[0].checks.map((q) => q.id);
  assert.deepEqual(ids.slice(0, own.length), own, 'segment checks come first');
  assert.ok(ids.every((id) => bank.questions[id] && !bank.questions[id].passageId), 'no passage questions by ear');
  const q = bank.questions[ids[0]];
  assert.equal(questionScript(q, 1).length, 5);
  assert.ok(feedbackScript(q, q.answer)[0] === 'Correct.');
  assert.ok(feedbackScript(q, q.answer === 'A' ? 'B' : 'A')[0].startsWith('Not quite.'));
});

test('an imported day-by-day plan becomes weeks with checkable items and full-length dates', () => {
  const data = { name: 'My plan', test: '2027-06-11', days: [
    { day: '2027-01-03', weekday: 'Sun', title: 'Baseline full-length', kind: 'full_length', items: ['Take the full test', 'Record results'] },
    ...Array.from({ length: 8 }, (_, i) => ({ day: `2027-01-${String(4 + i).padStart(2, '0')}`, weekday: 'x', title: 'Topic', kind: 'content', items: ['Flashcards', '2 CARS passages'] })),
  ] };
  const p = importedPlan(data);
  assert.equal(p.weeks.length, 2);
  assert.equal(p.start, '2027-01-03');
  assert.equal(p.test, '2027-06-11');
  assert.deepEqual(p.fullLengths.map((f) => f.day), ['2027-01-03']);
  assert.equal(p.weeks[0].days[0].items[0].kind, 'full_length');
  assert.ok(p.weeks[0].days[0].items[0].key.startsWith('r:2027-01-03#'));
});

test('every diagram file passes the diagram validator', () => {
  let names = [];
  try { names = readdirSync(new URL('diagrams/', root)).filter((n) => n.endsWith('.json')); } catch { /* none yet */ }
  for (const n of names) {
    const out = spawnSync(process.execPath, [new URL('../../scripts/validate-diagrams.mjs', import.meta.url).pathname, new URL(`diagrams/${n}`, root).pathname], { encoding: 'utf8' });
    assert.equal(out.status, 0, `${n}:\n${out.stdout}${out.stderr}`);
  }
});
