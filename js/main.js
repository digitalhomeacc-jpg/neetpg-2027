import { S, save, today, metrics, h } from './core.js';
import { playSfx } from './sfx.js';
import { closeSheet, dismissSheet, openSheet, renderSheet, sheetOpen, dialogOpen, closeDialog, haptic, copy, toast, runToastUndo, patchDOM, syncSegs, ICON } from './ui.js';
import * as todayV from './views/today.js';
import * as planV from './views/plan.js';
import * as videosV from './views/videos.js';
import * as testsV from './views/tests.js';
import * as progressV from './views/progress.js';
import * as settingsV from './views/settings.js';
import * as videoS from './views/video.js';
import * as reviseS from './views/revise.js';
import * as focusS from './views/focus.js';
import * as plannerS from './views/planner.js';
import * as welcomeV from './views/welcome.js';
import * as timesV from './views/times.js';
import * as watchS from './views/watch.js';
import * as healthS from './views/health.js';
import * as pinsV from './views/pins.js';
import * as weekS from './views/week.js';
import * as extrasV from './views/extras.js';
import * as revisionsV from './views/revisions.js';
import * as backlogV from './views/backlog.js';
import * as ankiV from './views/anki.js';
import * as ankiLibV from './views/ankilib.js';
import * as helloV from './views/hello.js';
import * as dutyV from './views/duty.js';
import * as attendV from './views/attend.js';
import * as revTimeV from './views/revtime.js';
import * as pytV from './views/pyt.js';
import * as updates from './update.js';
import * as pastV from './views/past.js';
import * as bridge from './bridge.js';
import * as dayV from './views/dayview.js';
import * as possibilitiesV from './views/possibilities.js';
import * as recallV from './views/recall.js';
import * as subjectsV from './views/subjects.js';
import * as closeV from './views/close.js';
import * as cmdk from './cmdk.js';
import { quoteFor } from './quotes.js';
import { writeSummary } from './notify.js';
import { startSync } from './sync.js';
import * as historyV from './history.js';
import { phases, dutyOn } from './core.js';

// The five tabs, and the screens you reach from them (with a back button).
const VIEWS = { today: todayV, plan: planV, videos: videosV, tests: testsV, hindsight: pastV, settings: settingsV, history: historyV, times: timesV, pins: pinsV, revisions: revisionsV, anki: ankiV, ankilib: ankiLibV, pyts: pytV, day: dayV, possibilities: possibilitiesV, recall: recallV, subjects: subjectsV };
const MAIN_TABS = ['today', 'plan', 'videos', 'tests', 'hindsight'];
const SUB = ['settings', 'history', 'times', 'pins', 'revisions', 'anki', 'ankilib', 'pyts', 'day', 'possibilities', 'recall', 'subjects'];
// Screens that were merged into others: an old saved tab (or back target) opens where they live now.
const MOVED = { progress: 'hindsight', past: 'hindsight', backlog: 'hindsight', report: 'hindsight', duty: 'plan', pairs: 'tests', concepts: 'videos' };
const MODULES = [todayV, planV, videosV, testsV, progressV, settingsV, videoS, reviseS, focusS, historyV, plannerS, welcomeV, timesV, watchS, healthS, pinsV, weekS, extrasV, revisionsV, backlogV, ankiV, ankiLibV, dutyV, attendV, revTimeV, pytV, pastV, dayV, possibilitiesV, recallV, subjectsV, closeV, cmdk];

