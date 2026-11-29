// Week-by-week study plan from the start date to test day.
//
// Shape: content review spread over the first ~60% of weeks, daily CARS throughout,
// full-length tests on Saturdays (AAMC Sample first as a diagnostic, AAMC FL1–4 in
// the final weeks where they predict best), and a light taper week before the test.

const DAY = 86_400_000;
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * DAY);
const parse = (s) => new Date(`${s}T12:00:00Z`);
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TEST_DATES = ['2027-06-11', '2027-05-07', '2027-05-13'];

// Which of the Kaplan review books covers a category, from the disciplines of its
// topics. Only the book names are referenced; none of their content is in the app.
const BOOKS = { BIO: 'Biology', BC: 'Biochemistry', GC: 'General Chemistry', OC: 'Organic Chemistry', PHY: 'Physics and Math', PSY: 'Behavioral Sciences', SOC: 'Behavioral Sciences' };
export function bookFor(cat) {
  const tally = {};
  for (const t of cat.topics ?? []) for (const d of t.disc ?? []) tally[BOOKS[d]] = (tally[BOOKS[d]] ?? 0) + 1;
  const ranked = Object.entries(tally).sort((x, y) => y[1] - x[1]).map(([b]) => b);
  return ranked.slice(0, ranked[1] && tally[ranked[1]] >= tally[ranked[0]] * 0.6 ? 2 : 1);
}
export const DEFAULT_START = '2027-01-03';

export function buildPlan({ start = DEFAULT_START, test = TEST_DATES[0], categories }) {
  const s = parse(start);
  const t = parse(test);
  const totalDays = Math.round((t - s) / DAY);
  const weeks = Math.ceil((totalDays + 1) / 7);
  const contentWeeks = Math.max(1, Math.round((weeks - 1) * 0.6));

  // Spread the 31 content categories over the content weeks, alternating sections.
  const cats = [...categories];
  const perWeek = Math.ceil(cats.length / contentWeeks);
  const weekCats = Array.from({ length: contentWeeks }, (_, i) => cats.slice(i * perWeek, (i + 1) * perWeek));

  // Saturday full-lengths. Keep the last week before test day free of full-lengths.
  const saturdays = [];
  for (let d = s; d < addDays(t, -6); d = addDays(d, 1)) if (d.getUTCDay() === 6) saturdays.push(iso(d));
  const flDays = pickFullLengthDays(saturdays);
  const aamc = ['AAMC Sample Test (diagnostic)', 'AAMC Practice Exam 1', 'AAMC Practice Exam 2', 'AAMC Practice Exam 3', 'AAMC Practice Exam 4'];
  const flLabel = {};
  flDays.forEach((day, i) => {
    if (i === 0) flLabel[day] = aamc[0];
    else {
      const fromEnd = flDays.length - i; // last four slots get FL1–4 in order
      flLabel[day] = fromEnd <= 4 ? aamc[5 - fromEnd] : 'Full-length (third-party, or this app\'s full CARS section + science sets)';
    }
  });

  const out = [];
  for (let w = 0; w < weeks; w++) {
    const taper = w === weeks - 1;
    const phase = taper ? 'Taper' : w < contentWeeks ? 'Content + CARS' : 'Practice tests + review';
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(s, w * 7 + i);
      if (d > t) break;
      const day = iso(d);
      const wd = d.getUTCDay();
      const items = [];
      if (day === test) {
        items.push({ kind: 'test', title: 'MCAT test day' });
      } else if (flLabel[day]) {
        items.push({ kind: 'full_length', title: flLabel[day] });
      } else if (taper) {
        const daysOut = Math.round((t - d) / DAY);
        if (daysOut === 1) items.push({ kind: 'rest', title: 'Rest. Light walk, pack ID and snacks, early night.' });
        else items.push({ kind: 'cars', title: '1–2 CARS passages to stay sharp' }, { kind: 'review', title: 'Light error-log review, no new content' });
      } else if (wd === 0) {
        items.push({ kind: 'review', title: 'Review the week: error log re-test and notes' }, { kind: 'rest', title: 'Half day off' });
      } else if (flDays.includes(iso(addDays(d, -1)))) {
        items.push({ kind: 'review', title: 'Full-length review: every missed and guessed question' });
      } else {
        items.push({ kind: 'cars', title: w < contentWeeks ? 'CARS: 2 timed passages + review' : 'CARS: 3 timed passages + review' });
        if (w < contentWeeks) {
          const c = weekCats[w];
          const cat = c[(wd - 1) % c.length];
          if (cat) items.push({ kind: 'content', title: `Content: ${cat.id} ${cat.name}`, category: cat.id, books: bookFor(cat) });
        } else {
          items.push({ kind: 'content', title: 'Smart practice on weakest topics (30–40 questions)' });
        }
        items.push({ kind: 'habit', title: 'Read one long article (humanities or social science)' });
      }
      days.push({ day, weekday: WEEKDAY[wd], items: items.map((it, j) => ({ ...it, key: `${day}#${j}` })) });
    }
    out.push({ week: w + 1, phase, start: days[0]?.day, focus: weekCats[w]?.map((c) => c.id) ?? [], days });
  }
  return { weeks: out, fullLengths: flDays.map((d) => ({ day: d, title: flLabel[d] })) };
}

// First Saturday = diagnostic; one every four weeks during content review (so content
// weeks stay for content); weekly for the last five slots.
function pickFullLengthDays(sats) {
  if (sats.length <= 6) return sats;
  const chosen = new Set([sats[0]]);
  const tail = sats.slice(-5);
  tail.forEach((d) => chosen.add(d));
  for (let i = 4; i < sats.length - 5; i += 4) chosen.add(sats[i]);
  return sats.filter((d) => chosen.has(d));
}

// Turns an imported day-by-day plan ({ start, test, days: [{day, weekday, title, kind, items: [text]}] })
// into the same shape buildPlan returns, so the Plan and Home screens can show either.
export function importedPlan(data) {
  const days = [...(data.days ?? [])].sort((a, b) => (a.day < b.day ? -1 : 1));
  const weeks = [];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  days.forEach((d, i) => {
    const w = Math.floor(i / 7);
    weeks[w] ??= { week: w + 1, phase: MONTHS[Number(d.day.slice(5, 7)) - 1], start: d.day, focus: [], days: [] };
    weeks[w].days.push({
      day: d.day,
      weekday: d.weekday,
      title: d.title,
      items: d.items.map((t, j) => ({ key: `r:${d.day}#${j}`, title: t, kind: j === 0 && (d.kind === 'full_length' || d.kind === 'test') ? d.kind : 'task' })),
    });
  });
  const fullLengths = days.filter((d) => d.kind === 'full_length').map((d) => ({ day: d.day, title: d.title }));
  return { weeks, fullLengths, start: days[0]?.day, test: data.test ?? days.at(-1)?.day, goal: data.goal, name: data.name };
}
