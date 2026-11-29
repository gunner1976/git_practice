import { Card } from '../ui.jsx';
import { SECTION_NAMES } from '../lib/bank-core.mjs';
import { adaptive, passageSet, errorRetest } from '../lib/select.mjs';

export default function Practice({ derived, bank, lessons, start, go }) {
  const carsPassages = Object.values(bank.passages).filter((p) => p.section === 'CARS').length;
  const count = (s) => bank.list.filter((q) => q.section === s).length;
  const errs = derived.errorLog.length;

  const nLessons = Object.keys(lessons).length;
  return (
    <div className="stack">
      <Card title="Learn by voice">
        <div className="choice-grid">
          <button className="choice feature" onClick={() => go('run')}>
            <b>Run mode</b><span>Listen to a lesson while you run, then walk and answer spoken questions. {nLessons ? `${nLessons} lessons.` : ''}</span>
          </button>
          <button className="choice feature" onClick={() => go('tutor')}>
            <b>Voice tutor</b><span>Ask anything out loud and hear the answer.</span>
          </button>
        </div>
      </Card>

      <Card title="CARS">
        <p className="muted small">Timed, exam conditions: about 10 minutes per passage, explanations at the end. {carsPassages} passages in the bank.</p>
        <div className="choice-grid">
          <button className="choice" onClick={() => start(passageSet({ bank, derived, count: 1 }))}>
            <b>1 passage</b><span>10 min</span>
          </button>
          <button className="choice" onClick={() => start(passageSet({ bank, derived, count: Math.min(3, carsPassages) }))}>
            <b>3 passages</b><span>30 min</span>
          </button>
          <button className="choice" onClick={() => start(passageSet({ bank, derived, count: 9 }))}>
            <b>Full CARS section</b><span>9 passages · 90 min, like test day</span>
          </button>
        </div>
        <p className="fine">Passages you haven't seen come first; after that, the ones heaviest in the question types you miss most.</p>
      </Card>

      {['BB', 'CP', 'PS'].map((s) => (
        <Card key={s} title={SECTION_NAMES[s]}>
          <p className="muted small">{count(s)} questions in the bank.</p>
          <div className="choice-grid">
            <button className="choice" onClick={() => start(adaptive({ bank, derived, section: s, count: 10 }))}>
              <b>Smart practice</b><span>10 questions · instant feedback</span>
            </button>
            <button className="choice" onClick={() => start(passageSet({ bank, derived, section: s, count: 1 }))}>
              <b>Timed passage</b><span>exam pacing</span>
            </button>
          </div>
        </Card>
      ))}

      <Card title="Mixed and review">
        <div className="choice-grid">
          <button className="choice" onClick={() => start(adaptive({ bank, derived, section: null, count: 15 }))}>
            <b>Smart mix</b><span>15 questions across the sciences</span>
          </button>
          <button className="choice" disabled={!errs} onClick={() => start(errorRetest({ bank, derived, count: 15 }))}>
            <b>Re-test errors</b><span>{errs ? `${errs} in your error log` : 'error log is empty'}</span>
          </button>
        </div>
        <p className="fine">Smart practice weights topics you're weak on, haven't tried, or haven't seen in a while. It still mixes in strong topics so they don't fade.</p>
      </Card>
    </div>
  );
}
