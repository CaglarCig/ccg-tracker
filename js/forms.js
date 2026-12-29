// The entry sheets. A sheet edits one "draft" object; inputs point into it with data-bind="path".
import * as store from './store.js';
import { L, html, today, hhmm, readNum, fmtMin, isDate, fmtDay, uid, num, addDays, clock } from './util.js';
import { KINDS, kindName, family, exercises, exercise, exName, MUSCLES, muscleName, GRADES, FAMILIES } from './library.js';
import { sessions, subjects } from './stats.js';

let draft = null, form = '', editing = false, error = '', dlg, toast = () => {}, redraw = () => {};
export const setup = (el, say, draw) => { dlg = el; toast = say; redraw = draw; };
export const isOpen = () => dlg.open;

// ---------- field helpers ----------
const at = path => path.split('.').reduce((o, k) => o?.[k], draft);
const field = (label, control, hint) => html`<label class="field"><span>${label}</span>${control}${hint ? html`<small>${hint}</small>` : ''}</label>`;
const input = (path, type = 'text', o = {}) => html`<input data-bind="${path}" type="${type}" value="${at(path) ?? ''}" placeholder="${o.ph || ''}" maxlength="${o.max || 80}" autocomplete="off" aria-label="${o.label || ''}">`;
const number = (path, o = {}) => html`<input data-bind="${path}" type="text" inputmode="decimal" value="${at(path) ?? ''}" placeholder="${o.ph || ''}" maxlength="8" autocomplete="off" aria-label="${o.label || ''}">`;
const choice = (path, opts, label) => html`<div class="field"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => html`<button type="button" data-act="pick" data-path="${path}" data-v="${v}" aria-pressed="${String(String(at(path) ?? '') === String(v))}">${t}</button>`)}</div></div>`;
const scale = (path, max, label, lo, hi) => html`${choice(path, Array.from({ length: max }, (_, i) => [i + 1, i + 1]), label)}<div class="ends"><span>${lo}</span><span>${hi}</span></div>`;
const dateField = () => field(L('Date', 'Tarih'), input('date', 'date'));
const note = () => field(L('Note', 'Not'), html`<textarea data-bind="note" rows="2" maxlength="500">${draft.note || ''}</textarea>`);
const effort = () => scale('rpe', 10, L('How hard was it?', 'Ne kadar zordu?'), L('Very easy', 'Çok kolay'), L('Maximum', 'Maksimum'));

