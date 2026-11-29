import { useEffect, useRef, useState } from 'react';
import { Card } from '../ui.jsx';
import { speak, stopSpeaking, listenOnce, voiceInfo, warmUp } from '../lib/voice.js';

const guide = (name) => `You are a patient, encouraging MCAT tutor talking with ${name || 'a pre-med student'}, who is preparing for the MCAT (their first-choice medical school weighs the CARS section most). Your replies are read aloud, often while they exercise, so:
- Answer in plain spoken English, usually 60 to 140 words. No lists, headings, tables, symbols, or formulas; say things in words ("delta G", "p H", "K M").
- Teach the reasoning, not just the fact. End with one short check question when it helps them remember.
- Be accurate. If something is uncertain or outside the MCAT, say so briefly.
- Do not reproduce AAMC, Kaplan or other copyrighted prep material.`;

// Voice tutor: ask anything about MCAT content by voice or text; answers are read aloud.
export default function Tutor({ bank, context, derived }) {
  const [sample, setSample] = useState(undefined); // undefined = loading, null = unavailable
  const [voice, setVoice] = useState({ speak: 'none', listen: 'none' });
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [readAloud, setReadAloud] = useState(true);
  const abort = useRef(null);
  const q = context ? bank.questions[context] : null;

  useEffect(() => {
    warmUp();
    voiceInfo().then(setVoice);
    (window.claude?.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null)).then(setSample);
    return () => { abort.current?.abort(); stopSpeaking(); };
  }, []);

  const contextText = q
    ? `\n\nThey are asking about this practice question.\nQuestion: ${q.stem}\n${['A', 'B', 'C', 'D'].map((k) => `${k}. ${q.options[k]}`).join('\n')}\nCorrect answer: ${q.answer}. Explanation: ${q.explanations[q.answer]}`
    : '';

  async function ask(text) {
    const content = text.trim();
    if (!content || busy || !sample) return;
    setDraft('');
    setNote('');
    const history = [...turns, { role: 'user', content }];
    setTurns([...history, { role: 'assistant', content: '' }]);
    setBusy(true);
    abort.current = new AbortController();
    try {
      const msgs = history.map((t, i) => (i === 0 ? { ...t, content: `${guide(derived.settings.name)}${contextText}\n\nTheir question: ${t.content}` } : t));
      const res = await sample(msgs, {
        signal: abort.current.signal,
        cache: false,
        onText: ({ text: t }) => setTurns((ts) => [...ts.slice(0, -1), { role: 'assistant', content: t }]),
      });
      setTurns((ts) => [...ts.slice(0, -1), { role: 'assistant', content: res.text }]);
      if (readAloud) speak([res.text]);
    } catch (e) {
      setTurns((ts) => ts.slice(0, -1));
      if (e?.code === 'cancelled') return;
      if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(e?.code)) setSample(null);
      else if (e?.code === 'rate_limited') setNote('The tutor is busy or you’ve reached your usage limit. Try again in a little while.');
      else if (e?.code === 'session_expired') setNote('Please sign in to Claude again, then ask.');
      else setNote('Something went wrong. Try asking again.');
    } finally {
      setBusy(false);
    }
  }

  function mic() {
    stopSpeaking();
    setNote('Listening…');
    listenOnce({ seconds: 8, onPartial: (t) => setDraft(t) }).then((text) => {
      if (text == null) { setNote('Speaking isn’t available in this app. Type your question instead.'); return; }
      setNote('');
      if (text) ask(text); else setNote('Didn’t catch that. Try again.');
    });
  }

  if (sample === null) {
    return (
      <div className="stack">
        <h1 className="page-title">Voice tutor</h1>
        <Card><p>The tutor needs this page open on claude.ai, with Claude allowed for it. If you were asked whether this page may use Claude and said no, you can change that in the page’s Permissions menu.</p></Card>
      </div>
    );
  }

  return (
    <div className="stack tutor">
      <h1 className="page-title">Voice tutor</h1>
      {q && (
        <Card>
          <p className="small muted">Asking about</p>
          <p className="small">{q.stem}</p>
        </Card>
      )}
      {turns.length === 0 && (
        <Card>
          <p className="muted small">Ask anything about MCAT content, out loud or typed. For example:</p>
          <div className="chips">
            {(q ? ['Why is my answer wrong?', 'Explain this more simply', 'Give me a similar question'] : ['Explain competitive vs noncompetitive inhibition', 'How do I find the main idea in a CARS passage?', 'Quiz me on the renal system']).map((s) => (
              <button key={s} className="chip-btn" onClick={() => ask(s)} disabled={busy || sample === undefined}>{s}</button>
            ))}
          </div>
        </Card>
      )}
      <div className="turns" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className={`turn ${t.role}`}>
            {t.content || (t.role === 'assistant' ? 'Thinking…' : '')}
            {t.role === 'assistant' && t.content && !busy && (
              <button className="linkbtn small" onClick={() => speak([t.content])}>Play again</button>
            )}
          </div>
        ))}
      </div>
      {note && <p className="small muted">{note}</p>}
      <form className="ask-row" onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
        {voice.listen !== 'none' && <button type="button" className="btn mic-round" onClick={mic} aria-label="Speak your question" disabled={busy}>Speak</button>}
        <input id="tutor-input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask a question…" disabled={busy} />
        {busy ? <button type="button" className="btn" onClick={() => abort.current?.abort()}>Stop</button> : <button className="btn primary" disabled={!draft.trim()}>Ask</button>}
      </form>
      <label className="toggle-row"><input type="checkbox" checked={readAloud} onChange={(e) => { setReadAloud(e.target.checked); if (!e.target.checked) stopSpeaking(); }} /><span>Read answers aloud</span></label>
      {turns.length > 0 && <button className="btn-text small" onClick={() => { stopSpeaking(); setTurns([]); }}>Start a new conversation</button>}
    </div>
  );
}
