// The iPhone app (DoctorMe), for your own phone. When PG27 runs inside it (not in Safari, where your
// friends use it and nothing here runs), it hands the PG27 widget, the Lock Screen focus timer and
// the study-block reminders what they show, and takes in widget taps made while the app was closed:
// start a focus session, pause or resume it, each at the time it was tapped, once.
import { S, save, today, onSave, alarmsOut, FOCUS_KINDS, uid, BY, metrics, revInfo, prog, estSpeed, exams, roadmap } from './core.js';
import { digestOf, dpMoves } from './bridge.js';
import { toast, haptic } from './ui.js';
import { actions as FA } from './views/focus.js';
import { actions as WA } from './views/watch.js';

const H = window.webkit?.messageHandlers?.dm;
export const inApp = !!H;
const post = (t, d) => { try { H.postMessage({ t, d }); } catch { /* the app went away */ } };
const KIND = Object.fromEntries(FOCUS_KINDS);
const ASKQ = k => k === 'qbank' || k === 'pyq';
// Each kind of session has its own look on the Lock Screen.
const LOOK = { anki: ['🗂️', '#f59e0b'], qbank: ['✅', '#818cf8'], pyq: ['📄', '#38bdf8'], notes: ['📒', '#10b981'], other: ['📚', '#a78bfa'] };
const B = (l, s, k, n = '', fx = 'end') => ({ l, s, k, n, fx });
const pace = () => metrics().planSpeed || S.settings.speed || 1;
const toMin = s => { const [a, b] = String(s || '').split(':').map(Number); return a * 60 + (b || 0); };