// ---------- strength ----------
const lastOf = ex => { const s = sessions().find(x => x.id !== draft.id && (x.exercises || []).some(e => e.ex === ex)); return s && { date: s.date, sets: s.exercises.find(e => e.ex === ex).sets }; };
export const setText = (mode, s) => (mode === 'w' ? `${num(s.kg || 0, 2)} kg × ${s.reps || 0}` : mode === 's' ? `${s.sec || 0} ${L('s', 'sn')}` : `${s.reps || 0}`);
function strength() {
  const groups = draft.kind === 'cali' ? ['cali', 'gym'] : ['gym', 'cali'], list = exercises();
  const prev = !draft.exercises.length && sessions().find(s => s.kind === draft.kind && s.id !== draft.id && s.exercises?.length);
  return html`${draft.exercises.map((e, i) => {
    const x = exercise(e.ex), last = lastOf(e.ex);
    return html`<section class="ex"><header><h3>${exName(e.ex)}</h3><button type="button" class="link" data-act="ex-del" data-i="${i}">${L('Remove', 'Kaldır')}</button></header>
      ${last ? html`<p class="hint">${fmtDay(last.date)}: ${last.sets.map(s => setText(x.mode, s)).join(', ')}</p>` : ''}
      ${e.sets.map((s, j) => html`<div class="set"><b>${j + 1}</b>
        ${x.mode === 'w' ? html`${number(`exercises.${i}.sets.${j}.kg`, { label: L('Weight in kg', 'Ağırlık, kg') })}<span>kg ×</span>` : ''}
        ${x.mode === 's' ? html`${number(`exercises.${i}.sets.${j}.sec`, { label: L('Seconds', 'Saniye') })}<span>${L('seconds', 'saniye')}</span>` : html`${number(`exercises.${i}.sets.${j}.reps`, { label: L('Repetitions', 'Tekrar') })}<span>${L('reps', 'tekrar')}</span>`}
        <button type="button" class="x" data-act="set-del" data-i="${i}" data-j="${j}" aria-label="${L('Remove set', 'Seti sil')}">×</button></div>`)}
      <button type="button" class="link" data-act="set-add" data-i="${i}">+ ${L('Add set', 'Set ekle')}</button></section>`;
  })}
  ${prev ? html`<button type="button" class="btn ghost wide" data-act="repeat" data-id="${prev.id}">${L('Repeat last workout', 'Son antrenmanı tekrarla')} (${fmtDay(prev.date)})</button>` : ''}
  <label class="field"><span>${L('Add exercise', 'Hareket ekle')}</span><select data-act-change="ex-add"><option value="">${L('Choose…', 'Seç…')}</option><option value="+new">${L('New exercise of my own…', 'Kendi hareketim…')}</option>
    ${groups.map(g => html`<optgroup label="${g === 'gym' ? L('Gym', 'Salon') : L('Calisthenics', 'Kalistenik')}">${list.filter(x => x.group === g).map(x => html`<option value="${x.id}">${L(x.en, x.tr)}</option>`)}</optgroup>`)}</select></label>
  ${draft._new ? html`<section class="ex"><h3>${L('New exercise', 'Yeni hareket')}</h3>${field(L('Name', 'Ad'), input('_new.name'))}
    ${choice('_new.mode', [['w', L('Weight × reps', 'Ağırlık × tekrar')], ['r', L('Reps', 'Tekrar')], ['s', L('Seconds', 'Saniye')]], L('How it is measured', 'Nasıl ölçülür'))}
    <div class="field"><span>${L('Muscles', 'Kaslar')}</span><div class="chips">${MUSCLES.map(m => html`<button type="button" data-act="muscle" data-v="${m}" aria-pressed="${String(draft._new.main.includes(m))}">${muscleName(m)}</button>`)}</div></div>
    <button type="button" class="btn" data-act="new-save">${L('Add to workout', 'Antrenmana ekle')}</button></section>` : ''}`;
}
// ---------- climbing ----------
function climb() {
  return html`${choice('place', [['boulder', L('Boulder', 'Boulder')], ['rope', L('Rope', 'İpli')]], L('Type', 'Tür'))}
    <div class="climbs"><div class="chead"><span>${L('Grade', 'Derece')}</span><span>${L('Sent', 'Çıkılan')}</span><span>${L('Not sent', 'Çıkılamayan')}</span><span></span></div>
    ${draft.climbs.map((c, i) => html`<div class="crow"><select data-bind="climbs.${i}.g" aria-label="${L('Grade', 'Derece')}">${GRADES[draft.scale].map(g => html`<option ${g === c.g ? html`selected` : ''}>${g}</option>`)}</select>
      ${number(`climbs.${i}.sends`, { ph: '0', label: L('Sent', 'Çıkılan') })}${number(`climbs.${i}.fails`, { ph: '0', label: L('Not sent', 'Çıkılamayan') })}
      <button type="button" class="x" data-act="climb-del" data-i="${i}" aria-label="${L('Remove grade', 'Dereceyi sil')}">×</button></div>`)}</div>
    <button type="button" class="link" data-act="climb-add">+ ${L('Add grade', 'Derece ekle')}</button>`;
}

const sleepMin = () => { const m = t => { const [h, x] = (t || '').split(':').map(Number); return h * 60 + x; }; const d = (m(draft.wake) - m(draft.bed) + 1440) % 1440; return Number.isFinite(d) ? d : 0; };
const live = () => {
  if (form === 'sleep') return sleepMin() ? fmtMin(sleepMin()) : '';
  if (form === 'session' && family(draft.kind) === 'cardio') { const k = readNum(draft.km), m = readNum(draft.min); return k && m ? (draft.kind === 'ride' ? `${num(k / m * 60)} km/h` : `${clock(m * 60 / k)} /km`) : ''; }
  return '';
};

