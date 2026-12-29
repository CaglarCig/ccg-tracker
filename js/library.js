// Fixed lists: activity kinds, muscles, exercises, climbing grades.
import { L } from './util.js';
import * as store from './store.js';

// family decides the colour in every chart; the order is fixed.
export const FAMILIES = ['cardio', 'gym', 'cali', 'climb', 'other'];
export const famName = f => ({ cardio: L('Cardio', 'Kardiyo'), gym: L('Gym', 'Salon'), cali: L('Calisthenics', 'Kalistenik'), climb: L('Climbing', 'Tırmanış'), other: L('Other', 'Diğer') }[f]);
export const famColor = f => `var(--c${FAMILIES.indexOf(f) + 1})`;

export const KINDS = ['run', 'ride', 'walk', 'swim', 'gym', 'cali', 'climb', 'other'];
export const kindName = k => ({
  run: L('Run', 'Koşu'), ride: L('Ride', 'Bisiklet'), walk: L('Walk / hike', 'Yürüyüş'), swim: L('Swim', 'Yüzme'),
  gym: L('Gym', 'Salon'), cali: L('Calisthenics', 'Kalistenik'), climb: L('Climbing', 'Tırmanış'), other: L('Other', 'Diğer') }[k] || k);
export const family = k => (['run', 'ride', 'walk', 'swim'].includes(k) ? 'cardio' : FAMILIES.includes(k) ? k : 'other');
// Used for training load when no effort (1-10) was entered.
export const DEFAULT_RPE = { run: 6, ride: 5, walk: 3, swim: 6, gym: 6, cali: 6, climb: 6, other: 4 };

export const MUSCLES = ['chest', 'shoulders', 'back', 'traps', 'biceps', 'triceps', 'forearms', 'abs', 'lowerback', 'glutes', 'quads', 'hamstrings', 'calves'];
export const muscleName = m => ({
  chest: L('Chest', 'Göğüs'), shoulders: L('Shoulders', 'Omuz'), back: L('Back', 'Sırt'), traps: L('Traps', 'Trapez'), biceps: 'Biceps', triceps: 'Triceps',
  forearms: L('Forearms', 'Ön kol'), abs: L('Core', 'Karın'), lowerback: L('Lower back', 'Bel'), glutes: L('Glutes', 'Kalça'), quads: L('Quads', 'Ön bacak'),
  hamstrings: L('Hamstrings', 'Arka bacak'), calves: L('Calves', 'Baldır') }[m] || m);

