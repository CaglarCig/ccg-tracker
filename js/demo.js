// Sample data, so the screens can be seen before real data exists. Lives in memory only.
import { addDays, L, today, toDate } from './util.js';

export function makeDemo() {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
  const m = new Map(), now = today(); let c = 0;
  const add = r => { const id = r.id || `demo-${c++}`; m.set(id, { ...r, id, updatedAt: 1 }); };
  const N = 400;
  for (let i = N; i >= 0; i--) {
    const date = addDays(now, -i), wd = toDate(date).getDay(), p = 1 - i / N, off = rnd() < 0.18;
    const kg = (a, b) => Math.round((a + (b - a) * p) / 2.5) * 2.5;
    if (!off && (wd === 1 || wd === 4)) {
      const legs = wd === 1;
      add({ type: 'session', src: 'manual', kind: 'gym', title: '', date, time: '18:10', min: Math.round(between(55, 80)), rpe: pick([6, 7, 7, 8]), exercises: (legs
        ? [['squat', kg(80, 102.5), 5], ['rdl', kg(70, 95), 8], ['leg-curl', kg(30, 42.5), 10], ['calf-raise', 60, 12]]
        : [['bench', kg(60, 75), 5], ['row', kg(50, 67.5), 8], ['ohp', kg(35, 45), 6], ['lateral-raise', 10, 12]]
      ).map(([ex, w, r]) => ({ ex, sets: Array.from({ length: 4 }, () => ({ kg: w, reps: r })) })) });
    }
    if (!off && wd === 6) add({ type: 'session', src: 'manual', kind: 'cali', title: '', date, time: '11:00', min: 50, rpe: 7, exercises: [
      { ex: 'pullup', sets: [0, 1, 2].map(k => ({ reps: Math.round(7 + 7 * p) - k })) }, { ex: 'dip', sets: [0, 1, 2].map(k => ({ reps: Math.round(10 + 8 * p) - k })) },
      { ex: 'lsit', sets: [0, 1].map(() => ({ sec: Math.round(10 + 18 * p) })) }] });
    if (!off && (wd === 2 || wd === 0)) {
      const long = wd === 0, km = long ? between(11, 17) : between(5, 9), base = 355 - 30 * p, k = Math.floor(km);
      const splits = Array.from({ length: k }, (_, j) => Math.round(base + between(-7, 7) - (j >= k - 3 ? (j - k + 4) * 9 : 0))), sec = Math.round(splits.reduce((a, b) => a + b) * km / k);
      add({ type: 'session', src: 'strava', kind: 'run', title: long ? L('Long run', 'Uzun koşu') : L('Easy run', 'Rahat koşu'), date, time: '08:20', min: Math.round(sec / 60), sec, km: Math.round(km * 100) / 100,
        up: Math.round(between(30, 140)), hr: Math.round(between(142, 158)), splits, step: 1, bests: { 1: Math.min(...splits), 5: Math.round(splits.slice(-5).reduce((a, b) => a + b)), ...(k >= 10 ? { 10: splits.slice(-10).reduce((a, b) => a + b) } : {}) } });
    }
    if (!off && (wd === 3 || (wd === 5 && rnd() < 0.7))) {
      const top = Math.min(9, 5 + Math.floor(p * 4.4)), g = ['4', '4+', '5', '5+', '6A', '6A+', '6B', '6B+', '6C', '6C+'];
      add({ type: 'session', src: 'manual', kind: 'climb', title: '', date, time: '19:30', min: Math.round(between(75, 120)), rpe: pick([6, 7, 8]), scale: 'font',
        climbs: [-4, -3, -2, -1, 0].map(o => ({ g: g[top + o], sends: Math.max(0, Math.round(between(1, 3) - (o + 4) * 0.45)), fails: Math.round((o + 4) * between(0.4, 1.2)) })) });
    }
    const min = Math.round(between(385, 510)), bedM = Math.round(between(1395, 1480)), w = (bedM + min) % 1440, t = x => `${String(Math.floor(x % 1440 / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
    if (rnd() < 0.94 || i === 0) add({ id: 'sleep-' + date, type: 'sleep', date, bed: t(bedM), wake: t(w), min, q: pick([3, 3, 4, 4, 5]) });
    if (rnd() < 0.85 || i === 0) add({ id: 'check-' + date, type: 'check', date, energy: pick([3, 3, 4, 4, 5]), sore: pick([1, 2, 2, 3]) });
    if (wd !== 6 && rnd() < 0.85) for (let k = 0; k < (rnd() < 0.5 ? 2 : 1); k++) add({ type: 'study', date, min: Math.round(between(8, 28)) * 5, subject: pick([L('Foundation engineering', 'Temel mühendisliği'), L('Foundation engineering', 'Temel mühendisliği'), L('German', 'Almanca'), L('Hydraulics', 'Hidrolik'), L('Thesis', 'Tez')]) });
    if (wd === 1) add({ type: 'body', date, kg: Math.round((76 - 2.6 * p + between(-0.4, 0.4)) * 10) / 10 });
    [['w', 0.8], ['r', 0.55], ['s', 0.65]].forEach(([h, q]) => { if (i < 60 && rnd() < q) add({ id: `hl-demo-h${h}-${date}`, type: 'habitlog', habit: 'demo-h' + h, date }); });
  }
  add({ id: 'demo-hw', type: 'habit', name: L('Drink 2 L of water', '2 L su iç') }); add({ id: 'demo-hr', type: 'habit', name: L('Read 20 minutes', '20 dakika oku') }); add({ id: 'demo-hs', type: 'habit', name: L('Stretching', 'Esneme') });
  add({ type: 'goal', kind: 'exam', title: L('Final exams', 'Final sınavları'), date: addDays(now, 24) });
  add({ type: 'goal', kind: 'race', title: L('City 10K', 'Şehir 10K'), date: addDays(now, 68) });
  add({ type: 'goal', kind: 'race', title: L('Half marathon', 'Yarı maraton'), date: addDays(now, 117), main: true });
  add({ type: 'goal', kind: 'climb', title: L('Outdoor climbing trip', 'Açık hava tırmanışı'), date: addDays(now, 152) });
  return m;
}
