// The screens. Each function returns html for one address (#/today, #/training/year, ...).
import * as store from './store.js';
import * as st from './stats.js';
import * as sync from './sync.js';
import { L, html, raw, today, toDate, addDays, diffDays, lastDays, weekStart, fmtDate, fmtDay, monthName, num, fmtMin, clock, sum, avg, clamp, groupBy, getLang } from './util.js';
import { FAMILIES, famName, famColor, family, kindName, KINDS, exName, exercise, exercises, MUSCLES, muscleName, GRADES } from './library.js';
import { ring, columns, ranges, lineChart, rows, legend, table, spark, bodyMap, niceMax } from './charts.js';
import { setText, goalKinds, drafts } from './forms.js';

const cap = s => s.charAt(0).toLocaleUpperCase(getLang() === 'tr' ? 'tr' : 'en') + s.slice(1);
const head = (a, b, extra) => html`<div class="headline"><h1>${a}${b ? html` <span>${b}</span>` : ''}</h1>${extra || ''}</div>`;
const block = (title, body, side) => html`<section class="block"><header><h2>${title}</h2>${side || ''}</header>${body}</section>`;
const add = (what, text) => html`<button class="btn" data-act="add" data-what="${what}">${text}</button>`;
const empty = (title, text, btn) => html`<div class="empty"><h2>${title}</h2><p>${text}</p>${btn}</div>`;
const tabs = (base, cur, list) => html`<nav class="tabs" aria-label="${L('Sections', 'Bölümler')}">${list.map(([k, t]) => html`<a href="#/${base}/${k}" ${k === cur ? raw('aria-current="page"') : ''}>${t}</a>`)}</nav>`;
const seg = (key, cur, opts) => html`<div class="seg small" role="group">${opts.map(([v, t]) => html`<button data-act="ui" data-k="${key}" data-v="${v}" aria-pressed="${String(String(cur) === String(v))}">${t}</button>`)}</div>`;
const stat = (label, value, extra) => html`<div class="stat"><span>${label}</span><b>${value}</b>${extra || ''}</div>`;

/** One line describing a workout. */
export function summary(s) {
  if (s.km) return `${num(s.km, 2)} km · ${s.sec ? clock(s.sec) : fmtMin(s.min)}`;
  if (s.exercises?.length) return `${s.exercises.slice(0, 3).map(e => exName(e.ex)).join(', ')}${s.exercises.length > 3 ? ` +${s.exercises.length - 3}` : ''} · ${fmtMin(s.min)}`;
  if (s.climbs?.length) { const n = sum(s.climbs.map(c => c.sends || 0)); return `${n} ${L(n === 1 ? 'send' : 'sends', 'çıkış')} · ${fmtMin(s.min)}`; }
  return fmtMin(s.min || 0);
}
const item = (href, act, color, title, sub, right) => html`<li><${raw(href ? `a href="${href}"` : 'button')} ${act || ''}><i style="background:${color}"></i><span><b>${title}</b><small>${sub}</small></span><em>${right}</em></${raw(href ? 'a' : 'button')}></li>`;
const editAct = id => raw(`data-act="edit" data-id="${String(id).replace(/[^\w.-]/g, '')}"`);
const sessionItem = s => item(`#/session/${encodeURIComponent(s.id)}`, '', famColor(family(s.kind)), s.title || kindName(s.kind), summary(s), fmtDay(s.date));
const listOf = (items, n = 8, key) => html`<ul class="list">${items.slice(0, n)}</ul>${items.length > n ? html`<button class="link more" data-act="ui" data-k="${key}" data-v="${n + 20}">${L('Show more', 'Daha fazla göster')}</button>` : ''}`;

