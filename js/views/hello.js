// A short welcome each time the app starts (or comes back after a long break): a greeting,
// the day ahead and the quote of the day. Tap anywhere to begin on Today.
import { S, metrics, today, dayDiff, h, mins, plural, fmtDayLong, nextExam, exams } from '../core.js';
import { QUOTES, quoteIndex } from '../quotes.js';
import { closeSheet } from '../ui.js';

let open = false, hiddenAt = 0;
const root = () => document.getElementById('hello-root');

function greeting() {
  const hr = new Date().getHours();
  return hr < 4 ? 'Still up' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : hr < 22 ? 'Good evening' : 'Late night';
}

function body() {
  const m = metrics(), st = S.settings, t = today();
  const name = (st.name || '').trim();
  const nx = nextExam(t) || { name: 'the exam', date: st.exam }, toExam = dayDiff(t, nx.date);
  const later = exams().filter(x => x.date > nx.date);
  const q = QUOTES[quoteIndex(S.ui)];
  // New videos left today in video runtime (whole minutes), the same figure as Today's line.
  const left = Math.max(0, m.target - m.frToday), doneToday = m.target > 0 && left === 0;
  return `<div class="pgw-card">
    <div class="pgw-date">${fmtDayLong(t)}</div>
    <h1 class="pgw-hi">${greeting()}${name ? `,<br><span>${h(name)}</span>` : ''}</h1>
    <div class="pgw-count">${toExam > 0 ? `<b class="num">${toExam}</b><span>${toExam === 1 ? 'day' : 'days'} to ${h(nx.name)}</span>` : toExam < 0 ? `<b>Done</b><span>${h(nx.name)} was ${plural(-toExam, 'day')} ago · set your next exam in Settings</span>` : `<b>Today</b><span>${h(nx.name)}</span>`}</div>${later.length ? `<div class="pgw-later small">${later.map(x => `${h(x.name || 'Exam')} in ${dayDiff(t, x.date)} days`).join(' · ')}</div>` : ''}
    <ul class="pgw-today">
      <li><span class="hi-ic">🎯</span><span>${m.restToday ? 'Rest day today. Revisions only if you feel like it.' : m.beforeStart ? `Your plan starts on ${fmtDayLong(st.start)}.` : doneToday ? '<b>Today’s new videos are done.</b> Anything more is a head start.' : m.target > 0 ? `<b>${mins(left)}</b> of new videos today` : 'WOR is watched: no new videos left'}</span></li>
      <li><span class="hi-ic">🧠</span><span>${m.due.length ? `<b>${plural(m.due.length, 'revision')}</b> due` : 'No revisions due'}</span></li>
      ${m.streak > 1 ? `<li><span class="hi-ic">🔥</span><span><b>${m.streak}-day</b> streak. Keep it going.</span></li>` : ''}
    </ul>
    <blockquote class="pgw-q">“${h(q.q)}”<cite>${h(q.who)}</cite></blockquote>
    <button class="btn primary block pgw-go" data-hello="go">Let’s begin</button>
  </div>`;
}

export function showHello(atLaunch = false) {
  if (open || !S.onboarded || (navigator.webdriver && !window.PG27_HELLO)) return; // automated tests skip it
  open = true;
  const r = root();
  // At launch it's drawn fully opaque straight away (under the launch screen), so nothing
  // behind it ever shows through; coming back to the app it fades in.
  r.innerHTML = `<div class="pgw${atLaunch ? ' in' : ''}" role="dialog" aria-label="Welcome">${body()}</div>`;
  if (!atLaunch) requestAnimationFrame(() => r.firstElementChild?.classList.add('in'));
}

export function closeHello() {
  if (!open) return;
  open = false;
  const el = root().firstElementChild;
  if (!el) return;
  el.classList.remove('in'); el.classList.add('out');
  setTimeout(() => { if (!open) root().innerHTML = ''; }, 420);
}

// Start fresh on Today, unless a study timer is running (then stay where the timer is).
export function startScreen() {
  if (S.watch || S.focus) return false;
  S.ui.tab = 'today';
  return true;
}

document.addEventListener('click', e => { if (open && e.target.closest('#hello-root')) { e.stopPropagation(); closeHello(); } }, true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  // Back after half an hour or more feels like a fresh start.
  if (hiddenAt && Date.now() - hiddenAt > 30 * 60 * 1000 && startScreen()) {
    closeSheet(); // a fresh start on Today, without last session's sheet over it
    document.dispatchEvent(new Event('pg27:render'));
    showHello();
  }
});
