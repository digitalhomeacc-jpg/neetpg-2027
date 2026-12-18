// Subject board: every subject in one place, weakest first, from your own data only. Accuracy joins
// your last five tests with a subject breakdown and the Q-bank/PYQ sessions you gave a subject
// (questions with a "right" count). Each subject opens to what's left and one tap to act on it.
import { S, VIDS, PASSES, SUBJECTS, prog, save, today, addDays, h, mins, hrs, pct, plural, subjDot, subjHue, fmtDay, revCount } from '../core.js';
import { sectionH, openSheet, closeSheet, haptic } from '../ui.js';
import { due as recallDue } from './recall.js';

const MIN_Q = 20; // fewer answered questions than this isn't an accuracy yet

export function subjectStats() {
  const R = Object.fromEntries(SUBJECTS.map(sj => [sj, { sj, vids: 0, watched: 0, left: 0, revs: {}, tc: 0, tw: 0, tN: 0, qn: 0, qq: 0, qc: 0, qLast: null, mis: 0, pins: 0, rc: 0 }]));
  const passes = PASSES.filter(k => k !== 'fr').slice(0, revCount());
  for (const v of VIDS) {
    const r = R[v.subject]; if (!r) continue;
    const p = prog(v.id); r.vids++;
    if (p.fr) r.watched++; else r.left += v.mins;
    for (const k of passes) if (p[k]) r.revs[k] = (r.revs[k] || 0) + 1;
  }
  const T = S.tests.filter(t => t.subj && Object.keys(t.subj).length).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  for (const t of T) for (const [sj, [c, w]] of Object.entries(t.subj)) if (R[sj]) { R[sj].tc += c; R[sj].tw += w; R[sj].tN++; }
  for (const x of S.sessions) {
    const r = R[x.subj]; if (!r || !x.q) continue;
    r.qn += x.q; if (x.c != null) { r.qq += x.q; r.qc += x.c; }
    if (!r.qLast || x.d > r.qLast) r.qLast = x.d;
  }
  for (const x of S.mistakes) if (!x.done && R[x.subject]) R[x.subject].mis++;
  for (const p of S.pins) { const sj = VIDS.find(v => v.id === p.video)?.subject; if (!p.done && R[sj]) R[sj].pins++; }
  for (const c of recallDue()) if (R[c.subj]) R[c.subj].rc++;
  for (const r of Object.values(R)) {
    r.ans = r.tc + r.tw + r.qq; r.right = r.tc + r.qc;
    r.acc = r.ans >= MIN_Q ? r.right / r.ans : null;
    r.lost = r.tw * 5; // each wrong answer in a test costs 5 marks
    r.frPct = r.vids ? r.watched / r.vids : 0;
  }
  return Object.values(R).filter(r => r.vids || r.ans || r.mis);
}

