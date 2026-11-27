#!/usr/bin/env node
// Grows the question bank with original MCAT-style passages and questions.
//
//   node scripts/generate.mjs --section CARS --passages 3
//   node scripts/generate.mjs --section BB --passages 2 --discretes 10
//   node scripts/generate.mjs --section PS --discretes 15 --dry-run
//
// Targets whatever the bank covers least (topics for science, passage disciplines
// for CARS), writes each set, then has the model answer every question blind and
// drops any question whose blind answer disagrees with the key. Output lands in
// content/generated/, which the app loads automatically. Review before committing.

import Anthropic from '@anthropic-ai/sdk';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { flattenOutline, buildBank, validateBank } from '../src/lib/bank-core.mjs';

const MODEL = 'claude-opus-5-5';
const ROOT = new URL('../content/', import.meta.url);

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
    return acc;
  }, []),
);
const section = String(args.section ?? '').toUpperCase();
const nPassages = Number(args.passages ?? 0);
const nDiscretes = Number(args.discretes ?? 0);
const dryRun = !!args['dry-run'];
if (!['CARS', 'BB', 'CP', 'PS'].includes(section) || (!nPassages && !nDiscretes)) {
  console.error('Usage: node scripts/generate.mjs --section CARS|BB|CP|PS [--passages N] [--discretes N] [--dry-run]');
  process.exit(1);
}
if (section === 'CARS' && nDiscretes) {
  console.error('CARS has no discrete questions; use --passages.');
  process.exit(1);
}

// ---------- load current bank ----------
const outline = JSON.parse(readFileSync(new URL('outline.json', ROOT)));
const flat = flattenOutline(outline);
const files = [];
for (const dir of ['bank', 'generated']) {
  let names = [];
  try { names = readdirSync(new URL(`${dir}/`, ROOT)); } catch { continue; }
  for (const n of names.filter((x) => x.endsWith('.json'))) files.push(JSON.parse(readFileSync(new URL(`${dir}/${n}`, ROOT))));
}
const bank = buildBank(files);

// ---------- choose targets ----------
function leastCovered(items, countOf, n) {
  return [...items].sort((a, b) => countOf(a) - countOf(b) || Math.random() - 0.5).slice(0, n);
}
const cars = outline.sections.find((s) => s.id === 'CARS');
const disciplineCount = {};
for (const p of Object.values(bank.passages)) if (p.section === 'CARS') disciplineCount[p.discipline] = (disciplineCount[p.discipline] ?? 0) + 1;
const disciplines = cars.passageAreas.flatMap((a) => a.disciplines.map((d) => ({ area: a.id, discipline: d })));

const sectionTopics = flat.topics.filter((t) => t.section === section);
const topicCount = (t) => bank.list.filter((q) => q.category === t.category && q.topic === t.topic).length;

const jobs = [];
if (section === 'CARS') {
  for (const d of leastCovered(disciplines, (d) => disciplineCount[d.discipline] ?? 0, nPassages)) {
    jobs.push({ kind: 'cars', target: d });
    disciplineCount[d.discipline] = (disciplineCount[d.discipline] ?? 0) + 1;
  }
} else {
  // A passage centres on one content category with its least-covered topics.
  const cats = Object.values(flat.categories).filter((c) => c.section === section);
  const catCount = (c) => sectionTopics.filter((t) => t.category === c.id).reduce((s, t) => s + topicCount(t), 0);
  const planned = new Set(); // topics already targeted by a passage in this run
  for (const c of leastCovered(cats, catCount, nPassages)) {
    const topics = leastCovered(sectionTopics.filter((t) => t.category === c.id), topicCount, 3);
    topics.forEach((t) => planned.add(t.key));
    jobs.push({ kind: 'science-passage', target: { category: c, topics } });
  }
  if (nDiscretes) {
    const topics = leastCovered(sectionTopics.filter((t) => !planned.has(t.key)), topicCount, nDiscretes);
    for (let i = 0; i < topics.length; i += 5) jobs.push({ kind: 'discretes', target: { topics: topics.slice(i, i + 5) } });
  }
}

// Rough cost: Opus 5.5 at $4 / $20 per million input / output tokens (USD).
const est = jobs.reduce((s, j) => s + (j.kind === 'discretes' ? 0.12 : 0.22), 0);
console.log(`${jobs.length} generation call(s), each followed by a blind-verification call. Estimated cost ≈ US$${est.toFixed(2)}.`);
for (const j of jobs) {
  if (j.kind === 'cars') console.log(`  CARS passage: ${j.target.area} / ${j.target.discipline}`);
  else if (j.kind === 'science-passage') console.log(`  ${section} passage: ${j.target.category.id} · ${j.target.topics.map((t) => t.topic).join('; ')}`);
  else console.log(`  ${section} discretes: ${j.target.topics.map((t) => `${t.category} ${t.topic}`).join('; ')}`);
}
if (dryRun) process.exit(0);

