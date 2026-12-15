// GT rehearsals at exam time, and the final-week plan.
import { S, save, today, uid, addDays, dow, h, fmtDow, fmtDayLong, subjDot } from '../core.js';
import { openSheet, toast, CHECK } from '../ui.js';

/* ---------- GT rehearsal at exam time ---------- */
const CHECKS = [
  ['sleep', 'Asleep by 10:30 pm the night before'],
  ['wake', 'Up by 6:30, light breakfast'],
  ['start', 'Start at 9:00 sharp, exam hours (9:00–12:30)'],
  ['nophone', 'Phone in another room, no breaks beyond the real ones'],
  ['review', 'Review every wrong answer within 24 hours'],
];
export function rehearsalCard() {
  const t = today();
  const r = S.rehearsals.find(x => x.date === t) || S.rehearsals.find(x => x.date === addDays(t, 1));
  if (!r) return '';
  const tomorrow = r.date !== t;
  return `<section class="card rehearsal"><div class="rh-h">🎯 ${tomorrow ? 'Tomorrow' : 'Today'}: GT rehearsal at exam time</div>
    <ul class="list goals">${CHECKS.filter(([k]) => !tomorrow || ['sleep', 'wake'].includes(k)).map(([k, l]) => `<li><button class="goal" data-act="rh-check" data-id="${r.id}" data-v="${k}">
      <span class="check sm${r.checks?.[k] ? ' on' : ''}">${CHECK}</span><span>${l}</span></button></li>`).join('')}</ul>
    ${tomorrow ? '' : `<button class="btn primary block" data-act="new-test" style="margin-top:10px">Log this GT</button>`}</section>`;
}
function rehearsalBody() {
  const next = S.rehearsals.filter(x => x.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  let d = today(); while (dow(d) !== 0) d = addDays(d, 1); // the next Sunday
  return `<h3>GT rehearsals</h3><div class="sub">Grand tests taken exactly like the exam: same hours, same routine. The app reminds you the night before and walks you through the day.</div>
    <div class="field"><label for="rh-date">Date</label><input id="rh-date" type="date" value="${d}" min="${today()}"></div>
    <button class="btn primary block" data-act="rh-add">Schedule rehearsal</button>
    ${next.length ? `<ul class="list mini-list" style="margin-top:14px">${next.map(x => `<li class="item"><div class="grow">🎯 ${fmtDayLong(x.date)}</div><button class="icon-mini danger" data-act="rh-del" data-id="${x.id}">✕</button></li>`).join('')}</ul>` : ''}`;
}

/* ---------- final 7 days ---------- */
function weakest() {
  const score = {};
  for (const x of S.mistakes.filter(m => !m.done)) score[x.subject] = (score[x.subject] || 0) + 1;
  // The five latest tests by date (they can be logged in any order).
  for (const t of [...S.tests].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)) for (const [sj, [, w]] of Object.entries(t.subj || {})) score[sj] = (score[sj] || 0) + w;
  return Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s]) => s);
}
export function finalPlan(examDays) {
  const weak = weakest();
  const day = n => n === 1
    ? [['Morning', 'High-yield sheet, once through'], ['Afternoon', 'Light: images and formulas only. No new topics, no GT'], ['Evening', 'Admit card, ID, route and timing ready'], ['10 pm', 'Sleep']]
    : [['6:30', 'Wake at exam time'],
      ['9:00–12:30', [7, 5, 3].includes(n) ? 'GT rehearsal at exam hours' : `Weakest subjects: ${weak.slice(0, 2).join(' and ') || 'from your mistakes diary'}`],
      ['2–5 pm', [7, 5, 3].includes(n) ? 'Review every wrong answer from the morning GT' : 'Mistakes diary: every open mistake once'],
      ['5–7 pm', 'High-yield sheet (your pins)'],
      ['7–9 pm', 'Anki reviews only, nothing new'],
      ['10:30 pm', 'Sleep']];
  const days = [7, 6, 5, 4, 3, 2, 1].filter(n => examDays == null || n <= Math.max(1, examDays));
  return `<div class="final">${weak.length ? `<p class="small" style="margin:0 0 10px">Weakest right now: ${weak.map(s => `${subjDot(s)}<b>${h(s)}</b>`).join(', ')} (open mistakes and GT losses).</p>` : ''}
    ${days.map(n => `<div class="fd"><div class="fd-h">${n === 1 ? 'The day before' : `${n} days to go`}</div>${day(n).map(([tm, what]) => `<div class="fd-r"><span class="num">${tm}</span><span>${h(what)}</span></div>`).join('')}</div>`).join('')}</div>`;
}
export function finalCard(m) {
  if (m.examDays > 7 || m.examDays < 0) return '';
  if (m.examDays === 0) return `<section class="card final-card"><div class="rh-h">🏁 Exam day</div><p class="small" style="margin:6px 0 0">Nothing new today. Admit card and ID, reach early, and trust what you've done.</p></section>`;
  return `<section class="card final-card"><div class="rh-h">🏁 Final ${m.examDays} day${m.examDays === 1 ? '' : 's'}: nothing new, only what you already know</div>${finalPlan(m.examDays)}</section>`;
}

export const actions = {


  'rehearsals': () => openSheet(rehearsalBody),
  'rh-add': () => { const d = document.getElementById('rh-date').value; if (!d) return; if (S.rehearsals.some(x => x.date === d)) { toast('Already scheduled that day'); return; } const id = uid(); S.rehearsals.push({ id, date: d, checks: {} }); save(); toast(`GT rehearsal on ${fmtDow(d)}`, () => { S.rehearsals = S.rehearsals.filter(x => x.id !== id); save(); }); },
  'rh-del': el => { const i = S.rehearsals.findIndex(x => x.id === el.dataset.id); if (i < 0) return; const [gone] = S.rehearsals.splice(i, 1); save(); toast(`Rehearsal on ${fmtDow(gone.date)} removed`, () => { S.rehearsals.splice(i, 0, gone); save(); }); },
  'rh-check': el => { const r = S.rehearsals.find(x => x.id === el.dataset.id); r.checks ||= {}; r.checks[el.dataset.v] = !r.checks[el.dataset.v]; save(); },
  'final-preview': () => openSheet(() => `<h3>Final 7 days</h3><div class="sub">This becomes your Today screen in the last week. Rehearsal GTs on days 7, 5 and 3.</div>${finalPlan(null)}`),
};
