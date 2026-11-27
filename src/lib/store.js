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

let timer = null;
function scheduleSync() {
  if (!supabase) return;
  clearTimeout(timer);
  timer = setTimeout(() => { sync().catch(() => {}); }, 1500);
}

export async function sync() {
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
