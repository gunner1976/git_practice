#!/usr/bin/env node
// Evens out which letter holds the correct answer in a content file, so a student
// can't gain points by favouring one letter. It moves the correct option (with its
// explanation) into an under-used letter by swapping two options. Questions whose
// options have a natural order (numbers, "I only / II only", etc.) are left alone.
//   node scripts/rebalance-keys.mjs content/bank/cars.json [--dry-run]
import { readFileSync, writeFileSync } from 'node:fs';

const path = process.argv[2];
const dry = process.argv.includes('--dry-run');
const file = JSON.parse(readFileSync(path, 'utf8'));
const qs = [...(file.passages ?? []).flatMap((p) => p.questions), ...(file.discretes ?? [])];
const L = ['A', 'B', 'C', 'D'];

const ordered = (q) => {
  const vals = L.map((k) => q.options[k]);
  if (vals.every((v) => /^[\s\d.,−\-+/×^()°%µa-zA-Z⁰-⁹₀-₉·]*\d/.test(v) && /^[\s−\-+]?\d|^\d/.test(v.trim()))) return true; // numeric answers
  if (vals.some((v) => /\b(?:only|both|neither|all of|none of)\b/i.test(v) && /\bI{1,3}\b/.test(v))) return true;
  return false;
};
const refersToLetters = (q) => /\b(?:option|choice|answer)s? [A-D]\b/i.test([q.stem, ...Object.values(q.explanations)].join(' '));

const count = () => Object.fromEntries(L.map((k) => [k, qs.filter((q) => q.answer === k).length]));
const target = qs.length / 4;
let c = count();
console.log('before', JSON.stringify(c));

let moved = 0;
for (const q of qs) {
  if (c[q.answer] <= Math.ceil(target) || ordered(q) || refersToLetters(q)) continue;
  const to = L.filter((k) => k !== q.answer).sort((a, b) => c[a] - c[b])[0];
  if (c[to] >= Math.floor(target)) continue;
  const from = q.answer;
  [q.options[from], q.options[to]] = [q.options[to], q.options[from]];
  [q.explanations[from], q.explanations[to]] = [q.explanations[to], q.explanations[from]];
  q.answer = to;
  c[from]--; c[to]++; moved++;
}
console.log('after ', JSON.stringify(count()), `(${moved} questions re-lettered)`);
if (!dry) writeFileSync(path, JSON.stringify(file, null, 2) + '\n');
