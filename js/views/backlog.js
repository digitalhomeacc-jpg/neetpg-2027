// Backlog figures for Hindsight: what skipping costs, today and as a habit, what's piled up,
// and what your own data says to change. All numbers come from your plan and history.
import {
  S, VIDS, BY, PASSES, srcName, revCount, prog, passMins, passBudget, metrics, paceInfo, needAtStart, roadmap, studyDays, isRest, addDays, today, parse, overCap, speedLabel, roundTo,
  DOW_LONG, lastPlanDay, h, mins, pct, pctWor, plural, fmtDay, fmtDow, fmtDayFar,
} from '../core.js';
import { sectionH, closeSheet, videoItem } from '../ui.js';
import { analysis } from './past.js';
import { blocksOn } from './dayview.js';
import { ledger } from './duty.js';
import { screenDays, moveDays, groupDays } from '../sync.js';
import { blockerLines } from './close.js';

// Memory model for the "what happens to recall" lines: each revision is timed for ~90% recall
// on its due day, and recall keeps falling the longer it waits (an exponential forgetting
// curve, R = 0.9^(elapsed / interval)). It's an estimate to show the trend, not a measurement.
const recall = (interval, late) => Math.pow(0.9, (interval + late) / Math.max(1, interval));

// Past study days that needed new videos: what each needed when it began (needAtStart, the same
// figure Hindsight's day list shows, after the deadline too) against the runtime of the new videos
// watched that day, both whole minutes of video. Works for days the app wasn't opened. Days that
// needed nothing (first read done) don't count. Met = watched at least what it needed.
function dayRows(m, n) {
  const out = [], fr = {};
  for (const v of VIDS) { const f = prog(v.id).fr; if (f) fr[f.d] = (fr[f.d] || 0) + v.mins; }
  for (let i = 1; i <= n; i++) {
    const d = addDays(m.t, -i);
    if (isRest(d) || d < S.settings.start) continue;
    const tgt = needAtStart(d), real = fr[d] || 0;
    if (!tgt) continue;
    out.push({ d, tgt, real, met: real >= tgt, missed: real < tgt * 0.5 });
  }
  return out;
}