// ==================== TODAY ====================
export function todayView() {
  const { series, now, usual } = st.recoveryNow(), p = store.prefs(), w = st.week();
  const draft = drafts(), sleep = store.get('sleep-' + today()), check = store.get('check-' + today());
  if (store.isEmpty() && !store.isDemo()) return html`${head(L('Welcome.', 'Hoş geldin.'), L('Log your first day.', 'İlk gününü kaydet.'))}
    <div class="welcome">${ring({ ticks: lastDays(90).map((d, i) => ({ h: 0.12 + 0.1 * Math.abs(Math.sin(i * 1.7)), dim: true, tip: '' })), big: '0', small: L('days logged', 'gün kaydedildi'), label: L('No data yet', 'Henüz veri yok') })}
    <div><p>${L('Start with last night’s sleep, or bring in your Strava history. If you just want to look around, switch on the sample data.', 'Dün geceki uykunla başla ya da Strava geçmişini getir. Sadece gezinmek istersen örnek veriyi aç.')}</p>
    <div class="btns"><button class="btn main" data-act="add" data-what="sleep">${L('Log sleep', 'Uyku gir')}</button><a class="btn" href="#/settings">${L('Import Strava', 'Strava aktar')}</a><button class="btn ghost" data-act="demo-on">${L('Show sample data', 'Örnek veriyi göster')}</button></div></div></div>${draftNote(draft)}`;

  const known = series.filter(d => d.score != null).length;
  const part = k => now.parts.find(x => x[2] === k)?.[1];
  const last7 = lastDays(7), sl = lastDays(14).map(d => store.get('sleep-' + d)?.min).filter(Boolean);
  const ses = st.sessions(), loads = lastDays(14).map(d => sum(ses.filter(s => s.date === d).map(st.load)));
  const weekLoad = sum(loads.slice(-7)), prevLoad = sum(loads.slice(0, 7));
  const h1 = now.score != null ? L(`Recovery is ${now.score}.`, `Toparlanma ${now.score}.`) : cap(fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'long' })) + '.';
  const h2 = now.score != null ? (usual != null ? L(`Your usual is ${usual}.`, `Genelde ${usual}.`) : '') : L('Log last night’s sleep to see your recovery.', 'Toparlanmanı görmek için dün geceki uykunu gir.');
  const ticks = [...series].reverse().map((d, i) => ({ h: d.score == null ? 0 : clamp((d.score - 20) / 80, 0.04, 1), on: i === 0 && d.score != null, now: i === 0, dim: d.score == null, tip: `${d.score ?? L('No data', 'Veri yok')}\n${fmtDay(d.date)}` }));
  return html`${draftNote(draft)}
  <div class="stage">
    <div class="left">${head(h1, h2)}
      <div class="stats">
        ${sleep ? html`<button class="plain" data-act="add" data-what="sleep">${stat(L('Sleep last night', 'Dün gece uyku'), fmtMin(sleep.min), spark(sl))}</button>` : html`<div class="stat"><span>${L('Sleep last night', 'Dün gece uyku')}</span>${add('sleep', L('Log sleep', 'Uyku gir'))}</div>`}
        ${check ? html`<button class="plain" data-act="add" data-what="check">${stat(L('Energy', 'Enerji'), `${check.energy} / 5`, html`<small>${L('Soreness', 'Ağrı')} ${check.sore} / 5</small>`)}</button>` : html`<div class="stat"><span>${L('Energy and soreness', 'Enerji ve kas ağrısı')}</span>${add('check', L('Check in', 'Durum gir'))}</div>`}
        ${stat(L('Training load, 7 days', 'Antrenman yükü, 7 gün'), num(weekLoad, 0), html`${spark(loads)}<small>${L('7 days before:', 'Önceki 7 gün:')} ${num(prevLoad, 0)}</small>`)}
      </div></div>
    ${ring({ ticks, big: now.score ?? '–', small: L('recovery estimate', 'toparlanma tahmini'), label: L(`Recovery of the last 90 days. Today: ${now.score ?? 'no data'}.`, `Son 90 günün toparlanması. Bugün: ${now.score ?? 'veri yok'}.`) })}
    <div class="right"><h2>${L('This week', 'Bu hafta')}</h2>
      ${meter(L('Workouts', 'Antrenman'), w.sessions, p.sessions, x => num(x, 0))}
      ${meter(L('Study', 'Çalışma'), w.study / 60, p.studyH, x => `${num(x)} ${L('h', 'sa')}`)}
      ${meter(L('Average sleep', 'Ortalama uyku'), (w.sleep || 0) / 60, p.sleepH, x => `${num(x)} ${L('h', 'sa')}`)}
      ${nextGoal()}
      <details class="how"><summary>${L('How is recovery calculated?', 'Toparlanma nasıl hesaplanıyor?')}</summary><p>${L('It is a simple estimate from your own entries, not a medical value: 50% sleep, 30% training load (last 7 days against your 4-week average) and 20% how you feel. Missing parts are left out.', 'Kendi girdilerinden basit bir tahmindir, tıbbi bir değer değildir: %50 uyku, %30 antrenman yükü (son 7 gün, 4 haftalık ortalamana göre) ve %20 nasıl hissettiğin. Eksik olanlar hesaba katılmaz.')}</p>
      ${now.score != null ? html`<p>${L('Today:', 'Bugün:')} ${[['sleep', L('sleep', 'uyku')], ['load', L('load', 'yük')], ['feel', L('feeling', 'his')]].filter(([k]) => part(k) != null).map(([k, t]) => `${t} ${Math.round(part(k))}`).join(', ')}</p>` : ''}</details>
    </div>
  </div>
  ${known > 1 ? table([L('Date', 'Tarih'), L('Recovery', 'Toparlanma')], [...series].reverse().filter(d => d.score != null).slice(0, 30).map(d => [fmtDay(d.date), d.score])) : ''}
  <div class="grid2">
    ${block(L('Habits', 'Alışkanlıklar'), habitGrid(last7), html`<a class="link" href="#/life/habits">${L('Edit', 'Düzenle')}</a>`)}
    ${block(L('Study timer', 'Çalışma sayacı'), timerCard())}
  </div>
  ${ses.length ? block(L('Latest workouts', 'Son antrenmanlar'), listOf(ses.slice(0, 5).map(sessionItem), 5)) : ''}`;
}
const draftNote = all => Object.keys(all).map(k => html`<div class="note"><span>${L('Unfinished workout:', 'Yarım kalan antrenman:')} <b>${kindName(k)}</b></span><button class="btn" data-act="add" data-what="${k}">${L('Continue', 'Devam et')}</button><button class="link" data-act="draft-drop" data-k="${k}">${L('Discard', 'Sil')}</button></div>`);
const meter = (name, v, goal, f) => html`<div class="meter"><div><span>${name}</span><b>${f(v)} <small>/ ${f(goal)}</small></b></div><div class="track"><i style="width:${clamp(v / goal, 0, 1) * 100}%"></i></div></div>`;
function nextGoal() {
  const g = store.all('goal').filter(x => x.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0];
  return g ? html`<a class="next" href="#/goals"><b>${diffDays(today(), g.date)}</b><span>${L('days to', 'gün kaldı:')} ${g.title}</span></a>` : '';
}
export function timerCard() {
  const t = store.getLocal('timer');
  if (!t) return html`<div class="timer"><input id="timer-subject" list="tsub" maxlength="60" autocomplete="off" placeholder="${L('Subject', 'Ders / konu')}" aria-label="${L('Subject', 'Ders / konu')}" value="${st.subjects()[0] || ''}"><datalist id="tsub">${st.subjects().map(s => html`<option value="${s}"></option>`)}</datalist><button class="btn main" data-act="timer-start">${L('Start', 'Başlat')}</button></div>`;
  return html`<div class="timer on"><b data-timer>${clock(timerSec(t))}</b><span>${t.subject}</span><div class="btns"><button class="btn" data-act="timer-pause">${t.from ? L('Pause', 'Duraklat') : L('Resume', 'Sürdür')}</button><button class="btn main" data-act="timer-stop">${L('Finish', 'Bitir')}</button><button class="link" data-act="timer-drop">${L('Discard', 'Sil')}</button></div></div>`;
}
export const timerSec = t => (t.done + (t.from ? Date.now() - t.from : 0)) / 1000;
function habitGrid(days, edit) {
  const hs = store.all('habit').sort((a, b) => a.name.localeCompare(b.name));
  if (!hs.length) return html`<p class="muted">${L('No habits yet. Add things you want to do every day.', 'Henüz alışkanlık yok. Her gün yapmak istediklerini ekle.')}</p>${edit ? '' : html`<a class="btn" href="#/life/habits">${L('Add a habit', 'Alışkanlık ekle')}</a>`}`;
  return html`<div class="habits"><div class="hrow hd"><span></span>${days.map(d => html`<span>${fmtDate(d, { weekday: 'narrow' })}</span>`)}${edit ? html`<span></span>` : ''}</div>${hs.map(h => html`<div class="hrow"><span>${h.name}</span>${days.map(d => { const on = !!store.get(`hl-${h.id}-${d}`); return html`<button data-act="habit" data-id="${h.id}" data-date="${d}" aria-pressed="${String(on)}" aria-label="${h.name}, ${fmtDay(d)}"><i></i></button>`; })}${edit ? html`<button class="x" data-act="habit-del" data-id="${h.id}" aria-label="${L('Delete habit', 'Alışkanlığı sil')} ${h.name}">×</button>` : ''}</div>`)}</div>`;
}