export function nativeSnap() {
  const g = digestOf(), t = today(), f = S.focus, now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  const moves = dpMoves(t);
  const openLec = (g.items || []).find(x => (x.kind === 'new' || x.kind === 'rev') && !x.done && !moves[x.k]?.ib);
  const isLecWrap = b => openLec && (b.kind === 'lectures' || String(b.t || '').startsWith('New lectures'));
  const flow = g.flow?.[t] || [];
  const rawNext = flow.find(b => toMin(b.from) + b.m > nowM && b.got < b.m) || null;
  const mapBlk = b => isLecWrap(b)
    ? { id: b.id, n: openLec.t, from: moves[openLec.k]?.at || openLec.at || b.from, m: openLec.m || b.m, got: b.got }
    : { id: b.id, n: b.t, from: b.from, m: b.m, got: b.got };
  const blocks = flow.map(mapBlk);
  const next = rawNext ? mapBlk(rawNext) : null;
  const focus = f && f.startedAt != null && !f.ask ? { kind: f.kind, n: KIND[f.kind] || 'Focus', run: f.running ? 1 : 0,
    // While it runs: the moment it would have started with no pauses. Paused: the time so far.
    a: f.running ? f.startedAt - (f.elapsed || 0) * 1000 : 0, el: Math.round(f.elapsed || 0), goal: +f.goal || 0, subj: f.subj || '' } : null;
  // The PG27 list widget: today's revisions and new lectures, in order, done ones last; ✓ marks one done.
  const L = (g.items || []).filter(x => x.kind === 'rev' || x.kind === 'new');
  const rv = [...L.filter(x => !x.done), ...L.filter(x => x.done)].slice(0, 8).map(x => ({ k: x.k, t: x.t, s: x.s, m: x.m || 0, ok: x.done ? 1 : 0, at: x.at || null, kind: x.kind }));
  // The Exams widget: each exam still ahead (9:00 am, exam hours), the next GT rehearsal, and
  // whether the revisions fit before the first exam.
  const at9 = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd, 9).getTime(); };
  let ex = [], gt = null, fit = null;
  try {
    ex = exams().filter(x => x.date >= t).slice(0, 4).map(x => ({ n: x.name || 'Exam', d: x.date, ms: at9(x.date), main: x.main ? 1 : 0 }));
    const r = (S.rehearsals || []).filter(x => x.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (r) gt = { d: r.date, ms: at9(r.date) };
    const F = roadmap().fit; if (F) fit = { ok: F.ok ? 1 : 0, spare: F.spare || 0, over: F.over || 0 };
  } catch { /* the widget simply shows less */ }
  return { v: 1, at: Date.now(), d: t, ex, gt, fit, goal: g.goal, done: g.done, q: g.q?.n || 0, qGoal: g.q?.goal || 0, due: g.due?.n || 0, sp: g.sp || 0, focus, next, blocks, rv, rvDone: L.filter(x => x.done).length, rvN: L.length,
    // DayPulse's own reminders come from DayPulse (with their buttons), so they aren't listed twice.
    alarms: [...alarmsOut().filter(a => Date.parse(a.at) < Date.now() + 36 * 36e5 && !a.id.includes('|dp|')).slice(0, 40).map(a => ({ id: a.id, ms: Date.parse(a.at), title: 'PG 2027', body: a.label, ...blockAct(a.id) })), ...focusAlarms(t)],
    live: liveList() };
}
// A study block's reminder starts its session (or opens PG27 for lectures and revisions).
function blockAct(id) {
  const [d, tag] = id.split('|'); if (!/^b/.test(tag || '')) return {};
  const b = (S.blocks?.[d] || []).find(x => `b${x.id}` === tag);
  return { act: b && KIND[b.kind] ? { l: 'Start', k: `focus:${b.kind}`, fg: 1 } : { l: 'Open', k: '', fg: 1 } };
}
// What has to switch at a set minute: the sprint's 50 minutes (break), the break's 10 (next sprint).
function focusAlarms(t) {
  const f = S.focus, now = Date.now(), out = [];
  if (f?.startedAt != null && f.running && !f.ask && +f.goal > 0) {
    const ms = f.startedAt - (f.elapsed || 0) * 1000 + f.goal * 6e4;
    if (ms > now) out.push({ id: `${t}|pg|goal|${f.startedAt}`, ms, title: 'PG 2027', body: f.sprint ? `Sprint ${(f.n || 0) + 1} done: take your 10-minute break.` : `${f.goal} min of ${KIND[f.kind] || 'focus'} done. Finish, or keep going.`,
      act: f.sprint ? { l: 'Start break', k: 'focus-break', fx: 'brk' } : { l: 'Finish', k: 'focus-finish' } });
  }
  if (f?.brk != null && f.brk + 6e5 > now) out.push({ id: `${t}|pg|brk|${f.brk}`, ms: f.brk + 6e5, title: 'Break over', body: `Sprint ${(f.n || 0) + 1} is next: 50 minutes.`, act: { l: 'Start sprint', k: 'focus-next', fx: 'sprint' } });
  return out;
}
// The Lock Screen / Dynamic Island card: a focus session, a sprint break, or a lecture being timed.
function liveList() {
  const f = S.focus, w = S.watch, now = Date.now();
  if (f?.brk != null) return [{ id: 'pg', t: `Break · sprint ${f.n} done`, i: '☕', c: '#94a3b8', sub: 'Stand up, water, look far away', a: f.brk, g: 10, cd: f.brk + 6e5, cdl: 'Break',
    b: [B('Next sprint', 'play.fill', 'focus-next', '', 'sprint'), B('Done', 'checkmark', 'focus-stop')] }];
  if (f?.startedAt != null && !f.ask) {
    const [i, c] = LOOK[f.kind] || LOOK.other, el = Math.round(f.elapsed || 0);
    const x = { id: 'pg', kind: f.kind, t: `${KIND[f.kind] || 'Focus'}${f.sprint ? ` · sprint ${(f.n || 0) + 1}` : ''}`, i, c, sub: f.subj ? `PG27 · ${f.subj}` : 'PG27',
      a: f.running ? f.startedAt - el * 1000 : now, p: f.running ? 0 : 1, el, g: +f.goal || 0, b: [B('Pause', 'pause.fill', 'focus-toggle', '', 'pause'), B('Finish', 'checkmark', 'focus-finish')] };
    if (ASKQ(f.kind)) Object.assign(x, { r: f.qr || 0, w: f.qw || 0 }), x.b.push(B('Right', 'checkmark.circle', 'focus-right', '', 'r'), B('Wrong', 'xmark.circle', 'focus-wrong', '', 'w'));
    return [x];
  }
  if (w?.phase === 'run' && BY[w.id]) {
    const v = BY[w.id], el = Math.round(w.elapsed || 0);
    return [{ id: 'pg', t: v.title, i: '🎬', c: '#ef4444', sub: 'Lecture', a: w.running ? w.startedAt - el * 1000 : now, p: w.running ? 0 : 1, el, g: Math.round((+v.mins || 0) / pace()),
      b: [B('Pause', 'pause.fill', 'watch-toggle', '', 'pause'), B('Watched', 'checkmark', 'watch-done')] }];
  }
  return [];
}

