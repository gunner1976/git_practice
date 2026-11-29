import { Tile, Row, Group, Bar, pct } from '../ui.jsx';
import { SECTION_NAMES } from '../lib/bank-core.mjs';
import { estimate } from '../lib/mastery.mjs';
import { adaptive, passageSet, errorRetest } from '../lib/select.mjs';

const SCIENCE = [
  ['BB', 'dna', 'green'],
  ['CP', 'flask', 'orange'],
  ['PS', 'brain', 'violet'],
];

export default function Practice({ derived, bank, flat, start, go }) {
  const errs = derived.errorLog.length;
  const mastery = (s) => {
    const keys = flat.topics.filter((t) => t.section === s).map((t) => derived.mastery[t.key]).filter(Boolean);
    return keys.length ? keys.reduce((n, st) => n + estimate(st).mastery, 0) / keys.length : null;
  };

  return (
    <div className="screen">
      <Group title="CARS">
        <div className="tile-grid three">
          <Tile icon="book" title="1 passage" sub="10 min" onClick={() => start(passageSet({ bank, derived, count: 1 }))} />
          <Tile icon="book" title="3 passages" sub="30 min" onClick={() => start(passageSet({ bank, derived, count: 3 }))} />
          <Tile icon="clock" tone="dark" title="Full section" sub="9 passages · 90 min" onClick={() => start(passageSet({ bank, derived, count: 9 }))} />
        </div>
      </Group>

      <Group title="Sciences">
        {SCIENCE.map(([s, icon, tone]) => {
          const m = mastery(s);
          return (
            <Row key={s} icon={icon} tone={tone} title={SECTION_NAMES[s]} sub={m == null ? 'Not started · 10 questions, instant feedback' : `${pct(m)} mastery · 10 questions`}
              onClick={() => start(adaptive({ bank, derived, section: s, count: 10 }))}>
              {m != null && <Bar value={m} />}
            </Row>
          );
        })}
        <Row icon="clock" tone="gray" title="Timed science passage" sub="Exam pacing, random section" onClick={() => start(passageSet({ bank, derived, section: SCIENCE[Math.floor(Math.random() * 3)][0], count: 1 }))} />
      </Group>

      <Group title="Review">
        <Row icon="redo" tone="red" title="Re-test mistakes" sub={errs ? `${errs} waiting` : 'Nothing to re-test'} right={errs ? <span className="count-badge">{errs}</span> : null}
          onClick={errs ? () => start(errorRetest({ bank, derived, count: 15 })) : undefined} />
        <Row icon="bolt" tone="violet" title="Smart mix" sub="15 questions across the sciences" onClick={() => start(adaptive({ bank, derived, section: null, count: 15 }))} />
      </Group>
    </div>
  );
}
