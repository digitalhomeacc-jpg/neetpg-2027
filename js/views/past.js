// Past days: every day from your start date, what the schedule asked for, what you did, and how
// much each day added to (or cleared from) your backlog. The day amounts add up exactly to the
// "behind schedule" number. Every entry can be corrected, moved to another day or removed right
// here, and anything forgotten can be added to the day it happened; all numbers follow at once.
import { S, VIDS, BY, PASSES, PLABEL, FOCUS_KINDS, metrics, paceInfo, pctWor, forecast, exams, studyDays, prog, passMins, isRest, addDays, today, save, uid, h, mins, hrs, fmtDow, fmtDay, fmtDayFar } from '../core.js';
import { sectionH, openSheet, closeSheet, toast, more } from '../ui.js';
import { ledger, bar } from './duty.js';
import { actual, onPlan, timedMins, blocksOn } from './dayview.js';
import { DOW_SHORT, weekStart, dow, plural, OVER_CAP } from '../core.js';

const KIND = Object.fromEntries(FOCUS_KINDS);

// Day rows, newest first. share = what the schedule asks of that day (runtime); watched = first
// watches that day (runtime). gap = share − watched; the gaps before today sum to "behind".
export function pastDays() {
  const m = metrics(), st = S.settings, t = m.t;
  const share = m.totalDays ? m.total / m.totalDays : 0;
  const byDay = {};
  const add = (d, x) => (byDay[d] ||= { items: [], watched: 0, real: 0 }).items.push(x);
  for (const v of VIDS) {
    const p = prog(v.id);
    for (const k of PASSES) {
      const x = p[k]; if (!x) continue;
      add(x.d, { type: 'pass', v, k, x, real: passMins(v, x) });
      byDay[x.d].real += passMins(v, x);
      if (k === 'fr') byDay[x.d].watched += v.mins;
    }
  }
  for (const s of S.sessions) { add(s.d, { type: 'session', s, real: s.m }); byDay[s.d].real += s.m; }
  const rows = [];
  let before = 0;
  for (const [d, x] of Object.entries(byDay)) if (d < st.start) before += x.watched;
  let expectedSoFar = 0;
  for (let d = st.start, g = 0; d <= t && g < 1500; d = addDays(d, 1), g++) {
    const x = byDay[d] || { items: [], watched: 0, real: 0 };
    let sh = 0;
    if (!isRest(d) && d <= st.target) sh = Math.max(0, Math.min(share, m.total - expectedSoFar));
    expectedSoFar += sh;
    rows.push({ d, share: sh, watched: x.watched, real: x.real, items: x.items, gap: sh - x.watched, rest: isRest(d), target: S.days[d]?.t ?? null, today: d === t });
  }
  // Running backlog after each finished day (today is still going, so it isn't counted yet).
  let run = -before;
  for (const r of rows) { if (!r.today) run += r.gap; r.after = run; }
  // Workload, day by day: what each day left for the days after it. At the start of a day the
  // first read still to do (runtime ÷ your speed) is spread over the study days from that day to
  // your deadline; at its end, over the study days after it. Today's start figure is exactly
  // today's target (metrics().perDay). Pace = your average watching per study day so far.
  const spd = m.planSpeed, study = []; // every study day from the start, about 11 years ahead (as paceInfo)
  for (let d = st.start, g = 0; g < 4000; d = addDays(d, 1), g++) if (!isRest(d)) study.push(d);
  const left = d => { let n = 0; for (const x of study) if (x >= d && x <= st.target) n++; return n; };
  let watchedSoFar = before, cum = 0, sdays = 0, i0 = 0;
  for (const r of rows) {
    const R0 = Math.max(0, m.total - watchedSoFar), N0 = r.d <= st.target ? left(r.d) : 0;
    watchedSoFar += r.watched;
    const R1 = Math.max(0, m.total - watchedSoFar), N1 = addDays(r.d, 1) <= st.target ? left(addDays(r.d, 1)) : 0;
    r.left0 = R0; r.left1 = R1; r.days0 = N0; r.days1 = N1;
    // Once no study day is left before the deadline: everything left, at most 6h a study day
    // (the same rule as needsOn and today's target).
    r.need0 = N0 ? R0 / spd / N0 : Math.min(R0 / spd, OVER_CAP); r.need1 = N1 ? R1 / spd / N1 : Math.min(R1 / spd, OVER_CAP);
    if (!r.rest) sdays++;
    cum += r.watched;
    r.pace = sdays ? cum / spd / sdays : 0; // watching minutes per study day, average so far
    while (i0 < study.length && study[i0] <= r.d) i0++;
    if (R1 <= 0) r.finish = r.d;
    else if (r.pace > 0) { const k = Math.ceil(R1 / spd / r.pace - 1e-6); r.finish = study[i0 + k - 1] || null; }
    else r.finish = null;
  }
  const extra = Object.entries(byDay).filter(([d]) => d < st.start).flatMap(([, x]) => x.items);
  return { rows: rows.reverse(), before, extra, speed: m.planSpeed, behind: m.behind, perDay: m.perDay, target: st.target };
}

