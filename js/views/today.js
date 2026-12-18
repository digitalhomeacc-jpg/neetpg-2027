import {
  today, S, VIDS, BY, PASSES, prog, metrics, forecast, currentPhase, isRest, addDays, weekStart, parse, DOW,
  h, mins, sp, fmtDay, fmtDayLong, fmtDayYear, fmtDayFar, subjDot, subjHue, ankiQuery, vTags, ANKI, ankiOf, REASONS, plural, srcName,
} from '../core.js';
import { ring, miniRing, videoItem, sectionH, ICON, more } from '../ui.js';
import { focusPill, qToday, sprintsToday } from './focus.js';
import { watchPill } from './watch.js';
import { checkinCard } from './health.js';
import { rehearsalCard, finalCard } from './extras.js';
import { backlogCard } from './backlog.js';
import { todayCard as dayCard, nowStrip } from './dayview.js';
import { account } from '../sync.js';
import { paceInfo, dayDiff, blockMode, afterMode, revCount, activeVid, exams, roadmap, needAtStart, dayNeed, speedLabel, overCap, pctOf } from '../core.js';
import { revTimeChips, upNextHtml } from './revtime.js';
import { todayCard } from './pyt.js';
import { dutyCard } from './attend.js';
import { dpStrip } from '../bridge.js';
import { recallCard } from './recall.js';
import { closeCard } from './close.js';
import { due as recallDue } from './recall.js';
import { haptic } from '../ui.js';

/* ---------- the Exam Command bento ---------- */
// Left: today's study ring (teal while it fills, molten gold with a glow at 100%) and Start Sprint.
// Right: days to the exam, the last 7 days' pace against what each day needed, and what's overdue.
function studyRing(frac) {
  const r = 46, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac)), full = frac >= 1;
  return `<svg class="ec-ring${full ? ' full' : ''}" viewBox="0 0 112 112" aria-hidden="true"><circle class="t" cx="56" cy="56" r="${r}"/>
    <circle class="b" cx="56" cy="56" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - f)).toFixed(1)}"${f === 0 ? ' style="opacity:0"' : ''}/></svg>`;
}
const hm2 = n => { n = Math.max(0, Math.round(n)); return `${Math.floor(n / 60)}<small>h</small> ${String(n % 60).padStart(2, '0')}<small>m</small>`; };
function weekPace(m) {
  const fr = {}; for (const v of VIDS) { const f = S.progress[v.id]?.fr; if (f) fr[f.d] = (fr[f.d] || 0) + v.mins; }
  let tgt = 0, got = 0;
  for (let i = 1; i <= 7; i++) { const d = addDays(m.t, -i); if (d < S.settings.start) continue; tgt += needAtStart(d); got += fr[d] || 0; }
  return tgt || got ? got - tgt : null;
}
function bento(m, goal, real) {
  const frac = goal ? real / goal : (real ? 1 : 0), delta = goal - real;
  const pace = weekPace(m), od = m.due.filter(x => x.r.overdue > 0).length, rc = recallDue().length;
  const pTxt = pace == null ? '' : Math.abs(pace) < 30 ? 'On pace · 7d' : pace > 0 ? `+${(pace / 60).toFixed(1)}h ahead · 7d` : `−${(-pace / 60).toFixed(1)}h behind · 7d`;
  return `<div class="ec-bento">
    <section class="ec-tile ec-study${frac >= 1 ? ' full' : ''}">
      <span class="ec-k">Today's goal</span>
      <div class="ec-rw">${studyRing(frac)}<div class="ec-rv"><b class="num" data-count="${Math.max(0, Math.round(real))}" data-fmt="hm">${hm2(real)}</b><span class="num">${goal ? `of ${mins(goal)}` : 'today'}</span></div></div>
      <span class="ec-d num">${!goal ? 'No target today' : delta > 0 ? `${mins(delta)} to go` : delta < 0 ? `+${mins(-delta)} over target` : 'Target hit'}</span>
      <button class="ec-go" data-act="sprint-go">${ICON.timer}Start Sprint</button>
    </section>
    <section class="ec-tile ec-exam">
      <span class="ec-k">NEET PG</span>
      <div class="ec-days"><b class="num"${m.examDays != null ? ` data-count="${Math.max(0, m.examDays)}"` : ''}>${m.examDays != null ? Math.max(0, m.examDays) : '–'}</b><span>days to exam</span></div>
      ${pTxt ? `<span class="ec-pace ${pace == null || Math.abs(pace) < 30 ? '' : pace > 0 ? 'good' : 'bad'} num">${pTxt}</span>` : ''}
      <div class="ec-cnt">
        <button class="ec-c${od ? ' warn' : ''}" data-act="revisions" data-v="r1"><b class="num">${od}</b><span>overdue</span></button>
        <button class="ec-c${rc ? ' acc' : ''}" data-act="recall"><b class="num">${rc}</b><span>recall due</span></button>
      </div>
    </section>
  </div>`;
}
const FILTERS = [['all', 'All'], ['open', 'Open'], ['videos', 'Videos'], ['pyt', 'PYT'], ['revise', 'Revise']];
const filterBar = f => `<div class="ec-flt" role="tablist" aria-label="Show">${FILTERS.map(([k, l]) => `<button class="ec-fc" role="tab" aria-selected="${f === k}" data-act="td-filter" data-v="${k}">${l}</button>`).join('')}</div>`;
// Swipe right to log, left for tomorrow (gestures.js): the rows say what they are.
const swipeVid = (html, id) => html.replace('<li class="item', `<li data-swipe-row data-sw="vid" data-id="${id}" class="item`);

