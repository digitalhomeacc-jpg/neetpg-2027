import {
  S, VIDS, PASSES, metrics, paceInfo, forecast, simulate, finishDate, roadmap, ROAD, nextExam, exams, hoursNeeded, phases, currentPhase, save, dayDiff, addDays, weekStart, studyDays, revInfo, deadlineFor, speedLabel, OVER_CAP,
  h, mins, hrs, sp, plural, fmtDay, fmtDow, fmtDayYear, subjDot, MON, parse,
} from '../core.js';
import { sectionH, CHECK, seg, more, tools, toast } from '../ui.js';
import { pastDays } from './past.js';

// Roadmap: each stage's hours a day (a slider) → how many days → its dates; one bar of the stages
// with your exams marked, what each exam catches you with, and the note about questions.
// First read: the slider is a what-if. It shows when you'd finish at another pace and never
// changes anything by itself; only "Make … my deadline" moves the deadline.
const frTry = m => Math.round(S.ui.frTry ?? m.perDay);
const yr = (d, ref) => d.slice(0, 4) === ref.slice(0, 4) ? fmtDay(d) : `${fmtDay(d)} ${d.slice(0, 4)}`;
function frEstimate(perDay, m) {
  const st = S.settings, d = deadlineFor(perDay);
  if (!d) return { d: null, line: 'more than 10 years away' };
  const diff = d > st.target ? studyDays(addDays(st.target, 1), d) : -studyDays(addDays(d, 1), st.target);
  const ex = exams().filter(e => e.date > m.t);
  const before = ex.filter(e => d < e.date).map(e => h(e.name)), after = ex.filter(e => d >= e.date).map(e => h(e.name));
  return { d, diff, line: `done <b class="${diff > 0 ? 'bad-t' : 'good-t'}">${yr(d, st.target)}</b>${diff ? `, ${plural(Math.abs(diff), 'study day')} ${diff > 0 ? 'after' : 'before'} your deadline` : ', on your deadline'}${after.length ? `, <span class="bad-t">after ${after.join(', ')}</span>` : before.length ? `, before ${before.join(', ')}` : ''}` };
}
function frWhatIf(m, s) {
  const st = S.settings, v = frTry(m), moved = S.ui.frTry != null && Math.round(S.ui.frTry) !== Math.round(m.perDay);
  const real = paceInfo().perDay;
  const E = moved ? frEstimate(v, m) : null;
  return `<div class="fr-wi small">
    <div>${m.overdue ? `Your deadline <b>${fmtDay(st.target)}</b> has passed, so each study day asks for what's left, at most ${mins(OVER_CAP)}: <b>${mins(m.perDay)}</b> of watching` : `Your deadline <b>${fmtDay(st.target)}</b> needs <b>${mins(m.perDay)}</b> of watching a study day`} (${hrs(s.mins * m.planSpeed)} of runtime left at ${speedLabel(m)}). Today's target uses this.</div>
    ${real > 0 ? `<div>Your real pace since ${fmtDay(st.start)}: <b class="${real + 0.5 < m.perDay ? 'bad-t' : 'good-t'}">${mins(real)}</b> a study day → ${frEstimate(real, m).line}. ${Math.round(real) !== v ? `<button class="linkish" data-act="fr-try" data-v="${Math.round(Math.max(5, real))}">Try it</button>` : ''}</div>` : ''}
    ${moved ? `<div class="fr-est">What if <b>${mins(v)}</b> a study day: ${E.line}.</div>
      <div class="btns">${E.d && E.d < st.exam && E.d !== st.target ? `<button class="btn small-btn primary" data-act="fr-deadline" data-v="${E.d}">Make ${yr(E.d, st.target)} my deadline</button>` : ''}<button class="btn small-btn" data-act="fr-try" data-v="">Back to ${mins(m.perDay)}</button></div>`
      : `<div class="muted">Drag the slider to see when you'd finish at another pace. Nothing changes unless you tap the button that appears.</div>`}
  </div>`;
}
const RCOL = { fr: 'p1', r1: 'p2', btr: 'p3', r2: 'p4', r3: 'p4b', r4: 'p5' };
function roadmapCard(m, t) {
  const R = roadmap(), st = S.settings, S0 = R.stages.filter(s => s.from), start = t, end = [R.end, ...R.exams.map(x => x.date)].sort().pop();
  const span = Math.max(1, dayDiff(start, end)), x = d => Math.max(0, Math.min(100, (dayDiff(start, d) / span) * 100));
  const range = (a, b) => `${fmtDay(a)} – ${fmtDay(b)}`;
  return `${sectionH('Roadmap', 'hours a day → days')}
  <section class="card road">
    <div class="road-bar">${S0.map(s => `<i class="${RCOL[s.k]}" style="left:${x(s.from)}%;width:${Math.max(0.6, x(addDays(s.to, 1)) - x(s.from))}%" title="${s.label}"></i>`).join('')}
      ${R.exams.map(e => `<b class="road-ex" style="left:${x(e.date)}%"><span>${h(e.name)}</span></b>`).join('')}</div>
    <div class="road-axis"><span>Today</span><span>${fmtDay(end)}</span></div>
    ${R.stages.map(s => `<div class="road-row">
      <div class="road-h"><span class="road-dot ${RCOL[s.k]}"></span><b>${s.label}</b>
        <span class="road-meta num">${s.k === 'btr' ? `${s.days} study days` : s.mins > 0 ? `${hrs(s.mins)} left` : 'done'}</span></div>
      ${s.k === 'btr'
        ? `<div class="road-ctl"><input type="range" min="10" max="120" step="5" value="${s.days}" data-road="btr" aria-label="BTR days"><span class="road-v num">${s.days} d</span></div>`
        : s.k === 'fr' && s.mins > 0 ? `<div class="road-ctl"><input type="range" min="5" max="720" step="1" value="${frTry(m)}" data-road="fr" data-unit="min" aria-label="First read minutes a day (what if)"><span class="road-v num">${mins(frTry(m))}</span></div>`
        : s.mins > 0 ? `<div class="road-ctl"><input type="range" min="0.5" max="12" step="0.5" value="${s.h}" data-road="${s.k}" aria-label="${s.label} hours a day"><span class="road-v num">${s.h}h/day</span></div>` : ''}
      <div class="road-out small num">${s.from ? `${s.k === 'fr' ? 'Your plan: ' : ''}<b>${s.days} study day${s.days > 1 ? 's' : ''}</b> · ${range(s.from, s.to)}${s.k === 'fr' ? ` at ${mins(m.perDay)}` : ''}` : s.k === 'btr' ? 'Set its days once BTR details are in' : '<span class="good-t">Done</span>'}
        ${s.k === 'fr' && s.mins > 0 ? frWhatIf(m, s) : ''}</div>
    </div>`).join('')}
    ${R.exams.length ? `<div class="road-exams">${R.exams.map(e => `<div class="road-exam"><b>${h(e.name)}</b> <span class="small muted num">${fmtDay(e.date)} · ${dayDiff(t, e.date)} days</span>
      <div class="small">${e.all ? '<span class="good-t">Everything done before it.</span>' : `${e.done.length ? `Done by then: ${e.done.join(', ')}.` : 'Nothing finished by then.'}${e.part.length ? ` In progress: ${e.part.map(p => `${p.label} (${Math.min(99, p.pct)}%)`).join(', ')}.` : ''}`}</div></div>`).join('')}</div>` : ''}
    <p class="road-note">These are hours of <b>watching lectures and revising</b> only. Questions (Q-bank, PYQs, grand tests) need their own time on top, and as the exam nears, more time than the videos.</p>
  </section>`;
}

function timeline(t) {
  const ps = phases(), start = ps[0].start, end = ps[ps.length - 1].end;
  const span = Math.max(1, dayDiff(start, end));
  const x = d => Math.max(0, Math.min(100, (dayDiff(start, d) / span) * 100));
  const segs = ps.map((p, i) => `<div class="tl-seg p${i + 1}${t >= p.start && t <= p.end ? ' cur' : ''}" style="left:${x(p.start)}%;width:${x(addDays(p.end, 1)) - x(p.start)}%"></div>`).join('');
  const months = [];
  for (let d = start; d <= end; d = addDays(d, 1)) if (d.endsWith('-01')) months.push(`<span style="left:${x(d)}%">${MON[parse(d).getMonth()]}</span>`);
  return `<div class="tl"><div class="tl-bar">${segs}<div class="tl-now" style="left:${x(t)}%"></div></div>
    <div class="tl-months">${months.join('')}</div></div>`;
}

export function view() {
  const m = metrics(), st = S.settings, t = m.t;
  const ps = phases(), cur = currentPhase(t);
  const open = S.ui.phase || cur?.id || 'p1';

  const phaseList = ps.map((p, i) => {
    const isCur = cur?.id === p.id, isOpen = open === p.id, past = t > p.end;
    const doneGoals = p.goals.filter(([id]) => S.goals[id]).length;
    const left = t < p.start ? `starts in ${dayDiff(t, p.start)} days` : past ? 'done' : `${dayDiff(t, p.end)} days left`;
    return `<li class="phase${isCur ? ' cur' : ''}${past ? ' past' : ''}">
      <button class="phase-h" data-act="phase" data-v="${p.id}" aria-expanded="${isOpen}">
        <span class="pnum p${i + 1}"><b>${i + 1}</b></span>
        <span class="grow"><span class="t">${h(p.name)}</span><span class="s num">${fmtDay(p.start)} – ${fmtDay(p.end)} · ${left}</span></span>
        <span class="small faint num">${doneGoals}/${p.goals.length}</span>
      </button>
      ${isOpen ? `<div class="phase-b"><p class="small muted">${h(p.blurb)}</p>
        <ul class="list goals">${p.goals.map(([id, label]) => `<li><button class="goal" data-act="goal" data-v="${id}">
          <span class="check sm${S.goals[id] ? ' on' : ''}">${CHECK}</span><span>${h(label)}</span></button></li>`).join('')}</ul></div>` : ''}
    </li>`;
  }).join('');

  // What-if: hours a day you can give, and when that gets WOR done.
  const whatif = S.ui.whatif ?? (Math.round((m.perDay / 60) * 4) / 4 || 3);
  // Revisions come out of the same hours, so simulate day by day rather than divide.
  const withRev = S.ui.whatifRev !== false;
  // New videos only: every hour goes to first watches (runtime at your speed), no revisions.
  const sim = m.remaining > 0 ? (withRev ? simulate(whatif * 60) : { finish: finishDate(whatif * 60 * m.planSpeed), newOnly: true }) : null;
  // Early/late in study days, the unit every other screen uses.
  const wEnd = sim?.finish || null;
  const wDiff = !wEnd ? null : wEnd > st.target ? studyDays(addDays(st.target, 1), wEnd) : -studyDays(addDays(wEnd, 1), st.target);
  const wMsg = !m.remaining ? 'WOR is done.' : !wEnd
    ? `<b class="bad-t">Not done ${sim?.newOnly ? 'in the next 10 years' : `before ${fmtDayYear(st.exam)}`}</b> at ${whatif}h a study day${sim?.newOnly ? '' : ' with revisions taking their share'}.`
    : wDiff <= 0
    ? `Done <b>${fmtDayYear(wEnd)}</b>, ${wDiff === 0 ? 'right on' : `${plural(-wDiff, 'study day')} before`} your ${fmtDay(st.target)} deadline.`
    : `Done <b>${fmtDayYear(wEnd)}</b>, ${plural(wDiff, 'study day')} after your ${fmtDay(st.target)} deadline.`;

  // Day-by-day schedule at today's target.
  const fc = forecast(m);
  const soon = fc.slice(0, 14);
  const later = fc.slice(14);
  const weeks = [];
  for (const d of later) {
    const w = weekStart(d.date);
    let wk = weeks[weeks.length - 1];
    if (!wk || wk.w !== w) { wk = { w, total: 0, subjects: [], n: 0 }; weeks.push(wk); }
    wk.total += d.total; wk.n += d.items.length;
    for (const { v } of d.items) if (!wk.subjects.includes(v.subject)) wk.subjects.push(v.subject);
  }

  // Revisions by due date (overdue ones count as today).
  const revBy = {};
  for (const v of VIDS) { const r = revInfo(v, t); if (r?.k && r.due) { const d = r.due < t ? t : r.due; (revBy[d] ||= []).push({ v, r }); } }
  const revWeeks = Array.from({ length: 8 }, (_, i) => {
    const w = addDays(weekStart(t), i * 7);
    let tot = 0, n = 0;
    for (let j = 0; j < 7; j++) for (const x of revBy[addDays(w, j)] || []) { tot += x.r.budget; n++; }
    return { w, tot, n };
  });
  const maxW = Math.max(60, ...revWeeks.map(w => w.tot));

  const dayRow = d => { const rv = revBy[d.date] || []; const rvMins = rv.reduce((a, x) => a + x.r.budget, 0); return `<li class="day">
    <div class="day-h"><span class="t num">${d.date === t ? 'Today' : fmtDow(d.date)} ${d.planned ? '<span class="pill accent">Your plan</span>' : '<span class="pill">Suggested</span>'}</span>
      <span class="row" style="gap:10px"><span class="small faint num">${mins(d.total + rvMins)}</span><button class="link" data-act="plan-day" data-v="${d.date}">Edit</button></span></div>
    ${rv.length ? `<ul class="list">${rv.map(({ v, r }) => `<li><button class="day-v" data-act="revise" data-id="${v.id}"><span class="rtag">${r.k.toUpperCase()}</span><span class="grow">${h(v.title)}</span><span class="small faint num">${mins(r.budget)}</span></button></li>`).join('')}</ul>` : ''}
    <ul class="list">${d.items.map(({ v, real }) => `<li><button class="day-v" data-act="open-video" data-id="${v.id}">${subjDot(v.subject)}<span class="grow">${h(v.title)}</span><span class="small faint num">${mins(real)}</span></button></li>`).join('')}</ul>
  </li>`; };
  const dayHtml = soon.slice(0, 4).map(dayRow).join(''), dayHtmlLater = soon.slice(4).map(dayRow).join('');

  return {
    title: 'Plan',
    meta: (() => { const fr = roadmap().stages[0]; return fr.to ? `WOR done by ${fmtDay(fr.to)}` : 'WOR watched'; })(),
    html: `
  <section class="card">
    <div class="row" style="margin-bottom:12px"><div class="grow"><div class="small muted">Now</div><div class="status">${cur ? h(cur.name) : 'Exam done'}</div></div>
      ${(() => { const nx = nextExam(t); return nx ? `<div style="text-align:right"><div class="small muted">${h(nx.name)}</div><div class="status num">${dayDiff(t, nx.date)} days</div></div>` : ''; })()}</div>
    ${timeline(t)}
  </section>

  ${roadmapCard(m, t)}

  ${more('plan-detail', 'Phases with goals, and the day-by-day “what if”', `
  ${sectionH('Phases', 'tap to see goals')}
  <ul class="card flush list phases">${phaseList}</ul>

  ${m.remaining > 0 ? `
  ${sectionH('What if', 'real hours a day')}
  <section class="card">
    <div class="row"><input type="range" id="whatif" min="1" max="8" step="0.25" value="${whatif}" aria-label="Hours a day"><span class="whatif-v num">${whatif}h</span></div>
    <p class="small" style="margin:10px 0 0">${wMsg}</p>
    ${seg('whatif-rev', [['1', 'Revisions included'], ['0', 'New videos only']], withRev ? '1' : '0')}
    ${sim?.newOnly ? '<p class="small muted" style="margin:6px 0 0">Every hour goes to new videos here. In reality revisions also need time, so switch back to see the honest date.</p>' : ''}
    ${sim && !sim.newOnly ? `<p class="small muted" style="margin:6px 0 0">Counts revisions too: they come out of the same ${whatif}h, up to <b class="num">${mins(sim.revPeak)}</b> on the busiest day. Over the whole plan, revisions take <b class="num">${hrs(sim.revTotal)}</b> and new videos <b class="num">${hrs(sim.newTotal)}</b>.</p>` : ''}
    ${(() => { const need = hoursNeeded(); return `<p class="small" style="margin:8px 0 0">${need ? `To finish by ${fmtDay(st.target)} you need about <b class="num">${mins(need * 60)}</b> every study day (to the nearest 15 min), revisions included` : `Your ${fmtDay(st.target)} deadline can't be met even at 14h a day`}. Each study day's new-video share alone is ${mins(m.perDay)}; revisions come on top.</p>`; })()}
    ${sim && !sim.newOnly ? `<div class="rounds">${[['First watch', sim.finish, 0], ...PASSES.slice(1).map(k => [k.toUpperCase(), sim.passDone[k], sim.passLeft[k]])].map(([l, d, left]) => `<div class="round${d ? '' : ' miss'}"><span>${l}</span><b class="num">${d ? fmtDay(d) : 'Not by the exam'}</b>${d ? '' : `<em class="num">${left} left</em>`}</div>`).join('')}</div>
    <p class="hint">When every video has had each round, at ${whatif}h a day. A round "not by the exam" means some videos won't get it in time: add hours, start revisions earlier, or accept fewer rounds for weak-yield topics.</p>` : ''}
    <p class="small faint" style="margin:4px 0 0">Change the deadline or rest days in Settings.</p>
  </section>
  ` : ''}
  `)}

  ${m.remaining > 0 ? `
  ${sectionH('Next two weeks', `<button class="link" data-act="plan-day" data-v="${addDays(t, 1)}">Plan a day</button>`)}
  <button class="btn primary block" data-act="plan-week" style="margin:0 0 10px">Plan the week</button>
  ${tools([['day', '🗓', 'Day planner'], ['duty-open', '🏥', 'Duty'], ['revisions', '🔁', 'Revisions', 'data-v="r1"'], ['backlog', '⚠️', 'Backlogs'], ['ics', '📅', 'Calendar'], ['rehearsals', '🎯', 'GT rehearsal'], ['final-preview', '🏁', 'Final 7 days'], ['past', '📈', 'Past days']])}
  <p class="small faint" style="margin:0 4px 8px">Days you plan keep exactly your lectures. The rest are filled in sheet order at ${mins(m.perDay)} a study day.</p>
  <ul class="card flush list daylist">${dayHtml}</ul>
  ${dayHtmlLater ? more('plan-days', `The ${soon.length - 4} study days after that`, `<ul class="card flush list daylist">${dayHtmlLater}</ul>`) : ''}

  ${more('plan', 'More: revision load by week, and the weeks after', `  ${sectionH('Revision load', 'next 8 weeks')}
  <section class="card">
    <div class="wbars">${revWeeks.map(w => `<div class="wbar"><span class="wb" style="height:${Math.max(3, (w.tot / maxW) * 100)}%" title="${w.n} revisions"></span><span class="wv num">${w.tot ? hrs(w.tot) : ''}</span><span class="wl num">${fmtDay(w.w)}</span></div>`).join('')}</div>
    <p class="small faint" style="margin:10px 0 0">Every video you watch adds 4 revisions, each shorter than the last. This load grows as you watch more, so keep clearing what's due.</p>
  </section>

  ${weeks.length ? `${sectionH('After that')}
  <ul class="card flush list">${weeks.map(w => `<li class="item"><div class="grow"><div class="t num">Week of ${fmtDay(w.w)}</div>
    <div class="s">${w.subjects.map(s => `${subjDot(s)}${h(s)}`).join(' · ')}</div></div><div class="end num">${hrs(w.total)}<br>${w.n} videos</div></li>`).join('')}</ul>` : ''}
  `)}
  ` : ''}`,
  };
}

// One all-day event per study day, with what's planned and a 7 am alert.
function icsFile(days, revBy) {
  const esc = x => String(x).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = days.slice(0, 14).map(d => {
    const rv = revBy[d.date] || [], ymd = d.date.replace(/-/g, ''), next = addDays(d.date, 1).replace(/-/g, '');
    const total = d.total + rv.reduce((a, x) => a + x.r.budget, 0);
    const lines = [...rv.map(x => `${x.r.k.toUpperCase()} ${x.v.title} (${mins(x.r.budget)})`), ...d.items.map(x => `${x.v.title} (${mins(x.real)})`)];
    return ['BEGIN:VEVENT', `UID:pg27-${ymd}@neetpg-2027`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${esc(`PG 2027 · ${mins(total)}${rv.length ? ` · ${rv.length} revision${rv.length > 1 ? 's' : ''}` : ''}`)}`,
      `DESCRIPTION:${esc(lines.join('\n'))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc('PG 2027: today\'s plan')}`, 'TRIGGER:PT7H', 'END:VALARM', 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PG 2027//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}

export function onChange(e) {
  if (e.target.dataset?.road === 'fr') {
    // What-if only: remember the value for the estimate; the deadline stays as it is.
    const v = Math.round(+e.target.value);
    if (v === Math.round(metrics().perDay)) delete S.ui.frTry; else S.ui.frTry = v;
    save(); return true;
  }
  if (e.target.dataset?.road) { const k = e.target.dataset.road, v = +e.target.value; (S.settings.road ||= {})[k] = e.target.dataset.unit === 'min' ? v / 60 : v; save(); return true; }
  if (e.target.hasAttribute?.('data-btr-days')) { const n = Math.round(+e.target.value); if (n >= 10 && n <= 150) { S.settings.btrDays = n; save(); } return true; }
  const k = e.target.dataset?.round; if (!k) return false;
  const edge = e.target.dataset.edge, v = e.target.value;
  const R = (S.settings.rounds ||= {}), r = (R[k] ||= {});
  if (edge === 'hours') r.hours = v === '' ? '' : Math.max(0, +v);
  else if (v) r[edge] = v; else delete r[edge];
  save(); return true;
}

export const actions = {
  'whatif-rev': el => { S.ui.whatifRev = el.dataset.v === '1'; },
  'fr-try': el => { if (el.dataset.v) S.ui.frTry = +el.dataset.v; else delete S.ui.frTry; save(); },
  'fr-deadline': el => {
    const st = S.settings, d = el.dataset.v, was = st.target;
    if (!d || d >= st.exam) { toast(`That would end after your exam (${fmtDay(st.exam)}).`); return; }
    st.target = d; delete S.ui.frTry; if (st.road) delete st.road.fr; save();
    toast(`WOR deadline is now ${fmtDay(d)} (was ${fmtDay(was)}). Today's target follows.`, () => { st.target = was; save(); });
  },
  'ics': () => {
    const m = metrics(), t = m.t, revBy = {};
    for (const v of VIDS) { const r = revInfo(v, t); if (r?.k && r.due) { const d = r.due < t ? t : r.due; (revBy[d] ||= []).push({ v, r }); } }
    const blob = new Blob([icsFile(forecast(m), revBy)], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'pg27-next-14-days.ics'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
  'phase': el => { S.ui.phase = S.ui.phase === el.dataset.v ? '' : el.dataset.v; save(); },
  'goal': el => { const id = el.dataset.v; if (S.goals[id]) delete S.goals[id]; else S.goals[id] = true; save(); },
};

// While a roadmap slider moves, show its value; the days and dates follow when you let go.
export function onInput(e) {
  const k = e.target.dataset?.road; if (!k) return false;
  const v = e.target.parentElement?.querySelector('.road-v');
  if (v) v.textContent = k === 'btr' ? `${e.target.value} d` : e.target.dataset.unit === 'min' ? mins(+e.target.value) : `${e.target.value}h/day`;
  if (k === 'fr') { const box = e.target.closest('.road-row')?.querySelector('.fr-est, .fr-wi .muted'); if (box) { box.className = 'fr-est'; box.innerHTML = `What if <b>${mins(+e.target.value)}</b> a study day: ${frEstimate(+e.target.value, metrics()).line}.`; } }
  return true;
}
