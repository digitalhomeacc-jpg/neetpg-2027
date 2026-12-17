// Duty attendance. Every planned shift gets one answer from you: on duty (the full shift, or the
// hours you were really there), on leave, or missed. Nothing is marked from your location; once a
// shift has started, Today asks until you answer.
// NMC's internship rules (CRMI Regulations 2021) allow 15 days of permitted leave across the whole
// internship, counted as present (no extension). Leaves beyond that limit and any unapproved missed
// days extend the internship day-for-day, in that posting.
import { S, save, today, addDays, parse, fmtDow, fmtDay, h, plural, mins, shiftsOf, shiftMins, dutyHours } from '../core.js';
import { openSheet, closeSheet, toast, haptic } from '../ui.js';

const hhmm = s => +String(s).slice(0, 2) * 60 + +String(s).slice(3, 5);
const pad = m => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const ampm = m => { m = ((m % 1440) + 1440) % 1440; const H = Math.floor(m / 60), M = m % 60; return `${H % 12 || 12}${M ? `:${String(M).padStart(2, '0')}` : ''}${H < 12 ? 'a' : 'p'}`; };
export const planned = d => (dutyHours(S.duty?.[d]) || 0) > 0;
const shiftText = d => { const x = S.duty?.[d]; return typeof x === 'number' ? `${x}h` : shiftsOf(x).map(z => shiftMins(z) === 1440 ? `24h from ${ampm(hhmm(z.from))}` : `${ampm(hhmm(z.from))}–${ampm(hhmm(z.to))}`).join(', '); };
const startOf = d => { const z = shiftsOf(S.duty?.[d]); return z.length ? Math.min(...z.map(x => hhmm(x.from))) : null; };
const endOf = d => { const z = shiftsOf(S.duty?.[d]); return z.length ? Math.max(...z.map(x => hhmm(x.from) + shiftMins(x))) : null; };
const planMins = d => { const x = S.duty?.[d]; return typeof x === 'number' ? Math.round(x * 60) : shiftsOf(x).reduce((a, z) => a + shiftMins(z), 0); };
const LIMIT = () => { const v = S.settings.leaveLimit; return v === 0 || v === '0' ? 0 : Math.max(0, +v || 15); };
const STATES = { in: ['✅', 'On duty', 'good'], leave: ['🏖️', 'On leave', 'warn'], missed: ['❌', 'Missed', 'bad'] };
export const WHY = [['sick', 'Sick'], ['tired', 'Exhausted'], ['overslept', 'Overslept'], ['study', 'Studying'], ['personal', 'Personal'], ['other', 'Other']];

