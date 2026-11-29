import { useEffect, useMemo, useRef, useState } from 'react';
import { addEvent, addEvents } from '../lib/store.js';
import { Card, mmss } from '../ui.jsx';
import { SECTION_NAMES } from '../lib/bank-core.mjs';
import { segmentMinutes } from '../lib/lessons-core.mjs';
import { rankLessons, quizFor, questionScript, feedbackScript } from '../lib/run.mjs';
import { speak, stopSpeaking, pauseSpeaking, resumeSpeaking, listenOnce, parseAnswer, voiceInfo, warmUp, keepAwake, chime, unlockAudio } from '../lib/voice.js';

const VOICE_LABEL = { claude: 'Claude voice', device: "your phone's built-in voice", off: 'off (you turned reading aloud off for this page)', none: 'not available here, so text only' };

// Run mode: listen to a lesson while running, then walk and answer spoken
// questions on it, and repeat until the workout time is up.
export default function Run({ derived, bank, lessons, go, initialLesson }) {
  const ranked = useMemo(() => rankLessons(lessons, bank, derived), [lessons, bank, derived]);
  const [cfg, setCfg] = useState({ minutes: 30, segs: 1, qs: 3, lesson: lessons[initialLesson] ? initialLesson : 'smart' });
  const [voice, setVoice] = useState({ speak: 'none', listen: 'none' });
  const [phase, setPhase] = useState('setup'); // setup | run | walk | done
  const [view, setView] = useState({});
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [heard, setHeard] = useState('');
  const r = useRef(null); // live workout state, read by the async loop

  useEffect(() => { warmUp(); voiceInfo().then(setVoice); }, []);
  useEffect(() => {
    if (phase !== 'run' && phase !== 'walk') return undefined;
    const iv = setInterval(() => { if (!r.current?.paused) setElapsed((e) => e + 1); }, 1000);
    return () => clearInterval(iv);
  }, [phase]);
  useEffect(() => () => { if (r.current) r.current.stopped = true; stopSpeaking(); keepAwake(false); }, []);

  const totalSeconds = cfg.minutes * 60;
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsed;

  async function waitWhilePaused() {
    while (r.current?.paused && !r.current.stopped) await new Promise((res) => setTimeout(res, 300));
  }

  async function say(texts, opts) {
    await waitWhilePaused();
    if (r.current.stopped) return 'stopped';
    return speak(texts, opts);
  }

  function start() {
    const queue = cfg.lesson === 'smart' ? ranked : [lessons[cfg.lesson], ...ranked.filter((l) => l.id !== cfg.lesson)];
    r.current = { id: crypto.randomUUID(), startedAt: Date.now(), queue, li: 0, si: 0, asked: new Set(), answers: [], stopped: false, paused: false, resolveAnswer: null, segsHeard: 0 };
    setElapsed(0);
    setPaused(false);
    unlockAudio(); // must run inside the tap (iPhone)
    keepAwake(true);
    loop();
  }

  async function loop() {
    const s = r.current;
    // Speaking must begin inside the Start tap, so the first line goes out at once.
    setPhase('run');
    while (!s.stopped) {
      // ---- Listen & run ----
      setPhase('run');
      const roundSegs = [];
      for (let n = 0; n < cfg.segs && !s.stopped; n++) {
        let lesson = s.queue[s.li];
        if (lesson && s.si >= lesson.segments.length) { s.li++; s.si = 0; lesson = s.queue[s.li]; }
        if (!lesson) break;
        const seg = lesson.segments[s.si];
        setView({ lesson, seg, si: s.si, para: -1 });
        const res = await say([`${n === 0 && s.segsHeard === 0 ? `${lesson.title}. ` : ''}${seg.title}.`, ...seg.paragraphs], { onLine: (i) => setView((v) => ({ ...v, para: i - 1 })) });
        if (s.stopped) break;
        addEvent('lesson_heard', { lessonId: lesson.id, segment: s.si, skipped: res === 'stopped' });
        roundSegs.push({ lesson, si: s.si });
        s.si++;
        s.segsHeard++;
        if (elapsedRef.current >= totalSeconds) break;
      }
      if (s.stopped || !roundSegs.length) break;

      // ---- Walk & answer ----
      setPhase('walk');
      chime('walk');
      await say(['Time to walk. Catch your breath, here comes the quiz.']);
      const lesson = roundSegs[0].lesson;
      const ids = quizFor({ lesson, segmentIndexes: roundSegs.filter((x) => x.lesson === lesson).map((x) => x.si), bank, derived, count: cfg.qs, exclude: s.asked });
      for (let i = 0; i < ids.length && !s.stopped; i++) {
        const q = bank.questions[ids[i]];
        s.asked.add(q.id);
        setHeard('');
        setView((v) => ({ ...v, q, n: i + 1, of: ids.length, chosen: null }));
        const shownAt = Date.now();
        const answered = new Promise((res) => { s.resolveAnswer = res; });
        await say(questionScript(q, i + 1));
        const chosen = await answered;
        if (s.stopped) break;
        const seconds = Math.round((Date.now() - shownAt) / 1000);
        const ev = { qid: q.id, chosen, correct: chosen === q.answer, seconds, sessionId: s.id, mode: 'run' };
        addEvents([['answer', ev]]);
        s.answers.push(ev);
        setView((v) => ({ ...v, chosen }));
        await say(feedbackScript(q, chosen));
      }
      if (s.stopped) break;
      if (elapsedRef.current >= totalSeconds || !s.queue[s.li]) break;
      chime('run');
      await say(['Nice work. Pick the pace back up. Next part of the lesson.']);
    }
    finish();
  }

  function answer(letter) {
    const s = r.current;
    if (!s?.resolveAnswer) return;
    stopSpeaking();
    const res = s.resolveAnswer;
    s.resolveAnswer = null;
    res(letter);
  }

  function listen() {
    stopSpeaking();
    setHeard('Listening…');
    const q = view.q;
    listenOnce({ seconds: 5, onPartial: (t) => setHeard(t) }).then((text) => {
      if (text == null) { setHeard('Voice answers aren’t available here. Tap a letter instead.'); return; }
      const letter = parseAnswer(text, q?.options);
      if (letter) { setHeard(`Heard “${text}” → ${letter}`); answer(letter); } else setHeard(text ? `Heard “${text}”. Say just the letter, or tap it.` : 'Didn’t catch that. Try again or tap a letter.');
    });
  }

  function finish() {
    const s = r.current;
    if (!s || s.finished) return;
    s.finished = true;
    s.stopped = true;
    if (s.resolveAnswer) s.resolveAnswer(null);
    stopSpeaking();
    keepAwake(false);
    if (s.answers.length || s.segsHeard) {
      addEvent('session', { id: s.id, mode: 'run', section: s.queue[0]?.section ?? 'MIX', title: `Run: ${s.queue[0]?.title ?? 'lesson'}`, timed: false, startedAt: s.startedAt, finishedAt: Date.now(), qids: s.answers.map((a) => a.qid), segments: s.segsHeard });
    }
    chime('done');
    setPhase('done');
  }

  function togglePause() {
    const s = r.current;
    s.paused = !s.paused;
    setPaused(s.paused);
    if (s.paused) pauseSpeaking(); else resumeSpeaking();
  }

  // ---------------- Set-up ----------------
  if (phase === 'setup') {
    const pick = cfg.lesson === 'smart' ? ranked[0] : lessons[cfg.lesson];
    const segMin = pick ? Math.round(segmentMinutes(pick.segments[0])) || 3 : 3;
    return (
      <div className="stack">
        <p className="muted">Listen to a lesson while you run. When it pauses, slow to a walk and answer a few spoken questions on what you just heard. Then back to running for the next part, until your time is up.</p>
        {Object.keys(lessons).length === 0 ? (
          <Card><p>Lessons are still being added. Check back soon.</p></Card>
        ) : (
          <Card>
            <label className="field"><span>Lesson</span>
              <select value={cfg.lesson} onChange={(e) => setCfg({ ...cfg, lesson: e.target.value })}>
                <option value="smart">Smart pick: {ranked[0]?.title} ({ranked[0]?.category})</option>
                {['BB', 'CP', 'PS'].map((sec) => (
                  <optgroup key={sec} label={SECTION_NAMES[sec]}>
                    {Object.values(lessons).filter((l) => l.section === sec).sort((a, b) => a.category.localeCompare(b.category, undefined, { numeric: true })).map((l) => (
                      <option key={l.id} value={l.id}>{l.category} · {l.title}{derived.lessonsHeard?.[l.id] ? ' ✓' : ''}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="run-opts">
              <label className="field"><span>Workout length</span>
                <select value={cfg.minutes} onChange={(e) => setCfg({ ...cfg, minutes: Number(e.target.value) })}>
                  {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
                </select>
              </label>
              <label className="field"><span>Run between quizzes</span>
                <select value={cfg.segs} onChange={(e) => setCfg({ ...cfg, segs: Number(e.target.value) })}>
                  {[1, 2, 3].map((n) => <option key={n} value={n}>about {n * segMin} min of lesson</option>)}
                </select>
              </label>
              <label className="field"><span>Questions per walk</span>
                <select value={cfg.qs} onChange={(e) => setCfg({ ...cfg, qs: Number(e.target.value) })}>
                  {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} questions</option>)}
                </select>
              </label>
            </div>
            <p className="small muted">Voice: {VOICE_LABEL[voice.speak]}. Answers: tap a big letter{voice.listen !== 'none' ? ', or tap the mic and say it' : ''}.</p>
            <button className="btn primary block big" onClick={start}>Start run</button>
            <p className="fine">Keep the screen on and earbuds in. The smart pick starts with the lesson for your weakest area. Every answer counts toward your topic map and error log.</p>
          </Card>
        )}
      </div>
    );
  }

  // ---------------- Done ----------------
  if (phase === 'done') {
    const s = r.current;
    const right = s.answers.filter((a) => a.correct).length;
    return (
      <div className="stack">
        <h2 className="section-title">Run complete</h2>
        <Card>
          <div className="tiles">
            <div className="tile"><div className="tile-value">{mmss(elapsed)}</div><div className="tile-label">workout</div></div>
            <div className="tile"><div className="tile-value">{s.segsHeard}</div><div className="tile-label">lesson parts heard</div></div>
            <div className="tile"><div className="tile-value">{right}/{s.answers.length}</div><div className="tile-label">answered right</div></div>
          </div>
          <div className="row-actions">
            {s.answers.length > 0 && <button className="btn" onClick={() => go('review', s.id)}>Review answers</button>}
            <button className="btn primary" onClick={() => setPhase('setup')}>Another run</button>
          </div>
        </Card>
      </div>
    );
  }

  // ---------------- Running / walking ----------------
  const { lesson, seg, para, q, n, of, chosen } = view;
  const walking = phase === 'walk';
  return (
    <div className={`runner ${walking ? 'walking' : 'running'}`}>
      <div className="runner-bar">
        <span className="runner-phase">{walking ? 'Walk & answer' : 'Run & listen'}{paused ? ' · paused' : ''}</span>
        <span className="runner-time">{mmss(elapsed)} <span className="muted">/ {cfg.minutes}:00</span></span>
      </div>
      <div className="runner-body">
        {!walking && seg && (
          <>
            <p className="muted small">{lesson.category} · {lesson.title} · part {view.si + 1} of {lesson.segments.length}</p>
            <h2>{seg.title}</h2>
            {seg.paragraphs.map((p, i) => <p key={i} className={`run-para ${i === para ? 'now' : ''}`}>{p}</p>)}
          </>
        )}
        {walking && q && (
          <>
            <p className="muted small">Question {n} of {of} · {q.topic}</p>
            <p className="run-stem">{q.stem}</p>
            <div className="run-answers">
              {['A', 'B', 'C', 'D'].map((k) => (
                <button key={k} disabled={!!chosen} onClick={() => answer(k)}
                  className={`run-answer ${chosen && k === q.answer ? 'correct' : ''} ${chosen === k && k !== q.answer ? 'wrong' : ''}`}>
                  <b>{k}</b><span>{q.options[k]}</span>
                </button>
              ))}
            </div>
            {!chosen && voice.listen !== 'none' && <button className="btn block big mic" onClick={listen}>Tap the mic, then say your answer</button>}
            {heard && <p className="small muted" aria-live="polite">{heard}</p>}
            {chosen && <p className="run-explain">{q.explanations[q.answer]}</p>}
          </>
        )}
        {walking && !q && <h2>Slow to a walk…</h2>}
      </div>
      <div className="runner-controls">
        <button className="btn" onClick={togglePause}>{paused ? 'Resume' : 'Pause'}</button>
        {!walking && <button className="btn" onClick={() => stopSpeaking()}>Skip ahead</button>}
        <button className="btn" onClick={finish}>End run</button>
      </div>
    </div>
  );
}