// ---------- prompts ----------
const STYLE = `You write original practice material for the MCAT (Medical College Admission Test), for one student preparing on her own.

Hard rules:
- Everything must be original. Do not reproduce, paraphrase, or imitate the specific passages or questions of the AAMC, Kaplan, Blueprint, Princeton Review, UWorld, Jack Westin, Khan Academy, or any other prep company. Do not quote copyrighted text.
- Match the real exam's format: four answer choices (A–D), exactly one defensibly correct answer, no "all/none of the above," no "I and II only" unless the item genuinely needs a Roman-numeral format.
- Science content must be accurate at the level of an introductory university course and the AAMC content outline. Use SI units and standard notation.
- Write an explanation for every option: why the correct one is right, and for each wrong one the specific flaw (contradicts the passage, true but doesn't answer the question, too extreme, reverses the relationship, out of scope, calculation error, and so on).
- Wrong answers must be plausible to a well-prepared student. Avoid giveaways such as one option being much longer or more qualified than the rest.
- Vary which letter is correct across the set.
- Difficulty is 1 (easy) to 5 (hardest typical MCAT item). Aim for a spread centred on 3.`;

const CARS_GUIDE = `CARS passages: 500–650 words of argumentative prose in a humanities or social-science discipline, with a discernible authorial voice and at least one position the author argues against. Write like a thoughtful essayist or scholar, not a textbook. Separate paragraphs with a blank line (\\n\\n).
Questions (6 per passage) should match the AAMC skill weights: about 30% Foundations of Comprehension (C1: main idea, detail, meaning in context, tone), 30% Reasoning Within the Text (C2: inference, function of a claim, evaluating evidence), and 40% Reasoning Beyond the Text (C3: application, new information). Use exactly these type labels: "main idea", "detail", "meaning in context", "tone", "inference", "function of a claim", "evaluating evidence", "application", "new information". Every correct answer must be supported by the passage text; quote or point to it in the explanation.`;

const SCIENCE_GUIDE = `Science passages: 250–400 words describing an experiment, a clinical or biological scenario, or a physical system, usually with a small data table written as bullet lines (e.g. "Table 1 …\\n• condition: value"). Questions (4–5 per passage) should mix the four scientific inquiry skills roughly as on the exam: S1 knowledge of concepts (35%), S2 scientific reasoning and problem solving (45%), S3 research design and execution (10%), S4 data-based and statistical reasoning (10%). Several questions should require combining the passage with outside content knowledge. Discrete questions stand alone and test one topic each.
Every question must name its content category id and topic using exactly the strings given.`;

const optionSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['A', 'B', 'C', 'D'],
  properties: { A: { type: 'string' }, B: { type: 'string' }, C: { type: 'string' }, D: { type: 'string' } },
};
const questionSchema = (cars) => ({
  type: 'object',
  additionalProperties: false,
  required: cars ? ['skill', 'type', 'difficulty', 'stem', 'options', 'answer', 'explanations'] : ['category', 'topic', 'skill', 'difficulty', 'stem', 'options', 'answer', 'explanations'],
  properties: {
    ...(cars ? { skill: { type: 'string', enum: ['C1', 'C2', 'C3'] }, type: { type: 'string' } } : { category: { type: 'string' }, topic: { type: 'string' }, skill: { type: 'string', enum: ['S1', 'S2', 'S3', 'S4'] } }),
    difficulty: { type: 'integer' },
    stem: { type: 'string' },
    options: optionSchema,
    answer: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
    explanations: optionSchema,
  },
});
const passageSchema = (cars) => ({
  type: 'object',
  additionalProperties: false,
  required: ['title', 'body', 'questions'],
  properties: { title: { type: 'string' }, body: { type: 'string' }, questions: { type: 'array', items: questionSchema(cars) } },
});
const discreteSchema = { type: 'object', additionalProperties: false, required: ['questions'], properties: { questions: { type: 'array', items: questionSchema(false) } } };
const verifySchema = {
  type: 'object',
  additionalProperties: false,
  required: ['answers'],
  properties: { answers: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['index', 'answer', 'confidence'], properties: { index: { type: 'integer' }, answer: { type: 'string', enum: ['A', 'B', 'C', 'D'] }, confidence: { type: 'string', enum: ['high', 'medium', 'low'] } } } } },
};