// Weakest first: subjects with an accuracy (lowest first), then watched ones never practised, then the rest.
function ranked(rows) {
  const g = r => r.acc != null ? 0 : r.watched ? 1 : 2;
  return [...rows].sort((a, b) => g(a) - g(b) || (a.acc ?? 0) - (b.acc ?? 0) || b.watched - a.watched || b.lost - a.lost);
}
const tone = a => a == null ? '' : a < 0.5 ? 'bad' : a < 0.65 ? 'warn' : 'good';
const aTone = a => a == null ? '' : a >= 0.75 ? 'good' : a >= 0.55 ? 'warn' : 'bad'; // mastery-card thresholds
const ageD = d => d ? Math.round((Date.parse(today()) - Date.parse(d)) / 864e5) : null;
const debt = r => r.mis + r.pins + r.rc + Math.min(30, ageD(r.qLast) ?? 30) / 10;
const SORTS = [['weakest', 'Weakest'], ['overdue', 'Overdue'], ['progress', 'Progress'], ['az', 'A–Z']];
function sorted(rows, k) {
  if (k === 'overdue') return [...rows].sort((a, b) => debt(b) - debt(a) || a.sj.localeCompare(b.sj));
  if (k === 'progress') return [...rows].sort((a, b) => a.frPct - b.frPct || a.sj.localeCompare(b.sj));
  if (k === 'az') return [...rows].sort((a, b) => a.sj.localeCompare(b.sj));
  return ranked(rows);
}
function mini(f) {
  const C = 2 * Math.PI * 15;
  return `<svg class="sm-ring" viewBox="0 0 36 36" aria-hidden="true"><circle class="t" cx="18" cy="18" r="15"/><circle class="b" cx="18" cy="18" r="15" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - Math.min(1, f))).toFixed(1)}"/></svg>`;
}
function card(r, passes) {
  const q = ageD(r.qLast), qT = q == null ? '' : q > 28 ? 'bad' : q > 14 ? 'warn' : '';
  const dots = [['fr', r.frPct], ...passes.map(k => [k, r.vids ? (r.revs[k] || 0) / r.vids : 0])]
    .map(([k, f]) => `<i class="${f >= 0.9 ? 'on' : f > 0 ? 'part' : ''}" style="--f:${f.toFixed(2)}" title="${k.toUpperCase()} ${Math.round(f * 100)}%"></i>`).join('');
  return `<div class="sm-card" role="button" tabindex="0" data-act="sb-open" data-v="${h(r.sj)}" style="--h:${subjHue(r.sj)}">
    <div class="sm-top"><span class="sm-rw">${mini(r.frPct)}<b class="num">${Math.round(r.frPct * 100)}</b></span>
      <span class="sm-acc num ${aTone(r.acc)}">${r.acc != null && r.ans >= MIN_Q ? pct(r.acc) : '–'}</span></div>
    <div class="sm-n">${h(r.sj)}</div>
    <div class="sm-s num">${r.watched}/${r.vids} watched</div>
    <div class="sm-dots" aria-label="Passes">${dots}</div>
    <div class="sm-debt num"><span title="Open mistakes">✕${r.mis}</span><span title="Open pins">⚑${r.pins}</span><span title="Recall due">◎${r.rc}</span><span class="${qT}" title="Last questions">${q == null ? 'no Qs' : q === 0 ? 'Qs today' : `Qs ${q}d`}</span></div>
    <button class="sm-go" data-act="sprint-subj" data-v="${h(r.sj)}">25m Sprint</button>
  </div>`;
}

export function view() {
  const rows = ranked(subjectStats()), withAcc = rows.filter(r => r.acc != null);
  const untested = rows.filter(r => r.acc == null && r.frPct >= 0.5);
  const lostTop = [...rows].filter(r => r.lost).sort((a, b) => b.lost - a.lost).slice(0, 2);
  const sk = S.ui.sbSort || 'weakest', passes = PASSES.filter(k => k !== 'fr').slice(0, revCount());
  const weak = withAcc[0], strong = withAcc[withAcc.length - 1];
  const lines = [];
  if (weak) lines.push(`<li><b>Weakest: ${subjDot(weak.sj)}${h(weak.sj)}</b>, ${pct(weak.acc)} right over ${weak.ans} questions${strong && strong !== weak ? `; strongest ${h(strong.sj)} at ${pct(strong.acc)}` : ''}.</li>`);
  if (lostTop.length) lines.push(`<li>In your tests, <b>${lostTop.map(r => `${h(r.sj)} −${r.lost}`).join('</b> and <b>')}</b> marks went to wrong answers.</li>`);
  if (untested.length) lines.push(`<li><b>${plural(untested.length, 'subject')} watched but never practised</b> (${untested.slice(0, 4).map(r => h(r.sj)).join(', ')}${untested.length > 4 ? '…' : ''}). Questions now, before they fade.</li>`);
  if (!withAcc.length) lines.push(`<li>Accuracy shows once a subject has ${MIN_Q} answered questions: give your Q-bank sessions a subject when you log the count, or add a subject breakdown to a test.</li>`);
  return {
    title: 'Subjects', meta: `${withAcc.length} of ${rows.length} with an accuracy`,
    html: `
  <section class="card"><ul class="conseq">${lines.join('')}</ul></section>
  <div class="sm-sort" role="tablist">${SORTS.map(([k, l]) => `<button class="ec-fc" data-act="sb-sort" data-v="${k}" aria-selected="${k === sk}">${l}</button>`).join('')}</div>
  <div class="sm-grid">${sorted(rows, sk).map(r => card(r, passes)).join('')}</div>
  <p class="hint">Accuracy = right ÷ answered, from your last 5 tests with a subject breakdown plus Q-bank/PYQ sessions logged with a subject and a "right" count. Shown from ${MIN_Q} answered questions.</p>`,
  };
}

