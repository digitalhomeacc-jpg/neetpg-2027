// Subject board: every subject in one place, weakest first, from your own data only. Accuracy joins
// your last five tests with a subject breakdown and the Q-bank/PYQ sessions you gave a subject
// (questions with a "right" count). Each subject opens to what's left and one tap to act on it.
import { S, VIDS, PASSES, SUBJECTS, prog, save, today, addDays, h, mins, hrs, pct, plural, subjDot, subjHue, fmtDay, revCount } from '../core.js';
import { sectionH, openSheet, closeSheet } from '../ui.js';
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

export function view() {
  const rows = ranked(subjectStats()), withAcc = rows.filter(r => r.acc != null);
  const untested = rows.filter(r => r.acc == null && r.frPct >= 0.5);
  const lostTop = [...rows].filter(r => r.lost).sort((a, b) => b.lost - a.lost).slice(0, 2);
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
  ${sectionH('Weakest first', 'accuracy · first read · to revisit')}
  <ul class="card flush list sb-list">${rows.map(r => `<li><button class="sb-row" data-act="sb-open" data-v="${h(r.sj)}" style="--h:${subjHue(r.sj)}">
    <span class="sb-top"><span class="sb-n">${subjDot(r.sj)}${h(r.sj)}</span><b class="num sb-acc ${tone(r.acc)}">${r.acc != null ? pct(r.acc) : r.ans ? `${r.ans} Qs` : '—'}</b></span>
    <span class="sb-bar"><i style="width:${(r.frPct * 100).toFixed(1)}%"></i></span>
    <span class="sb-s num">First read ${r.watched}/${r.vids}${r.ans ? ` · ${r.ans} Qs` : ''}${r.mis ? ` · ${r.mis} mistake${r.mis > 1 ? 's' : ''}` : ''}${r.rc ? ` · ${r.rc} to recall` : ''}</span>
  </button></li>`).join('')}</ul>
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
  'sb-open': el => { cur = el.dataset.v; openSheet(sheet); },
  'sb-lib': el => { closeSheet(); S.ui.tab = 'videos'; S.ui.subject = el.dataset.v; S.ui.q = ''; save(); return () => document.getElementById('subject-list')?.scrollIntoView({ block: 'start' }); },
  'sb-plan': el => { import('./planner.js').then(p => p.openPlanner(addDays(today(), new Date().getHours() >= 17 ? 1 : 0), el.dataset.v)); },
};
