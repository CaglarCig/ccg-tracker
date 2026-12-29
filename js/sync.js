// Sync through a private GitHub repository. The app talks only to api.github.com.
// The access key stays on this device: it is never written to the data file or a backup.
import * as store from './store.js';
import { L } from './util.js';

const PATH = 'data/tracker.json';
let state = 'idle', message = '', busy = false, again = false, timer = 0;
const listeners = new Set();
export const onStatus = f => listeners.add(f);
const set = (s, m = '') => { state = s; message = m; listeners.forEach(f => f()); };
export const status = () => ({ state, message, at: store.getLocal('syncedAt'), repo: store.getLocal('sync')?.repo });

class Problem extends Error {}
async function api(cfg, path, opt = {}) {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${cfg.repo}${path}`, {
      ...opt, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${cfg.token}`, 'X-GitHub-Api-Version': '2022-11-28' } });
  } catch { throw new Problem(L('No internet connection. Your data is safe on this device.', 'İnternet bağlantısı yok. Verilerin bu cihazda güvende.')); }
  if (r.status === 401) throw new Problem(L('GitHub did not accept the access key. It may have expired; create a new one.', 'GitHub erişim anahtarını kabul etmedi. Süresi dolmuş olabilir; yenisini oluştur.'));
  if (r.status === 403 || r.status === 429) throw new Problem(L('GitHub refused the request. Check that the key has “Contents: Read and write”.', 'GitHub isteği reddetti. Anahtarda “Contents: Read and write” izni olduğunu kontrol et.'));
  return r;
}
const b64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o); };
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

export const serialise = recs => `{"v":1,"records":[\n${[...recs].sort((a, b) => (a.id < b.id ? -1 : 1)).map(r => JSON.stringify(r)).join(',\n')}\n]}\n`;

async function checkRepo(cfg) {
  const r = await api(cfg, '');
  if (r.status === 404) throw new Problem(L('Repository not found. Check the name and that the key covers this repository.', 'Depo bulunamadı. Adını ve anahtarın bu depoyu kapsadığını kontrol et.'));
  if (!r.ok) throw new Problem(`GitHub: ${r.status}`);
  if ((await r.json()).private !== true) throw new Problem(L('This repository is public. Make it private first; nothing was sent.', 'Bu depo herkese açık. Önce gizli (private) yap; hiçbir şey gönderilmedi.'));
}
async function readRemote(cfg) {
  const r = await api(cfg, `/contents/${PATH}`);
  if (r.status === 404) return { sha: null, records: [] };
  if (!r.ok) throw new Problem(`GitHub: ${r.status}`);
  const { sha } = await r.json();
  const blob = await api(cfg, `/git/blobs/${sha}`);      // works for files over 1 MB too
  if (!blob.ok) throw new Problem(`GitHub: ${blob.status}`);
  let data;
  try { data = JSON.parse(unb64((await blob.json()).content)); } catch { data = null; }
  // Never overwrite something we cannot read.
  if (data?.v !== 1 || !Array.isArray(data.records)) throw new Problem(L('The data file on GitHub cannot be read, so nothing was changed.', 'GitHub’daki veri dosyası okunamadı; hiçbir şey değiştirilmedi.'));
  return { sha, records: data.records };
}

export async function connect(repo, token) {
  repo = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Problem(L('Write the repository as username/repository.', 'Depoyu kullaniciadi/depo şeklinde yaz.'));
  if (!token.trim()) throw new Problem(L('Paste the access key.', 'Erişim anahtarını yapıştır.'));
  const cfg = { repo, token: token.trim() };
  await checkRepo(cfg);
  await store.setLocal('sync', cfg);
  await sync();
}
export async function disconnect() { await store.setLocal('sync', null); await store.setLocal('syncedAt', null); set('idle'); }

export async function sync() {
  const cfg = store.getLocal('sync');
  if (!cfg) return;
  if (busy) { again = true; return; }
  busy = true; clearTimeout(timer); set('busy');
  try {
    await checkRepo(cfg);
    for (let attempt = 0; ; attempt++) {
      const remote = await readRemote(cfg);
      const { incoming, theirsBehind } = store.mergeRecords(store.snapshot(), remote.records);
      await store.applyIncoming(incoming);
      if (!theirsBehind) break;
      const r = await api(cfg, `/contents/${PATH}`, { method: 'PUT', body: JSON.stringify({ message: 'Update tracker data', content: b64(serialise(store.snapshot())), ...(remote.sha ? { sha: remote.sha } : {}) }) });
      if (r.ok) break;
      // Another device saved at the same moment: read again, merge, retry.
      if (![409, 422].includes(r.status) || attempt >= 3) throw new Problem(`GitHub: ${r.status}`);
    }
    await store.setLocal('syncedAt', Date.now());
    set('ok');
  } catch (e) {
    set('error', e instanceof Problem ? e.message : L('Sync failed. Your data is safe on this device.', 'Eşitleme başarısız. Verilerin bu cihazda güvende.'));
    if (!(e instanceof Problem)) console.error(e);
  } finally {
    busy = false;
    if (again) { again = false; schedule(1000); }
  }
}
export function schedule(ms = 8000) { if (!store.getLocal('sync')) return; clearTimeout(timer); timer = setTimeout(sync, ms); }
export function start() {
  store.onChange(why => { if (why === 'edit') schedule(); });
  addEventListener('online', () => schedule(500));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { if (Date.now() - (store.getLocal('syncedAt') || 0) > 60000) sync(); }
    else if (timer) sync();
  });
  sync();
}
