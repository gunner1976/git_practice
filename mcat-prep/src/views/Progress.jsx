import { Row, Group, Bar, Status, pct, mmss } from '../ui.jsx';
import { SECTIONS, SECTION_NAMES } from '../lib/bank-core.mjs';
import { estimate, status } from '../lib/mastery.mjs';
import { MIN_CARS_FOR_BAND } from '../lib/derive.mjs';
import { topicDrill } from '../lib/select.mjs';

const TARGET = 127;

export default function Progress({ derived, bank, flat, go, start }) {
  const { cars } = derived;
  const official = derived.scores.filter((s) => s.cars).map((s) => s.cars);
  const best = official.length ? Math.max(...official) : null;
  const weak = Object.entries(derived.mastery)
    .filter(([k]) => !k.startsWith('skill|'))
    .map(([key, st]) => ({ key, ...estimate(st), status: status(st) }))
    .filter((w) => w.status === 'struggling' || w.status === 'developing')
    .sort((a, b) => a.mastery - b.mastery)
    .slice(0, 4);
  const tried = flat.topics.filter((t) => derived.mastery[t.key]?.attempts).length;

  // Position on the 118–132 scale for the score bar.
  const at = (s) => `${((s - 118) / 14) * 100}%`;

  return (
    <div className="screen">
      <section className="score-card">
        <div className="score-top">
          <div>
            <span className="eyebrow-label">CARS estimate</span>
            <div className={`score-big ${cars.band ? '' : 'empty-score'}`}>{cars.band ? `${cars.band.low}–${cars.band.high}` : 'Not yet'}</div>
            <span className="muted small">{cars.band ? `from your last ${cars.recentN} answers` : `${Math.max(0, MIN_CARS_FOR_BAND - cars.total)} more CARS answers to unlock`}</span>
          </div>
          <div className="score-side">
            <span className="eyebrow-label">Best official</span>
            <div className={`score-mid ${best ? '' : 'empty-score'}`}>{best ?? 'None'}</div>
            <span className="muted small">target {TARGET}+</span>
          </div>
        </div>
        <div className="scale" aria-hidden="true">
          <div className="scale-track" />
          {cars.band && <div className="scale-band" style={{ left: at(cars.band.low), width: `calc(${at(cars.band.high)} - ${at(cars.band.low)})` }} />}
          <div className="scale-target" style={{ left: at(TARGET) }}><span>{TARGET}</span></div>
          <span className="scale-end left">118</span><span className="scale-end right">132</span>
        </div>
        {cars.avgPassageMin ? <p className="small muted">{cars.avgPassageMin.toFixed(1)} min per passage lately (goal 10)</p> : null}
      </section>

      {cars.byType.length > 0 && (
        <Group title="CARS question types">
          {[...cars.byType].sort((a, b) => a.accuracy - b.accuracy).map((t) => (
            <Row key={t.type} title={t.type[0].toUpperCase() + t.type.slice(1)} sub={`${t.correct}/${t.n} right · ${mmss(t.avgSeconds)} each`} right={<span className="num">{pct(t.accuracy)}</span>}>
              <Bar value={t.accuracy} target={0.77} />
            </Row>
          ))}
        </Group>
      )}

      {weak.length > 0 && (
        <Group title="Struggling with">
          {weak.map((w) => (
            <Row key={w.key} title={w.key.split('|')[1]} sub={w.key.startsWith('type|') ? 'CARS question type' : `Category ${w.key.split('|')[0]}`}
              right={<Status value={w.status} />} onClick={() => start(topicDrill({ bank, derived, key: w.key }))} />
          ))}
        </Group>
      )}

      <Group>
        <Row icon="map" title="Topic map" sub={`${tried} of ${flat.topics.length} topics practised`} onClick={() => go('topics')} />
        <Row icon="redo" tone="red" title="Mistakes" sub="Re-test until you get them right twice" right={derived.errorLog.length ? <span className="count-badge">{derived.errorLog.length}</span> : null} onClick={() => go('errors')} />
        <Row icon="trophy" tone="orange" title="Official scores" sub={derived.scores.length ? `${derived.scores.length} logged` : 'Log AAMC practice exams'} onClick={() => go('scores')} />
      </Group>

      <Group title="Sections">
        {SECTIONS.filter((s) => s !== 'CARS').map((s) => {
          const topics = flat.topics.filter((t) => t.section === s);
          const n = topics.filter((t) => derived.mastery[t.key]?.attempts).length;
          return (
            <Row key={s} title={SECTION_NAMES[s]} sub={`${n} of ${topics.length} topics practised`} onClick={() => go('topics', s)}>
              <Bar value={n / topics.length} />
            </Row>
          );
        })}
      </Group>
    </div>
  );
}
