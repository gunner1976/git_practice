// Builds practice sessions from the bank, steered by what the mastery model knows.

import { pickTopic, newState, priority } from './mastery.mjs';
import { masteryKeys, TARGET_SECONDS } from './bank-core.mjs';

function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Never-seen first, then still-in-error-log, then least recently seen.
function questionRank(q, derived) {
  const s = derived.perQ[q.id];
  if (!s) return 0;
  const inLog = s.missed && s.streak < 2;
  return inLog ? 1 + s.lastAt / 1e15 : 2 + s.lastAt / 1e13;
}

// Keep passage questions together and in passage order.
function orderItems(qids, bank) {
  const groups = new Map();
  for (const id of qids) {
    const q = bank.questions[id];
    const g = q.passageId ?? id;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(q);
  }
  return [...groups.values()].flatMap((g) => g.sort((a, b) => a.order - b.order).map((q) => q.id));
}

function spec(mode, section, qids, bank, { timed = false, title }) {
  const items = orderItems(qids, bank);
  const limitSeconds = timed ? items.reduce((s, id) => s + TARGET_SECONDS[bank.questions[id].section], 0) : null;
  return { mode, section, items, timed, limitSeconds, title };
}

// Passage ranking for CARS: unseen passages first; otherwise passages whose question
// types she is weakest on, with least-recent as the tie-breaker.
function rankPassages(section, bank, derived, now) {
  return Object.values(bank.passages)
    .filter((p) => p.section === section)
    .map((p) => {
      const qs = p.questionIds.map((id) => bank.questions[id]);
      const seen = qs.some((q) => derived.perQ[q.id]);
      const lastAt = Math.max(0, ...qs.map((q) => derived.perQ[q.id]?.lastAt ?? 0));
      const need = qs.reduce((s, q) => s + priority(derived.mastery[masteryKeys(q)[0]] ?? newState(), 1, now), 0) / qs.length;
      return { p, score: (seen ? 0 : 10) + need - lastAt / 1e14 };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

export function passageSet({ bank, derived, section = 'CARS', count = 1, now = Date.now() }) {
  const chosen = rankPassages(section, bank, derived, now).slice(0, count);
  const qids = chosen.flatMap((p) => p.questionIds);
  const full = section === 'CARS' && chosen.length >= 9;
  const title = full ? 'Full CARS section' : count === 1 ? chosen[0]?.title : `${chosen.length} timed passages`;
  const s = spec('passage', section, qids, bank, { timed: true, title });
  // The real CARS section is 90 minutes for 9 passages; use exactly that for a full section.
  return full ? { ...s, limitSeconds: 90 * 60 } : s;
}

// Adaptive mix. CARS draws whole passages; science draws individual questions by topic.
export function adaptive({ bank, derived, section, count = 10, rand = Math.random, now = Date.now() }) {
  if (section === 'CARS') {
    const p = passageSet({ bank, derived, section, count: Math.max(1, Math.round(count / 6)), now });
    return { ...p, mode: 'adaptive', title: 'Smart CARS set' };
  }
  const pool = bank.list.filter((q) => (section ? q.section === section : q.section !== 'CARS'));
  const byKey = new Map();
  for (const q of pool) {
    const k = masteryKeys(q)[0];
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(q);
  }
  const chosen = [];
  while (chosen.length < count && byKey.size) {
    const topics = [...byKey.keys()].map((key) => ({ key, state: derived.mastery[key] }));
    const key = pickTopic(topics, rand, now);
    const qs = byKey.get(key).sort((a, b) => questionRank(a, derived) - questionRank(b, derived));
    chosen.push(qs.shift().id);
    if (!qs.length) byKey.delete(key);
  }
  return spec('adaptive', section ?? 'MIX', chosen, bank, { title: section ? 'Smart practice' : 'Smart mix: all sciences' });
}

export function topicDrill({ bank, derived, key, count = 10 }) {
  const qs = bank.list
    .filter((q) => masteryKeys(q).includes(key))
    .sort((a, b) => questionRank(a, derived) - questionRank(b, derived))
    .slice(0, count);
  const section = qs[0]?.section;
  const label = key.split('|')[1];
  return spec('topic_drill', section, qs.map((q) => q.id), bank, { title: label });
}

export function errorRetest({ bank, derived, section = null, count = 10, rand = Math.random }) {
  const ids = derived.errorLog
    .filter((e) => bank.questions[e.qid] && (!section || bank.questions[e.qid].section === section))
    .map((e) => e.qid);
  return spec('error_retest', section ?? 'MIX', shuffle(ids, rand).slice(0, count), bank, { title: 'Error log re-test' });
}
