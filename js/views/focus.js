// Full-screen focus timer for study that isn't a video: Anki, Q-bank, PYQs, notes.
// The running session lives in state (timestamps), so it survives closing the app.
import { S, save, today, uid, FOCUS_KINDS, SUBJECTS, h, mins, subjDot } from '../core.js';
import { toast, patchDOM, ICON, closeSheet, askConfirm, haptic } from '../ui.js';

const KIND = Object.fromEntries(FOCUS_KINDS);
const LENGTHS = [[25, '25 min'], [50, '50 min'], ['sp', '50/10 sprints'], [0, 'Open']];
const ASKQ = k => k === 'qbank' || k === 'pyq';
const BREAK = 10;
export const sprintsToday = () => S.sessions.filter(x => x.sp && x.d === today()).length;
let ticker = null;
let pick = { kind: 'anki', goal: 50, subj: null };
// Subjects for the question count: the session's own first, then the ones you used last, then the rest.
function subjOrder(cur) {
  const recent = [...S.sessions].reverse().map(x => x.subj).filter(Boolean);
  return [...new Set([cur, ...recent, ...SUBJECTS].filter(Boolean))];
}

const el = () => document.getElementById('focus-root');
export const running = () => S.focus && S.focus.startedAt != null;
const onBreak = () => S.focus && S.focus.brk != null;
const asking = () => S.focus && S.focus.ask;
const elapsed = () => { const f = S.focus; return f ? f.elapsed + (f.running ? (Date.now() - f.startedAt) / 1000 : 0) : 0; };
const clock = sec => { const s = Math.max(0, Math.floor(sec)); const hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60; return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`; };

function ringSvg(frac) {
  const r = 48, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
  return `<svg viewBox="0 0 116 116"><circle class="track" cx="58" cy="58" r="${r}"/>
    <circle id="f-bar" class="bar" cx="58" cy="58" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}"/></svg>`;
}

function html() {
  const f = S.focus;
  // Q-bank and PYQs: how many questions, and how many right. It feeds the daily question goal.
  if (asking()) {
    const a = f.ask;
    return `<div class="focus is-asking">
      <button class="icon-btn fx" data-act="focus-close" aria-label="Minimise">${ICON.down}</button>
      <div class="f-kind">${h(KIND[f.kind])} · ${mins(a.m)}</div>
      <div class="large-title" style="text-align:center;margin:0"><h1>How many questions?</h1></div>
      <div class="f-qs"><label><span>Questions done</span><input id="f-q" type="number" inputmode="numeric" min="0" max="999" placeholder="e.g. 40" value="${a.qv ?? ''}"></label><label><span>Right</span><input id="f-c" type="number" inputmode="numeric" min="0" max="999" placeholder="optional" value="${a.cv ?? ''}"></label></div>
      <div class="f-subj"><span>Subject</span><div class="chips scroll-x">${[['', 'Mixed'], ...subjOrder(a.subj).map(x => [x, x])].map(([v, l]) => `<button class="chip" data-act="focus-subj" data-v="${h(v)}" aria-pressed="${(a.subj || '') === v}">${v ? subjDot(v) : ''}${h(l)}</button>`).join('')}</div></div>
      <p class="f-hint">${S.settings.qGoal ? `Today so far: ${qToday().q} of ${S.settings.qGoal}.` : 'Counts toward your questions for the day.'}</p>
      <div class="f-actions"><button class="btn" data-act="focus-q-skip">Skip</button><button class="btn primary" data-act="focus-q-save">Save</button></div>
    </div>`;
  }
  if (onBreak()) {
    const e = (Date.now() - f.brk) / 1000, left = BREAK * 60 - e;
    return `<div class="focus">
      <button class="icon-btn fx" data-act="focus-close" aria-label="Minimise">${ICON.down}</button>
      <div class="f-kind">Break · sprint ${f.n} done</div>
      <div class="ring">${ringSvg(Math.min(1, e / (BREAK * 60)))}
        <div class="label"><div class="big num" id="f-clock">${left > 0 ? clock(left) : `+${clock(-left)}`}</div><div class="of">${left > 0 ? 'of a 10 min break' : 'break over'}</div></div></div>
      <p class="f-hint">Stand up, water, look far away. Not the phone: a scroll turns 10 minutes into 40.</p>
      <div class="f-actions"><button class="btn" data-act="focus-stop">Done for now</button><button class="btn primary" data-act="focus-next">Next sprint</button></div>
    </div>`;
  }
  if (!running()) {
    return `<div class="focus enter">
      <button class="icon-btn fx" data-act="focus-close" aria-label="Close">${ICON.x}</button>
      <div class="f-kind">Focus session</div>
      <div class="large-title" style="text-align:center;margin:0"><h1>What are you doing?</h1></div>
      <div class="f-chips">${FOCUS_KINDS.map(([k, l]) => `<button class="chip" data-act="focus-kind" data-v="${k}" aria-pressed="${pick.kind === k}">${l}</button>`).join('')}</div>
      <div class="f-chips">${LENGTHS.map(([g, l]) => `<button class="chip" data-act="focus-len" data-v="${g}" aria-pressed="${pick.goal === g}">${l}</button>`).join('')}</div>
      <p class="f-hint">${pick.subj && ASKQ(pick.kind) ? `${subjDot(pick.subj)}${h(pick.subj)} questions. ` : ''}Time logged here counts toward your day and your streak. Videos and revisions are timed on their own screens.</p>
      <div class="f-actions"><button class="btn primary" data-act="focus-start">Start</button></div>
    </div>`;
  }
  const e = elapsed(), goal = f.goal * 60;
  const big = goal ? (e <= goal ? clock(goal - e) : `+${clock(e - goal)}`) : clock(e);
  return `<div class="focus">
    <button class="icon-btn fx" data-act="focus-close" aria-label="Minimise">${ICON.down}</button>
    <div class="f-kind">${h(KIND[f.kind])}${f.sprint ? ` · sprint ${(f.n || 0) + 1}` : ''}${f.running ? '' : ' · paused'}</div>
    <div class="ring">${ringSvg(goal ? e / goal : (e % 3600) / 3600)}
      <div class="label"><div class="big num" id="f-clock">${big}</div><div class="of">${goal ? `of ${mins(f.goal)}` : 'open session'}</div></div></div>
    <div class="f-actions">
      <button class="btn" data-act="focus-toggle">${f.running ? 'Pause' : 'Resume'}</button>
      <button class="btn primary" data-act="focus-finish">Finish</button>
    </div>${f.sprint && e >= goal ? '<button class="btn primary" data-act="focus-break" style="margin-top:10px">Break · 10 min</button>' : ''}
    <button class="btn ghost danger" data-act="focus-discard">Discard</button>
  </div>`;
}

