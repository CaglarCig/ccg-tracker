// All data lives in this browser (IndexedDB). Records are kept in memory for speed.
// record: { id, type, updatedAt, deleted?, ...fields }

import { makeDemo } from './demo.js';

let db;
let real = new Map();
let demo = null;               // sample data is kept apart: never stored, never synced
const local = new Map();       // settings of this device only (language, theme, sync key, drafts)
const listeners = new Set();
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('ccg-tracker') : null;

const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = tx => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });

export async function init() {
  const open = indexedDB.open('ccg-tracker', 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore('records', { keyPath: 'id' });
    open.result.createObjectStore('local');
  };
  db = await req(open);
  await load();
  if (local.get('demo')) demo = makeDemo();
  channel?.addEventListener('message', async () => { await load(); emit('other-tab'); });
  navigator.storage?.persist?.().catch(() => {});
}
async function load() {
  const tx = db.transaction(['records', 'local']);
  const [recs, keys, vals] = await Promise.all([
    req(tx.objectStore('records').getAll()), req(tx.objectStore('local').getAllKeys()), req(tx.objectStore('local').getAll())]);
  real = new Map(recs.map(r => [r.id, r]));
  local.clear(); keys.forEach((k, i) => local.set(k, vals[i]));
}

export const onChange = f => listeners.add(f);
const emit = why => listeners.forEach(f => f(why));

const view = () => demo || real;
export const all = type => [...view().values()].filter(r => r.type === type && !r.deleted);
export const get = id => { const r = view().get(id); return r && !r.deleted ? r : null; };
export const isDemo = () => !!demo;
export const isEmpty = () => ![...real.values()].some(r => !r.deleted && r.type !== 'prefs');

async function write(recs, why) {
  const tx = db.transaction('records', 'readwrite');
  recs.forEach(r => tx.objectStore('records').put(r));
  await done(tx);
  recs.forEach(r => real.set(r.id, r));
  channel?.postMessage('changed');
  emit(why);
}
/** Saving anything real leaves sample mode, so sample and real data never mix. */
export async function put(...recs) {
  if (demo) await setDemo(false);
  const now = Date.now();
  await write(recs.map(r => ({ ...r, updatedAt: now })), 'edit');
}
export async function remove(id) {
  const r = real.get(id);
  if (demo || !r) return null;
  // A small "deleted" marker stays, so other devices delete the entry too.
  await write([{ id, type: r.type, deleted: true, updatedAt: Date.now() }], 'edit');
  return r;
}
export async function setDemo(on) {
  demo = on ? makeDemo() : null;
  await setLocal('demo', on);
  emit('demo');
}

// ---------- merging (used by sync and by backup restore) ----------
export const snapshot = () => [...real.values()];
export const realIds = () => real;
/** For every id the newest version wins. Pure function, so it can be tested. */
export function mergeRecords(mine, theirs) {
  const incoming = [], mineIds = new Map(mine.map(r => [r.id, r]));
  let theirsBehind = false;
  const seen = new Set();
  for (const r of theirs) {
    if (!r || typeof r.id !== 'string' || typeof r.type !== 'string') continue;
    seen.add(r.id);
    const m = mineIds.get(r.id), a = m ? m.updatedAt || 0 : -1, b = r.updatedAt || 0;
    if (b > a) incoming.push(r); else if (a > b) theirsBehind = true;
  }
  if (mine.some(r => !seen.has(r.id))) theirsBehind = true;
  return { incoming, theirsBehind };
}
export async function applyIncoming(recs) { if (recs.length) await write(recs, 'sync'); }

// ---------- device-only settings ----------
export const getLocal = (k, d = null) => (local.has(k) ? local.get(k) : d);
export async function setLocal(k, v) {
  if (v == null || v === false) local.delete(k); else local.set(k, v);
  const tx = db.transaction('local', 'readwrite');
  if (v == null || v === false) tx.objectStore('local').delete(k); else tx.objectStore('local').put(v, k);
  await done(tx);
}

// ---------- shared preferences ----------
const DEFAULTS = { sessions: 4, studyH: 20, sleepH: 8, boulder: 'font' };
export const prefs = () => ({ ...DEFAULTS, ...(get('prefs') || {}) });
export const setPrefs = p => put({ ...(real.get('prefs') || {}), ...p, id: 'prefs', type: 'prefs', deleted: undefined });
