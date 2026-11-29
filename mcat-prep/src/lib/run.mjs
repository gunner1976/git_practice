// Planning a Run-mode workout: listen while running, quiz while walking.
import { estimate, newState } from './mastery.mjs';
import { masteryKeys } from './bank-core.mjs';

// Lessons ordered by need: categories she is weakest on (or hasn't touched) first.
export function rankLessons(lessons, bank, derived, now = Date.now()) {
  return Object.values(lessons)
    .map((l) => {
      const keys = new Set(bank.list.filter((q) => q.category === l.category).flatMap(masteryKeys));
      const states = [...keys].map((k) => derived.mastery[k]).filter(Boolean);
      const m = states.length ? states.reduce((s, st) => s + estimate(st, now).mastery, 0) / states.length : 0.5;
      const heard = derived.lessonsHeard?.[l.id] ?? 0;
      return { l, score: (1 - m) + (heard ? 0 : 0.3) - heard * 0.05 };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.l);
}

// Questions for the walk after a segment: that segment's own checks first, then
// stand-alone bank questions from the same category she hasn't mastered.
export function quizFor({ lesson, segmentIndexes, bank, derived, count = 3, exclude = new Set() }) {
  const own = segmentIndexes.flatMap((i) => lesson.segments[i].checks?.map((q) => q.id) ?? []);
  const rank = (q) => {
    const s = derived.perQ[q.id];
    if (!s) return 0;
    if (s.missed && s.streak < 2) return 1;
    return 2 + (estimate(derived.mastery[masteryKeys(q)[0]] ?? newState()).mastery);
  };
  const extra = bank.list
    .filter((q) => q.category === lesson.category && !q.passageId && !q.lessonId && !exclude.has(q.id) && !own.includes(q.id))
    .sort((a, b) => rank(a) - rank(b))
    .map((q) => q.id);
  return [...own.filter((id) => !exclude.has(id)), ...extra].slice(0, count);
}

// What the voice says for a question: stem, then each option with its letter.
export function questionScript(q, n) {
  return [`Question ${n}. ${q.stem}`, ...['A', 'B', 'C', 'D'].map((k) => `${k}. ${q.options[k]}`)];
}

export function feedbackScript(q, chosen) {
  const right = chosen === q.answer;
  const opt = q.options[q.answer].replace(/[.!?]+$/, '');
  const lead = right ? 'Correct.' : chosen ? `Not quite. The answer is ${q.answer}: ${opt}.` : `The answer is ${q.answer}: ${opt}.`;
  return [lead, q.explanations[q.answer].replace(/^Correct\.\s*/, '')];
}
