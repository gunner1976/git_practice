import { useState } from 'react';
import { addEvent, exportJSON, importJSON, sync } from '../lib/store.js';
import { Card } from '../ui.jsx';
import { SECTIONS, SECTION_NAMES } from '../lib/bank-core.mjs';

export default function Settings({ derived, bank, flat, auth, sync: syncState, go }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [name, setName] = useState(derived.settings.name ?? '');
  const [link, setLink] = useState(derived.settings.aamcLink ?? '');

  const signIn = async (e) => {
    e.preventDefault();
    const { error } = await auth.signIn(email);
    setMsg(error ? error.message : 'Check your email for a sign-in link. Open it on this device.');
  };
  const download = async () => {
    const filename = `mcat-progress-${new Date().toISOString().slice(0, 10)}.json`;
    const data = exportJSON();
    // Hosted on claude.ai, downloads go through the page's downloads capability.
    const dl = window.claude?.use ? await window.claude.use('downloads').catch(() => null) : null;
    if (dl) {
      try { await dl.save({ filename, data }); setMsg('Backup saved.'); } catch { setMsg('Download was cancelled.'); }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = filename;
    a.click();
  };
  const upload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { setMsg(`Imported ${importJSON(await file.text())} new events.`); } catch { setMsg('That file could not be read.'); }
  };

  return (
    <div className="stack">

      <Card title="Sync between phone and laptop">
        {syncState.backend === 'claude' ? (
          <>
            <p className="small">Progress is saved to your Claude account automatically. Open this page on your phone or laptop while signed in to Claude and it picks up where you left off. Only you can see your progress.</p>
            <p className="small">Status: {syncState.status === 'synced' ? 'saved' : syncState.status}{syncState.lastSync ? `, last saved ${new Date(syncState.lastSync).toLocaleTimeString()}` : ''}.</p>
            {syncState.error && <p className="warn small">{syncState.error}</p>}
          </>
        ) : !auth.configured ? (
          <p className="small">Sync isn't set up on this deployment yet, so progress is saved on this device only. Use backup and restore below to move it. Setup steps are in the project README.</p>
        ) : auth.session ? (
          <>
            <p className="small">Signed in as <b>{auth.session.user.email}</b>. Status: {syncState.status}{syncState.lastSync ? `, last synced ${new Date(syncState.lastSync).toLocaleTimeString()}` : ''}.</p>
            {syncState.error && <p className="warn small">{syncState.error}</p>}
            <div className="row-actions">
              <button className="btn" onClick={() => sync()}>Sync now</button>
              <button className="btn" onClick={() => auth.signOut()}>Sign out</button>
            </div>
          </>
        ) : (
          <form onSubmit={signIn} className="form">
            <p className="small">Sign in with the same email on each device. Progress made before signing in is uploaded automatically.</p>
            <label className="field"><span>Email</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <button className="btn primary">Email me a sign-in link</button>
          </form>
        )}
        {msg && <p className="small">{msg}</p>}
      </Card>

      <button className="cta" onClick={() => go('personalize')}>
        <span className="cta-text"><b>Make it yours</b><span>Colours, voice, reading speed and text size</span></span>
      </button>

      <Card title="Put it on your home screen">
        <p className="small"><b>iPhone:</b> open this page in Safari, tap the Share button, then <b>Add to Home Screen</b>.</p>
        <p className="small"><b>Android:</b> open this page in Chrome, tap the ⋮ menu, then <b>Add to Home screen</b>.</p>
        <p className="fine">For Run mode and the voice tutor, Chrome (Android or a laptop) and the Claude desktop app give the best voice: Claude reads aloud and you can answer by speaking. In iPhone Safari the phone's own voice reads aloud and you answer by tapping.</p>
      </Card>

      <Card title="Profile">
        <label className="field"><span>First name (optional)</span>
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name !== (derived.settings.name ?? '') && addEvent('setting', { key: 'name', value: name })} />
        </label>
        <label className="field"><span>Link to AAMC materials (optional)</span>
          <input type="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} onBlur={() => link !== (derived.settings.aamcLink ?? '') && addEvent('setting', { key: 'aamcLink', value: link })} />
        </label>
      </Card>

      <Card title="Backup">
        <div className="row-actions">
          <button className="btn" onClick={download}>Download progress</button>
          <label className="btn">Restore from file<input type="file" accept="application/json" hidden onChange={upload} /></label>
        </div>
      </Card>

      <Card title="Question bank">
        <table className="table">
          <thead><tr><th>Section</th><th>Questions</th><th>Passages</th><th>Topics covered</th></tr></thead>
          <tbody>
            {SECTIONS.map((s) => {
              const qs = bank.list.filter((q) => q.section === s);
              const topics = s === 'CARS' ? null : new Set(qs.map((q) => `${q.category}|${q.topic}`)).size;
              const total = s === 'CARS' ? null : flat.topics.filter((t) => t.section === s).length;
              return (
                <tr key={s}>
                  <td>{SECTION_NAMES[s]}</td>
                  <td>{qs.length}</td>
                  <td>{Object.values(bank.passages).filter((p) => p.section === s).length}</td>
                  <td>{topics == null ? '–' : `${topics}/${total}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="fine">All passages and questions are original, written to the published MCAT format and content outline. They are not AAMC questions. Use the official AAMC practice exams to check real readiness.</p>
      </Card>
    </div>
  );
}
