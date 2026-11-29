// Speaking and listening, with graceful fallbacks.
//
// Speaking: Claude's voice (the page's `tts` capability) where the viewer's app
// offers it (Chrome, the Claude desktop app); otherwise the phone or browser's
// built-in voice (speechSynthesis, which iPhone Safari has); otherwise text only.
// If the viewer has switched reading aloud off for this page, we respect that and
// never fall back to another voice.
//
// Listening: Claude dictation where offered, else the browser's own speech
// recognition where it exists. Either way it must start from a tap.

let ttsP = null;
let dictP = null;
const claudeUse = (name) => (window.claude?.use ? window.claude.use(name).catch(() => null) : Promise.resolve(null));
const getTTS = () => (ttsP ??= claudeUse('tts'));
const getDictation = () => (dictP ??= claudeUse('dictation'));

let ttsRefused = false; // viewer turned reading aloud off: stay quiet
let preferredVoice = null;

// The viewer's chosen voice and pace (from Make it yours).
const prefs = { claudeVoice: 'airy', deviceVoice: null, rate: 1 };
export function setVoicePrefs({ claudeVoice, deviceVoice, rate } = {}) {
  if (claudeVoice) prefs.claudeVoice = claudeVoice;
  if (deviceVoice !== undefined && deviceVoice !== prefs.deviceVoice) { prefs.deviceVoice = deviceVoice; preferredVoice = null; }
  if (rate) prefs.rate = rate;
}

export const CLAUDE_VOICES = [
  { id: 'airy', name: 'Airy', note: 'light and clear' },
  { id: 'buttery', name: 'Buttery', note: 'warm and smooth' },
  { id: 'glassy', name: 'Glassy', note: 'crisp and bright' },
  { id: 'rounded', name: 'Rounded', note: 'calm and full' },
];

// Voices this view can use: Claude's (when offered) and the device's English voices.
export async function listVoices() {
  const tts = await getTTS();
  const synth = browserSynth();
  let device = synth ? synth.getVoices() : [];
  if (synth && !device.length) {
    await new Promise((res) => { const t = setTimeout(res, 800); synth.onvoiceschanged = () => { clearTimeout(t); res(); }; });
    device = synth.getVoices();
  }
  const en = device.filter((v) => v.lang?.toLowerCase().startsWith('en'));
  const score = (v) => (/(enhanced|premium|natural|neural)/i.test(v.name) ? 0 : 1) + (v.lang === 'en-CA' || v.lang === 'en-US' ? 0 : 0.5);
  const seen = new Set();
  const picks = en.sort((a, b) => score(a) - score(b)).filter((v) => (seen.has(v.name) ? false : seen.add(v.name))).slice(0, 8);
  return { claude: tts && !ttsRefused ? CLAUDE_VOICES : [], device: picks.map((v) => ({ id: v.name, name: v.name.replace(/\s*\(.*\)$/, ''), note: v.lang })) };
}

// Play a short sample in one voice. Call from a tap.
export async function sampleVoice(kind, id, rate = prefs.rate, name = '') {
  const line = `Hi${name ? ` ${name}` : ''}. The Michaelis constant is the substrate concentration at half of V max. Ready for your first question?`;
  const saved = { ...prefs };
  if (kind === 'claude') prefs.claudeVoice = id; else { prefs.deviceVoice = id; preferredVoice = null; }
  prefs.rate = rate;
  try { return await speak([line], { forceDevice: kind === 'device' }); } finally { Object.assign(prefs, saved); preferredVoice = null; }
}

function browserSynth() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
}

export async function voiceInfo() {
  const [tts, dict] = await Promise.all([getTTS(), getDictation()]);
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  return {
    speak: ttsRefused ? 'off' : tts ? 'claude' : browserSynth() ? 'device' : 'none',
    listen: dict ? 'claude' : Rec ? 'device' : 'none',
  };
}