function tick() {
  if (onBreak()) {
    const f = S.focus, e = (Date.now() - f.brk) / 1000, left = BREAK * 60 - e, c = document.getElementById('f-clock');
    if (c) c.textContent = left > 0 ? clock(left) : `+${clock(-left)}`;
    const bar = document.getElementById('f-bar'); if (bar) bar.style.strokeDashoffset = 2 * Math.PI * 48 * (1 - Math.min(1, e / (BREAK * 60)));
    if (left <= 0 && !f.alerted) { f.alerted = true; save(); haptic('sprint'); renderFocus(); toast('Break over. Next sprint?');
      navigator.serviceWorker?.ready.then(r => r.showNotification('Break over', { body: `Sprint ${f.n + 1} is next: 50 minutes.`, tag: 'pg27-focus', icon: 'icons/icon-192.png' })).catch(() => {}); }
    return;
  }
  if (!running()) return;
  const f = S.focus, e = elapsed(), goal = f.goal * 60;
  const c = document.getElementById('f-clock');
  if (c) c.textContent = goal ? (e <= goal ? clock(goal - e) : `+${clock(e - goal)}`) : clock(e);
  const bar = document.getElementById('f-bar');
  if (bar) { const len = 2 * Math.PI * 48; bar.style.strokeDashoffset = len * (1 - Math.min(1, goal ? e / goal : (e % 3600) / 3600)); }
  const pill = document.getElementById('focus-pill-time');
  if (pill) pill.textContent = clock(e);
  if (goal && !f.alerted && e >= goal) {
    f.alerted = true; save(); haptic(f.sprint ? 'sprint' : 'done');
    toast(f.sprint ? '50 minutes: take your 10-minute break.' : `${mins(f.goal)} done. Finish, or keep going.`); renderFocus();
    navigator.serviceWorker?.ready.then(r => r.showNotification('Focus session done', { body: `${mins(f.goal)} of ${KIND[f.kind]}. Nice work.`, tag: 'pg27-focus', icon: 'icons/icon-192.png' })).catch(() => {});
  }
}

