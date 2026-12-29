// Every number shown in the app is calculated here.
import * as store from './store.js';
import { addDays, avg, clamp, diffDays, groupBy, lastDays, sum, today, weekStart } from './util.js';
import { DEFAULT_RPE, exercise, family, gradeRank } from './library.js';

const byDateDesc = (a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''));

/** All workouts, newest first. A workout logged by hand and also recorded by Strava counts once. */
export function sessions() {
  const list = store.all('session');
  const strava = groupBy(list.filter(s => s.src === 'strava'), s => s.date);
  const hidden = new Set(), extra = new Map();
  for (const m of list) {
    if (m.src === 'strava') continue;
    const fam = family(m.kind);
    const twin = (strava[m.date] || []).find(s => !hidden.has(s.id) && (fam === 'cardio'
      ? s.kind === m.kind && m.km && s.km && Math.abs(s.km - m.km) <= 0.1 * s.km
      : ['gym', 'cali'].includes(m.kind) ? ['gym', 'cali'].includes(s.kind) : s.kind === m.kind));
    if (!twin) continue;
    if (fam === 'cardio') hidden.add(m.id);           // Strava's version has the detail
    else { hidden.add(twin.id); extra.set(m.id, twin); } // your own version has the sets
  }
  return list.filter(s => !hidden.has(s.id))
    .map(s => { const x = extra.get(s.id); return x ? { ...s, hr: s.hr || x.hr, min: s.min || x.min } : s; })
    .sort(byDateDesc);
}
export const load = s => (s.min || 0) * (s.rpe || DEFAULT_RPE[s.kind] || 5);
const between = (list, a, b) => list.filter(x => x.date >= a && x.date <= b);

// ---------- recovery estimate ----------
export function sleepScore(rec, target) {
  const dur = clamp(rec.min / (target * 60), 0, 1) * 100;
  return rec.q ? 0.7 * dur + 0.3 * rec.q * 20 : dur;
}
/** 100 while the last 7 days are not heavier than your 4-week average, falling as they get heavier. */
export function loadScore(ratio) {
  if (ratio <= 1) return 100;
  if (ratio <= 1.5) return 100 - (ratio - 1) * 100;
  return clamp(50 - (ratio - 1.5) * 60, 15, 50);
}
export function recoverySeries(days) {
  const { sleepH } = store.prefs(), list = sessions();
  const daily = {}; list.forEach(s => { daily[s.date] = (daily[s.date] || 0) + load(s); });
  const first = list.length ? list[list.length - 1].date : null;
  const sleep = Object.fromEntries(store.all('sleep').map(r => [r.date, r]));
  const check = Object.fromEntries(store.all('check').map(r => [r.date, r]));
  return days.map(date => {
    const parts = [], s = sleep[date], c = check[date];
    if (s) parts.push([0.5, sleepScore(s, sleepH), 'sleep']);
    if (c) parts.push([0.2, avg([c.energy * 20, 120 - c.sore * 20]), 'feel']);
    if (!parts.length) return { date, score: null, parts };
    if (first && diffDays(first, date) >= 14) {
      let acute = 0, chronic = 0;
      for (let i = 1; i <= 28; i++) { const v = daily[addDays(date, -i)] || 0; chronic += v; if (i <= 7) acute += v; }
      if (chronic) parts.push([0.3, loadScore(acute / (chronic / 4)), 'load']);
    }
    return { date, parts, score: Math.round(sum(parts.map(p => p[0] * p[1])) / sum(parts.map(p => p[0]))) };
  });
}
export function recoveryNow() {
  const series = recoverySeries(lastDays(90)), now = series[series.length - 1];
  const past = series.slice(-31, -1).filter(d => d.score != null).map(d => d.score);
  return { series, now, usual: past.length >= 3 ? Math.round(avg(past)) : null };
}

// ---------- week ----------
export function week(start = weekStart(today())) {
  const end = addDays(start, 6), sleep = between(store.all('sleep'), start, end);
  return {
    sessions: between(sessions(), start, end).length,
    study: sum(between(store.all('study'), start, end).map(s => s.min)),
    sleep: avg(sleep.map(s => s.min)),
  };
}