// Split long text into pieces the engines accept (Claude: 2,000 chars a line).
function chunk(text, max = 1400) {
  const out = [];
  let cur = '';
  for (const s of text.split(/(?<=[.!?])\s+/)) {
    if ((cur + ' ' + s).length > max && cur) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out;
}

let current = null; // { stop() }

// Speak a list of texts in order. Resolves when finished (or stopped); never rejects.
// onLine(i) fires as each text starts, so the page can highlight it.
export async function speak(texts, { onLine, rate = prefs.rate, forceDevice = false } = {}) {
  await stopSpeaking();
  const lines = texts.flatMap((t, i) => chunk(t).map((c) => ({ text: c, src: i })));
  if (!lines.length || ttsRefused) return 'skipped';
  const tts = forceDevice || prefs.deviceVoice ? null : await getTTS();
  if (tts) {
    let unsub = null;
    try {
      unsub = tts.onLine(({ line }) => onLine?.(lines[line]?.src ?? 0));
      current = { stop: () => tts.stop().catch(() => {}) };
      await tts.speak(lines.slice(0, 100).map((l) => ({ text: l.text, rate })), { voice: prefs.claudeVoice });
      return 'done';
    } catch (e) {
      if (e?.code === 'not_granted') { ttsRefused = true; return 'off'; }
      if (e?.code === 'stopped') return 'stopped';
      if (e?.code !== 'no_gesture' && e?.code !== 'busy') return 'error';
      // no_gesture / busy: fall through to the device voice for this reading
    } finally {
      unsub?.();
    }
  }
  const synth = browserSynth();
  if (!synth) return 'none';
  return new Promise((resolve) => {
    let stopped = false;
    // Some devices never fire 'end' (or have no voices at all); don't let a run stall.
    const words = lines.reduce((n, l) => n + l.text.split(/\s+/).length, 0);
    let guard = setTimeout(() => { if (!stopped) { stopped = true; synth.cancel(); resolve('timeout'); } }, (words / (2.5 * rate)) * 1000 * 1.6 + 4000);
    const done = (v) => { if (!stopped) { stopped = true; clearTimeout(guard); resolve(v); } };
    const armMs = (words / (2.5 * rate)) * 1000 * 1.6 + 4000;
    current = {
      stop: () => { if (!stopped) { stopped = true; clearTimeout(guard); synth.cancel(); resolve('stopped'); } },
      hold: () => clearTimeout(guard),
      release: () => { clearTimeout(guard); guard = setTimeout(() => done('timeout'), armMs); },
    };
    if (!preferredVoice) {
      const all = synth.getVoices();
      const vs = all.filter((v) => v.lang?.startsWith('en'));
      preferredVoice = (prefs.deviceVoice && all.find((v) => v.name === prefs.deviceVoice))
        ?? vs.find((v) => /Samantha|Google US English|Natural|Enhanced|Premium/i.test(v.name)) ?? vs[0] ?? null;
    }
    lines.forEach((l, i) => {
      const u = new SpeechSynthesisUtterance(l.text);
      if (preferredVoice) u.voice = preferredVoice;
      u.rate = rate;
      u.onstart = () => onLine?.(l.src);
      if (i === lines.length - 1) {
        u.onend = () => done('done');
        u.onerror = () => done('error');
      }
      synth.speak(u);
    });
  });
}

export async function stopSpeaking() {
  const c = current;
  current = null;
  if (c) await c.stop();
}

export function pauseSpeaking() {
  getTTS().then((t) => t?.pause().catch(() => {}));
  browserSynth()?.pause();
  current?.hold?.();
}
export function resumeSpeaking() {
  getTTS().then((t) => t?.resume().catch(() => {}));
  browserSynth()?.resume();
  current?.release?.();
}

// Call synchronously inside a tap: lets iPhone play speech and chimes later
// without another tap (Safari only allows audio that a gesture started).
export function unlockAudio() {
  try { const synth = browserSynth(); if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } } catch { /* ignore */ }
  try { const C = window.AudioContext || window.webkitAudioContext; if (C) { const c = new C(); c.resume().finally(() => setTimeout(() => c.close().catch(() => {}), 300)); } } catch { /* ignore */ }
}