// Finished (or breaking after a sprint): Q-bank and PYQs ask for the count first.
function endSession(next) {
  const m = Math.round(elapsed() / 60), f = S.focus;
  if (m < 1) { toast('Under a minute, so nothing was logged'); S.focus = null; save(); closeFocus(); return; }
  const a = { m, next, d: f.d || today(), kind: f.kind, sp: f.sprint && m >= 45 ? 1 : 0, ...(f.subj ? { subj: f.subj } : {}) };
  // Right/Wrong counted on the iPhone Lock Screen fill in the numbers.
  if (f.qr || f.qw) Object.assign(a, { qv: (f.qr || 0) + (f.qw || 0), cv: f.qr || 0 });
  if (ASKQ(f.kind)) { const e = elapsed(); f.running = false; f.elapsed = e; f.ask = a; save(); haptic(f.sprint ? 'sprint' : 'done'); renderFocus(); return; } // the time so far, before the clock stops
  logSession(a, {});
}
function logSession(a, extra) {
  const f = S.focus, id = uid();
  // Questions count toward a subject only when you said which one (Mixed = none).
  const subj = extra.q && a.subj ? { subj: a.subj } : {};
  S.sessions.push({ id, d: a.d, t: new Date().toISOString(), m: a.m, kind: a.kind, ...(a.sp ? { sp: 1 } : {}), ...extra, ...subj });
  const n = (f?.n || 0) + (a.sp ? 1 : 0);
  if (a.sp) haptic('sprint');
  toast(`Logged ${mins(a.m)} of ${KIND[a.kind]}${extra.q ? ` · ${extra.q} questions${extra.c != null ? `, ${extra.c} right` : ''}${a.subj ? ` · ${a.subj}` : ''}` : ''}${a.sp ? ` · sprint ${n}` : ''}`, () => { S.sessions = S.sessions.filter(x => x.id !== id); save(); });
  if (a.next === 'break') { S.focus = { kind: a.kind, sprint: 1, n, brk: Date.now(), d: today(), ...(a.subj ? { subj: a.subj } : {}) }; save(); renderFocus(); return; }
  S.focus = null; save(); closeFocus();
}
// Questions done today (Q-bank and PYQ sessions with a count), and how many right.
export function qToday(d = today()) {
  let q = 0, c = 0, cq = 0;
  for (const x of S.sessions) if (x.d === d && x.q) { q += x.q; if (x.c != null) { c += x.c; cq += x.q; } }
  return { q, c, acc: cq ? c / cq : null };
}

