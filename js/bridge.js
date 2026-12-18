// DayPulse ⇄ PG27, both ways, through each app's own synced row.
// • Out: today's list (revisions due, lectures planned, study blocks, mistakes, and what's done),
//   worked out on every save as S.digest. DayPulse shows it on its Today as tasks.
// • In: what you ticked in DayPulse (pgDone) is marked here on the next sync, once; unticked there,
//   it's taken back here if it's still the entry DayPulse wrote. DayPulse's timed tasks join the
//   alarms your alarm Shortcut hands to the Clock app. And a line about your day (brief).
import { S, VIDS, BY, PASSES, prog, passMins, metrics, forecast, today, addDays, save, h, setDigest, setExtraAlarms, testScore } from './core.js';
import { qToday, sprintsToday } from './views/focus.js';
import { blocksOn, actual, blockTitle, blockWhat, blockLectures } from './views/dayview.js';
import { toast } from './ui.js';

const KIND = { lectures: 'New lectures', revision: 'Revision', anki: 'Anki', qbank: 'Q-bank', pyq: 'PYQs', notes: 'Notes', other: 'Study' };
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } };

// One day's list: what was done that day, the revisions due and lectures planned (today only), the
// day's study blocks with their progress, and mistakes (today only). For yesterday, what the last
// digest listed for it and isn't done yet stays on it, marked done once it is: so planning tomorrow
// after midnight never wipes out the day DayPulse is still living in.
function listFor(t, m, fc, prev) {
  const items = [], seen = new Set(), speed = +S.settings.speed || 1.5, isToday = t === today();
  const push = x => { if (!seen.has(x.k)) { seen.add(x.k); if (at[x.k] && !x.at) x.at = at[x.k]; items.push(x); } };
  // A study block with named lectures or revisions goes over as those, each at its time in the
  // block, not as a second, nameless "New lectures" row for the same thing.
  const at = {}, named = new Map(), lec = blockLectures(t), hm = n => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  for (const b of blocksOn(t)) {
    const [hh, mm] = String(b.from).split(':').map(Number); let a = hh * 60 + (mm || 0);
    const keys = b.kind === 'lectures' ? (lec.get(b.id) || []).filter(id => BY[id]).map(id => [`new:${id}`, id]) // a deleted custom video is skipped
      : b.kind === 'revision' ? (b.revs || []).map(r => String(r).split(':')).filter(([id, k]) => BY[id] && k).map(([id, k]) => [`rev:${id}:${k}`, id, k]) : [];
    if (!keys.length) continue;
    named.set(b.id, keys);
    for (const [k, id, pass] of keys) { at[k] ||= hm(a); const v = BY[id], p = pass ? prog(id)[pass] : null; a += Math.round(pass ? (p ? passMins(v, p) : v.mins * 0.25) : v.mins / speed); }
  }
  // Done today first, so a revision done today is never listed again as due.
  for (const v of VIDS) {
    const p = prog(v.id);
    for (const k of PASSES) { const x = p[k]; if (x?.d === t) push({ k: k === 'fr' ? `new:${v.id}` : `rev:${v.id}:${k}`, t: v.title, s: `${k === 'fr' ? 'New' : k.toUpperCase()} · ${v.subject}`, m: Math.round(passMins(v, x)), kind: k === 'fr' ? 'new' : 'rev', done: 1 }); }
  }
  for (const x of prev?.items || []) {
    if (x.done || seen.has(x.k) || x.kind === 'mis' || x.kind === 'blk') continue;
    const [kind, id, pass] = String(x.k).split(':'), v = BY[id]; if (!v || (kind !== 'new' && kind !== 'rev')) continue;
    const got = kind === 'new' ? prog(id).fr : prog(id)[pass];
    push(got ? { ...x, done: 1, m: Math.round(passMins(v, got)) } : { ...x });
  }
  if (isToday) for (const { v, r } of m.due || []) push({ k: `rev:${v.id}:${r.k}`, t: v.title, s: `${r.k.toUpperCase()} · ${v.subject}${r.overdue > 0 ? ` · ${r.overdue}d overdue` : ''}`, m: Math.round(r.budget), kind: 'rev' });
  for (const { v } of fc[0]?.date === t ? fc[0].items : []) if (!prog(v.id).fr) push({ k: `new:${v.id}`, t: v.title, s: `New · ${v.subject}`, m: Math.round(v.mins / speed), kind: 'new' });
  // Study blocks planned for today, with the minutes of that kind done so far.
  const act = actual(t), pool = {};
  for (const x of [...act.timed, ...act.untimed]) if (!x.live) pool[x.kind] = (pool[x.kind] || 0) + (+x.m || (x.b - x.a) || 0);
  for (const b of blocksOn(t)) {
    if (named.has(b.id)) {
      // The block's own lectures and revisions, each its own row (done ones are already listed).
      for (const [k, id, pass] of named.get(b.id)) { const v = BY[id]; if (pass ? prog(id)[pass] : prog(id).fr) continue; push(pass ? { k, t: v.title, s: `${pass.toUpperCase()} · ${v.subject}`, m: Math.round(v.mins * 0.25), kind: 'rev' } : { k, t: v.title, s: `New · ${v.subject}`, m: Math.round(v.mins / speed), kind: 'new' }); }
      continue;
    }
    const got = Math.max(0, Math.min(b.mins, pool[b.kind] || 0)); pool[b.kind] = (pool[b.kind] || 0) - got; push({ k: `blk:${b.id}`, t: KIND[b.kind] || 'Study', s: `Study block · ${b.mins} min`, m: b.mins, kind: 'blk', at: b.from, got: Math.round(got) }); }
  const mis = isToday ? (S.mistakes || []).filter(x => !x.done).length : 0;
  if (mis) push({ k: 'mis', t: `Revisit ${mis} mistake${mis > 1 ? 's' : ''}`, s: 'From your tests', m: Math.min(60, mis * 5), kind: 'mis' });
  return items.slice(0, 40);
}