// ---------- year ----------
export function year(y) {
  const list = sessions().filter(s => s.date.startsWith(y + '-'));
  const byDay = groupBy(list, s => s.date);
  const days = [];
  for (let d = `${y}-01-01`; d <= `${y}-12-31`; d = addDays(d, 1)) {
    const items = byDay[d] || [];
    days.push({ date: d, items, min: sum(items.map(s => s.min || 0)) });
  }
  const months = Array.from({ length: 12 }, (_, m) => {
    const key = `${y}-${String(m + 1).padStart(2, '0')}`, fam = {};
    list.filter(s => s.date.startsWith(key)).forEach(s => { const f = family(s.kind); fam[f] = (fam[f] || 0) + 1; });
    return fam;
  });
  const totals = {};
  list.forEach(s => { const f = family(s.kind); totals[f] = (totals[f] || 0) + 1; });
  return { list, days, months, totals, active: Object.keys(byDay).length, min: sum(list.map(s => s.min || 0)) };
}
export const years = () => {
  const now = Number(today().slice(0, 4)), first = Math.min(now, ...store.all('session').map(s => Number(s.date.slice(0, 4))));
  return Array.from({ length: now - first + 1 }, (_, i) => now - i);
};

// ---------- cardio ----------
export const cardio = () => sessions().filter(s => family(s.kind) === 'cardio');
export function weeklyKm(kind, n = 12) {
  const start = weekStart(today());
  const list = cardio().filter(s => s.kind === kind);
  return Array.from({ length: n }, (_, i) => {
    const a = addDays(start, -7 * (n - 1 - i));
    return { date: a, km: sum(between(list, a, addDays(a, 6)).map(s => s.km || 0)) };
  });
}
export const BEST_KM = [1, 5, 10, 21.0975, 42.195];
export function bests() {
  const out = {};
  for (const s of cardio()) if (s.kind === 'run') for (const [k, sec] of Object.entries(s.bests || {})) {
    if (!out[k] || sec < out[k].sec) out[k] = { sec, s };
  }
  return out;
}

// ---------- strength ----------
export const setValue = (mode, st) => (mode === 'w' ? st.kg : mode === 's' ? st.sec : st.reps) || 0;
/** Best set per workout for one exercise, oldest first. */
export function progress(exId, from = '0000', to = '9999') {
  const { mode } = exercise(exId), out = [];
  for (const s of sessions()) {
    if (s.date < from || s.date > to) continue;
    const sets = (s.exercises || []).filter(e => e.ex === exId).flatMap(e => e.sets);
    const best = sets.reduce((b, x) => (!b || setValue(mode, x) > setValue(mode, b) ? x : b), null);
    if (best && setValue(mode, best)) out.push({ date: s.date, v: setValue(mode, best), set: best });
  }
  return out.reverse();
}
export function usedExercises() {
  const n = {};
  sessions().forEach(s => (s.exercises || []).forEach(e => { n[e.ex] = (n[e.ex] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}
/** The exercise that improved most (in %) in the given year. */
export function topGain(y) {
  let best = null;
  for (const id of usedExercises()) {
    const p = progress(id, `${y}-01-01`, `${y}-12-31`);
    if (p.length < 2) continue;
    const a = p[0], b = p[p.length - 1], pct = (b.v - a.v) / a.v;
    if (b.v > a.v && (!best || pct > best.pct)) best = { id, pct, gain: b.v - a.v, since: a.date };
  }
  return best;
}
/** Sets per muscle in the last n days; helping muscles count half. */
export function muscleSets(n = 7) {
  const from = addDays(today(), -n + 1), out = {};
  sessions().filter(s => s.date >= from && s.date <= today()).forEach(s => (s.exercises || []).forEach(e => {
    const x = exercise(e.ex), k = e.sets.length;
    x.main.forEach(m => { out[m] = (out[m] || 0) + k; });
    x.help.forEach(m => { out[m] = (out[m] || 0) + k / 2; });
  }));
  return out;
}

// ---------- climbing ----------
export function climbing(y) {
  const list = sessions().filter(s => s.kind === 'climb' && s.date.startsWith(y + '-'));
  const out = {};
  for (const s of list) for (const c of s.climbs || []) {
    const g = (out[s.scale] ||= { sends: {}, tries: {}, hardest: null });
    if (c.sends) {
      g.sends[c.g] = (g.sends[c.g] || 0) + c.sends;
      if (!g.hardest || gradeRank(s.scale, c.g) > gradeRank(s.scale, g.hardest.g)) g.hardest = { g: c.g, date: s.date };
    }
    if (c.fails) g.tries[c.g] = (g.tries[c.g] || 0) + c.fails;
  }
  return { list, scales: out };
}

// ---------- study ----------
export function studyDays(days) {
  const by = groupBy(store.all('study'), s => s.date);
  return days.map(d => ({ date: d, items: by[d] || [], min: sum((by[d] || []).map(s => s.min)) }));
}
export const subjects = () => {
  const n = {}; store.all('study').forEach(s => { n[s.subject] = (n[s.subject] || 0) + s.min; });
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
};