// ---------- sheet definitions ----------
const FORMS = {
  session: {
    title: () => kindName(draft.kind),
    body: () => html`<div class="two">${dateField()}${field(L('Minutes', 'Dakika'), number('min'))}</div>
      ${family(draft.kind) === 'cardio' ? html`<div class="two">${field(L('Distance (km)', 'Mesafe (km)'), number('km'))}${field(L('Climb (m)', 'Tırmanış (m)'), number('up'))}</div><p class="live" id="live">${live()}</p>` : ''}
      ${draft.kind === 'other' || draft.src === 'strava' ? field(L('Name', 'Ad'), input('title')) : ''}
      ${draft.exercises ? strength() : ''}${draft.climbs ? climb() : ''}${effort()}${note()}`,
    save: () => {
      const s = { ...draft }; delete s._new;
      s.min = readNum(s.min); if (!s.min) return L('Enter how many minutes it took.', 'Kaç dakika sürdüğünü yaz.');
      if (family(s.kind) === 'cardio') { s.km = readNum(s.km) || 0; s.up = readNum(s.up) || 0; if (s.src !== 'strava' || !s.sec) s.sec = Math.round(s.min * 60); }
      if (s.exercises) s.exercises = s.exercises.map(e => ({ ex: e.ex, sets: e.sets.map(x => { const o = {}; for (const k of ['kg', 'reps', 'sec']) { const v = readNum(x[k]); if (v) o[k] = v; } return o; }).filter(o => o.reps || o.sec) })).filter(e => e.sets.length);
      if (s.climbs) s.climbs = s.climbs.map(c => ({ g: c.g, sends: Math.round(readNum(c.sends) || 0), fails: Math.round(readNum(c.fails) || 0) })).filter(c => c.sends || c.fails);
      return store.put(s);
    },
  },
  sleep: {
    title: () => L('Sleep', 'Uyku'),
    body: () => html`${field(L('Morning of', 'Uyandığın gün'), input('date', 'date'))}<div class="two">${field(L('Fell asleep', 'Uyuduğun saat'), input('bed', 'time'))}${field(L('Woke up', 'Uyandığın saat'), input('wake', 'time'))}</div>
      <p class="live" id="live">${live()}</p>${scale('q', 5, L('How well did you sleep?', 'Nasıl uyudun?'), L('Badly', 'Kötü'), L('Very well', 'Çok iyi'))}${note()}`,
    save: () => { const min = sleepMin(); if (!min) return L('Enter both times.', 'İki saati de gir.'); return replaceDaily('sleep', { ...draft, min }); },
  },
  check: {
    title: () => L('How do you feel?', 'Nasıl hissediyorsun?'),
    body: () => html`${dateField()}${scale('energy', 5, L('Energy', 'Enerji'), L('Empty', 'Bitkin'), L('Full', 'Enerjik'))}${scale('sore', 5, L('Muscle soreness', 'Kas ağrısı'), L('None', 'Yok'), L('Very sore', 'Çok ağrılı'))}${note()}`,
    save: () => (draft.energy && draft.sore ? replaceDaily('check', { ...draft }) : L('Choose a value on both scales.', 'İki ölçekte de bir değer seç.')),
  },
  study: {
    title: () => L('Study', 'Çalışma'),
    body: () => html`<div class="two">${dateField()}${field(L('Minutes', 'Dakika'), number('min'))}</div>
      ${field(L('Subject', 'Ders / konu'), html`<input data-bind="subject" value="${draft.subject || ''}" list="subjects" maxlength="60" autocomplete="off"><datalist id="subjects">${subjects().map(s => html`<option value="${s}"></option>`)}</datalist>`)}${note()}`,
    save: () => { const min = readNum(draft.min); if (!min) return L('Enter how many minutes you studied.', 'Kaç dakika çalıştığını yaz.'); if (!draft.subject?.trim()) return L('Enter a subject.', 'Bir ders ya da konu yaz.'); const { _timer, ...rest } = draft; return store.put({ ...rest, min, subject: draft.subject.trim() }).then(() => { if (_timer) return store.setLocal('timer', null); }); },
  },
  body: {
    title: () => L('Body weight', 'Vücut ağırlığı'),
    body: () => html`<div class="two">${dateField()}${field(L('Weight (kg)', 'Ağırlık (kg)'), number('kg'))}</div>`,
    save: () => { const kg = readNum(draft.kg); return kg ? store.put({ ...draft, kg }) : L('Enter your weight.', 'Ağırlığını yaz.'); },
  },
  goal: {
    title: () => L('Goal', 'Hedef'),
    body: () => html`${field(L('What is it?', 'Hedef ne?'), input('title', 'text', { ph: L('Half marathon', 'Yarı maraton') }))}${dateField()}
      ${choice('kind', goalKinds(), L('Type', 'Tür'))}<label class="check"><input type="checkbox" data-bind="main" ${draft.main ? html`checked` : ''}><span>${L('This is my main goal', 'Ana hedefim bu')}</span></label>${note()}`,
    save: async () => {
      if (!draft.title?.trim()) return L('Give the goal a name.', 'Hedefe bir ad ver.');
      const others = draft.main ? store.all('goal').filter(g => g.main && g.id !== draft.id).map(g => ({ ...g, main: false })) : [];
      await store.put({ ...draft, title: draft.title.trim() }, ...(store.isDemo() ? [] : others));
    },
  },
};
export const goalKinds = () => [['race', L('Race', 'Yarış')], ['climb', L('Climb', 'Tırmanış')], ['strength', L('Strength', 'Kuvvet')], ['exam', L('Exam', 'Sınav')], ['other', L('Other', 'Diğer')]];