let cur = null;
function sheet() {
  const r = subjectStats().find(x => x.sj === cur); if (!r) return '<h3>Subject</h3>';
  const t = today(), passes = PASSES.filter(k => k !== 'fr').slice(0, revCount());
  const qAcc = r.qq ? r.qc / r.qq : null, tAcc = r.tc + r.tw ? r.tc / (r.tc + r.tw) : null;
  return `<h3>${subjDot(r.sj)}${h(r.sj)}</h3>
    <div class="sub">${r.acc != null ? `${pct(r.acc)} right over ${r.ans} questions` : r.ans ? `${r.ans} questions answered: ${MIN_Q} needed for an accuracy` : 'No questions answered yet'}</div>
    <ul class="ins-list">
      <li class="ins-row"><span>First read</span><span class="num"><b>${r.watched}/${r.vids}</b>${r.left ? ` · ${hrs(r.left)} left` : ' · done'}</span></li>
      ${passes.map(k => `<li class="ins-row"><span>${k.toUpperCase()} from notes</span><span class="num">${r.revs[k] || 0}/${r.vids}</span></li>`).join('')}
      <li class="ins-row"><span>Tests (last 5 with a breakdown)</span><span class="num">${r.tc + r.tw ? `${r.tc} right, ${r.tw} wrong · ${pct(tAcc)}${r.lost ? ` · <b class="bad-t">−${r.lost}</b>` : ''}` : '—'}</span></li>
      <li class="ins-row"><span>Q-bank &amp; PYQs</span><span class="num">${r.qn ? `${r.qn} Qs${qAcc != null ? ` · ${pct(qAcc)}` : ''}${r.qLast ? ` · last ${r.qLast === t ? 'today' : fmtDay(r.qLast)}` : ''}` : '—'}</span></li>
      <li class="ins-row"><span>Open mistakes · pins</span><span class="num">${r.mis} · ${r.pins}</span></li>
    </ul>
    <div class="sb-acts">
      <button class="btn primary" data-act="focus-as" data-v="qbank" data-subj="${h(r.sj)}">❓ Q-bank: ${h(r.sj)}</button>
      ${r.rc ? `<button class="btn" data-act="recall-go" data-subj="${h(r.sj)}">🧠 Recall ${plural(r.rc, 'card')}</button>` : ''}
      ${r.left ? `<button class="btn" data-act="sb-plan" data-v="${h(r.sj)}">📅 Plan its lectures</button>` : ''}
      <button class="btn" data-act="sb-lib" data-v="${h(r.sj)}">▶︎ Open in Library</button>
      <button class="btn" data-act="new-mistake" data-subj="${h(r.sj)}">✍️ Log a mistake</button>
    </div>`;
}

export const actions = {
  subjects: () => { if (S.ui.tab !== 'subjects') { S.ui.subjBack = S.ui.tab; S.ui.tab = 'subjects'; } return 'enter'; },
  'sb-sort': el => { S.ui.sbSort = el.dataset.v; haptic('log'); },
  'sb-open': el => { cur = el.dataset.v; openSheet(sheet); },
  'sb-lib': el => { closeSheet(); S.ui.tab = 'videos'; S.ui.subject = el.dataset.v; S.ui.q = ''; save(); return () => document.getElementById('subject-list')?.scrollIntoView({ block: 'start' }); },
  'sb-plan': el => { import('./planner.js').then(p => p.openPlanner(addDays(today(), new Date().getHours() >= 17 ? 1 : 0), el.dataset.v)); },
};
