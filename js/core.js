// State, dates and the numbers every screen is built on.

export const D = window.WOR;
// CoreBTR (Dr Zainab Vora) videos, read from screenshots of the CoreBTR app and built with
// tools/build_btr.py into js/data-btr.js (or imported as CSV/JSON in Settings).
export const DB = window.BTR || { source: 'CoreBTR', subjects: [], videos: [] };
for (const v of D.videos) { v.src = 'wor'; v.sheetMins = v.mins; }
for (const v of DB.videos) { v.src = 'btr'; v.sheetMins = v.mins; v.tags ||= []; v.notes ||= ''; }
// Every video of both sources; BY finds any of them by id.
export const ALL = [...D.videos, ...DB.videos];
export const BY = Object.fromEntries(ALL.map(v => [v.id, v]));
const ALL_SUBJECTS = [...D.subjects, ...(DB.subjects || []).filter(s => !D.subjects.includes(s))];
// The videos of your first read (Settings → First read): WOR, CoreBTR, or WOR then CoreBTR.
// Every screen counts these. VIDS, SUBJECTS and PASSES are filled in place by applyPlan(), so a
// module that imported them always sees the current choice.
export const VIDS = [];
export const SUBJECTS = [];
export const SOURCES = [['wor', 'WOR'], ['btr', 'BTR'], ['both', 'WOR + BTR']];
export const btrVideos = () => (S?.btrVideos?.length ? S.btrVideos : DB.videos);
export const btrReady = () => btrVideos().length > 0;
// BTR needs its video list; until it's added the first read stays WOR.
export const frSource = () => { const s = S.settings.frSource || 'wor'; return s !== 'wor' && !btrReady() ? 'wor' : s; };
export const srcName = (s = frSource()) => ({ wor: 'WOR', btr: 'BTR', both: 'WOR + BTR' })[s] || 'WOR';
export const srcLong = (s = frSource()) => ({ wor: 'Marrow WOR', btr: 'CoreBTR', both: 'Marrow WOR, then CoreBTR' })[s] || 'Marrow WOR';
// First read + your revisions (1–8, 4 unless you change it). Revisions come after the first read,
// from your notes, subject by subject; you can still log one early any day.
export const MAX_REVS = 8, DEF_REVS = 4;
export const revCount = () => Math.max(1, Math.min(MAX_REVS, Math.round(S.settings.revs ?? DEF_REVS)));
export const PASSES = ['fr'];
export const PLABEL = { fr: 'First watch' };
for (let i = 1; i <= MAX_REVS; i++) PLABEL[`r${i}`] = `R${i}`;
// Each revision gets less time than the last, and comes after a longer gap.
// budget = share of the video's runtime; gap = days after the previous pass.
export const REV = {
  r1: { budget: 0.50, gap: 3 },
  r2: { budget: 0.35, gap: 10 },
  r3: { budget: 0.25, gap: 30 },
  r4: { budget: 0.15, gap: 60 },
  r5: { budget: 0.12, gap: 75 },
  r6: { budget: 0.10, gap: 90 },
  r7: { budget: 0.08, gap: 105 },
  r8: { budget: 0.06, gap: 120 },
};
// "By subject" mode: a subject's next round opens this many days after its previous round
// finished for every video of that subject (R1 once the whole subject is watched).
export const BLOCK_GAP = { r1: 2, r2: 14, r3: 30, r4: 45, r5: 30, r6: 21, r7: 14, r8: 7 };
export function applyPlan() {
  const btr = btrVideos();
  for (const v of btr) { v.src = 'btr'; v.sheetMins ??= v.mins; v.tags ||= []; v.notes ||= ''; v.mins = S?.runtimes?.[v.id] || v.sheetMins; }
  ALL.length = 0; ALL.push(...D.videos, ...btr);
  for (const k of Object.keys(BY)) delete BY[k];
  for (const v of ALL) BY[v.id] = v;
  for (const v of btr) if (!ALL_SUBJECTS.includes(v.subject)) ALL_SUBJECTS.push(v.subject);
  const src = frSource();
  VIDS.length = 0;
  for (const v of ALL) if (src === 'both' || v.src === src) VIDS.push(v);
  SUBJECTS.length = 0;
  SUBJECTS.push(...ALL_SUBJECTS.filter(s => VIDS.some(v => v.subject === s)));
  PASSES.length = 1;
  for (let i = 1; i <= revCount(); i++) PASSES.push(`r${i}`);
}
// How much you recalled before revising stretches or shrinks the next gap.
export const RATINGS = [[1, 'Blank', 0.5], [2, 'Some', 0.75], [3, 'Most', 1], [4, 'All', 1.4]];
const RATE_MULT = Object.fromEntries(RATINGS.map(([q, , m]) => [q, m]));
export const ratingName = q => (RATINGS.find(r => r[0] === q) || [])[1] || '';
const MUST_REV_CAP = 120; // minutes of revision that count toward the day's bare minimum
export const SPEEDS = [1, 1.25, 1.5, 1.75, 2];
export const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const REASONS = [
  ['unknown', "Didn't know"], ['forgot', 'Forgot'], ['misread', 'Misread'], ['silly', 'Silly slip'], ['guess', 'Lucky guess'],
];
export const TEST_TYPES = [['gt', 'Grand test'], ['subject', 'Subject test'], ['pyq', 'PYQ set'], ['custom', 'Custom']];
// About 620/800 was rank ~1,500 in NEET PG 2025 (aggregator marks-vs-rank tables, not official).
export const TARGET_PCT = 0.775;
const KEY = 'pg27.v1';