// When your pace (paceInfo: video runtime watched for the first time a finished study day since
// your start date, the same figure as Hindsight and Plan) won't make the deadline, offer fixes.
// Amounts are video runtime, like the rest of Today; only "Watch at 2×" is about watching time.
const HUMAN_MAX = 14 * 60; // more watching than this in a day isn't a plan
function catchUp(m, st) {
  const p = paceInfo();
  if (m.frBase <= 0 || p.days < 3 || (p.finish && p.finish <= st.target)) return '';
  const when = p.finish ? `on <b>${fmtDayFar(p.finish)}</b>, ${plural(p.late, 'study day')} after your deadline`
    : p.perDay > 0 ? '<b>more than 10 years from now</b>' : '<b>never</b>: nothing new watched yet';
  // Whole minutes, so "+X" is exactly the difference of the two figures shown.
  const need = Math.round(m.perDay), now = Math.round(p.perDay);
  return `<section class="card catchup">
    <div class="cu-h"><span class="pill warn" style="margin-bottom:6px">⚠️ Pace · ${mins(now)}/day since ${fmtDay(st.start)}</span><div>The first read ends ${when} (target need: <b>${mins(need)}/day</b>).</div></div>
    <div class="cu-opts">
      ${m.overdue ? `<button class="cu-opt" data-act="plan-day" data-v="${addDays(m.t, 1)}"><b>${fmtDay(st.target)} passed · plan tomorrow</b><span>Up to ${mins(overCap(m.planSpeed))}/day at ${speedLabel(m)} (now ${mins(now)}) → ends ${roadmap().stages[0].to ? fmtDayFar(roadmap().stages[0].to) : 'soon'}.</span></button>`
        : need / m.planSpeed > HUMAN_MAX ? `<div class="cu-opt"><b>${fmtDay(st.target)} deadline can't fit</b><span>Needs ${mins(need)} video/day (${mins(need / m.planSpeed)} watching at ${speedLabel(m)}). Move the deadline below.</span></div>`
        : `<button class="cu-opt" data-act="plan-day" data-v="${addDays(m.t, 1)}"><b>+${mins(Math.max(0, need - now))} video a study day</b><span>Watch ${mins(need)}/day (now ${mins(now)}) + revisions to keep ${fmtDay(st.target)}. Plan tomorrow →</span></button>`}
      ${p.finish && p.finish < addDays(st.exam, -60) ? `<button class="cu-opt" data-act="cu-deadline" data-v="${p.finish}"><b>Move deadline to ${fmtDayFar(p.finish)}</b><span>Keep current ${mins(now)}/day pace; shifts later phases too.</span></button>`
        : `<div class="cu-opt"><b>Daily pace has to go up</b><span>At ${mins(now)}/day, the first read ends ${p.finish ? `on ${fmtDayFar(p.finish)} (too close to ${fmtDayFar(st.exam)})` : 'too far away'}.</span></div>`}
      ${m.planSpeed < 2 ? `<button class="cu-opt" data-act="cu-speed"><b>Switch plan speed to 2×</b><span>Same ${mins(need)}/day takes ${mins(need / 2)} instead of ${mins(need / m.planSpeed)} (−${Math.round((1 - m.planSpeed / 2) * 100)}% vs ${sp(m.planSpeed)}).</span></button>` : ''}
    </div></section>`;
}
function backupNudge() {
  if (account()) return '';
  const last = S.lastBackup ? dayDiff(S.lastBackup, today()) : 99;
  const has = Object.keys(S.progress).length > 5;
  if (!has || last < 7) return '';
  return `<button class="card tomorrow nudge" data-act="export"><span class="rbadge" style="--h:200">💾</span>
    <span class="grow"><span class="t">Back up your progress</span><span class="s">${S.lastBackup ? `Last backup ${last} days ago.` : 'You haven’t backed up yet.'} Save a copy to iCloud Drive, or turn on Sync in Settings.</span></span></button>`;
}
import { QUOTES, quoteIndex, nextQuote } from '../quotes.js';
import { save } from '../core.js';

function quoteStrip() {
  const x = QUOTES[quoteIndex(S.ui)];
  return `<button class="quote q2" data-act="quote-next" aria-label="Quote: ${h(x.q)} by ${h(x.who)}. Tap for another">
    <span class="q2-t">“${h(x.q)}”</span>
    <span class="q2-s">${h(x.who)} · ${h(x.src)}</span>
  </button>`;
}

export const actions = {
  'quote-next': () => { nextQuote(S.ui); save(); },
  'td-filter': el => { S.ui.tdFilter = el.dataset.v === 'all' ? '' : el.dataset.v; haptic('log'); },
  'cu-deadline': el => {
    if (el.dataset.v >= S.settings.exam) { return; }
    const was = S.settings.target; S.settings.target = el.dataset.v; save();
    import('../ui.js').then(u => u.toast(`Deadline moved to ${fmtDay(el.dataset.v)}`, () => { S.settings.target = was; save(); }));
  },
  // Plans with 2× from now on (planning by your real pace would ignore the new speed).
  'cu-speed': () => { const was = S.settings.speed, by = S.settings.planBy; S.settings.speed = 2; S.settings.planBy = 'set'; save(); import('../ui.js').then(u => u.toast('Planning at 2× now', () => { S.settings.speed = was; S.settings.planBy = by; save(); })); },
};

function greeting() {
  const hr = new Date().getHours();
  return hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
}

// The week at a glance, in video runtime like the rest of Today. Past days: what that day needed
// when it began (needAtStart, after the deadline too) against the runtime of the new videos watched
// that day; "missed" = a day that needed new videos with nothing studied, "no new" = something
// studied but no new video. Today: today's ring. Later days: what the plan asks of each (dayNeed:
// its share of new videos if every day before it does its own, plus the revisions planned for it,
// the same figure as the day's row on Plan).
function weekStrip(m) {
  const ws = weekStart(m.t);
  const frByDay = {}; for (const v of VIDS) { const f = S.progress[v.id]?.fr; if (f) frByDay[f.d] = (frByDay[f.d] || 0) + v.mins; }
  let cells = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), real = (m.byDay[d] || 0) + (m.sessDay[d] || 0), rest = isRest(d);
    let tgt, got;
    if (d === m.t) { tgt = m.goal; got = m.doneToday; }
    else if (d < m.t) { tgt = needAtStart(d); got = frByDay[d] || 0; }
    else { tgt = dayNeed(d).need; got = 0; }
    const frac = tgt ? got / tgt : real ? 1 : 0;
    const cls = [d === m.t ? 'now' : '', d > m.t ? 'future' : '', rest ? 'rest' : ''].join(' ');
    // The number under a day is the same quantity as its ring: video runtime, plus revisions for
    // today and later days. A past day with only revisions or other study says "no new".
    const sub = rest && !real ? 'rest' : d > m.t ? (tgt ? mins(tgt).replace(' min', 'm') : '') : got > 0 ? mins(got).replace(' min', 'm') : real ? (d < m.t ? 'no new' : '') : d < m.t && tgt > 0 ? 'missed' : '';
    cells += `<button class="wd ${cls}" data-act="day" data-d="${d}" aria-label="Open ${d}"><div class="wl">${DOW[parse(d).getDay()]}</div>${miniRing(frac, rest ? 'restring' : '')}
      <div class="wn num">${parse(d).getDate()}</div><div class="ws num">${sub}</div></button>`;
  }
  return `<section class="card week">${cells}</section>`;
}

export function view() {
  const m = metrics(), st = S.settings;
  const fc = forecast(m);
  const phase = currentPhase(m.t);
  let status, line;
  // Whole minutes: the runtime of the new videos due today + revision limits, against the runtime
  // of the new videos watched today + revision minutes done. Speed doesn't change either.
  const goal = m.goal, real = m.doneToday;
  const spTxt = speedLabel(m);
  const spent = Math.round(m.realToday), clock = spent && spent !== real ? ` Time it took so far: ${mins(spent)}.` : '';
  const frac = goal ? real / goal : (real ? 1 : 0);
  const nDue = m.due.length;
  if (m.remaining <= 0 && !nDue) { status = 'All caught up'; line = `${srcName()} is watched and no revisions are due today. Revise from your notes, then log it.`; }
  else if (m.restToday && !nDue) { status = 'Rest day'; line = real ? `You still put in ${mins(real)}.` : 'Nothing due today. Enjoy it.'; }
  else if (m.beforeStart && !nDue) { status = 'Not started yet'; line = `Your plan starts on ${fmtDayLong(st.start)}.${real ? ` You've already put in ${mins(real)}.` : ''}`; }
  else if (real >= goal) { status = 'Target done'; line = `${mins(real)} today. Anything extra lowers the days ahead.${clock}`; }
  else if (real > 0) { status = `${mins(goal - real)} to go`; line = `${mins(real)} of today's ${mins(goal)} done.${clock}`; }
  else {
    status = `${mins(goal)} today`;
    const newPart = m.target > 0 ? `${mins(m.target)} of new videos ${m.overdue
      ? `(${m.target < overCap(m.planSpeed) ? 'everything left' : `the most a day asks for: what 6h of watching covers at ${spTxt}`}): your ${fmtDay(st.target)} deadline has passed` : `to finish ${srcName()} by ${fmtDay(st.target)}`}` : '';
    line = `${[nDue ? `${nDue} revision${nDue > 1 ? 's' : ''} (${mins(m.dueMins)})` : '', newPart].filter(Boolean).join(' + ')}.${m.restToday ? ' Rest day: no new videos.' : m.beforeStart ? ` New videos start on ${fmtDay(st.start)}.` : ''}`;
  }

  // Behind schedule in video runtime, like today's target (and the same figure as Hindsight).
  const behindCls = m.behind > 60 ? 'bad' : m.behind > 0 ? 'warn' : 'good';
  const behindTxt = m.behind > 0 ? mins(m.behind) : m.behind < 0 ? `+${mins(-m.behind)}` : 'On time';

  const mineToday = (S.plan[m.t] || []).length > 0;
  const todayPlan = fc[0] && fc[0].date === m.t ? fc[0].items : mineToday ? [] : (fc[0]?.items.slice(0, 2) || []);
  const bonus = !mineToday && !(fc[0] && fc[0].date === m.t);
  const tmr = addDays(m.t, 1);
  const tmrIds = (S.plan[tmr] || []).filter(id => activeVid(id) && !prog(id).fr);
  // Tomorrow's lectures and need in video runtime, the same figures as tomorrow's row on Plan.
  const tmrMins = tmrIds.reduce((a, id) => a + BY[id].mins, 0), tmrNeed = dayNeed(tmr).fresh;
  let nextHtml = '';
  const F = S.ui.tdFilter || 'all', showF = (...k) => F === 'all' || k.includes(F);
  for (const { v, carried } of todayPlan) if (F !== 'open' || !prog(v.id).fr) nextHtml += swipeVid(videoItem(v, { showBlock: false, showSubject: true, note: carried ? 'carried over' : '' }), v.id);

  const doneToday = VIDS.filter(v => PASSES.some(k => prog(v.id)[k]?.d === m.t));
  const openMistakes = S.mistakes.filter(x => !x.done);
  const reason = Object.fromEntries(REASONS);
  const lastTest = [...S.tests].sort((a, b) => b.date.localeCompare(a.date))[0];

  return {
    title: 'Today',
    meta: fmtDayLong(m.t),
    html: `
  ${finalCard(m)}
  ${m.examDays <= 42 && m.examDays > 7 ? `<section class="card note-card"><b>Final sprint:</b> every revision now gets 30% less time. Revise only what you got wrong in recall.</section>` : ''}
  ${rehearsalCard()}
  ${watchPill()}
  ${focusPill()}
  ${dutyCard()}
  ${dpStrip()}
  <div class="ipad-split">
  <div class="ipad-col sticky-col">
  ${bento(m, goal, real)}
  <div class="ph-only">${filterBar(F)}</div>
  <section class="card hero-card ec-slim">
    <div class="hero-top">
      <span class="hello">${greeting()}</span>
      ${phase ? `<button class="pill accent" data-act="tab" data-v="plan">${h(phase.name)} · until ${fmtDay(phase.end)}</button>` : ''}
    </div>
    <div class="hero">
      <div class="hero-text grow">
        <p class="status">${status}</p>
        <p>${line}</p>
      </div>
    </div>
    <div class="hero-cta">
      ${nDue ? `<button class="btn primary" data-act="revise" data-id="${m.due[0].v.id}">${ICON.timer}Revise next</button>`
        : todayPlan[0] ? `<button class="btn primary" data-act="mark" data-id="${todayPlan[0].v.id}">Watched next video</button>` : ''}
      <button class="btn" data-act="focus-open">${ICON.timer}Focus</button>
      <button class="btn" data-act="day">🗓 Day</button>
    </div>
    ${nowStrip(todayPlan[0]?.v.id, m.due[0]?.v.id)}
    <div class="stats">
      <button class="stat ${behindCls}" data-act="past"><div class="v num${m.remaining > 0 && behindTxt.length > 6 ? ' long' : ''}">${m.remaining > 0 ? behindTxt : 'Done'}</div><div class="k">${m.remaining <= 0 ? `${srcName()} watched` : m.behind > 0 ? 'behind schedule' : m.behind < 0 ? 'ahead of schedule' : 'on schedule'}</div></button>
      ${(Q => st.qGoal || Q.q ? `<button class="stat${st.qGoal && Q.q >= st.qGoal ? ' good' : ''}" data-act="focus-open" aria-label="Questions today"><div class="v num">${Q.q}${st.qGoal ? `<small>/${st.qGoal}</small>` : ''}</div><div class="k">questions${Q.acc != null ? ` · ${Math.round(Q.acc * 100)}% right` : ''}${sprintsToday() ? ` · ${plural(sprintsToday(), 'sprint')}` : ''}</div></button>`
        : `<div class="stat"><div class="v num">${mins(m.otherToday).replace(' min', 'm')}</div><div class="k">Anki & Qs today</div></div>`)(qToday())}
      <div class="stat ${m.streak ? 'good' : ''}"><div class="v num">${ICON.flame}${m.streak}</div><div class="k">day streak</div></div>
    </div>
  </section>

  ${weekStrip(m, fc)}

  ${(() => {
    const dcSub = (dayCard().match(/<span class="s">([\s\S]*?)<\/span>/) || [])[1] || 'Plan today’s hours';
    const tmrSub = tmrIds.length ? `${tmrIds.length} lecture${tmrIds.length > 1 ? 's' : ''} picked` : tmrNeed > 0 ? `Needs ${mins(tmrNeed)} video` : isRest(tmr) ? 'Rest day' : 'Nothing needed';
    return `<div class="dock-pair">
      <button class="dock-card" data-act="day"><span class="rbadge" style="--h:190">🗓</span><span class="grow"><span class="t">Your day</span><span class="s">${dcSub}</span></span></button>
      ${m.remaining > 0 ? `<button class="dock-card" data-act="plan-day" data-v="${tmr}"><span class="rbadge" style="--h:215">📅</span><span class="grow"><span class="t">${tmrIds.length ? `Tomorrow · ${mins(tmrMins)}` : 'Plan tomorrow'}</span><span class="s">${tmrSub}</span></span></button>` : ''}
    </div>`;
  })()}

  ${closeCard()}
  ${recallCard()}
  ${checkinCard()}
  ${backupNudge()}
  ${catchUp(m, st)}
  </div>

  <div class="ipad-col">
  <div class="pad-only">${filterBar(F)}</div>
  ${showF('open', 'revise') ? `${sectionH('Revise today', `${nDue ? `<span class="num">${nDue} due · ${mins(m.dueMins)}</span> · ` : ''}<button class="link" data-act="log-rev">Log revision</button> · <button class="link" data-act="revisions" data-v="r1">All</button>`)}
  ${nDue ? `<ul class="card flush list">${m.due.slice(0, 5).map(({ v, r }) => {
    return `<li data-swipe-row data-sw="rev" data-id="${v.id}" class="item rev"><span class="rbadge" style="--h:${subjHue(v.subject)}">${r.k.toUpperCase()}</span>
      <button class="open" data-act="revise" data-id="${v.id}"><div class="t">${h(v.title)}</div>
      <div class="s num">${subjDot(v.subject)}${mins(r.budget)} limit · ${r.overdue > 0 ? `<span class="bad-t">${r.overdue}d overdue</span>` : 'due today'}${r.pulled ? ' · from a mistake' : ''}</div></button>
      <button class="btn small-btn" data-act="revise" data-id="${v.id}">Start</button></li>`;
  }).join('')}</ul>${nDue > 5 ? more('rev-all', `${nDue - 5} more due today`, `<ul class="card flush list">${m.due.slice(5).map(({ v, r }) => `<li class="item rev"><span class="rbadge" style="--h:${subjHue(v.subject)}">${r.k.toUpperCase()}</span>
      <button class="open" data-act="revise" data-id="${v.id}"><div class="t">${h(v.title)}</div><div class="s num">${subjDot(v.subject)}${mins(r.budget)} limit${r.overdue > 0 ? ` · <span class="bad-t">${r.overdue}d overdue</span>` : ''}</div></button>
      <button class="btn small-btn" data-act="revise" data-id="${v.id}">Start</button></li>`).join('')}</ul>`) : ''}` : `<section class="card empty small">${m.revDoneCount ? `<div class="ei">🎉</div><div class="e1">Revisions done for today</div>${m.revDoneCount} finished. Nice.` : `<div class="ei">🧠</div><div class="e1">Nothing to revise yet</div>${afterMode() ? (m.remaining > 0 ? `Revisions wait until your ${h(srcName())} first read is done — then R1–R${revCount()} run from your notes. Revised a finished subject early? Tap “Log revision” above.` : `All ${h(srcName())} videos are watched. Tap “Log revision” above whenever you finish revising a subject or topic from your notes.`) : blockMode() ? `A subject's R1 starts once all its videos are watched. Then it goes round by round, R1 to R${revCount()}, from your notes at the revision time you set each day.` : `Each topic's R1 falls due 3 days after you first watch it, up to R${revCount()} from your notes.`}`}</section>`}` : ''}

  ${m.remaining > 0 ? (() => {
    const ids = [...new Set([...todayPlan.map(x => x.v.id), ...VIDS.filter(v => prog(v.id).fr?.d === m.t).map(v => v.id)])];
    const todayTags = [...new Set(ids.flatMap(id => vTags(BY[id])))];
    const tmrTags = [...new Set(tmrIds.flatMap(id => vTags(BY[id])))];
    return `
  ${showF('open', 'videos') ? `${sectionH(mineToday ? "Today's plan" : bonus ? 'Suggested · bonus' : 'Suggested for today',
    `<button class="link" data-act="plan-day" data-v="${m.t}">${mineToday ? 'Edit' : 'Choose myself'}</button>`)}
  ${nextHtml ? `<ul class="card flush list">${nextHtml}</ul>` : `<section class="card empty small"><div class="e1">${mineToday ? 'Everything planned is watched' : 'Nothing left for today'}</div>${mins(m.realToday)} done today.</section>`}` : ''}
  ${showF('open', 'pyt') ? todayCard(ids) || (F === 'pyt' ? '<section class="card empty small"><div class="e1">No PYTs in today\'s lectures</div>They show up here once today\'s lectures have PYTs linked.</section>' : '') : ''}
  ${showF('videos') && (todayTags.length || tmrTags.length) ? `<div class="queue-foot">
    ${todayTags.length ? `<button class="btn" data-act="copy" data-q="${h(ankiQuery(todayTags, false))}">${ICON.copy}Copy today for Anki</button>` : ''}
    ${tmrTags.length ? `<button class="btn" data-act="copy" data-q="${h(ankiQuery(tmrTags, false))}">${ICON.copy}Copy tomorrow for Anki</button>` : ''}
  </div>` : ''}`;
  })() : F === 'videos' || F === 'pyt' ? `<section class="card empty small"><div class="e1">${h(srcName())} is watched</div>Nothing new to watch.</section>` : ''}

  ${showF('open') && openMistakes.length ? `
  ${sectionH('Mistakes to revisit', `<button class="link" data-act="tab" data-v="tests">${plural(openMistakes.length, 'open')}</button>`)}
  <ul class="card flush list">${openMistakes.slice(0, 3).map(x => `<li class="item">
    <button class="check" data-act="mistake-done" data-id="${x.id}" aria-label="Mark revisited"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
    <button class="open" data-act="${x.video ? 'open-video' : 'edit-mistake'}" data-id="${x.video || x.id}"><div class="t">${h(x.note || (x.video ? BY[x.video]?.title : x.subject))}</div>
    <div class="s">${subjDot(x.subject)}${h(x.subject)}${x.video && x.note ? ' · ' + h(BY[x.video]?.title) : ''}</div></button>
    ${reason[x.reason] ? `<div class="end"><span class="pill">${reason[x.reason]}</span></div>` : ''}</li>`).join('')}</ul>` : ''}

  ${F !== 'all' ? '' : more('today', 'Done today, revision budget & milestones', `
  ${backlogCard(m)}
  ${revTimeChips(m.t)}
  ${upNextHtml()}

  ${doneToday.length ? `
  ${sectionH('Done today', `<span class="num">${mins(m.realToday)} spent</span>`)}
  <ul class="card flush list">${doneToday.map(v => videoItem(v)).join('')}</ul>` : ''}

  <section class="card tiles">
    <button class="tile" data-act="tab" data-v="plan"><div class="k">${h(srcName())} done by</div><div class="v num">${roadmap().stages[0].to ? fmtDayFar(roadmap().stages[0].to) : '—'}</div><div class="s">at target pace</div></button>
    <button class="tile" data-act="tab" data-v="tests"><div class="k">Last test</div><div class="v num">${lastTest ? `${4 * lastTest.c - lastTest.w}/${4 * lastTest.n}` : '—'}</div><div class="s">${lastTest ? h(lastTest.name) : 'Log from Tests'}</div></button>
    <div class="tile"><div class="k">Study days</div><div class="v num">${m.daysLeft}</div><div class="s">to ${fmtDay(st.target)}</div></div>
    ${exams().filter(x => x.date >= m.t).map(x => `<div class="tile"><div class="k">${h(x.name || 'Exam')}</div><div class="v num">${dayDiff(m.t, x.date) ? plural(dayDiff(m.t, x.date), 'day') : 'Today'}</div><div class="s">${fmtDayYear(x.date)}</div></div>`).join('')}
  </section>
`)}
  </div>
  </div>
  `,
  };
}
