// Starts the app: address bar routing, clicks, theme, install, tooltips.
import * as store from './store.js';
import * as sync from './sync.js';
import * as views from './views.js';
import * as forms from './forms.js';
import { importFiles } from './strava.js';
import { L, html, raw, setLang, today, uid, readNum, clock } from './util.js';
import { kindName } from './library.js';

const $ = s => document.querySelector(s);
const ui = {};                 // temporary choices on a page (year, range, exercise)
let installer = null, toastTimer = 0, lastPath = '';

const ICON = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  training: '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>', life: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.500 10.500z"/>',
  goals: '<path d="M5 22V3M5 4h13l-3 4.500 3 4.500H5"/>', plus: '<path d="M12 5v14M5 12h14"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const icon = n => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`);

function route() {
  const [a = 'today', b = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (a === 'add') { history.replaceState(null, '', '#/today'); setTimeout(() => forms.open(b)); return ['today', '']; }
  return [a, b, ...rest];
}
function render() {
  const [a, b] = route(), path = a + '/' + b;
  if (path !== lastPath) delete ui.more;
  const page = { today: views.todayView, training: () => views.training(b || 'year', ui), life: () => views.life(b || 'sleep', ui), goals: views.goals,
    session: () => views.sessionView(decodeURIComponent(b)), settings: () => views.settings(ui, !!installer) }[a] || views.todayView;
  const section = a === 'session' ? 'training' : a;
  $('#view').innerHTML = html`${store.isDemo() ? html`<div class="note"><span>${L('You are looking at sample data.', 'Örnek veriye bakıyorsun.')}</span><button class="btn" data-act="demo-off">${L('Use my own data', 'Kendi verimi kullan')}</button></div>` : ''}${page()}`;
  const links = [['today', L('Today', 'Bugün'), '#/today'], ['training', L('Training', 'Antrenman'), '#/training/year'], ['life', L('Life', 'Yaşam'), '#/life/sleep'], ['goals', L('Goals', 'Hedefler'), '#/goals']];
  const link = ([k, t, h]) => html`<a href="${h}" ${k === section ? raw('aria-current="page"') : ''}>${icon(k)}<span>${t}</span></a>`;
  $('#nav').setAttribute('aria-label', L('Main', 'Ana menü'));
  $('#nav').innerHTML = html`${links.slice(0, 2).map(link)}<button class="plus" data-act="menu" aria-label="${L('Add entry', 'Kayıt ekle')}">${icon('plus')}</button>${links.slice(2).map(link)}`;
  const s = sync.status();
  $('#top').innerHTML = html`<a class="brand" href="#/today">ÇÇG <span>Tracker</span></a><div>${s.repo ? html`<a class="sync ${s.state}" href="#/settings">${s.state === 'busy' ? L('Syncing…', 'Eşitleniyor…') : s.state === 'error' ? L('Not synced', 'Eşitlenmedi') : L('Synced', 'Eşitlendi')}</a>` : ''}<a class="gear" href="#/settings" aria-label="${L('Settings', 'Ayarlar')}">${icon('settings')}</a></div>`;
  document.documentElement.lang = L('en', 'tr');
  if (path !== lastPath) { scrollTo(0, 0); if (lastPath) $('#view').focus({ preventScroll: true }); $('nav.tabs [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); lastPath = path; }
}
/** Re-draws without destroying what the user is typing on a page. */
const soft = () => { const e = document.activeElement; if (e?.closest?.('#view') && /INPUT|TEXTAREA|SELECT/.test(e.tagName) && e.type !== 'file') return; render(); };

function applyTheme() {
  const t = store.getLocal('theme', 'auto'); if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
function toast(text, action, run) {
  clearTimeout(toastTimer); const t = $('#toast');
  t.innerHTML = html`<span>${text}</span>${action ? html`<button>${action}</button>` : ''}`; t.classList.add('show');
  if (action) t.querySelector('button').onclick = () => { t.classList.remove('show'); run(); };
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 7000 : 3000);
}
function menu() {
  const groups = [[L('Training', 'Antrenman'), ['gym', 'cali', 'climb', 'run', 'ride', 'walk', 'swim', 'other'].map(k => [k, kindName(k)])],
    [L('Life', 'Yaşam'), [['sleep', L('Sleep', 'Uyku')], ['study', L('Study', 'Çalışma')], ['check', L('How I feel', 'Nasıl hissediyorum')], ['body', L('Body weight', 'Vücut ağırlığı')], ['goal', L('Goal', 'Hedef')]]]];
  $('#menu').innerHTML = html`<div class="sheet"><header><h2>${L('What do you want to log?', 'Ne kaydetmek istiyorsun?')}</h2><button class="x" data-act="menu-close" aria-label="${L('Close', 'Kapat')}">×</button></header><div class="sheet-body">${groups.map(([t, l]) => html`<h3>${t}</h3><div class="tiles">${l.map(([k, n]) => html`<button data-act="add" data-what="${k}">${n}</button>`)}</div>`)}</div></div>`;
  $('#menu').showModal();
}
const download = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };

const actions = {
  menu, 'menu-close': () => $('#menu').close(),
  add: b => { $('#menu').close(); forms.open(b.dataset.what); },
  edit: b => { const r = store.get(b.dataset.id); if (r) forms.edit(r); },
  ui: b => { ui[b.dataset.k] = b.dataset.v; render(); document.querySelector(`[data-act="ui"][data-k="${b.dataset.k}"][data-v="${b.dataset.v}"]`)?.focus({ preventScroll: true }); },
  'demo-on': async () => { await store.setDemo(true); location.hash = '#/today'; }, 'demo-off': () => store.setDemo(false),
  'draft-drop': async b => { const k = b.dataset.k, d = forms.drafts()[k]; await forms.setDraft(k, null); render(); toast(L('Draft discarded', 'Taslak silindi'), L('Undo', 'Geri al'), async () => { await forms.setDraft(k, d); render(); }); },
  habit: async b => {
    const id = `hl-${b.dataset.id}-${b.dataset.date}`;
    if (store.isDemo()) return toast(L('Sample data cannot be changed.', 'Örnek veri değiştirilemez.'));
    if (store.get(id)) await store.remove(id); else await store.put({ id, type: 'habitlog', habit: b.dataset.id, date: b.dataset.date });
    document.querySelector(`[data-act="habit"][data-id="${b.dataset.id}"][data-date="${b.dataset.date}"]`)?.focus({ preventScroll: true });
  },
  'habit-idea': b => addHabit(b.dataset.v),
  'habit-del': async b => { const r = await store.remove(b.dataset.id); if (!r) toast(L('Sample data cannot be changed.', 'Örnek veri değiştirilemez.')); else toast(L('Deleted', 'Silindi'), L('Undo', 'Geri al'), () => store.put(r)); },
  'ex-remove': async b => { const r = await store.remove(b.dataset.id); if (r) toast(L('Deleted', 'Silindi'), L('Undo', 'Geri al'), () => store.put(r)); },
  'timer-start': async () => { await store.setLocal('timer', { subject: $('#timer-subject').value.trim() || L('Study', 'Çalışma'), from: Date.now(), done: 0 }); render(); },
  'timer-pause': async () => { const t = store.getLocal('timer'); await store.setLocal('timer', t.from ? { ...t, done: t.done + Date.now() - t.from, from: 0 } : { ...t, from: Date.now() }); render(); },
  // The timer is only paused here; it is cleared when the study entry is really saved.
  'timer-stop': async () => { const t = store.getLocal('timer'), sec = views.timerSec(t); await store.setLocal('timer', { ...t, done: sec * 1000, from: 0 }); render(); forms.open('study', { min: Math.max(1, Math.round(sec / 60)), subject: t.subject, _timer: true }); },
  'timer-drop': async () => { const t = store.getLocal('timer'); await store.setLocal('timer', null); render(); toast(L('Timer discarded', 'Sayaç silindi'), L('Undo', 'Geri al'), async () => { await store.setLocal('timer', { ...t, done: views.timerSec(t) * 1000, from: 0 }); render(); }); },
  lang: async b => { await store.setLocal('lang', b.dataset.v); setLang(b.dataset.v); if (store.isDemo()) await store.setDemo(true); render(); },
  theme: async b => { await store.setLocal('theme', b.dataset.v); applyTheme(); render(); },
  'pref-set': b => store.setPrefs({ [b.dataset.k]: b.dataset.v }),
  install: async () => { installer?.prompt(); await installer?.userChoice; installer = null; render(); },
  'sync-now': () => sync.sync(),
  'sync-off': async () => { await sync.disconnect(); render(); toast(L('Disconnected. Your data stays here and on GitHub.', 'Bağlantı kesildi. Verilerin burada ve GitHub’da duruyor.')); },
  backup: () => download(`ccg-tracker-${today()}.json`, sync.serialise(store.snapshot())),
  'copy-claude': async () => { try { await navigator.clipboard.writeText(views.claudeText()); toast(L('Copied. Paste it into Claude.', 'Kopyalandı. Claude’a yapıştır.')); } catch { toast(L('Copying was blocked by the browser.', 'Tarayıcı kopyalamayı engelledi.')); } },
};
async function addHabit(name) { if (name.trim()) await store.put({ id: uid('h'), type: 'habit', name: name.trim() }); }

const changes = {
  ui: el => { ui[el.dataset.k] = el.value; render(); },
  pref: async el => { const v = readNum(el.value); el.blur(); if (v) await store.setPrefs({ [el.dataset.k]: v }); render(); },
  strava: async el => {
    const files = [...el.files], say = t => { const s = $('#import-status'); if (s) s.textContent = t; }; if (!files.length) return;
    if (store.isDemo()) await store.setDemo(false);
    say(L('Reading…', 'Okunuyor…'));
    try {
      const r = await importFiles(files, store.realIds(), (i, n) => say(L(`Reading activity ${i + 1} of ${n}…`, `Aktivite okunuyor: ${i + 1} / ${n}…`)));
      if (r.add.length) await store.put(...r.add);
      render(); say(L(`${r.add.length} imported, ${r.skipped} already here${r.failed ? `, ${r.failed} could not be read` : ''}.`, `${r.add.length} aktarıldı, ${r.skipped} zaten vardı${r.failed ? `, ${r.failed} okunamadı` : ''}.`));
    } catch (e) {
      console.error(e);
      say({ 'zip-too-big': L('This archive is over 4 GB. Unzip it and choose activities.csv together with the files in the activities folder.', 'Bu arşiv 4 GB’tan büyük. Aç ve activities.csv dosyasını activities klasöründeki dosyalarla birlikte seç.'), 'no-csv': L('There is no activities.csv in this ZIP. Choose the archive that Strava e-mailed you.', 'Bu ZIP içinde activities.csv yok. Strava’nın e-postayla gönderdiği arşivi seç.') }[e.message] || L('This file could not be read. Choose the ZIP from Strava, unchanged.', 'Dosya okunamadı. Strava’dan gelen ZIP’i değiştirmeden seç.'));
    } finally { el.value = ''; }
  },
  restore: async el => {
    const f = el.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (d.v !== 1 || !Array.isArray(d.records)) throw new Error('format');
      if (store.isDemo()) await store.setDemo(false);
      const { incoming } = store.mergeRecords(store.snapshot(), d.records); await store.applyIncoming(incoming); sync.schedule(500);
      toast(L(`${incoming.length} entries restored`, `${incoming.length} kayıt geri yüklendi`));
    } catch { toast(L('This is not a backup from this app.', 'Bu dosya bu uygulamanın yedeği değil.')); } finally { el.value = ''; }
  },
};
const submits = {
  habit: f => addHabit(f.elements.name.value),
  sync: async f => { const b = f.querySelector('button'), e = f.querySelector('.err'); b.disabled = true; e.textContent = ''; try { await sync.connect(f.elements.repo.value, f.elements.token.value); document.activeElement?.blur?.(); render(); } catch (x) { e.textContent = x.message; } finally { b.disabled = false; } },
};

// ---------- events ----------
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) (b.closest('#sheet') ? forms.actions : actions)[b.dataset.act]?.(b); });
document.addEventListener('input', e => { if (e.target.closest('#sheet')) forms.onInput(e.target); });
document.addEventListener('change', e => { const k = e.target.dataset.actChange; if (k) (e.target.closest('#sheet') ? forms.changes : changes)[k]?.(e.target); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.closest('#sheet')) forms.submit(); else submits[e.target.dataset.submit]?.(e.target); });
const tip = $('#tip'); let tipTimer = 0;
function showTip(e) {
  const el = e.target.closest?.('[data-tip]'), t = el?.dataset.tip;
  if (!t) { tip.hidden = true; return; }
  const [a, ...b] = t.split('\n'); tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: a }), Object.assign(document.createElement('span'), { textContent: b.join(' ') })); tip.hidden = false;
  const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX - r.width / 2)) + 'px'; tip.style.top = (e.clientY - r.height - 14 < 8 ? e.clientY + 18 : e.clientY - r.height - 14) + 'px';
  clearTimeout(tipTimer); if (e.pointerType !== 'mouse') tipTimer = setTimeout(() => { tip.hidden = true; }, 2500);
}
document.addEventListener('pointermove', showTip); document.addEventListener('pointerdown', showTip);
addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
addEventListener('hashchange', () => { tip.hidden = true; render(); }); $('#sheet').addEventListener('close', soft);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; soft(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
setInterval(() => { const t = store.getLocal('timer'); if (t) document.querySelectorAll('[data-timer]').forEach(x => { x.textContent = clock(views.timerSec(t)); }); }, 1000);
let day = today(); setInterval(() => { if (day !== today()) { day = today(); soft(); } }, 30000);

// ---------- start ----------
try {
  await store.init();
  setLang(store.getLocal('lang') || (navigator.language.startsWith('tr') ? 'tr' : 'en'));
  if (store.isDemo()) await store.setDemo(true);
  forms.setup($('#sheet'), toast, render); applyTheme(); render();
  store.onChange(soft); sync.onStatus(soft); sync.start();
} catch (e) {
  console.error(e);
  $('#view').innerHTML = html`<div class="empty"><h2>${L('The app could not start', 'Uygulama açılamadı')}</h2><p>${L('This browser does not allow storage here. A private window does this; open the app in a normal window.', 'Tarayıcı burada veri saklamaya izin vermiyor. Gizli pencerede böyle olur; normal pencerede aç.')}</p></div>`;
}
navigator.serviceWorker?.register('sw.js').catch(console.error);