// ==================== TRAINING ====================
const TT = () => [['year', L('Year', 'Yıl')], ['cardio', L('Cardio', 'Kardiyo')], ['strength', L('Strength', 'Kuvvet')], ['climbing', L('Climbing', 'Tırmanış')]];
const yearPick = y => { const ys = st.years(); return ys.length > 1 ? seg('year', y, ys.slice(0, 5).map(x => [x, x])) : ''; };
export function training(sub, ui) {
  const y = Number(ui.year) || Number(today().slice(0, 4));
  const f = { year: yearView, cardio: cardioView, strength: strengthView, climbing: climbView }[sub] || yearView;
  return html`${tabs('training', sub, TT())}${f(y, ui)}`;
}
function yearView(y, ui) {
  const d = st.year(y);
  if (!d.list.length && st.years().length < 2) return empty(L('No workouts yet', 'Henüz antrenman yok'), L('Log a workout or import your Strava history.', 'Bir antrenman gir ya da Strava geçmişini aktar.'), html`<div class="btns"><button class="btn main" data-act="menu">${L('Log a workout', 'Antrenman gir')}</button><a class="btn" href="#/settings">${L('Import Strava', 'Strava aktar')}</a></div>`);
  const max = Math.max(60, ...d.days.map(x => x.min)), used = FAMILIES.filter(f => d.totals[f]);
  const ticks = d.days.map(x => ({ h: x.min ? 0.14 + 0.86 * Math.sqrt(x.min / max) : 0, on: x.items.length > 0, dim: x.date > today(), tip: x.items.length ? `${fmtMin(x.min)}\n${fmtDate(x.date)}: ${x.items.map(s => kindName(s.kind)).join(', ')}` : `${L('Rest day', 'Dinlenme')}\n${fmtDate(x.date)}` }));
  const months = Array.from({ length: 12 }, (_, i) => monthName(i, 'narrow'));
  return html`<div class="stage">
    <div class="left">${head(L(`You trained on ${d.active} days.`, `${d.active} gün antrenman yaptın.`), `${d.list.length} ${L('workouts', 'antrenman')}.`, yearPick(y))}
      <div class="stats rule">${used.map(f => html`<div class="kv"><span><i style="background:${famColor(f)}"></i>${famName(f)}</span><b>${d.totals[f]}</b></div>`)}<div class="kv"><span>${L('Total time', 'Toplam süre')}</span><b>${num(d.min / 60, 0)} ${L('h', 'sa')}</b></div></div></div>
    ${ring({ ticks, months, big: d.active, small: L(`training days in ${y}`, `antrenman günü, ${y}`), label: L(`${d.active} training days in ${y}`, `${y} yılında ${d.active} antrenman günü`) })}
    <div class="right"><h2>${L('Workouts per month', 'Aylık antrenman')}</h2>
      ${columns({ label: L('Workouts per month', 'Aylık antrenman'), items: d.months.map((m, i) => ({ label: months[i], parts: used.map(f => ({ v: m[f] || 0, c: famColor(f) })), tip: `${sum(Object.values(m))} ${L('workouts', 'antrenman')}\n${monthName(i)}: ${used.filter(f => m[f]).map(f => `${famName(f)} ${m[f]}`).join(', ') || '0'}` })) })}
      ${used.length > 1 ? legend(used.map(f => [famColor(f), famName(f)])) : ''}
      ${table([L('Month', 'Ay'), ...used.map(famName)], d.months.map((m, i) => [monthName(i), ...used.map(f => m[f] || 0)]))}</div></div>
    ${block(L('All workouts', 'Tüm antrenmanlar'), d.list.length ? listOf(d.list.map(sessionItem), Number(ui.more) || 8, 'more') : html`<p class="muted">${L('None in this year.', 'Bu yıl yok.')}</p>`)}`;
}
const pace = (sec, km, kind) => (kind === 'ride' ? `${num(km / sec * 3600)} km/h` : kind === 'swim' ? `${clock(sec / km / 10)} /100 m` : `${clock(sec / km)} /km`);
export function splitBlock(s) {
  if (!s.splits || s.splits.length < 2) return '';
  const v = s.splits.map(x => s.step * 3600 / x), lo = Math.min(...v), hi = Math.max(...v), top3 = [...s.splits].sort((a, b) => a - b)[Math.min(2, s.splits.length - 1)];
  const few = s.splits.length <= 24;
  // Heights exaggerate the differences on purpose; the exact time stands above or below each bar.
  return html`<div class="splits${few ? '' : ' many'}" role="img" aria-label="${L('Time per split', 'Bölüm süreleri')}">${s.splits.map((x, i) => html`<div data-tip="${pace(x, s.step, s.kind)}\n${L('Kilometre', 'Kilometre')} ${(i + 1) * s.step}">${few ? html`<em>${pace(x, s.step, s.kind).split(' ')[0]}</em>` : ''}<i class="${x <= top3 ? 'hot' : ''}" style="height:${28 + (hi > lo ? (v[i] - lo) / (hi - lo) : 0.5) * 92}px"></i><span>${few || (i + 1) % 5 === 0 ? (i + 1) * s.step : ''}</span></div>`)}</div>
    <p class="muted small">${L('Taller is faster. The three fastest splits are red.', 'Uzun çubuk daha hızlı. En hızlı üç bölüm kırmızı.')}</p>
    ${table(['km', L('Pace', 'Tempo')], s.splits.map((x, i) => [(i + 1) * s.step, pace(x, s.step, s.kind)]))}`;
}
const splitWord = s => { const n = s.splits?.length || 0; if (n < 4) return ''; const h = Math.floor(n / 2), a = avg(s.splits.slice(0, h)), b = avg(s.splits.slice(-h)); return b < a * 0.99 ? L('The second half was faster.', 'İkinci yarı daha hızlıydı.') : b > a * 1.01 ? L('The first half was faster.', 'İlk yarı daha hızlıydı.') : L('An even pace throughout.', 'Baştan sona dengeli tempo.'); };
const cardioStats = s => html`<div class="stats row">${s.sec ? stat(L('Time', 'Süre'), clock(s.sec)) : ''}${s.sec && s.km ? stat(s.kind === 'ride' ? L('Speed', 'Hız') : L('Pace', 'Tempo'), pace(s.sec, s.km, s.kind)) : ''}${s.up ? stat(L('Climb', 'Tırmanış'), `${num(s.up, 0)} m`) : ''}${s.hr ? stat(L('Heart rate', 'Nabız'), `${s.hr}`) : ''}</div>`;
function cardioView(y, ui) {
  const all = st.cardio();
  if (!all.length) return empty(L('No cardio yet', 'Henüz kardiyo yok'), L('Import your Strava export, or log a run by hand.', 'Strava dışa aktarımını yükle ya da bir koşuyu elle gir.'), html`<div class="btns"><a class="btn main" href="#/settings">${L('Import Strava', 'Strava aktar')}</a>${add('run', L('Log a run', 'Koşu gir'))}</div>`);
  const kinds = KINDS.filter(k => all.some(s => s.kind === k)), kind = kinds.includes(ui.kind) ? ui.kind : (groupBy(all, s => s.kind).run ? 'run' : all[0].kind);
  const list = all.filter(s => s.kind === kind), s = list[0], wk = st.weeklyKm(kind), best = st.bests();
  return html`${kinds.length > 1 ? seg('kind', kind, kinds.map(k => [k, kindName(k)])) : ''}
    <a class="run" href="#/session/${encodeURIComponent(s.id)}"><p class="huge">${num(s.km || 0, 2)}<span>km</span></p>${head(cap(fmtDay(s.date)) + '.', splitWord(s))}</a>
    ${splitBlock(s)}${cardioStats(s)}
    <div class="grid2">
    ${block(L('Kilometres per week', 'Haftalık kilometre'), html`${columns({ label: L('Kilometres per week', 'Haftalık kilometre'), items: wk.map((w, i) => ({ label: i % 3 === 2 ? fmtDate(w.date) : '', parts: [{ v: w.km, c: i === wk.length - 1 ? 'var(--accent)' : 'var(--ink)' }], tip: `${num(w.km)} km\n${L('Week of', 'Hafta:')} ${fmtDate(w.date)}` })) })}${table([L('Week of', 'Hafta'), 'km'], [...wk].reverse().map(w => [fmtDate(w.date), num(w.km)]))}`)}
    ${kind === 'run' ? block(L('Best efforts', 'En iyi dereceler'), Object.keys(best).length ? html`<div class="stats rule">${st.BEST_KM.filter(k => best[k]).map(k => html`<a class="kv" href="#/session/${encodeURIComponent(best[k].s.id)}"><span>${{ 21.0975: L('Half marathon', 'Yarı maraton'), 42.195: L('Marathon', 'Maraton') }[k] || k + ' km'} <small>${fmtDay(best[k].s.date)}</small></span><b>${clock(best[k].sec)}</b></a>`)}</div>` : html`<p class="muted">${L('Shown when an imported run has GPS data.', 'GPS verisi olan bir koşu aktarılınca görünür.')}</p>`) : ''}</div>
    ${block(cap(L('Recent', 'Son kayıtlar')), listOf(list.map(sessionItem), Number(ui.more) || 8, 'more'))}`;
}
function strengthView(y, ui) {
  const used = st.usedExercises();
  if (!used.length) return empty(L('No strength workouts yet', 'Henüz kuvvet antrenmanı yok'), L('Log your sets and this page shows how each exercise improves and which muscles you trained.', 'Setlerini gir; bu sayfa her hareketteki gelişimini ve çalışan kasları gösterir.'), html`<div class="btns">${add('gym', L('Log gym', 'Salon gir'))}${add('cali', L('Log calisthenics', 'Kalistenik gir'))}</div>`);
  const g = st.topGain(y), unit = m => (m === 'w' ? 'kg' : m === 's' ? L('s', 'sn') : L('reps', 'tekrar')), gm = g && exercise(g.id).mode;
  const sets = st.muscleSets(7), rank = MUSCLES.filter(m => sets[m]).sort((a, b) => sets[b] - sets[a]);
  const id = used.includes(ui.ex) ? ui.ex : used[0], x = exercise(id), pr = st.progress(id, `${y}-01-01`, `${y}-12-31`);
  const val = v => `${num(v, 2)} ${unit(x.mode)}`;
  return html`<div class="stage">
    <div class="left">${g ? head(L(`${exName(g.id)} is up ${num(g.gain, 2)} ${unit(gm)}`, `${exName(g.id)} ${num(g.gain, 2)} ${unit(gm)} arttı`), L(`since ${monthName(toDate(g.since).getMonth())}.`, `${monthName(toDate(g.since).getMonth())} ayından beri.`), yearPick(y)) : head(L('Strength', 'Kuvvet'), L('Log an exercise twice to see progress.', 'Gelişimi görmek için bir hareketi iki kez gir.'), yearPick(y))}
      <div class="stats rule">${used.slice(0, 5).map(e => { const p = st.progress(e, `${y}-01-01`, `${y}-12-31`); return p.length ? html`<button class="kv ${e === id ? 'cur' : ''}" data-act="ui" data-k="ex" data-v="${e}"><span>${exName(e)}</span>${spark(p.slice(-12).map(q => q.v))}<b>${num(p[p.length - 1].v, 2)} <small>${unit(exercise(e).mode)}</small></b></button>` : ''; })}</div></div>
    <div class="bodybox">${bodyMap(sets, m => `${num(sets[m] || 0)} ${L('sets', 'set')}\n${muscleName(m)}`, L('Muscles trained in the last 7 days', 'Son 7 günde çalışan kaslar'))}
      ${legend([['var(--m1)', L('Under 5 sets', '5 setten az')], ['var(--m2)', '5–9'], ['var(--m3)', L('10 or more', '10 ve üzeri')]])}</div>
    <div class="right"><h2>${L('Sets per muscle, last 7 days', 'Kas başına set, son 7 gün')}</h2>${rank.length ? rows(rank.map(m => ({ name: muscleName(m), v: sets[m], text: num(sets[m]) }))) : html`<p class="muted">${L('No strength workouts in the last 7 days.', 'Son 7 günde kuvvet antrenmanı yok.')}</p>`}<p class="muted small">${L('Helping muscles count as half a set.', 'Yardımcı kaslar yarım set sayılır.')}</p></div></div>
  ${block(L('Progress', 'Gelişim'), html`<label class="pick"><span>${L('Exercise', 'Hareket')}</span><select data-act-change="ui" data-k="ex">${used.map(e => html`<option value="${e}" ${e === id ? raw('selected') : ''}>${exName(e)}</option>`)}</select></label>
    ${pr.length > 1 ? html`${lineChart({ label: `${exName(id)} ${y}`, fmt: v => num(v, 1), left: fmtDate(pr[0].date), right: fmtDate(pr[pr.length - 1].date), pts: pr.map(q => ({ x: diffDays(pr[0].date, q.date) / Math.max(1, diffDays(pr[0].date, pr[pr.length - 1].date)), v: q.v, tip: `${val(q.v)}\n${fmtDate(q.date)} (${setText(x.mode, q.set)})` })) })}<p class="muted small">${L('Best set of each workout, in', 'Her antrenmanın en iyi seti, birim:')} ${unit(x.mode)}</p>${table([L('Date', 'Tarih'), L('Best set', 'En iyi set')], [...pr].reverse().map(q => [fmtDate(q.date), setText(x.mode, q.set)]))}` : html`<p class="muted">${pr.length ? `${fmtDate(pr[0].date)}: ${setText(x.mode, pr[0].set)}. ` : ''}${L('The chart appears after the second workout.', 'Grafik ikinci antrenmandan sonra görünür.')}</p>`}`)}
  ${block(L('Strength workouts', 'Kuvvet antrenmanları'), listOf(st.sessions().filter(s => s.exercises).map(sessionItem), Number(ui.more) || 6, 'more'), html`<div class="btns">${add('gym', L('Gym', 'Salon'))}${add('cali', L('Calisthenics', 'Kalistenik'))}</div>`)}`;
}
function climbView(y, ui) {
  const c = st.climbing(y), scales = Object.keys(c.scales).filter(k => GRADES[k]);
  const name = { font: L('Boulder (Font)', 'Boulder (Font)'), v: L('Boulder (V scale)', 'Boulder (V skalası)'), french: L('Rope (French)', 'İpli (Fransız)') };
  if (!c.list.length && st.years().length < 2) return empty(L('No climbing yet', 'Henüz tırmanış yok'), L('Log a session with the grades you sent and tried.', 'Çıktığın ve denediğin derecelerle bir seans gir.'), add('climb', L('Log climbing', 'Tırmanış gir')));
  const scale = scales.includes(ui.scale) ? ui.scale : scales[0], d = c.scales[scale];
  if (!d) return html`${head(L('Climbing', 'Tırmanış'), L(`Nothing in ${y}.`, `${y} yılında kayıt yok.`), yearPick(y))}${add('climb', L('Log climbing', 'Tırmanış gir'))}`;
  const used = GRADES[scale].filter(g => d.sends[g] || d.tries[g]).reverse(), mx = Math.max(...used.map(g => (d.sends[g] || 0) + (d.tries[g] || 0)));
  return html`<div class="stage two-col"><div class="left">${head(d.hardest ? L(`Hardest send: ${d.hardest.g}.`, `En zor çıkış: ${d.hardest.g}.`) : L('No sends yet.', 'Henüz çıkış yok.'), d.hardest ? cap(fmtDay(d.hardest.date)) + '.' : '', yearPick(y))}
      ${scales.length > 1 ? seg('scale', scale, scales.map(k => [k, name[k]])) : ''}
      <div class="stats rule"><div class="kv"><span>${L('Sessions', 'Seans')}</span><b>${c.list.length}</b></div><div class="kv"><span>${L('Sends', 'Çıkış')}</span><b>${sum(Object.values(d.sends))}</b></div><div class="kv"><span>${L('Time on the wall', 'Duvarda süre')}</span><b>${num(sum(c.list.map(s => s.min || 0)) / 60, 0)} ${L('h', 'sa')}</b></div></div></div>
    <div class="right wide"><h2>${L('Climbs by grade', 'Dereceye göre tırmanış')}, ${name[scale]}</h2>
      <div class="pyr">${used.map(g => html`<div data-tip="${d.sends[g] || 0} ${L('sent', 'çıkıldı')}, ${d.tries[g] || 0} ${L('not sent', 'çıkılamadı')}\n${g}"><span>${g}</span><div><i style="width:${(d.sends[g] || 0) / mx * 100}%"></i><i class="no" style="width:${(d.tries[g] || 0) / mx * 100}%"></i></div><b>${d.sends[g] || 0}</b></div>`)}</div>
      ${legend([['var(--c4)', L('Sent', 'Çıkıldı')], ['var(--soft)', L('Not sent', 'Çıkılamadı')]])}
      ${table([L('Grade', 'Derece'), L('Sent', 'Çıkıldı'), L('Not sent', 'Çıkılamadı')], used.map(g => [g, d.sends[g] || 0, d.tries[g] || 0]))}</div></div>
    ${block(L('Sessions', 'Seanslar'), listOf(c.list.map(sessionItem), Number(ui.more) || 8, 'more'), add('climb', L('Log climbing', 'Tırmanış gir')))}`;
}

