// Small helpers: safe HTML, dates, number formats, language.

let lang = 'en';
export const setLang = l => { lang = l === 'tr' ? 'tr' : 'en'; };
export const getLang = () => lang;
/** Every text in the app is written as L('English', 'Türkçe'). */
export const L = (en, tr) => (lang === 'tr' ? tr : en);

// ---------- safe HTML ----------
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Safe(String(s));
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const part = v => v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(part).join('') : v instanceof Safe ? v.s : esc(v);
/** Template tag: every inserted value is escaped unless it is itself html`` output. */
export const html = (st, ...vals) => new Safe(st.reduce((out, s, i) => out + s + (i < vals.length ? part(vals[i]) : ''), ''));

// ---------- dates (always 'YYYY-MM-DD' in local time) ----------
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const hhmm = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const today = () => iso(new Date());
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const weekStart = s => addDays(s, -((toDate(s).getDay() + 6) % 7));
export const lastDays = (n, end = today()) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(toDate(s)) === s;

const loc = () => (lang === 'tr' ? 'tr-TR' : 'en-GB');
export const fmtDate = (s, o = { day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat(loc(), o).format(toDate(s));
export const fmtDay = s => {
  const n = diffDays(s, today());
  if (n === 0) return L('Today', 'Bugün');
  if (n === 1) return L('Yesterday', 'Dün');
  const o = { weekday: 'short', day: 'numeric', month: 'short' };
  if (s.slice(0, 4) !== today().slice(0, 4)) o.year = 'numeric';
  return fmtDate(s, o);
};
export const monthName = (m, style = 'long') => new Intl.DateTimeFormat(loc(), { month: style }).format(new Date(2024, m, 15));

// ---------- numbers ----------
export const num = (n, d = 1) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d }).format(n);
export const fmtMin = m => {
  m = Math.round(m); const h = Math.floor(m / 60), r = m % 60;
  const H = L('h', 'sa'), M = L('min', 'dk');
  return h && r ? `${h} ${H} ${r} ${M}` : h ? `${h} ${H}` : `${r} ${M}`;
};
export const clock = s => {
  s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? `${h}:${p2(m)}:${p2(x)}` : `${m}:${p2(x)}`;
};
/** Reads "82,5" and "82.5" alike; empty or invalid text gives null. */
export const readNum = v => {
  if (v == null || String(v).trim() === '') return null;
  const n = Number(String(v).trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
export const sum = a => a.reduce((x, y) => x + y, 0);
export const avg = a => (a.length ? sum(a) / a.length : null);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = p => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const groupBy = (a, f) => a.reduce((m, x) => { const k = f(x); (m[k] ||= []).push(x); return m; }, {});
