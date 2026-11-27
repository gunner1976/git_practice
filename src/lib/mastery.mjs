// Per-topic mastery model and adaptive question picker.
//
// Each topic (or CARS question type) holds a Beta(alpha, beta) belief about the
// chance she answers a question on it correctly. Older evidence fades, so the
// estimate follows her current level rather than her lifetime average.

const DAY_MS = 86_400_000;
const HALF_LIFE_DAYS = 21; // evidence loses half its weight every three weeks

export function newState() {
  return { alpha: 1, beta: 1, attempts: 0, lastSeen: null };
}

function decayed(state, now) {
  if (!state.lastSeen) return state;
  const days = Math.max(0, (now - state.lastSeen) / DAY_MS);
  const f = Math.pow(0.5, days / HALF_LIFE_DAYS);
  // Shrink toward the Beta(1,1) prior.
  return { ...state, alpha: 1 + (state.alpha - 1) * f, beta: 1 + (state.beta - 1) * f };
}

// A correct answer that took well over the target time counts as partial credit:
// on a timed exam, slow-and-right is not yet mastered.
export function update(state, { correct, seconds, targetSeconds }, now = Date.now()) {
  const s = decayed(state, now);
  let credit = correct ? 1 : 0;
  if (correct && targetSeconds && seconds > targetSeconds * 1.5) credit = 0.7;
  return {
    alpha: s.alpha + credit,
    beta: s.beta + (1 - credit),
    attempts: state.attempts + 1,
    lastSeen: now,
  };
}

export function estimate(state, now = Date.now()) {
  const s = decayed(state, now);
  const n = s.alpha + s.beta;
  const mean = s.alpha / n;
  const sd = Math.sqrt((s.alpha * s.beta) / (n * n * (n + 1)));
  return { mastery: mean, uncertainty: sd, evidence: n - 2 };
}

export function status(state, now = Date.now()) {
  const { mastery, evidence } = estimate(state, now);
  if (state.attempts === 0) return 'not started';
  if (evidence < 3) return 'too early to tell';
  if (mastery < 0.55) return 'struggling';
  if (mastery < 0.75) return 'developing';
  return 'strong';
}

// How much a topic deserves the next question. Weak topics, topics we know
// little about, and topics not seen recently all score higher. `weight` lets
// the caller favour heavily tested topics.
export function priority(state, weight = 1, now = Date.now()) {
  const { mastery, uncertainty } = estimate(state, now);
  const daysAway = state.lastSeen ? (now - state.lastSeen) / DAY_MS : 30;
  const staleness = Math.min(daysAway / 30, 1);
  return weight * ((1 - mastery) + 1.5 * uncertainty + 0.25 * staleness);
}

// Weighted random choice over topics, so weak areas dominate without the
// session becoming a single-topic grind. `topics` is [{ key, state, weight }].
export function pickTopic(topics, rand = Math.random, now = Date.now()) {
  const scored = topics.map((t) => ({ key: t.key, p: priority(t.state ?? newState(), t.weight ?? 1, now) ** 2 }));
  const total = scored.reduce((a, t) => a + t.p, 0);
  let r = rand() * total;
  for (const t of scored) {
    r -= t.p;
    if (r <= 0) return t.key;
  }
  return scored[scored.length - 1].key;
}

// Share of topics with at least one attempt: the "have I covered everything" number.
export function coverage(topics) {
  if (topics.length === 0) return 0;
  return topics.filter((t) => (t.state?.attempts ?? 0) > 0).length / topics.length;
}