// Prime voices so the first tap can speak at once (iOS loads them lazily).
export function warmUp() {
  getTTS(); getDictation();
  browserSynth()?.getVoices();
}

// Listen for one short answer. MUST be called synchronously from a tap.
// Resolves with the words heard ('' if nothing), or null if listening isn't possible.
export function listenOnce({ seconds = 6, onPartial } = {}) {
  const dict = dictSync;
  if (dict) {
    let text = '';
    const offF = dict.onFinal(({ text: t }) => { text += t; });
    const offP = dict.onPartial(({ text: t }) => onPartial?.(t));
    const started = dict.start();
    return new Promise((resolve) => {
      const finish = async () => { await dict.stop().catch(() => {}); offF(); offP(); resolve(text.trim()); };
      started.then(() => setTimeout(finish, seconds * 1000)).catch(() => { offF(); offP(); resolve(null); });
    });
  }
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) return Promise.resolve(null);
  return new Promise((resolve) => {
    let rec;
    try { rec = new Rec(); } catch { resolve(null); return; }
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    let best = '';
    rec.onresult = (e) => {
      const r = e.results[e.results.length - 1];
      best = r[0].transcript;
      onPartial?.(best);
      if (r.isFinal) rec.stop();
    };
    rec.onerror = () => resolve(best || null);
    rec.onend = () => resolve(best);
    try { rec.start(); } catch { resolve(null); }
    setTimeout(() => { try { rec.stop(); } catch { /* ended */ } }, seconds * 1000);
  });
}

// Dictation must start synchronously inside the tap, so resolve it ahead of time.
let dictSync = null;
getDictation().then((d) => { dictSync = d; });

// Map spoken words to an answer letter.
// How speech-to-text tends to write a lone letter.
const SOUNDS = { a: 'A', ay: 'A', eh: 'A', b: 'B', be: 'B', bee: 'B', c: 'C', see: 'C', sea: 'C', si: 'C', d: 'D', dee: 'D', de: 'D' };
const ORDINALS = { first: 'A', second: 'B', third: 'C', fourth: 'D', forth: 'D' };
export function parseAnswer(text, options = {}) {
  if (!text) return null;
  const t = text.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = t.split(' ').filter(Boolean);
  // "option c", "answer is b", "letter d", "choice a"
  const m = t.match(/\b(?:answer is|answer|option|letter|choice)\s+(a|ay|b|be|bee|c|see|sea|d|dee)\b/);
  if (m) return SOUNDS[m[1]];
  // A short reply that is just the letter: "B", "bee", "um c", "c please"
  if (words.length <= 3) for (const w of words) if (SOUNDS[w] && w !== 'a') return SOUNDS[w];
  if (words.length === 1 && words[0] === 'a') return 'A';
  for (const w of words) if (ORDINALS[w]) return ORDINALS[w];
  // Fall back to matching the option's own words ("noncompetitive")
  let best = null;
  let bestScore = 0;
  for (const [k, opt] of Object.entries(options)) {
    const ow = opt.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 3);
    const said = new Set(words);
    const score = ow.filter((w) => said.has(w)).length / Math.max(1, ow.length);
    if (score > bestScore) { bestScore = score; best = k; }
  }
  return bestScore >= 0.5 ? best : null;
}

// Keep the screen awake while a run is going (where the browser allows it).
let wakeLock = null;
export async function keepAwake(on) {
  try {
    if (on && navigator.wakeLock && !wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* not allowed here */ }
}

// A short two-tone chime that marks the switch between running and walking.
export function chime(kind = 'walk') {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = kind === 'walk' ? [660, 880] : kind === 'run' ? [880, 660] : [523, 659, 784];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.18);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch { /* audio not allowed */ }
}