export function digestOf() {
  const t = today(), m = metrics(), fc = forecast(m), y = addDays(t, -1);
  const items = listFor(t, m, fc, null);
  // Yesterday as the last digest had it (its own byDay entry, or the whole digest if it was yesterday's).
  const P = S.digest, prevY = P?.byDay?.[y] || (P?.d === y ? P : null), yItems = listFor(y, m, fc, prevY);
  // For DayPulse's study screen: questions against the goal, sprints, the test trend and where the
  // marks go (each wrong answer costs 5: the 4 not won plus the 1 taken), and revisions due.
  const Q = qToday(t), qWeek = [...Array(7)].map((_, i) => qToday(addDays(t, i - 6)).q);
  const tests = [...(S.tests || [])].sort((a, b) => a.date.localeCompare(b.date)).slice(-12).map(x => ({ d: x.date, f: Math.round(testScore(x).frac * 1000) / 1000, ty: x.type || '' }));
  const agg = {};
  for (const x of [...(S.tests || [])].sort((a, b) => b.date.localeCompare(a.date)).filter(x => x.subj && Object.keys(x.subj).length).slice(0, 5))
    for (const [sj, [c, w]] of Object.entries(x.subj)) { const a = (agg[sj] ||= { c: 0, w: 0 }); a.c += +c || 0; a.w += +w || 0; }
  const weak = Object.entries(agg).map(([sj, a]) => ({ sj, lost: a.w * 5, acc: a.c + a.w ? Math.round(a.c / (a.c + a.w) * 100) / 100 : null })).filter(x => x.lost > 0).sort((a, b) => b.lost - a.lost).slice(0, 3);
  const due = (m.due || []).filter(x => x.r.overdue >= 0);
  // DayPulse's Flow shows your study blocks where they are, today and tomorrow (what's in each and
  // how much got done); and what you ticked or ordered here from DayPulse's day goes back to it.
  const flow = {};
  for (const d of [y, t, addDays(t, 1)]) {
    const a = actual(d), pl = {};
    for (const x of [...a.timed, ...a.untimed]) if (!x.live) pl[x.kind] = (pl[x.kind] || 0) + (+x.m || (x.b - x.a) || 0);
    flow[d] = blocksOn(d).map(b => { const got = Math.max(0, Math.min(b.mins, pl[b.kind] || 0)); pl[b.kind] = (pl[b.kind] || 0) - got; return { id: b.id, kind: b.kind, t: blockTitle(b), from: b.from, m: b.mins, got: Math.round(got), what: blockWhat(b) }; });
  }
  const dpTicks = (S.dpTicks || []).filter(x => x.d >= addDays(t, -2));
  const QY = qToday(y), q = { n: Q.q, c: Q.acc, goal: +S.settings.qGoal || 0, week: qWeek }, goal = Math.round(m.goal || 0), done = Math.round(m.doneToday || 0);
  // Both calendar days, each with its own list: DayPulse's day can run past midnight.
  const byDay = { [t]: { d: t, goal, done, items, q } };
  if (yItems.length) byDay[y] = { d: y, goal, done: Math.round(yItems.filter(x => x.done).reduce((a, x) => a + (+x.m || 0), 0)), items: yItems, q: { ...q, n: QY.q, c: QY.acc } };
  return { d: t, at: new Date().toISOString(), goal, done, items, byDay, flow, dpTicks,
    q, sp: sprintsToday(), tests, weak,
    due: { n: due.length, over: due.filter(x => x.r.overdue > 0).length, m: Math.round(due.reduce((a, x) => a + (+x.r.budget || 0), 0)) } };
}
setDigest(digestOf);