// Your answer for a day, or null while it's still open.
export const attendOf = d => (S.attend?.[d]?.s ? S.attend[d] : null);
export const absent = d => ['missed', 'leave'].includes(S.attend?.[d]?.s);
// The hours you were there, when you gave them; null means the full shift.
export function hoursOf(d) {
  const a = S.attend?.[d]; if (a?.s !== 'in' || !a.from || !a.to) return null;
  const f = hhmm(a.from), t = hhmm(a.to);
  return { from: a.from, to: a.to, a: f, mins: ((t - f + 1440) % 1440) || 1440 };
}
// Minutes on duty that day by your answer: 0 for leave or missed, null while unanswered.
export const dutyMinsOf = d => { const a = attendOf(d); return !a ? null : a.s !== 'in' ? 0 : hoursOf(d)?.mins ?? planMins(d); };
const hoursText = d => { const x = hoursOf(d); return x ? `${ampm(x.a)}–${ampm(hhmm(x.to))}` : null; };
// From the internship start (Settings), else the first planned duty.
export const internStart = () => S.settings.internStart || Object.keys(S.duty || {}).filter(planned).sort()[0] || today();
// Where the day-by-day count starts: "Tracking from" when you began with an opening balance,
// else the internship start. Days before it never ask for an answer.
export const trackFrom = () => [S.settings.attendFrom, internStart()].filter(Boolean).sort().pop();
// Opening balance before tracking began: allowed leaves (counted as present up to the leave limit)
// and unapproved missed days (extending the internship directly).
export const before = () => { const l = Math.max(0, Math.round(+S.settings.leave0 || 0)), m = Math.max(0, Math.round(+S.settings.missed0 || 0)); return { leave: l, missed: m, n: l + m, from: S.settings.attendFrom || null }; };
// The scheduled last day: what you set, else a year from the start.
export const internEnd = () => { if (S.settings.internEnd) return S.settings.internEnd; const st = S.settings.internStart; if (!st) return null; const [y, m, d] = st.split('-'); return addDays(`${+y + 1}-${m}-${d}`, -1); };
export function summary(t = today()) {
  const from = trackFrom(), days = Object.keys(S.duty || {}).filter(d => d >= from && d <= t && planned(d)).sort();
  const past = days.filter(d => d < t || attendOf(d));
  const by = { in: [], leave: [], missed: [], open: [] };
  for (const d of past) { const a = attendOf(d); (a ? by[a.s] : by.open).push(d); }
  const b0 = before(), limit = LIMIT();
  const leaves = by.leave.length + b0.leave, missed = by.missed.length + b0.missed, away = leaves + missed;
  const left = Math.max(0, limit - leaves), leaveOver = Math.max(0, leaves - limit), over = missed + leaveOver;
  // Leaves count as present only up to the limit (those before tracking began use it up first).
  const present = by.in.length + Math.min(by.leave.length, Math.max(0, limit - b0.leave));
  let streak = 0; for (const d of past.slice().reverse()) { const a = attendOf(d); if (a?.s === 'in') streak++; else if (a?.s === 'leave') continue; else if (a || d < t) break; }
  const month = t.slice(0, 7), mp = past.filter(d => d.startsWith(month)), ma = mp.filter(attendOf);
  const end0 = internEnd(), end = end0 ? addDays(end0, over) : null, by0 = S.settings.finishBy || null;
  return { from, past, by, leaves, missed, away, present, limit, left, leaveOver, over, streak, before: b0, end0, end, finishBy: by0, spare: end && by0 ? Math.round((parse(by0) - parse(end)) / 864e5) : null,
    month: { planned: mp.length, in: mp.filter(d => attendOf(d)?.s === 'in').length, present: mp.filter(d => ['in', 'leave'].includes(attendOf(d)?.s)).length, done: ma.reduce((s, d) => s + dutyMinsOf(d), 0), plan: ma.reduce((s, d) => s + planMins(d), 0) } };
}
// Past planned days with no answer yet, newest first (last 21 days).
const openDays = (t = today()) => Object.keys(S.duty || {}).filter(d => d < t && d >= addDays(t, -21) && d >= trackFrom() && planned(d) && !attendOf(d)).sort().reverse();

function mark(d, s, extra = {}, quiet = false) {
  const was = S.attend?.[d];
  S.attend = S.attend || {};
  S.attend[d] = { s, at: Date.now(), src: 'tap', ...extra };
  save();
  if (quiet) { haptic('log'); return; }
  const sm = summary(), [em, name] = STATES[s];
  const tail = s === 'leave'
    ? ` · ${sm.leaves} of ${sm.limit} allowed leaves${sm.leaveOver ? ` (+${sm.leaveOver} over)` : ''}`
    : s === 'missed'
      ? ` · internship +${plural(sm.over, 'day')}`
      : sm.streak > 1 ? ` · ${sm.streak} in a row` : '';
  toast(`${em} ${fmtDow(d)}: ${name}${tail}`, () => { if (was) S.attend[d] = was; else delete S.attend[d]; save(); });
}
// Set the hours you were there; the full shift's own times clear them (= full shift).
function setHours(d, from, to) {
  if (S.attend?.[d]?.s !== 'in') mark(d, 'in', {}, true);
  const a = S.attend[d], st = startOf(d), en = endOf(d);
  if (st != null && hhmm(from) === st && hhmm(to) === en % 1440) { delete a.from; delete a.to; }
  else { a.from = from; a.to = to; }
  save();
}

