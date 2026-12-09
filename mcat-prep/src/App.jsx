import { useEffect, useMemo, useRef, useState } from 'react';
import { HUB_URL } from './lib/links.js';
import { useEvents, useAuth, useSyncState } from './lib/store.js';
import { bank, flat, lessons, diagrams } from './lib/bank.js';
import { derive } from './lib/derive.mjs';
import { Icon } from './ui.jsx';
import Today from './views/Today.jsx';
import Practice from './views/Practice.jsx';
import Listen from './views/Listen.jsx';
import Progress from './views/Progress.jsx';
import Session from './views/Session.jsx';
import Review from './views/Review.jsx';
import Topics from './views/Topics.jsx';
import Errors from './views/Errors.jsx';
import Plan from './views/Plan.jsx';
import Scores from './views/Scores.jsx';
import Settings from './views/Settings.jsx';
import Run from './views/Run.jsx';
import Tutor from './views/Tutor.jsx';
import Personalize from './views/Personalize.jsx';
import Lesson from './views/Lesson.jsx';
import Apply from './views/Apply.jsx';
import { applyLook } from './lib/theme.js';
import { setVoicePrefs } from './lib/voice.js';

// Five tabs. Every other screen belongs to one of them and has a back button.
const TABS = [
  ['today', 'Today', 'today'],
  ['practice', 'Practice', 'practice'],
  ['listen', 'Learn', 'listen'],
  ['apply', 'Apply', 'apply'],
  ['progress', 'Progress', 'progress'],
];
const SCREENS = {
  today: { title: 'Today', tab: 'today' },
  practice: { title: 'Practice', tab: 'practice' },
  listen: { title: 'Learn', tab: 'listen' },
  lesson: { title: 'Lesson', tab: 'listen', sub: true },
  progress: { title: 'Progress', tab: 'progress' },
  apply: { title: 'Apply', tab: 'apply' },
  plan: { title: 'Study plan', tab: 'today', sub: true },
  run: { title: 'Run mode', tab: 'listen', sub: true },
  tutor: { title: 'Voice tutor', tab: 'listen', sub: true },
  topics: { title: 'Topic map', tab: 'progress', sub: true },
  errors: { title: 'Mistakes', tab: 'progress', sub: true },
  scores: { title: 'Official scores', tab: 'progress', sub: true },
  review: { title: 'Review', tab: 'practice', sub: true },
  settings: { title: 'Settings', tab: null, sub: true },
  personalize: { title: 'Make it yours', tab: 'today', sub: true },
};

