// Reads Strava's export archive (ZIP) or single files (CSV, GPX, TCX, FIT, also .gz).
// Everything happens on the device; no file is uploaded anywhere.
import { iso, hhmm } from './util.js';

const text = new TextDecoder();
const inflate = async (bytes, kind) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(kind))).arrayBuffer());

// ---------- ZIP: only the needed parts are read, so big archives with photos are fine ----------
export async function openZip(blob) {
  const tailStart = Math.max(0, blob.size - 65557);
  const tail = new DataView(await blob.slice(tailStart).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip');
  const count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), offset = tail.getUint32(e + 16, true);
  if (offset === 0xffffffff || count === 0xffff) throw new Error('zip-too-big');
  const buf = await blob.slice(offset, offset + size).arrayBuffer(), v = new DataView(buf);
  const files = new Map();
  for (let p = 0, i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
    const n = v.getUint16(p + 28, true), x = v.getUint16(p + 30, true), c = v.getUint16(p + 32, true);
    files.set(text.decode(new Uint8Array(buf, p + 46, n)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
    p += 46 + n + x + c;
  }
  return {
    names: [...files.keys()],
    async read(name) {
      const f = files.get(name);
      if (!f) return null;
      const h = new DataView(await blob.slice(f.at, f.at + 30).arrayBuffer());
      const start = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      const data = new Uint8Array(await blob.slice(start, start + f.size).arrayBuffer());
      return f.method === 0 ? data : inflate(data, 'deflate-raw');
    },
  };
}

// ---------- CSV ----------
export function parseCsv(s) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const TR = { oca: 0, 'şub': 1, mar: 2, nis: 3, may: 4, haz: 5, tem: 6, 'ağu': 7, eyl: 8, eki: 9, kas: 10, ara: 11 };
/** Strava writes the export dates in UTC, in the language of the account. */
export function parseStravaDate(s) {
  s = s.replace(/[\u202f\u00a0]/g, ' ').trim();
  const t = Date.parse(s + ' UTC');
  if (!Number.isNaN(t)) return new Date(t);
  const m = s.match(/(\d{1,2})\s+(\p{L}{3})\p{L}*\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/u);
  const mon = m && TR[m[2].toLocaleLowerCase('tr')];
  return m && mon !== undefined ? new Date(Date.UTC(+m[3], mon, +m[1], +m[4], +m[5], +(m[6] || 0))) : null;
}
export function kindOf(type) {
  const s = (type || '').toLowerCase();
  if (/swim|yüz/.test(s)) return 'swim';
  if (/run|koşu/.test(s)) return 'run';
  if (/ride|cycl|bik|sürüş|bisiklet/.test(s)) return 'ride';
  if (/walk|hik|yürüyüş/.test(s)) return 'walk';
  if (/weight|crossfit|ağırlık/.test(s)) return 'gym';
  if (/climb|tırman/.test(s)) return 'climb';
  return 'other';
}
// Column positions of Strava's file, used when the header is not in English.
const POS = { id: 0, date: 1, name: 2, type: 3, elapsed: 5, km: 6, file: 12, moving: 16, metres: 17, elev: 20 };
function columns(head) {
  const h = head.map(x => x.replace(/^\ufeff/, '').trim().toLowerCase());
  if (h[0] !== 'activity id') return { ...POS, hr: -1 };
  const at = n => h.indexOf(n), last = n => h.lastIndexOf(n);
  return {
    id: 0, date: at('activity date'), name: at('activity name'), type: at('activity type'), elapsed: at('elapsed time'), km: at('distance'),
    file: at('filename'), moving: at('moving time'), metres: last('distance') > at('distance') ? last('distance') : -1, elev: at('elevation gain'), hr: at('average heart rate'),
  };
}
const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };

// ---------- GPS tracks: points are { t: seconds, d: metres, hr, ele } ----------
const rad = Math.PI / 180;
const metres = (a, b) => {
  const x = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(x)));
};
function parseGpx(s) {
  const pts = []; let d = 0, prev = null;
  for (const m of s.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)) {
    const p = { lat: +(m[1].match(/lat="([^"]+)"/)?.[1]), lon: +(m[1].match(/lon="([^"]+)"/)?.[1]) };
    const t = Date.parse(m[2].match(/<time>([^<]+)</)?.[1]) / 1000;
    if (!t || Number.isNaN(p.lat + p.lon)) continue;
    if (prev) d += metres(prev, p);
    pts.push({ t, d, hr: +(m[2].match(/<(?:\w+:)?hr>(\d+)/)?.[1] || 0), ele: parseFloat(m[2].match(/<ele>([^<]+)</)?.[1]) });
    prev = p;
  }
  return { pts, sport: s.match(/<trk>[\s\S]*?<type>([^<]+)</)?.[1] || '', name: s.match(/<trk>\s*<name>([^<]+)</)?.[1] || '' };
}
function parseTcx(s) {
  const pts = [];
  for (const m of s.matchAll(/<Trackpoint\b[^>]*>([\s\S]*?)<\/Trackpoint>/g)) {
    const t = Date.parse(m[1].match(/<Time>([^<]+)</)?.[1]) / 1000, d = parseFloat(m[1].match(/<DistanceMeters>([^<]+)</)?.[1]);
    if (t && Number.isFinite(d)) pts.push({ t, d, hr: +(m[1].match(/<HeartRateBpm[^>]*>\s*<Value>(\d+)/)?.[1] || 0), ele: parseFloat(m[1].match(/<AltitudeMeters>([^<]+)</)?.[1]) });
  }
  return { pts, sport: s.match(/<Activity\s+Sport="([^"]+)"/)?.[1] || '', name: '' };
}
const FIT_SPORT = { 1: 'run', 2: 'ride', 5: 'swim', 11: 'walk', 17: 'hike', 31: 'climb', 48: 'climb' };
const FIT_EPOCH = 631065600;
export function parseFit(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (text.decode(bytes.subarray(8, 12)) !== '.FIT') throw new Error('fit');
  const pts = [], defs = {}; let p = v.getUint8(0), sport = '', lastTime = 0;
  const end = Math.min(p + v.getUint32(4, true), bytes.length);
  const read = (at, size, le) => {
    if (size === 1) { const x = v.getUint8(at); return x === 0xff ? null : x; }
    if (size === 2) { const x = v.getUint16(at, le); return x === 0xffff ? null : x; }
    if (size === 4) { const x = v.getUint32(at, le); return x === 0xffffffff ? null : x; }
    return null;
  };
  while (p < end) {
    const head = v.getUint8(p++), compressed = head & 0x80, id = compressed ? (head >> 5) & 3 : head & 15;
    if (!compressed && head & 0x40) {
      const le = v.getUint8(p + 1) === 0, global = v.getUint16(p + 2, le), count = v.getUint8(p + 4); p += 5;
      const fields = []; let skip = 0;
      for (let i = 0; i < count; i++, p += 3) fields.push([v.getUint8(p), v.getUint8(p + 1)]);
      if (head & 0x20) { const k = v.getUint8(p++); for (let i = 0; i < k; i++, p += 3) skip += v.getUint8(p + 1); }
      defs[id] = { le, global, fields, skip };
      continue;
    }
    const def = defs[id]; if (!def) throw new Error('fit');
    const f = {};
    for (const [no, size] of def.fields) { if (p + size > end) break; if (def.global === 20 || def.global === 18) f[no] = read(p, size, def.le); p += size; }
    p += def.skip;
    if (f[253]) lastTime = f[253];
    else if (compressed) { const o = head & 31; lastTime += (o - (lastTime & 31) + 32) & 31; f[253] = lastTime; }
    if (def.global === 18 && f[5] != null) sport = FIT_SPORT[f[5]] || 'other';
    if (def.global === 20 && f[253] && f[5] != null) {
      const alt = f[78] ?? f[2];
      pts.push({ t: f[253] + FIT_EPOCH, d: f[5] / 100, hr: f[3] || 0, ele: alt == null ? NaN : alt / 5 - 500 });
    }
  }
  return { pts, sport, name: '' };
}
export async function parseTrack(name, bytes) {
  let low = name.toLowerCase();
  if (low.endsWith('.gz')) { bytes = await inflate(bytes, 'gzip'); low = low.slice(0, -3); }
  if (low.endsWith('.fit')) return parseFit(bytes);
  if (low.endsWith('.gpx')) return parseGpx(text.decode(bytes));
  if (low.endsWith('.tcx')) return parseTcx(text.decode(bytes));
  return null;
}