function quickActions() {
  return `<h3>Quick add</h3><div class="sub">Log what you just did.</div>
    <ul class="list">
      <li class="item"><span class="rbadge" style="--h:160">${ICON.timer}</span><button class="open" data-act="qa-focus"><div class="t">Start a focus session</div><div class="s">Time Anki, Q-bank, PYQs or notes</div></button></li>
      <li class="item"><span class="rbadge" style="--h:215">${ICON.test}</span><button class="open" data-act="qa-test"><div class="t">Log a test</div><div class="s">Grand test, subject test or PYQ set</div></button></li>
      <li class="item"><span class="rbadge" style="--h:0">${ICON.bug}</span><button class="open" data-act="qa-mistake"><div class="t">Log a mistake</div><div class="s">Pulls that video's next revision forward</div></button></li>
      <li class="item"><span class="rbadge" style="--h:265">🧠</span><button class="open" data-act="qa-recall"><div class="t">Recall</div><div class="s">Your pins and missed points, on a spaced schedule</div></button></li>
      <li class="item"><span class="rbadge" style="--h:120">📊</span><button class="open" data-act="qa-subjects"><div class="t">Subjects</div><div class="s">Weakest first: accuracy, first read, mistakes</div></button></li>
      <li class="item"><span class="rbadge" style="--h:45">📌</span><button class="open" data-act="qa-pins"><div class="t">High-yield sheet</div><div class="s">Facts you've pinned, by subject</div></button></li>
      <li class="item"><span class="rbadge" style="--h:160">✍️</span><button class="open" data-act="log-rev"><div class="t">Log a revision</div><div class="s">Record a subject or topic revised from notes on any day</div></button></li>
      <li class="item"><span class="rbadge" style="--h:160">🔁</span><button class="open" data-act="revisions" data-v="r1"><div class="t">Revisions</div><div class="s">Note revisions with dates, limits and time taken</div></button></li>
      <li class="item"><span class="rbadge" style="--h:280">📚</span><button class="open" data-act="pyts"><div class="t">PYTs by priority</div><div class="s">Most, moderately and least important topics, and what was asked</div></button></li>
      <li class="item"><span class="rbadge" style="--h:200">🗂️</span><button class="open" data-act="qa-anki"><div class="t">Anki</div><div class="s">Cards tagged, deck-only, frozen, unsure; and by video</div></button></li>
      <li class="item"><span class="rbadge" style="--h:30">🕘</span><button class="open" data-act="qa-history"><div class="t">Change history</div><div class="s">Every change, with what it was before</div></button></li>
      <li class="item"><span class="rbadge" style="--h:275">${ICON.search}</span><button class="open" data-act="qa-search"><div class="t">Find a video</div><div class="s">Search titles, topics and tags</div></button></li>
    </ul>`;
}

const ACTIONS = Object.assign({
  tab: el => { const changed = S.ui.tab !== el.dataset.v; if (changed) haptic('log'); S.ui.tab = el.dataset.v; closeSheet(); return changed ? 'enter' : 'top'; },
  close: () => { dismissSheet(); },
  more: el => { const m = (S.ui.more ||= {}); m[el.dataset.v] = !m[el.dataset.v]; save(); },
  copy: el => copy(el.dataset.q),
  settings: () => { S.ui.back = S.ui.tab; S.ui.tab = 'settings'; return 'push'; },
  back: () => {
    if (S.ui.tab === 'times') { S.ui.tab = S.ui.timesBack || 'hindsight'; return 'pop'; }
    if (S.ui.tab === 'pins') { S.ui.tab = S.ui.pinsBack || 'videos'; return 'pop'; }
    if (S.ui.tab === 'revisions') { S.ui.tab = S.ui.revBack || 'today'; return 'pop'; }
    if (S.ui.tab === 'pyts') { S.ui.tab = S.ui.pytBack || 'videos'; return 'pop'; }
    if (S.ui.tab === 'ankilib') { S.ui.tab = S.ui.libBack || 'anki'; return 'pop'; }
    if (S.ui.tab === 'anki') { S.ui.tab = S.ui.ankiBack || 'hindsight'; return 'pop'; }
    if (S.ui.tab === 'day') { S.ui.tab = S.ui.dayBack || 'today'; return 'pop'; }
    if (S.ui.tab === 'possibilities') { S.ui.tab = S.ui.possBack || 'plan'; return 'pop'; }
    if (S.ui.tab === 'recall') { S.ui.rc = null; S.ui.tab = S.ui.recallBack || 'today'; return 'pop'; }
    if (S.ui.tab === 'subjects') { S.ui.tab = S.ui.subjBack || 'tests'; return 'pop'; }
    if (S.ui.tab === 'history') {
      if (S.ui.histKey && S.ui.histFromList) { S.ui.histKey = null; return 'pop'; }
      S.ui.histKey = null; S.ui.tab = S.ui.histBack || 'settings'; return 'pop';
    }
    S.ui.tab = S.ui.back && S.ui.back !== 'settings' ? S.ui.back : 'today'; return 'pop';
  },
  'toast-undo': () => runToastUndo(),
  quick: () => openSheet(quickActions),
  'qa-focus': () => { closeSheet(); focusS.openFocus(); },
  'qa-test': el => testsV.actions['new-test'](el),
  'qa-mistake': el => testsV.actions['new-mistake'](el),
  'qa-anki': () => { closeSheet(); return ankiV.actions.anki(); },
  'qa-pins': () => { closeSheet(); return pinsV.actions.pins(); },
  'qa-recall': () => { closeSheet(); return recallV.actions.recall(); },
  'qa-subjects': () => { closeSheet(); return subjectsV.actions.subjects(); },
  'qa-history': () => { closeSheet(); return historyV.actions.history(); },
  'qa-search': () => { closeSheet(); S.ui.tab = 'videos'; S.ui.subject = null; return () => document.getElementById('q')?.focus(); },
}, ...MODULES.map(m => m.actions || {}));