// Only plain tab names are mirrored into the URL hash (the hosted page keeps a plain #name).
const LINKABLE = ['today', 'practice', 'listen', 'apply', 'progress', 'plan', 'run', 'tutor', 'topics', 'errors', 'scores'];
function parseHash() {
  let h = '';
  try { h = window.location.hash.replace(/^#\/?/, '').split('/')[0]; } catch { /* no hash access */ }
  if (h === 'home') h = 'today';
  return { view: LINKABLE.includes(h) ? h : 'today', arg: '' };
}

export default function App() {
  const events = useEvents();
  const auth = useAuth();
  const sync = useSyncState();
  const derived = useMemo(() => derive(events, bank), [events]);
  const [route, setRoute] = useState(parseHash);
  const [active, setActive] = useState(null);
  const [notice, setNotice] = useState('');
  const stack = useRef([]); // screens to return to
  const st = derived.settings;
  useEffect(() => { applyLook({ palette: st.palette, textSize: st.textSize }); }, [st.palette, st.textSize]);
  useEffect(() => { setVoicePrefs({ claudeVoice: st.claudeVoice, deviceVoice: st.deviceVoice ?? null, rate: st.voiceRate }); }, [st.claudeVoice, st.deviceVoice, st.voiceRate]);

  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const show = (r) => {
    setRoute(r);
    try { if (LINKABLE.includes(r.view) && !r.arg) history.replaceState(null, '', `#${r.view}`); } catch { /* sandboxed */ }
    window.scrollTo(0, 0);
  };
  const go = (view, arg = '') => {
    const screen = SCREENS[view];
    if (!screen || !screen.sub) stack.current = []; // a tab resets history
    else stack.current.push(route);
    show({ view, arg });
  };
  const back = () => {
    const prev = stack.current.pop();
    show(prev ?? { view: SCREENS[route.view]?.tab ?? 'today', arg: '' });
  };
  const start = (spec) => {
    if (!spec.items.length) {
      setNotice('No questions available for that yet.');
      setTimeout(() => setNotice(''), 3000);
      return;
    }
    setActive({ ...spec, id: crypto.randomUUID(), startedAt: Date.now() });
    stack.current.push(route);
    show({ view: 'session', arg: '' });
  };

  const ctx = { derived, bank, flat, lessons, diagrams, go, back, start, auth, sync };
  const inSession = route.view === 'session' && active;
  const screen = SCREENS[route.view] ?? SCREENS.today;

  let body;
  switch (route.view) {
    case 'session':
      body = active ? <Session {...ctx} spec={active} onDone={(id) => { setActive(null); stack.current = []; show({ view: 'review', arg: id }); }} onQuit={() => { setActive(null); back(); }} /> : <Practice {...ctx} />;
      break;
    case 'practice': body = <Practice {...ctx} />; break;
    case 'listen': body = <Listen {...ctx} />; break;
    case 'progress': body = <Progress {...ctx} />; break;
    case 'apply': body = <Apply {...ctx} />; break;
    case 'review': body = <Review {...ctx} sessionId={route.arg} />; break;
    case 'topics': body = <Topics {...ctx} section={route.arg} />; break;
    case 'errors': body = <Errors {...ctx} />; break;
    case 'plan': body = <Plan {...ctx} />; break;
    case 'scores': body = <Scores {...ctx} />; break;
    case 'settings': body = <Settings {...ctx} />; break;
    case 'personalize': body = <Personalize {...ctx} />; break;
    case 'lesson': { const [id, m] = route.arg.split(':'); body = <Lesson {...ctx} lessonId={id} initialMode={m} key={route.arg} />; break; }
    case 'run': body = <Run {...ctx} initialLesson={route.arg} key={route.arg} />; break;
    case 'tutor': body = <Tutor {...ctx} context={route.arg} key={route.arg} />; break;
    default: body = <Today {...ctx} />;
  }

  return (
    <div className={`app ${inSession ? 'app-session' : ''}`}>
      {!inSession && (screen.sub ? (
        <header className="navbar">
          <button className="nav-back" onClick={back} aria-label="Back"><Icon name="back" size={24} /><span>Back</span></button>
          <h1 className="nav-title">{screen.title}</h1>
          <span className="nav-spacer" />
        </header>
      ) : (
        <header className="largebar">
          <a className="home-link" href={HUB_URL} aria-label="Back to the home page"><Icon name="back" size={18} /><span>Home</span></a>
          <h1>{screen.title}</h1>
          <span className={`sync-dot sync-${sync.status}`} title={`Saved: ${sync.status}`} />
          <button className="round-btn" onClick={() => go('settings')} aria-label="Settings"><Icon name="settings" size={20} /></button>
        </header>
      ))}
      {notice && <div className="toast" role="status">{notice}</div>}
      <main className={inSession ? 'main-session' : 'main'}>{body}</main>
      {!inSession && (
        <nav className="tabbar" aria-label="Main">
          {TABS.map(([id, label, icon]) => {
            const on = screen.tab === id;
            return (
              <button key={id} onClick={() => go(id)} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>
                <span className="tab-icon"><Icon name={icon} size={22} /></span>
                <span>{label}</span>
                {id === 'progress' && derived.errorLog.length > 0 && <b className="badge">{derived.errorLog.length}</b>}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
