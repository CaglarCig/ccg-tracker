// Charts, drawn with plain HTML and SVG. data-tip = text shown on hover/tap ("value\nlabel").
import { html, raw, L } from './util.js';

const P = (cx, cy, r, turn) => { const a = (turn - 0.25) * 2 * Math.PI; return [cx + r * Math.cos(a), cy + r * Math.sin(a)].map(x => x.toFixed(2)); };
const line = (turn, r1, r2, cls, extra = '') => { const [a, b] = P(200, 200, r1, turn), [c, d] = P(200, 200, r2, turn); return `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" class="${cls}"${extra}/>`; };
const attr = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** ticks: [{ h: 0..1, on, tip }] clockwise from the top. span = share of the circle they fill. */
export function ring({ ticks, big, small, label, marks = [], span = 1, months = false }) {
  const n = ticks.length, w = Math.min(4, 560 / n * span);
  const body = ticks.map((t, i) => {
    const at = i / n * span, r2 = 106 + 8 + t.h * 66;
    return `<g class="tk${t.now ? ' now' : ''}" data-tip="${attr(t.tip)}">${line(at, 104, 186, 'hit', ` style="stroke-width:${(912 / n * span).toFixed(1)}"`)}${line(at, 106, r2, t.on ? 'on' : t.dim ? 'dim' : 'off', ` style="stroke-width:${w.toFixed(2)}"`)}</g>`;
  }).join('');
  const names = months ? months.map((m, i) => { const [x, y] = P(200, 200, 93, (i + 0.5) / 12); return `<text x="${x}" y="${y}" class="mon">${attr(m)}</text>`; }).join('') : '';
  const pins = marks.map(m => { const [x, y] = P(200, 200, 189, m.at); return `<g data-tip="${attr(m.tip)}">${line(m.at, 106, 184, m.main ? 'pin main' : 'pin')}<circle cx="${x}" cy="${y}" r="${m.main ? 8 : 6}" class="pin-dot"/></g>`; }).join('');
  return html`<figure class="ring"><svg viewBox="0 0 400 400" role="img" aria-label="${label}">${raw(body + names + pins)}</svg><figcaption><b>${big}</b><span>${small}</span></figcaption></figure>`;
}

export function niceMax(v) {
  if (!(v > 0)) return 1;
  const k = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 3, 4, 5, 6, 8, 10].map(x => x * k).find(x => x >= v * 0.999);
}
const grid = (max, fmt) => [1, 0.5, 0].map(f => html`<i class="gl${f ? '' : ' base'}" style="bottom:${f * 100}%"><b>${fmt(max * f)}</b></i>`);
const refLine = (v, max) => v && v <= max ? html`<i class="ref" style="bottom:${v / max * 100}%"></i>` : '';

/** items: [{ parts: [{ v, c }], tip, label, on }] */
export function columns({ items, fmt = x => x, height = 170, target, targetText, label, min = 0 }) {
  const tot = items.map(i => i.parts.reduce((a, p) => a + p.v, 0));
  const max = niceMax(Math.max(min, target || 0, ...tot));
  return html`<div class="chart" role="img" aria-label="${label}"><div class="plot" style="height:${height}px">${grid(max, fmt)}
    <div class="cols">${items.map((it, i) => html`<div class="col" data-tip="${it.tip}">${it.cap ? html`<em style="bottom:${tot[i] / max * 100}%">${it.cap}</em>` : ''}<div class="stack" style="height:${tot[i] / max * 100}%">${it.parts.filter(p => p.v).map(p => html`<i style="flex:${p.v} 0 0;background:${p.c || 'var(--ink)'}"></i>`)}</div></div>`)}</div>${refLine(target, max)}</div>
    <div class="xs">${items.map(it => html`<span>${it.label || ''}</span>`)}</div>${target ? html`<p class="refkey"><i></i>${targetText}</p>` : ''}</div>`;
}

/** Floating bars on a clock scale. items: [{ a, b, tip, label }] in minutes, null = no data. */
export function ranges({ items, from, to, ticks, height = 220, label }) {
  const y = v => (v - from) / (to - from) * 100;
  return html`<div class="chart" role="img" aria-label="${label}"><div class="plot" style="height:${height}px">${ticks.map(([v, s]) => html`<i class="gl" style="top:${y(v)}%"><b>${s}</b></i>`)}
    <div class="cols">${items.map(it => html`<div class="col" data-tip="${it.tip}">${it.a == null ? '' : html`<div class="stack float" style="top:${y(it.a)}%;height:${y(it.b) - y(it.a)}%"><i class="${it.on ? 'hot' : ''}"></i></div>`}</div>`)}</div></div>
    <div class="xs">${items.map(it => html`<span>${it.label || ''}</span>`)}</div></div>`;
}

/** pts: [{ x: 0..1, v, tip }], one series. */
export function lineChart({ pts, fmt, height = 180, label, left, right }) {
  const vs = pts.map(p => p.v), lo0 = Math.min(...vs), hi0 = Math.max(...vs), pad = (hi0 - lo0) * 0.15 || Math.max(1, hi0 * 0.05);
  const step = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 500].find(s => (hi0 + pad - Math.max(0, lo0 - pad)) / s <= 4) || 1000;
  const lo = Math.max(0, Math.floor((lo0 - pad) / step) * step), hi = Math.ceil((hi0 + pad) / step) * step;
  const y = v => (v - lo) / (hi - lo) * 100, last = pts[pts.length - 1];
  const ticks = []; for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  return html`<div class="chart" role="img" aria-label="${label}"><div class="plot" style="height:${height}px">${ticks.map(v => html`<i class="gl" style="bottom:${y(v)}%"><b>${fmt(v)}</b></i>`)}
    <div class="linebox"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${pts.map(p => `${(p.x * 100).toFixed(2)},${(100 - y(p.v)).toFixed(2)}`).join(' ')}"/></svg>
    ${pts.map((p, i) => { const a = i ? (pts[i - 1].x + p.x) / 2 : 0, b = i < pts.length - 1 ? (p.x + pts[i + 1].x) / 2 : 1; return html`<div class="band" style="left:${a * 100}%;width:${(b - a) * 100}%" data-tip="${p.tip}"><u style="left:${b > a ? (p.x - a) / (b - a) * 100 : 50}%;bottom:${y(p.v)}%"></u></div>`; })}
    <u class="end" style="left:${last.x * 100}%;bottom:${y(last.v)}%"></u></div></div><div class="xs ends"><span>${left}</span><span>${right}</span></div></div>`;
}