/* ---------- Today: the duty card ---------- */
const yesBtns = (d, live) => `<div class="att-b${live ? ' two' : ''}"><button class="btn primary" data-act="att-in" data-d="${d}">✅ ${live ? 'Yes, on duty' : 'Full shift'}</button>${live ? '' : `<button class="btn" data-act="att-part" data-d="${d}">Part of it</button>`}<button class="btn danger" data-act="att-no" data-d="${d}">No</button></div>`;
// An overnight shift from yesterday still on after midnight: leave it from Today too.
function nightCard(t, nm) {
  const y = addDays(t, -1), en = endOf(y), a = S.attend?.[y];
  if (en == null || en <= 1440 || nm >= en - 1440 || a?.s !== 'in' || a.to) return '';
  return `<section class="card att done good" data-act="att-open"><span class="att-e">🌙</span><span class="grow"><b>On duty since yesterday · ${h(shiftText(y))}</b><span class="s">Until ${ampm(en)}</span></span><button class="chip" data-act="att-off" data-d="${y}">🏠 Off duty now</button></section>`;
}
export function dutyCard() {
  const t0 = today(), n0 = new Date();
  return nightCard(t0, n0.getHours() * 60 + n0.getMinutes()) + dayCard();
}
function dayCard() {
  const t = today(), n = new Date(), nm = n.getHours() * 60 + n.getMinutes(), open = openDays(t);
  const sm = summary(t), endT = sm.end ? ` · 🎓 ends ${fmtDay(sm.end)}${sm.over ? ` (+${sm.over})` : ''}` : '', lim = `<span class="pill ${sm.over ? 'bad' : sm.left <= 3 ? 'warn' : ''}">${sm.leaves}/${sm.limit} leave${sm.missed ? ` · ${sm.missed} missed` : ''}</span>`;
  // A shift from yesterday or before with no answer: ask once, first.
  if (open.length) {
    const d = open[0];
    return `<section class="card att warn" data-act="att-open"><div class="att-h"><span class="att-e">🩺</span><span class="grow"><b>${d === addDays(t, -1) ? 'Yesterday' : fmtDow(d)}: were you on duty?</b><span class="s">${h(shiftText(d))}${open.length > 1 ? ` · ${plural(open.length, 'day')} not answered` : ''}</span></span></div>
      ${yesBtns(d, false)}</section>`;
  }
  if (!planned(t)) return '';
  const a = attendOf(t), st = startOf(t), en = endOf(t);
  if (a?.s === 'in') {
    const x = hoursOf(t), st = startOf(t), en = endOf(t);
    return `<section class="card att done good" data-act="att-open"><span class="att-e">✅</span><span class="grow"><b>On duty · ${h(hoursText(t) || shiftText(t))}</b><span class="s">${x ? `${mins(x.mins)} of ${mins(planMins(t))}` : 'Full shift'}${sm.streak > 1 ? ` · 🔥 ${sm.streak} duty days in a row` : ''}</span></span>
      ${st != null && en != null && nm >= st && nm < en && !(x && hhmm(x.to) <= nm) ? `<button class="chip" data-act="att-off" data-d="${t}">🏠 Off duty now</button>` : ''}<button class="chip" data-act="att-hours" data-d="${t}">${x ? 'Edit hours' : 'Set hours'}</button></section>`;
  }
  if (a) {
    const [em, name, cls] = STATES[a.s];
    const info = a.s === 'leave'
      ? `${sm.leaves} of ${sm.limit} allowed leaves used (counted as present)${sm.over ? ` · internship +${plural(sm.over, 'day')}` : ` · ${sm.left} left`}`
      : `${plural(sm.missed, 'missed day')}${sm.leaveOver ? ` + ${plural(sm.leaveOver, 'extra leave')}` : ''} · internship +${plural(sm.over, 'day')}`;
    return `<button class="card att done ${cls}" data-act="att-open"><span class="att-e">${em}</span><span class="grow"><b>${name} · duty ${h(shiftText(t))}</b><span class="s">${info}</span></span></button>`;
  }
  const before = st != null && nm < st, over = en != null && nm >= en, late = st != null && !over && nm >= st + 15;
  const head = st == null ? `Duty today · ${h(shiftText(t))}. Were you on duty?` : before ? `Duty today ${h(shiftText(t))} · in ${mins(st - nm)}` : over ? `Duty ${h(shiftText(t))} is over. Were you on duty today?` : `Duty started at ${ampm(st)}${nm > st ? `, ${mins(nm - st)} ago` : ''}. Are you on duty?`;
  const sub = (before ? `Once it starts I'll ask whether you went.` : sm.streak > 1 ? `🔥 ${sm.streak} in a row. Keep it going.` : `Every shift needs an answer, so the count stays true.`) + endT;
  return `<section class="card att ${late || over ? 'bad' : ''}" data-act="att-open"><div class="att-h"><span class="att-e">🩺</span><span class="grow"><b>${head}</b><span class="s">${sub}</span></span>${lim}</div>
    ${before ? `<div class="att-b one"><button class="btn" data-act="att-no" data-d="${t}">Not going?</button></div>` : yesBtns(t, !over && st != null)}</section>`;
}

