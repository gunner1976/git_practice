// Local-first event store with optional Supabase sync.
//
// Every action appends an event. Events are kept in localStorage so the app works
// offline, and pushed to / pulled from Supabase when she is signed in. Because the
// log is append-only and keyed by uuid, merging phone and laptop is a set union.

import { useSyncExternalStore, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const KEY = 'mcat.events.v1';
const PENDING = 'mcat.pending.v1';
const CURSOR = 'mcat.cursor.v1';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && anon ? createClient(url, anon) : null;

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

let events = read(KEY, []);
let pending = new Set(read(PENDING, []));
const ids = new Set(events.map((e) => e.id));
const listeners = new Set();
let syncState = { status: supabase ? 'idle' : 'local', lastSync: null, error: null };
const syncListeners = new Set();

function emit() {
  events = [...events]; // new identity for React
  write(KEY, events);
  write(PENDING, [...pending]);
  listeners.forEach((l) => l());
}
function setSync(patch) {
  syncState = { ...syncState, ...patch };
  syncListeners.forEach((l) => l());
}

export function addEvent(kind, data) {
  const e = { id: crypto.randomUUID(), kind, data, at: Date.now() };
  events.push(e);
  ids.add(e.id);
  pending.add(e.id);
  emit();
  scheduleSync();
  return e;
}

export function addEvents(list) {
  const out = list.map(([kind, data]) => {
    const e = { id: crypto.randomUUID(), kind, data, at: Date.now() };
    events.push(e); ids.add(e.id); pending.add(e.id);
    return e;
  });
  emit();
  scheduleSync();
  return out;
}

export function useEvents() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => events);
}
export function useSyncState() {
  return useSyncExternalStore((l) => (syncListeners.add(l), () => syncListeners.delete(l)), () => syncState);
}

// Backup / restore, useful before sync is set up or when moving devices without it.
export function exportJSON() {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), events }, null, 1);
}
export function importJSON(text) {
  const parsed = JSON.parse(text);
  const incoming = Array.isArray(parsed) ? parsed : parsed.events;
  let added = 0;
  for (const e of incoming ?? []) {
    if (!e?.id || ids.has(e.id)) continue;
    events.push(e); ids.add(e.id); pending.add(e.id); added++;
  }
  emit();
  scheduleSync();
  return added;
}

// ---------------------------------------------------------------------------
// Hosted on claude.ai: progress lives in the page's private per-user store
// (data/users/<her id>/...), which only she can read, on any device where she
// is signed in to Claude. Each device appends its own events to its own
// "chunk" documents (one writer per document, so devices never overwrite each
// other); every device subscribes to all chunks and merges them by event id.
// ---------------------------------------------------------------------------
const CHUNK_MAX = 400; // events per document (~80 KB, under the 256 KiB cap)
let artifactCol = null;
let deviceId = read('mcat.device.v1', null);
if (!deviceId) { deviceId = Math.random().toString(36).slice(2, 10); write('mcat.device.v1', deviceId); }
let myChunk = null; // { id, seq, events }
let pushing = false;
let cloudReady = false; // true once the store has answered in full (never push from a cached copy)

function mergeIncoming(list) {
  let changed = false;
  for (const e of list ?? []) {
    if (!e?.id || ids.has(e.id)) continue;
    events.push(e); ids.add(e.id); changed = true;
  }
  return changed;
}

async function initArtifact() {
  if (!window.claude?.use) return false;
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
  const uid = user ? await user.id() : null;
  if (!db || !uid) { setSync({ status: 'local', error: null }); return true; }
  artifactCol = db.collection(`data/users/${uid}`);
  setSync({ status: 'syncing', backend: 'claude' });
  const prefix = `c-${deviceId}-`;
  const timeout = setTimeout(() => setSync({ status: 'error', error: 'Saved progress can’t be reached right now. New answers are kept on this device and will upload when the connection returns.' }), 10_000);
  artifactCol.onSnapshot(
    (snap) => {
      let changed = false;
      let mine = null;
      for (const d of snap.docs) {
        const body = d.data();
        if (mergeIncoming(body?.events)) changed = true;
        if (d.id.startsWith(prefix)) {
          const seq = Number(d.id.slice(prefix.length));
          if (!mine || seq > mine.seq) mine = { id: d.id, seq, events: body?.events ?? [] };
        }
      }
      if (!snap.metadata.fromCache && mine && (!myChunk || mine.seq > myChunk.seq || (mine.seq === myChunk.seq && mine.events.length >= myChunk.events.length))) myChunk = mine;
      // Anything already stored in the cloud no longer needs pushing.
      for (const d of snap.docs) for (const e of d.data()?.events ?? []) pending.delete(e.id);
      if (changed) emit(); else write(PENDING, [...pending]);
      if (!snap.metadata.fromCache) {
        cloudReady = true;
        clearTimeout(timeout);
        setSync({ status: pending.size ? 'syncing' : 'synced', lastSync: Date.now(), error: null });
        if (pending.size) scheduleSync();
      }
    },
    (err) => { clearTimeout(timeout); setSync({ status: 'error', error: err.message ?? 'Sync stopped.' }); },
  );
  return true;
}