/** Splits, best efforts, moving time and climb from a list of points. */
export function analyse(points, kind) {
  const maxSpeed = kind === 'ride' ? 30 : 11;          // faster than this is a GPS jump
  const pts = [];
  for (const p of points) {
    const a = pts[pts.length - 1];
    if (!a) { pts.push({ ...p, off: p.d }); continue; }
    if (p.t <= a.t || p.d + 0.01 < a.d) continue;
    const jump = (p.d - a.d) / (p.t - a.t) > maxSpeed ? p.d - a.d : 0;
    pts.push({ ...p, off: a.off + jump });
  }
  if (pts.length < 2) return null;
  let moving = 0, up = 0, low = null; const track = [{ d: 0, t: 0, m: 0 }];
  for (let i = 1; i < pts.length; i++) {
    const a = track[i - 1], d = pts[i].d - pts[i].off, dt = pts[i].t - pts[i - 1].t;
    if (dt < 120 && (d - a.d) / dt > 0.4) moving += dt;
    track.push({ d, t: pts[i].t - pts[0].t, m: moving });
    const e = pts[i].ele;
    if (Number.isFinite(e)) { if (low == null || e < low) low = e; else if (e - low > 2) { up += e - low; low = e; } }
  }
  const total = track[track.length - 1].d, step = kind === 'ride' ? 5 : 1;
  const splits = []; let j = 1, prev = 0;
  for (let k = step * 1000; k <= total && splits.length < 120; k += step * 1000) {
    while (track[j].d < k) j++;
    const a = track[j - 1], b = track[j], m = a.m + (b.m - a.m) * ((k - a.d) / (b.d - a.d || 1));
    splits.push(Math.round(m - prev)); prev = m;
  }
  const bests = {};
  if (kind === 'run') for (const km of [1, 5, 10, 21.0975, 42.195]) {
    const len = km * 1000; if (total < len) break;
    let best = Infinity;
    for (let a = 0, b = 0; b < track.length; b++) while (track[b].d - track[a].d >= len) {
      best = Math.min(best, (track[b].t - track[a].t) * len / (track[b].d - track[a].d)); a++;
    }
    if (best < Infinity) bests[km] = Math.round(best);
  }
  const hrs = pts.map(p => p.hr).filter(Boolean);
  return { km: total / 1000, sec: Math.round(moving), up: Math.round(up), splits, step, bests, hr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b) / hrs.length) : 0, start: pts[0].t };
}

