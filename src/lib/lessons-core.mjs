// Spoken lessons for Run mode. Pure functions shared by the app, tests and scripts.

// Turns a lesson file into a bank-format file so each lesson's check questions
// join the question bank: they feed the mastery model and error log like any other.
export function lessonsToBankFile(file) {
  return {
    section: file.section,
    source: 'lesson',
    passages: [],
    discretes: (file.lessons ?? []).flatMap((l) =>
      l.segments.flatMap((s, si) => (s.checks ?? []).map((q) => ({ ...q, lessonId: l.id, segment: si }))),
    ),
  };
}

export function indexLessons(files) {
  const lessons = {};
  for (const f of files) for (const l of f.lessons ?? []) lessons[l.id] = { ...l, section: f.section };
  return lessons;
}

const WPM = 150; // comfortable listening pace
export const segmentMinutes = (s) => s.paragraphs.reduce((n, p) => n + p.split(/\s+/).length, 0) / WPM;
