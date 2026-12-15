// The iPhone app (DoctorMe), for your own phone. When PG27 runs inside it (not in Safari, where your
// friends use it and nothing here runs), it hands the PG27 widget, the Lock Screen focus timer and
// the study-block reminders what they show, and takes in widget taps made while the app was closed:
// start a focus session, pause or resume it, each at the time it was tapped, once.
import { S, save, today, onSave, alarmsOut, FOCUS_KINDS } from './core.js';
import { digestOf } from './bridge.js';
import { toast } from './ui.js';

const H = window.webkit?.messageHandlers?.dm;
export const inApp = !!H;
const post = (t, d) => { try { H.postMessage({ t, d }); } catch { /* the app went away */ } };
const KIND = Object.fromEntries(FOCUS_KINDS);
const toMin = s => { const [a, b] = String(s || '').split(':').map(Number); return a * 60 + (b || 0); };

export function nativeSnap() {
  const g = digestOf(), t = today(), f = S.focus, now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  const blocks = (g.flow?.[t] || []).map(b => ({ id: b.id, n: b.t, from: b.from, m: b.m, got: b.got }));
  const next = blocks.find(b => toMin(b.from) + b.m > nowM && b.got < b.m) || null;
  const focus = f && f.startedAt != null ? { kind: f.kind, n: KIND[f.kind] || 'Focus', run: f.running ? 1 : 0,
    // While it runs: the moment it would have started with no pauses. Paused: the time so far.
    a: f.running ? f.startedAt - (f.elapsed || 0) * 1000 : 0, el: Math.round(f.elapsed || 0), goal: +f.goal || 0, subj: f.subj || '' } : null;
  return { v: 1, at: Date.now(), d: t, goal: g.goal, done: g.done, q: g.q?.n || 0, qGoal: g.q?.goal || 0, due: g.due?.n || 0, sp: g.sp || 0, focus, next, blocks,
    alarms: alarmsOut().filter(a => Date.parse(a.at) < Date.now() + 36 * 36e5).slice(0, 40).map(a => ({ id: a.id, ms: Date.parse(a.at), title: 'PG 2027', body: a.label })) };
}

let tm = null;
const push = () => { clearTimeout(tm); tm = setTimeout(() => { try { post('snap', { app: 'pg', snap: nativeSnap() }); } catch (e) { console.warn(e); } }, 800); };

// focus:<kind> starts a session at the tap (if none is going); focus-toggle pauses or resumes it.
function apply(x) {
  const at = Math.min(+x.at || Date.now(), Date.now()), f = S.focus;
  const [verb, arg] = String(x.kind || '').split(':');
  if (verb === 'focus') {
    if (f && f.startedAt != null) return null;
    const kind = KIND[arg] ? arg : 'qbank';
    S.focus = { kind, goal: 50, startedAt: at, elapsed: 0, running: true, d: today() };
    return `${KIND[kind]} started`;
  }
  if (verb === 'focus-toggle') {
    if (!f || f.startedAt == null || f.ask) return null;
    if (f.running) { f.elapsed = (f.elapsed || 0) + Math.max(0, at - f.startedAt) / 1000; f.running = false; return 'Focus paused'; }
    f.startedAt = at; f.running = true; return 'Focus resumed';
  }
  return null;
}
const SEEN = 'pg27.native.seen';
window.__dmTaps = list => {
  let seen; try { seen = new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { seen = new Set(); }
  const msgs = [], ids = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || x.app !== 'pg' || !x.id) continue; ids.push(x.id);
    if (seen.has(x.id)) continue; seen.add(x.id);
    const m = apply(x); if (m) msgs.push(m);
  }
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
  setInterval(() => { if (!document.hidden) push(); }, 5 * 60e3);
  setTimeout(wake, 1200);
}
