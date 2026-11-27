#!/usr/bin/env node
// Validates one content file against the outline and the bank format.
//   node scripts/validate-file.mjs content/bank/bb-fc1.json
import { readFileSync } from 'node:fs';
import { flattenOutline, buildBank, validateBank } from '../src/lib/bank-core.mjs';

const path = process.argv[2];
if (!path) { console.error('usage: node scripts/validate-file.mjs <file.json>'); process.exit(1); }
const outline = JSON.parse(readFileSync(new URL('../content/outline.json', import.meta.url)));
const flat = flattenOutline(outline);
let file;
try { file = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { console.error(`Invalid JSON: ${e.message}`); process.exit(1); }
const bank = buildBank([file]);
const problems = validateBank(bank, flat);
const counts = {};
for (const q of bank.list) counts[q.answer] = (counts[q.answer] ?? 0) + 1;
const topics = new Set(bank.list.filter((q) => q.topic).map((q) => `${q.category}|${q.topic}`));
console.log(`${bank.list.length} questions, ${Object.keys(bank.passages).length} passages, ${topics.size} distinct topics, answer key spread ${JSON.stringify(counts)}`);
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log('OK');