function applyTheme() {
  const t = S.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}

let lastTab = null;

// The ambient glow at the top of the screen: warm gold once the day's target is hit, teal while a
// study timer runs, steel-crimson on a duty day. Hitting the target plays the chime once a day
// (only when it happens here, not on opening the app with it already done).
let goalWas = null, chimed = null;
function ambient(m) {
  const hit = m.goal > 0 && m.doneToday >= m.goal;
  if (hit && goalWas === `${m.t}|false` && chimed !== m.t) { chimed = m.t; setTimeout(() => playSfx('done'), 260); }
  goalWas = `${m.t}|${hit}`;
  const studying = focusS.running() || watchS.active();
  const duty = dutyOn(m.t).mins > 0;
  const mode = hit ? 'goal' : studying ? 'focus' : duty ? 'duty' : '';
  if ((document.body.dataset.glow || '') !== mode) { if (mode) document.body.dataset.glow = mode; else delete document.body.dataset.glow; }
}

function render({ top = false, enter = false, navDir = '' } = {}) {
  applyTheme();
  const y = window.scrollY;
  if (MOVED[S.ui.tab]) S.ui.tab = MOVED[S.ui.tab];
  const tab = VIEWS[S.ui.tab] ? S.ui.tab : 'today';
  const prevTab = lastTab;
  const tabChanged = prevTab !== null && prevTab !== tab;
  if (!navDir && tabChanged) {
    if (MAIN_TABS.includes(prevTab) && MAIN_TABS.includes(tab)) {
      navDir = MAIN_TABS.indexOf(tab) > MAIN_TABS.indexOf(prevTab) ? 'tab-right' : 'tab-left';
    } else if (SUB.includes(tab) && !SUB.includes(prevTab)) {
      navDir = 'push';
    } else if (SUB.includes(prevTab) && !SUB.includes(tab)) {
      navDir = 'pop';
    } else {
      navDir = 'push';
    }
  } else if (!navDir && enter && tab === 'history' && S.ui.histKey) {
    navDir = 'push';
  }
  const shouldEnter = enter || tabChanged;
  lastTab = tab;

  const { title, meta, html } = VIEWS[tab].view();
  document.getElementById('nav-title').textContent = title;
  const navBtnsHtml = SUB.includes(tab)
    ? `<button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button>`
    : `${window.DoctorMe ? '<a class="dm-sw" href="../daypulse/" aria-label="Switch to DayPulse">DayPulse ⇄</a>' : ''}<button class="icon-btn" data-act="cmdk" aria-label="Search (⌘K)"><svg viewBox="0 0 24 24" class="ic"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg></button><button class="icon-btn" data-act="settings" aria-label="Settings">${ICON.gear}</button>
       <button class="icon-btn accent" data-act="quick" aria-label="Quick add">${ICON.plus}</button>`;
  patchDOM(document.getElementById('nav-btns'), navBtnsHtml);

  const view = document.getElementById('view');
  const fq = quoteFor(tab);
  const nextHtml = `<div class="large-title">${meta ? `<div class="eyebrow">${meta}</div>` : ''}<h1>${h(title)}</h1></div>${html}${fq ? `<p class="page-q">${/^[“"]/.test(fq.q) ? h(fq.q) : `“${h(fq.q)}”`}<span>${h(fq.who)} · ${h(fq.src)}</span></p>` : ''}`;

  if (shouldEnter) {
    view.innerHTML = nextHtml;
    if (navDir) view.dataset.nav = navDir;
    else view.removeAttribute('data-nav');
    view.classList.remove('enter');
    void view.offsetWidth;
    view.classList.add('enter'); tweenNumbers(view);
  } else {
    patchDOM(view, nextHtml); tweenNumbers(view);
  }

  const m = metrics();
  ambient(m);
  document.querySelectorAll('#tabs button').forEach(b => {
    b.setAttribute('aria-current', b.dataset.v === tab ? 'page' : 'false');
    const existingBadge = b.querySelector('.badge-n');
    if (b.dataset.v === 'today' && m.due.length) {
      const txt = m.due.length > 99 ? '99+' : String(m.due.length);
      if (existingBadge) { if (existingBadge.textContent !== txt) existingBadge.textContent = txt; }
      else b.insertAdjacentHTML('beforeend', `<span class="badge-n">${txt}</span>`);
    } else if (existingBadge) {
      existingBadge.remove();
    }
  });

  if (shouldEnter) {
    window.scrollTo(0, 0);
  } else if (top) {
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } else if (window.scrollY !== y) {
    window.scrollTo(0, y);
  }
  updateScroll();
  syncSegs(view);
  if (sheetOpen()) renderSheet();
  focusS.renderFocus();
  watchS.renderWatch();
  welcomeV.renderWelcome();
  historyV.recordChanges(); // compare with the last snapshot and log what changed
  writeSummary(); // keeps the next reminder current
}

const keyOf = el => `${el.dataset.act === 'mark' || el.dataset.act === 'unmark' ? 'mark*' : el.dataset.act}|${el.dataset.id || ''}|${el.dataset.v || ''}|${el.dataset.k || ''}`;
const cleanCls = c => String(c || '').replace(/\b(changed|row-changed)\b/g, '').replace(/\s+/g, ' ').trim();
const sigOf = el => `${cleanCls(el.className)}|${el.getAttribute('aria-pressed') || ''}|${el.getAttribute('aria-current') || ''}`;
function stateOf() {
  const m = new Map();
  for (const el of document.querySelectorAll('#view [data-act], #sheet-root [data-act], #tabs [data-act]')) m.set(keyOf(el), sigOf(el));
  return m;
}
// Numbers that change in place (the study ring, the exam countdown) count to their new value.
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const FMT = { hm: n => `${Math.floor(n / 60)}<small>h</small> ${String(n % 60).padStart(2, '0')}<small>m</small>`, n: n => String(n) };
function tweenNumbers(root) {
  for (const el of root.querySelectorAll('[data-count]')) {
    const to = +el.dataset.count, from = el._cv, f = FMT[el.dataset.fmt] || FMT.n; el._cv = to;
    if (from == null || from === to || RM.matches || !Number.isFinite(to)) continue;
    cancelAnimationFrame(el._raf); const t0 = performance.now(), dur = 560;
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.innerHTML = f(Math.round(from + (to - from) * e)); if (k < 1) el._raf = requestAnimationFrame(step); };
    el._raf = requestAnimationFrame(step);
  }
}
function animateChanges(before) {
  for (const el of document.querySelectorAll('#view [data-act], #sheet-root [data-act], #tabs [data-act]')) {
    const was = before.get(keyOf(el));
    if (was !== undefined && was !== sigOf(el)) {
      el.classList.remove('changed');
      void el.offsetWidth;
      el.classList.add('changed');
      const row = el.closest('.item');
      if (row) { row.classList.remove('row-changed'); void row.offsetWidth; row.classList.add('row-changed'); }
    }
  }
}

document.addEventListener('animationend', e => {
  if (e.animationName === 'settle' || e.animationName === 'pop') e.target.classList.remove('changed');
  if (e.animationName === 'rowGlow') e.target.classList.remove('row-changed');
});

// A row with a tick circle is ticked only from its circle, so a tap meant to scroll or read
// never marks a goal or a checklist line done. The circle has a wider invisible hit area (CSS).
let tickHint = 0;
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  if (el.querySelector(':scope > .check') && !e.target.closest('.check')) {
    e.preventDefault();
    if (Date.now() - tickHint > 8000) { tickHint = Date.now(); toast('Tap the circle to tick it'); }
    return;
  }
  const r = fn(el, e);
  save();
  const isNav = r === 'enter' || r === 'push' || r === 'pop';
  const before = isNav ? null : stateOf();
  render({ top: r === 'top', enter: isNav, navDir: r === 'push' || r === 'pop' ? r : '' });
  if (before) animateChanges(before);
  if (typeof r === 'function') r();
});

