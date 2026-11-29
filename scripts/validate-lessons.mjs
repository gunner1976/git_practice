#!/usr/bin/env node
// Validates a spoken-lesson file.
//   node scripts/validate-lessons.mjs content/lessons/bb-fc1.json
//
// Format: { "section": "BB", "lessons": [ {
//   "id": "L-1A", "category": "1A", "title": "...",
//   "segments": [ { "title": "...", "paragraphs": ["...", ...], "checks": [question, question] } ]
// } ] }
// A question uses the bank format (id, category, topic, skill, difficulty, stem,
// options A–D, answer, explanations A–D), written to be understood by ear.
import { readFileSync } from 'node:fs';
import { flattenOutline, buildBank, validateBank } from '../src/lib/bank-core.mjs';
import { lessonsToBankFile } from '../src/lib/lessons-core.mjs';

const path = process.argv[2];
if (!path) { console.error('usage: node scripts/validate-lessons.mjs <file.json>'); process.exit(1); }
const flat = flattenOutline(JSON.parse(readFileSync(new URL('../content/outline.json', import.meta.url))));
let file;
try { file = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { console.error(`Invalid JSON: ${e.message}`); process.exit(1); }

const problems = [];
const words = (s) => s.split(/\s+/).filter(Boolean).length;
for (const l of file.lessons ?? []) {
  if (!flat.categories[l.category]) problems.push(`${l.id}: unknown category ${l.category}`);
  if (!l.segments?.length) problems.push(`${l.id}: no segments`);
  let total = 0;
  l.segments?.forEach((s, i) => {
    const w = s.paragraphs.reduce((n, p) => n + words(p), 0);
    total += w;
    if (w < 300 || w > 650) problems.push(`${l.id} segment ${i + 1}: ${w} words (aim 380–520, about 3 minutes spoken)`);
    for (const p of s.paragraphs) {
      if (p.length > 1500) problems.push(`${l.id} segment ${i + 1}: a paragraph is ${p.length} characters (max 1500)`);
      if (/[=<>^_{}|\\]|\$/.test(p)) problems.push(`${l.id} segment ${i + 1}: symbols that don't read aloud well: "${p.match(/.{0,20}[=<>^_{}|\\$].{0,20}/)?.[0]}"`);
    }
    if ((s.checks ?? []).length < 2) problems.push(`${l.id} segment ${i + 1}: needs at least 2 checks`);
    for (const q of s.checks ?? []) {
      if (q.category !== l.category) problems.push(`${q.id}: category ${q.category} differs from lesson ${l.category}`);
      for (const k of ['A', 'B', 'C', 'D']) if (words(q.options?.[k] ?? '') > 14) problems.push(`${q.id}: option ${k} is long for listening (${words(q.options[k])} words; keep ≤ 14)`);
    }
  });
  console.log(`${l.id} ${l.title}: ${l.segments?.length ?? 0} segments, ${total} words (~${Math.round(total / 150)} min spoken)`);
}
const bankFile = lessonsToBankFile(file);
const bank = buildBank([bankFile]);
problems.push(...validateBank(bank, flat));
const counts = {};
for (const q of bank.list) counts[q.answer] = (counts[q.answer] ?? 0) + 1;
console.log(`${bank.list.length} check questions, answer spread ${JSON.stringify(counts)}`);
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log('OK');