// ---------- one workout ----------
export function sessionView(id) {
  const s = st.sessions().find(x => x.id === id) || store.get(id);
  if (!s || s.type !== 'session') return empty(L('This workout no longer exists', 'Bu antrenman artık yok'), '', html`<a class="btn" href="#/training/year">${L('Back to training', 'Antrenmanlara dön')}</a>`);
  const back = { cardio: 'cardio', gym: 'strength', cali: 'strength', climb: 'climbing', other: 'year' }[family(s.kind)];
  return html`<div class="bar"><a class="link" href="#/training/${back}">← ${L('Training', 'Antrenman')}</a><button class="btn" data-act="edit" data-id="${s.id}">${L('Edit', 'Düzenle')}</button></div>
    ${s.km ? html`<p class="huge">${num(s.km, 2)}<span>km</span></p>` : ''}${head(s.title || kindName(s.kind), cap(fmtDay(s.date)) + (s.time ? `, ${s.time}` : '') + '.')}
    ${family(s.kind) === 'cardio' ? html`${splitBlock(s)}${cardioStats(s)}` : html`<div class="stats row">${stat(L('Time', 'Süre'), fmtMin(s.min || 0))}${s.rpe ? stat(L('Effort', 'Zorluk'), `${s.rpe} / 10`) : ''}${s.hr ? stat(L('Heart rate', 'Nabız'), s.hr) : ''}</div>`}
    ${s.exercises?.length ? html`<div class="stats rule wide">${s.exercises.map(e => html`<div class="kv"><span>${exName(e.ex)}</span><b class="sets">${e.sets.map(x => setText(exercise(e.ex).mode, x)).join('  ·  ')}</b></div>`)}</div>` : ''}
    ${s.climbs?.length ? html`<div class="stats rule wide">${s.climbs.map(c => html`<div class="kv"><span>${c.g}</span><b>${c.sends || 0} ${L('sent', 'çıkıldı')}, ${c.fails || 0} ${L('not sent', 'çıkılamadı')}</b></div>`)}</div>` : ''}
    ${s.note ? html`<p class="notes">${s.note}</p>` : ''}`;
}

