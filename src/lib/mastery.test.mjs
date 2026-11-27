import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newState, update, estimate, status, pickTopic, coverage } from './mastery.mjs';

const T0 = Date.UTC(2027, 1, 1);
const DAY = 86_400_000;

function run(results, start = T0) {
  let s = newState();
  results.forEach((correct, i) => {
    s = update(s, { correct, seconds: 60, targetSeconds: 90 }, start + i * 60_000);
  });
  return s;
}

test('wrong answers lower mastery, right answers raise it', () => {
  const weak = run([false, false, false, true, false]);
  const strong = run([true, true, true, true, false]);
  assert.ok(estimate(weak, T0 + DAY).mastery < 0.4);
  assert.ok(estimate(strong, T0 + DAY).mastery > 0.6);
  assert.equal(status(weak, T0 + DAY), 'struggling');
});

test('slow correct answers earn less than fast ones', () => {
  const fast = update(newState(), { correct: true, seconds: 60, targetSeconds: 90 }, T0);
  const slow = update(newState(), { correct: true, seconds: 200, targetSeconds: 90 }, T0);
  assert.ok(estimate(slow, T0).mastery < estimate(fast, T0).mastery);
});

test('old evidence fades toward unknown', () => {
  const s = run([true, true, true, true, true, true]);
  const fresh = estimate(s, T0 + DAY);
  const stale = estimate(s, T0 + 90 * DAY);
  assert.ok(stale.mastery < fresh.mastery);
  assert.ok(stale.uncertainty > fresh.uncertainty);
});

test('picker favours weak and unseen topics over strong ones', () => {
  const topics = [
    { key: 'strong', state: run(Array(12).fill(true)) },
    { key: 'weak', state: run([false, false, true, false, false, false]) },
    { key: 'unseen', state: newState() },
  ];
  const counts = { strong: 0, weak: 0, unseen: 0 };
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 3000; i++) counts[pickTopic(topics, rand, T0 + DAY)]++;
  assert.ok(counts.weak > counts.strong * 3);
  assert.ok(counts.unseen > counts.strong * 2);
  assert.ok(counts.strong > 0, 'strong topics still get occasional review');
});

test('coverage counts attempted topics', () => {
  assert.equal(coverage([{ state: run([true]) }, { state: newState() }, {}, { state: run([false]) }]), 0.5);
});

test('outline has all four sections, ten concepts and 31 content categories', () => {
  const outline = JSON.parse(readFileSync(new URL('../../content/outline.json', import.meta.url)));
  assert.deepEqual(outline.sections.map((s) => s.id), ['CARS', 'BB', 'CP', 'PS']);
  const fcs = outline.sections.flatMap((s) => s.foundationalConcepts ?? []);
  const cats = fcs.flatMap((f) => f.categories);
  assert.equal(fcs.length, 10);
  assert.equal(cats.length, 31);
  assert.equal(new Set(cats.map((c) => c.id)).size, 31);
  assert.ok(cats.every((c) => c.topics.length > 0));
  console.log('topics:', cats.reduce((a, c) => a + c.topics.length, 0));
});
