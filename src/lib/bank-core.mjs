// Turns content files + the outline into lookup tables the app and tests share.
// Pure functions only, so they run in Node tests and in the browser.

export const SECTION_NAMES = {
  CARS: 'Critical Analysis & Reasoning',
  BB: 'Bio / Biochem',
  CP: 'Chem / Phys',
  PS: 'Psych / Soc',
};
export const SECTIONS = ['CARS', 'BB', 'CP', 'PS'];

// Target seconds per question, from the real exam's timing.
export const TARGET_SECONDS = { CARS: 102, BB: 97, CP: 97, PS: 97 };

export const topicKey = (category, topic) => `${category}|${topic}`;

export function flattenOutline(outline) {
  const topics = []; // { key, section, fc, category, categoryName, topic, disc }
  const categories = {};
  for (const s of outline.sections) {
    for (const fc of s.foundationalConcepts ?? []) {
      for (const c of fc.categories) {
        categories[c.id] = { ...c, section: s.id, fc: fc.id };
        for (const t of c.topics) {
          const key = topicKey(c.id, t.name);
          // The outline lists some topics under more than one section; keep each placement.
          topics.push({ key, section: s.id, fc: fc.id, category: c.id, categoryName: c.name, topic: t.name, disc: t.disc });
        }
      }
    }
  }
  const cars = outline.sections.find((s) => s.id === 'CARS');
  return { topics, categories, carsSkills: cars.skills, carsAreas: cars.passageAreas };
}

// files: array of parsed content JSON files ({ section, source, passages, discretes })
export function buildBank(files) {
  const passages = {};
  const questions = {};
  for (const f of files) {
    for (const p of f.passages ?? []) {
      const { questions: qs, ...rest } = p;
      passages[p.id] = { ...rest, section: f.section, source: p.source ?? f.source, questionIds: qs.map((q) => q.id) };
      qs.forEach((q, i) => {
        questions[q.id] = { ...q, section: f.section, passageId: p.id, order: i };
      });
    }
    for (const q of f.discretes ?? []) {
      questions[q.id] = { ...q, section: f.section, passageId: null, order: 0 };
    }
  }
  return { passages, questions, list: Object.values(questions) };
}

// Mastery key a question contributes to. Science: its outline topic. CARS: its question type.
export function masteryKeys(q) {
  if (q.section === 'CARS') return [`type|${q.type}`, `skill|${q.skill}`];
  return [topicKey(q.category, q.topic)];
}

// Problems that would make a question unusable; empty array when the bank is clean.
export function validateBank(bank, flat) {
  const problems = [];
  const topicKeys = new Set(flat.topics.map((t) => t.key));
  const types = new Set(flat.carsSkills.flatMap((s) => s.questionTypes));
  for (const q of bank.list) {
    const where = q.id;
    const keys = Object.keys(q.options ?? {});
    if (keys.join('') !== 'ABCD') problems.push(`${where}: options must be A–D`);
    if (!keys.includes(q.answer)) problems.push(`${where}: answer ${q.answer} not an option`);
    for (const k of keys) if (!q.explanations?.[k]) problems.push(`${where}: missing explanation for ${k}`);
    if (!q.stem) problems.push(`${where}: missing stem`);
    if (q.section === 'CARS') {
      if (!types.has(q.type)) problems.push(`${where}: unknown CARS type "${q.type}"`);
      if (!['C1', 'C2', 'C3'].includes(q.skill)) problems.push(`${where}: bad CARS skill ${q.skill}`);
    } else {
      if (!topicKeys.has(topicKey(q.category, q.topic))) problems.push(`${where}: topic "${q.category} ${q.topic}" not in outline`);
      if (!['S1', 'S2', 'S3', 'S4'].includes(q.skill)) problems.push(`${where}: bad science skill ${q.skill}`);
    }
  }
  return problems;
}
