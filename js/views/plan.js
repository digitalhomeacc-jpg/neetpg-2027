import {
  S, VIDS, PASSES, SOURCES, MAX_REVS, btrReady, frSource, srcName, revCount, afterMode, metrics, paceInfo, forecast, simulate, finishDate, roadmap, autoFitRoadDates, nextExam, exams, hoursNeeded, phases, currentPhase, save, dayDiff, addDays, weekStart, studyDays, revInfo, deadlineFor, speedLabel, overCap,
  h, mins, hrs, plural, fmtDay, fmtDayYear, MON, parse,
} from '../core.js';
import { sectionH, CHECK, seg, more, tools, toast } from '../ui.js';
import { weekPlanner } from './week.js';
import { planChange } from './settings.js';

// Roadmap: each stage's hours a day (a slider) → how many days → its dates; one bar of the stages
// with your exams marked, whether your intended revisions finish before the exam, and the what-if.
const frTry = m => Math.round(S.ui.frWhat ?? m.perDay);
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
  const st = S.settings, v = frTry(m), moved = S.ui.frWhat != null && Math.round(S.ui.frWhat) !== Math.round(m.perDay);
  const real = paceInfo().perDay;
  const E = moved ? frEstimate(v, m) : null;
  const bothNote = frSource() === 'both' && s.from
    ? `<div>Order: <b>WOR first</b> (${s.worLeft > 0 ? `${hrs(s.worLeft)} left, done ${yr(s.worTo, st.target)}` : 'done'}) → <b>BTR</b> (${s.btrLeft > 0 ? `${hrs(s.btrLeft)} left, ${yr(s.btrFrom, st.target)} – ${yr(s.to, st.target)}` : 'done'}).</div>` : '';
  return `<div class="fr-wi small">
    ${bothNote}
    <div>${m.overdue ? `Deadline <b>${fmtDay(st.target)}</b> passed → cap <b>${mins(m.perDay)}</b>/day (max ${mins(overCap(m.planSpeed))} at ${speedLabel(m)})` : `Target <b>${fmtDay(st.target)}</b> needs <b>${mins(m.perDay)}/day</b>`} · ${mins(s.mins)} left.</div>
    ${real > 0 ? `<div>Your pace since ${fmtDay(st.start)}: <b class="${Math.round(real) < Math.round(m.perDay) ? 'bad-t' : 'good-t'}">${mins(real)}/day</b> → ${frEstimate(real, m).line}. ${Math.round(real) !== v ? `<button class="linkish" data-act="fr-try" data-v="${Math.round(Math.max(5, real))}">Try it</button>` : ''}</div>` : ''}
    ${moved ? `<div class="fr-est">What if <b>${mins(v)}</b>/day: ${E.line}.</div>
      <div class="btns">${E.d && E.d < st.exam && E.d !== st.target ? `<button class="btn small-btn primary" data-act="fr-deadline" data-v="${E.d}">Make ${yr(E.d, st.target)} my deadline</button>` : ''}<button class="btn small-btn" data-act="fr-try" data-v="">Reset to ${mins(m.perDay)}</button></div>`
      : `<div class="muted">Slide to preview finish dates; changes apply only if confirmed.</div>`}
  </div>`;
}
const RCOL = { fr: 'p1', r1: 'p2', r2: 'p3', r3: 'p4', r4: 'p5', r5: 'p6', r6: 'p7', r7: 'p8', r8: 'p9' };
export function fitVerdict(R = roadmap()) {
  const st = S.settings, F = R.fit, exName = h(st.examName || 'NEET PG'), exDate = fmtDayYear(st.exam);
  if (F.hasConflict) {
    return `<div class="fit-banner bad"><b class="bad-t">⚠ Check your revision dates</b> — ${F.late ? h(F.late.label) : 'a revision'} is set to finish before the previous stage ends. Pick a later date or tap Auto-fit.</div>`;
  }
  if (F.ok) {
    return `<div class="fit-banner ok"><b class="good-t">✓ ${plural(F.n, 'revision')} finish by ${fmtDayYear(F.end)}</b> — ${F.spare ? `${plural(F.spare, 'study day')} before ${exName} (${exDate})` : `right before ${exName} (${exDate})`}${F.maxFit > F.n ? ` · up to <b>${F.maxFit}</b> fit at this pace` : ''}.</div>`;
  }
  return `<div class="fit-banner bad"><b class="bad-t">⚠ ${plural(F.n, 'revision')} end ${fmtDayYear(F.end)}</b> — ${plural(F.over, 'study day')} after ${exName} (${exDate}). ${F.maxFit > 0 ? `With these dates, <b>${plural(F.maxFit, 'revision')}</b> finish before the exam.` : `${F.late ? h(F.late.label) : 'First read'} runs past ${exName}; move finish dates earlier or tap Auto-fit.`}</div>`;
}
function needClass(hrsDay, overExam, conflict) {
  if (conflict || overExam || hrsDay > 8) return 'bad-t';
  if (hrsDay > 5.5) return 'warn-t';
  return 'good-t';
}
function roadmapCard(m, t) {
  const R = roadmap(), st = S.settings, S0 = R.stages.filter(s => s.from && !s.dateConflict && s.to >= s.from);
  const start = t, end = [R.end, ...R.exams.map(x => x.date)].sort().pop();
  const span = Math.max(1, dayDiff(start, end)), x = d => Math.max(0, Math.min(100, (dayDiff(start, d) / span) * 100));
  const range = (a, b) => `${fmtDay(a)} – ${fmtDay(b)}`;
  const revNums = Array.from({ length: MAX_REVS }, (_, i) => [i + 1, String(i + 1)]);
  const hasCustomDates = Object.keys(st.roadDates || {}).length > 0;
  const exName = h(st.examName || 'NEET PG');
  const real = paceInfo().perDay;

  const stageRow = s => {
    const isFr = s.k === 'fr';
    const done = !(s.mins > 0);
    const overExam = !done && s.to && s.to >= st.exam;
    const minAttr = s.from && !s.dateConflict ? s.from : t;
    const dateVal = isFr ? (st.target || s.to || '') : (s.target || s.to || '');
    const customRev = !isFr && !!(st.roadDates && st.roadDates[s.k]);
    const reqMin = isFr ? m.perDay : (s.perDay || s.h * 60);
    const clockMin = isFr ? (m.perDay / (m.planSpeed || 1)) : reqMin;
    const cls = needClass(clockMin / 60, overExam, s.dateConflict);

    const frExtra = isFr && !done ? `<div class="fr-wi small">
      ${frSource() === 'both' && s.from ? `<div>Order: <b>WOR first</b> (${s.worLeft > 0 ? `${hrs(s.worLeft)} left, done ${yr(s.worTo, st.target)}` : 'done'}) → <b>BTR</b> (${s.btrLeft > 0 ? `${hrs(s.btrLeft)} left, ${yr(s.btrFrom, st.target)} – ${yr(s.to, st.target)}` : 'done'}).</div>` : ''}
      ${real > 0 ? `<div>Your pace since ${fmtDay(st.start)}: <b class="${Math.round(real) < Math.round(m.perDay) ? 'bad-t' : 'good-t'}">${mins(real)}/day</b> → ${frEstimate(real, m).line}.</div>` : ''}
    </div>` : '';

    return `<div class="road-row">
      <div class="road-h"><span class="road-dot ${RCOL[s.k] || 'p5'}"></span><b>${h(s.label)}</b>
        <span class="road-meta num">${!done ? `${hrs(s.mins)}${isFr ? ' of video' : ' of notes'} left` : 'done'}</span></div>
      ${!done ? `<div class="road-date-ctl">
        <label class="road-date-lbl"><span>Finish by</span>
          <input type="date" class="road-date" data-road-date="${s.k}" value="${dateVal}" min="${minAttr}" aria-label="Finish ${h(s.label)} by date">
        </label>
        <div class="road-need num">
          <b class="${cls}">${s.dateConflict ? '—' : `${mins(reqMin)}/day`}</b>
          <span class="small muted">${s.dateConflict ? 'pick later date' : isFr ? (m.planSpeed > 1 ? `video · ${mins(clockMin)} at ${speedLabel(m)}` : 'video / study day') : 'notes / study day'}</span>
        </div>
      </div>` : ''}
      <div class="road-out small num">${done
        ? '<span class="good-t">Done</span>'
        : s.dateConflict
          ? `<span class="bad-t">Finish date (${fmtDay(s.target)}) is before the previous stage finishes (${fmtDay(addDays(s.from, -1))}).</span>${customRev ? ` · <button class="linkish" data-act="road-clear-date" data-v="${s.k}">Reset</button>` : ''}`
          : `<b>${plural(s.days, 'study day')}</b> · ${range(s.from, s.to)}${overExam ? ` · <span class="bad-t">past ${fmtDay(st.exam)}</span>` : ''}${customRev ? ` · <button class="linkish" data-act="road-clear-date" data-v="${s.k}">Reset</button>` : ''}`}
        ${frExtra}
      </div>
    </div>`;
  };

  return `${sectionH('Roadmap', 'finish date → hours/day needed')}
  <section class="card road">
    <div class="road-picks">
      <div><span class="lbl">First read</span>${seg('plan-src', SOURCES, st.frSource || 'wor')}
        ${(st.frSource && st.frSource !== 'wor' && !btrReady()) ? `<p class="hint warn-t" style="margin:6px 0 0">CoreBTR video list isn't loaded yet — add it in <button class="link" data-act="settings">Settings</button> (using WOR until then).</p>` : ''}</div>
      <div style="margin-top:10px"><span class="lbl">Revisions intended (from notes, after ${h(srcName())})</span>${seg('plan-revs', revNums, revCount())}</div>
    </div>
    ${fitVerdict(R)}
    <div class="road-bar">${S0.map(s => `<i class="${RCOL[s.k] || 'p5'}" style="left:${x(s.from)}%;width:${Math.max(0.6, x(addDays(s.to, 1)) - x(s.from))}%" title="${h(s.label)}"></i>`).join('')}
      ${R.exams.map(e => `<b class="road-ex" style="left:${x(e.date)}%"><span>${h(e.name)}</span></b>`).join('')}</div>
    <div class="road-axis"><span>Today</span><span>${fmtDay(end)}</span></div>
    <div class="road-actions">
      <button class="btn small-btn" data-act="road-autofit">✨ Auto-fit dates before ${exName}</button>
      ${hasCustomDates ? `<button class="btn small-btn ghost" data-act="road-reset-dates">Reset dates</button>` : ''}
    </div>
    ${R.stages.map(stageRow).join('')}
    ${R.exams.length ? `<div class="road-exams">${R.exams.map(e => `<div class="road-exam"><b>${h(e.name)}</b> <span class="small muted num">${fmtDay(e.date)} · ${dayDiff(t, e.date)} days</span>
      <div class="small">${e.all ? '<span class="good-t">Everything done before it.</span>' : `${e.done.length ? `Done by then: ${e.done.join(', ')}.` : 'Nothing finished by then.'}${e.part.length ? ` In progress: ${e.part.map(p => `${p.label} (${Math.min(99, p.pct)}%)`).join(', ')}.` : ''}`}</div></div>`).join('')}</div>` : ''}
    <p class="road-note">Pick a <b>Finish by</b> date for any stage — the app calculates the exact daily hours needed to hit it (rest days excluded). First read tracks <b>video runtime</b>; R1–R${revCount()} revise <b>from your notes</b>.</p>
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

  // What-if: real hours a day you can give, and when that gets the first read and revisions done.
  const whatif = S.ui.whatif ?? (Math.round((m.perDay / m.planSpeed / 60) * 4) / 4 || 3);
  const withRev = S.ui.whatifRev !== false;
  const anyLeft = m.remaining > 0 || PASSES.slice(1).some(k => VIDS.some(v => !S.progress[v.id]?.[k]));
  const sim = anyLeft ? (withRev || m.remaining <= 0 ? simulate(whatif * 60) : { finish: finishDate(whatif * 60 * m.planSpeed), newOnly: true }) : null;
  const wEnd = sim?.finish || null;
  const wDiff = !wEnd ? null : wEnd > st.target ? studyDays(addDays(st.target, 1), wEnd) : -studyDays(addDays(wEnd, 1), st.target);
  const sn = h(srcName());
  const wMsg = !m.remaining ? `${sn} first read is done — simulating note revisions below.` : !wEnd
    ? `<b class="bad-t">Not done ${sim?.newOnly ? 'in the next 10 years' : `before ${fmtDayYear(st.exam)}`}</b> at ${whatif}h a study day${sim?.newOnly ? '' : ' with revisions taking their share'}.`
    : wDiff <= 0
    ? `${sn} done <b>${fmtDayYear(wEnd)}</b>, ${wDiff === 0 ? 'right on' : `${plural(-wDiff, 'study day')} before`} your ${fmtDay(st.target)} deadline.`
    : `${sn} done <b>${fmtDayYear(wEnd)}</b>, ${plural(wDiff, 'study day')} after your ${fmtDay(st.target)} deadline.`;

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

  return {
    title: 'Plan',
    meta: (() => { const fr = roadmap().stages[0]; return fr.to ? `${srcName()} done by ${fmtDay(fr.to)}` : `${srcName()} watched`; })(),
    html: `
  <div class="ipad-split">
  <div class="ipad-col">
  ${weekPlanner()}
  </div>

  <div class="ipad-col">
  ${sectionH('The road ahead')}
  <section class="card">
    <div class="row" style="margin-bottom:12px"><div class="grow"><div class="small muted">Now</div><div class="status">${cur ? h(cur.name) : 'Exam done'}</div></div>
      ${(() => { const nx = nextExam(t); return nx ? `<div style="text-align:right"><div class="small muted">${h(nx.name)}</div><div class="status num">${dayDiff(t, nx.date)} days</div></div>` : ''; })()}</div>
    ${timeline(t)}
    <button class="btn block" data-act="possibilities" style="margin-top:12px">🧭 Explore exam possibilities (WOR · BTR · revisions)</button>
  </section>

  ${roadmapCard(m, t)}

  ${tools([['possibilities', '🧭', 'Possibilities'], ['subjects', '📊', 'Subjects'], ['revisions', '🔁', 'Revisions', 'data-v="r1"'], ['log-rev', '✍️', 'Log revision'], ['ics', '📅', 'Calendar'], ['rehearsals', '🎯', 'GT rehearsal'], ['final-preview', '🏁', 'Final 7 days']])}

  ${more('plan-detail', 'Phases, goals & What-if simulator', `
  ${sectionH('Phases', 'tap to see goals')}
  <ul class="card flush list phases">${phaseList}</ul>

  ${anyLeft ? `
  ${sectionH('What if', 'real hours a day')}
  <section class="card">
    <div class="row"><input type="range" id="whatif" min="1" max="10" step="0.25" value="${whatif}" aria-label="Hours a day"><span class="whatif-v num">${whatif}h</span></div>
    <p class="small" style="margin:10px 0 0">${wMsg}</p>
    ${m.remaining > 0 ? seg('whatif-rev', [['1', 'First read + revisions'], ['0', 'First read only']], withRev ? '1' : '0') : ''}
    ${sim?.newOnly ? '<p class="small muted" style="margin:6px 0 0">Shows first read only. Switch back to see when R1–R' + revCount() + ' finish too.</p>' : ''}
    ${sim && !sim.newOnly ? `<p class="small muted" style="margin:6px 0 0">${afterMode() ? `First read finishes first, then R1–R${revCount()} run from your notes at ${whatif}h a day.` : `Revisions come out of the same ${whatif}h, up to <b class="num">${mins(sim.revPeak)}</b> on the busiest day.`} Over the whole plan, note revisions take <b class="num">${hrs(sim.revTotal)}</b> and new videos <b class="num">${hrs(sim.newTotal)}</b>.</p>` : ''}
    ${m.remaining > 0 ? (() => { const need = hoursNeeded(); return `<p class="small" style="margin:8px 0 0">${need ? `To finish ${sn} by ${fmtDay(st.target)} you need about <b class="num">${mins(need * 60)}</b> every study day (to the nearest 15 min)` : `Your ${fmtDay(st.target)} deadline can't be met even at 14h a day`}. Each study day's share of new videos is ${mins(m.perDay)} of video, ${mins(m.perDay / m.planSpeed)} at ${speedLabel(m)}.</p>`; })() : ''}
    ${sim && !sim.newOnly ? `<div class="rounds">${[['First read', sim.finish, 0], ...PASSES.slice(1).map(k => [k.toUpperCase(), sim.passDone[k], sim.passLeft[k]])].map(([l, d, left]) => `<div class="round${d ? '' : ' miss'}"><span>${l}</span><b class="num">${d ? fmtDay(d) : 'Not by the exam'}</b>${d ? '' : `<em class="num">${left} left</em>`}</div>`).join('')}</div>
    <p class="hint">When every topic has had each round, at ${whatif}h a day. A round "not by the exam" means ${plural(revCount(), 'revision')} won't finish within the exam date at ${whatif}h/day: add hours, move the first-read deadline earlier, or lower the revision count.</p>` : ''}
    <p class="small faint" style="margin:4px 0 0">Change the deadline or rest days in Settings. Days with duty entered count only their free time.</p>
  </section>
  ` : ''}
  `)}

  ${more('plan', '8-week revision load', `
  <section class="card">
    <div class="wbars">${revWeeks.map(w => `<div class="wbar"><span class="wb" style="height:${Math.max(3, (w.tot / maxW) * 100)}%" title="${w.n} revisions"></span><span class="wv num">${w.tot ? hrs(w.tot) : ''}</span><span class="wl num">${fmtDay(w.w)}</span></div>`).join('')}</div>
    <p class="small faint" style="margin:10px 0 0">${afterMode() && m.remaining > 0 ? `Revisions stay at 0 during the ${sn} first read unless you schedule or log one on a day you choose. Once ${sn} is done, R1–R${revCount()} run from your notes.` : `Planned across ${plural(revCount(), 'revision')} (R1–R${revCount()}), each shorter than the last.`}</p>
  </section>`)}
  </div>
  </div>`,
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
  const dk = e.target.dataset?.roadDate;
  if (dk) {
    const d = e.target.value, st = S.settings;
    if (!d) return false;
    if (dk === 'fr') {
      const was = st.target;
      st.target = d; delete S.ui.frWhat; if (st.road) delete st.road.fr; save();
      toast(`${srcName()} finish date set to ${fmtDay(d)} — needs ${mins(metrics().perDay)}/day.`, () => { st.target = was; save(); });
      return true;
    }
    const prevDates = st.roadDates ? { ...st.roadDates } : undefined;
    const prevRoad = st.road ? { ...st.road } : undefined;
    (st.roadDates ||= {})[dk] = d;
    if (st.road) delete st.road[dk];
    save();
    const stg = roadmap().stages.find(s => s.k === dk);
    const msg = stg?.dateConflict
      ? `${dk.toUpperCase()} date is before the previous stage finishes.`
      : `${dk.toUpperCase()} finish date set to ${fmtDay(d)} — needs ${mins(stg?.perDay || 0)}/day.`;
    toast(msg, () => {
      if (prevDates) st.roadDates = prevDates; else delete st.roadDates;
      if (prevRoad) st.road = prevRoad; else delete st.road;
      save();
    });
    return true;
  }
  if (e.target.dataset?.road === 'fr') {
    const v = Math.round(+e.target.value);
    if (v === Math.round(metrics().perDay)) delete S.ui.frWhat; else S.ui.frWhat = v;
    save(); return true;
  }
  if (e.target.dataset?.road) { const k = e.target.dataset.road, v = +e.target.value; (S.settings.road ||= {})[k] = e.target.dataset.unit === 'min' ? v / 60 : v; save(); return true; }
  return false;
}

export const actions = {
  // The same as Settings: what the change does to your numbers, with Undo.
  'plan-src': el => {
    const v = el.dataset.v;
    if (v !== 'wor' && !btrReady()) { S.settings.frSource = v; delete S.ui.frWhat; save(); toast('CoreBTR list is empty — add it in Settings (using WOR until then)'); return; }
    planChange('need', `First read: ${({ wor: 'WOR', btr: 'CoreBTR', both: 'WOR + CoreBTR' })[v] || v}`, () => { S.settings.frSource = v; delete S.ui.frWhat; });
  },
  'plan-revs': el => planChange('rev', `${el.dataset.v} revision round${+el.dataset.v > 1 ? 's' : ''}`, () => { S.settings.revs = +el.dataset.v; }),
  'road-autofit': () => {
    const st = S.settings;
    const res = autoFitRoadDates(st.exam);
    if (!res) { toast(`Move your First read finish date before ${fmtDay(st.exam)} first.`); return; }
    const prevDates = st.roadDates ? { ...st.roadDates } : undefined;
    const prevRoad = st.road ? { ...st.road } : undefined;
    st.roadDates = res.dates;
    delete st.road;
    save();
    toast(`Revision dates auto-fitted before ${st.examName || 'NEET PG'} — ~${mins(res.perDayMin)}/day.`, () => {
      if (prevDates) st.roadDates = prevDates; else delete st.roadDates;
      if (prevRoad) st.road = prevRoad; else delete st.road;
      save();
    });
  },
  'road-clear-date': el => {
    const st = S.settings, k = el.dataset.v;
    if (!st.roadDates?.[k]) return;
    const was = st.roadDates[k];
    delete st.roadDates[k];
    if (!Object.keys(st.roadDates).length) delete st.roadDates;
    save();
    toast(`${k.toUpperCase()} reset to auto pace.`, () => { (st.roadDates ||= {})[k] = was; save(); });
  },
  'road-reset-dates': () => {
    const st = S.settings, prevDates = st.roadDates ? { ...st.roadDates } : undefined;
    delete st.roadDates;
    save();
    toast('All custom revision dates cleared.', () => { if (prevDates) st.roadDates = prevDates; save(); });
  },
  'whatif-rev': el => { S.ui.whatifRev = el.dataset.v === '1'; },
  'fr-try': el => { if (el.dataset.v) S.ui.frWhat = +el.dataset.v; else delete S.ui.frWhat; save(); },
  'fr-deadline': el => {
    const st = S.settings, d = el.dataset.v, was = st.target;
    if (!d || d >= st.exam) { toast(`That would end after your exam (${fmtDay(st.exam)}).`); return; }
    st.target = d; delete S.ui.frWhat; if (st.road) delete st.road.fr; save();
    toast(`${srcName()} deadline is now ${fmtDay(d)} (was ${fmtDay(was)}). Today's target follows.`, () => { st.target = was; save(); });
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
  if (v) v.textContent = e.target.dataset.unit === 'min' ? mins(+e.target.value) : `${e.target.value}h/day`;
  if (k === 'fr') { const box = e.target.closest('.road-row')?.querySelector('.fr-est, .fr-wi .muted'); if (box) { box.className = 'fr-est'; box.innerHTML = `What if <b>${mins(+e.target.value)}</b> a study day: ${frEstimate(+e.target.value, metrics()).line}.`; } }
  return true;
}
