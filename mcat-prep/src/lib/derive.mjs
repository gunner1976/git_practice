// Everything the app shows is derived from an append-only event log, so two
// devices can merge their logs by event id without conflicts.
//
// Event: { id, kind, at (ms), data }
//   answer      { qid, chosen, correct, seconds, sessionId }
//   session     { id, mode, section, startedAt, finishedAt, qids }
//   score       { test, date, cars, bb, cp, ps }
//   score_del   { id }                      (removes a score event)
//   plan_done   { key, done }
//   setting     { key, value }
//   habit       { day, article }
//   note        { qid, text }

import { newState, update, estimate, status } from './mastery.mjs';
import { masteryKeys, TARGET_SECONDS } from './bank-core.mjs';

const DAY = 86_400_000;
export const dayKey = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function derive(events, bank, now = Date.now()) {
  const sorted = [...events].sort((a, b) => a.at - b.at);
  const mastery = {}; // key -> state
  const perQ = {}; // qid -> { attempts, correct, lastAt, lastCorrect, streak, missed }
  const answers = [];
  const sessions = [];
  const scores = [];
  const deletedScores = new Set();
  const settings = {};
  const planDone = {};
  const habits = {};
  const notes = {};
  const lessonsHeard = {}; // lessonId -> segments heard

  for (const e of sorted) {
    const d = e.data;
    switch (e.kind) {
      case 'answer': {
        const q = bank.questions[d.qid];
        if (!q) break; // question removed from bank
        answers.push({ ...d, at: e.at, section: q.section });
        for (const k of masteryKeys(q)) {
          mastery[k] = update(mastery[k] ?? newState(), { correct: d.correct, seconds: d.seconds, targetSeconds: TARGET_SECONDS[q.section] }, e.at);
        }
        const s = (perQ[d.qid] ??= { attempts: 0, correct: 0, streak: 0, missed: false, misses: 0 });
        s.attempts++;
        s.lastAt = e.at;
        s.lastCorrect = d.correct;
        if (d.correct) { s.correct++; s.streak++; } else { s.streak = 0; s.missed = true; s.misses++; s.lastMissAt = e.at; }
        break;
      }
      case 'session': sessions.push({ ...d, at: e.at }); break;
      case 'score': scores.push({ ...d, id: e.id, at: e.at }); break;
      case 'score_del': deletedScores.add(d.id); break;
      case 'setting': settings[d.key] = d.value; break;
      case 'plan_done': planDone[d.key] = d.done; break;
      case 'habit': habits[d.day] = { ...(habits[d.day] ?? {}), ...d }; break;
      case 'note': notes[d.qid] = d.text; break;
      case 'lesson_heard': if (!d.skipped) lessonsHeard[d.lessonId] = (lessonsHeard[d.lessonId] ?? 0) + 1; break;
    }
  }

  // Error log: anything missed that hasn't since been answered right twice in a row.
  const errorLog = Object.entries(perQ)
    .filter(([, s]) => s.missed && s.streak < 2)
    .map(([qid, s]) => ({ qid, ...s }))
    .sort((a, b) => b.lastMissAt - a.lastMissAt);

  const practiceDays = new Set(answers.map((a) => dayKey(a.at)));
  for (const [day, h] of Object.entries(habits)) if (h.article) practiceDays.add(day);

  return {
    answers, sessions, mastery, perQ, errorLog, settings, planDone, habits, notes, lessonsHeard,
    scores: scores.filter((s) => !deletedScores.has(s.id)).sort((a, b) => (a.date < b.date ? -1 : 1)),
    streak: streak(practiceDays, now),
    cars: carsStats(answers, bank, mastery, now),
  };
}

export function streak(days, now = Date.now()) {
  let n = 0;
  let t = now;
  if (!days.has(dayKey(t))) t -= DAY; // today not done yet doesn't break the streak
  while (days.has(dayKey(t))) { n++; t -= DAY; }
  return n;
}

// Rough mapping from CARS accuracy to scaled score. AAMC scales vary by form, so this
// is a planning estimate only; official practice-test scores override it on the dashboard.
const BAND = [[0.40, 118], [0.48, 120], [0.57, 122], [0.65, 124], [0.69, 125], [0.73, 126], [0.77, 127], [0.81, 128], [0.85, 129], [0.89, 130], [0.93, 131], [0.97, 132]];
export function carsScoreFromAccuracy(acc) {
  if (acc <= BAND[0][0]) return 118;
  for (let i = 1; i < BAND.length; i++) {
    const [a1, s1] = BAND[i];
    const [a0, s0] = BAND[i - 1];
    if (acc <= a1) return s0 + ((acc - a0) / (a1 - a0)) * (s1 - s0);
  }
  return 132;
}

export const MIN_CARS_FOR_BAND = 30;

function carsStats(answers, bank, mastery, now) {
  const cars = answers.filter((a) => a.section === 'CARS');
  const recent = cars.slice(-60);
  const acc = recent.length ? recent.filter((a) => a.correct).length / recent.length : null;
  let band = null;
  if (recent.length >= MIN_CARS_FOR_BAND) {
    const mid = carsScoreFromAccuracy(acc);
    const spread = recent.length >= 50 ? 1.5 : 2.5;
    band = { low: Math.max(118, Math.round(mid - spread)), high: Math.min(132, Math.round(mid + spread)), mid: Math.round(mid) };
  }
  const byType = {};
  for (const a of cars) {
    const q = bank.questions[a.qid];
    const t = (byType[q.type] ??= { type: q.type, n: 0, correct: 0, seconds: 0 });
    t.n++; t.seconds += a.seconds; if (a.correct) t.correct++;
  }
  for (const t of Object.values(byType)) {
    t.accuracy = t.correct / t.n;
    t.avgSeconds = t.seconds / t.n;
    const st = mastery[`type|${t.type}`];
    t.status = st ? status(st, now) : 'not started';
    t.mastery = st ? estimate(st, now).mastery : null;
  }
  // Minutes per passage, per session, from answer timing.
  const passageTimes = [];
  const bySessionPassage = {};
  for (const a of cars) {
    const q = bank.questions[a.qid];
    const k = `${a.sessionId}|${q.passageId}`;
    (bySessionPassage[k] ??= { at: a.at, seconds: 0, n: 0, correct: 0, passageId: q.passageId }).seconds += a.seconds;
    bySessionPassage[k].n++;
    if (a.correct) bySessionPassage[k].correct++;
  }
  for (const v of Object.values(bySessionPassage)) passageTimes.push(v);
  passageTimes.sort((a, b) => a.at - b.at);
  const lastTen = passageTimes.slice(-10);
  const avgPassageMin = lastTen.length ? lastTen.reduce((s, p) => s + p.seconds, 0) / lastTen.length / 60 : null;
  return { total: cars.length, recentN: recent.length, accuracy: acc, band, byType: Object.values(byType), passageTimes, avgPassageMin };
}