// "qbank", "pyq-sp": the chooser opens set to that kind (and 50/10 sprints).
export function openWith(id = '') {
  const [k, len] = String(id).split('-');
  if (!running() && !onBreak() && FOCUS_KINDS.some(([x]) => x === k)) pick = { kind: k, goal: len === 'sp' ? 'sp' : pick.goal };
  openFocus();
}
export function openFocus() {
  S.ui.focusOpen = true;
  el().innerHTML = html().replace(/class="focus\b(?! enter)/, 'class="focus enter');
  document.body.classList.add('locked');
}
export function renderFocus() {
  if (!S.ui.focusOpen) return;
  const box = el(), cur = box.firstElementChild;
  if (!cur || cur.classList.contains('leave')) {
    box.innerHTML = html().replace(/class="focus\b(?! enter)/, 'class="focus enter');
    document.body.classList.add('locked');
    return;
  }
  patchDOM(box, html().replace('focus enter', 'focus'));
  document.body.classList.add('locked');
}
export function closeFocus() {
  S.ui.focusOpen = false;
  document.body.classList.remove('locked');
  const box = el(), cur = box.firstElementChild;
  if (!cur || matchMedia('(prefers-reduced-motion: reduce)').matches) { box.innerHTML = ''; return; }
  cur.classList.remove('enter');
  cur.classList.add('leave');
  cur.querySelectorAll('[data-act]').forEach(x => x.removeAttribute('data-act'));
  setTimeout(() => { if (!S.ui.focusOpen && box.firstElementChild === cur) box.innerHTML = ''; }, 240);
}
clearInterval(ticker); ticker = setInterval(tick, 500);

// Keep Q-bank inputs scrolled cleanly above the iOS keyboard when focused.
const keepInView = target => {
  if (target?.matches?.('#focus-root input, #focus-root textarea')) {
    setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 240);
  }
};
document.addEventListener('focusin', e => keepInView(e.target));
window.visualViewport?.addEventListener('resize', () => { if (S.ui.focusOpen) keepInView(document.activeElement); });
document.addEventListener('keydown', e => {
  if (!S.ui.focusOpen || e.key !== 'Enter') return;
  if (e.target?.id === 'f-q') { e.preventDefault(); document.getElementById('f-c')?.focus(); }
  else if (e.target?.id === 'f-c') { e.preventDefault(); document.querySelector('#focus-root [data-act="focus-q-save"]')?.click(); }
});

export function focusPill() {
  if (asking()) return `<button class="focus-pill" data-act="focus-open"><span class="pulse"></span><span class="grow">Log ${h(KIND[S.focus.kind])} questions</span><span class="num">${mins(S.focus.ask.m)}</span></button>`;
  if (onBreak()) return `<button class="focus-pill" data-act="focus-open"><span class="grow">Break · sprint ${S.focus.n} done</span><span class="num">☕</span></button>`;
  if (!running()) return '';
  return `<button class="focus-pill" data-act="focus-open"><span class="pulse"></span><span class="grow">${h(KIND[S.focus.kind])} session${S.focus.running ? '' : ' (paused)'}</span><span class="num" id="focus-pill-time">${clock(elapsed())}</span></button>`;
}

export const actions = {
  'focus-open': () => openFocus(),
  // From a planned block on Today: open Focus set to that block's kind.
  'focus-as': e => { closeSheet(); if (!running() && !onBreak()) { if (FOCUS_KINDS.some(([k]) => k === e.dataset.v)) pick.kind = e.dataset.v; pick.subj = e.dataset.subj || null; } openFocus(); },
  'focus-close': () => { haptic('log'); closeFocus(); },
  'focus-kind': e => { haptic('log'); pick.kind = e.dataset.v; renderFocus(); },
  'focus-subj': e => { const a = S.focus?.ask; if (!a) return; haptic('log'); a.qv = document.getElementById('f-q')?.value || ''; a.cv = document.getElementById('f-c')?.value || ''; a.subj = e.dataset.v || null; save(); renderFocus(); },
  'focus-len': e => { haptic('log'); const v = e.dataset.v; pick.goal = v === 'sp' ? 'sp' : +v; renderFocus(); }, // 'sp' (sprints) isn't a number
  'focus-start': () => { const sp = pick.goal === 'sp'; S.focus = { kind: pick.kind, goal: sp ? 50 : pick.goal, ...(sp ? { sprint: 1, n: 0 } : {}), ...(pick.subj && ASKQ(pick.kind) ? { subj: pick.subj } : {}), startedAt: Date.now(), elapsed: 0, running: true, d: today() }; pick.subj = null; save(); haptic('start'); renderFocus(); },
  'focus-toggle': () => {
    const f = S.focus; if (!f) return;
    if (f.running) { f.elapsed = elapsed(); f.running = false; haptic('stop'); } else { f.startedAt = Date.now(); f.running = true; haptic('start'); }
    save(); renderFocus();
  },
  'focus-finish': () => endSession('end'),
  'focus-break': () => endSession('break'),
  'focus-q-save': () => {
    const q = Math.max(0, Math.min(999, Math.round(+document.getElementById('f-q')?.value || 0))), cv = document.getElementById('f-c')?.value, c = cv === '' || cv == null ? null : Math.max(0, Math.min(q, Math.round(+cv || 0)));
    if (!q) { haptic('cap'); return toast('Type how many questions, or Skip.'); }
    logSession(S.focus.ask, { q, ...(c != null ? { c } : {}) });
  },
  'focus-q-skip': () => logSession(S.focus.ask, {}),
  'focus-next': () => { const f = S.focus; S.focus = { kind: f.kind, goal: 50, sprint: 1, n: f.n, ...(f.subj ? { subj: f.subj } : {}), startedAt: Date.now(), elapsed: 0, running: true, d: today() }; save(); haptic('start'); renderFocus(); },
  'focus-stop': () => { S.focus = null; save(); haptic('stop'); closeFocus(); },
  'focus-discard': async () => {
    if (!await askConfirm({ title: 'Discard session?', body: 'Discard this session without logging it?', ok: 'Discard', danger: true })) return;
    S.focus = null; save(); haptic('undo'); closeFocus();
    document.dispatchEvent(new Event('pg27:render'));
  },
};
