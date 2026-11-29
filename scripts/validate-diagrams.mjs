#!/usr/bin/env node
// Validates a step-through diagram file.
//   node scripts/validate-diagrams.mjs content/diagrams/bb-fc1.json
//
// Format: { "section": "BB", "diagrams": [ {
//   "id": "D-1A-1", "category": "1A", "title": "Enzymes speed reactions by lowering the energy barrier",
//   "cols": 3, "rows": 4,
//   "nodes": [ { "id": "sub", "label": "Substrate", "sub": "fits the active site", "col": 0, "row": 0,
//                "kind": "input|step|output|structure|signal|decision", "detail": "One or two sentences shown when tapped." } ],
//   "edges": [ { "from": "sub", "to": "es", "label": "binds" } ],
//   "groups": [ { "label": "Mitochondrion", "col": 1, "row": 0, "cols": 2, "rows": 3 } ],   (optional containers)
//   "steps": [ { "title": "Binding", "text": "Two or three sentences.", "show": ["sub", "enz", "es"] } ]
// } ] }
import { readFileSync } from 'node:fs';
import { flattenOutline } from '../src/lib/bank-core.mjs';

const path = process.argv[2];
if (!path) { console.error('usage: node scripts/validate-diagrams.mjs <file.json>'); process.exit(1); }
const flat = flattenOutline(JSON.parse(readFileSync(new URL('../content/outline.json', import.meta.url))));
let file;
try { file = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { console.error(`Invalid JSON: ${e.message}`); process.exit(1); }

const KINDS = new Set(['input', 'step', 'output', 'structure', 'signal', 'decision']);
const problems = [];
const ids = new Set();
for (const d of file.diagrams ?? []) {
  const where = d.id;
  if (ids.has(d.id)) problems.push(`${where}: duplicate diagram id`);
  ids.add(d.id);
  if (!flat.categories[d.category]) problems.push(`${where}: unknown category ${d.category}`);
  if (!d.title || d.title.length > 80) problems.push(`${where}: title missing or over 80 characters`);
  if (!(d.cols >= 1 && d.cols <= 4)) problems.push(`${where}: cols must be 1–4 (phones)`);
  if (!(d.rows >= 1 && d.rows <= 8)) problems.push(`${where}: rows must be 1–8`);
  const nodeIds = new Set();
  const cells = new Set();
  for (const n of d.nodes ?? []) {
    if (nodeIds.has(n.id)) problems.push(`${where}: duplicate node ${n.id}`);
    nodeIds.add(n.id);
    if (!n.label || n.label.length > 22) problems.push(`${where}/${n.id}: label missing or over 22 characters ("${n.label}")`);
    if (n.sub && n.sub.length > 30) problems.push(`${where}/${n.id}: sub over 30 characters ("${n.sub}")`);
    if (!n.detail || n.detail.length > 320) problems.push(`${where}/${n.id}: detail missing or over 320 characters`);
    if (!KINDS.has(n.kind)) problems.push(`${where}/${n.id}: kind must be one of ${[...KINDS].join(', ')}`);
    if (!(n.col >= 0 && n.col < d.cols && n.row >= 0 && n.row < d.rows)) problems.push(`${where}/${n.id}: col/row outside the ${d.cols}×${d.rows} grid`);
    const cell = `${n.col},${n.row}`;
    if (cells.has(cell)) problems.push(`${where}/${n.id}: two nodes share cell ${cell}`);
    cells.add(cell);
  }
  if ((d.nodes ?? []).length < 3) problems.push(`${where}: needs at least 3 nodes`);
  for (const e of d.edges ?? []) {
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) problems.push(`${where}: edge ${e.from}→${e.to} names a missing node`);
    if (e.label && e.label.length > 18) problems.push(`${where}: edge label over 18 characters ("${e.label}")`);
  }
  for (const g of d.groups ?? []) {
    if (!(g.col >= 0 && g.row >= 0 && g.col + g.cols <= d.cols && g.row + g.rows <= d.rows)) problems.push(`${where}: group "${g.label}" outside the grid`);
  }
  if ((d.steps ?? []).length < 2) problems.push(`${where}: needs at least 2 steps`);
  for (const [i, s] of (d.steps ?? []).entries()) {
    if (!s.title || !s.text) problems.push(`${where} step ${i + 1}: title and text required`);
    if (s.text && s.text.length > 420) problems.push(`${where} step ${i + 1}: text over 420 characters`);
    for (const id of s.show ?? []) if (!nodeIds.has(id)) problems.push(`${where} step ${i + 1}: shows missing node ${id}`);
    if (!(s.show ?? []).length) problems.push(`${where} step ${i + 1}: show at least one node`);
  }
  console.log(`${d.id} ${d.category} ${d.cols}×${d.rows}, ${d.nodes?.length ?? 0} nodes, ${d.steps?.length ?? 0} steps: ${d.title}`);
}
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log('OK');