export function hoursCard(m) {
  const A = analysis(); if (!A.days || !A.hours) return '';
  const st = S.settings, sp = m.planSpeed, H = A.hours, days = H / 1440, sn = h(srcName());
  // Group totals from DayPulse (Gym, Routine, Craft, Social, etc.) come out of unlogged hours
  // when positive/neutral, while leisure/bad groups show under Wasted. Falls back to moveDays.
  const GD = groupDays(), grpMap = {}; let goodAll = 0, goodFin = 0, hasGroups = false;
  for (const [d, by] of Object.entries(GD)) {
    if (d < st.start || d > today() || !by || typeof by !== 'object') continue;
    for (const [name, x] of Object.entries(by)) {
      const val = +x?.m || 0; if (!(val > 0)) continue;
      hasGroups = true;
      const g = grpMap[name] ||= { name, m: 0, days: 0, c: x.c || '#64748b', i: x.i || '•', k: x.k || 'neutral' };
      g.m += val; g.days++;
      if (g.k !== 'bad') { goodAll += val; if (d < today()) goodFin += val; }
    }
  }
  const MV = moveDays(), mvBy = {}; let mvAll = 0, mvFin = 0, mvDays = 0;
  if (!hasGroups) {
    for (const [d, x] of Object.entries(MV)) if (d >= st.start && d <= today() && +x?.m > 0) { mvAll += +x.m; mvDays++; if (d < today()) mvFin += +x.m; for (const [n, v] of Object.entries(x.by || {})) mvBy[n] = (mvBy[n] || 0) + +v; }
  }
  const dpAll = hasGroups ? goodAll : mvAll, dpFin = hasGroups ? goodFin : mvFin;
  const mv = Math.min(dpAll, A.other);
  const grpList = Object.values(grpMap).sort((a, b) => b.m - a.m);
  const goodGrps = grpList.filter(g => g.k !== 'bad'), badGrps = grpList.filter(g => g.k === 'bad');
  // The parts in whole minutes, rounded so they add up to the hours since day 1 exactly, and their
  // percentages rounded so they add up to 100: sleep, duty, study, wasted, DayPulse groups, sleep not recorded.
  const parts = [A.sleep, A.duty, A.study, A.other - mv, mv, A.unknown];
  const [sleepM, dutyM, studyM, wasteM, moveM, unknownM] = roundTo(parts, H), pc = roundTo(parts.map(x => x / H * 100), 100);
  // A day's waste is averaged over finished days with sleep known (the same figure as the reality
  // check's hours awake); other per-day figures over the time elapsed since day 1.
  const waste = A.other - mv, wasteDay = A.freeDays ? Math.max(0, A.free - Math.min(dpFin, A.free)) / A.freeDays : 0, studyDay = A.study / days;
  // Time out of your day is what gets compared with the time wasted: video at your pace.
  const behindW = Math.max(0, m.behind) / sp; // the backlog's video, in watching time
  const worPct = m.total ? Math.min(1, waste * sp / m.total) : 0; // wasted time spent watching at your pace
  const ratio = A.study ? waste / A.study : 0;
  const seg = (cls, x, bg = '') => x > 0 ? `<i${cls ? ` class="tl-${cls}"` : ''} style="position:relative;display:inline-block;height:100%;width:${(x / H * 100).toFixed(2)}%${bg ? `;background:${h(bg)}` : ''}"></i>` : '';
  const row = (cls, label, x, p, sub, col = '') => `<div class="bt-row"><span class="dv-f${cls ? ` ${cls}` : ''}"><i${col ? ` style="background:${h(col)};box-shadow:none"` : ''}></i>${label}</span><b class="num">${mins(x)}</b><span class="num muted">${p}%</span><em>${sub}</em></div>`;
  const lines = [];
  if (A.study) lines.push(`For every hour you studied, you wasted <b class="bad-t">${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)} hours</b>.`);
  else lines.push(`You haven't logged a single minute of study against <b class="bad-t">${mins(wasteM)}</b> of free time.`);
  if (behindW > 0 && waste > 0) lines.push(`Your backlog (<b>${mins(m.behind)}</b> of video, ${mins(behindW)} of watching at ${speedLabel(m)}) is <b class="bad-t">${Math.round(behindW / waste * 100)}%</b> of the time you wasted. ${behindW < waste ? 'You had the time to be on schedule; you spent it elsewhere.' : ''}`);
  // Whole minutes, so "with X to spare" is exactly the difference of the two figures shown.
  const worAll = Math.round(m.total / sp), done = pctWor(m.total ? (m.total - m.remaining) / m.total : 0);
  if (waste > 0) lines.push(wasteM >= worAll ? `The whole first read of ${sn} is ${mins(m.total)} of video: <b>${mins(worAll)}</b> of watching at ${speedLabel(m)}. You wasted <b class="bad-t">${mins(wasteM)}</b>: all of ${sn}, with ${mins(wasteM - worAll)} to spare. You've watched ${done}.`
    : `Spent watching ${sn} at ${speedLabel(m)}, those ${mins(wasteM)} would have covered <b>${pctWor(worPct)} of ${sn}</b>. You've watched ${done}.`);
  if (m.target > 0 && wasteDay > 0) lines.push(`Today's ${mins(m.target)} of video takes ${mins(m.target / sp)} at your pace: <b>${Math.round(m.target / sp / wasteDay * 100)}%</b> of what you waste on an average finished day (${mins(wasteDay)}).`);
  // Screen Time (iPhone + iPad, from DayPulse) inside the wasted hours, capped so it never exceeds them.
  const SD = screenDays(); let scr = 0, scrDays = 0;
  for (const [d, x] of Object.entries(SD)) if (d >= st.start && d <= today() && x?.total) { scr += +x.total; scrDays++; }
  scr = Math.min(Math.round(scr), wasteM);
  if (scr > 0) lines.push(`<b class="bad-t">${mins(scr)}</b> of the time you wasted was Screen Time on your iPhone and iPad (${Math.round(scr / Math.max(1, wasteM) * 100)}%, from DayPulse, ${scrDays} day${scrDays > 1 ? 's' : ''} tracked).`);
  const night = A.nightDays ? A.night / A.nightDays : null;
  if (night != null && night < 6.5 * 60) lines.push(`Sleep isn't where the time went: you averaged only <b class="bad-t">${mins(night)}</b> a night.`);
  const dpSegs = hasGroups && mv > 0 ? goodGrps.map(g => seg('', mv * g.m / Math.max(1, goodAll), g.c)).join('') : seg('move', mv);
  const dpRows = hasGroups
    ? goodGrps.map(g => row('', `${h(g.i)} ${h(g.name)}`, Math.round(g.m), Math.round(g.m / H * 100), `${plural(g.days, 'day')} · from DayPulse`, g.c)).join('')
    : mv > 0 ? row('move', 'Exercise & sport', moveM, pc[4], `${Object.entries(mvBy).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, v]) => `${h(n)} ${mins(v)}`).join(' · ')} · from DayPulse, ${mvDays} day${mvDays > 1 ? 's' : ''}`) : '';
  return `${sectionH('Where your hours went', `since ${fmtDay(st.start)}`)}
  <section class="card rck rck-bad bt">
    <div class="rck-k">Reality check · ${mins(H)} since day 1</div>
    <div class="rck-big"><b class="num">${mins(wasteM)}</b> wasted</div>
    <div class="rck-sub"><b>${pc[3]}%</b> of every hour since ${fmtDay(st.start)}${A.unknown > 0 ? `, at least (sleep not recorded for ${A.noSleep.length} day${A.noSleep.length > 1 ? 's' : ''})` : ''}. You studied <b>${mins(studyM)}</b> (${pc[2]}%).</div>
    <div class="tl an-bar" style="margin:12px 0 10px">${seg('sleep', A.sleep)}${seg('duty', A.duty)}${seg('study', A.study)}${seg('other', waste)}${dpSegs}${seg('unknown', A.unknown)}</div>
    <div class="bt-rows">
      ${row('other', 'Wasted', wasteM, pc[3], A.freeDays ? `${mins(wasteDay)} a finished day` : 'today so far')}
      ${scr > 0 ? row('other', '↳ Screen Time', scr, Math.round(scr / H * 100), `iPhone + iPad, ${mins(scr / Math.max(1, scrDays))} a tracked day`) : ''}
      ${badGrps.map(g => row('', `↳ ${h(g.i)} ${h(g.name)}`, Math.round(g.m), Math.round(g.m / H * 100), `${plural(g.days, 'day')} · from DayPulse`, g.c)).join('')}
      ${dpRows}
      ${row('sleep', 'Slept', sleepM, pc[0], night != null ? `${mins(night)} a night, as in Health (${A.nightDays} finished nights)` : `${mins(A.sleep / days)} a day`)}
      ${row('duty', 'Duty', dutyM, pc[1], `${mins(A.duty / days)} a day`)}
      ${row('study', 'Studied', studyM, pc[2], `${mins(studyDay)} a day`)}
      ${A.unknown > 0 ? row('unknown', 'Sleep not recorded', unknownM, pc[5], `${A.noSleep.length} day${A.noSleep.length > 1 ? 's' : ''}`) : ''}
    </div>
    <ul class="rck-list small">${lines.map(x => `<li>${x}</li>`).join('')}</ul>
    <p class="hint">Wasted = awake, off duty and unlogged (meals/travel included)${mv > 0 ? '; DayPulse groups count apart' : ''}. Log missed sessions under Day by day to move hours out.</p>
  </section>`;
}