// mode: w = weight × reps, r = reps, s = seconds held
const E = (id, group, mode, en, tr, main, help = '') => ({ id, group, mode, en, tr, main: main.split(' '), help: help ? help.split(' ') : [] });
const LIST = [
  E('squat', 'gym', 'w', 'Squat', 'Squat', 'quads glutes', 'hamstrings lowerback abs'),
  E('front-squat', 'gym', 'w', 'Front squat', 'Front squat', 'quads', 'glutes abs'),
  E('deadlift', 'gym', 'w', 'Deadlift', 'Deadlift', 'hamstrings glutes lowerback', 'back traps forearms'),
  E('rdl', 'gym', 'w', 'Romanian deadlift', 'Romanian deadlift', 'hamstrings glutes', 'lowerback'),
  E('bench', 'gym', 'w', 'Bench press', 'Bench press', 'chest', 'triceps shoulders'),
  E('incline-bench', 'gym', 'w', 'Incline press', 'Eğimli press', 'chest shoulders', 'triceps'),
  E('db-press', 'gym', 'w', 'Dumbbell press', 'Dambıl press', 'chest', 'triceps shoulders'),
  E('ohp', 'gym', 'w', 'Overhead press', 'Overhead press', 'shoulders', 'triceps abs'),
  E('row', 'gym', 'w', 'Barbell row', 'Barbell row', 'back', 'biceps traps lowerback'),
  E('cable-row', 'gym', 'w', 'Cable row', 'Kablo row', 'back', 'biceps traps'),
  E('lat-pulldown', 'gym', 'w', 'Lat pulldown', 'Lat pulldown', 'back', 'biceps'),
  E('leg-press', 'gym', 'w', 'Leg press', 'Leg press', 'quads glutes', 'hamstrings'),
  E('leg-ext', 'gym', 'w', 'Leg extension', 'Leg extension', 'quads'),
  E('leg-curl', 'gym', 'w', 'Leg curl', 'Leg curl', 'hamstrings'),
  E('lunge', 'gym', 'w', 'Lunge', 'Lunge', 'quads glutes', 'hamstrings'),
  E('hip-thrust', 'gym', 'w', 'Hip thrust', 'Hip thrust', 'glutes', 'hamstrings'),
  E('calf-raise', 'gym', 'w', 'Calf raise', 'Calf raise', 'calves'),
  E('curl', 'gym', 'w', 'Biceps curl', 'Biceps curl', 'biceps', 'forearms'),
  E('triceps-ext', 'gym', 'w', 'Triceps extension', 'Triceps extension', 'triceps'),
  E('lateral-raise', 'gym', 'w', 'Lateral raise', 'Lateral raise', 'shoulders'),
  E('face-pull', 'gym', 'w', 'Face pull', 'Face pull', 'shoulders traps'),
  E('shrug', 'gym', 'w', 'Shrug', 'Shrug', 'traps', 'forearms'),
  E('fly', 'gym', 'w', 'Chest fly', 'Chest fly', 'chest'),
  E('pullup', 'cali', 'r', 'Pull-up', 'Barfiks', 'back', 'biceps forearms'),
  E('chinup', 'cali', 'r', 'Chin-up', 'Ters barfiks', 'back biceps', 'forearms'),
  E('w-pullup', 'cali', 'w', 'Weighted pull-up', 'Ağırlıklı barfiks', 'back', 'biceps forearms'),
  E('muscleup', 'cali', 'r', 'Muscle-up', 'Muscle-up', 'back chest triceps', 'shoulders'),
  E('pushup', 'cali', 'r', 'Push-up', 'Şınav', 'chest', 'triceps shoulders abs'),
  E('pike-pushup', 'cali', 'r', 'Pike push-up', 'Pike şınav', 'shoulders', 'triceps'),
  E('hspu', 'cali', 'r', 'Handstand push-up', 'Amuda şınav', 'shoulders triceps', 'traps abs'),
  E('dip', 'cali', 'r', 'Dip', 'Dip', 'triceps chest', 'shoulders'),
  E('w-dip', 'cali', 'w', 'Weighted dip', 'Ağırlıklı dip', 'triceps chest', 'shoulders'),
  E('inv-row', 'cali', 'r', 'Inverted row', 'Avustralya barfiksi', 'back', 'biceps'),
  E('leg-raise', 'cali', 'r', 'Hanging leg raise', 'Asılı bacak kaldırma', 'abs', 'forearms'),
  E('pistol', 'cali', 'r', 'Pistol squat', 'Tek bacak squat', 'quads glutes', 'abs'),
  E('bw-squat', 'cali', 'r', 'Bodyweight squat', 'Vücut ağırlığı squat', 'quads glutes'),
  E('nordic', 'cali', 'r', 'Nordic curl', 'Nordic curl', 'hamstrings'),
  E('plank', 'cali', 's', 'Plank', 'Plank', 'abs', 'shoulders'),
  E('lsit', 'cali', 's', 'L-sit', 'L-sit', 'abs', 'triceps quads'),
  E('handstand', 'cali', 's', 'Handstand', 'Amuda kalkış', 'shoulders', 'traps abs'),
  E('front-lever', 'cali', 's', 'Front lever', 'Front lever', 'back abs', 'forearms'),
  E('back-lever', 'cali', 's', 'Back lever', 'Back lever', 'back shoulders', 'abs'),
  E('planche', 'cali', 's', 'Planche', 'Planche', 'shoulders', 'chest abs'),
  E('deadhang', 'cali', 's', 'Dead hang', 'Barda asılma', 'forearms', 'back'),
  E('hangboard', 'cali', 's', 'Hangboard', 'Hangboard', 'forearms'),
];
export const exercises = () => [...LIST, ...store.all('exercise').map(e => ({ id: e.id, group: e.group, mode: e.mode, en: e.name, tr: e.name, main: e.main || [], help: [], custom: true }))];
const UNKNOWN = id => ({ id, group: 'gym', mode: 'w', en: id, tr: id, main: [], help: [] });
export const exercise = id => exercises().find(e => e.id === id) || UNKNOWN(id);
export const exName = id => { const e = exercise(id); return L(e.en, e.tr); };

const steps = (from, to, f) => Array.from({ length: to - from + 1 }, (_, i) => f(from + i)).flat();
export const GRADES = {
  font: ['3', '4', '4+', '5', '5+', ...steps(6, 8, n => ['A', 'A+', 'B', 'B+', 'C', 'C+'].map(x => n + x)), '9A'],
  v: ['VB', ...steps(0, 17, n => ['V' + n])],
  french: ['3', ...steps(4, 5, n => ['a', 'b', 'c'].map(x => n + x)), ...steps(6, 9, n => ['a', 'a+', 'b', 'b+', 'c', 'c+'].map(x => n + x)).slice(0, -1)],
};
export const gradeRank = (scale, g) => (GRADES[scale] || []).indexOf(g);
