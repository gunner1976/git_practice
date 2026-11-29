import { useEffect, useMemo, useState } from 'react';
import { useEvents, useAuth, useSyncState } from './lib/store.js';
import { bank, flat, lessons } from './lib/bank.js';
import { derive } from './lib/derive.mjs';
import Home from './views/Home.jsx';
import Practice from './views/Practice.jsx';
import Session from './views/Session.jsx';
import Review from './views/Review.jsx';
import Topics from './views/Topics.jsx';
import Errors from './views/Errors.jsx';
import Plan from './views/Plan.jsx';
import Scores from './views/Scores.jsx';
import Settings from './views/Settings.jsx';
import Run from './views/Run.jsx';
import Tutor from './views/Tutor.jsx';

const TABS = [
  ['home', 'Home', 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z'],
  ['practice', 'Practice', 'M5 3h14v18l-7-4-7 4z'],
  ['topics', 'Topics', 'M4 5h16M4 12h16M4 19h10'],
  ['errors', 'Errors', 'M12 3l10 18H2zM12 10v5M12 18v.01'],
  ['plan', 'Plan', 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4'],
];

// Navigation lives in React state. Only plain tab names are mirrored into the URL
// hash (the hosted page keeps a plain #name and nothing more).
const LINKABLE = ['home', 'practice', 'topics', 'errors', 'plan', 'scores', 'run', 'tutor'];
function parseHash() {
  let h = '';
  try { h = window.location.hash.replace(/^#\/?/, '').split('/')[0]; } catch { /* no hash access */ }
  return { view: LINKABLE.includes(h) ? h : 'home', arg: '' };
}

export default function App() {
  const events = useEvents();
  const auth = useAuth();
  const sync = useSyncState();
  const derived = useMemo(() => derive(events, bank), [events]);
  const [route, setRoute] = useState(parseHash);
  const [active, setActive] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const go = (view, arg = '') => {
    setRoute({ view, arg });
    try {
      if (LINKABLE.includes(view) && !arg) history.replaceState(null, '', `#${view}`);
    } catch { /* sandboxed history */ }
    window.scrollTo(0, 0);
  };
  const start = (spec) => {
    if (!spec.items.length) {
      setNotice('No questions available for that yet.');
      setTimeout(() => setNotice(''), 3000);
      return;
    }
    setActive({ ...spec, id: crypto.randomUUID(), startedAt: Date.now() });
    go('session');
  };

  const ctx = { derived, bank, flat, lessons, go, start, auth, sync };
  const inSession = route.view === 'session' && active;

  let body;
  switch (route.view) {
    case 'session':
      body = active ? <Session {...ctx} spec={active} onDone={(id) => { setActive(null); go('review', id); }} onQuit={() => { setActive(null); go('practice'); }} /> : <Practice {...ctx} />;
      break;
    case 'practice': body = <Practice {...ctx} />; break;
    case 'review': body = <Review {...ctx} sessionId={route.arg} />; break;
    case 'topics': body = <Topics {...ctx} section={route.arg} />; break;
    case 'errors': body = <Errors {...ctx} />; break;
    case 'plan': body = <Plan {...ctx} />; break;
    case 'scores': body = <Scores {...ctx} />; break;
    case 'settings': body = <Settings {...ctx} />; break;
    case 'run': body = <Run {...ctx} />; break;
    case 'tutor': body = <Tutor {...ctx} context={route.arg} key={route.arg} />; break;
    default: body = <Home {...ctx} />;
  }

  return (
    <div className={`app ${inSession ? 'app-session' : ''}`}>
      {!inSession && (
        <header className="topbar">
          <button className="brand" onClick={() => go('home')}>MCAT Prep</button>
          <span className={`sync-dot sync-${sync.status}`} title={`Sync: ${sync.status}`} />
          <button className="icon-btn" onClick={() => go('settings')} aria-label="Settings">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
          </button>
        </header>
      )}
      {notice && <div className="toast" role="status">{notice}</div>}
      <main className={inSession ? 'main-session' : 'main'}>{body}</main>
      {!inSession && (
        <nav className="tabbar">
          {TABS.map(([id, label, d]) => (
            <button key={id} onClick={() => go(id)} className={route.view === id ? 'active' : ''} aria-current={route.view === id ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
              <span>{label}</span>
              {id === 'errors' && derived.errorLog.length > 0 && <b className="badge">{derived.errorLog.length}</b>}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