// Ticked in DayPulse: { "rev:<video>:r1": { d, m }, "new:<video>": { d, m } }.
export function applyDp(pd) {
  if (!pd || typeof pd !== 'object' || Array.isArray(pd)) return 0;
  const A = S.dpApplied ||= {}, t = today(), names = []; let ch = false;
  for (const [k, x] of Object.entries(pd)) {
    if (A[k] || !x?.d) continue;
    const [kind, id, pass] = k.split(':'), v = BY[id], m = +x.m > 0 ? { m: Math.round(+x.m) } : {};
    // Marked as taken in only when it was written here, or is already there (done in PG27 too).
    // A revision ticked before its first watch is in waits, and is taken in once it can be.
    if (kind === 'rev' && v && /^r\d+$/.test(pass || '') && prog(id).fr && !prog(id)[pass]) { (S.progress[id] ||= {})[pass] = { d: x.d, ...m, dp: 1 }; names.push(`${pass.toUpperCase()} · ${v.title}`); }
    else if (kind === 'new' && v && !prog(id).fr) { (S.progress[id] ||= {}).fr = { d: x.d, ...m, dp: 1 }; names.push(v.title); }
    else if (kind === 'rev' && v && prog(id)[pass]) { /* already done here */ }
    else if (kind === 'new' && v && prog(id).fr) { /* already watched here */ }
    else continue;
    A[k] = { d: x.d }; ch = true;
  }
  // Unticked in DayPulse (last 12 days): taken back here, if it's still the one DayPulse wrote.
  for (const [k, a] of Object.entries(A)) {
    if (pd[k]) continue;
    if (a.d < addDays(t, -12)) { if (a.d < addDays(t, -40)) { delete A[k]; ch = true; } continue; }
    const [kind, id, pass] = k.split(':'), p = S.progress[id], key = kind === 'new' ? 'fr' : pass;
    if (p?.[key]?.dp) { delete p[key]; if (!Object.keys(p).length) delete S.progress[id]; }
    delete A[k]; ch = true;
  }
  if (ch) { save(); document.dispatchEvent(new Event('pg27:render')); if (names.length) toast(`From DayPulse: ✓ ${names.length === 1 ? names[0] : `${names.length} marked done`}`); }
  return names.length;
}

// DayPulse's timed tasks, for the alarm Shortcut (they keep DayPulse's ids, so none comes twice).
export const dpAlarms = () => (read('pg27.dpalarms') || []).filter(a => a?.id && a.at && Date.parse(a.at) > Date.now());
setExtraAlarms(dpAlarms);

// From DayPulse's row (sync.js): what was ticked there, its alarms and a line about your day.
export function ingestDp(row) {
  if (!row) return;
  if (Array.isArray(row.alarms)) { const was = JSON.stringify(read('pg27.dpalarms') || []); write('pg27.dpalarms', row.alarms); if (was !== JSON.stringify(row.alarms)) save(); }
  if (row.brief?.d) write('pg27.dpbrief', row.brief);
  if (Array.isArray(row.flow)) { const was = JSON.stringify(read('pg27.dpflow') || []); write('pg27.dpflow', row.flow); if (was !== JSON.stringify(row.flow)) document.dispatchEvent(new Event('pg27:render')); }
  if (row.pgMoves && typeof row.pgMoves === 'object') { const was = JSON.stringify(read('pg27.dpmoves') || {}); write('pg27.dpmoves', row.pgMoves); if (was !== JSON.stringify(row.pgMoves)) document.dispatchEvent(new Event('pg27:render')); }
  applyDp(row.pgDone);
}
export const dpMoves = d => (read('pg27.dpmoves') || {})[d] || {};

// Today: one line from DayPulse (the basics, the to-dos, what's next), opening DayPulse.
const clock = s => { const [a, b] = String(s).split(':').map(Number); return `${a % 12 || 12}${b ? `:${String(b).padStart(2, '0')}` : ''}${a < 12 ? 'a' : 'p'}`; };
export function dpStrip() {
  const b = read('pg27.dpbrief'); if (!b || b.d !== today()) return '';
  const nx = b.live ? `⏱ ${b.live.t} now` : b.next ? `Next: ${b.next.t}${b.next.wake ? ' · first thing' : b.next.at ? ` · ${clock(b.next.at)}` : ''}` : b.n && b.done >= b.n ? 'All to-dos done' : 'Nothing planned yet';
  return `<a class="card tomorrow nudge dp-strip" href="../daypulse/"><span class="rbadge" style="--h:170">🧭</span>
    <span class="grow"><span class="t">DayPulse · Floor ${b.floor?.[0] ?? 0}/${b.floor?.[1] ?? 0}${b.n ? ` · ${b.done}/${b.n} to-dos` : ''}</span><span class="s">${h(nx)}</span></span><span class="faint">↗</span></a>`;
}

// Opened from DayPulse at an item: ?open=rev:<video>:r1 · new:<video> · blk:<id> · mis · att.
export function openFromUrl(go) {
  const op = new URLSearchParams(location.search).get('open'); if (!op) return;
  history.replaceState(null, '', location.pathname);
  const [k, id] = op.split(':');
  setTimeout(() => go(k, id), 350);
}