const wh = (mm, speed) => hrs(mm / speed); // runtime → hours of watching at your speed
// How a day's need was made: what's left over the study days left, or, past the deadline, the 6h cap.
const spread = (left, days, speed) => days ? `${hrs(left / speed)} over ${plural(days, 'study day')}` : `${hrs(left / speed)} left after the deadline, at most ${mins(OVER_CAP)} a day`;
function itemRow(it) {
  if (it.type === 'session') return `<li class="item past-it"><span class="rbadge" style="--h:200">${(KIND[it.s.kind] || 'Study').slice(0, 2)}</span>
    <div class="grow"><div class="t">${h(KIND[it.s.kind] || 'Study')}</div><div class="s num">${mins(it.s.m)}${it.s.t ? ` · ended ${new Date(it.s.t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : ''}</div></div>
    <button class="btn small-btn" data-act="pd-edit-s" data-id="${it.s.id}">Edit</button></li>`;
  return `<li class="item past-it"><span class="rbadge" style="--h:${it.k === 'fr' ? 160 : 260}">${it.k === 'fr' ? 'FW' : it.k.toUpperCase()}</span>
    <div class="grow"><div class="t">${h(it.v.title)}</div><div class="s num">${PLABEL[it.k]} · ${mins(it.real)}${it.k === 'fr' ? ` · ${mins(it.v.mins)} runtime` : ''}</div></div>
    <button class="btn small-btn" data-act="pd-edit-p" data-id="${it.v.id}" data-k="${it.k}">Edit</button></li>`;
}

/* ---------- self-analysis: everything since your start date ---------- */
// Every day from the start date to today goes through the same day ledger as the Day planner
// (sleep from Health or the check-in, duty shifts, study logged), so the totals here are exactly
// the sum of the days.
export function analysis() {
  const st = S.settings, t = today(), now = new Date(), days = [];
  for (let d = st.start, g = 0; d <= t && g < 1500; d = addDays(d, 1), g++) days.push(d);
  const A = { days: days.length, study: 0, sleep: 0, duty: 0, other: 0, unknown: 0, hours: 0, sleepDays: 0, studied: 0, rest: 0, restStudied: 0, missed: 0,
    kinds: { fr: 0, r1: 0, r2: 0, r3: 0, r4: 0 }, noSleep: [], night: 0, nightDays: 0, free: 0, freeDays: 0, focus: {}, frCount: 0, revCount: 0, best: null, planned: 0, plannedDone: 0, onPlan: 0, timed: 0, dow: Array.from({ length: 7 }, () => ({ n: 0, m: 0 })), weeks: {} };
  let run = 0, longest = 0;
  for (const d of days) {
    const L = ledger(d, now), rest = isRest(d);
    A.hours += L.upTo; A.duty += L.duty; A.study += L.study;
    if (L.sleepKnown) { A.sleep += L.sleep; A.other += L.other; A.sleepDays++; if (d < t) { A.night += L.night; A.nightDays++; A.free += L.other; A.freeDays++; } } else { A.unknown += L.upTo - L.duty - L.study; A.noSleep.push(d); }
    if (rest) { A.rest++; if (L.study) A.restStudied++; }
    if (L.study) { A.studied++; run++; longest = Math.max(longest, run); } else if (!rest && d < t) { A.missed++; run = 0; }
    if (!A.best || L.study > A.best.m) A.best = { d, m: L.study };
    const w = dow(d);
    if (!rest || L.study) { A.dow[w].n++; A.dow[w].m += L.study; }
    const wk = weekStart(d); A.weeks[wk] = (A.weeks[wk] || 0) + L.study;
    const pl = blocksOn(d).reduce((a, b) => a + b.mins, 0);
    if (pl) { const act = actual(d); A.planned += pl; A.plannedDone += L.study; A.onPlan += onPlan(d, act); A.timed += timedMins(act); }
  }
  for (const v of VIDS) for (const k of PASSES) { const x = prog(v.id)[k]; if (x && x.d >= st.start && x.d <= t) { A.kinds[k] += passMins(v, x); if (k === 'fr') A.frCount++; else A.revCount++; } }
  for (const x of S.sessions) if (x.d >= st.start && x.d <= t) A.focus[x.kind] = (A.focus[x.kind] || 0) + x.m;
  A.longest = longest; A.current = metrics().streak;
  return A;
}

// The reality check: where you stand, in your own numbers, and what it costs to keep going like this.
function realityCard(P, A) {
  const m = metrics(), st = S.settings, t = m.t, sp = P.speed;
  const asc = [...P.rows].reverse(), tr = asc[asc.length - 1], past = asc.filter(r => !r.today);
  if (!tr) return '';
  // Pace, finish and missed days come from paceInfo(), the one definition every screen uses.
  const PI = paceInfo(), pace = PI.perDay, fin = PI.finish, missed = PI.missed;
  const usedDays = past.filter(r => !r.rest && r.d <= st.target).length;
  const watchedNow = m.total - m.remaining, pct = m.total ? watchedNow / m.total : 0;
  const timePct = m.totalDays ? Math.min(1, usedDays / m.totalDays) : 0;
  const last = past[past.length - 1];
  const startNeed = asc[0].need0, nowNeed = m.perDay, ch = nowNeed - startNeed;
  const wk = past.filter(r => r.d >= addDays(t, -7)), wkW = wk.reduce((x, r) => x + r.watched / sp, 0), wkStudy = wk.filter(r => !r.rest).length;
  const N = m.daysLeft, R = m.frBase / sp, skipCost = N > 1 && !m.overdue ? R / (N - 1) - R / N : 0;
  const free = A.freeDays ? A.free / A.freeDays : 0;
  const late = fin && fin > st.target, never = !fin && pct < 1 && !(pace > 0), beyond = !fin && pace > 0 && pct < 1;
  const bad = never || beyond || late || ch > 0.5 || (PI.days && missed / PI.days > 0.25);
  const pc = pctWor;
  const ahead = exams().filter(e => e.date > t).map(e => {
    const proj = Math.min(m.total, m.total - m.frBase + pace * sp * studyDays(t, addDays(e.date, -1)));
    return `<li class="rck-ex"><span>${h(e.name || 'Exam')} <em>${fmtDay(e.date)}</em></span><span class="rck-exbar"><i style="width:${(proj / (m.total || 1) * 100).toFixed(1)}%"></i></span><b class="num ${proj < m.total ? 'bad-t' : 'good-t'}">${proj >= m.total ? 'done' : pc(proj / m.total)}</b></li>`;
  }).join('');
  const lines = [];
  if (PI.days) lines.push(`<li><b class="${missed ? 'bad-t' : 'good-t'}">${missed} of ${plural(PI.days, 'finished study day')}</b>: no new lecture watched.${wkStudy ? ` Last 7 finished days: <b class="${wkW < 0.5 ? 'bad-t' : ''}">${wkW < 0.5 ? 'nothing' : mins(wkW)}</b> watched${wkW >= 0.5 ? ` (${mins(wkW / wkStudy)} a study day)` : ''}.` : ''}</li>`);
  if (asc.length > 1) lines.push(`<li>Day 1 needed <b>${mins(startNeed)}</b> a study day. Today needs <b class="${ch > 0.5 ? 'bad-t' : ''}">${mins(nowNeed)}</b>${Math.abs(ch) >= 0.5 ? ` (${dm(ch)}${startNeed ? `, ${ch > 0 ? '+' : '−'}${Math.round(Math.abs(ch) / startNeed * 100)}%` : ''})` : ''}.${ch > 0.5 ? ' It keeps rising every day you fall short.' : ''}</li>`);
  if (last) lines.push(`<li>Your pace since ${fmtDay(st.start)}: <b>${mins(pace)}</b> of new lectures a finished study day. ${never ? `<b class="bad-t">At this pace the first read never finishes.</b>` : beyond ? `At this pace the first read ends <b class="bad-t">more than 10 years from now</b>, after every exam you've set.` : !fin ? '' : late ? `At this pace the first read ends <b class="bad-t">${fmtDayFar(fin, st.target)}</b>, ${plural(PI.late, 'study day')} after your deadline${(() => { const ex = exams().filter(e => e.date > t && e.date < fin); return ex.length ? ` and after ${ex.length > 1 ? `all ${ex.length} of your exams` : h(ex[0].name || 'your exam')}` : ''; })()}.` : `At this pace the first read ends <b class="good-t">${fmtDay(fin)}</b>, in time.`}</li>`);
  if (free > 0 && !isRest(t) && nowNeed > 0) lines.push(`<li>On an average finished day you had <b>${hrs(free)}</b> awake, off duty and not studying. Today's ${mins(nowNeed)} is <b>${Math.round(nowNeed / free * 100)}%</b> of that.</li>`);
  if (N > 1) lines.push(`<li>Skip another study day and every one left needs <b class="bad-t">+${skipCost < 1 ? '<1 min' : mins(skipCost)}</b>.</li>`);
  return `
  <section class="card rck ${bad ? 'rck-bad' : 'rck-good'}">
    <div class="rck-k">${bad ? 'Reality check' : 'On track'} · day ${A.days}</div>
    <div class="rck-big"><b class="num">${pc(pct)}</b> of WOR watched once</div>
    <div class="rck-sub">${usedDays ? `and <b class="num">${pc(timePct)}</b> of your study days to ${fmtDay(st.target)} are already gone (${usedDays} of ${m.totalDays})` : `your first study day is today`}</div>
    <div class="rck-meter"><div><span>Time used</span><span class="rck-track"><i class="rck-time" style="width:${(timePct * 100).toFixed(1)}%"></i></span></div><div><span>WOR done</span><span class="rck-track"><i class="rck-done" style="width:${(pct * 100).toFixed(1)}%"></i></span></div></div>
    <ul class="rck-list small">${lines.join('')}</ul>
    ${ahead ? `<div class="rck-exh small muted">WOR watched once by each exam if you keep this pace</div><ul class="rck-exl small">${ahead}</ul>` : ''}
  </section>`;
}

// What to do about it, right now.
function doNow() {
  const m = metrics(), t = m.t, tmr = addDays(t, 1);
  const nx = forecast(m).flatMap(d => d.items)[0]?.v;
  const left = Math.max(0, m.goal - m.doneToday), frac = m.goal ? Math.min(1, m.doneToday / m.goal) : 1;
  const head = isRest(t) ? `Rest day. Anything you watch today lowers every study day ahead.`
    : left < 0.5 ? `Today's ${mins(m.goal)} is done. Anything extra lowers tomorrow.`
    : m.doneToday > 0 ? `<b>${mins(left)}</b> left of today's ${mins(m.goal)}.`
    : `Today needs <b>${mins(m.goal)}</b> and nothing is done yet.`;
  return `
  ${sectionH('Do this now')}
  <section class="card rck-do">
    <p class="small" style="margin:0 0 8px">${head}</p>
    ${!isRest(t) && m.goal ? `<div class="bar-line" style="margin:0 0 10px"><i style="width:${(frac * 100).toFixed(1)}%"></i></div>` : ''}
    ${nx ? `<div class="rck-next"><div class="grow"><span class="small muted">Next lecture</span><div class="t">${h(nx.title)}</div><div class="s small muted num">${mins(nx.mins)} runtime · ${mins(nx.mins / m.planSpeed)} at ${m.planSpeed}×</div></div><button class="btn primary small-btn" data-act="mark" data-id="${nx.id}">Watched it</button></div>` : ''}
    <div class="rck-acts"><button class="btn small-btn" data-act="focus-open">▶ Focus timer</button><button class="btn small-btn" data-act="day" data-d="${t}">🗓 Plan today</button><button class="btn small-btn" data-act="plan-day" data-v="${tmr}">📋 Plan tomorrow</button><button class="btn small-btn" data-act="pd-add-w" data-d="${t}">+ Log a lecture</button></div>
  </section>`;
}

// The full record since day 1, kept below the fold.
function record(A) {
  const m = metrics(), st = S.settings;
  const avg = (x, n) => n ? mins(x / n) : '—';
  const fig = (cls, v, k) => `<span class="dv-f ${cls}"><i></i><b class="num">${v}</b> ${k}</span>`;
  const H = A.hours || 1, seg = (cls, x) => x > 0 ? `<i class="tl-${cls}" style="position:relative;display:inline-block;height:100%;width:${(x / H * 100).toFixed(2)}%"></i>` : '';
  const studyRows = [['First watch', A.kinds.fr, `${A.frCount} lecture${A.frCount === 1 ? '' : 's'}`], ...['r1', 'r2', 'r3', 'r4'].map(k => [k.toUpperCase(), A.kinds[k], '']),
    ...FOCUS_KINDS.map(([k, l]) => [l, A.focus[k] || 0, 'focus sessions'])].filter(x => x[1] > 0);
  const studyMax = Math.max(1, ...studyRows.map(x => x[1]));
  const dows = [1, 2, 3, 4, 5, 6, 0].map(i => ({ l: DOW_SHORT[i], v: A.dow[i].n ? A.dow[i].m / A.dow[i].n : 0, n: A.dow[i].n }));
  const dmax = Math.max(1, ...dows.map(x => x.v));
  const weeks = Object.entries(A.weeks).sort(([a], [b]) => a.localeCompare(b)).slice(-10);
  const wmax = Math.max(1, ...weeks.map(x => x[1]));
  return `
  ${more('past-time', `Every hour since ${fmtDay(st.start)}: sleep, duty, study`, `
  <section class="card an-hero">
    <div class="an-sub small muted num">${plural(A.days - A.rest, 'study day')} (today included) · ${plural(A.rest, 'rest day')} · sleep known for ${A.sleepDays} of ${A.days} days${A.sleepDays < A.days ? ` (missing: ${A.noSleep.map(fmtDay).join(', ')})` : ''}</div>
    <div class="tl an-bar">${seg('sleep', A.sleep)}${seg('duty', A.duty)}${seg('study', A.study)}${seg('other', A.other)}${A.unknown > 0 ? `<i class="tl-unknown" style="position:relative;display:inline-block;height:100%;width:${(A.unknown / H * 100).toFixed(2)}%"></i>` : ''}</div>
    <div class="dv-figs">${fig('sleep', hrs(A.sleep), 'slept')}${fig('duty', hrs(A.duty), 'duty')}${fig('study', hrs(A.study), 'studied')}${A.sleepDays ? fig('other', hrs(A.other), 'other') : ''}${A.unknown > 0 ? fig('unknown', hrs(A.unknown), 'sleep not known') : ''}</div>
    <div class="an-grid">
      <div><span>Sleep a night</span><b class="num">${avg(A.night, A.nightDays)}</b><em>as in Health, finished nights</em></div>
      <div><span>Study a day</span><b class="num">${avg(A.study, A.hours / 1440)}</b><em>over the ${(A.hours / 1440).toFixed(1)} days since day 1</em></div>
      <div><span>Study a study day</span><b class="num">${avg(A.study, A.days - A.rest)}</b></div>
      <div><span>Duty a day</span><b class="num">${avg(A.duty, A.hours / 1440)}</b></div>
      <div><span>Free a finished day</span><b class="num">${avg(A.free, A.freeDays)}</b><em>awake, off duty, not studying</em></div>
      <div><span>Total studied</span><b class="num">${hrs(A.study)}</b></div>
    </div>
  </section>`)}
  ${more('past-patterns', 'Streaks, weekdays and weeks', `
  <section class="card an-grid an-grid-card">
    <div><span>Days you studied</span><b class="num">${A.studied} / ${A.days}</b><em>any day, rest days too</em></div>
    <div><span>Study days missed</span><b class="num ${A.missed ? 'bad-t' : ''}">${A.missed} / ${A.days - A.rest - (isRest(today()) ? 0 : 1)}</b><em>finished study days; today isn't counted until it ends</em></div>
    <div><span>Current streak</span><b class="num">${A.current}</b></div>
    <div><span>Longest streak</span><b class="num">${A.longest}</b></div>
    <div><span>Best day</span><b class="num">${A.best?.m ? mins(A.best.m) : '—'}</b><em>${A.best?.m ? fmtDow(A.best.d) : ''}</em></div>
    <div><span>Behind schedule</span><b class="num ${m.behind > 60 ? 'bad-t' : ''}">${m.behind > 0 ? hrs(m.behind / m.planSpeed) : 'none'}</b></div>
  </section>
  ${sectionH('Where the study time went', hrs(A.study))}
  <section class="card">${studyRows.length ? studyRows.map(([l, v, s]) => `<div class="hbar wide"><span class="hl">${l}</span><span class="hb"><i style="width:${(v / studyMax) * 100}%;background:var(--accent)"></i></span><span class="hn num">${mins(v)}</span><span class="ha small muted">${s}</span></div>`).join('') : '<p class="small muted" style="margin:0">Nothing logged yet.</p>'}</section>
  ${sectionH('By weekday', 'average study')}
  <section class="card"><div class="an-dow">${dows.map(x => `<div><span class="an-col"><i style="height:${Math.max(3, (x.v / dmax) * 100)}%"></i></span><b class="num">${x.n ? mins(x.v).replace(' min', 'm') : '—'}</b><em>${x.l}</em></div>`).join('')}</div></section>
  ${sectionH('Week by week', 'hours studied')}
  <section class="card"><div class="an-dow">${weeks.map(([w, v]) => `<div><span class="an-col"><i style="height:${Math.max(3, (v / wmax) * 100)}%"></i></span><b class="num">${hrs(v)}</b><em>${fmtDay(w)}</em></div>`).join('')}</div></section>`)}`;
}

// "+3 min" style change in the daily need.
const dm = x => Math.abs(x) < 0.5 ? 'no change' : `${x > 0 ? '+' : '−'}${mins(Math.abs(x))}`;
const lateBy = (finish, target) => finish > target ? studyDays(addDays(target, 1), finish) : 0;
function finishLine(finish, target, pace) {
  if (!finish) return pace > 0 ? '<b class="bad-t">more than 10 years away</b>' : 'never at this pace (nothing watched)';
  if (finish <= target) return `done by <b>${fmtDay(finish)}</b>, on time`;
  return `done by <b>${fmtDayFar(finish, target)}</b>, <b class="bad-t">${plural(lateBy(finish, target), 'study day')} late</b>`;
}

// The workload story since day 1: the daily need over time (line) against what you watched (bars).
function workloadCard(P) {
  const asc = [...P.rows].reverse(), sp = P.speed, first = asc[0], tr = asc[asc.length - 1];
  if (!first) return '';
  const nowNeed = metrics().perDay, startNeed = first.need0, ch = nowNeed - startNeed;
  const studyPast = asc.filter(r => !r.today && !r.rest);
  const missed = studyPast.filter(r => !r.watched), short = studyPast.filter(r => r.watched < r.need0 - 0.5);
  const shortfall = studyPast.reduce((x, r) => x + Math.max(0, r.need0 - r.watched / sp), 0);
  // One more skipped study day today: the same work over one day fewer.
  // chart
  const W = 320, H = 120, n = asc.length, max = Math.max(1, ...asc.map(r => Math.max(r.need0, r.watched / sp))) * 1.1;
  const x = i => n === 1 ? W / 2 : 6 + (i * (W - 12)) / (n - 1), y = v => H - 16 - (v / max) * (H - 26), bw = Math.max(2, Math.min(14, (W - 12) / n - 2));
  const bars = asc.map((r, i) => r.watched ? `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${y(r.watched / sp).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - 16 - y(r.watched / sp)).toFixed(1)}" rx="2" class="wl-bar"/>` : `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${H - 18}" width="${bw.toFixed(1)}" height="2" class="${r.rest ? 'wl-rest' : 'wl-miss'}"/>`).join('');
  const line = asc.map((r, i) => `${x(i).toFixed(1)},${y(r.need0).toFixed(1)}`).join(' ');
  return `
  <section class="card wkl">
    <div class="wl-head"><div><span class="small muted">Needed a study day at the start</span><b class="num">${mins(startNeed)}</b><em>${fmtDay(first.d)}</em></div>
      <div class="wl-arrow">→</div>
      <div><span class="small muted">Needed a study day now</span><b class="num ${ch > 0.5 ? 'bad-t' : ch < -0.5 ? 'good-t' : ''}">${mins(nowNeed)}</b><em class="${ch > 0.5 ? 'bad-t' : ch < -0.5 ? 'good-t' : ''}">${dm(ch)}${startNeed && Math.abs(ch) >= 0.5 ? ` (${ch > 0 ? '+' : '−'}${Math.round(Math.abs(ch) / startNeed * 100)}%)` : ''}</em></div></div>
    <svg class="wl-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily need over time against what you watched">
      <line x1="0" x2="${W}" y1="${y(startNeed).toFixed(1)}" y2="${y(startNeed).toFixed(1)}" class="wl-base"/>
      ${bars}<polyline points="${line}" class="wl-line"/>
      ${n > 0 ? `<circle cx="${x(n - 1).toFixed(1)}" cy="${y(nowNeed).toFixed(1)}" r="3.5" class="wl-dot"/>` : ''}
      <text x="2" y="${H - 2}" class="wl-t">${fmtDay(first.d)}</text><text x="${W - 2}" y="${H - 2}" text-anchor="end" class="wl-t">today</text>
    </svg>
    <div class="wl-key small muted"><span><i class="k-line"></i>needed a day</span><span><i class="k-bar"></i>watched</span><span><i class="k-miss"></i>nothing watched</span><span><i class="k-base"></i>day-1 need</span></div>
    <ul class="wl-facts small">
      <li><b>${plural(missed.length, 'study day')}</b> with nothing watched${short.length > missed.length ? `, ${short.length - missed.length} more below the need` : ''}. Together they left <b>${hrs(shortfall)}</b> of watching for later, and that is why each day now needs ${ch > 0.5 ? `<b>${mins(ch)} more</b>` : 'what it does'}.</li>
    </ul>
    <p class="hint">"Needed a day" is what's left of the first read (at ${sp.toFixed(2).replace(/0$/, '')}×) spread over the study days left to your deadline. Today's figure is today's target. A short day's gap is spread over the days after it, so each row below shows exactly how much it moved the need.</p>
  </section>`;
}

export function view() {
  const P = pastDays(), A = analysis(), sp = P.speed, open = S.ui.pastOpen || {};
  const worst = P.rows.filter(r => !r.today && r.gap > 0).sort((a, b) => b.gap - a.gap).slice(0, 3);
  return {
    title: 'Past days',
    meta: 'Everything since you started',
    html: `${A.days ? realityCard(P, A) + doNow() : ''}
  ${sectionH('Your workload', 'how each day changed it')}
  ${workloadCard(P)}
  ${sectionH('Day by day', 'newest first')}
  <ul class="card flush list past-list">${P.rows.map(r => {
    const o = open[r.d] ?? r.today, ch = r.need1 - r.need0, w = r.watched / sp;
    const tone = r.today ? '' : ch > 0.5 ? 'bad-t' : ch < -0.5 ? 'good-t' : 'muted';
    const n = r.items.filter(x => x.type === 'pass' && x.k === 'fr').length;
    const name = r.today ? 'Today' : r.d === addDays(today(), -1) ? 'Yesterday' : fmtDow(r.d);
    const sub = r.rest ? `Rest day · watched ${mins(w)}` : `Watched ${mins(w)} of ${mins(r.need0)} needed`;
    const right = r.today ? `<span class="faint small">in progress</span><small>need ${mins(r.rest ? r.need1 : r.need0)}/day</small>`
      : r.rest && Math.abs(ch) < 0.5 ? `<span class="muted">±0</span><small>need ${mins(r.need1)}/day</small>`
      : `${Math.abs(ch) < 0.5 ? '±0' : `${ch > 0 ? '▲' : '▼'} ${mins(Math.abs(ch))}`}<small>need ${mins(r.need1)}/day</small>`;
    let story = '';
    if (r.today && !r.rest) story = `<p class="small">Today started needing <b>${mins(r.need0)}</b> of watching (${spread(r.left0, r.days0, sp)}). ${w ? `Watched so far: <b>${mins(w)}</b>.` : 'Nothing watched yet.'} ${r.days0 > 1 ? `If today ends here, every remaining day needs <b>${mins(r.need1)}</b> (${dm(ch)}).` : ''}</p>`;
    else if (r.rest) story = `<p class="small">A rest day isn't counted, so it didn't change the need (${mins(r.need1)} a study day).${w ? ` You watched ${mins(w)} anyway, which lowered it ${dm(ch).replace('−', '')}.` : ''}</p>`;
    else {
      const gap = r.need0 - w;
      story = `<div class="wl-steps small">
        <div><span>Needed at start</span><b class="num">${mins(r.need0)}</b><em>a day · ${spread(r.left0, r.days0, sp)}</em></div>
        <div><span>Watched</span><b class="num ${w + 0.5 < r.need0 ? 'bad-t' : 'good-t'}">${mins(w)}</b><em>${plural(n, 'lecture')}${r.real > r.watched / sp + 0.5 ? ` · ${mins(r.real)} studied in all` : ''}</em></div>
        <div><span>Needed after</span><b class="num ${tone}">${mins(r.need1)}</b><em>a day · ${spread(r.left1, r.days1, sp)}</em></div>
      </div>
      <p class="small">${Math.abs(gap) < 0.5 ? 'You watched exactly what the day needed, so the need stayed the same.'
        : !r.days1 ? `<b>${mins(Math.abs(gap))}</b> ${gap > 0 ? 'short' : 'more than needed'}. With the deadline gone, each study day asks for what's left, at most ${mins(OVER_CAP)}: now <b class="${gap > 0 ? 'bad-t' : 'good-t'}">${mins(r.need1)}</b>.`
        : gap > 0 ? `<b>${mins(gap)}</b> short. Spread over the ${plural(r.days1, 'study day')} left, that's <b class="bad-t">${dm(ch)}</b> on every one of them.`
        : `<b>${mins(-gap)}</b> more than needed. Spread over the ${plural(r.days1, 'study day')} left, that's <b class="good-t">${dm(ch)}</b> off every one of them.`}
        Behind your starting plan (${wh(P.rows.find(x => x.share > 0)?.share || 0, sp)} every study day) after this day: <b>${r.after > 0 ? wh(r.after, sp) : 'nothing'}</b>. Pace so far ${mins(r.pace)} a study day, first read ${finishLine(r.finish, P.target, r.pace)}.</p>`;
    }
    return `<li class="past-day${o ? ' open' : ''}">
      <button class="past-h" data-act="pd-toggle" data-d="${r.d}">
        <span class="grow"><span class="t">${name}${r.rest ? ' <span class="pill">rest</span>' : ''}</span>
          <span class="s num">${sub}</span></span>
        <span class="past-gap num ${tone}">${right}</span>
      </button>
      ${o ? `<div class="past-body">
        ${story}
        ${r.items.length ? `<ul class="list">${r.items.map(itemRow).join('')}</ul>` : `<p class="small muted" style="margin:4px 0 10px">Nothing logged ${r.rest ? 'on this rest day' : 'this day'}.</p>`}
        <div class="btns"><button class="btn small-btn" data-act="pd-add-w" data-d="${r.d}">+ Lecture watched</button><button class="btn small-btn" data-act="pd-add-s" data-d="${r.d}">+ Study time</button></div>
      </div>` : ''}
    </li>`;
  }).join('')}</ul>
  ${A.days ? record(A) : ''}
  ${more('past-backlog', 'Behind your starting plan', `
  <section class="card">
    <div class="stats" style="margin:0">
      <div class="stat ${P.behind > 0 ? 'bad' : 'good'}"><div class="v num">${P.behind > 0 ? wh(P.behind, sp) : `+${wh(-P.behind, sp)}`}</div><div class="k">${P.behind > 0 ? 'behind schedule' : 'ahead of schedule'}</div></div>
      <div class="stat"><div class="v num">${P.rows.filter(r => !r.today && r.share > 0 && r.watched < r.share * 0.5).length}</div><div class="k">days well short</div></div>
      <div class="stat"><div class="v num">${P.rows.filter(r => !r.today && r.share > 0 && r.watched >= r.share).length}</div><div class="k">days on or over</div></div>
    </div>
    <p class="hint">Your starting plan: all of WOR split equally over every study day from your start date (${fmtDay(S.settings.start)}) to your deadline (${fmtDay(S.settings.target)}), which is ${wh(P.rows.find(r => r.share > 0)?.share || 0, sp)} of watching each day. It never changes, so it shows how far behind you are overall. The "needed a day" figures above are different: they're worked out again every day from what's left. Each day's shortfall against it adds up to the number above${worst.length ? `; most came from ${worst.map(r => fmtDow(r.d)).join(', ')}` : ''}.</p>
  </section>`)}
  ${P.before ? `<p class="hint">${wh(P.before, sp)} watched before your start date (${fmtDay(S.settings.start)}) counts toward the total too.</p>` : ''}`,
  };
}

/* ---------- edit sheets ---------- */
let ed = null;
function passSheet() {
  const v = BY[ed.id], p = prog(v.id), x = p[ed.k], i = PASSES.indexOf(ed.k);
  const prev = i > 0 ? p[PASSES[i - 1]]?.d : null, next = PASSES.slice(i + 1).map(k => p[k]?.d).find(Boolean);
  const latest = !PASSES.slice(i + 1).some(k => p[k]);
  return `<h3>${h(v.title)}</h3><div class="sub">${PLABEL[ed.k]}</div>
    <div class="field"><label for="pd-date">Day</label><input id="pd-date" type="date" value="${x.d}" ${prev ? `min="${prev}"` : ''} max="${next && next < today() ? next : today()}"></div>
    <div class="field"><label for="pd-min">Time it took (minutes)</label><input id="pd-min" class="inp num" type="number" inputmode="numeric" min="1" value="${Math.round(passMins(v, x))}"></div>
    <button class="btn primary block" data-act="pd-save-p">Save</button>
    <button class="btn ghost danger block" data-act="pd-del-p" style="margin-top:8px"${latest ? '' : ' disabled'}>${latest ? `Remove this ${ed.k === 'fr' ? 'watch' : 'revision'}` : `Remove ${PASSES.slice(i + 1).filter(k => p[k]).map(k => PLABEL[k]).join(', ')} first`}</button>`;
}
function sessionSheet() {
  const s = ed.s;
  return `<h3>${ed.isNew ? 'Add study time' : 'Study time'}</h3><div class="sub">${fmtDow(s.d)}</div>
    <div class="field"><span class="lbl">What</span><div class="chips">${FOCUS_KINDS.map(([k, l]) => `<button class="chip" data-act="pd-kind" data-v="${k}" aria-pressed="${s.kind === k}">${l}</button>`).join('')}</div></div>
    <div class="field"><label for="pd-sd">Day</label><input id="pd-sd" type="date" value="${s.d}" max="${today()}"></div>
    <div class="field"><label for="pd-sm">Minutes</label><input id="pd-sm" class="inp num" type="number" inputmode="numeric" min="1" value="${s.m || ''}"></div>
    <button class="btn primary block" data-act="pd-save-s">${ed.isNew ? 'Add' : 'Save'}</button>
    ${ed.isNew ? '' : '<button class="btn ghost danger block" data-act="pd-del-s" style="margin-top:8px">Remove</button>'}`;
}
function watchSheet() {
  const opts = VIDS.filter(v => !prog(v.id).fr);
  const subj = [...new Set(opts.map(v => v.subject))];
  return `<h3>Add a lecture you watched</h3><div class="sub">${fmtDow(ed.d)}</div>
    <div class="field"><label for="pd-v">Lecture</label><select id="pd-v" class="inp">${subj.map(s => `<optgroup label="${h(s)}">${opts.filter(v => v.subject === s).map(v => `<option value="${v.id}">${h(v.title)} · ${mins(v.mins)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div class="field"><label for="pd-vm">Time it took (minutes, optional)</label><input id="pd-vm" class="inp num" type="number" inputmode="numeric" min="1" placeholder="runtime ÷ ${S.settings.speed}×"></div>
    <button class="btn primary block" data-act="pd-save-w">Add to ${fmtDay(ed.d)}</button>`;
}
const val = id => document.getElementById(id)?.value;

export const actions = {
  past: () => { closeSheet(); if (S.ui.tab !== 'past') S.ui.pastBack = S.ui.tab; S.ui.tab = 'past'; return 'enter'; },
  'pd-toggle': el => { const d = el.dataset.d, o = (S.ui.pastOpen ||= {}); o[d] = !(o[d] ?? d === today()); },
  'pd-edit-p': el => { ed = { id: el.dataset.id, k: el.dataset.k }; openSheet(passSheet); },
  'pd-save-p': () => {
    const x = S.progress[ed.id][ed.k], d = val('pd-date'), n = Math.round(+val('pd-min'));
    const el = document.getElementById('pd-date');
    if (!d || (el.min && d < el.min) || (el.max && d > el.max)) { toast(`Pick a day between ${fmtDay(el.min || d)} and ${fmtDay(el.max)}`); return; }
    if (!(n >= 1)) { toast('Enter the minutes it took'); return; }
    const was = { ...x };
    x.d = d; x.m = n; if (x.t && d !== was.d) delete x.t;
    save(); closeSheet(); toast('Saved. Every number has been updated.', () => { S.progress[ed.id][ed.k] = was; save(); });
  },
  'pd-del-p': () => {
    const p = S.progress[ed.id], was = p[ed.k], id = ed.id, k = ed.k;
    delete p[k]; if (!Object.keys(p).length) delete S.progress[id];
    save(); closeSheet(); toast(`${PLABEL[k]} removed`, () => { (S.progress[id] ||= {})[k] = was; save(); });
  },
  'pd-edit-s': el => { const s = S.sessions.find(x => x.id === el.dataset.id); ed = { s: { ...s } }; openSheet(sessionSheet); },
  'pd-add-s': el => { ed = { isNew: true, s: { id: uid(), d: el.dataset.d, m: 0, kind: 'anki' } }; openSheet(sessionSheet); },
  'pd-kind': el => { ed.s.kind = el.dataset.v; ed.s.d = val('pd-sd') || ed.s.d; ed.s.m = +val('pd-sm') || ed.s.m; },
  'pd-save-s': () => {
    const d = val('pd-sd'), n = Math.round(+val('pd-sm'));
    if (!d || d > today()) { toast('Pick a day up to today'); return; }
    if (!(n >= 1 && n <= 1440)) { toast('Enter the minutes (1–1440)'); return; }
    const s = { ...ed.s, d, m: n };
    if (ed.isNew) S.sessions.push(s); else S.sessions = S.sessions.map(x => x.id === s.id ? s : x);
    save(); closeSheet(); toast(ed.isNew ? `Added ${mins(n)} on ${fmtDay(d)}` : 'Saved');
  },
  'pd-del-s': () => {
    const s = S.sessions.find(x => x.id === ed.s.id);
    S.sessions = S.sessions.filter(x => x.id !== ed.s.id); save(); closeSheet();
    toast('Removed', () => { S.sessions.push(s); save(); });
  },
  'pd-add-w': el => { ed = { d: el.dataset.d }; openSheet(watchSheet); },
  'pd-save-w': () => {
    const id = val('pd-v'), n = Math.round(+val('pd-vm'));
    if (!id || !BY[id] || prog(id).fr) { toast('Pick a lecture'); return; }
    (S.progress[id] ||= {}).fr = { d: ed.d, s: S.settings.speed, ...(n >= 1 ? { m: n } : {}) };
    save(); closeSheet(); toast(`${BY[id].title} added to ${fmtDay(ed.d)}`, () => { delete S.progress[id].fr; if (!Object.keys(S.progress[id]).length) delete S.progress[id]; save(); });
  },
};
