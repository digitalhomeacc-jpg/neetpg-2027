// State, dates and the numbers every screen is built on.

export const D = window.WOR;
export const VIDS = D.videos;
for (const v of VIDS) v.sheetMins = v.mins;
export const BY = Object.fromEntries(VIDS.map(v => [v.id, v]));
export const SUBJECTS = D.subjects.filter(s => VIDS.some(v => v.subject === s));
// First read + 4 revisions.
export const PASSES = ['fr', 'r1', 'r2', 'r3', 'r4'];
export const PLABEL = { fr: 'First watch', r1: 'R1', r2: 'R2', r3: 'R3', r4: 'R4' };
// Each revision gets less time than the last, and comes after a longer gap.
// budget = share of the video's runtime; gap = days after the previous pass.
export const REV = {
  r1: { budget: 0.50, gap: 3 },
  r2: { budget: 0.35, gap: 10 },
  r3: { budget: 0.25, gap: 30 },
  r4: { budget: 0.15, gap: 60 },
};
// "By subject" mode: a subject's next round opens this many days after its previous round
// finished for every video of that subject (R1 once the whole subject is watched).
export const BLOCK_GAP = { r1: 2, r2: 14, r3: 30, r4: 45 };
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
export const subjHue = s => Math.round((SUBJECTS.indexOf(s) * 360 / SUBJECTS.length + 155) % 360);
export const subjDot = s => `<i class="dot" style="--h:${subjHue(s)}"></i>`;

/* ---------- state ---------- */
function defaults() {
  // A fresh install starts empty; the welcome screen sets the dates.
  const t = iso(new Date());
  return {
    v: 2,
    onboarded: false,
    settings: { start: t, target: addDays(t, 75), exam: '2027-08-29', rest: [0], speed: 1.5, theme: 'auto', questions: 200, minPct: 0.5, revCap: 120, breath: 120, marrowUrl: 'https://www.marrow.com/', revMode: 'block', revDaily: 90, revRest: 0 },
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
    revTime: {},   // date -> minutes for revision that day (else the default)
    blocks: {},    // day -> planned study blocks [{ id, from: 'HH:MM', mins, kind, ids, note }]
    mastery: {},   // concept id -> 'S' strong, 'h' shaky, 'W' weak
    pytLinks: {},  // PYT key -> {vid, ch} you linked (null = you unlinked it)
    runtimes: {},  // video id -> runtime in minutes you corrected (from Marrow)
    badges: {},    // achievement id -> date unlocked
    ui: { tab: 'today', subject: null, q: '', whatif: null, phase: null },
  };
}
export function mergeState(raw) {
  const base = defaults();
  if (!raw) return base;
  return {
    ...base, ...raw, v: 2,
    onboarded: raw.onboarded ?? true, // anyone who used the app before this screen existed skips it
    settings: { ...base.settings, ...raw.settings },
    ui: { ...base.ui, ...raw.ui },
    tests: raw.tests || [], mistakes: raw.mistakes || [], days: raw.days || {}, goals: raw.goals || {},
    sessions: raw.sessions || [], badges: raw.badges || {}, plan: raw.plan || {}, notes: raw.notes || {}, pins: raw.pins || [], health: raw.health || {}, reflect: raw.reflect || {}, pairs: raw.pairs || [], rehearsals: raw.rehearsals || [], runtimes: raw.runtimes || {}, duty: raw.duty || {}, revTime: raw.revTime || {}, pytLinks: raw.pytLinks || {}, mastery: raw.mastery || {}, blocks: raw.blocks || {},
  };
}
function load() {
  try { return mergeState(JSON.parse(localStorage.getItem(KEY))); } catch { return defaults(); }
}
export let S = load();
// A corrected runtime replaces the sheet's everywhere: plans, revision limits, totals.
export function applyRuntimes() { for (const v of VIDS) v.mins = S.runtimes?.[v.id] || v.sheetMins; }
applyRuntimes();
export function replaceState(n) { S = n; save(); }
export function resetProgress() {
  const keep = S.settings, hist = S.history; S = defaults(); S.settings = keep; S.history = hist; S.onboarded = true; save();
}
let saveVersion = 0;
const saveHooks = [];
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
  // A test alarm from Settings, a few minutes ahead.
  if (st.testAlarm && Date.parse(st.testAlarm.at) > now) out.push({ id: `${iso(new Date(st.testAlarm.at))}|test|${st.testAlarm.at}`, at: st.testAlarm.at, local: (() => { const a = new Date(st.testAlarm.at); return `${iso(a)} ${pad(a.getHours())}:${pad(a.getMinutes())}`; })(), label: 'PG 2027 test alarm' });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
