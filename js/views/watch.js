// "Study now": a short get-ready countdown (breathe, open Marrow, find the video),
// then a timer. Stopping it marks the video watched with the real time it took.
import { S, BY, save, today, metrics, h, mins, sp, subjDot } from '../core.js';
// The time a video should take: its runtime at the pace the rest of the app uses for estimates.
const pace = () => metrics().planSpeed || S.settings.speed || 1;
import { toast, confetti, closeSheet, patchDOM, ICON, askConfirm, haptic } from '../ui.js';
import { playSfx } from '../sfx.js';

let ticker = null;
const el = () => document.getElementById('watch-root');
export const active = () => !!S.watch;
const now = () => Date.now();
const clock = sec => { const s = Math.max(0, Math.floor(sec)); const hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60; return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`; };
const elapsed = () => { const w = S.watch; return !w || w.phase !== 'run' ? 0 : w.elapsed + (w.running ? (now() - w.startedAt) / 1000 : 0); };
const readyLeft = () => S.watch ? Math.max(0, (S.watch.readyEnds - now()) / 1000) : 0;

function html() {
  const w = S.watch, v = BY[w.id];
  if (!v) { delete S.watch; return ''; }
  const isBtr = v.src === 'btr', appName = isBtr ? 'CoreBTR' : 'Marrow';
  const appUrl = isBtr ? (S.settings.btrUrl || 'https://corebtr.com/') : (S.settings.marrowUrl || 'https://www.marrow.com/');
  const head = `<button class="icon-btn fx" data-act="watch-min" aria-label="Minimise">${ICON.down}</button>
    <div class="f-kind">${subjDot(v.subject)}${h(v.subject)} · ${isBtr ? 'CoreBTR' : 'WOR'}</div>
    <div class="w-title">${h(v.title)}</div>`;
  if (w.phase === 'ready') {
    return `<div class="focus watch">${head}
      <div class="breath"><div class="b-orb"></div><div class="b-txt" id="w-breath">Breathe in</div></div>
      <div class="w-ready">Starting in <b class="num" id="w-ready">${clock(readyLeft())}</b></div>
      <p class="f-hint">Open ${appName} and find this video. The timer starts on its own.</p>
      <div class="f-actions">
        <a class="btn" href="${h(appUrl)}" target="_blank" rel="noopener">${ICON.share}Open ${appName}</a>
        <button class="btn primary" data-act="watch-go">Start now</button>
      </div>
      <button class="btn ghost danger" data-act="watch-cancel">Cancel</button></div>`;
  }
  const e = elapsed(), expect = v.mins / pace() * 60;
  return `<div class="focus watch">${head}
    <div class="ring"><svg viewBox="0 0 116 116"><circle class="track" cx="58" cy="58" r="48"/>
      <circle id="w-bar" class="bar" cx="58" cy="58" r="48" stroke-dasharray="${2 * Math.PI * 48}" stroke-dashoffset="${2 * Math.PI * 48 * (1 - Math.min(1, e / expect))}"/></svg>
      <div class="label"><div class="big num" id="w-clock">${clock(e)}</div><div class="of">of ~${mins(expect / 60)} at ${sp(pace())}</div></div></div>
    <div class="w-meta num">${mins(v.mins)} runtime${w.running ? '' : ' · paused'}</div>
    <div class="f-actions">
      <button class="btn" data-act="watch-toggle">${w.running ? 'Pause' : 'Resume'}</button>
      <button class="btn primary" data-act="watch-done">Done · mark watched</button>
    </div>
    <button class="btn ghost danger" data-act="watch-cancel">Cancel</button></div>`;
}

function tick() {
  const w = S.watch; if (!w) return;
  if (w.phase === 'ready') {
    const left = readyLeft();
    const r = document.getElementById('w-ready'); if (r) r.textContent = clock(left);
    const b = document.getElementById('w-breath'); if (b) b.textContent = Math.floor(now() / 4000) % 2 ? 'Breathe out' : 'Breathe in';
    if (left <= 0) { start(); render(); }
    return;
  }
  const e = elapsed(), expect = (BY[w.id]?.mins || 0) / pace() * 60;
  const c = document.getElementById('w-clock'); if (c) c.textContent = clock(e);
  const bar = document.getElementById('w-bar'); if (bar) bar.style.strokeDashoffset = 2 * Math.PI * 48 * (1 - (expect > 0 ? Math.min(1, e / expect) : 0)); // its video gone: no 0/0
  const pill = document.getElementById('watch-pill-time'); if (pill) pill.textContent = w.phase === 'ready' ? '' : clock(e);
}
// The lecture is filed under the day its timer started (not the day the countdown began).
function start() { Object.assign(S.watch, { phase: 'run', startedAt: now(), first: now(), breaks: 0, elapsed: 0, running: true, d: today() }); save(); haptic('start'); }
function render() {
  if (!S.ui.watchOpen || !S.watch) return;
  const box = el(), cur = box.firstElementChild;
  if (!cur || cur.classList.contains('leave')) {
    box.innerHTML = html().replace('focus watch', 'focus watch enter');
    document.body.classList.add('locked');
    return;
  }
  patchDOM(box, html());
  document.body.classList.add('locked');
}
export function closeWatch() {
  S.ui.watchOpen = false;
  document.body.classList.remove('locked');
  const box = el(), cur = box.firstElementChild;
  if (!cur || matchMedia('(prefers-reduced-motion: reduce)').matches) { box.innerHTML = ''; return; }
  cur.classList.remove('enter');
  cur.classList.add('leave');
  cur.querySelectorAll('[data-act]').forEach(x => x.removeAttribute('data-act'));
  setTimeout(() => { if (!S.ui.watchOpen && box.firstElementChild === cur) box.innerHTML = ''; }, 240);
}
export const renderWatch = render;
clearInterval(ticker); ticker = setInterval(tick, 500);

export function watchPill() {
  const w = S.watch; if (!w) return '';
  if (!BY[w.id]) { S.watch = null; save(); return ''; } // its video was deleted (or another device removed it)
  return `<button class="focus-pill" data-act="watch-open"><span class="pulse"></span><span class="grow">${w.phase === 'ready' ? 'Getting ready: ' : 'Watching: '}${h(BY[w.id].title)}${w.running === false ? ' (paused)' : ''}</span><span class="num" id="watch-pill-time">${w.phase === 'run' ? clock(elapsed()) : ''}</span></button>`;
}

export const actions = {
  'study-now': async el => {
    const id = el.dataset.id;
    if (S.watch && BY[S.watch.id] && S.watch.id !== id && !await askConfirm({ title: 'Switch lecture timer?', body: `Stop timing “${BY[S.watch.id].title}” and start this one?`, ok: 'Switch timer' })) return;
    S.watch = { id, phase: 'ready', readyEnds: now() + (S.settings.breath ?? 120) * 1000, d: today() };
    if (!(S.settings.breath ?? 120)) start();
    else haptic('start');
    S.ui.watchOpen = true; save(); closeSheet(); render();
    document.dispatchEvent(new Event('pg27:render'));
  },
  'watch-open': () => { S.ui.watchOpen = true; },
  'watch-min': () => { haptic('log'); closeWatch(); },
  'watch-go': () => start(),
  'watch-toggle': () => { const w = S.watch; if (!w) return; if (w.running) { w.elapsed = elapsed(); w.running = false; w.breaks = (w.breaks || 0) + 1; haptic('stop'); } else { w.startedAt = now(); w.running = true; haptic('start'); } save(); },
  'watch-cancel': async () => {
    if (S.watch?.phase === 'run' && elapsed() > 60 && !await askConfirm({ title: 'Stop without logging?', body: 'This lecture won’t be marked watched.', ok: 'Stop timer', danger: true })) return;
    S.watch = null; save(); closeWatch(); haptic('undo');
    document.dispatchEvent(new Event('pg27:render'));
  },
  'watch-done': () => {
    const w = S.watch, v = w && BY[w.id], m = Math.max(1, Math.round(elapsed() / 60));
    if (!v) { S.watch = null; save(); closeWatch(); toast('That lecture is no longer in your list'); return; }
    // The speed you effectively watched at: runtime over real time, kept to 1×–3×.
    const s = Math.min(3, Math.max(1, Math.round((v.mins / m) * 4) / 4));
    // Only studied time counts; the start-to-finish span and breaks are kept for the record.
    const span = Math.round((now() - (w.first || now())) / 60000);
    (S.progress[v.id] ||= {}).fr = { d: w.d || today(), t: new Date().toISOString(), s, m, ...(w.breaks ? { span, breaks: w.breaks } : {}) };
    S.watch = null; save(); closeWatch();
    haptic('done'); playSfx('tick');
    setTimeout(confetti, 100);
    toast(`Watched: ${v.title} in ${mins(m)}`, () => { delete S.progress[v.id].fr; if (!Object.keys(S.progress[v.id]).length) delete S.progress[v.id]; save(); });
  },
};
