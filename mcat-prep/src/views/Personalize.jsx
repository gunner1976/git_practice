import { useEffect, useState } from 'react';
import { addEvent } from '../lib/store.js';
import { Icon, Group } from '../ui.jsx';
import { PALETTES, TEXT_SIZES, applyLook } from '../lib/theme.js';
import { listVoices, sampleVoice, stopSpeaking, warmUp } from '../lib/voice.js';

const RATES = [
  { v: 0.85, name: 'Slower' },
  { v: 1, name: 'Normal' },
  { v: 1.15, name: 'Faster' },
  { v: 1.3, name: 'Fastest' },
];

// Make it yours: colours, voice, pace and text size. Changes apply instantly.
export default function Personalize({ derived, back }) {
  const s = derived.settings;
  const [voices, setVoices] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [name, setName] = useState(s.name ?? '');
  const palette = s.palette ?? 'ocean';
  const textSize = s.textSize ?? 'default';
  const rate = s.voiceRate ?? 1;
  const chosen = s.deviceVoice ? `device:${s.deviceVoice}` : `claude:${s.claudeVoice ?? 'airy'}`;

  useEffect(() => { warmUp(); listVoices().then(setVoices); return () => { stopSpeaking(); }; }, []);

  const set = (key, value) => addEvent('setting', { key, value });
  const pickPalette = (id) => { applyLook({ palette: id, textSize }); set('palette', id); };
  const pickText = (id) => { applyLook({ palette, textSize: id }); set('textSize', id); };
  const pickVoice = (kind, id) => {
    if (kind === 'claude') { set('claudeVoice', id); if (s.deviceVoice) set('deviceVoice', null); } else set('deviceVoice', id);
  };
  const play = (kind, id) => {
    setPlaying(`${kind}:${id}`);
    sampleVoice(kind, id, rate, name.trim()).finally(() => setPlaying(null));
  };

  const voiceRow = (kind, v) => {
    const key = `${kind}:${v.id}`;
    return (
      <div key={key} className={`voice-row ${chosen === key ? 'on' : ''}`}>
        <button className="voice-pick" onClick={() => pickVoice(kind, v.id)} aria-pressed={chosen === key}>
          <span className="radio" aria-hidden="true" />
          <span className="row-main"><span className="row-title">{v.name}</span><span className="row-sub">{v.note}</span></span>
        </button>
        <button className="play-btn" onClick={() => (playing === key ? stopSpeaking() : play(kind, v.id))} aria-label={`Play a sample of ${v.name}`}>
          {playing === key ? 'Stop' : 'Play'}
        </button>
      </div>
    );
  };

  return (
    <div className="screen">
      <p className="lead">Pick what feels right. Everything changes as you tap, and your choices follow you to every device.</p>

      <Group title="Colours">
        <div className="swatches">
          {PALETTES.map((p) => (
            <button key={p.id} className={`swatch ${palette === p.id ? 'on' : ''}`} onClick={() => pickPalette(p.id)} aria-pressed={palette === p.id} aria-label={p.name}>
              <span className="swatch-chip" style={{ background: p.hero }}><span style={{ background: p.accent }} /></span>
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      </Group>

      <Group title="Voice">
        {voices == null && <div className="row"><span className="row-sub">Finding voices…</span></div>}
        {voices?.claude.length > 0 && (
          <>
            <div className="voice-head">Claude voices</div>
            {voices.claude.map((v) => voiceRow('claude', v))}
          </>
        )}
        {voices?.device.length > 0 && (
          <>
            <div className="voice-head">{voices.claude.length ? 'Voices on this device' : 'Voices on this device (Claude voices work in Chrome and the Claude desktop app)'}</div>
            {voices.device.map((v) => voiceRow('device', v))}
          </>
        )}
        {voices && !voices.claude.length && !voices.device.length && <div className="row"><span className="row-sub">No voices are available in this browser.</span></div>}
      </Group>

      <Group title="Reading speed">
        <div className="seg-big">
          {RATES.map((r) => <button key={r.v} className={rate === r.v ? 'on' : ''} onClick={() => set('voiceRate', r.v)}>{r.name}</button>)}
        </div>
      </Group>

      <Group title="Text size">
        <div className="seg-big">
          {TEXT_SIZES.map((t) => <button key={t.id} className={textSize === t.id ? 'on' : ''} onClick={() => pickText(t.id)} style={{ fontSize: t.scale }}>{t.name}</button>)}
        </div>
      </Group>

      <Group title="Your name">
        <div className="row">
          <input id="profile-name" className="plain-input" value={name} placeholder="First name (for greetings)" onChange={(e) => setName(e.target.value)} onBlur={() => name !== (s.name ?? '') && set('name', name.trim())} />
        </div>
      </Group>

      <button className="cta" onClick={() => { if (name !== (s.name ?? '')) set('name', name.trim()); set('personalized', true); back(); }}>
        <span className="cta-icon"><Icon name="check" size={26} /></span>
        <span className="cta-text"><b>Done</b><span>You can change these any time in Settings</span></span>
      </button>
    </div>
  );
}