/** Sleep and check-in exist once per day; the id carries the date so two devices cannot create doubles. */
async function replaceDaily(type, r) {
  const old = r.id, id = `${type}-${r.date}`;
  await store.put({ ...r, id });
  if (old && old !== id) await store.remove(old);
}

// ---------- open / close ----------
function blank(what) {
  const date = today();
  if (KINDS.includes(what)) return ['session', { id: uid('s'), type: 'session', src: 'manual', kind: what, date, time: hhmm(new Date()), ...(['gym', 'cali'].includes(what) ? { exercises: [] } : {}), ...(what === 'climb' ? { place: 'boulder', scale: store.prefs().boulder, climbs: [{ g: startGrade(store.prefs().boulder) }] } : {}) }];
  if (what === 'sleep') { const last = store.all('sleep').sort((a, b) => b.date.localeCompare(a.date))[0]; return ['sleep', { type: 'sleep', date, bed: last?.bed || '23:30', wake: last?.wake || '07:30' }]; }
  if (what === 'check') return ['check', { type: 'check', date }];
  if (what === 'study') return ['study', { id: uid('st'), type: 'study', date, subject: subjects()[0] || '' }];
  if (what === 'body') return ['body', { id: uid('b'), type: 'body', date }];
  return ['goal', { id: uid('g'), type: 'goal', kind: 'race', date: addDays(date, 90), main: !store.all('goal').some(g => g.main && g.date >= date) }];
}
const startGrade = s => ({ font: '5', v: 'V1', french: '6a' }[s]);

export function open(what, preset = {}) {
  const kept = drafts()[what], d = kept ? ['session', kept] : blank(what);
  if (['sleep', 'check'].includes(what)) { const r = store.get(`${what}-${today()}`); if (r && !store.isDemo()) return edit(r); }
  [form, draft] = [d[0], { ...d[1], ...preset }]; editing = false; show();
}
export function edit(rec) { form = rec.type; draft = structuredClone(rec); editing = true; show(); }
function show() { error = ''; render(); if (!dlg.open) dlg.showModal(); dlg.querySelector('.sheet-body').scrollTop = 0; }
export function close() { draft = null; dlg.close(); redraw(); }

export function render() {
  const f = FORMS[form], body = dlg.querySelector('.sheet-body'), top = body?.scrollTop || 0;
  dlg.innerHTML = html`<form class="sheet" novalidate><header><h2>${f.title()}</h2><button type="button" class="x" data-act="close" aria-label="${L('Close', 'Kapat')}">×</button></header>
    <div class="sheet-body">${f.body()}</div>
    <footer><p class="err" role="alert">${error}</p><div>${editing ? html`<button type="button" class="btn ghost" data-act="delete">${L('Delete', 'Sil')}</button>` : ''}<button class="btn main">${L('Save', 'Kaydet')}</button></div></footer></form>`;
  dlg.querySelector('.sheet-body').scrollTop = top;
}
/** Half-finished workouts survive closing the app; one draft per activity: { gym: {...}, climb: {...} }. */
export const drafts = () => store.getLocal('drafts') || {};
export const setDraft = (kind, d) => { const all = { ...drafts() }; if (d) all[kind] = d; else delete all[kind]; return store.setLocal('drafts', Object.keys(all).length ? all : null); };
const keep = () => { if (form === 'session' && !editing && (draft.exercises?.length || draft.climbs)) setDraft(draft.kind, structuredClone(draft)); };