/** Horizontal bars with the value at the tip. rows: [{ name, v, text, c }] */
export function rows(list, max = Math.max(...list.map(r => r.v))) {
  return html`<div class="rows">${list.map(r => html`<div class="row"><span>${r.name}</span><div><i style="width:${Math.max(1, r.v / max * 100)}%;background:${r.c || 'var(--ink)'}"></i></div><b>${r.text}</b></div>`)}</div>`;
}
export const legend = items => html`<ul class="legend">${items.map(([c, t]) => html`<li><i style="background:${c}"></i>${t}</li>`)}</ul>`;
export const table = (head, body) => html`<details class="tbl"><summary>${L('Show as table', 'Tablo olarak göster')}</summary><div class="scroll"><table><thead><tr>${head.map(h => html`<th>${h}</th>`)}</tr></thead><tbody>${body.map(r => html`<tr>${r.map(c => html`<td>${c}</td>`)}</tr>`)}</tbody></table></div></details>`;
export function spark(vs) {
  if (vs.length < 2) return '';
  const lo = Math.min(...vs), hi = Math.max(...vs), y = v => 22 - (hi > lo ? (v - lo) / (hi - lo) : 0.5) * 18, x = i => 3 + i / (vs.length - 1) * 88;
  return html`<svg class="spark" viewBox="0 0 96 26" aria-hidden="true"><polyline points="${vs.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/><circle cx="${x(vs.length - 1)}" cy="${y(vs[vs.length - 1])}" r="3.5"/></svg>`;
}

// ---------- body map ----------
const ARM = 'M66 78Q50 80 47 98Q44 122 40 146Q32 172 30 200L28 222Q28 238 34 238Q41 236 40 222Q44 196 52 170Q56 150 58 128Q61 108 64 96Z';
const TORSO = 'M100 60L90 62Q86 73 66 78Q56 84 58 98Q62 130 68 158Q70 178 66 200L64 214L100 224Z';
const LEG = 'M64 208Q56 244 62 280Q66 300 66 312Q58 340 66 372L68 396Q60 408 64 412L82 412Q84 402 80 394Q86 352 84 316Q90 290 94 262Q98 240 100 222Z';
const SH = 'M66 79Q52 81 49 100Q54 106 62 98Q70 92 72 80Z', UP = 'M50 104Q45 120 44 138Q48 146 53 140Q58 124 60 102Q55 108 50 104Z', FO = 'M42 148Q34 170 33 196Q37 202 41 196Q48 176 52 148Q46 152 42 148Z';
const FRONT = { shoulders: [SH], biceps: [UP], forearms: [FO], chest: ['M98 82Q82 78 73 83Q66 94 66 104Q74 116 88 114Q97 112 98 108Z'], abs: ['M98 116L84 119Q81 150 85 180Q90 198 98 204Z', 'M80 118L68 112Q68 134 73 156Q74 176 71 192L81 190Q77 150 80 118Z'], quads: ['M66 216Q60 246 66 284Q70 298 78 298Q88 286 92 258Q95 238 94 224Q80 214 66 216Z'], calves: ['M66 318Q62 340 69 368L74 372Q80 350 79 318Q72 312 66 318Z'] };
const BACK = { traps: ['M98 62L91 65Q86 75 71 80Q82 88 90 104L98 126Z'], shoulders: [SH], triceps: [UP], forearms: [FO], back: ['M69 84Q64 96 66 112Q68 138 78 156L96 164L97 130L88 106Q80 90 69 84Z'], lowerback: ['M97 168L80 160Q76 176 76 186L97 194Z'], glutes: ['M97 198L72 190Q63 206 64 222Q72 236 90 232Q97 228 97 220Z'], hamstrings: ['M66 236Q62 258 67 288Q72 300 80 296Q90 274 93 238Q80 242 66 236Z'], calves: ['M66 316Q60 338 68 362Q76 366 80 358Q84 336 80 314Q72 308 66 316Z'] };
export const level = n => (n <= 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : 3);
export function bodyMap(sets, tip, label) {
  const half = map => `<g class="sil" fill="url(#dots)"><path d="${TORSO}"/><path d="${ARM}"/><path d="${LEG}"/></g>` + Object.entries(map).map(([m, ds]) => `<g class="mu l${level(sets[m] || 0)}" data-tip="${attr(tip(m))}">${ds.map(d => `<path d="${d}"/>`).join('')}</g>`).join('');
  const fig = (map, x) => `<g transform="translate(${x},0)"><ellipse class="head" cx="100" cy="34" rx="16" ry="21"/>${half(map)}<g transform="translate(200,0) scale(-1,1)">${half(map)}</g></g>`;
  return html`<svg class="body" viewBox="20 6 340 414" role="img" aria-label="${label}">${raw(`<defs><pattern id="dots" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="2" cy="2" r="1.05"/></pattern></defs>${fig(FRONT, 0)}${fig(BACK, 180)}`)}</svg>`;
}