// ==================== LIFE ====================
const LT = () => [['sleep', L('Sleep', 'Uyku')], ['study', L('Study', 'Çalışma')], ['habits', L('Habits', 'Alışkanlıklar')], ['body', L('Body', 'Vücut')]];
export function life(sub, ui) {
  const n = [14, 30, 90].includes(Number(ui.range)) ? Number(ui.range) : 14;
  const f = { sleep: sleepView, study: studyView, habits: habitsView, body: bodyView }[sub] || sleepView;
  return html`${tabs('life', sub, LT())}${f(n, ui)}`;
}
const rangePick = n => seg('range', n, [14, 30, 90].map(x => [x, `${x} ${L('days', 'gün')}`]));
const every = (n, i) => (n === 14 ? i % 2 === 1 : n === 30 ? i % 7 === 1 : i % 21 === 5);
function sleepView(n, ui) {
  const list = store.all('sleep').sort((a, b) => b.date.localeCompare(a.date)), goal = store.prefs().sleepH;
  if (!list.length) return empty(L('No sleep logged yet', 'Henüz uyku kaydı yok'), L('Enter when you fell asleep and woke up. It takes ten seconds in the morning.', 'Ne zaman uyuyup uyandığını gir. Sabah on saniye sürer.'), add('sleep', L('Log sleep', 'Uyku gir')));
  const days = lastDays(n), recs = days.map(d => store.get('sleep-' + d)), have = recs.filter(Boolean), mean = avg(have.map(r => r.min));
  const m = t => { const [h, x] = t.split(':').map(Number); const v = h * 60 + x; return v < 900 ? v + 1440 : v; };   // 15:00 is the start of a night
  const pts = have.map(r => [m(r.bed), m(r.bed) + r.min]);
  const from = Math.floor(Math.min(1380, ...pts.map(p => p[0])) / 60) * 60, to = Math.ceil(Math.max(1860, ...pts.map(p => p[1])) / 60) * 60;
  const ticks = []; for (let v = Math.ceil(from / 120) * 120; v <= to; v += 120) ticks.push([v, `${String(v / 60 % 24).padStart(2, '0')}:00`]);
  const good = have.filter(r => r.min >= goal * 60).length;
  return html`<div class="split">${head(have.length ? L(`${fmtMin(mean)} a night.`, `Gecede ${fmtMin(mean)}.`) : L('No sleep in this period.', 'Bu dönemde uyku kaydı yok.'), L(`Your goal is ${num(goal)} h.`, `Hedefin ${num(goal)} sa.`), rangePick(n))}
      ${have.length ? html`<div class="stats row">${stat(L('Nights at goal', 'Hedefe ulaşan gece'), `${good} / ${have.length}`)}${stat(L('Usual bedtime', 'Genel uyku saati'), clockOf(avg(pts.map(p => p[0]))))}${stat(L('Usual wake-up', 'Genel uyanma'), clockOf(avg(pts.map(p => p[1]))))}</div>` : ''}</div>
    ${have.length ? html`${ranges({ label: L('Time asleep each night', 'Her gece uyku aralığı'), from, to, ticks, height: 260, items: days.map((d, i) => { const r = recs[i]; return { label: every(n, i) ? fmtDate(d) : '', a: r ? m(r.bed) : null, b: r ? m(r.bed) + r.min : null, on: r && r.min >= goal * 60, tip: r ? `${fmtMin(r.min)}\n${fmtDay(d)}, ${r.bed}–${r.wake}` : `${L('No data', 'Veri yok')}\n${fmtDay(d)}` }; }) })}
    ${legend([['var(--accent)', L('Goal reached', 'Hedefe ulaşıldı')], ['var(--ink)', L('Below goal', 'Hedefin altında')]])}
    ${table([L('Date', 'Tarih'), L('Asleep', 'Uyuma'), L('Awake', 'Uyanma'), L('Duration', 'Süre')], [...have].reverse().map(r => [fmtDay(r.date), r.bed, r.wake, fmtMin(r.min)]))}` : ''}
    ${block(L('Nights', 'Geceler'), listOf(list.map(r => item('', editAct(r.id), r.min >= goal * 60 ? 'var(--accent)' : 'var(--ink)', fmtMin(r.min), `${r.bed}–${r.wake}${r.q ? ` · ${L('quality', 'kalite')} ${r.q}/5` : ''}`, fmtDay(r.date))), Number(ui.more) || 7, 'more'), add('sleep', L('Log sleep', 'Uyku gir')))}`;
}
const clockOf = v => { v = Math.round(v / 5) * 5; return `${String(Math.floor(v / 60) % 24).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };
function studyView(n, ui) {
  const list = store.all('study').sort((a, b) => b.date.localeCompare(a.date)), timer = block(L('Study timer', 'Çalışma sayacı'), timerCard());
  if (!list.length) return html`${empty(L('No study time yet', 'Henüz çalışma kaydı yok'), L('Start the timer when you sit down, or add the minutes afterwards.', 'Masaya oturunca sayacı başlat ya da dakikaları sonradan ekle.'), add('study', L('Add study time', 'Çalışma ekle')))}${timer}`;
  const now = st.week().study, start = weekStart(today()), upTo = addDays(today(), -7);
  const before = sum(list.filter(s => s.date >= addDays(start, -7) && s.date <= upTo).map(s => s.min)), diff = now - before;
  const days = st.studyDays(lastDays(n)), inRange = days.flatMap(d => d.items), by = groupBy(inRange, s => s.subject);
  const subs = Object.keys(by).map(k => ({ name: k, v: sum(by[k].map(s => s.min)) })).sort((a, b) => b.v - a.v);
  const goalDay = store.prefs().studyH / 7;
  return html`<div class="split">${head(L(`${fmtMin(now)} this week.`, `Bu hafta ${fmtMin(now)}.`), before || now ? (Math.abs(diff) < 1 ? L('Same as last week by now.', 'Geçen haftanın aynı günüyle eşit.') : diff > 0 ? L(`${fmtMin(diff)} more than last week by now.`, `Geçen haftanın bu gününden ${fmtMin(diff)} fazla.`) : L(`${fmtMin(-diff)} less than last week by now.`, `Geçen haftanın bu gününden ${fmtMin(-diff)} az.`)) : '', rangePick(n))}${timer}</div>
    <div class="grid2">${block(L('Hours per day', 'Günlük saat'), html`${columns({ label: L('Study hours per day', 'Günlük çalışma saati'), height: 200, fmt: v => num(v), target: goalDay, targetText: `${L('Goal', 'Hedef')} ${num(goalDay)} ${L('h', 'sa')}`, items: days.map((d, i) => ({ label: every(n, i) ? fmtDate(d.date) : '', parts: [{ v: d.min / 60, c: d.date === today() ? 'var(--accent)' : 'var(--ink)' }], tip: `${fmtMin(d.min)}\n${fmtDay(d.date)}${d.items.length ? ': ' + [...new Set(d.items.map(s => s.subject))].join(', ') : ''}` })) })}${table([L('Date', 'Tarih'), L('Time', 'Süre')], [...days].reverse().map(d => [fmtDay(d.date), fmtMin(d.min)]))}`)}
    ${block(L('By subject', 'Derse göre'), subs.length ? rows(subs.slice(0, 8).map(s => ({ ...s, text: fmtMin(s.v) }))) : html`<p class="muted">${L('Nothing in this period.', 'Bu dönemde kayıt yok.')}</p>`)}</div>
    ${block(L('Entries', 'Kayıtlar'), listOf(list.map(s => item('', editAct(s.id), 'var(--ink)', s.subject, fmtMin(s.min) + (s.note ? ` · ${s.note}` : ''), fmtDay(s.date))), Number(ui.more) || 8, 'more'), add('study', L('Add study time', 'Çalışma ekle')))}`;
}
function habitsView() {
  const ideas = [L('Stretching', 'Esneme'), L('Read 20 minutes', '20 dakika oku'), L('Drink 2 L of water', '2 L su iç'), L('Language practice', 'Dil pratiği'), L('No phone in bed', 'Yatakta telefon yok')].filter(i => !store.all('habit').some(h => h.name === i));
  const n = store.all('habit').length, done = store.all('habitlog').filter(h => h.date === today()).length;
  return html`${head(n ? L(`${done} of ${n} done today.`, `Bugün ${n} alışkanlıktan ${done} tamam.`) : L('Habits', 'Alışkanlıklar'), n ? '' : L('Small things, every day.', 'Her gün küçük şeyler.'))}
    ${n ? habitGrid(lastDays(7), true) : ''}<form class="inline" data-submit="habit"><input name="name" maxlength="60" autocomplete="off" placeholder="${L('New habit', 'Yeni alışkanlık')}" aria-label="${L('New habit', 'Yeni alışkanlık')}"><button class="btn main">${L('Add', 'Ekle')}</button></form>
    ${ideas.length ? html`<div class="chips">${ideas.map(i => html`<button data-act="habit-idea" data-v="${i}">+ ${i}</button>`)}</div>` : ''}`;
}
function bodyView(n, ui) {
  const list = store.all('body').sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return empty(L('No body weight yet', 'Henüz ağırlık kaydı yok'), L('Log it once a week, at the same time of day.', 'Haftada bir, günün aynı saatinde gir.'), add('body', L('Log weight', 'Ağırlık gir')));
  const last = list[list.length - 1], pts = list.slice(-60), first = pts[0], d = last.kg - first.kg, days = Math.max(1, diffDays(first.date, last.date));
  return html`${head(`${num(last.kg)} kg.`, pts.length > 1 && Math.abs(d) >= 0.1 ? L(`${num(Math.abs(d))} kg ${d < 0 ? 'less' : 'more'} than on ${fmtDate(first.date, { day: 'numeric', month: 'short', year: 'numeric' })}.`, `${fmtDate(first.date, { day: 'numeric', month: 'short', year: 'numeric' })} tarihine göre ${num(Math.abs(d))} kg ${d < 0 ? 'az' : 'fazla'}.`) : '')}
    ${pts.length > 1 ? html`${lineChart({ label: L('Body weight', 'Vücut ağırlığı'), height: 220, fmt: v => num(v), left: fmtDate(first.date), right: fmtDate(last.date), pts: pts.map(p => ({ x: diffDays(first.date, p.date) / days, v: p.kg, tip: `${num(p.kg)} kg\n${fmtDay(p.date)}` })) })}${table([L('Date', 'Tarih'), 'kg'], [...pts].reverse().map(p => [fmtDay(p.date), num(p.kg)]))}` : ''}
    ${block(L('Entries', 'Kayıtlar'), listOf([...list].reverse().map(r => item('', editAct(r.id), 'var(--ink)', `${num(r.kg)} kg`, '', fmtDay(r.date))), Number(ui.more) || 8, 'more'), add('body', L('Log weight', 'Ağırlık gir')))}`;
}

// ==================== GOALS ====================
export function goals() {
  const all = store.all('goal').sort((a, b) => a.date.localeCompare(b.date)), next = all.filter(g => g.date >= today()), past = all.filter(g => g.date < today()).reverse();
  const btn = add('goal', L('Add a goal', 'Hedef ekle')), kn = Object.fromEntries(goalKinds());
  if (!next.length) return html`${empty(L('No upcoming goals', 'Yaklaşan hedef yok'), L('Add a race, an exam or a climb with its date and watch the countdown.', 'Tarihiyle bir yarış, sınav ya da tırmanış ekle ve geri sayımı izle.'), btn)}${past.length ? block(L('Past goals', 'Geçmiş hedefler'), goalList(past, kn)) : ''}`;
  const main = next.find(g => g.main) || next[0], days = g => diffDays(today(), g.date), full = Math.max(365, days(next[next.length - 1]) + 7), n = 180;
  const ticks = Array.from({ length: n }, (_, i) => { const d = Math.round(i / n * full), date = addDays(today(), d); return { h: d <= days(main) ? 0.5 : 0.12, dim: d > days(main), tip: `${d} ${L('days', 'gün')}\n${fmtDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}` }; });
  const words = [L('One goal.', 'Bir hedef.'), L('Two goals.', 'İki hedef.'), L('Three goals.', 'Üç hedef.'), L('Four goals.', 'Dört hedef.')][next.length - 1] || `${next.length} ${L('goals.', 'hedef.')}`;
  return html`<div class="stage"><div class="left">${head(words, next.length > 1 ? L('One you peak for.', 'Biri asıl hedefin.') : '')}${goalList(next, kn, main)}${btn}</div>
    ${ring({ ticks, big: days(main), small: `${L('days to', 'gün kaldı:')} ${main.title}`, label: L(`${days(main)} days to ${main.title}`, `${main.title} için ${days(main)} gün`), marks: next.map(g => ({ at: days(g) / full, main: g === main, tip: `${days(g)} ${L('days', 'gün')}\n${g.title}` })) })}
    <div class="right"><h2>${L('Your week on average, last 4 weeks', 'Son 4 haftada ortalama haftan')}</h2>${pastWeeks()}</div></div>${past.length ? block(L('Past goals', 'Geçmiş hedefler'), goalList(past, kn)) : ''}`;
}
const goalList = (gs, kn, main) => html`<ul class="list">${gs.map(g => item('', editAct(g.id), g === main ? 'var(--accent)' : 'var(--ink)', g.title, `${kn[g.kind] || ''} · ${fmtDate(g.date, { day: 'numeric', month: 'long', year: 'numeric' })}`, g.date >= today() ? `${diffDays(today(), g.date)} ${L('days', 'gün')}` : ''))}</ul>`;
function pastWeeks() {
  const from = addDays(today(), -27), s = st.sessions().filter(x => x.date >= from && x.date <= today()), study = store.all('study').filter(x => x.date >= from && x.date <= today());
  const fam = FAMILIES.filter(f => s.some(x => family(x.kind) === f)), km = sum(s.filter(x => x.kind === 'run').map(x => x.km || 0));
  if (!s.length && !study.length) return html`<p class="muted">${L('Appears once you have logged something.', 'Bir şeyler kaydedince görünür.')}</p>`;
  return html`<div class="stats rule">${fam.map(f => html`<div class="kv"><span><i style="background:${famColor(f)}"></i>${famName(f)}</span><b>${num(s.filter(x => family(x.kind) === f).length / 4)}</b></div>`)}${km ? html`<div class="kv"><span>${L('Running distance', 'Koşu mesafesi')}</span><b>${num(km / 4)} km</b></div>` : ''}${study.length ? html`<div class="kv"><span>${L('Study', 'Çalışma')}</span><b>${num(sum(study.map(x => x.min)) / 240)} ${L('h', 'sa')}</b></div>` : ''}</div>`;
}

// ==================== SETTINGS ====================
export function settings(ui, canInstall) {
  const p = store.prefs(), y = sync.status(), theme = store.getLocal('theme', 'auto'), mine = exercises().filter(e => e.custom);
  const numField = (k, t) => html`<label class="field"><span>${t}</span><input type="text" inputmode="decimal" value="${num(p[k])}" data-act-change="pref" data-k="${k}" maxlength="5"></label>`;
  return html`${head(L('Settings', 'Ayarlar'))}<div class="cols2">
  ${block(L('Import from Strava', 'Strava’dan aktar'), html`<ol><li>${L('On strava.com open Settings, My Account, and under “Download or Delete Your Account” choose Get Started, then Request Your Archive.', 'strava.com’da Settings, My Account sayfasını aç. “Download or Delete Your Account” altında Get Started’a, ardından Request Your Archive’a bas. (Site Türkçe ise adlar farklı görünebilir.)')}</li><li>${L('Strava e-mails a download link, sometimes after a few hours. Download the ZIP file.', 'Strava birkaç saat içinde e-postayla bir bağlantı gönderir. ZIP dosyasını indir.')}</li><li>${L('Choose that ZIP here. Do not unzip it.', 'O ZIP dosyasını burada seç. Açmana gerek yok.')}</li></ol>
    <label class="btn main file"><input type="file" multiple accept=".zip,.csv,.gpx,.tcx,.fit,.gz" data-act-change="strava">${L('Choose file', 'Dosya seç')}</label><p class="muted small" id="import-status">${L('The file is read on this device only. Activities you already have are skipped. Single GPX, TCX and FIT files work too.', 'Dosya yalnızca bu cihazda okunur. Zaten var olan aktiviteler atlanır. Tek GPX, TCX ve FIT dosyaları da olur.')}</p>`)}
  ${block(L('Sync between devices', 'Cihazlar arası eşitleme'), y.repo ? html`<p><b>${y.repo}</b><br><span class="${y.state === 'error' ? 'bad' : 'muted'}">${y.state === 'busy' ? L('Syncing…', 'Eşitleniyor…') : y.state === 'error' ? y.message : y.at ? `${L('Last synced', 'Son eşitleme')} ${new Intl.DateTimeFormat(getLang(), { dateStyle: 'medium', timeStyle: 'short' }).format(y.at)}` : ''}</span></p><div class="btns"><button class="btn" data-act="sync-now">${L('Sync now', 'Şimdi eşitle')}</button><button class="btn ghost" data-act="sync-off">${L('Disconnect this device', 'Bu cihazın bağlantısını kes')}</button></div>`
    : html`<p class="muted">${L('Keeps your phone, tablet and computer the same, through your own private GitHub repository. The install guide shows how to create the repository and its access key.', 'Kendi gizli GitHub depon üzerinden telefonunu, tabletini ve bilgisayarını aynı tutar. Depo ve erişim anahtarının nasıl oluşturulduğu kurulum rehberinde.')}</p>
    <form data-submit="sync"><label class="field"><span>${L('Private repository', 'Gizli depo')}</span><input name="repo" placeholder="${L('username/tracker-data', 'kullaniciadi/tracker-data')}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="140"></label><label class="field"><span>${L('Access key (token)', 'Erişim anahtarı (token)')}</span><input name="token" type="password" autocomplete="off" maxlength="300"><small>${L('Stored on this device only. Give it access to this one repository.', 'Yalnızca bu cihazda saklanır. Sadece bu depoya erişim ver.')}</small></label><p class="err" role="alert"></p><button class="btn main">${L('Connect', 'Bağlan')}</button></form>`)}
  ${block(L('Weekly targets', 'Haftalık hedefler'), html`${numField('sessions', L('Workouts per week', 'Haftada antrenman'))}${numField('studyH', L('Study hours per week', 'Haftada çalışma saati'))}${numField('sleepH', L('Sleep hours per night', 'Gecede uyku saati'))}<div class="field"><span>${L('Boulder grades', 'Boulder dereceleri')}</span>${segPref('boulder', p.boulder, [['font', 'Font (6A)'], ['v', 'V (V3)']])}</div>`)}
  ${block(L('Look and language', 'Görünüm ve dil'), html`<div class="field"><span>${L('Language', 'Dil')}</span><div class="seg"><button data-act="lang" data-v="en" aria-pressed="${String(getLang() === 'en')}">English</button><button data-act="lang" data-v="tr" aria-pressed="${String(getLang() === 'tr')}">Türkçe</button></div></div>
    <div class="field"><span>${L('Colours', 'Renkler')}</span><div class="seg">${[['auto', L('Like the device', 'Cihaz gibi')], ['light', L('Light', 'Açık')], ['dark', L('Dark', 'Koyu')]].map(([v, t]) => html`<button data-act="theme" data-v="${v}" aria-pressed="${String(theme === v)}">${t}</button>`)}</div></div>${canInstall ? html`<button class="btn main" data-act="install">${L('Install on this device', 'Bu cihaza yükle')}</button>` : ''}`)}
  ${block(L('Backup', 'Yedek'), html`<p class="muted">${L('Saves everything into one file. Your GitHub key is not in it.', 'Her şeyi tek dosyaya kaydeder. GitHub anahtarın içinde olmaz.')}</p><div class="btns"><button class="btn" data-act="backup">${L('Save backup', 'Yedek al')}</button><label class="btn file"><input type="file" accept=".json" data-act-change="restore">${L('Restore backup', 'Yedeği geri yükle')}</label></div>`)}
  ${block(L('Ask Claude', 'Claude’a sor'), html`<p class="muted">${L('Copies your last 28 days as text. Paste it into Claude and ask for advice on your training or schedule.', 'Son 28 gününü metin olarak kopyalar. Claude’a yapıştırıp antrenmanın ya da programın hakkında soru sor.')}</p><button class="btn" data-act="copy-claude">${L('Copy summary', 'Özeti kopyala')}</button>`)}
  ${mine.length ? block(L('My exercises', 'Hareketlerim'), html`<ul class="list plainlist">${mine.map(e => html`<li><span>${e.en}</span><button class="link" data-act="ex-remove" data-id="${e.id}">${L('Delete', 'Sil')}</button></li>`)}</ul>`) : ''}
  ${block(L('Sample data', 'Örnek veri'), html`<p class="muted">${L('Fills the screens with made-up data. It is never saved or synced and never touches your own entries.', 'Ekranları uydurma veriyle doldurur. Kaydedilmez, eşitlenmez ve kendi kayıtlarına dokunmaz.')}</p><button class="btn" data-act="${store.isDemo() ? 'demo-off' : 'demo-on'}">${store.isDemo() ? L('Turn off', 'Kapat') : L('Turn on', 'Aç')}</button>`)}</div>`;
}
const segPref = (k, cur, opts) => html`<div class="seg">${opts.map(([v, t]) => html`<button data-act="pref-set" data-k="${k}" data-v="${v}" aria-pressed="${String(cur === v)}">${t}</button>`)}</div>`;

/** Plain text of the last four weeks, made to be pasted into a chat. */
export function claudeText() {
  const from = addDays(today(), -27), inR = x => x.date >= from && x.date <= today(), out = [], p = store.prefs();
  out.push(L(`My tracker, ${from} to ${today()}. Weekly targets: ${p.sessions} workouts, ${p.studyH} h study, ${p.sleepH} h sleep per night.`, `Takip verilerim, ${from} – ${today()}. Haftalık hedefler: ${p.sessions} antrenman, ${p.studyH} sa çalışma, gecede ${p.sleepH} sa uyku.`), '', L('WORKOUTS', 'ANTRENMANLAR'));
  st.sessions().filter(inR).forEach(s => out.push(`${s.date} ${kindName(s.kind)}: ${s.exercises?.length ? s.exercises.map(e => `${exName(e.ex)} ${e.sets.map(x => setText(exercise(e.ex).mode, x)).join('; ')}`).join(' | ') : s.climbs?.length ? s.climbs.map(c => `${c.g} ${c.sends || 0}/${(c.sends || 0) + (c.fails || 0)}`).join(', ') : s.km ? `${num(s.km, 2)} km` : s.title || ''}${s.min ? ` (${s.min} min)` : ''}${s.rpe ? `, RPE ${s.rpe}` : ''}${s.hr ? `, HR ${s.hr}` : ''}`));
  out.push('', L('SLEEP', 'UYKU')); store.all('sleep').filter(inR).sort((a, b) => b.date.localeCompare(a.date)).forEach(s => out.push(`${s.date} ${s.bed}-${s.wake} ${fmtMin(s.min)}${s.q ? `, ${s.q}/5` : ''}`));
  out.push('', L('STUDY', 'ÇALIŞMA')); Object.entries(groupBy(store.all('study').filter(inR), s => s.subject)).forEach(([k, v]) => out.push(`${k}: ${fmtMin(sum(v.map(s => s.min)))}`));
  const g = store.all('goal').filter(x => x.date >= today()); if (g.length) out.push('', L('GOALS', 'HEDEFLER'), ...g.map(x => `${x.date} ${x.title}`));
  return out.join('\n');
}