export function onInput(el) {
  const path = el.dataset.bind; if (!path || !draft) return;
  const keys = path.split('.'), last = keys.pop();
  keys.reduce((o, k) => o[k], draft)[last] = el.type === 'checkbox' ? el.checked : el.value;
  const l = dlg.querySelector('#live'); if (l) l.textContent = live();
  keep();
}
export async function submit() {
  if ('date' in draft && !isDate(draft.date)) { error = L('Choose a date.', 'Bir tarih seç.'); return render(); }
  if (form === 'session' && draft.date > today()) { error = L('The date is in the future.', 'Tarih gelecekte.'); return render(); }
  const wasDemo = store.isDemo(), fresh = !editing && form === 'session' && draft.kind;
  const btn = dlg.querySelector('.btn.main'); btn.disabled = true;
  try {
    const r = await FORMS[form].save();
    if (typeof r === 'string') { error = r; return render(); }
  } catch (e) { console.error(e); error = L('Could not be saved on this device. Free up some storage and try again.', 'Bu cihaza kaydedilemedi. Biraz yer açıp tekrar dene.'); return render(); }
  if (fresh) await setDraft(fresh, null);
  close();
  toast(wasDemo ? L('Saved. Sample data is now off.', 'Kaydedildi. Örnek veri kapatıldı.') : L('Saved', 'Kaydedildi'));
}

export const actions = {
  close: () => { const kept = form === 'session' && !editing && drafts()[draft.kind]; close(); if (kept) toast(L('Kept as a draft. Find it on Today.', 'Taslak olarak saklandı. Bugün ekranında.')); },
  pick: b => {
    const n = Number(b.dataset.v), v = Number.isNaN(n) ? b.dataset.v : n, keys = b.dataset.path.split('.'), last = keys.pop();
    keys.reduce((o, k) => o[k], draft)[last] = v;
    if (b.dataset.path === 'place') { draft.scale = v === 'rope' ? 'french' : store.prefs().boulder; draft.climbs = [{ g: startGrade(draft.scale) }]; }
    render(); keep(); dlg.querySelector(`[data-path="${b.dataset.path}"][data-v="${b.dataset.v}"]`)?.focus();
  },
  'ex-del': b => { draft.exercises.splice(b.dataset.i, 1); render(); keep(); },
  'set-add': b => { const s = draft.exercises[b.dataset.i].sets; s.push({ ...(s[s.length - 1] || {}) }); render(); keep(); },
  'set-del': b => { draft.exercises[b.dataset.i].sets.splice(b.dataset.j, 1); render(); keep(); },
  'climb-add': () => { const g = GRADES[draft.scale], l = draft.climbs[draft.climbs.length - 1]; draft.climbs.push({ g: l ? g[Math.min(g.length - 1, g.indexOf(l.g) + 1)] : startGrade(draft.scale) }); render(); keep(); },
  'climb-del': b => { draft.climbs.splice(b.dataset.i, 1); render(); keep(); },
  repeat: b => { draft.exercises = structuredClone(store.get(b.dataset.id).exercises); render(); keep(); },
  muscle: b => { const m = draft._new.main, i = m.indexOf(b.dataset.v); i < 0 ? m.push(b.dataset.v) : m.splice(i, 1); render(); },
  'new-save': async () => {
    const x = draft._new; if (!x.name?.trim()) { error = L('Give the exercise a name.', 'Harekete bir ad ver.'); return render(); }
    const id = uid('ex'), was = draft; error = '';
    await store.put({ id, type: 'exercise', name: x.name.trim(), mode: x.mode, main: x.main, group: FAMILIES.includes(draft.kind) ? draft.kind : 'gym' });
    draft = was; delete draft._new; draft.exercises.push({ ex: id, sets: [{}] }); render(); keep();
  },
  delete: async () => { const id = draft.id; close(); const old = await store.remove(id); if (old) toast(L('Deleted', 'Silindi'), L('Undo', 'Geri al'), () => store.put(old)); else toast(L('Sample data cannot be deleted one by one.', 'Örnek veriler tek tek silinemez.')); },
};
export const changes = {
  'ex-add': el => {
    if (el.value === '+new') draft._new = { name: '', mode: 'w', main: [] };
    else if (el.value) { const last = lastOf(el.value); draft.exercises.push({ ex: el.value, sets: last ? structuredClone(last.sets) : [{}] }); }
    render(); keep();
  },
};