// Every plan you made for a day that's over: the lectures you picked for it and the study blocks
// you put in the Day planner, against what actually happened that day.
export function plansCard(m) {
  const t = m.t, st = S.settings, now = new Date();
  const days = [...new Set([...Object.keys(S.plan || {}), ...Object.keys(S.blocks || {})])].filter(d => d < t && d >= st.start).sort();
  const rows = days.map(d => {
    const ids = (S.plan[d] || []).filter(id => BY[id]);
    const onDay = ids.filter(id => prog(id).fr?.d === d), later = ids.filter(id => prog(id).fr && prog(id).fr.d !== d), never = ids.filter(id => !prog(id).fr);
    const w = ids.reduce((a, id) => a + BY[id].mins, 0), wDone = onDay.reduce((a, id) => a + BY[id].mins, 0);
    const bl = blocksOn(d), blMins = bl.reduce((a, b) => a + b.mins, 0), studied = Math.round(ledger(d, now).study);
    // A day's plan is its lectures (video runtime, as on Today) if it had any; otherwise its study
    // blocks (clock time). Either way "did" is in the same unit as "planned".
    const planned = ids.length ? w : blMins, did = ids.length ? wDone : Math.min(studied, blMins);
    const kept = planned > 0 && did >= planned;
    return { d, ids, onDay, later, never, w, wDone, bl, blMins, studied, planned, did, kept };
  }).filter(r => r.planned > 0);
  if (!rows.length) return '';
  const kept = rows.filter(r => r.kept).length, zero = rows.filter(r => !r.did).length;
  const left = [...new Set(rows.flatMap(r => r.never))], leftW = left.reduce((a, id) => a + BY[id].mins, 0);
  // How much of each day's plan got done, averaged over the days planned.
  const pct = Math.round(rows.reduce((a, r) => a + r.did / r.planned, 0) / rows.length * 100);
  const line = r => {
    const parts = [];
    if (r.ids.length) parts.push(`${r.ids.length} lecture${r.ids.length > 1 ? 's' : ''} (${mins(r.w)})${r.onDay.length ? `, watched ${r.onDay.length} that day` : ', <b class="bad-t">none watched that day</b>'}${r.later.length ? `, ${r.later.length} later` : ''}${r.never.length ? `, <b class="bad-t">${r.never.length} still not watched</b>` : ''}`);
    if (r.bl.length) parts.push(`${r.bl.map(b => `${b.from || ''}${b.from ? ' ' : ''}block of ${mins(b.mins)}`).join(', ')}; studied ${r.studied ? mins(r.studied) : '<b class="bad-t">nothing</b>'} that day`);
    return `<li class="bt-plan"><span class="bt-pd">${r.kept ? '✓' : !r.did ? '✗' : '½'}</span><div><b>${fmtDow(r.d)}</b><span class="small muted"> · planned ${mins(r.planned)}${r.ids.length ? ' of video' : ''}, did ${mins(r.did)}</span><div class="small">${parts.join(' · ')}</div></div></li>`;
  };
  return `${sectionH('Plans you made', `${rows.length} day${rows.length > 1 ? 's' : ''}`)}
  <section class="card rck ${pct < 80 ? 'rck-bad' : 'rck-good'} bt">
    <div class="rck-k">${pct < 80 ? 'Broken plans' : 'Plans kept'}</div>
    <div class="rck-big"><b class="num">${pct}%</b> of each day's plan got done, on average</div>
    <div class="rck-sub">You planned ${rows.length} day${rows.length > 1 ? 's' : ''} and kept <b>${kept}</b>${zero ? `; on <b>${zero}</b> you did nothing at all` : ''}.${rows[rows.length - 1].d < addDays(t, -7) ? ` You haven't planned a day since ${fmtDay(rows[rows.length - 1].d)}.` : ''}</div>
    <ul class="bt-plans">${rows.slice().reverse().map(line).join('')}</ul>
    ${left.length ? `<p class="small" style="margin:10px 0 0"><b>${left.length} lecture${left.length > 1 ? 's' : ''}</b> you planned are still not watched (${mins(leftW)} of video).</p>` : ''}
    <div class="btns" style="margin-top:10px"><button class="btn small-btn primary" data-act="plan-day" data-v="${addDays(t, 1)}">Plan tomorrow, and keep it</button><button class="btn small-btn" data-act="day" data-d="${t}">Plan today's hours</button></div>
    <p class="hint">A plan counts as kept when the lectures you picked for that day were watched that day (or, for study blocks with no lectures, you studied that long). Watched later doesn't count for the day. Each day counts equally in the average.</p>
  </section>`;
}

// Hindsight's parts from the backlog side: the backlog now, what skipping costs (today and as a
// habit), and patterns from your own data.
export function backlogParts() {
  const m = metrics(), st = S.settings, t = m.t;
  const remReal = m.frBase; // video left at the start of today
  const left = m.daysLeft;
  // 1. Skip today
  const due = m.due;
  const perDayNow = left ? remReal / left : remReal;
  const perDaySkip = left > 1 ? remReal / (left - 1) : remReal;
  const dueRecallNow = due.length ? due.reduce((a, x) => a + recall(x.r.gap || 3, Math.max(0, x.r.overdue)), 0) / due.length : null;
  const dueRecallSkip = due.length ? due.reduce((a, x) => a + recall(x.r.gap || 3, Math.max(0, x.r.overdue) + 1), 0) / due.length : null;
  const dueRecallWeek = due.length ? due.reduce((a, x) => a + recall(x.r.gap || 3, Math.max(0, x.r.overdue) + 7), 0) / due.length : null;

  // 2. As a habit. Each "skip N a week" row keeps the other study days at their full share (what
  // the deadline needs) and doesn't make the skipped days up: WOR then needs ceil(left ÷ (share ×
  // kept fraction)) study days from today, as the roadmap counts them. The last row is what you
  // actually do: your pace since the start (paceInfo, the same figure as Hindsight and Plan).
  // Late = study days after the deadline everywhere. Revisions follow at the roadmap's lengths.
  const studyPerWeek = 7 - st.rest.length, sn = h(srcName()), revs = revCount();
  const RM = roadmap(), frS = RM.stages[0], r1S = RM.stages[1], r2S = RM.stages[2] || null;
  const PI = paceInfo();
  const nthStudyDay = (from, n) => { let d = from, k = 0, last = null; for (let g = 0; g < 4000 && k < n; d = addDays(d, 1), g++) if (!isRest(d)) { last = d; k++; } return k < n ? null : last; };
  const lateOf = f => f && f > st.target ? studyDays(addDays(st.target, 1), f) : 0;
  const after = f => !f ? null : r2S ? nthStudyDay(addDays(f, 1), r1S.days + 1) : r1S?.days ? nthStudyDay(addDays(f, 1), r1S.days) : f;
  const col4 = r2S ? 'R2 starts' : 'R1 done';
  const myRate = PI.days ? PI.missed / PI.days * studyPerWeek : null; // first-watch-free study days a week
  const scen = [0, 1, 2, 3].filter(x => x < studyPerWeek).map(s => {
    const share = (studyPerWeek - s) / studyPerWeek, need = m.perDay * share;
    const n = frS.mins > 0 && need > 0 ? Math.ceil(frS.mins / need - 1e-6) : 0;
    const finish = n ? nthStudyDay(frS.from || t, n) : t; // from where the first read starts (your start date, if later)
    // To skip that often and still finish on time, the days you do study need this much each.
    const catchUp = m.perDay / share;
    return { s, finish, late: lateOf(finish), r2: after(finish), catchUp };
  });
  const real = frS.mins > 0 && PI.days ? { finish: PI.finish, late: PI.late, r2: after(PI.finish) } : null;
  // Skipping today: the same study days the first read takes, starting tomorrow.
  const skipFinish = frS.days ? nthStudyDay(addDays(t, 1), frS.days) : null;
  // Today's goal in its parts (they add up to it): new lectures + revisions still due + revision done.
  const todayParts = [m.target > 0 ? `${mins(m.target)} of new videos` : '', due.length ? `${plural(due.length, 'revision')} still due (${mins(m.dueMins)})` : '', m.revDoneToday ? `${mins(m.revDoneToday)} of revision already done` : ''].filter(Boolean);
  // 3. Backlog right now
  const overdue = due.filter(x => x.r.overdue > 0);
  const overdueMins = overdue.reduce((a, x) => a + x.r.budget, 0);
  const oldest = overdue.reduce((a, x) => Math.max(a, x.r.overdue), 0);
  const carried = [...new Set((S.plan[lastPlanDay(t)] || []).filter(id => BY[id] && !prog(id).fr))];
  const carriedMins = carried.reduce((a, id) => a + BY[id].mins, 0);
  const rows14 = dayRows(m, 14), missed14 = rows14.filter(r => r.missed).length, met14 = rows14.filter(r => r.met).length;
  const deficit14 = rows14.reduce((a, r) => a + Math.max(0, (r.tgt || 0) - r.real), 0);
  const openMistakes = S.mistakes.filter(x => !x.done).length;
  const behind = Math.max(0, m.behind); // video runtime, the same figure as Today
  const backlogTotal = behind + overdueMins;

  // 4. Patterns
  const rows56 = dayRows(m, 56);
  const byDow = Array.from({ length: 7 }, () => ({ n: 0, f: 0 }));
  for (const r of rows56) if (r.tgt) { const w = parse(r.d).getDay(); byDow[w].n++; byDow[w].f += Math.min(1.5, r.real / r.tgt); }
  const dowStats = byDow.map((x, i) => ({ i, avg: x.n >= 2 ? x.f / x.n : null })).filter(x => x.avg != null);
  const worst = dowStats.sort((a, b) => a.avg - b.avg)[0];
  const best = analysis().longest; // the same longest streak as the full record
  // Each against the limit it had on the day it was done (as Revisions and Revision times show it).
  const revDone = VIDS.flatMap(v => PASSES.slice(1).filter(k => prog(v.id)[k]).map(k => ({ took: passMins(v, prog(v.id)[k]), lim: passBudget(v, k, prog(v.id)[k].d) })));
  const overRatio = revDone.length ? revDone.reduce((a, x) => a + x.took, 0) / revDone.reduce((a, x) => a + x.lim, 0) : null;

  const tile = (v, k, cls = '') => `<div class="stat ${cls}"><div class="v num">${v}</div><div class="k">${k}</div></div>`;
  return {
    now: `${sectionH('Your backlog now')}
  <section class="card">
    <div class="stats" style="margin:0">
      ${tile(behind > 0 ? mins(behind) : 'None', 'behind schedule', behind > 60 ? 'bad' : behind > 0 ? 'warn' : 'good')}
      ${tile(`${overdue.length}`, `overdue revisions · ${mins(overdueMins)}`, overdue.length > 5 ? 'bad' : overdue.length ? 'warn' : 'good')}
      ${tile(`${missed14}`, `study days under half their target, last 2 wks`, missed14 > 3 ? 'bad' : missed14 ? 'warn' : 'good')}
    </div>
    <p class="hint">Behind = video runtime needed to catch up to an even pace from ${fmtDay(st.start)} to ${fmtDay(st.target)}.</p>
    <ul class="conseq" style="margin-top:14px">
      ${overdue.length ? `<li>Oldest overdue revision: <b>${oldest} days</b>. Clear the oldest first: they've lost the most.</li>` : '<li>No overdue revisions.</li>'}
      ${carried.length ? `<li><b>${carried.length} planned lecture${carried.length > 1 ? 's' : ''}</b> (${mins(carriedMins)} of video) carried over from your last plan.</li>` : ''}
      ${deficit14 ? `<li>Over the last two weeks you were <b>${mins(deficit14)}</b> of video short of your daily targets in total, and hit the target on ${met14} of ${rows14.length} study days.</li>` : rows14.length ? `<li>You hit the target on ${met14} of ${rows14.length} study days in the last two weeks.</li>` : ''}
      ${openMistakes ? `<li>${openMistakes} open mistake${openMistakes > 1 ? 's' : ''} in the diary not yet revisited.</li>` : ''}
    </ul>
    ${carried.length ? `<div class="small muted" style="margin:14px 0 6px">Carried lectures · swipe right when watched, left for tomorrow</div>
    <ul class="list flush sw-list">${carried.slice(0, 8).map(id => videoItem(BY[id], { showSubject: true, showBlock: false }).replace('<li class="item', `<li data-swipe-row data-sw="vid" data-id="${id}" class="item`)).join('')}</ul>` : ''}
    ${backlogTotal > 5 ? `<div class="recover">
      <div class="small muted">Clear it by adding a little each day:</div>
      <div class="rc-opts">${[7, 14, 21].map(n => `<div class="rc"><b class="num">+${mins(backlogTotal / n)}</b><span>a day for ${n} days</span></div>`).join('')}</div>
      <div class="btns" style="margin-top:10px"><button class="btn primary" data-act="plan-week">Plan this week</button><button class="btn" data-act="revisions" data-v="r1">Open revisions</button></div>
    </div>` : ''}
  </section>`,
    skip: `${sectionH('If you skip today')}
  <section class="card skip">
    ${!m.goal ? `<p class="small" style="margin:0">Nothing is due today${isRest(t) ? ': it\'s a rest day' : ''}, so skipping it costs nothing.</p>` : `
    <p class="small" style="margin:0 0 12px">Today needs <b>${mins(m.goal)}</b>${todayParts.length > 1 ? `: ${todayParts.join(' + ')}` : m.target > 0 ? ' of watching new videos' : ' of revision'}. Skipping it means:</p>
    <ul class="conseq">
      ${!m.target ? '' : m.overdue || left <= 0 ? `<li><b>Your finish moves a study day later.</b> With the deadline gone, each study day asks for what's left, at most ${mins(overCap(m.planSpeed))} of video. Skip today and ${sn}'s first watch ends ${skipFinish ? fmtDayFar(skipFinish) : 'more than 10 years from now'} instead of ${frS.to ? fmtDayFar(frS.to) : 'soon'}.</li>`
        : left > 1 ? `<li><b>Every remaining study day gets heavier.</b> Your new-video target goes from ${mins(perDayNow)} to <b>${mins(perDaySkip)}</b> a day for the next ${plural(left - 1, 'study day')}, until ${fmtDay(st.target)}.</li>`
        : `<li><b>Today is the last study day before ${fmtDay(st.target)}.</b> Skip it and the deadline is missed with ${mins(remReal)} of new videos still to watch.</li>`}
      ${due.length ? `<li><b>${due.length} revision${due.length > 1 ? 's' : ''} land on tomorrow</b> on top of tomorrow's own, and every later revision slides a day too.</li>
      <li><b>Memory drops while they wait.</b> Estimated recall for today's revisions: about ${pct(dueRecallNow)} if done today, ${pct(dueRecallSkip)} tomorrow, ${pct(dueRecallWeek)} if they wait a week.</li>` : ''}
      ${m.streak && !isRest(t) && !(m.byDay[t] || m.sessDay[t]) ? `<li><b>Your ${m.streak}-day streak resets</b>${m.streak >= 3 ? `. Your best so far is ${best} days` : ''}.</li>` : ''}
      ${!isRest(t) ? `<li><b>Missing one day is fine; missing two in a row is how a habit breaks.</b> If today can't be a full day, ${mins(Math.min(30, m.goal))} still counts and keeps the streak.</li>` : ''}
    </ul>`}
  </section>`,
    habit: `${sectionH('If it becomes a habit', 'skipping study days each week')}
  <section class="card">
    <p class="small" style="margin:0 0 10px">${PI.days ? `Since ${fmtDay(st.start)}: no new lecture on <b>${PI.missed} of ${plural(PI.days, 'finished study day')}</b> (about <b>${(Math.round(myRate * 10) / 10)} a week</b>), and <b>${mins(PI.perDay)}</b> of new lectures a study day on average, against the ${mins(m.perDay)} your deadline needs.` : 'No finished study day yet; these are examples.'}</p>
    <div class="sc-table">
      <div class="sc-row sc-head"><span>Skip</span><span>${sn} done</span><span>Late by</span><span>${col4}</span></div>
      ${scen.map(x => `<div class="sc-row${x.s ? (x.late > 14 ? ' bad' : x.late ? ' warn' : '') : ' good'}"><span>${x.s ? `${x.s} day${x.s === 1 ? '' : 's'}/week` : 'None'}</span><span class="num">${fmtDayFar(x.finish)}</span><span class="num">${x.late ? plural(x.late, 'study day') : 'on time'}</span><span class="num">${x.r2 ? fmtDayFar(x.r2) : '—'}</span></div>`).join('')}
      ${real ? `<div class="sc-row mine ${real.late || !real.finish ? 'bad' : 'good'}"><span>What you do<em>${mins(PI.perDay)} a study day</em></span><span class="num">${real.finish ? fmtDayFar(real.finish) : '10+ years'}</span><span class="num">${!real.finish ? '—' : real.late ? plural(real.late, 'study day') : 'on time'}</span><span class="num">${real.r2 ? fmtDayFar(real.r2) : '—'}</span></div>` : ''}
    </div>
    <p class="hint">Assumes full ${mins(m.perDay)}/day shares on active days without making up skipped days; R1 (${r1S.days}d from notes) and ${plural(revs, 'revision')} follow.</p>
    <ul class="conseq">
      ${real ? `<li><b>At what you actually do</b>, ${sn} ends ${real.finish ? `${fmtDayFar(real.finish)}${real.late ? `, <b class="bad-t">${plural(real.late, 'study day')} late</b>` : ', on time'}${real.r2 ? `, and ${col4.toLowerCase()} ${fmtDayFar(real.r2)}` : ''}` : '<b class="bad-t">more than 10 years from now</b>'}. Your deadline needs <b>${mins(m.perDay)}</b> every study day${PI.perDay > 0 ? `, ${(Math.round(m.perDay / PI.perDay * 10) / 10)}× what you do` : ''}.</li>` : ''}
      ${(() => { const x = scen.find(y => y.s === 1); return x ? `<li><b>Skipping even 1 day a week</b> ends ${sn} ${fmtDayFar(x.finish)}${x.late ? `, ${plural(x.late, 'study day')} late` : ''}. To skip that often and still finish on time, the days you study need <b>${mins(x.catchUp)}</b> of video each${x.catchUp / m.planSpeed > 14 * 60 ? ' <b class="bad-t">(more than anyone can watch in a day)</b>' : ''}.</li>` : ''; })()}
      <li><b>Revisions squeeze against the exam.</b> You have ${plural(revs, 'note revision')} planned after ${sn}. Every late study day on the first read eats directly into your revision window before ${fmtDay(st.exam)}.</li>
      <li><b>The last weeks get squeezed.</b> Late finishes leave less room for grand tests and the mistakes diary before ${fmtDay(st.exam)}.</li>
    </ul>
  </section>`,
    patterns: `  ${sectionH('Patterns', 'from your own data')}
  <section class="card">
    <ul class="conseq">
      ${worst && worst.avg < 0.8 ? `<li><b>${DOW_LONG[worst.i]}s are your weakest day</b>: about ${pct(worst.avg)} of target on average over the last 8 weeks. Plan a lighter subject that day, or move a duty off it.</li>` : '<li>No weak weekday yet. Patterns show after a few weeks of data.</li>'}
      ${blockerLines().join('')}
      <li>Best streak so far: <b>${best} day${best === 1 ? '' : 's'}</b>${m.streak ? `; current ${m.streak}` : ''}.</li>
      ${overRatio ? `<li>Your revisions take <b>${pct(overRatio)}</b> of their time limits. ${overRatio > 1.15 ? 'In the recall step, revise only what you got wrong, not the whole video.' : 'Well inside the limits: good.'}</li>` : ''}
    </ul>
  </section>`,
  };
}

export function backlogCard(m) {
  const overdue = m.due.filter(x => x.r.overdue > 0);
  // Shown once you're more than an hour of video behind (when Today's behind figure turns red) or
  // three revisions are overdue.
  const behind = Math.max(0, m.behind), big = behind > 60;
  if (!big && overdue.length < 3) return '';
  return `<button class="card tomorrow" data-act="backlog"><span class="rbadge" style="--h:10">⚠️</span>
    <span class="grow"><span class="t">Backlog: ${big ? `${mins(behind)} of video behind` : ''}${big && overdue.length ? ' · ' : ''}${overdue.length ? `${overdue.length} overdue revisions` : ''}</span>
    <span class="s">See what it costs and the quickest way back</span></span><span class="faint">›</span></button>`;
}

export const actions = {
  // Backlogs live in Hindsight now.
  'backlog': () => { closeSheet(); S.ui.tab = 'hindsight'; return 'enter'; },
};
