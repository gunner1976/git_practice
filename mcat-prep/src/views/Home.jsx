import { useMemo } from 'react';
import { addEvent } from '../lib/store.js';
import { Card, Bar, Status, Tile, pct, mmss, daysBetween, todayISO, Empty } from '../ui.jsx';
import { SECTIONS, SECTION_NAMES } from '../lib/bank-core.mjs';
import { estimate, status } from '../lib/mastery.mjs';
import { MIN_CARS_FOR_BAND } from '../lib/derive.mjs';
import { buildPlan, TEST_DATES, DEFAULT_START } from '../lib/plan.mjs';
import { passageSet, topicDrill } from '../lib/select.mjs';

const TARGET = 127;

export default function Home({ derived, bank, flat, go, start }) {
  const today = todayISO();
  const testDate = derived.settings.testDate ?? TEST_DATES[0];
  const name = derived.settings.name;
  const plan = useMemo(() => buildPlan({ test: testDate, categories: Object.values(flat.categories) }), [testDate, flat]);
  const todayPlan = plan.weeks.flatMap((w) => w.days).find((d) => d.day === today);
  const daysToTest = daysBetween(today, testDate);
  const daysToStart = daysBetween(today, DEFAULT_START);
  const { cars } = derived;
  const officialCars = derived.scores.filter((s) => s.cars).map((s) => s.cars);
  const bestOfficial = officialCars.length ? Math.max(...officialCars) : null;

  // Weak spots across everything she has attempted.
  const weak = Object.entries(derived.mastery)
    .filter(([k]) => !k.startsWith('skill|'))
    .map(([key, st]) => ({ key, ...estimate(st), status: status(st) }))
    .filter((w) => w.status === 'struggling' || w.status === 'developing')
    .sort((a, b) => a.mastery - b.mastery)
    .slice(0, 5);

  // Coverage by section: topics attempted vs. topics in the outline.
  const coverage = SECTIONS.filter((s) => s !== 'CARS').map((s) => {
    const topics = flat.topics.filter((t) => t.section === s);
    const attempted = topics.filter((t) => derived.mastery[t.key]?.attempts > 0);
    const inBank = new Set(bank.list.filter((q) => q.section === s).map((q) => `${q.category}|${q.topic}`));
    const avg = attempted.length ? attempted.reduce((sum, t) => sum + estimate(derived.mastery[t.key]).mastery, 0) / attempted.length : null;
    return { s, total: topics.length, attempted: attempted.length, banked: topics.filter((t) => inBank.has(t.key)).length, avg };
  });

  const articleToday = !!derived.habits[today]?.article;

  return (
    <div className="stack">
      <div className="hero">
        <p className="muted">{name ? `Hi ${name}.` : 'MCAT prep'}</p>
        {daysToTest >= 0 ? (
          <h1>{daysToTest} days to test day <span className="muted">({new Date(`${testDate}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})</span></h1>
        ) : (
          <h1>Test day has passed. Update it in Settings.</h1>
        )}
        {daysToStart > 0 && <p className="muted">Full-time study starts Feb 1 ({daysToStart} days).</p>}
      </div>

      <Card title="Today">
        {todayPlan ? (
          <ul className="checklist">
            {todayPlan.items.map((it) => (
              <li key={it.key}>
                <label>
                  <input type="checkbox" checked={!!derived.planDone[it.key]} onChange={(e) => addEvent('plan_done', { key: it.key, done: e.target.checked })} />
                  <span>{it.title}</span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No plan for today yet. Your plan runs {DEFAULT_START} to {testDate}.</p>
        )}
        <div className="row-actions">
          <button className="btn primary" onClick={() => start(passageSet({ bank, derived, count: 1 }))}>Timed CARS passage</button>
          <button className="btn" onClick={() => go('practice')}>More practice</button>
        </div>
      </Card>

      <Card title="CARS score estimate" action={<button className="linkbtn small" onClick={() => go('scores')}>Official scores →</button>}>
        <div className="tiles">
          <Tile
            label="estimated band"
            value={cars.band ? `${cars.band.low}–${cars.band.high}` : '—'}
            sub={cars.band ? `from last ${cars.recentN} answers` : `${Math.max(0, MIN_CARS_FOR_BAND - cars.total)} more answers to unlock`}
          />
          <Tile label="best official CARS" value={bestOfficial ?? '—'} sub={`target ${TARGET}+`} />
          <Tile label="min per passage" value={cars.avgPassageMin ? cars.avgPassageMin.toFixed(1) : '—'} sub="last 10 · goal ≤ 10" />
        </div>
        <p className="fine">
          The band is a rough guide from accuracy on this tool's original passages. Official AAMC practice-test scores are the real measure; log them when you take them.
        </p>
      </Card>

      <Card title="CARS by question type">
        {cars.byType.length === 0 ? (
          <Empty>Do a timed passage to see which question types cost you points.</Empty>
        ) : (
          <table className="table">
            <thead><tr><th>Type</th><th>Accuracy</th><th>Avg</th><th /></tr></thead>
            <tbody>
              {[...cars.byType].sort((a, b) => a.accuracy - b.accuracy).map((t) => (
                <tr key={t.type}>
                  <td>{t.type}<div className="muted small">{t.correct}/{t.n}</div></td>
                  <td><Bar value={t.accuracy} target={0.77} label={`${pct(t.accuracy)} accuracy`} /><span className="small">{pct(t.accuracy)}</span></td>
                  <td>{mmss(t.avgSeconds)}</td>
                  <td><Status value={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="fine">The marker on each bar is about 77%, roughly the accuracy that corresponds to a 127.</p>
      </Card>

      <Card title="Where you're struggling">
        {weak.length === 0 ? (
          <Empty>Nothing flagged yet. Topics show up here once you've answered at least three questions on them.</Empty>
        ) : (
          <ul className="list">
            {weak.map((w) => (
              <li key={w.key}>
                <div>
                  <div>{w.key.split('|')[1]}</div>
                  <div className="muted small">{w.key.startsWith('type|') ? 'CARS question type' : `Category ${w.key.split('|')[0]}`} · {pct(w.mastery)} est.</div>
                </div>
                <Status value={w.status} />
                <button className="btn small" onClick={() => start(topicDrill({ bank, derived, key: w.key }))}>Drill</button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Coverage" action={<button className="linkbtn small" onClick={() => go('topics')}>Topic map →</button>}>
        {coverage.map((c) => (
          <div key={c.s} className="cov-row">
            <div className="cov-label"><b>{SECTION_NAMES[c.s]}</b><span className="muted small">{c.attempted}/{c.total} topics practised · avg {pct(c.avg)}</span></div>
            <Bar value={c.attempted / c.total} label={`${c.attempted} of ${c.total} topics practised`} />
            <div className="muted small">Question bank covers {c.banked} of {c.total} topics so far.</div>
          </div>
        ))}
      </Card>

      <Card title="Habits">
        <div className="tiles">
          <Tile label="day streak" value={derived.streak} sub="practice or reading" />
          <Tile label="questions answered" value={derived.answers.length} />
        </div>
        <label className="toggle-row">
          <input type="checkbox" checked={articleToday} onChange={(e) => addEvent('habit', { day: today, article: e.target.checked })} />
          <span>I read one long article today (humanities, philosophy, history, social science)</span>
        </label>
      </Card>
    </div>
  );
}