function runChange(e) {
  for (const m of MODULES) {
    const r = m.onChange?.(e);
    if (r === 'sheet') { renderSheet(); render(); return; } // what's behind the sheet (Today's cards) changes too
    if (r) { render(); return; }
  }
  if (e.target.id === 'whatif') render();
}
// Date and time pickers: iOS fires change while the wheel is still turning, and the redraw that
// follows closed the picker or kept a half-picked date. A picker's value is taken once, when it
// closes (or on a change that comes after it closed), and never twice for the same value.
const PICK = 'input[type="date"],input[type="time"],input[type="datetime-local"],input[type="month"]';
const isPick = el => el instanceof HTMLInputElement && el.matches(PICK);
const TOOK = new WeakMap();
function takePick(el) {
  if (!el.isConnected || TOOK.get(el) === el.value) return;
  TOOK.set(el, el.value);
  runChange({ target: el, type: 'change' });
}
document.addEventListener('focusin', e => { if (isPick(e.target)) TOOK.set(e.target, e.target.value); });
document.addEventListener('focusout', e => { if (isPick(e.target) && TOOK.has(e.target)) takePick(e.target); });
document.addEventListener('change', e => {
  if (isPick(e.target)) { if (document.activeElement !== e.target) takePick(e.target); return; }
  runChange(e);
});