/* ---------- dates: local YYYY-MM-DD strings ---------- */
const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => iso(new Date());
// Day arithmetic runs hundreds of thousands of times when plans are simulated, so dates are
// turned into day numbers once (a table from 2024 to 2032) instead of building Date objects.
const D0 = Date.UTC(2024, 0, 1) / 864e5, DAYS = [], IDX = new Map();
for (let i = 0; i < 365 * 9; i++) { const d = new Date((D0 + i) * 864e5); const s = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; DAYS.push(s); IDX.set(s, i); }
const dayNo = s => { const i = IDX.get(s); if (i !== undefined) return i; const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5 - D0; };
const fromNo = i => i >= 0 && i < DAYS.length ? DAYS[i] : (() => { const d = new Date((D0 + i) * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; })();
export const addDays = (s, n) => fromNo(dayNo(s) + n);
export const dayDiff = (a, b) => dayNo(b) - dayNo(a);
export const dow = s => ((dayNo(s) + 1) % 7 + 7) % 7; // 1 Jan 2024 was a Monday
export const fmtDay = s => { const d = parse(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
export const fmtDow = s => { const d = parse(s); return `${DOW_SHORT[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
export const fmtDayLong = s => { const d = parse(s); return `${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
export const fmtDayYear = s => { const d = parse(s); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
// A date that may be far off (a projected finish): add the year unless it's the deadline's year, so
// 12 Apr 2029 never reads as 12 Apr this season.
export const fmtDayFar = (s, ref = S.settings?.target || today()) => s.slice(0, 4) === String(ref).slice(0, 4) ? fmtDay(s) : fmtDayYear(s);
export const weekStart = s => addDays(s, -((dow(s) + 6) % 7)); // Monday

/* ---------- formatting ---------- */
export const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const mins = m => {
  m = Math.round(m);
  if (m < 60) return `${m} min`;
  const hh = Math.floor(m / 60), mm = m % 60;
  return mm ? `${hh}h ${mm}m` : `${hh}h`;
};
export const hrs = m => `${(m / 60).toFixed(m >= 6000 ? 0 : 1)}h`;
export const sp = s => `${+(+s).toFixed(2)}×`;
export const pct = x => `${Math.round(x * 100)}%`;
// Share of WOR: one decimal under 10% (1.6%, not 2%), whole numbers above. Never 100% before it's
// all watched (99.6%, not 100%) and never 0% once anything is. Every screen uses it.
export const pctWor = x => x <= 0 ? '0%' : x >= 1 ? '100%' : x < 0.001 ? '<0.1%' : x < 0.1 ? `${(x * 100).toFixed(1)}%`
  : x >= 0.995 ? `${(Math.floor(x * 1000) / 10).toFixed(1)}%` : `${Math.round(x * 100)}%`;
// a out of b as a whole percent that never overstates: 100% only once a reaches b, and never 0%
// once a is above 0 (it says <1% instead).
export const pctOf = (a, b) => {
  if (!(b > 0)) return a > 0 ? '100%' : '0%';
  const r = Math.round(a / b * 100);
  return `${a < b && r >= 100 ? 99 : a > 0 && r < 1 ? '<1' : r}%`;
};
// Whole numbers that add up to a rounded total: each value rounded down, then the leftover units
// go to the largest remainders (so 33.4 + 33.3 + 33.3 shows 33 + 33 + 34 = 100, never 99 or 101).
export function roundTo(vals, total = vals.reduce((a, x) => a + x, 0)) {
  const fl = vals.map(Math.floor), want = Math.round(total);
  let left = want - fl.reduce((a, x) => a + x, 0);
  const order = vals.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0 && k < order.length; k++, left--) fl[order[k][1]]++;
  return fl;
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/* ---------- subject colours: one hue each, spaced around the wheel ---------- */
export const subjHue = s => { const i = ALL_SUBJECTS.indexOf(s); return Math.round(((i >= 0 ? i : 0) * 360 / Math.max(1, ALL_SUBJECTS.length) + 155) % 360); };
export const subjDot = s => `<i class="dot" style="--h:${subjHue(s)}"></i>`;
export const activeVid = id => { const v = BY[id]; return v && (frSource() === 'both' || v.src === frSource()) ? v : null; };

/* ---------- state ---------- */
function defaults() {
  // A fresh install starts empty; the welcome screen sets the dates.
  const t = iso(new Date());
  return {
    v: 3,
    onboarded: false,
    settings: { start: t, target: addDays(t, 75), exam: '2027-08-29', rest: [0], speed: 1.5, theme: 'auto', questions: 200, minPct: 0.5, revCap: 120, breath: 120, marrowUrl: 'https://www.marrow.com/', btrUrl: 'https://corebtr.com/', revMode: 'after', revDaily: 90, revRest: 0, frSource: 'wor', revs: 4 },
    progress: {},
    tests: [],     // {id, name, type, date, n, c, w, rank, notes}
    mistakes: [],  // {id, date, subject, video, reason, note, test, done}
    days: {},      // date -> {t: target minutes that day}
    goals: {},     // goal id -> true
    sessions: [],  // focus sessions: {id, d, m, kind}
    plan: {},      // date -> [video ids] you picked for that day
    notes: {},     // video id -> your own notes
    pins: [],      // pinned facts: {id, video, text, d, done}
    health: {},    // date -> {sleep, hrv, rhr, steps, energy, src}
    reflect: {},   // week start -> {went, hard, change}
    pairs: [],     // lookalike concepts: {id, a, b, how, subject, d}
    rehearsals: [], // GT rehearsals: {id, date, checks}
    duty: {},      // date -> hospital duty hours that day
    attend: {},    // date -> { s: 'in' | 'leave' | 'missed', at, src: 'tap', why }: what happened to that day's duty
    revTime: {},   // date -> minutes for revision that day (else the default)
    blocks: {},    // day -> planned study blocks [{ id, from: 'HH:MM', mins, kind, ids, note }]
    mastery: {},   // concept id -> 'S' strong, 'h' shaky, 'W' weak
    pytLinks: {},  // PYT key -> {vid, ch} you linked (null = you unlinked it)
    runtimes: {},  // video id -> runtime in minutes you corrected (from Marrow or CoreBTR)
    badges: {},    // achievement id -> date unlocked
    recall: {},    // recall card id ('p:' pin / 'm:' mistake) -> { due, iv, n, l, last }
    closes: {},    // date -> { b: [what got in the way], note, at }: Close the day
    revShift: {},  // video id -> { k, from, to }: a revision moved off a heavy duty day (Smooth around duty)
    ui: { tab: 'today', subject: null, q: '', whatif: null, phase: null },
  };
}
export function mergeState(raw) {
  const base = defaults();
  if (!raw) return base;
  const settings = { ...base.settings, ...raw.settings };
  if ((raw.v || 1) < 3 && (!raw.settings?.revMode || raw.settings.revMode === 'block')) settings.revMode = 'after';
  return {
    ...base, ...raw, v: 3,
    onboarded: raw.onboarded ?? true, // anyone who used the app before this screen existed skips it
    settings,
    ui: { ...base.ui, ...raw.ui },
    tests: raw.tests || [], mistakes: raw.mistakes || [], days: raw.days || {}, goals: raw.goals || {},
    sessions: raw.sessions || [], badges: raw.badges || {}, plan: raw.plan || {}, notes: raw.notes || {}, pins: raw.pins || [], health: raw.health || {}, reflect: raw.reflect || {}, pairs: raw.pairs || [], rehearsals: raw.rehearsals || [], runtimes: raw.runtimes || {}, duty: raw.duty || {}, attend: raw.attend || {}, revTime: raw.revTime || {}, pytLinks: raw.pytLinks || {}, mastery: raw.mastery || {}, blocks: raw.blocks || {}, recall: raw.recall || {}, closes: raw.closes || {},
  };
}
function load() {
  try { return mergeState(JSON.parse(localStorage.getItem(KEY))); } catch { return defaults(); }
}
export let S = load();
// A corrected runtime replaces the sheet's everywhere: plans, revision limits, totals.
export function applyRuntimes() { for (const v of ALL) v.mins = S.runtimes?.[v.id] || v.sheetMins; }
applyRuntimes();
applyPlan();
export function replaceState(n) { S = n; save(); }
export function resetProgress() {
  const keep = S.settings, hist = S.history; S = defaults(); S.settings = keep; S.history = hist; S.onboarded = true; save();
}
let saveVersion = 0;
const saveHooks = [];
// DayPulse (bridge.js): today's list worked out on every save, and DayPulse's alarms.
let digestFn = null, extraAlarms = null;
export const setDigest = fn => { digestFn = fn; };
export const setExtraAlarms = fn => { extraAlarms = fn; };
export const onSave = fn => saveHooks.push(fn);
// Alarms for the Shortcut to create in the Clock app: duty shifts and study blocks that have an
// alarm set, from now on. Worked out on every save, so they
// always match the plan; the Shortcut asks for them and gets each one only once.
const ALARM_KIND = { lectures: 'New lectures', revision: 'Revision', anki: 'Anki', qbank: 'Q-bank', pyq: 'PYQs', notes: 'Notes', other: 'Study' };
export function alarmsOut(st = S) {
  const out = [], now = Date.now(), t = today();
  const push = (d, from, before, label, tag) => {
    const [hh, mm] = String(from).split(':').map(Number);
    const at = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), hh, mm - before);
    if (!(at.getTime() > now)) return;
    out.push({ id: `${d}|${tag}|${from}|${before}`, at: at.toISOString(), local: `${iso(at)} ${pad(at.getHours())}:${pad(at.getMinutes())}`, label });
  };
  // Everything planned ahead (up to 60 days) is listed, so alarms reach the Shortcut on time even
  // if the app isn't opened for days; the Shortcut only creates the ones due in the next 36 hours.
  const days = new Set([...Object.keys(st.duty || {}), ...Object.keys(st.blocks || {})].filter(d => d >= addDays(t, -1) && d <= addDays(t, 60)));
  for (const d of days) {
    for (const x of shiftsOf(st.duty?.[d])) if (x.alarm != null) push(d, x.from, x.alarm, `Duty ${x.from}–${x.to}${x.alarm ? ` (in ${x.alarm} min)` : ''}`, 'duty');
    for (const b of st.blocks?.[d] || []) if (b.alarm != null) push(d, b.from, b.alarm, `Study: ${ALARM_KIND[b.kind] || 'Study'} at ${b.from}${b.alarm ? ` (in ${b.alarm} min)` : ''}`, `b${b.id}`);
  }
  // DayPulse's timed tasks (bridge.js), under their own ids.
  try { for (const a of extraAlarms?.() || []) if (!out.some(x => x.id === a.id)) out.push({ id: a.id, at: a.at, local: a.local, label: a.label }); } catch { /* DayPulse's alarms are extra */ }
  // A test alarm from Settings, a few minutes ahead.
  if (st.testAlarm && Date.parse(st.testAlarm.at) > now) out.push({ id: `${iso(new Date(st.testAlarm.at))}|test|${st.testAlarm.at}`, at: st.testAlarm.at, local: (() => { const a = new Date(st.testAlarm.at); return `${iso(a)} ${pad(a.getHours())}:${pad(a.getMinutes())}`; })(), label: 'PG 2027 test alarm' });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
export function save() {
  saveVersion++;
  applyRuntimes();
  applyPlan();
  try { S.alarmsOut = alarmsOut(); } catch { /* never block saving */ }
  try { if (digestFn) S.digest = digestFn(); } catch (e) { console.warn(e); }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: keep going in memory */ }
  for (const fn of saveHooks) { try { fn(); } catch { /* a hook must never break saving */ } }
}

export const prog = id => S.progress[id] || {};
export const isRest = s => S.settings.rest.includes(dow(s));
export function studyDays(a, b) {
  let n = 0;
  for (let d = a; d <= b; d = addDays(d, 1)) if (!isRest(d)) n++;
  return n;
}

/* ---------- metrics ---------- */
export function realByDay() {
  const out = {};
  for (const v of VIDS) {
    const p = prog(v.id);
    for (const k of PASSES) if (p[k]) out[p[k].d] = (out[p[k].d] || 0) + passMins(v, p[k]);
  }
  return out;
}
export const FOCUS_KINDS = [['anki', 'Anki'], ['qbank', 'Q-bank'], ['pyq', 'PYQs'], ['notes', 'Notes'], ['other', 'Other']];
export function sessionsByDay() {
  const out = {};
  for (const x of S.sessions) out[x.d] = (out[x.d] || 0) + x.m;
  return out;
}
// Your real pace: runtime ÷ the minutes it actually took, from first watches with a measured time
// (the Watch timer, or the time you entered). Watches without a time don't count toward it.
let tpKey = -1, tpVal = null;
export function timedPace() {
  if (tpKey === saveVersion) return tpVal;
  let runtime = 0, took = 0, n = 0;
  for (const v of VIDS) { const f = S.progress[v.id]?.fr; if (f && f.m > 0) { runtime += v.mins; took += f.m; n++; } }
  tpKey = saveVersion; tpVal = { runtime, took, n, speed: took ? runtime / took : null };
  return tpVal;
}
// The speed used to estimate a watch with no time recorded: your real pace once there's 2h+ of
// timed lectures (unless you plan with your set speed), else your set speed.
export function estSpeed() {
  const P = timedPace();
  return S.settings.planBy !== 'set' && P.runtime >= 120 ? P.speed : (S.settings.speed || 1);
}
// Minutes a pass took: the measured or entered time, else an estimate (runtime ÷ estSpeed).
export const passMins = (v, x) => x.m != null ? x.m : v.mins / estSpeed();
export const passTimed = x => x.m != null;

/* ---------- spaced revisions ---------- */
export const nextPass = p => PASSES.find(k => !p[k]);
function rawRev(v, t) {
  const p = prog(v.id);
  if (!p.fr) return null;
  const k = nextPass(p);
  if (!k) return { k: null, complete: true };
  const i = PASSES.indexOf(k), prev = p[PASSES[i - 1]];
  // Squeeze the remaining gaps so the last revision still lands before the exam.
  const latest = addDays(S.settings.exam, -5);
  const left = PASSES.slice(i).reduce((a, kk) => a + REV[kk].gap, 0);
  const room = Math.max(i, dayDiff(prev.d, latest));
  const squeeze = Math.min(1, room / left);
  let gap = Math.max(1, Math.round(REV[k].gap * squeeze * (RATE_MULT[prev.q] ?? 1)));
  let due = addDays(prev.d, gap);
  // A mistake on this video since the last pass pulls the revision forward.
  const m = S.mistakes.filter(x => x.video === v.id && !x.done && x.date >= prev.d).map(x => addDays(x.date, 2)).sort()[0];
  const pulled = m && m < due;
  if (pulled) due = m;
  // Its limit is the one for the day it's done: the due date, or today once it's due. (Final six
  // weeks: every revision gets 30% less time.)
  const on = due > t ? due : t;
  return { k, due, pulled, gap, prev: prev.d, tight: dayDiff(on, S.settings.exam) <= 42, budget: passBudget(v, k, on), overdue: dayDiff(due, t) };
}

// Smoothing: when too many revisions land on one day, move some R2 onwards up to a quarter
// of their gap earlier (or at most 2 days later) so no day goes over the revision cap.
let smoothKey = '', smoothMap = {};
function smoothing(t) {
  const key = `${saveVersion}|${t}`;
  if (key === smoothKey) return smoothMap;
  smoothKey = key; smoothMap = {};
  const cap = S.settings.revCap || 120;
  if (!cap) return smoothMap;
  const load = {}, add = (d, m) => { load[d] = (load[d] || 0) + m; };
  const items = [];
  for (const v of VIDS) {
    const r = rawRev(v, t);
    if (!r?.k) continue;
    if (r.due <= t) add(t, r.budget);
    else if (r.k === 'r1' || dayDiff(t, r.due) > 150) add(r.due, r.budget);
    else items.push({ v, r });
  }
  items.sort((a, b) => a.r.due.localeCompare(b.r.due) || b.r.budget - a.r.budget);
  const tomorrow = addDays(t, 1);
  for (const { v, r } of items) {
    const fits = d => (load[d] || 0) + r.budget <= cap;
    let d = r.due;
    if (!fits(d)) {
      let found = null;
      const back = Math.max(1, Math.floor(r.gap * 0.25));
      for (let o = 1; o <= back && !found; o++) { const c = addDays(r.due, -o); if (c >= tomorrow && c > r.prev && fits(c)) found = c; }
      for (let o = 1; o <= 2 && !found; o++) { const c = addDays(r.due, o); if (fits(c)) found = c; }
      // Nothing fits: use the least-busy day in the window rather than piling onto the due date.
      if (!found) {
        const opts = [];
        for (let o = -back; o <= 2; o++) { const c = addDays(r.due, o); if (c >= tomorrow && c > r.prev) opts.push(c); }
        found = opts.sort((a, b) => (load[a] || 0) - (load[b] || 0) || Math.abs(dayDiff(r.due, a)) - Math.abs(dayDiff(r.due, b)))[0];
      }
      if (found && found !== r.due) { d = found; smoothMap[v.id] = { k: r.k, due: d, from: r.due }; }
    }
    add(d, r.budget);
  }
  return smoothMap;
}
/* ---------- revising by subject (blocks) ---------- */
export const afterMode = () => (S.settings.revMode || 'after') === 'after';
export const blockMode = () => (S.settings.revMode || 'after') !== 'spaced';
export const frDone = () => VIDS.length > 0 && VIDS.every(v => prog(v.id).fr);
// Minutes for revision on a day: what you set for that day, else your default. Once the first read
// is finished in 'after' mode, study days use the roadmap's hours for the active round (or revDaily,
// whichever is larger), since revisions from notes are now the whole plan.
export function revTimeOn(d) {
  if (S.revTime?.[d] != null) return S.revTime[d];
  if (isRest(d)) return S.settings.revRest ?? 0;
  if (afterMode() && frDone()) {
    const curK = PASSES.slice(1).find(k => VIDS.some(v => !prog(v.id)[k])) || 'r1';
    return Math.max(S.settings.revDaily ?? 90, Math.round((S.settings.road?.[curK] ?? 3) * 60));
  }
  return afterMode() ? 0 : (S.settings.revDaily ?? 90);
}
export const passBudget = (v, k, d) => Math.max(2, Math.round(v.mins * REV[k].budget * (dayDiff(d, S.settings.exam) <= 42 ? 0.7 : 1)));
// Lays revisions out day by day. Each subject goes round by round (R1 for all its topics,
// then R2 … RN) from your notes. In 'after' mode (default), automatic revisions wait until the
// first read is done unless you set revision time on a specific day (or log revisions directly).
// Once all first-read videos are done, rounds flow back-to-back without dead idle gaps.
export function runBlocks({ from, until, revCap, watch = null, record = false, waitAll = afterMode() }) {
  const done = {}, last = {};
  for (const v of VIDS) { const p = prog(v.id); let i = -1; for (const k of PASSES) if (p[k]) i = PASSES.indexOf(k); done[v.id] = i; if (i >= 0) last[v.id] = p[PASSES[i]].d; }
  const subjVids = Object.fromEntries(SUBJECTS.map(s => [s, VIDS.filter(v => v.subject === s)]));
  const openAt = {};   // subject -> { r, at } the next round and the date it opens
  const refresh = s => {
    const vs = subjVids[s], r = Math.min(...vs.map(v => done[v.id])) + 1;
    if (r < 1 || r >= PASSES.length) { delete openAt[s]; return; }
    const prevDone = vs.reduce((a, v) => (last[v.id] && last[v.id] > a ? last[v.id] : a), '');
    // Topics already revised ahead for this round don't hold it back.
    openAt[s] = { r, at: addDays(prevDone || from, BLOCK_GAP[PASSES[r]] ?? 7) };
  };
  SUBJECTS.forEach(refresh);
  const due = {}, passDone = {}, passLeft = {};
  for (const k of PASSES.slice(1)) { passLeft[k] = VIDS.filter(v => done[v.id] < PASSES.indexOf(k)).length; if (!passLeft[k]) passDone[k] = from; }
  const queue = watch ? [...watch.queue] : [];
  let allDone = VIDS.length > 0 && VIDS.every(v => done[v.id] >= 0) && !queue.length;
  let finish = allDone ? from : null, revTotal = 0, newTotal = 0, revPeak = 0;
  const manualDays = Object.keys(S.revTime || {}).filter(d => d >= from && S.revTime[d] > 0).sort();
  if (!watch && waitAll && !allDone && !manualDays.length) return { due, passDone, passLeft, finish, revTotal, newTotal, revPeak };
  const stopAt = !watch && waitAll && !allDone ? manualDays[manualDays.length - 1] : until;
  for (let d = from, g = 0; d <= stopAt && g < 1800; d = addDays(d, 1), g++) {
    const chosenDay = S.revTime?.[d] > 0;
    let cap = waitAll && !allDone && !chosenDay ? 0 : revCap(d, allDone), used = 0;
    for (let guard = 0; cap > 0 && guard < 5000; guard++) {
      const entries = Object.entries(openAt);
      if (!entries.length) break;
      // Once all videos are done (or on a day you explicitly chose to revise), don't sit idle waiting for a gap.
      const ready = entries.filter(([, o]) => o.at <= d);
      const pool = ready.length ? ready : (allDone || chosenDay ? entries : []);
      if (!pool.length) break;
      pool.sort((a, b) => a[1].r - b[1].r || a[1].at.localeCompare(b[1].at) || SUBJECTS.indexOf(a[0]) - SUBJECTS.indexOf(b[0]));
      const [s, o] = pool[0], k = PASSES[o.r];
      const v = subjVids[s].find(x => done[x.id] === o.r - 1);
      if (!v) { refresh(s); continue; }
      const b = passBudget(v, k, d);
      // A pass longer than a whole day's revision time goes on a day of its own (never stuck forever).
      if (cap - used < b && !(cap - used >= b * 0.5) && !(used === 0 && b > cap)) break;
      used += b; done[v.id] = o.r; last[v.id] = d;
      if (record && !due[v.id]) due[v.id] = { k, due: d, budget: b };
      if (--passLeft[k] === 0) passDone[k] = d;
      if (subjVids[s].every(x => done[x.id] >= o.r)) refresh(s);
    }
    revTotal += used; revPeak = Math.max(revPeak, used);
    if (watch && !isRest(d) && queue.length) {
      let avail = watch.newCap(d, used); const full = avail;
      while (queue.length && avail > 0) {
        const v = queue[0], real = v.mins / watch.speed;
        // Longer than a whole day's time: taken on a day nothing else was (never stuck forever).
        if (real > avail && avail < real * 0.5 && !(avail === full && real > full)) break;
        queue.shift(); avail -= real; newTotal += real; done[v.id] = 0; last[v.id] = d;
        if (subjVids[v.subject].every(x => done[x.id] >= 0)) refresh(v.subject);
        if (!queue.length) { finish = d; allDone = VIDS.every(x => done[x.id] >= 0); }
      }
    }
    if (!watch && !Object.keys(openAt).length) break;
    if (watch && !queue.length && !Object.keys(openAt).length) break;
  }
  return { due, passDone, passLeft, finish, revTotal, newTotal, revPeak };
}
let blockKey = '', blockPlan = {};
function blockDue() {
  const t = today(), key = `${saveVersion}|${t}`;
  if (key === blockKey) return blockPlan;
  blockKey = key;
  // Today's revision time, less what you've already revised today.
  let revisedToday = 0;
  for (const v of VIDS) { const p = prog(v.id); for (const k of PASSES.slice(1)) if (p[k]?.d === t) revisedToday += passMins(v, p[k]); }
  const cap = d => d === t ? Math.max(0, revTimeOn(d) - revisedToday) : revTimeOn(d);
  blockPlan = runBlocks({ from: t, until: addDays(S.settings.exam, 30), revCap: cap, record: true }).due;
  return blockPlan;
}
function blockRev(v, t) {
  const p = prog(v.id);
  if (!p.fr) return null;
  const k = nextPass(p);
  if (!k) return { k: null, complete: true };
  const i = PASSES.indexOf(k), prev = p[PASSES[i - 1]];
  const plan = blockDue()[v.id];
  // The limit for the day it's planned on (the plan lays each day out with exactly that).
  const budget = plan && plan.k === k ? plan.budget : passBudget(v, k, t);
  if (!plan || plan.k !== k) {
    const subjDone = VIDS.filter(x => x.subject === v.subject).every(x => prog(x.id)[PASSES[i - 1]]);
    return { k, due: null, waiting: true, afterFr: afterMode() && !frDone(), subjDone, gap: 0, prev: prev.d, budget, overdue: -999 };
  }
  return { k, due: plan.due, gap: dayDiff(prev.d, plan.due), prev: prev.d, budget, overdue: dayDiff(plan.due, t), block: true };
}

// A revision you moved around a duty day: applies while the plan still puts it on the day it was
// moved from (once that pass is logged, or the plan moves it anyway, the move lapses by itself).
function applyShift(v, r, t) {
  const sh = S.revShift?.[v.id];
  if (!r?.k || !r.due || !sh || sh.k !== r.k || sh.from !== r.due || r.pulled) return r;
  r.due = sh.to; r.shifted = sh.from; r.overdue = dayDiff(r.due, t);
  const on = r.due > t ? r.due : t; r.budget = passBudget(v, r.k, on); r.tight = dayDiff(on, S.settings.exam) <= 42;
  return r;
}
export function revInfo(v, t = today()) {
  if (blockMode()) return applyShift(v, blockRev(v, t), t);
  const r = rawRev(v, t);
  if (!r?.k) return r;
  const adj = smoothing(today())[v.id];
  if (adj && adj.k === r.k && !r.pulled) {
    r.due = adj.due; r.moved = adj.from; r.overdue = dayDiff(r.due, t);
    const on = r.due > t ? r.due : t; r.budget = passBudget(v, r.k, on); r.tight = dayDiff(on, S.settings.exam) <= 42;
  }
  return applyShift(v, r, t);
}
export function revisionsDue(t = today()) {
  return VIDS.map(v => ({ v, r: revInfo(v, t) })).filter(x => x.r?.k && x.r.due && x.r.due <= t)
    .sort((a, b) => a.r.due.localeCompare(b.r.due) || PASSES.indexOf(a.r.k) - PASSES.indexOf(b.r.k));
}
export function revisionsOn(d) {
  return VIDS.map(v => ({ v, r: revInfo(v) })).filter(x => x.r?.k && x.r.due === d);
}

// The day's numbers, the one formula for every screen and for the reminders. R = first-read
// runtime still to watch at the start of day d; sp = planning speed (used only for the cap after
// the deadline); due = revisions due by d; revDone = revision minutes already done that day.
// New videos count by their length (video runtime), not by the time they take you, so a day's
// target doesn't change with your speed. All figures are whole minutes, so every sum adds up.
//   new videos = R ÷ study days from d (or your start date, if later) to the deadline;
//                0 on a rest day and before your start date; once no study day is left before
//                the deadline, everything left, at most what 6h of watching covers at your pace
//   goal       = new videos + revisions due + revisions already done that day
//   minimum    = half the new videos (your "bare minimum" share) + revisions, at most 2h of them
export const OVER_CAP = 6 * 60;
// The most video a study day asks for after the deadline: 6h of watching at your pace.
export const overCap = sp => Math.round(OVER_CAP * sp);
export function needsOn(d, R, sp, due, revDone = 0) {
  const st = S.settings, rest = isRest(d), before = d < st.start, overdue = d > st.target && R > 0;
  const left = d <= st.target ? studyDays(before ? st.start : d, st.target) : 0;
  const target = rest || before || R <= 0 ? 0 : left ? Math.round(R / left) : Math.min(R, overCap(sp));
  const dueMins = due.reduce((a, x) => a + x.r.budget, 0);
  const must = []; let mustMins = 0;
  for (const x of due) { if (must.length && mustMins + x.r.budget > MUST_REV_CAP - Math.min(revDone, MUST_REV_CAP)) break; must.push(x); mustMins += x.r.budget; }
  const goal = target + dueMins + revDone;
  const minimum = Math.round(target * (st.minPct ?? 0.5)) + Math.min(MUST_REV_CAP, mustMins + revDone);
  return { target, dueMins, must, mustMins, goal, minimum, rest, overdue, left };
}
// First-read need at the start of day d (needsOn with what was not yet watched before d): what a
// past day asked for when it began, in video runtime. For today it equals today's target.
export function needAtStart(d) {
  const R = VIDS.reduce((a, v) => { const f = prog(v.id).fr; return a + (f && f.d < d ? 0 : v.mins); }, 0);
  return needsOn(d, R, metrics().planSpeed, []).target;
}

// A coming day's numbers if every day before it does its share (the plan), one rule for every
// screen that shows a later day. New lectures follow the roadmap's first read: today's per-day need
// on each study day, what's left on its last day, 0 on rest days and once it's done. Revisions are
// the ones planned for that day. Today's are today's own (target; revisions due + already done).
export function newNeedOn(d) {
  const m = metrics();
  if (d === m.t) return m.target;
  const fr = roadmap().stages[0];
  if (d < m.t || !fr.from || d < fr.from || d > fr.to || isRest(d)) return 0;
  const v = d < fr.to ? m.perDay : fr.mins - (fr.days - 1) * m.perDay;
  return v > 0.5 ? v : 0;
}
export function revNeedOn(d) {
  const m = metrics();
  if (d === m.t) return m.dueMins + m.revDoneToday;
  return d > m.t ? revisionsOn(d).reduce((a, x) => a + x.r.budget, 0) : 0;
}

// How the app turns video runtime into time out of your day (the planner's free hours, the what-if,
// the Watch timer): your set speed, or (default, once there's 2h+ of history) your real pace =
// runtime watched ÷ the minutes it actually took. Targets themselves are in runtime.
export function speedLabel(m = metrics()) {
  const real = S.settings.planBy !== 'set' && m.wMins >= 120;
  return real ? `your real pace (${sp(m.planSpeed)})` : sp(m.planSpeed);
}
// A later day's numbers if nothing more is logged before it (what the reminder shows that day).
export function needsAhead(d) {
  const m = metrics();
  return needsOn(d, m.remaining, m.planSpeed, revisionsDue(d), 0);
}

// Every screen asks for these numbers, often several times per redraw: work them out once per
// change (any save) and per day.
let mKey = '', mVal = null;
export function metrics() {
  const k = `${saveVersion}|${today()}`;
  if (k === mKey) return mVal;
  const v = metricsNow();
  mKey = `${saveVersion}|${today()}`; mVal = v;
  return v;
}
function metricsNow() {
  const t = today(), st = S.settings;
  let total = 0, done = 0, doneBefore = 0, frToday = 0, realAll = 0, doneCount = 0;
  for (const v of VIDS) {
    total += v.mins;
    const p = prog(v.id);
    if (p.fr) {
      done += v.mins; doneCount++;
      if (p.fr.d < t) doneBefore += v.mins; else if (p.fr.d === t) frToday += v.mins;
    }
    for (const k of PASSES) if (p[k]) realAll += passMins(v, p[k]);
  }
  const byDay = realByDay();
  const realToday = byDay[t] || 0;
  const frRealToday = VIDS.reduce((a, v) => { const f = prog(v.id).fr; return a + (f?.d === t ? passMins(v, f) : 0); }, 0);
  // Progress toward today's target is counted the way the target is set: the runtime of the new
  // videos watched today (so finishing it keeps tomorrow's need where it was), plus revision
  // minutes done today. Clock time (frRealToday, realToday) is shown separately.
  const sessDay = sessionsByDay();
  const otherToday = sessDay[t] || 0;
  const otherAll = S.sessions.reduce((a, x) => a + x.m, 0);
  // Effective speed = runtime ÷ real time, over timed first watches only (an average of speeds
  // would overstate it, and a watch with no time recorded would only echo the estimate back).
  const TP = timedPace(), wMins = TP.runtime, avgSpeed = TP.speed;
  // Plan with the speed you really watch at (pauses included) once there's 2h+ of history,
  // unless you chose to plan with your set speed.
  const planSpeed = st.planBy !== 'set' && wMins >= 120 ? avgSpeed : st.speed;
  const remaining = total - done;
  const restToday = isRest(t), beforeStart = t < st.start;
  const daysLeft = t <= st.target ? studyDays(beforeStart ? st.start : t, st.target) : 0;
  const overdue = t > st.target && remaining > 0;
  // Revisions: everything due today or overdue, plus what you've already revised today.
  const due = revisionsDue(t);
  let revDoneToday = 0, revDoneCount = 0;
  for (const v of VIDS) { const p = prog(v.id); for (const k of PASSES.slice(1)) if (p[k]?.d === t) { revDoneToday += passMins(v, p[k]); revDoneCount++; } }
  revDoneToday = Math.round(revDoneToday); // whole minutes, like every other part of the day's goal
  // Today's numbers come from the same formula as every other day's (needsOn), with what was
  // left at the start of today as the base.
  // The first read left at the start of today, the base of every per-day figure. Watching on a
  // rest day (or before your start date) isn't anyone's share, so it counts as done straight away
  // (the roadmap does the same).
  const frBase = remaining + (restToday || beforeStart ? 0 : frToday);
  const N = needsOn(t, frBase, planSpeed, due, revDoneToday);
  const { target, dueMins, must, mustMins, goal, minimum } = N;
  // What each study day needs from here, in video runtime, even when today itself is a rest day:
  // the same rule as needsOn (once no study day is left before the deadline, everything left, at
  // most what 6h of watching covers). Kept exact: the roadmap counts days with it, and on screen
  // it rounds to today's target.
  const perDay = frBase <= 0 ? 0 : daysLeft > 0 ? frBase / daysLeft : Math.min(frBase, overCap(planSpeed));
  const doneToday = frToday + revDoneToday;

  const totalDays = studyDays(st.start, st.target);
  const elapsed = t > st.start ? studyDays(st.start, addDays(t, -1)) : 0;
  // Schedule: the same runtime every study day from start to target. Behind = what the schedule
  // expects by now minus what you've watched. Today's even share counts only as far as you've
  // done it, so finishing today's share keeps the gap where it was and anything beyond it
  // (today's catch-up) shrinks it straight away, instead of waiting for tomorrow.
  const expectedY = total * Math.min(1, totalDays ? elapsed / totalDays : 1);
  const share = restToday || !totalDays || t > st.target ? 0 : Math.max(0, Math.min(total - expectedY, total / totalDays));
  const expected = expectedY + Math.min(frToday, share);
  const behind = Math.round(expected - doneBefore - frToday); // whole minutes of video

  // Streak: study days in a row with any watching. Rest days don't break it; today counts once you start.
  let streak = 0;
  const any = d => byDay[d] || sessDay[d];
  for (let d = any(t) ? t : addDays(t, -1), i = 0; i < 400; d = addDays(d, -1), i++) {
    if (any(d)) streak++;
    else if (!isRest(d)) break;
  }

  return {
    wMins,
    t, total, done, doneCount, remaining, frToday, frBase, realToday, frRealToday, doneToday, realAll, avgSpeed, planSpeed, byDay, sessDay, otherToday, otherAll,
    due, dueMins, must, mustMins, revDoneToday, revDoneCount, goal, minimum,
    restToday, beforeStart, daysLeft, overdue, target, perDay, totalDays, elapsed, expected, behind, streak,
    examDays: dayDiff(t, st.exam),
  };
}

// Finish date if you cover `runtimePerDay` minutes of runtime every study day, counted from today
// over what was left at the start of today: the same count as deadlineFor and the roadmap.
export const finishDate = runtimePerDay => deadlineFor(runtimePerDay);

/* ---------- forecast: lay the remaining videos out over study days ---------- */
// Lectures you've planned for a day go on that day. Planned ones you didn't get to on your most
// recent planned day carry over to the front of the queue (older plans don't: a new plan replaces them). Days you haven't planned are filled with
// suggestions in sheet order, up to the day's share of video runtime (realPerDay, in runtime;
// each item's `real` is its runtime too).
// The most recent day before t with lectures planned: the one plan whose leftovers carry over.
export const lastPlanDay = t => Object.keys(S.plan).filter(d => d < t && (S.plan[d] || []).length).sort().pop() || null;
export function forecast(m, realPerDay = m.perDay) {
  const t = m.t, days = [];
  const watched = id => !!prog(id).fr;
  const plannedAhead = new Set();
  for (const [d, ids] of Object.entries(S.plan)) if (d >= t) for (const id of ids) if (activeVid(id) && !watched(id)) plannedAhead.add(id);
  const carried = [];
  for (const id of S.plan[lastPlanDay(t)] || []) if (activeVid(id) && !watched(id) && !plannedAhead.has(id) && !carried.includes(id)) carried.push(id);
  const pool = [...carried.map(id => BY[id]), ...VIDS.filter(v => !watched(v.id) && !plannedAhead.has(v.id) && !carried.includes(v.id))];
  let ahead = plannedAhead.size;
  for (let d = t, guard = 0; (pool.length || ahead) && guard < 1500; d = addDays(d, 1), guard++) {
    const rest = isRest(d) || d < S.settings.start;
    const mine = (S.plan[d] || []).filter(id => activeVid(id) && !watched(id));
    const cap = rest ? 0 : d === t ? Math.max(0, realPerDay - m.frToday) : realPerDay; // less the new videos already watched today (revisions don't count)
    const day = { date: d, cap, items: [], total: 0, planned: (S.plan[d] || []).length > 0 };
    for (const id of mine) { const v = BY[id], real = v.mins; day.items.push({ v, real, planned: true }); day.total += real; ahead--; }
    if (!day.planned && !rest && realPerDay > 0) {
      while (pool.length) {
        const v = pool[0], real = v.mins;
        // Start the next day when this video would push the day more than 15% over.
        if (day.items.length ? day.total + real > cap * 1.15 : cap < Math.min(real, realPerDay) * 0.5) break;
        pool.shift(); day.items.push({ v, real, carried: carried.includes(v.id) }); day.total += real;
      }
    }
    if (day.items.length) days.push(day);
    if (!pool.length && ahead <= 0) break;
  }
  return days;
}
// Day-by-day simulation with a fixed amount of study time a day (minutes, real time).
// Each day: revisions that are due go first (oldest first), then new videos with what's left.
// This is what "can I finish by X on Y hours a day?" needs: revisions grow as you watch more,
// and together they take more time than the first watch itself. Days with duty hours entered
// (S.duty) use that day's free time instead, when it's smaller.
export function simulate(capMin, { until = S.settings.exam } = {}) {
  const m = metrics(), t = m.t, exam = S.settings.exam, latest = addDays(exam, -5);
  if (blockMode()) {
    // Each day: during first read, up to that day's revision time (0 in 'after' mode unless set
    // for that day); once all first-read videos are done, all of the day's hours go to revisions.
    const dayCap = d => { if (isRest(d) || d < S.settings.start) return 0; const cap = d === t ? Math.max(0, capMin - m.realToday) : capMin; return Math.min(cap, freeMinutes(d) ?? cap); };
    const revCap = (d, allDone) => isRest(d) ? Math.min(revTimeOn(d), freeMinutes(d) ?? revTimeOn(d)) : allDone ? dayCap(d) : Math.min(revTimeOn(d), dayCap(d));
    const queue = forecast(m, Math.max(30, capMin) * m.planSpeed).flatMap(d => d.items.map(x => x.v)); // the order lectures come in (runtime a day at this pace)
    const r = runBlocks({ from: t, until, revCap, watch: { queue, speed: m.planSpeed, newCap: (d, used) => Math.max(0, dayCap(d) - used) } });
    return { finish: r.finish, revPeak: r.revPeak, revTotal: r.revTotal, newTotal: r.newTotal, revLeft: Object.values(r.passLeft).reduce((a, x) => a + x, 0), lateMax: 0, passDone: r.passDone, passLeft: r.passLeft };
  }
  const revs = [];
  for (const v of VIDS) { const r = rawRev(v, t); if (r?.k) revs.push({ due: r.due, v, i: PASSES.indexOf(r.k) }); }
  const queue = forecast(m, Math.max(30, capMin) * m.planSpeed).flatMap(d => d.items.map(x => x.v)); // the order lectures come in (runtime a day at this pace)
  // When each round (R1…RN) is done for every video. Rounds already complete count from today.
  const passDone = {}, passLeft = {};
  for (const k of PASSES.slice(1)) { passLeft[k] = VIDS.filter(v => !prog(v.id)[k]).length; if (!passLeft[k]) passDone[k] = t; }
  let finish = m.remaining <= 0 ? t : null, revPeak = 0, revTotal = 0, newTotal = 0, days = 0, lateMax = 0;
  for (let d = t, g = 0; d <= until && g < 1200; d = addDays(d, 1), g++) {
    let avail = isRest(d) || d < S.settings.start ? 0 : d === t ? Math.min(Math.max(0, capMin - m.realToday), freeMinutes(d) ?? Math.max(0, capMin - m.realToday)) : Math.min(capMin, freeMinutes(d) ?? capMin);
    const tight = dayDiff(d, exam) <= 42 ? 0.7 : 1;
    const due = revs.filter(r => r.due <= d).sort((a, b) => a.due.localeCompare(b.due));
    let revToday = 0;
    for (const r of due) {
      const b = Math.max(2, Math.round(r.v.mins * REV[PASSES[r.i]].budget * tight));
      if (avail < b && !(avail > 0 && b > capMin)) continue;
      avail -= b; revToday += b; lateMax = Math.max(lateMax, dayDiff(r.due, d));
      const kk = PASSES[r.i]; if (--passLeft[kk] === 0) passDone[kk] = d;
      revs.splice(revs.indexOf(r), 1);
      const k = r.i + 1;
      if (k < PASSES.length) {
        const left = PASSES.slice(k).reduce((a, kk) => a + REV[kk].gap, 0), room = Math.max(k, dayDiff(d, latest));
        revs.push({ due: addDays(d, Math.max(1, Math.round(REV[PASSES[k]].gap * Math.min(1, room / left)))), v: r.v, i: k });
      }
    }
    revPeak = Math.max(revPeak, revToday); revTotal += revToday;
    while (queue.length && avail > 0 && !isRest(d)) {
      const v = queue[0], real = v.mins / m.planSpeed;
      // A video longer than a whole day's study time is taken on a day with at least half of it free.
      if (real > avail && avail < real * 0.5 && !(real > capMin && avail >= capMin * 0.5)) break;
      queue.shift(); avail -= real; newTotal += real;
      const room = Math.max(1, dayDiff(d, latest)), sq = Math.min(1, room / PASSES.slice(1).reduce((a, kk) => a + REV[kk].gap, 0));
      revs.push({ due: addDays(d, Math.max(1, Math.round(REV.r1.gap * sq))), v, i: 1 });
      if (!queue.length) finish = d;
    }
    days++;
  }
  return { finish, revPeak, revTotal, newTotal, revLeft: revs.length, lateMax, passDone, passLeft };
}
// Study hours a day (revisions included) needed to finish the first watch by a date.
let needKey = '', needVal = null;
export function hoursNeeded(by = S.settings.target) {
  const key = `${saveVersion}|${today()}|${by}`;
  if (key === needKey) return needVal;
  // Search in quarter hours (2 = 0.5h … 56 = 14h) for the smallest that finishes in time.
  const fits = q => (simulate(q * 15, { until: by }).finish || '9') <= by;
  let lo = 2, hi = 56;
  if (!fits(hi)) { needKey = key; return (needVal = null); }
  if (fits(lo)) { needKey = key; return (needVal = lo / 4); }
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) hi = mid; else lo = mid; }
  needKey = key; return (needVal = hi / 4);
}
// YOUR PACE, the one definition every screen uses: video runtime watched for the first time per
// finished study day since your start date. Today isn't counted until it ends; rest days don't
// count as days, though anything watched on them counts. Finish = that pace from today over the
// first read left at the start of today; late = study days after the deadline.
export function paceInfo() {
  const m = metrics(), st = S.settings, t = m.t;
  const by = {};
  for (const v of VIDS) { const x = prog(v.id).fr; if (x && x.d >= st.start && x.d < t) by[x.d] = (by[x.d] || 0) + v.mins; }
  // missed = finished study days with no first watch; idle = with nothing logged at all (no
  // watch, revision or study session).
  let sum = 0, days = 0, missed = 0, idle = 0;
  for (let d = st.start, g = 0; d < t && g < 4000; d = addDays(d, 1), g++) {
    sum += by[d] || 0;
    if (!isRest(d)) { days++; if (!by[d]) missed++; if (!(m.byDay[d] || m.sessDay[d])) idle++; }
  }
  const perDay = days ? sum / days : 0, left = m.frBase;
  const finish = left <= 0 ? t : perDay > 0 ? deadlineFor(perDay) : null;
  const late = finish && finish > st.target ? studyDays(addDays(st.target, 1), finish) : 0;
  return { perDay, days, missed, idle, watched: sum, finish, late, left };
}
// Duty for a day is either hours (8) or clock times ({ from: '21:00', to: '09:00' }); a shift
// that ends at or before it starts runs past midnight into the next day.
const hhmm = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
export const shiftMins = x => { let n = hhmm(x.to) - hhmm(x.from); if (n <= 0) n += 1440; return n; };
// A day's duty: hours (8), one shift ({ from, to, alarm }) or several shifts (an array of those).
export const shiftsOf = x => Array.isArray(x) ? x : x && typeof x === 'object' ? [x] : [];
export const dutyHours = x => x == null ? null : typeof x === 'number' ? x : shiftsOf(x).reduce((a, y) => a + shiftMins(y), 0) / 60;
// Duty inside calendar day d: its own shifts (up to midnight) plus any of yesterday's that ran past
// midnight. Overlapping shifts count once. segs are minutes from 00:00; hours-only duty has no place.
// Yesterday's attendance, as the hours it ran: your own hours if you gave them, none if missed or on leave.
const hoursIn = a => { const f = hhmm(a.from), n = ((hhmm(a.to) - f + 1440) % 1440) || 1440; return [f, f + n]; };
// How far yesterday's night shift ran into day d, in minutes past midnight (0 = it didn't).
function spillInto(d) {
  const y = addDays(d, -1), a = S.attend?.[y];
  if (a?.s === 'missed' || a?.s === 'leave') return 0;
  if (a?.s === 'in' && a.from && a.to) return Math.max(0, hoursIn(a)[1] - 1440);
  let e = 0; for (const z of shiftsOf(S.duty?.[y])) e = Math.max(e, hhmm(z.from) + shiftMins(z) - 1440); return e;
}
const joinSegs = raw => { raw.sort((a, b) => a[0] - b[0]); const segs = []; for (const r of raw) { const l = segs[segs.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else segs.push([...r]); } return segs; };
export function dutyOn(d) {
  const raw = []; let untimed = 0, entered = false;
  const x = S.duty?.[d];
  if (typeof x === 'number') { untimed = x * 60; entered = true; }
  for (const z of shiftsOf(x)) { const a = hhmm(z.from); raw.push([a, Math.min(1440, a + shiftMins(z))]); entered = true; }
  const sp = spillInto(d); if (sp > 0) { raw.push([0, Math.min(1440, sp)]); entered = true; }
  const segs = joinSegs(raw);
  return { segs, untimed, mins: untimed + segs.reduce((a, [p, q]) => a + q - p, 0), entered };
}
// Probable sleep a night: your average over the last 7 finished nights (a night is filed under the
// day you woke up; today's can still grow), from Apple Health or your check-ins. With no night
// known yet, 24h minus your "hours awake" setting. Whole minutes, so every sum on screen adds up.
export function sleepGuess(t = today()) {
  const n = Array.from({ length: 7 }, (_, i) => S.health?.[addDays(t, -i - 1)]).filter(x => x?.sleep != null);
  if (!n.length) return { mins: Math.round((24 - (S.settings.awake ?? 16)) * 60), nights: 0, health: 0 };
  return { mins: Math.round(n.reduce((a, x) => a + Math.round(x.sleep * 60), 0) / n.length), nights: n.length, health: n.filter(x => x.src === 'health').length };
}
// A day's hours: 24h for future/past days, or the live minutes left until midnight for today.
// Less duty (only upcoming shift time today, untimed prorated), probable sleep (tonight's sleep
// counts on tomorrow once you're awake), and meals/travel/rest (prorated to what's left today).
// Sleep and meals only take what duty leaves, so the parts always add up to `total`; `lost` is the
// sleep and meals a long duty leaves no room for. A day with no duty entered counts as off duty.
// Duty as it went: none on a day you missed or took leave, only the hours you were there when you
// set them (left early, came late), else the planned shifts.
export function dutyNetOn(d) {
  const a = S.attend?.[d];
  if (a?.s === 'missed' || a?.s === 'leave') return { segs: [], untimed: 0, mins: 0, entered: true, off: a.s };
  // Your own hours today, plus what's left of last night's shift (that was yesterday's to answer).
  if (a?.s === 'in' && a.from && a.to) { const [f, e] = hoursIn(a), sp = spillInto(d), segs = joinSegs([[f, Math.min(1440, e)], ...(sp > 0 ? [[0, Math.min(1440, sp)]] : [])]); return { segs, untimed: 0, mins: segs.reduce((x, [p, q]) => x + q - p, 0), entered: true, part: true }; }
  return dutyOn(d);
}
export function dayHours(d, g = sleepGuess(), now = new Date()) {
  const du = dutyNetOn(d), dutyFull = Math.min(1440, Math.round(du.mins)), essSet = Math.round((S.settings.essentials ?? 3) * 60);
  if (d !== iso(now)) {
    const sleep = Math.min(g.mins, 1440 - dutyFull), ess = Math.min(essSet, 1440 - dutyFull - sleep);
    return { d, total: 1440, live: false, entered: du.entered, duty: dutyFull, dutyFull, sleep, ess, free: 1440 - dutyFull - sleep - ess, lost: g.mins - sleep + essSet - ess };
  }
  const nowM = now.getHours() * 60 + now.getMinutes(), total = Math.max(0, 1440 - nowM);
  const segLeft = du.segs.reduce((a, [p, q]) => a + Math.max(0, Math.min(1440, q) - Math.max(nowM, p)), 0);
  const duty = Math.min(total, Math.round(segLeft + du.untimed * (total / 1440)));
  const sleepWant = S.health?.[d]?.sleep != null ? 0 : Math.max(0, g.mins - nowM);
  const sleep = Math.min(sleepWant, total - duty);
  const essWant = Math.round(essSet * (total / 1440));
  const ess = Math.min(essWant, total - duty - sleep);
  return { d, total, live: true, entered: du.entered, duty, dutyFull, sleep, ess, free: total - duty - sleep - ess, lost: sleepWant - sleep + essWant - ess };
}
// Free study time on a day with duty entered (null if none): what the what-ifs plan around.
export const freeMinutes = d => { const x = dayHours(d); return x.entered ? x.free : null; };
// What a day needs in whole minutes (newNeedOn + revNeedOn), so a week's rows add up to its total:
// fresh = new videos (runtime), rev = revisions (their time limits), need = fresh + rev, the figure
// Today shows. watch = what those videos take at your pace, and time = watch + rev: what the day
// takes out of its free hours.
export const dayNeed = d => {
  const fresh = Math.round(newNeedOn(d)), rev = Math.round(revNeedOn(d)), watch = Math.round(fresh / metrics().planSpeed);
  return { fresh, rev, need: fresh + rev, watch, time: watch + rev };
};
// Days from..to: each day's hours (dayHours) and what it needs (dayNeed), and the totals.
export function weekHours(from, to, now = new Date()) {
  const g = sleepGuess(iso(now)), days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push({ ...dayHours(d, g, now), ...dayNeed(d) });
  const sum = k => days.reduce((a, x) => a + x[k], 0);
  return { days, g, total: sum('total'), duty: sum('duty'), sleep: sum('sleep'), ess: sum('ess'), free: sum('free'), lost: sum('lost'), fresh: sum('fresh'), rev: sum('rev'), need: sum('need'), watch: sum('watch'), time: sum('time'), missing: days.filter(x => !x.entered).map(x => x.d) };
}

export const plannedOn = id => Object.keys(S.plan).filter(d => d >= today() && S.plan[d].includes(id)).sort()[0] || null;

/* ---------- roadmap: each stage's hours a day → days → dates, and where each exam falls ---------- */
// Your order: the first read (WOR, BTR, or WOR then BTR) → R1 → R2 … → RN, N = the revisions you
// set (Settings, 4 unless changed, up to 8). The first read is video runtime at what the deadline
// needs a study day (perDay, the same runtime as today's target). Revision stages take their time
// limits (50/35/25/15/12/10/8/6% of runtime), minus what's already done, at the hours a day you
// set. Stages follow one another on study days.
export const roadStages = () => [['fr', `First read · ${srcName()}`], ...PASSES.slice(1).map(k => [k, PLABEL[k]])];
const nthStudy = (from, n) => { let d = from, k = 0, last = null; for (let g = 0; g < 4000 && k < n; d = addDays(d, 1), g++) if (!isRest(d)) { last = d; k++; } return k < n ? null : last; };
const nextStudy = d => { for (let g = 0; g < 8 && isRest(d); g++) d = addDays(d, 1); return d; };
let roadKey = '', roadVal = null;
export function roadmap() {
  const key = `${saveVersion}|${today()}`;
  if (key === roadKey) return roadVal;
  const st = S.settings, m = metrics(), t = m.t, R = st.road || {}, RD = st.roadDates || {};
  // First read starts from what was left at the start of today (the same base as today's target),
  // and runs at exactly what the deadline needs, so Today and Roadmap agree to the minute.
  const frDefault = m.perDay > 0 ? m.perDay / 60 : 2.5;
  // Default revision hours/day follow your first-read real clock hours/day (rounded to 0.5h)
  // unless you've set a custom finish date (roadDates) or custom hours (road) for that round.
  const revDefault = Math.max(1, Math.min(12, Math.round(((m.perDay / (m.planSpeed || 1)) / 60) * 2) / 2 || 3));
  const todayStudy = !isRest(t) && !m.beforeStart;
  const left = (v, k) => { const x = prog(v.id)[k]; return !x || (k === 'fr' && todayStudy && x.d === t); };
  const stageOf = (k, label, atDate = t) => {
    const per = v => k === 'fr' ? v.mins : passBudget(v, k, atDate);
    const total = VIDS.reduce((a, v) => a + per(v), 0);
    const mins = VIDS.reduce((a, v) => a + (left(v, k) ? per(v) : 0), 0);
    if (k !== 'fr' && RD[k] && mins > 0) {
      const target = RD[k];
      const avail = target >= atDate ? studyDays(atDate, target) : 0;
      if (avail > 0) {
        const perDay = mins / avail;
        return { k, label, total, mins, h: perDay / 60, perDay, days: avail, byDate: true, target };
      }
      return { k, label, total, mins, h: Infinity, perDay: Infinity, days: 0, byDate: true, target, dateConflict: true };
    }
    const h = k === 'fr' ? frDefault : R[k] ?? revDefault;
    const days = mins > 0 ? Math.ceil(mins / (h * 60) - 1e-6) : 0;
    const perDay = k === 'fr' ? m.perDay : (days > 0 ? mins / days : 0);
    return { k, label, total, mins, h, perDay, days, byDate: k === 'fr', ...(k === 'fr' ? { needH: frDefault, target: st.target } : {}) };
  };
  // Lay a stage on study days from `cur`; returns the day after it ends.
  const lay = (s, cur) => {
    if (s.dateConflict) { s.from = cur; s.to = s.target; return cur; }
    if (!s.days) { s.from = s.to = null; return cur; }
    if (s.byDate && s.k !== 'fr' && s.target) {
      s.from = nextStudy(cur);
      s.to = s.target;
      return addDays(s.target, 1);
    }
    let d = cur, n = 0, from = null, to = null;
    for (let g = 0; g < 3000 && n < s.days; d = addDays(d, 1), g++) if (!isRest(d)) { if (!from) from = d; to = d; n++; }
    // Every day of the week a rest day: no study days to lay it on (Settings says so), never a crash.
    if (!to) { s.from = s.to = null; s.noDays = true; return cur; }
    s.from = from; s.to = to; return addDays(to, 1);
  };
  // Lay the stages on study days, from today (or your start date, if that's later), passing each
  // stage's start date into passBudget so final-sprint rounds stay consistent with simulate().
  let cur = m.beforeStart ? st.start : t;
  const stages = [];
  for (const [k, label] of roadStages()) {
    const s = stageOf(k, label, cur);
    cur = lay(s, cur);
    stages.push(s);
  }
  // WOR + BTR: WOR comes first, so the first read splits where WOR's runtime runs out.
  const fr = stages[0];
  if (frSource() === 'both') {
    const part = src => VIDS.reduce((a, v) => a + (v.src === src && left(v, 'fr') ? v.mins : 0), 0);
    fr.worLeft = part('wor'); fr.btrLeft = part('btr');
    if (fr.from) {
      const per = fr.h * 60, n = fr.worLeft > 0 ? Math.min(fr.days, Math.ceil(fr.worLeft / per - 1e-6)) : 0;
      fr.worTo = n ? nthStudy(fr.from, n) : null;
      fr.btrFrom = fr.btrLeft <= 0 ? null : !n ? fr.from : n * per - fr.worLeft > 1 ? fr.worTo : nextStudy(addDays(fr.worTo, 1));
      if (fr.btrFrom && fr.to && fr.btrFrom > fr.to) fr.btrFrom = fr.to;
    }
  }
  // Rounds beyond yours (up to 8), at default/custom hours: how many would fit.
  const extra = [];
  for (let i = PASSES.length; i <= MAX_REVS; i++) { const s = stageOf(`r${i}`, PLABEL[`r${i}`], cur); cur = lay(s, cur); extra.push(s); }
  // Where each exam falls: which stages are done by then, and how far into the one in progress.
  const ex = exams().filter(x => x.date >= t).map(x => {
    const done = [], part = [];
    for (const s of stages) {
      if (s.dateConflict) continue;
      if (!s.days || (s.to && s.to < x.date)) { done.push(s.label); continue; }
      if (s.from && s.from < x.date) part.push({ label: s.label, pct: Math.round((studyDays(s.from, addDays(x.date, -1)) / s.days) * 100) });
    }
    return { ...x, done, part, all: done.length === stages.length };
  });
  // Do your revisions fit before the (first) exam? And how many would, at these hours?
  const exam = st.exam, fits = s => !s.dateConflict && (!s.days || (s.to && s.to < exam));
  const end = [...stages].reverse().find(s => s.to && !s.dateConflict)?.to || t;
  let maxFit = 0;
  if (fits(fr)) for (const s of [...stages.slice(1), ...extra]) { if (!fits(s)) break; maxFit++; }
  const ok = stages.every(fits);
  const fit = { n: stages.length - 1, ok, maxFit, end, spare: ok && end < exam ? studyDays(addDays(end, 1), addDays(exam, -1)) : 0,
    over: ok ? 0 : (end >= exam ? studyDays(exam, end) : 0), late: stages.find(s => !fits(s)) || null,
    hasConflict: stages.some(s => s.dateConflict) };
  roadKey = key; roadVal = { stages, extra, exams: ex, end, fit };
  return roadVal;
}

// Distribute R1..Rn evenly across the study days between First Read finish and the day before `examDate`,
// accounting for the 30% final-sprint cut in the last 42 days so every round runs at a steady daily pace.
export function autoFitRoadDates(examDate = S.settings.exam) {
  const R = roadmap(), st = S.settings, m = metrics(), t = m.t;
  const fr = R.stages[0];
  const startCur = fr.to ? addDays(fr.to, 1) : (m.beforeStart ? st.start : t);
  const lastDay = addDays(examDate, -1);
  const avail = lastDay >= startCur ? studyDays(startCur, lastDay) : 0;
  const revKeys = PASSES.slice(1);
  if (avail <= 0 || !revKeys.length) return null;

  const todayStudy = !isRest(t) && !m.beforeStart;
  const left = (v, k) => { const x = prog(v.id)[k]; return !x || (k === 'fr' && todayStudy && x.d === t); };
  const minsAt = (k, atDate) => VIDS.reduce((a, v) => a + (left(v, k) ? passBudget(v, k, atDate) : 0), 0);

  // Two-pass allocation so rounds landing within 42 days of exam get the 30% sprint cut in their share.
  let estStarts = Object.fromEntries(revKeys.map(k => [k, startCur]));
  let alloc = [];
  for (let pass = 0; pass < 2; pass++) {
    const items = revKeys.map(k => ({ k, mins: minsAt(k, estStarts[k]) })).filter(x => x.mins > 0);
    if (!items.length) return { dates: {}, perDayMin: 0 };
    const totMins = items.reduce((a, x) => a + x.mins, 0);
    const days = items.map(x => Math.max(1, Math.round((x.mins / totMins) * avail)));
    let diff = avail - days.reduce((a, d) => a + d, 0);
    // Adjust largest stage(s) so total study days match `avail` exactly.
    while (diff !== 0) {
      const idx = diff > 0
        ? days.reduce((best, _, i) => items[i].mins / days[i] > items[best].mins / days[best] ? i : best, 0)
        : days.reduce((best, d, i) => (d > 1 && items[i].mins / d < items[best].mins / days[best]) ? i : best, days.findIndex(d => d > 1));
      if (idx < 0) break;
      days[idx] += diff > 0 ? 1 : -1;
      diff += diff > 0 ? -1 : 1;
    }
    let cur = startCur;
    alloc = [];
    for (let i = 0; i < items.length; i++) {
      estStarts[items[i].k] = cur;
      const to = nthStudy(cur, days[i]);
      alloc.push({ k: items[i].k, mins: items[i].mins, days: days[i], to });
      cur = to ? addDays(to, 1) : cur;
    }
  }
  const dates = {};
  let totalMins = 0, totalDays = 0;
  for (const a of alloc) {
    if (a.to) dates[a.k] = a.to;
    totalMins += a.mins;
    totalDays += a.days;
  }
  return { dates, perDayMin: totalDays > 0 ? totalMins / totalDays : 0 };
}

// The deadline that a first-read pace of `perDayMin` minutes of video runtime per study day
// gives: the study day on which what's left (from the start of today) runs out.
export function deadlineFor(perDayMin) {
  const fr = roadmap().stages[0];
  if (!(fr.mins > 0) || !(perDayMin > 0)) return null;
  let n = Math.ceil(fr.mins / perDayMin - 1e-6), d = fr.from || today(), last = null;
  for (let g = 0; g < 4000 && n > 0; d = addDays(d, 1), g++) if (!isRest(d)) { last = d; n--; }
  return n > 0 ? null : last; // beyond ~11 years: no date
}

/* ---------- phases from now to the exam ---------- */
export function phases() {
  // The phases follow the roadmap's stages (your first read, your number of revisions, your hours a day).
  const st = S.settings, exam = st.exam, R = roadmap().stages, t = today(), src = frSource();
  const fr = R[0], revs = R.slice(1), n = revs.length;
  const p1end = fr.to || addDays(t, -1);
  const count = s => VIDS.filter(v => v.src === s).length;
  // Goal ids from before revisions could be changed keep their ticks.
  const gid = k => ({ r1: 'p2-r1', r2: 'p3-r2', r3: 'p3-r3', r4: 'p4-r4' })[k] || `rev-${k}`;
  const notes = src === 'both' ? 'the combined notes' : 'your notes';
  const daily = [['p1-reviews', 'Clear Anki reviews every day (FSRS, ~0.90 retention)'], ['p1-pyq', 'Do the previous-year questions for each subject after its last video']];
  const sprint = [['p4-diary', 'Go through the whole mistakes diary twice'], ['p4-gt', 'A grand test every 3 days, at exam time of day'], ['p4-sleep', 'Fix sleep to the exam schedule in the last 2 weeks']];
  const segs = [];
  if (src === 'btr') {
    segs.push({ name: 'BTR first read', to: p1end,
      blurb: 'Watch every CoreBTR video once and make your notes from it the same day. Revisions come after, from those notes.',
      goals: [['p1-btr', `Finish all ${count('btr')} BTR videos`], ['p1-notes', 'Make notes for each video on the day you watch it'], ...daily] });
  } else {
    // With BTR after it, WOR ends where its runtime runs out (or, once done, on its last watch).
    const worEnd = src !== 'both' ? p1end : fr.worTo || VIDS.filter(v => v.src === 'wor').reduce((a, v) => { const d = prog(v.id).fr?.d; return d && d > a && d < t ? d : a; }, '') || addDays(t, -1);
    segs.push({ name: 'WOR first read', to: worEnd,
      blurb: 'Watch every Marrow WOR video once and unsuspend its Anki cards the same day.',
      goals: [['p1-wor', `Finish all ${count('wor')} WOR videos`], ['p1-anki', 'Unsuspend Anki cards for each video on the day you watch it'], ...daily] });
    if (src === 'both') segs.push({ name: 'BTR first read', to: p1end,
      blurb: 'Second source. Add what BTR has to your WOR notes, so every revision is from one combined set.',
      goals: [['p2-btr', `Finish all ${count('btr')} BTR videos`], ['p3-merge', 'Combine BTR points into your notes, subject by subject']] });
  }
  // R1 starts the day after the first read ends, so rest days between the two (or today, once the
  // first read is done) belong to it rather than to no phase at all.
  const r1 = revs[0], last = revs[n - 1];
  if (n === 1) {
    segs.push({ name: 'R1 + final sprint', from: addDays(p1end, 1), to: r1.to,
      blurb: `One revision of every subject from ${notes}, with previous-year questions, the mistakes diary and tests every few days. Nothing new.`,
      goals: [[gid('r1'), `R1 of every subject, from ${notes}`], ['p2-pyq', 'Previous-year questions for every subject, topic-wise'], ...sprint] });
  } else {
    segs.push({ name: 'R1 + PYQs', from: addDays(p1end, 1), to: r1.to,
      blurb: `First revision of every subject from ${notes}, with its previous-year questions topic-wise.`,
      goals: [[gid('r1'), `R1 of every subject, from ${notes}`], ['p2-pyq', 'Previous-year questions for every subject, topic-wise'], ['p2-gt', 'One grand test a month, reviewed within 24 hours']] });
    if (n >= 3) {
      const mid = revs.slice(1, -1);
      segs.push({ name: `${mid.length > 1 ? `R2–R${n - 1}` : 'R2'} + grand tests`, from: mid[0].from, to: mid[mid.length - 1].to,
        blurb: `Revise from ${notes}, weak subjects first. Test weekly, then twice a week; reviewing each test matters more than taking it.`,
        goals: [...mid.map(s => [gid(s.k), `${s.label} of every subject${s.k === 'r3' ? ' (weak ones first)' : ''}`]), ['p3-gt', 'A grand test every week, then two a week'], ['p3-review', 'Log every wrong answer in the mistakes diary']] });
    }
    segs.push({ name: `${last.label} + final sprint`, from: last.from, to: last.to,
      blurb: 'Fast revision, mistakes diary, and tests every few days. Nothing new.',
      goals: [[gid(last.k), `${last.label}: last fast pass of everything`], ...sprint] });
  }
  // Each phase starts where its stage starts (or the day after the one before ends); keep them in
  // order even when a stage is already done or has no days. The last runs to the exam.
  const starts = [];
  segs.forEach((s, i) => {
    let d = i === 0 ? st.start : s.from || addDays(segs[i - 1].to || starts[i - 1], 1);
    if (i && d <= starts[i - 1]) d = addDays(starts[i - 1], 1);
    starts.push(d);
  });
  return segs.map((s, i) => ({ id: `p${i + 1}`, name: s.name, blurb: s.blurb, goals: s.goals, start: starts[i],
    end: i < segs.length - 1 ? addDays(starts[i + 1], -1) : s.to && s.to > exam ? s.to : exam }));
}
// All your exams, soonest first: the first exam (the plan aims here) plus any later ones.
export function exams() {
  const st = S.settings;
  return [{ name: st.examName || 'NEET PG', date: st.exam, main: true }, ...(st.exams || []).filter(x => x.date)].sort((a, b) => a.date.localeCompare(b.date));
}
export const nextExam = (t = today()) => exams().find(x => x.date >= t) || null;
export const currentPhase = (t = today()) => phases().find(p => t >= p.start && t <= p.end) || (t < S.settings.start ? phases()[0] : null);

/* ---------- tests ---------- */
export function testScore(t) {
  const n = +t.n, c = +t.c, w = +t.w;
  const score = 4 * c - w, max = 4 * n;
  return { score, max, frac: max ? score / max : 0, acc: c + w ? c / (c + w) : 0, skipped: Math.max(0, n - c - w) };
}

/* ---------- Anki search ---------- */
// Every video gets its own Anki tag, PG27::01_Anatomy::02_Embryology_Part_1 (added in Anki with
// tools/anki_apply_tags.py). Until that's done in Anki, searches fall back to the draft tags.
export const ANKI = window.ANKI || null;
const tagWord = s => s.replace(/&/g, 'and').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
export function pgTag(v) {
  const si = D.subjects.indexOf(v.subject) + 1, n = v.id.split('-').pop();
  return `PG27::${String(si).padStart(2, '0')}_${tagWord(v.subject)}::${n}_${tagWord(v.title)}`;
}
const pgPrefix = v => pgTag(v).replace(/::(\d+)_[^:]*$/, '::$1_*');
export const usePg = () => !!(ANKI && S.settings.ankiTagged);
// Without the PG27 tags in Anki, searches use your own tags that hold this video's cards
// (from the export), falling back to the sheet's draft tags.
export const vTags = v => {
  if (usePg() && v.src !== 'btr') return [pgPrefix(v)];
  const a = ANKI?.videos[v.id];
  const terms = [...(a?.top || []).slice(0, 8).map(t => t[0]), ...(a?.decks || []).map(d => 'deck:' + d[0])];
  return terms.length ? terms : (v.tags || []);
};
export const ankiOf = v => ANKI?.videos[v.id] || null;
export const ankiQuery = (tags, onlySuspended) => {
  tags = tags.flatMap(t => typeof t === 'string' ? [t] : vTags(t));
  if (!tags.length) return '';
  // Entries starting "deck:" search a deck (and its subdecks); everything else is a tag.
  const esc = t => t.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const q = tags.map(t => t.startsWith('deck:') ? `"deck:${esc(t.slice(5))}"` : `"tag:${esc(t)}"`).join(' OR ');
  return onlySuspended ? `(${q}) is:suspended` : q;
};

// Parse a CoreBTR video list (JSON array/object, or CSV/TSV lines: subject, title, runtime[, chapters])
// using the exact same subject aliases and btr-<subj>-NN ids as tools/build_btr.py.
const BTR_ALIAS = {
  anat: 'Anatomy', biochem: 'Biochemistry', bio: 'Biochemistry', physio: 'Physiology',
  pharma: 'Pharmacology', pharmac: 'Pharmacology', micro: 'Microbiology', patho: 'Pathology', path: 'Pathology',
  psm: 'Community Medicine', spm: 'Community Medicine', communitymedicine: 'Community Medicine', cm: 'Community Medicine',
  fmt: 'Forensic Medicine', fm: 'Forensic Medicine', forensic: 'Forensic Medicine', forensicmedicine: 'Forensic Medicine',
  ophthal: 'Ophthalmology', ophtha: 'Ophthalmology', eye: 'Ophthalmology', ent: 'ENT',
  anaesthesia: 'Anaesthesia', anesthesia: 'Anaesthesia', anaes: 'Anaesthesia', anes: 'Anaesthesia',
  derma: 'Dermatology', derm: 'Dermatology', psych: 'Psychiatry', radio: 'Radiology',
  med: 'Medicine', surg: 'Surgery', ortho: 'Orthopaedics', orthopedics: 'Orthopaedics',
  peds: 'Paediatrics', paeds: 'Paediatrics', pediatrics: 'Paediatrics',
  obgy: 'Obstetrics & Gynaecology', obg: 'Obstetrics & Gynaecology', obgyn: 'Obstetrics & Gynaecology', og: 'Obstetrics & Gynaecology',
  obstetricsgynaecology: 'Obstetrics & Gynaecology', obstetricsandgynaecology: 'Obstetrics & Gynaecology', obstetricsgynecology: 'Obstetrics & Gynaecology',
  gynaecology: 'Obstetrics & Gynaecology', obstetrics: 'Obstetrics & Gynaecology',
};
const btrSlug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const btrSubject = raw => {
  const k = btrSlug(raw);
  return D.subjects.find(s => btrSlug(s) === k) || BTR_ALIAS[k] || null;
};
const btrMinutes = raw => {
  const x = String(raw ?? '').trim().replace(/\s*(min|mins|m)$/i, '');
  if (!x) return NaN;
  if (x.includes(':')) {
    const p = x.split(':').map(Number);
    while (p.length < 3) p.unshift(0);
    return Math.round((p[0] * 60 + p[1] + p[2] / 60) * 10) / 10;
  }
  const hm = x.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m?)?$/i);
  if (hm && /[hm]/i.test(x) && (hm[1] || hm[2])) return Math.round(((+hm[1] || 0) * 60 + (+hm[2] || 0)) * 10) / 10;
  return Math.round(parseFloat(x) * 10) / 10;
};
const csvCells = line => {
  const sep = line.includes('\t') ? '\t' : ',';
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === sep && !q) { out.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
};
export function parseBtrText(txt) {
  const raw = String(txt || '').trim();
  if (!raw) throw new Error('Paste or pick a CSV/JSON list of CoreBTR videos.');
  let rows = [];
  if (raw.startsWith('{') || raw.startsWith('[')) {
    const parsed = JSON.parse(raw);
    rows = Array.isArray(parsed) ? parsed : (parsed.videos || []);
  } else {
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
    const cells = lines.map(csvCells);
    const head = cells[0]?.map(btrSlug) || [];
    const hasHead = head.includes('title') || head.includes('subject') || head.includes('mins') || head.includes('duration') || head.includes('runtime');
    const si = hasHead ? Math.max(0, head.indexOf('subject')) : 0;
    const ti = hasHead ? (head.indexOf('title') >= 0 ? head.indexOf('title') : 1) : 1;
    const mi = hasHead ? [head.indexOf('mins'), head.indexOf('runtime'), head.indexOf('duration'), 2].find(i => i >= 0) : 2;
    const ci = hasHead ? head.indexOf('chapters') : 3;
    for (const r of cells.slice(hasHead ? 1 : 0)) {
      if (r.length < 3 || !r[ti]) continue;
      rows.push({ subject: r[si], title: r[ti], mins: r[mi], chapters: ci >= 0 ? r[ci] : '' });
    }
  }
  const counts = {}, videos = [];
  for (let idx = 0; idx < rows.length; idx++) {
    const r = rows[idx], title = String(r.title || '').trim();
    if (!title) continue;
    const s = btrSubject(r.subject);
    if (!s) throw new Error(`Row ${idx + 1}: unknown subject "${r.subject}"`);
    const m = typeof r.mins === 'number' ? Math.round(r.mins * 10) / 10 : btrMinutes(r.mins ?? r.runtime ?? r.duration);
    if (!(m > 0)) throw new Error(`Row ${idx + 1} ("${title}"): invalid runtime "${r.mins ?? ''}"`);
    counts[s] = (counts[s] || 0) + 1;
    const id = r.id && String(r.id).startsWith('btr-') ? String(r.id) : `btr-${btrSlug(s).slice(0, 6)}-${String(counts[s]).padStart(2, '0')}`;
    const v = { id, subject: s, title, mins: m, sheetMins: m, src: 'btr', block: null, tags: Array.isArray(r.tags) ? r.tags : [], notes: String(r.notes || '') };
    if (Array.isArray(r.chapters)) v.chapters = r.chapters;
    else if (typeof r.chapters === 'string' && r.chapters.trim()) {
      v.chapters = r.chapters.split('|').map(c => c.trim()).filter(c => c.includes(' ')).map(c => { const j = c.indexOf(' '); return [c.slice(0, j), c.slice(j + 1).trim()]; });
    }
    videos.push(v);
  }
  if (!videos.length) throw new Error('No CoreBTR videos found. Use: subject, title, mins');
  return videos;
}

