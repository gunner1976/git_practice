import { Icon, Row, Group } from '../ui.jsx';
import { SECTION_NAMES } from '../lib/bank-core.mjs';

// Learn: Run mode, the voice tutor, and every lesson (see it, read it, hear it).
import { GRAPHS_BY_CATEGORY } from '../components/Graphs.jsx';
import { ANATOMY_URL } from '../lib/anatomy.js';

export default function Listen({ derived, lessons, diagrams, go }) {
  const bySection = ['BB', 'CP', 'PS'].map((s) => [s, Object.values(lessons).filter((l) => l.section === s).sort((a, b) => a.category.localeCompare(b.category, undefined, { numeric: true }))]);
  return (
    <div className="screen">
      <div className="feature-pair">
        <button className="feature green" onClick={() => go('run')}>
          <Icon name="run" size={30} />
          <b>Run mode</b>
          <span>Listen while you run, answer while you walk</span>
        </button>
        <button className="feature blue" onClick={() => go('tutor')}>
          <Icon name="mic" size={30} />
          <b>Voice tutor</b>
          <span>Ask anything out loud</span>
        </button>
      </div>
      <a className="feature-wide" href={ANATOMY_URL} target="_blank" rel="noopener noreferrer">
        <Icon name="map" size={26} />
        <span><b>3D anatomy</b><span>Turn, peel and explore every organ system</span></span>
      </a>

      <p className="lead">Every topic can be seen as diagrams, read, or heard. Tap one to start.</p>

      {bySection.map(([s, list]) => (
        <Group key={s} title={SECTION_NAMES[s]}>
          {list.map((l) => {
            const heard = derived.lessonsHeard?.[l.id] ?? 0;
            const nVis = (diagrams[l.category]?.length ?? 0) + (GRAPHS_BY_CATEGORY[l.category]?.length ?? 0);
            return (
              <Row key={l.id} icon={heard >= l.segments.length ? 'check' : 'listen'} tone={heard >= l.segments.length ? 'green' : 'gray'}
                title={l.title} sub={`${l.category} · ${l.segments.length} parts${nVis ? ` · ${nVis} visual${nVis > 1 ? 's' : ''}` : ''}${heard ? ` · ${Math.min(heard, l.segments.length)} heard` : ''}`}
                onClick={() => go('lesson', l.id)} />
            );
          })}
        </Group>
      ))}
    </div>
  );
}