let qTimer;
document.addEventListener('input', e => {
  if (isPick(e.target)) return;
  // Searches redraw only their results, so the keyboard stays open while typing.
  if (e.target.id === 'q') {
    S.ui.q = e.target.value;
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { save(); const r = document.getElementById('lib-results'); if (r) patchDOM(r, videosV.results()); }, 140);
    return;
  }
  if (e.target.id === 'hist-q') {
    S.ui.histQ = e.target.value;
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      save();
      const html = historyV.view().html, box = document.getElementById('hist-list');
      if (box) patchDOM(box, new DOMParser().parseFromString(html, 'text/html').getElementById('hist-list').innerHTML);
    }, 160);
    return;
  }
  if (e.target.id === 'whatif') {
    // Update the number while dragging; the plan redraws when you let go.
    S.ui.whatif = +e.target.value; save();
    const v = document.querySelector('.whatif-v'); if (v) v.textContent = `${e.target.value}h`;
    return;
  }
  for (const m of MODULES) if (m.onInput?.(e)) return;
});

// Large title collapses into the bar smoothly as you scroll.
let scrollRaf = 0;
function updateScroll() {
  scrollRaf = 0;
  const sy = window.scrollY;
  const p = Math.min(1, Math.max(0, sy / 44));
  document.documentElement.style.setProperty('--scroll-p', p.toFixed(3));
  document.body.classList.toggle('scrolled', sy > 34);
}
function onScroll() { if (!scrollRaf) scrollRaf = requestAnimationFrame(updateScroll); }
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', () => syncSegs(), { passive: true });
document.addEventListener('toggle', e => syncSegs(e.target), true);

