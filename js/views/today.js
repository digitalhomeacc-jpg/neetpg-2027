import {
  today, S, VIDS, BY, PASSES, prog, metrics, forecast, currentPhase, isRest, addDays, weekStart, parse, DOW,
  h, mins, sp, fmtDay, fmtDayLong, fmtDayYear, fmtDayFar, subjDot, subjHue, ankiQuery, vTags, ANKI, ankiOf, REASONS, plural,
} from '../core.js';
import { ring, miniRing, videoItem, sectionH, ICON, more } from '../ui.js';
import { focusPill } from './focus.js';
import { watchPill } from './watch.js';
import { checkinCard } from './health.js';
import { rehearsalCard, finalCard } from './extras.js';
import { backlogCard } from './backlog.js';
import { todayCard as dayCard } from './dayview.js';
import { account } from '../sync.js';
import { paceInfo, dayDiff, blockMode, exams, roadmap, needAtStart, dayNeed, speedLabel, overCap, pctOf } from '../core.js';
import { revTimeChips, upNextHtml } from './revtime.js';
import { todayCard } from './pyt.js';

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
    <div class="cu-h">⚠️ At your pace since ${fmtDay(st.start)} (${mins(now)} of new videos a finished study day), WOR's first watch ends ${when}.</div>
    <div class="cu-opts">
      ${m.overdue ? `<button class="cu-opt" data-act="plan-day" data-v="${addDays(m.t, 1)}"><b>${fmtDay(st.target)} has passed</b><span>Every study day now asks for what's left, up to ${mins(overCap(m.planSpeed))} of video, what 6h of watching covers at ${speedLabel(m)} (now ${mins(now)}). At that, WOR's first watch ends ${roadmap().stages[0].to ? fmtDayFar(roadmap().stages[0].to) : 'soon'}. Plan tomorrow →</span></button>`
        : need / m.planSpeed > HUMAN_MAX ? `<div class="cu-opt"><b>${fmtDay(st.target)} can't be kept</b><span>It would take ${mins(need)} of video every study day, ${mins(need / m.planSpeed)} of watching even at ${speedLabel(m)}: more than anyone can watch. Move the deadline.</span></div>`
        : `<button class="cu-opt" data-act="plan-day" data-v="${addDays(m.t, 1)}"><b>+${mins(Math.max(0, need - now))} of video a study day</b><span>Watch ${mins(need)} of new videos every study day (now ${mins(now)}), revisions on top, and keep ${fmtDay(st.target)}. Plan tomorrow →</span></button>`}
      ${p.finish && p.finish < addDays(st.exam, -60) ? `<button class="cu-opt" data-act="cu-deadline" data-v="${p.finish}"><b>Move deadline to ${fmtDayFar(p.finish)}</b><span>Keep your current pace. Later phases shift too.</span></button>`
        : `<div class="cu-opt"><b>Moving the deadline won't fix it</b><span>At this pace the first watch ends ${p.finish ? `on ${fmtDayFar(p.finish)}, too close to or after ${fmtDayFar(st.exam)}` : 'too far away'}. Watching a day has to go up.</span></div>`}
      ${m.planSpeed < 2 ? `<button class="cu-opt" data-act="cu-speed"><b>Watch at 2×</b><span>The same videos, ${Math.round((1 - m.planSpeed / 2) * 100)}% less time than at ${sp(m.planSpeed)}: a study day's ${mins(need)} of video takes ${mins(need / 2)} instead of ${mins(need / m.planSpeed)}. Revision limits stay the same.</span></button>` : ''}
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
  if (m.remaining <= 0 && !nDue) { status = 'All caught up'; line = 'WOR is watched and no revisions are due today.'; }
  else if (m.restToday && !nDue) { status = 'Rest day'; line = real ? `You still put in ${mins(real)}.` : 'Nothing due today. Enjoy it.'; }
  else if (m.beforeStart && !nDue) { status = 'Not started yet'; line = `Your plan starts on ${fmtDayLong(st.start)}.${real ? ` You've already put in ${mins(real)}.` : ''}`; }
  else if (real >= goal) { status = 'Target done'; line = `${mins(real)} today. Anything extra lowers the days ahead.${clock}`; }
  else if (real > 0) { status = `${mins(goal - real)} to go`; line = `${mins(real)} of today's ${mins(goal)} done.${clock}`; }
  else {
    status = `${mins(goal)} today`;
    const newPart = m.target > 0 ? `${mins(m.target)} of new videos ${m.overdue
      ? `(${m.target < overCap(m.planSpeed) ? 'everything left' : `the most a day asks for: what 6h of watching covers at ${spTxt}`}): your ${fmtDay(st.target)} deadline has passed` : `to finish WOR by ${fmtDay(st.target)}`}` : '';
    line = `${[nDue ? `${nDue} revision${nDue > 1 ? 's' : ''} (${mins(m.dueMins)})` : '', newPart].filter(Boolean).join(' + ')}.${m.restToday ? ' Rest day: no new videos.' : m.beforeStart ? ` New videos start on ${fmtDay(st.start)}.` : ''}`;
  }

  // Behind schedule in video runtime, like today's target (and the same figure as Hindsight).
  const behindCls = m.behind > 60 ? 'bad' : m.behind > 0 ? 'warn' : 'good';
  const behindTxt = m.behind > 0 ? mins(m.behind) : m.behind < 0 ? `+${mins(-m.behind)}` : 'On time';

  const mineToday = (S.plan[m.t] || []).length > 0;
  const todayPlan = fc[0] && fc[0].date === m.t ? fc[0].items : mineToday ? [] : (fc[0]?.items.slice(0, 2) || []);
  const bonus = !mineToday && !(fc[0] && fc[0].date === m.t);
  const tmr = addDays(m.t, 1);
  const tmrIds = (S.plan[tmr] || []).filter(id => BY[id] && !prog(id).fr);
  // Tomorrow's lectures and need in video runtime, the same figures as tomorrow's row on Plan.
  const tmrMins = tmrIds.reduce((a, id) => a + BY[id].mins, 0), tmrNeed = dayNeed(tmr).fresh;
  let nextHtml = '';
  for (const { v, carried } of todayPlan) nextHtml += videoItem(v, { showBlock: false, showSubject: true, note: carried ? 'carried over' : '' });

  const doneToday = VIDS.filter(v => PASSES.some(k => prog(v.id)[k]?.d === m.t));
  const frTodayVids = doneToday.filter(v => prog(v.id).fr?.d === m.t);
  const tagsToday = [...new Set(frTodayVids.flatMap(v => vTags(v)))];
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
  <section class="card hero-card">
    <div class="hero-top">
      <span class="hello">${greeting()}</span>
      ${phase ? `<button class="pill accent" data-act="tab" data-v="plan">${h(phase.name)} · until ${fmtDay(phase.end)}</button>` : ''}
    </div>
    <div class="hero">
      ${ring(frac, goal ? pctOf(Math.min(real, goal * 9.99), goal) : mins(real), goal ? `of ${mins(goal)}` : 'today', 124)}
      <div class="hero-text grow">
        <p class="status">${status}</p>
        <p>${line}</p>
      </div>
    </div>
    <div class="hero-cta">
      ${nDue ? `<button class="btn primary" data-act="revise" data-id="${m.due[0].v.id}">${ICON.timer}Revise next</button>`
        : todayPlan[0] ? `<button class="btn primary" data-act="mark" data-id="${todayPlan[0].v.id}">Watched next video</button>` : ''}
      <button class="btn" data-act="focus-open">${ICON.timer}Focus</button>
    </div>
    <div class="stats">
      <button class="stat ${behindCls}" data-act="past"><div class="v num">${m.remaining > 0 ? behindTxt : 'Done'}</div><div class="k">${m.remaining <= 0 ? 'WOR watched' : m.behind > 0 ? 'behind schedule' : m.behind < 0 ? 'ahead of schedule' : 'on schedule'}</div></button>
      <div class="stat"><div class="v num">${mins(m.otherToday).replace(' min', 'm')}</div><div class="k">Anki & Qs today</div></div>
      <div class="stat ${m.streak ? 'good' : ''}"><div class="v num">${ICON.flame}${m.streak}</div><div class="k">day streak</div></div>
    </div>
  </section>

  ${weekStrip(m, fc)}

  ${catchUp(m, st)}
  ${checkinCard()}
  ${backupNudge()}

  ${dayCard()}
  ${sectionH('Revise today', `${nDue ? `<span class="num">${nDue} due · ${mins(m.dueMins)}</span> · ` : ''}<button class="link" data-act="revisions" data-v="r1">All revisions</button>`)}
  ${nDue ? `<ul class="card flush list">${m.due.slice(0, 5).map(({ v, r }, i) => {
    const extra = false; // every due revision is part of today's target
    return `<li class="item rev${extra ? ' extra' : ''}"><span class="rbadge" style="--h:${subjHue(v.subject)}">${r.k.toUpperCase()}</span>
      <button class="open" data-act="revise" data-id="${v.id}"><div class="t">${h(v.title)}</div>
      <div class="s num">${subjDot(v.subject)}${mins(r.budget)} limit · ${r.overdue > 0 ? `<span class="bad-t">${r.overdue}d overdue</span>` : 'due today'}${r.pulled ? ' · from a mistake' : ''}${extra ? ' · if you have time' : ''}</div></button>
      <button class="btn small-btn" data-act="revise" data-id="${v.id}">Start</button></li>`;
  }).join('')}</ul>${nDue > 5 ? more('rev-all', `${nDue - 5} more due today`, `<ul class="card flush list">${m.due.slice(5).map(({ v, r }) => `<li class="item rev"><span class="rbadge" style="--h:${subjHue(v.subject)}">${r.k.toUpperCase()}</span>
      <button class="open" data-act="revise" data-id="${v.id}"><div class="t">${h(v.title)}</div><div class="s num">${subjDot(v.subject)}${mins(r.budget)} limit${r.overdue > 0 ? ` · <span class="bad-t">${r.overdue}d overdue</span>` : ''}</div></button>
      <button class="btn small-btn" data-act="revise" data-id="${v.id}">Start</button></li>`).join('')}</ul>`) : ''}` : `<section class="card empty small">${m.revDoneCount ? `<div class="ei">🎉</div><div class="e1">Revisions done for today</div>${m.revDoneCount} finished. Nice.` : `<div class="ei">🧠</div><div class="e1">Nothing to revise yet</div>${blockMode() ? 'A subject\'s R1 starts once all its videos are watched. Then it goes round by round, R1 to R4, at the revision time you set each day.' : 'Each video\'s R1 falls due 3 days after you first watch it. Later ones get longer gaps and shorter time limits.'}`}</section>`}

  ${m.remaining > 0 ? `
  ${sectionH(mineToday ? "Today's plan" : bonus ? 'Suggested · bonus' : 'Suggested for today',
    `<button class="link" data-act="plan-day" data-v="${m.t}">${mineToday ? 'Edit' : 'Choose myself'}</button>`)}
  ${todayPlan.length ? `<ul class="card flush list">${nextHtml}</ul>` : `<section class="card empty small"><div class="e1">${mineToday ? 'Everything planned is watched' : 'Nothing left for today'}</div>${mins(m.realToday)} done today.</section>`}
  ${!mineToday && todayPlan.length ? `<p class="small faint" style="margin:6px 4px 0">These follow your sheet's order. Tap “Choose myself” to pick your own lectures.</p>` : ''}
  ${todayCard([...new Set([...todayPlan.map(x => x.v.id), ...VIDS.filter(v => prog(v.id).fr?.d === m.t).map(v => v.id)])])}
  ${(() => { const ids = [...new Set([...todayPlan.map(x => x.v.id), ...VIDS.filter(v => prog(v.id).fr?.d === m.t).map(v => v.id)])];
    return ids.length ? `<button class="btn block anki-tmr" data-act="copy" data-q="${h(ankiQuery([...new Set(ids.flatMap(id => vTags(BY[id])))], false))}">${ICON.copy}Copy today's topics for Anki</button>` : ''; })()}

  <button class="card tomorrow" data-act="plan-day" data-v="${tmr}">
    <span class="rbadge" style="--h:215">${ICON.cal}</span>
    <span class="grow"><span class="t">${tmrIds.length ? `Tomorrow: ${tmrIds.length} lecture${tmrIds.length > 1 ? 's' : ''} · ${mins(tmrMins)}` : 'Plan tomorrow'}</span>
      <span class="s">${tmrIds.length ? tmrIds.slice(0, 2).map(id => h(BY[id].title)).join(', ') + (tmrIds.length > 2 ? ` +${tmrIds.length - 2}` : '') : tmrNeed > 0 ? `Pick lectures for ${fmtDay(tmr)} against the ${mins(tmrNeed)} of new videos it needs` : isRest(tmr) ? `${fmtDay(tmr)} is a rest day: no new lectures needed` : `No new lectures needed on ${fmtDay(tmr)}`}</span></span>
    <span class="faint">${ICON.chev}</span>
  </button>
  ${tmrIds.length ? `<button class="btn block anki-tmr" data-act="copy" data-q="${h(ankiQuery([...new Set(tmrIds.flatMap(id => vTags(BY[id])))], false))}">${ICON.copy}Copy tomorrow's topics for Anki</button>` : ''}` : ''}

  ${more('today', 'More for today: revision time, extra time, mistakes, done today, totals', `
  ${backlogCard(m)}
  ${revTimeChips(m.t)}
  ${upNextHtml()}
  ${openMistakes.length ? `
  ${sectionH('Mistakes to revisit', `<button class="link" data-act="tab" data-v="tests">${plural(openMistakes.length, 'open')}</button>`)}
  <ul class="card flush list">${openMistakes.slice(0, 3).map(x => `<li class="item">
    <button class="check" data-act="mistake-done" data-id="${x.id}" aria-label="Mark revisited"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
    <button class="open" data-act="${x.video ? 'open-video' : 'edit-mistake'}" data-id="${x.video || x.id}"><div class="t">${h(x.note || (x.video ? BY[x.video]?.title : x.subject))}</div>
    <div class="s">${subjDot(x.subject)}${h(x.subject)}${x.video && x.note ? ' · ' + h(BY[x.video]?.title) : ''}</div></button>
    <div class="end"><span class="pill">${reason[x.reason]}</span></div></li>`).join('')}</ul>` : ''}

  ${doneToday.length ? `
  ${sectionH('Done today', `<span class="num">${mins(m.realToday)} spent</span>`)}
  <ul class="card flush list">${doneToday.map(v => videoItem(v)).join('')}</ul>` : ''}

  ${frTodayVids.length ? `
  ${sectionH("Anki for today's videos", ANKI ? plural(frTodayVids.reduce((a, v) => a + (ankiOf(v)?.c || 0), 0), 'card') : plural(tagsToday.length, 'tag'))}
  <section class="card">
    <p class="small muted" style="margin:0 0 12px">Paste into Anki's Browse search, select all, then unsuspend (Ctrl/⌘+J on desktop).</p>
    <div class="btns">
      <button class="btn primary block" data-act="copy" data-q="${h(ankiQuery(tagsToday, false))}">${ICON.copy}Copy today's topics for Anki</button>
    </div>
    <div class="spacer"></div>
    <div class="note"><b>Draft mapping.</b> These tags come from the sheet and haven't been checked against your collection yet.</div>
  </section>` : ''}

  <section class="card tiles">
    <button class="tile" data-act="tab" data-v="plan"><div class="k">WOR done by</div><div class="v num">${roadmap().stages[0].to ? fmtDayFar(roadmap().stages[0].to) : '—'}</div><div class="s">if you hit each day's target</div></button>
    <button class="tile" data-act="tab" data-v="tests"><div class="k">Last test</div><div class="v num">${lastTest ? `${4 * lastTest.c - lastTest.w}/${4 * lastTest.n}` : '—'}</div><div class="s">${lastTest ? h(lastTest.name) : 'Log one from Tests'}</div></button>
    <div class="tile"><div class="k">Study days</div><div class="v num">${m.daysLeft}</div><div class="s">to ${fmtDay(st.target)} deadline</div></div>
  </section>
  <section class="card tiles" style="grid-template-columns:1fr;margin-top:-4px">
    ${exams().filter(x => x.date >= m.t).map(x => `<div class="tile"><div class="k">${h(x.name || 'Exam')}</div><div class="v num">${dayDiff(m.t, x.date) ? plural(dayDiff(m.t, x.date), 'day') : 'Today'}</div><div class="s">${fmtDayYear(x.date)}</div></div>`).join('')}
  </section>

  ${(() => { const p = paceInfo(); return p.days && m.frBase > 0 ? `<p class="small faint center">Your pace since ${fmtDay(st.start)}: ${mins(p.perDay)} of new videos a finished study day. At it, WOR's first watch ends ${p.finish ? fmtDayFar(p.finish) : p.perDay > 0 ? 'more than 10 years from now' : 'never'}${p.late ? `, ${plural(p.late, 'study day')} late` : ''}.</p>` : ''; })()}
`)}
  `,
  };
}