function prompt(job) {
  const t = job.target;
  if (job.kind === 'cars') {
    return `${CARS_GUIDE}\n\nWrite one CARS passage in the discipline "${t.discipline}" (${t.area === 'HUM' ? 'humanities' : 'social sciences'}), with 6 questions. Choose a specific, interesting question within the discipline that has not been worn out by test-prep material.`;
  }
  if (job.kind === 'science-passage') {
    const topics = t.topics.map((x) => `- category "${x.category}", topic "${x.topic}"`).join('\n');
    return `${SCIENCE_GUIDE}\n\nWrite one passage for content category ${t.category.id} (${t.category.name}) with 5 questions. Centre it on these topics, labelling each question with one of them:\n${topics}`;
  }
  const topics = t.topics.map((x) => `- category "${x.category}", topic "${x.topic}"`).join('\n');
  return `${SCIENCE_GUIDE}\n\nWrite ${t.topics.length} discrete (stand-alone) questions, one for each of these topics, labelled with exactly these strings:\n${topics}`;
}

// ---------- API ----------
const client = new Anthropic();

async function call(system, user, schema, effort) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort, format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content: user }],
  });
  if (res.stop_reason === 'refusal') throw new Error(`refused: ${res.stop_details?.explanation ?? 'no detail'}`);
  if (res.stop_reason === 'max_tokens') throw new Error('hit max_tokens; try fewer questions per call');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return { data: JSON.parse(text), usage: res.usage };
}

// Blind check: answer each question without the key; keep only agreements.
async function verify(passage, questions) {
  const lines = questions.map((q, i) => `Question ${i}: ${q.stem}\n${Object.entries(q.options).map(([k, v]) => `${k}. ${v}`).join('\n')}`).join('\n\n');
  const { data } = await call(
    'You are an expert MCAT tutor. Answer each question with the single best option. Reason carefully; if a question is ambiguous or has no single defensible answer, give your best guess with low confidence.',
    `${passage ? `Passage:\n${passage}\n\n` : ''}${lines}`,
    verifySchema,
    'high',
  );
  const byIndex = Object.fromEntries(data.answers.map((a) => [a.index, a]));
  return questions.filter((q, i) => {
    const v = byIndex[i];
    const ok = v && v.answer === q.answer && v.confidence !== 'low';
    if (!ok) console.log(`    dropped: "${q.stem.slice(0, 70)}…" (key ${q.answer}, blind ${v?.answer ?? '?'}/${v?.confidence ?? '?'})`);
    return ok;
  });
}

const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const tag = Math.random().toString(36).slice(2, 6);
const out = { section, source: 'generated', model: MODEL, createdAt: new Date().toISOString(), passages: [], discretes: [] };
let seq = 0;
const id = (kind) => `${section.toLowerCase()}-g${stamp}${tag}-${kind}${String(++seq).padStart(2, '0')}`;

for (const job of jobs) {
  const label = job.kind === 'cars' ? job.target.discipline : job.kind === 'discretes' ? 'discretes' : job.target.category.id;
  process.stdout.write(`Generating ${label}… `);
  try {
    const cars = job.kind === 'cars';
    const schema = job.kind === 'discretes' ? discreteSchema : passageSchema(cars);
    const { data, usage } = await call(STYLE, prompt(job), schema, 'high');
    console.log(`ok (${usage.input_tokens} in / ${usage.output_tokens} out)`);
    const kept = await verify(job.kind === 'discretes' ? null : data.body, data.questions);
    if (job.kind === 'discretes') {
      for (const q of kept) out.discretes.push({ id: id('d'), ...q });
    } else if (kept.length >= (cars ? 4 : 3)) {
      const pid = id('p');
      out.passages.push({
        id: pid,
        ...(cars ? { area: job.target.area, discipline: job.target.discipline } : {}),
        title: data.title,
        body: data.body,
        questions: kept.map((q, i) => ({ id: `${pid}-q${i + 1}`, ...q })),
      });
    } else {
      console.log(`    passage discarded: only ${kept.length} questions survived verification`);
    }
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) console.log('rate limited; skipping (re-run later)');
    else if (err instanceof Anthropic.APIError) console.log(`API error ${err.status}: ${err.message}`);
    else console.log(`failed: ${err.message}`);
  }
}

// Validate against the outline before writing anything.
const problems = validateBank(buildBank([out]), flat);
if (problems.length) {
  console.log('\nSome items failed validation and were removed:');
  problems.forEach((p) => console.log('  ' + p));
  const bad = new Set(problems.map((p) => p.split(':')[0]));
  out.discretes = out.discretes.filter((q) => !bad.has(q.id));
  out.passages = out.passages.map((p) => ({ ...p, questions: p.questions.filter((q) => !bad.has(q.id)) })).filter((p) => p.questions.length >= 3);
}

const total = out.passages.reduce((s, p) => s + p.questions.length, 0) + out.discretes.length;
if (!total) {
  console.log('\nNothing to write.');
  process.exit(1);
}
mkdirSync(new URL('generated/', ROOT), { recursive: true });
const file = new URL(`generated/${section.toLowerCase()}-${stamp}-${tag}.json`, ROOT);
writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
console.log(`\nWrote ${total} questions to ${file.pathname}. Review them, then run npm test before committing.`);