// App-like touch: no pinch zoom. (Double-tap zoom is off via touch-action in the CSS,
// which doesn't swallow quick taps the way a touchend hack would.)
document.addEventListener('gesturestart', e => e.preventDefault());

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (dialogOpen()) closeDialog();
  else if (sheetOpen()) dismissSheet();
  else if (focusS.cockpitOpen()) { focusS.closeCockpit(); render(); }
  else if (S.ui.focusOpen) { focusS.closeFocus(); render(); }
  else if (S.ui.watchOpen) { watchS.closeWatch(); render(); }
});
// Background redraws (another device's sync, new Health data) wait while you're using a field:
// redrawing would replace it, closing an open time wheel or keyboard under your finger. They run
// as soon as you leave the field.
let deferred = false;
const busyField = () => { const a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('#sheet-root, #view, #focus-root, #dialog-root')); };
document.addEventListener('pg27:render', () => { if (busyField()) { deferred = true; return; } render(); });
document.addEventListener('pg27:sheetclose', e => { for (const m of MODULES) m.onSheetClose?.(e.detail); });
document.addEventListener('focusout', () => { if (deferred) setTimeout(() => { if (deferred && !busyField()) { deferred = false; render(); } }, 0); });

// Redraw when the app comes back, when midnight rolls over, and once a minute on live-time
// screens (Plan, Day) so today's remaining free time ticks down live without interrupting typing.
const nowMin = () => { const n = new Date(); return `${today()}|${n.getHours()}:${n.getMinutes()}`; };
let lastDay = today(), lastMin = nowMin();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { lastDay = today(); lastMin = nowMin(); render(); }
});
setInterval(() => {
  if (document.visibilityState !== 'visible' || busyField()) return;
  const d = today(), m = nowMin(), dayChanged = d !== lastDay, minChanged = m !== lastMin;
  if (!dayChanged && !minChanged) return;
  if (dayChanged && sheetOpen()) return;
  lastDay = d; lastMin = m;
  if (dayChanged || S.ui.tab === 'plan' || S.ui.tab === 'day') render();
}, 15 * 1000);

if (S.ui.focusOpen) S.ui.focusOpen = false;
if (S.ui.watchOpen && !S.watch) S.ui.watchOpen = false;
historyV.setGoalLabels(Object.fromEntries(phases().flatMap(p => p.goals)));
healthS.ingestFromUrl();
// Opened from DayPulse at a revision, a lecture, a study block, the mistakes or duty attendance.
bridge.openFromUrl((k, id) => {
  if (k === 'rev' && id) reviseS.openRevise(id);
  else if (k === 'new' && id) videoS.openMark(id);
  else if (k === 'blk') { const r = dayV.actions.day({ dataset: {} }); render(); if (typeof r === 'function') r(); }
  else if (k === 'mis') { S.ui.tab = 'tests'; render(); }
  else if (k === 'att') attendV.actions['att-open']();
  // From DayPulse's study screen: a Q-bank or PYQ session (or 50/10 sprints), and today's revisions.
  else if (k === 'focus') focusS.openWith(id);
  else if (k === 'revs') { revisionsV.actions.revisions({ dataset: {} }); render({ enter: true }); }
});
historyV.startHistory();
// Every launch starts on Today with a short welcome (not mid-way through some other screen).
const fresh = !welcomeV.needed() && !/[?&]health=/.test(location.search) && helloV.startScreen();
render({ top: true, enter: !fresh });
if (fresh) helloV.showHello(true);
// Hand over from the launch screen in one step: the welcome (or Today) is already drawn under it.
requestAnimationFrame(() => { const b = document.getElementById('boot'); if (b) { b.classList.add('gone'); setTimeout(() => b.remove(), 320); } });
startSync();
updates.startUpdates();
document.addEventListener('pg27:updated', e => toast(`Updated to version ${e.detail}`));
document.addEventListener('pg27:sync', () => { if (S.ui.tab === 'settings') render(); });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  // When a new version takes over, reload once so the whole app is the new version.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}
import './native.js';
import './charts.js';
import { bindSwipes } from './gestures.js';
bindSwipes(document);