/* ---------- the attendance sheet ---------- */
function grid(t) {
  const mon = addDays(t, -((parse(t).getDay() + 6) % 7)), from = addDays(mon, -63), cells = [];
  for (let i = 0; i < 70; i++) {
    const d = addDays(from, i), a = attendOf(d), p = planned(d), pre = d < trackFrom();
    const c = d > t ? (p ? 'fut p' : 'fut') : a ? `${a.s}${hoursOf(d) ? ' part' : ''}` : pre ? 'pre' : p ? (d < t ? 'open' : 'p') : '';
    cells.push(`<i class="${c}${d === t ? ' t' : ''}" title="${fmtDow(d)}${p ? ` · ${shiftText(d)}` : ''}"></i>`);
  }
  return `<div class="att-g">${cells.join('')}</div><div class="att-l"><span><i class="in"></i>On duty</span><span><i class="in part"></i>Part</span><span><i class="leave"></i>Leave</span><span><i class="missed"></i>Missed</span><span><i class="open"></i>No answer</span><span><i class="p"></i>Planned</span></div>`;
}
let noFor = null, hoursFor = null, back = false, partWas = null;
function sheet() {
  const t = today(), sm = summary(t), recent = sm.past.slice(-14).reverse(), open = openDays(t);
  const why = {}; for (const d of sm.by.missed) { const w = S.attend[d]?.why; if (w) why[w] = (why[w] || 0) + 1; }
  const pct = sm.past.length ? Math.round(sm.present / sm.past.length * 100) : null;
  const bar = Math.min(1, sm.limit ? sm.leaves / sm.limit : sm.leaves ? 1 : 0);
  const b0 = sm.before, fresh = !S.settings.attendFrom;
  const preParts = [b0.leave ? `${b0.leave} allowed leave` : '', b0.missed ? `${b0.missed} missed` : ''].filter(Boolean);
  const leaveLine = b0.leave
    ? `${b0.leave} before ${fmtDay(b0.from || sm.from)} + ${sm.by.leave.length} since (counted as present up to ${sm.limit}). `
    : sm.leaves ? `Counted as present up to ${sm.limit}. ` : '';
  const missBreak = b0.missed ? ` (${b0.missed} before + ${sm.by.missed.length} since)` : '';
  const extLine = sm.over
    ? sm.missed && sm.leaveOver
      ? `<b>+${plural(sm.over, 'day')} extension</b> (${plural(sm.missed, 'missed day')}${missBreak} + ${plural(sm.leaveOver, 'extra leave')} over ${sm.limit}).`
      : sm.missed
        ? `<b>+${plural(sm.over, 'day')} extension</b> from ${plural(sm.missed, 'missed day')}${missBreak}. ${plural(sm.left, 'allowed leave')} left.`
        : `<b>+${plural(sm.over, 'day')} extension</b> (${plural(sm.leaveOver, 'leave')} over ${sm.limit}).`
    : `${plural(sm.left, 'allowed leave')} left. No missed days.`;
  return `<h3>Duty attendance</h3><div class="sub">Since ${fmtDay(sm.from)} · ${plural(sm.past.length, 'planned day')}${preParts.length ? ` · before: ${preParts.join(', ')}` : ''}</div>
    ${fresh ? `<div class="att-fresh"><b>Leaves or missed days before today?</b><span class="small">Start the count from the 1st of this month and enter what came before as one number. Old days won't be asked about.</span><button class="btn primary block" data-act="att-fresh">Start from ${fmtDay(t.slice(0, 8) + '01')}</button><button class="link small" data-act="att-all">No, count every day since ${fmtDay(internStart())}</button></div>` : ''}
    <div class="att-lim ${sm.over ? 'bad' : sm.left <= 3 ? 'warn' : ''}"><div class="att-n"><b class="num">${sm.leaves}</b><span> of ${sm.limit} allowed leaves</span></div>
      <div class="att-bar"><i style="width:${(bar * 100).toFixed(1)}%"></i>${b0.leave && sm.limit ? `<i class="b0" style="width:${(Math.min(1, b0.leave / sm.limit) * 100).toFixed(1)}%"></i>` : ''}</div>
      <div class="small">${leaveLine}${extLine}</div>
      ${sm.end ? `<div class="att-end ${sm.spare != null && sm.spare < 0 ? 'bad' : sm.over ? 'warn' : 'good'}">🎓 Internship ends <b>${fmtDay(sm.end)}</b>${sm.over ? ` <span class="small">(was ${fmtDay(sm.end0)})</span>` : ''}${sm.spare != null ? `<span class="small">${sm.spare >= 0 ? `${plural(sm.spare, 'day')} to spare before ${fmtDay(sm.finishBy)}` : `<b>${plural(-sm.spare, 'day')} past ${fmtDay(sm.finishBy)}</b>`}</span>` : ''}</div>` : ''}</div>
    <div class="stats"><div class="stat ${pct >= 90 ? 'good' : pct != null && pct < 75 ? 'bad' : ''}"><div class="v num">${pct == null ? '–' : `${pct}%`}</div><div class="k">attended</div></div>
      <div class="stat ${sm.streak >= 5 ? 'good' : ''}"><div class="v num">${sm.streak}</div><div class="k">in a row</div></div>
      <div class="stat ${sm.month.planned ? (sm.month.present / sm.month.planned >= 0.9 ? 'good' : sm.month.present / sm.month.planned < 0.75 ? 'bad' : '') : ''}"><div class="v num">${sm.month.planned ? `${Math.round(sm.month.present / sm.month.planned * 100)}%` : '–'}</div><div class="k">this month · ${sm.month.present}/${sm.month.planned}</div></div></div>
    ${sm.month.plan ? `<p class="small">This month: <b>${mins(sm.month.done)}</b> on duty of ${mins(sm.month.plan)} planned, by your answers.</p>` : ''}
    <div class="att-sec">Last 10 weeks</div>${grid(t)}
    ${open.length ? `<div class="att-sec">No answer yet</div><ul class="list">${open.map(d => row(d, true)).join('')}</ul>` : ''}
    ${recent.length ? `<div class="att-sec">Recent duty days</div><ul class="list">${recent.filter(d => !open.includes(d)).map(d => row(d)).join('')}</ul>` : '<p class="small muted">Plan duty on the Plan tab and each shift shows up here.</p>'}
    ${Object.keys(why).length ? `<div class="att-sec">Why you missed</div><p class="small">${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${h(WHY.find(w => w[0] === k)?.[1] || k)} <b>${n}</b>`).join(' · ')}</p>` : ''}
    <div class="att-sec">Before you started tracking</div>
    <label class="field"><span class="lbl">Tracking from</span><input class="inp" type="date" data-chg="att-track" value="${h(S.settings.attendFrom || '')}"></label>
    <div class="att-hrs"><label class="field"><span class="lbl">Leave before that</span><input class="inp num" type="number" min="0" max="120" inputmode="numeric" data-chg="att-leave0" value="${b0.leave || ''}" placeholder="0"></label><label class="field"><span class="lbl">Missed before that</span><input class="inp num" type="number" min="0" max="120" inputmode="numeric" data-chg="att-missed0" value="${b0.missed || ''}" placeholder="0"></label></div>
    <p class="small muted">Your opening balance before the tracking date. Leaves before that count as present (using your ${sm.limit}-day allowed leave quota); missed days before that extend your internship directly.</p>
    <div class="att-sec">Your internship</div>
    <label class="field"><span class="lbl">Started on</span><input class="inp" type="date" data-chg="att-start" value="${h(S.settings.internStart || '')}"></label>
    <label class="field"><span class="lbl">Ends on (as scheduled)</span><input class="inp" type="date" data-chg="att-end" value="${h(S.settings.internEnd || internEnd() || '')}"></label>
    <label class="field"><span class="lbl">Must finish by (e.g. the NEET PG cut-off, optional)</span><input class="inp" type="date" data-chg="att-by" value="${h(S.settings.finishBy || '')}"></label>
    <label class="field"><span class="lbl">Leave allowed (days, whole internship)</span><input class="inp num" type="number" min="0" max="60" inputmode="numeric" data-chg="att-limit" value="${sm.limit}"></label>
    <p class="small muted">NMC's internship rules (CRMI Regulations 2021): up to 15 days of permitted leave across the whole internship count as present (with prior permission, not all in one short posting; medical leave counts toward it). Leaves beyond ${sm.limit} and any unapproved missed days extend the internship day-for-day in that posting, and stipend may stop for extra days. Check your college's own rules too.</p>`;
}
function row(d, ask = false) {
  const a = attendOf(d), st = a ? STATES[a.s] : null, hx = hoursText(d);
  const sub = `${h(shiftText(d))}${a?.s === 'in' ? ` · ${hx ? `on duty ${hx}` : 'full shift'}` : a?.why ? ` · ${h(WHY.find(w => w[0] === a.why)?.[1] || '')}` : ''}`;
  const left = a?.s === 'in' && !ask ? `<button class="grow att-rb" data-act="att-hours" data-d="${d}"><span class="t">${fmtDow(d)}</span><span class="s">${sub} ›</span></button>` : `<span class="grow"><span class="t">${fmtDow(d)}</span><span class="s">${sub}</span></span>`;
  return `<li class="item att-r">${left}
    ${ask || !a ? `<span class="att-mini"><button class="chip" data-act="att-in" data-d="${d}" aria-label="On duty, full shift">✅</button><button class="chip" data-act="att-leave" data-d="${d}" aria-label="Leave">🏖️</button><button class="chip" data-act="att-missed" data-d="${d}" aria-label="Missed">❌</button></span>`
      : `<button class="pill ${st[2]}" data-act="att-cycle" data-d="${d}">${st[0]} ${st[1]}</button>`}</li>`;
}
// Not on duty: see what it costs first, then leave or missed (and why).
function noSheet() {
  const d = noFor, sm = summary(), cur = attendOf(d)?.s;
  const nextLeave = cur === 'leave' ? sm.leaves : sm.leaves + 1, nextLeaveOver = nextLeave > sm.limit;
  const t = today(), n = new Date(), early = d === t && n.getHours() * 60 + n.getMinutes() < (endOf(d) ?? 1440);
  return `<h3>Not on duty${d === t ? ' today' : ''}?</h3><div class="sub">${fmtDow(d)} · ${h(shiftText(d))}</div>
    <div class="att-lim ${nextLeaveOver ? 'bad' : sm.limit - nextLeave <= 2 ? 'warn' : ''}"><div class="att-n"><b class="num">${nextLeave}</b><span> of ${sm.limit} allowed leaves</span></div>
      <div class="small">${nextLeaveOver ? `An approved leave here goes past ${sm.limit} (+1 day added to your internship). Marking it missed also adds +1 day.` : `Approved leave counts as present (${plural(sm.limit - nextLeave, 'allowed leave')} would be left, no extension). Marking it missed adds +1 day directly to your internship.`}</div></div>
    ${early ? '<button class="btn primary block" data-act="att-go" style="margin:6px 0 14px">I\'ll go. Leaving now</button>' : ''}
    <button class="btn block" data-act="att-leave" data-d="${d}" style="margin-bottom:14px">🏖️ Approved leave</button>
    <div class="lbl" style="margin-bottom:8px">Missed it? Why?</div>
    <div class="chips">${WHY.map(([k, l]) => `<button class="chip" data-act="att-why" data-v="${k}">${l}</button>`).join('')}</div>
    <p class="small muted" style="margin-top:12px">Approved leave counts as present up to ${sm.limit} days. Unapproved missed days always extend your internship directly.</p>`;
}
// Yes, but not the whole shift: the hours you were there.
function hoursSheet() {
  const d = hoursFor, x = hoursOf(d), st = startOf(d), en = endOf(d), pm = planMins(d);
  const f = x?.from || pad(st ?? 540), to = x?.to || pad(en ?? (st ?? 540) + pm);
  const got = x ? x.mins : pm, frac = pm ? Math.min(1, got / pm) : 1;
  return `<h3>On duty ${d === today() ? 'today' : fmtDow(d)}</h3><div class="sub">Planned ${h(shiftText(d))}</div>
    <div class="chips" style="margin:4px 0 12px"><button class="chip ${x ? '' : 'on'}" data-act="att-full" data-d="${d}">${x ? 'Back to full shift' : '✓ Full shift'}</button></div>
    <div class="att-hrs"><label class="field"><span class="lbl">From</span><input class="inp" type="time" data-chg="att-from" value="${f}"></label><label class="field"><span class="lbl">To</span><input class="inp" type="time" data-chg="att-to" value="${to}"></label></div>
    <div class="att-lim ${frac < .5 ? 'warn' : ''}"><div class="att-n"><b class="num">${mins(got)}</b><span> of ${mins(pm)} on duty</span></div><div class="att-bar"><i style="width:${(frac * 100).toFixed(1)}%"></i></div>
      <div class="small">${x ? 'Change the times, or tap Full shift.' : 'The whole shift. Set the times if you came late or left early.'}</div></div>
    <button class="btn primary block" data-act="att-done" style="margin-top:12px">Done</button>`;
}
const reopen = () => (back ? openSheet(sheet) : closeSheet());
const inSheet = () => !!document.querySelector('#sheet-root .sheet');
export const actions = {
  'att-open': () => openSheet(sheet),
  'att-all': () => { const was = S.settings.attendFrom; S.settings.attendFrom = internStart(); save(); openSheet(sheet); toast(`Counting every day since ${fmtDay(internStart())}`, () => { S.settings.attendFrom = was; save(); if (inSheet()) openSheet(sheet); }); },
  'att-fresh': () => { const was = S.settings.attendFrom; S.settings.attendFrom = today().slice(0, 8) + '01'; save(); openSheet(sheet); setTimeout(() => document.querySelector('[data-chg="att-missed0"]')?.focus(), 400); toast('Counting from the 1st. Enter leaves and missed days before that below.', () => { S.settings.attendFrom = was; save(); if (inSheet()) openSheet(sheet); }); },
  'att-in': el => { mark(el.dataset.d, 'in'); if (inSheet()) openSheet(sheet); },
  'att-part': el => { const d = el.dataset.d; hoursFor = d; back = inSheet(); partWas = { d, a: S.attend?.[d] ? JSON.parse(JSON.stringify(S.attend[d])) : null }; if (attendOf(d)?.s !== 'in') mark(d, 'in', {}, true); openSheet(hoursSheet); },
  // Left early (or the work ran out) while marked present: on duty from the shift's start (or the
  // time you set) until now, and the rest of the shift counts as free time again.
  'att-off': el => {
    const d = el.dataset.d || today(), st = startOf(d), n = new Date(), nm = n.getHours() * 60 + n.getMinutes() + (d < today() ? 1440 : 0); // yesterday's overnight shift: past midnight
    if (st == null || nm <= st) { toast('The shift hasn\'t started yet'); return; }
    const was = S.attend?.[d] ? JSON.parse(JSON.stringify(S.attend[d])) : null;
    if (attendOf(d)?.s !== 'in') mark(d, 'in', {}, true);
    const A = S.attend[d]; A.from = A.from || pad(st); A.to = pad(nm); save();
    const x = hoursOf(d), freed = Math.max(0, planMins(d) - x.mins);
    toast(`🏠 Off duty at ${ampm(nm)} · ${mins(x.mins)} on duty${freed ? ` · ${mins(freed)} of the shift is yours again` : ''}`, () => { if (was) S.attend[d] = was; else delete S.attend[d]; save(); });
  },
  'att-hours': el => { const d = el.dataset.d; hoursFor = d; back = inSheet(); partWas = { d, a: S.attend?.[d] ? JSON.parse(JSON.stringify(S.attend[d])) : null }; openSheet(hoursSheet); },
  'att-full': el => { const a = S.attend?.[el.dataset.d]; if (a) { delete a.from; delete a.to; save(); } haptic('log'); openSheet(hoursSheet); },
  'att-done': () => {
    const d = hoursFor; hoursFor = null; const x = hoursOf(d), w = partWas && partWas.d === d ? partWas : null; partWas = null;
    // Undo puts the day back to how it was before "Part of it" (or before the hours were edited).
    toast(`✅ ${fmtDow(d)}: on duty${x ? ` ${hoursText(d)}, ${mins(x.mins)}` : ', full shift'}`, w ? () => { if (w.a) S.attend[d] = w.a; else delete S.attend[d]; save(); } : undefined); reopen();
  },
  'att-leave': el => { const d = el.dataset.d, was = noFor; noFor = null; mark(d, 'leave'); if (was) reopen(); else if (inSheet()) openSheet(sheet); },
  'att-no': el => { noFor = el.dataset.d; back = inSheet(); openSheet(noSheet); },
  'att-missed': el => { noFor = el.dataset.d; back = inSheet(); openSheet(noSheet); },
  'att-why': el => { const d = noFor; noFor = null; mark(d, 'missed', { why: el.dataset.v }); reopen(); },
  'att-go': () => { noFor = null; closeSheet(); toast('Go. Tell me when you\'re there.'); },
  'att-cycle': el => { const d = el.dataset.d, a = attendOf(d), order = ['in', 'leave', 'missed'], nx = order[(order.indexOf(a?.s) + 1) % 3]; mark(d, nx); },
};
export function onChange(e) {
  const el = e.target, k = el?.dataset?.chg;
  if (k === 'att-start') { if (el.value) S.settings.internStart = el.value; else delete S.settings.internStart; save(); return 'sheet'; }
  if (k === 'att-track') { if (el.value) S.settings.attendFrom = el.value; else delete S.settings.attendFrom; save(); return 'sheet'; }
  if (k === 'att-leave0' || k === 'att-missed0') { const n = Math.round(+el.value || 0); if (n >= 0 && n <= 365) { S.settings[k === 'att-leave0' ? 'leave0' : 'missed0'] = n; if (!S.settings.attendFrom && n) S.settings.attendFrom = today().slice(0, 8) + '01'; save(); } return 'sheet'; }
  if (k === 'att-end') { if (el.value) S.settings.internEnd = el.value; else delete S.settings.internEnd; save(); return 'sheet'; }
  if (k === 'att-by') { if (el.value) S.settings.finishBy = el.value; else delete S.settings.finishBy; save(); return 'sheet'; }
  if (k === 'att-limit') { const n = Math.round(+el.value); if (n >= 0 && n <= 60) { S.settings.leaveLimit = n; save(); } return 'sheet'; }
  if ((k === 'att-from' || k === 'att-to') && hoursFor && /^\d\d:\d\d$/.test(el.value)) {
    const root = el.closest('.sheet'), f = root.querySelector('[data-chg="att-from"]').value, t = root.querySelector('[data-chg="att-to"]').value;
    if (/^\d\d:\d\d$/.test(f) && /^\d\d:\d\d$/.test(t)) setHours(hoursFor, f, t);
    return 'sheet';
  }
  return null;
}