const round2 = x => Math.round(x * 100) / 100;
function toSession(id, name, kind, start, o) {
  return {
    id, type: 'session', src: 'strava', kind, title: name || '', date: iso(start), time: hhmm(start), start: Math.round(start / 1000),
    min: Math.max(1, Math.round(o.sec / 60)), ...(o.km ? { km: round2(o.km), sec: Math.round(o.sec) } : {}),
    ...(o.up ? { up: Math.round(o.up) } : {}), ...(o.hr ? { hr: Math.round(o.hr) } : {}),
    ...(o.splits?.length ? { splits: o.splits, step: o.step } : {}), ...(o.bests && Object.keys(o.bests).length ? { bests: o.bests } : {}),
  };
}
const hasTrack = k => ['run', 'ride', 'walk', 'swim'].includes(k);

/** existing: Map of all stored records, including deleted ones, so nothing is imported twice. */
export async function importFiles(files, existing, onProgress = () => {}) {
  const out = { add: [], skipped: 0, failed: 0 };
  const starts = new Set([...existing.values()].filter(r => r.start).map(r => Math.round(r.start / 120)));
  const known = t => { const k = Math.round(t / 120); return starts.has(k) || starts.has(k - 1) || starts.has(k + 1); };

  const fromCsv = async (bytes, readFile) => {
    const [head, ...rows] = parseCsv(text.decode(bytes));
    if (!head || head.length < 13) throw new Error('csv');
    const c = columns(head), list = rows.filter(r => r.length > 12 && r[c.id]);
    for (let i = 0; i < list.length; i++) {
      const r = list[i], id = 'strava-' + r[c.id].trim();
      if (i % 5 === 0) { onProgress(i, list.length); await new Promise(ok => setTimeout(ok)); }
      const start = parseStravaDate(r[c.date]);
      if (existing.has(id) || (start && known(start / 1000))) { out.skipped++; continue; }
      const kind = kindOf(r[c.type]);
      let tr = null;
      if (r[c.file] && hasTrack(kind)) try {
        const data = await readFile(r[c.file].trim());
        const parsed = data && await parseTrack(r[c.file].trim(), data);
        if (parsed?.pts.length > 1) tr = analyse(parsed.pts, kind);
      } catch { /* the summary from the CSV is still used */ }
      const when = start || (tr && new Date(tr.start * 1000));
      if (!when) { out.failed++; continue; }
      const m = c.metres >= 0 ? n(r[c.metres]) / 1000 : 0;
      out.add.push(toSession(id, r[c.name], kind, when, {
        sec: n(r[c.moving]) || tr?.sec || n(r[c.elapsed]), km: hasTrack(kind) ? m || (kind === 'swim' ? n(r[c.km]) / 1000 : n(r[c.km])) || tr?.km : 0,
        up: n(r[c.elev]) || tr?.up, hr: (c.hr >= 0 && n(r[c.hr])) || tr?.hr, splits: tr?.splits, step: tr?.step, bests: tr?.bests }));
    }
  };

  const loose = new Map([...files].map(f => [f.name.toLowerCase(), f]));
  let csvUsed = false;
  for (const f of files) {
    const low = f.name.toLowerCase();
    if (low.endsWith('.zip')) {
      const zip = await openZip(f), csv = zip.names.find(x => /(^|\/)activities\.csv$/.test(x));
      if (!csv) throw new Error('no-csv');
      const base = csv.slice(0, -'activities.csv'.length);
      await fromCsv(await zip.read(csv), name => zip.read(base + name)); csvUsed = true;
    } else if (low.endsWith('.csv')) {
      await fromCsv(new Uint8Array(await f.arrayBuffer()), async name => { const x = loose.get(name.split('/').pop().toLowerCase()); return x ? new Uint8Array(await x.arrayBuffer()) : null; });
      csvUsed = true;
    }
  }
  if (!csvUsed) for (const f of files) {
    try {
      const parsed = await parseTrack(f.name, new Uint8Array(await f.arrayBuffer()));
      if (!parsed || parsed.pts.length < 2) { out.failed++; continue; }
      const kind = kindOf(parsed.sport), tr = analyse(parsed.pts, kind);
      const id = 'file-' + Math.round(tr.start);
      if (existing.has(id) || known(tr.start)) { out.skipped++; continue; }
      out.add.push(toSession(id, parsed.name || f.name.replace(/\.(gz|fit|gpx|tcx)/gi, ''), kind, new Date(tr.start * 1000), tr));
    } catch { out.failed++; }
  }
  return out;
}