let tm = null;
const push = () => { clearTimeout(tm); tm = setTimeout(() => { try { post('snap', { app: 'pg', snap: nativeSnap() }); } catch (e) { console.warn(e); } }, 800); };

// Run one of the app's own actions as if at the tap's time.
// The local day of a moment (a session started at 23:55 belongs to that day).
const dayAt = ms => { const x = new Date(ms); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const atTime = (at, fn) => { const real = Date.now; Date.now = () => at; try { return fn(); } finally { Date.now = real; } };
// Finish (or break after a sprint). With Right/Wrong counted on the Lock Screen, it logs at once with
// those numbers; otherwise Q-bank and PYQs ask for the count when PG27 opens, as in the app.
function finish(next, at) {
  const f = S.focus; if (!f || f.startedAt == null || f.ask) return null;
  const n = (f.qr || 0) + (f.qw || 0);
  if (!(ASKQ(f.kind) && n)) {
    const nm = KIND[f.kind] || 'Focus', m0 = Math.round(((f.elapsed || 0) + (f.running ? (at - f.startedAt) / 1000 : 0)) / 60);
    atTime(at, () => FA[next === 'break' ? 'focus-break' : 'focus-finish']());
    // Say what really happened: nothing logged under a minute; Q-bank waits for the question count.
    if (m0 < 1) return 'Under a minute, so nothing was logged';
    if (S.focus?.ask) return `${nm}: ${m0} min. Open PG27 to add how many questions`;
    return next === 'break' ? 'Sprint done, break' : `${nm} finished · ${m0} min`;
  }
  const m = Math.round((f.elapsed + (f.running ? (at - f.startedAt) / 1000 : 0)) / 60);
  if (m < 1) { S.focus = null; return 'Under a minute, so nothing was logged'; }
  const sp = f.sprint && m >= 45 ? 1 : 0, d = f.d || dayAt(at);
  S.sessions.push({ id: uid(), d, t: new Date(at).toISOString(), m, kind: f.kind, ...(sp ? { sp: 1 } : {}), q: n, c: f.qr || 0, ...(f.subj ? { subj: f.subj } : {}) });
  const k = (f.n || 0) + sp;
  S.focus = next === 'break' ? { kind: f.kind, sprint: 1, n: k, brk: at, d: dayAt(at), ...(f.subj ? { subj: f.subj } : {}) } : null;
  return `Logged ${m} min of ${KIND[f.kind]} · ${n} questions, ${f.qr || 0} right`;
}
// focus:<kind> starts a session at the tap (if none is going); focus-toggle pauses or resumes it.
function apply(x) {
  const at = Math.min(+x.at || Date.now(), Date.now()), f = S.focus;
  const [verb, arg] = String(x.kind || '').split(':');
  if (verb === 'focus') {
    const kind = KIND[arg] ? arg : 'qbank';
    if (f?.ask) return null; // PG27 is asking for the last one's question count
    if (f && f.startedAt != null) {
      if (f.kind === kind) return null; // already on
      // Another mode: the one going is finished (logged as usual), then this one starts.
      const done = finish('end', at);
      if (S.focus) return done; // it's waiting for its question count first
      S.focus = { kind, goal: 50, startedAt: at, elapsed: 0, running: true, d: dayAt(at) };
      return `${done ? `${done} · ` : ''}${KIND[kind]} started`;
    }
    S.focus = { kind, goal: 50, startedAt: at, elapsed: 0, running: true, d: dayAt(at) };
    return `${KIND[kind]} started`;
  }
  if (verb === 'focus-toggle') {
    if (!f || f.startedAt == null || f.ask) return null;
    if (f.running) { f.elapsed = (f.elapsed || 0) + Math.max(0, at - f.startedAt) / 1000; f.running = false; return 'Focus paused'; }
    f.startedAt = at; f.running = true; return 'Focus resumed';
  }
  if (verb === 'focus-right' || verb === 'focus-wrong') {
    if (!f || f.startedAt == null || f.ask || !ASKQ(f.kind)) return null;
    const k = verb === 'focus-right' ? 'qr' : 'qw'; f[k] = (f[k] || 0) + 1; haptic(verb === 'focus-right' ? 'done' : 'log'); return null; // counted quietly
  }
  if (verb === 'focus-finish') return finish('end', at);
  if (verb === 'focus-break') return f?.sprint ? finish('break', at) : null;
  if (verb === 'focus-next') { if (f?.brk == null) return null; atTime(at, () => FA['focus-next']()); return `Sprint ${(f.n || 0) + 1} started`; }
  if (verb === 'focus-stop') { if (f?.brk == null) return null; S.focus = null; return 'Done for now'; }
  // ✓ on the PG27 list widget: "rev:<video>:r2" or "new:<video>", done today at its usual length.
  if (verb === 'pg_done') {
    const [kind, id, pass] = String(x.note || '').split(':'), v = BY[id]; if (!v) return null;
    const d = new Date(at), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, iso = d.toISOString();
    if (kind === 'rev') {
      if (!/^r\d+$/.test(pass || '') || !prog(id).fr || prog(id)[pass]) return null;
      const r = revInfo(v), m = r?.k === pass && r.budget ? r.budget : v.mins * 0.25;
      (S.progress[id] ||= {})[pass] = { d: day, t: iso, m: Math.max(1, Math.round(m)), q: 3, w: 1 };
      return `${pass.toUpperCase()} done · ${v.title}`;
    }
    if (kind === 'new') {
      if (prog(id).fr) return null;
      (S.progress[id] ||= {}).fr = { d: day, t: iso, m: Math.max(1, Math.round(v.mins / estSpeed())), w: 1 };
      return `Watched · ${v.title}`;
    }
    return null;
  }
  const w = S.watch;
  if (verb === 'watch-toggle') { if (w?.phase !== 'run') return null; atTime(at, () => WA['watch-toggle']()); return w.running ? 'Lecture resumed' : 'Lecture paused'; }
  if (verb === 'watch-done') { if (w?.phase !== 'run') return null; atTime(at, () => WA['watch-done']()); return 'Marked watched'; }
  return null;
}
const SEEN = 'pg27.native.seen';
window.__dmTaps = list => {
  let seen; try { seen = new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { seen = new Set(); }
  const msgs = [], ids = []; let counted = false;
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || x.app !== 'pg' || !x.id) continue; ids.push(x.id);
    if (seen.has(x.id)) continue; seen.add(x.id);
    const m = apply(x); if (m) msgs.push(m); else counted = true;
  }
  if (counted && !msgs.length) save();
  if (msgs.length) { save(); document.dispatchEvent(new Event('pg27:render')); toast(`From the widget: ${msgs.join(' · ')}`); }
  try { localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-400))); } catch { /* ignore */ }
  if (ids.length) post('ack', { ids });
  push();
};

if (inApp) {
  document.documentElement.classList.add('in-app');
  onSave(push);
  const wake = () => { post('drain', { app: 'pg' }); push(); };
  window.addEventListener('dm-foreground', wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  setInterval(() => { if (!document.hidden) push(); }, 60e3);
  setTimeout(wake, 1200);
}