async function pushArtifact() {
  if (!artifactCol || pushing || !cloudReady) return;
  const toPush = events.filter((e) => pending.has(e.id));
  if (!toPush.length) return;
  pushing = true;
  setSync({ status: 'syncing' });
  try {
    let chunk = myChunk ?? { id: `c-${deviceId}-1`, seq: 1, events: [] };
    let queue = toPush;
    while (queue.length) {
      if (chunk.events.length >= CHUNK_MAX) chunk = { id: `c-${deviceId}-${chunk.seq + 1}`, seq: chunk.seq + 1, events: [] };
      const room = CHUNK_MAX - chunk.events.length;
      const next = { ...chunk, events: [...chunk.events, ...queue.slice(0, room)] };
      await artifactCol.doc(next.id).set({ device: deviceId, events: next.events });
      next.events.forEach((e) => pending.delete(e.id));
      chunk = next;
      queue = queue.slice(room);
    }
    myChunk = chunk;
    write(PENDING, [...pending]);
    setSync({ status: 'synced', lastSync: Date.now(), error: null });
  } catch (err) {
    const full = err?.code === 'quota_exceeded';
    setSync({ status: 'error', error: full ? 'Your saved-progress space is full. Download a backup in Settings and ask for the store to be pruned.' : 'Couldn’t save to your account just now; will retry.' });
    if (!full) setTimeout(() => scheduleSync(), 15_000);
  } finally {
    pushing = false;
    if (events.some((e) => pending.has(e.id)) && syncState.status !== 'error') scheduleSync();
  }
}

let artifactReady = null;
export function startSync() {
  artifactReady ??= initArtifact().catch(() => false);
  return artifactReady;
}
startSync();

let timer = null;
function scheduleSync() {
  if (!supabase && !artifactCol) return;
  clearTimeout(timer);
  timer = setTimeout(() => { sync().catch(() => {}); }, 1500);
}

export async function sync() {
  if (artifactCol) return pushArtifact();
  if (!supabase) return;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { setSync({ status: 'signed-out' }); return; }
  setSync({ status: 'syncing', error: null });
  try {
    // Push
    const toPush = events.filter((e) => pending.has(e.id));
    for (let i = 0; i < toPush.length; i += 500) {
      const batch = toPush.slice(i, i + 500).map((e) => ({ id: e.id, kind: e.kind, data: e.data, at: new Date(e.at).toISOString() }));
      const { error } = await supabase.from('events').upsert(batch, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw error;
      batch.forEach((b) => pending.delete(b.id));
    }
    // Pull everything newer than the server-side cursor
    // (re-reads a 5-minute overlap so rows committed slightly out of order aren't missed;
    // duplicates are dropped by id).
    const saved = read(CURSOR, '1970-01-01T00:00:00Z');
    let cursor = new Date(Math.max(0, Date.parse(saved) - 5 * 60_000)).toISOString();
    let changed = toPush.length > 0;
    for (;;) {
      const { data, error } = await supabase.from('events').select('id,kind,data,at,created_at').gt('created_at', cursor).order('created_at').limit(1000);
      if (error) throw error;
      for (const r of data) {
        if (!ids.has(r.id)) { events.push({ id: r.id, kind: r.kind, data: r.data, at: Date.parse(r.at) }); ids.add(r.id); changed = true; }
        cursor = r.created_at;
      }
      write(CURSOR, cursor);
      if (data.length < 1000) break;
    }
    if (changed) emit(); else write(PENDING, [...pending]);
    setSync({ status: 'synced', lastSync: Date.now() });
  } catch (err) {
    setSync({ status: 'error', error: err.message ?? String(err) });
  }
}

export function useAuth() {
  const [session, setSession] = useState(null);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); if (data.session) sync(); else setSync({ status: 'signed-out' }); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (s) sync(); });
    const onFocus = () => sync().catch(() => {});
    window.addEventListener('focus', onFocus);
    const iv = setInterval(onFocus, 60_000);
    return () => { sub.subscription.unsubscribe(); window.removeEventListener('focus', onFocus); clearInterval(iv); };
  }, []);
  return {
    configured: !!supabase,
    session,
    signIn: (email) => supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } }),
    signOut: () => supabase.auth.signOut(),
  };
}

// Read one shared document from the hosted page's private store (visible only to
// people the page is shared with). Used for content that shouldn't live in the
// public source code, such as an imported personal study plan.
// Returns { data, status: 'loading' | 'ready' | 'missing' | 'unavailable' }.
export function useSharedDoc(path) {
  const [state, setState] = useState({ data: null, status: window.claude?.use ? 'loading' : 'unavailable' });
  useEffect(() => {
    if (!window.claude?.use) return undefined;
    let unsub = null;
    let cancelled = false;
    const timer = setTimeout(() => setState((s) => (s.status === 'loading' ? { data: null, status: 'unavailable' } : s)), 10_000);
    window.claude.use('db').then((db) => {
      if (cancelled) return;
      if (!db) { clearTimeout(timer); setState({ data: null, status: 'unavailable' }); return; }
      unsub = db.doc(path).onSnapshot(
        (snap) => {
          if (snap.metadata.fromCache && !snap.exists) return;
          clearTimeout(timer);
          setState({ data: snap.exists ? snap.data() : null, status: snap.exists ? 'ready' : 'missing' });
        },
        () => { clearTimeout(timer); setState({ data: null, status: 'unavailable' }); },
      );
    }).catch(() => setState({ data: null, status: 'unavailable' }));
    return () => { cancelled = true; clearTimeout(timer); unsub?.(); };
  }, [path]);
  return state;
}
