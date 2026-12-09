import { useState } from 'react';
import { addEvent } from '../lib/store.js';
import { Icon, Tile, Row, Group, Ring, Status, daysBetween, todayISO, pct } from '../ui.jsx';
import { estimate, status } from '../lib/mastery.mjs';
import { useActivePlan } from '../lib/usePlan.js';
import { passageSet, topicDrill, adaptive } from '../lib/select.mjs';
import { useApply, upcoming } from '../lib/apply.js';
import { DueChip } from './Apply.jsx';

const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
const short = (d) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// Today: where she is, the one thing to do next, and today's checklist.
export default function Today({ derived, bank, flat, go, start }) {
  const [showAll, setShowAll] = useState(false);
  const today = todayISO();
  const { plan, testDate } = useActivePlan(derived, flat);
  const day = plan.weeks.flatMap((w) => w.days).find((d) => d.day === today);
  const items = day?.items ?? [];
  const done = items.filter((it) => derived.planDone[it.key]).length;
  const daysToTest = daysBetween(today, testDate);
  const daysToStart = daysBetween(today, plan.start);
  const name = derived.settings.name;
  const { cars } = derived;
  const article = !!derived.habits[today]?.article;

  // Weakest area with enough evidence to trust.
  const weakest = Object.entries(derived.mastery)
    .filter(([k]) => !k.startsWith('skill|'))
    .map(([key, st]) => ({ key, ...estimate(st), status: status(st) }))
    .filter((w) => w.status === 'struggling' || w.status === 'developing')
    .sort((a, b) => a.mastery - b.mastery)[0];

  const shown = showAll ? items : items.slice(0, 4);
  const apply = useApply();
  const nextUp = upcoming(apply.items).slice(0, 3);

  return (
    <div className="screen">
      <section className="hero">
        <p className="hero-greet">{greet()}{name ? `, ${name}` : ''}</p>
        {daysToTest >= 0 ? (
          <div className="hero-count"><b>{daysToTest}</b><span>days to the MCAT<br />{short(testDate)}</span></div>
        ) : (
          <div className="hero-count"><span>Set your test date in Plan</span></div>
        )}
        <div className="hero-stats">
          <span><Icon name="flame" size={16} /> {derived.streak} day streak</span>
          <span><Icon name="progress" size={16} /> CARS {cars.band ? `${cars.band.low}–${cars.band.high}` : '—'}</span>
          {daysToStart > 0 && <span><Icon name="plan" size={16} /> Plan starts {short(plan.start)}</span>}
        </div>
      </section>

      {!derived.settings.personalized && (
        <button className="make-yours" onClick={() => go('personalize')}>
          <span className="swatch-row" aria-hidden="true"><i /><i /><i /><i /></span>
          <span className="cta-text"><b>Make it yours</b><span>Choose your colours and the voice that reads to you</span></span>
          <Icon name="chevron" />
        </button>
      )}

      {nextUp.length > 0 && (
        <Group title="Next up" action={<button className="text-link" onClick={() => go('apply')}>All</button>}>
          {nextUp.map((it) => (
            <Row key={it.id} icon="apply" tone="violet" title={it.title} sub={it.group && it.group !== 'All schools' ? it.group : null} right={<DueChip date={it.date} />} onClick={() => go('apply')} />
          ))}
        </Group>
      )}

      <button className="cta" onClick={() => start(passageSet({ bank, derived, count: 1 }))}>
        <span className="cta-icon"><Icon name="book" size={26} /></span>
        <span className="cta-text"><b>Daily CARS passage</b><span>10 minutes, timed</span></span>
        <Icon name="chevron" />
      </button>

      <div className="tile-grid">
        <Tile icon="run" tone="green" title="Run mode" sub="Listen, then quiz" onClick={() => go('run')} />
        <Tile icon="bolt" tone="violet" title="Smart practice" sub="Your weak spots" onClick={() => start(adaptive({ bank, derived, section: null, count: 10 }))} />
      </div>

      <Group title="Today's plan" action={<button className="text-link" onClick={() => go('plan')}>Full plan</button>}>
        {items.length ? (
          <>
            <div className="plan-head">
              <span className="ring-wrap"><Ring value={done / items.length} size={56} label={`${done} of ${items.length} done`} /><b>{done}/{items.length}</b></span>
              <span><b>{day.title ?? 'Study day'}</b><span className="muted small">{done === items.length ? 'All done. Nice work.' : `${items.length - done} left today`}</span></span>
            </div>
            {shown.map((it) => (
              <label key={it.key} className="check-row">
                <input type="checkbox" checked={!!derived.planDone[it.key]} onChange={(e) => addEvent('plan_done', { key: it.key, done: e.target.checked })} />
                <span>{it.title}</span>
              </label>
            ))}
            {items.length > 4 && <button className="show-more" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Show less' : `Show all ${items.length}`}</button>}
          </>
        ) : (
          <Row icon="plan" title={daysToStart > 0 ? `Your plan starts ${short(plan.start)}` : 'Nothing scheduled today'} sub="Practise anything, or read a long article" />
        )}
      </Group>

      {weakest && (
        <Group title="Focus next">
          <Row icon="practice" tone="red" title={weakest.key.split('|')[1]} sub={`${weakest.key.startsWith('type|') ? 'CARS question type' : `Category ${weakest.key.split('|')[0]}`} · ${pct(weakest.mastery)} estimated`}
            right={<Status value={weakest.status} />} onClick={() => start(topicDrill({ bank, derived, key: weakest.key }))} />
        </Group>
      )}

      <Group>
        <label className="check-row habit">
          <input type="checkbox" checked={article} onChange={(e) => addEvent('habit', { day: today, article: e.target.checked })} />
          <span>I read one long article today</span>
        </label>
      </Group>
    </div>
  );
}