export function save() {
  saveVersion++;
  applyRuntimes();
  try { S.alarmsOut = alarmsOut(); } catch { /* never block saving */ }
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

// Smoothing: when too many revisions land on one day, move some R2–R4 up to a quarter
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
export const blockMode = () => (S.settings.revMode || 'block') === 'block';
// Minutes for revision on a day: what you set for that day, else your default.
export function revTimeOn(d) {
  if (S.revTime?.[d] != null) return S.revTime[d];
  return isRest(d) ? (S.settings.revRest ?? 0) : (S.settings.revDaily ?? 90);
}
export const passBudget = (v, k, d) => Math.max(2, Math.round(v.mins * REV[k].budget * (dayDiff(d, S.settings.exam) <= 42 ? 0.7 : 1)));
// Lays revisions out day by day. Each subject goes round by round (R1 for all its videos,
// then later R2 …); a round opens BLOCK_GAP days after the previous round finished for the
// whole subject. Each day takes items, oldest open round first, until its revision time is
// used. With `watch` (a queue of videos still to watch and a function for the day's new-video
// time) it also plays out future first watches — that's the what-if simulation.
export function runBlocks({ from, until, revCap, watch = null, record = false }) {
  const st = S.settings, done = {}, last = {};
  for (const v of VIDS) { const p = prog(v.id); let i = -1; for (const k of PASSES) if (p[k]) i = PASSES.indexOf(k); done[v.id] = i; if (i >= 0) last[v.id] = p[PASSES[i]].d; }
  const subjVids = Object.fromEntries(SUBJECTS.map(s => [s, VIDS.filter(v => v.subject === s)]));
  const openAt = {};   // subject -> { r, at } the next round and the date it opens
  const refresh = s => {
    const vs = subjVids[s], r = Math.min(...vs.map(v => done[v.id])) + 1;
    if (r < 1 || r >= PASSES.length) { delete openAt[s]; return; }
    const prevDone = vs.reduce((a, v) => (last[v.id] && last[v.id] > a ? last[v.id] : a), '');
    // Videos already revised ahead for this round don't hold it back.
    openAt[s] = { r, at: addDays(prevDone || from, BLOCK_GAP[PASSES[r]]) };
  };
  SUBJECTS.forEach(refresh);
  const due = {}, passDone = {}, passLeft = {};
  for (const k of PASSES.slice(1)) { passLeft[k] = VIDS.filter(v => done[v.id] < PASSES.indexOf(k)).length; if (!passLeft[k]) passDone[k] = from; }
  let finish = VIDS.every(v => done[v.id] >= 0) ? from : null, revTotal = 0, newTotal = 0, revPeak = 0;
  const queue = watch ? [...watch.queue] : [];
  for (let d = from, g = 0; d <= until && g < 1500; d = addDays(d, 1), g++) {
    let cap = revCap(d), used = 0;
    for (;;) {
      const open = Object.entries(openAt).filter(([, o]) => o.at <= d).sort((a, b) => a[1].at.localeCompare(b[1].at) || a[1].r - b[1].r || SUBJECTS.indexOf(a[0]) - SUBJECTS.indexOf(b[0]));
      if (!open.length) break;
      const [s, o] = open[0], k = PASSES[o.r];
      const v = subjVids[s].find(x => done[x.id] === o.r - 1);
      if (!v) { refresh(s); continue; }
      const b = passBudget(v, k, d);
      if (cap - used < b && !(cap - used >= b * 0.5)) break;
      used += b; done[v.id] = o.r; last[v.id] = d;
      if (record && !due[v.id]) due[v.id] = { k, due: d, budget: b };
      if (--passLeft[k] === 0) passDone[k] = d;
      if (subjVids[s].every(x => done[x.id] >= o.r)) refresh(s);
    }
    revTotal += used; revPeak = Math.max(revPeak, used);
    if (watch && !isRest(d)) {
      let avail = watch.newCap(d, used);
      while (queue.length && avail > 0) {
        const v = queue[0], real = v.mins / watch.speed;
        if (real > avail && avail < real * 0.5) break;
        queue.shift(); avail -= real; newTotal += real; done[v.id] = 0; last[v.id] = d;
        if (subjVids[v.subject].every(x => done[x.id] >= 0)) refresh(v.subject);
        if (!queue.length) finish = d;
      }
    }
    if (!watch && !Object.keys(openAt).length) break;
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
    // Its subject hasn't finished the round before (or isn't fully watched yet).
    return { k, due: null, waiting: true, gap: 0, prev: prev.d, budget, overdue: -999 };
  }
  return { k, due: plan.due, gap: dayDiff(prev.d, plan.due), prev: prev.d, budget, overdue: dayDiff(plan.due, t), block: true };
}

export function revInfo(v, t = today()) {
  if (blockMode()) return blockRev(v, t);
  const r = rawRev(v, t);
  if (!r?.k) return r;
  const adj = smoothing(today())[v.id];
  if (adj && adj.k === r.k && !r.pulled) {
    r.due = adj.due; r.moved = adj.from; r.overdue = dayDiff(r.due, t);
    const on = r.due > t ? r.due : t; r.budget = passBudget(v, r.k, on); r.tight = dayDiff(on, S.settings.exam) <= 42;
  }
  return r;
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
// Lectures you've planned for a day go on that day. Planned ones you didn't get to
// carry over to the front of the queue. Days you haven't planned are filled with
// suggestions in sheet order, up to the day's share of video runtime (realPerDay, in runtime;
// each item's `real` is its runtime too).
export function forecast(m, realPerDay = m.perDay) {
  const t = m.t, days = [];
  const watched = id => !!prog(id).fr;
  const plannedAhead = new Set();
  for (const [d, ids] of Object.entries(S.plan)) if (d >= t) for (const id of ids) if (BY[id] && !watched(id)) plannedAhead.add(id);
  const carried = [];
  for (const d of Object.keys(S.plan).sort()) if (d < t) for (const id of S.plan[d]) if (BY[id] && !watched(id) && !plannedAhead.has(id) && !carried.includes(id)) carried.push(id);
  const pool = [...carried.map(id => BY[id]), ...VIDS.filter(v => !watched(v.id) && !plannedAhead.has(v.id) && !carried.includes(v.id))];
  let ahead = plannedAhead.size;
  for (let d = t, guard = 0; (pool.length || ahead) && guard < 1500; d = addDays(d, 1), guard++) {
    const rest = isRest(d) || d < S.settings.start;
    const mine = (S.plan[d] || []).filter(id => BY[id] && !watched(id));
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
    // Each day: up to that day's revision time for revisions (by subject), the rest of the
    // day's hours for new videos.
    const dayCap = d => { if (isRest(d) || d < S.settings.start) return 0; const cap = d === t ? Math.max(0, capMin - m.realToday) : capMin; return Math.min(cap, freeMinutes(d) ?? cap); };
    const revCap = d => isRest(d) ? Math.min(revTimeOn(d), freeMinutes(d) ?? revTimeOn(d)) : Math.min(revTimeOn(d), dayCap(d));
    const queue = forecast(m, Math.max(30, capMin) * m.planSpeed).flatMap(d => d.items.map(x => x.v)); // the order lectures come in (runtime a day at this pace)
    const r = runBlocks({ from: t, until, revCap, watch: { queue, speed: m.planSpeed, newCap: (d, used) => Math.max(0, dayCap(d) - used) } });
    return { finish: r.finish, revPeak: r.revPeak, revTotal: r.revTotal, newTotal: r.newTotal, revLeft: Object.values(r.passLeft).reduce((a, x) => a + x, 0), lateMax: 0, passDone: r.passDone, passLeft: r.passLeft };
  }
  const revs = [];
  for (const v of VIDS) { const r = rawRev(v, t); if (r?.k) revs.push({ due: r.due, v, i: PASSES.indexOf(r.k) }); }
  const queue = forecast(m, Math.max(30, capMin) * m.planSpeed).flatMap(d => d.items.map(x => x.v)); // the order lectures come in (runtime a day at this pace)
  // When each round (R1…R4) is done for every video. Rounds already complete count from today.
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
      if (real > avail && avail < real * 0.5) break;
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
export function dutyOn(d) {
  const raw = []; let untimed = 0, entered = false;
  const x = S.duty?.[d], y = S.duty?.[addDays(d, -1)];
  if (typeof x === 'number') { untimed = x * 60; entered = true; }
  for (const z of shiftsOf(x)) { const a = hhmm(z.from); raw.push([a, Math.min(1440, a + shiftMins(z))]); entered = true; }
  for (const z of shiftsOf(y)) { const end = hhmm(z.from) + shiftMins(z) - 1440; if (end > 0) { raw.push([0, end]); entered = true; } }
  raw.sort((a, b) => a[0] - b[0]);
  const segs = [];
  for (const r of raw) { const l = segs[segs.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else segs.push([...r]); }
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
export function dayHours(d, g = sleepGuess(), now = new Date()) {
  const du = dutyOn(d), dutyFull = Math.min(1440, Math.round(du.mins)), essSet = Math.round((S.settings.essentials ?? 3) * 60);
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
// Your order: first read → R1 → BTR → R2 → R3 → R4. The first read is video runtime at what the
// deadline needs a study day (perDay, the same runtime as today's target). Revision stages take
// their time limits (50/35/25/15% of runtime), minus what's already done, at the hours a day you
// set; BTR has no runtimes yet, so it's set in days. Stages follow one another on study days.
export const ROAD = [['fr', 'First read'], ['r1', 'R1'], ['btr', 'BTR'], ['r2', 'R2'], ['r3', 'R3'], ['r4', 'R4']];
let roadKey = '', roadVal = null;
export function roadmap() {
  const key = `${saveVersion}|${today()}`;
  if (key === roadKey) return roadVal;
  const st = S.settings, m = metrics(), t = m.t, R = st.road || {};
  // First read starts from what was left at the start of today (the same base as today's target),
  // and by default runs at exactly what the deadline needs, so both screens agree to the minute.
  const frDefault = m.perDay > 0 ? m.perDay / 60 : 2.5;
  const todayStudy = !isRest(t) && !m.beforeStart;
  const stages = ROAD.map(([k, label]) => {
    if (k === 'btr') return { k, label, days: Math.max(0, Math.round(R.btr ?? st.btrDays ?? 55)), mins: null, h: null };
    // First read: video runtime. Revisions: the same per-lecture limit the rest of the app uses
    // (passBudget: 50/35/25/15% of runtime in real minutes, rounded, at least 2 min).
    const per = v => k === 'fr' ? v.mins : passBudget(v, k, t);
    const total = VIDS.reduce((a, v) => a + per(v), 0);
    const left = v => { const x = prog(v.id)[k]; return !x || (k === 'fr' && todayStudy && x.d === t); };
    const mins = VIDS.reduce((a, v) => a + (left(v) ? per(v) : 0), 0);
    // First read always runs at what your deadline needs (its slider is a what-if; only its button moves the deadline),
    // so the roadmap, Today's target and the phases can never disagree.
    const h = k === 'fr' ? frDefault : R[k] ?? 3;
    // Whole study days; the tiny tolerance stops float rounding from adding a phantom day.
    return { k, label, total, mins, h, days: mins > 0 ? Math.ceil(mins / (h * 60) - 1e-6) : 0, ...(k === 'fr' ? { needH: frDefault } : {}) };
  });
  // Lay the stages on study days, from today (or your start date, if that's later).
  let cur = m.beforeStart ? st.start : t;
  for (const s of stages) {
    if (!s.days) { s.from = s.to = null; continue; }
    let d = cur, n = 0, from = null, to = null;
    for (let g = 0; g < 3000 && n < s.days; d = addDays(d, 1), g++) if (!isRest(d)) { if (!from) from = d; to = d; n++; }
    s.from = from; s.to = to; cur = addDays(to, 1);
  }
  // Where each exam falls: which stages are done by then, and how far into the one in progress.
  const ex = exams().filter(x => x.date >= t).map(x => {
    const done = [], part = [];
    for (const s of stages) {
      if (!s.days || (s.to && s.to < x.date)) { done.push(s.label); continue; }
      if (s.from && s.from < x.date) part.push({ label: s.label, pct: Math.round((studyDays(s.from, addDays(x.date, -1)) / s.days) * 100) });
    }
    return { ...x, done, part, all: done.length === stages.length };
  });
  roadKey = key; roadVal = { stages, exams: ex, end: [...stages].reverse().find(s => s.to)?.to || t };
  return roadVal;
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
  // The phases follow the roadmap's stages (your order and your hours a day).
  const st = S.settings, exam = st.exam, R = roadmap().stages, by = k => R.find(s => s.k === k);
  const t = today(), fr = by('fr'), r1 = by('r1'), btr = by('btr'), r2 = by('r2'), r3 = by('r3'), r4 = by('r4');
  const p1end = fr.to || addDays(t, -1);
  // R1's phase starts the day after the first read ends, so rest days between the two (or today,
  // once the first read is done) belong to it rather than to no phase at all.
  let p2start = addDays(p1end, 1), p3start = btr.from || addDays(r1.to || p2start, 1);
  let p4start = r2.from || addDays(btr.to || p3start, 1), p5start = r4.from || addDays(r3.to || p4start, 1);
  // Keep them in order even when a stage is already done or has no days.
  if (p3start <= p2start) p3start = addDays(p2start, 1);
  if (p4start <= p3start) p4start = addDays(p3start, 1);
  if (p5start <= p4start) p5start = addDays(p4start, 1);
  const p5end = r4.to && r4.to > exam ? r4.to : exam;
  return [
    { id: 'p1', name: 'WOR first read', start: st.start, end: p1end < st.start ? st.start : p1end,
      blurb: 'Watch every Marrow WOR video once and unsuspend its Anki cards the same day.',
      goals: [['p1-wor', 'Finish all 271 WOR videos'], ['p1-anki', 'Unsuspend Anki cards for each video on the day you watch it'], ['p1-reviews', 'Clear Anki reviews every day (FSRS, ~0.90 retention)'], ['p1-pyq', 'Do the previous-year questions for each subject after its last video']] },
    { id: 'p2', name: 'R1 + PYQs', start: p2start, end: addDays(p3start, -1),
      blurb: 'First revision of every subject, with its previous-year questions topic-wise.',
      goals: [['p2-r1', 'R1 of every subject'], ['p2-pyq', 'Previous-year questions for every subject, topic-wise'], ['p2-gt', 'One grand test a month, reviewed within 24 hours']] },
    { id: 'p3', name: 'BTR', start: p3start, end: addDays(p4start, -1),
      blurb: 'Second source. Add what BTR has to your WOR notes, so R2 onwards is one combined set.',
      goals: [['p2-btr', 'Finish BTR videos'], ['p3-merge', 'Combine BTR points into your notes, subject by subject']] },
    { id: 'p4', name: 'R2/R3 + grand tests', start: p4start, end: addDays(p5start, -1),
      blurb: 'Revise from the combined notes. Test weekly, then twice a week; reviewing each test matters more than taking it.',
      goals: [['p3-r2', 'R2 of every subject'], ['p3-r3', 'R3 of every subject (weak ones first)'], ['p3-gt', 'A grand test every week, then two a week'], ['p3-review', 'Log every wrong answer in the mistakes diary']] },
    { id: 'p5', name: 'R4 + final sprint', start: p5start, end: p5end,
      blurb: 'Fast revision, mistakes diary, and tests every few days. Nothing new.',
      goals: [['p4-r4', 'R4: last fast pass of everything'], ['p4-diary', 'Go through the whole mistakes diary twice'], ['p4-gt', 'A grand test every 3 days, at exam time of day'], ['p4-sleep', 'Fix sleep to the exam schedule in the last 2 weeks']] },
  ];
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
  if (usePg()) return [pgPrefix(v)];
  const a = ANKI?.videos[v.id];
  const terms = [...(a?.top || []).slice(0, 8).map(t => t[0]), ...(a?.decks || []).map(d => 'deck:' + d[0])];
  return terms.length ? terms : v.tags;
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

