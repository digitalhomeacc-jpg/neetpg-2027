// Duty attendance. Every planned shift gets one answer from you: on duty (the full shift, or the
// hours you were really there), on leave, or missed. Nothing is marked from your location; once a
// shift has started, Today asks until you answer.
// NMC's internship rules (CRMI Regulations 2021) allow 15 days of leave across the whole internship,
// with prior permission; every day beyond that extends the internship by a day, in that posting.
// Days away are counted against that limit (editable, in case your college's rule differs).
import { S, save, today, addDays, parse, fmtDow, fmtDay, h, plural, mins, shiftsOf, shiftMins, dutyHours } from '../core.js';
import { openSheet, closeSheet, toast } from '../ui.js';

const hhmm = s => +String(s).slice(0, 2) * 60 + +String(s).slice(3, 5);
const pad = m => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const ampm = m => { m = ((m % 1440) + 1440) % 1440; const H = Math.floor(m / 60), M = m % 60; return `${H % 12 || 12}${M ? `:${String(M).padStart(2, '0')}` : ''}${H < 12 ? 'a' : 'p'}`; };
export const planned = d => (dutyHours(S.duty?.[d]) || 0) > 0;
const shiftText = d => { const x = S.duty?.[d]; return typeof x === 'number' ? `${x}h` : shiftsOf(x).map(z => shiftMins(z) === 1440 ? `24h from ${ampm(hhmm(z.from))}` : `${ampm(hhmm(z.from))}–${ampm(hhmm(z.to))}`).join(', '); };
const startOf = d => { const z = shiftsOf(S.duty?.[d]); return z.length ? Math.min(...z.map(x => hhmm(x.from))) : null; };
const endOf = d => { const z = shiftsOf(S.duty?.[d]); return z.length ? Math.max(...z.map(x => hhmm(x.from) + shiftMins(x))) : null; };
const planMins = d => { const x = S.duty?.[d]; return typeof x === 'number' ? Math.round(x * 60) : shiftsOf(x).reduce((a, z) => a + shiftMins(z), 0); };
const LIMIT = () => Math.max(0, +S.settings.leaveLimit || 15);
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
export function summary(t = today()) {
  const from = internStart(), days = Object.keys(S.duty || {}).filter(d => d >= from && d <= t && planned(d)).sort();
  const past = days.filter(d => d < t || attendOf(d));
  const by = { in: [], leave: [], missed: [], open: [] };
  for (const d of past) { const a = attendOf(d); (a ? by[a.s] : by.open).push(d); }
  const away = by.leave.length + by.missed.length, limit = LIMIT();
  let streak = 0; for (const d of past.slice().reverse()) { const a = attendOf(d); if (a?.s === 'in') streak++; else if (a || d < t) break; }
  const month = t.slice(0, 7), mp = past.filter(d => d.startsWith(month)), ma = mp.filter(attendOf);
  return { from, past, by, away, limit, left: Math.max(0, limit - away), over: Math.max(0, away - limit), streak,
    month: { planned: mp.length, in: mp.filter(d => attendOf(d)?.s === 'in').length, done: ma.reduce((s, d) => s + dutyMinsOf(d), 0), plan: ma.reduce((s, d) => s + planMins(d), 0) } };
}
// Past planned days with no answer yet, newest first (last 21 days).
const openDays = (t = today()) => Object.keys(S.duty || {}).filter(d => d < t && d >= addDays(t, -21) && d >= internStart() && planned(d) && !attendOf(d)).sort().reverse();

function mark(d, s, extra = {}, quiet = false) {
  const was = S.attend?.[d];
  S.attend = S.attend || {};
  S.attend[d] = { s, at: Date.now(), src: 'tap', ...extra };
  save();
  if (quiet) return;
  const sm = summary(), [em, name] = STATES[s];
  toast(`${em} ${fmtDow(d)}: ${name}${s !== 'in' ? ` · ${sm.away} of ${sm.limit} days away` : sm.streak > 1 ? ` · ${sm.streak} in a row` : ''}`, () => { if (was) S.attend[d] = was; else delete S.attend[d]; save(); });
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
export function dutyCard() {
  const t = today(), n = new Date(), nm = n.getHours() * 60 + n.getMinutes(), open = openDays(t);
  const sm = summary(t), lim = `<span class="pill ${sm.over ? 'bad' : sm.left <= 3 ? 'warn' : ''}">${sm.away}/${sm.limit} days away</span>`;
  // A shift from yesterday or before with no answer: ask once, first.
  if (open.length) {
    const d = open[0];
    return `<section class="card att warn" data-act="att-open"><div class="att-h"><span class="att-e">🩺</span><span class="grow"><b>${d === addDays(t, -1) ? 'Yesterday' : fmtDow(d)}: were you on duty?</b><span class="s">${h(shiftText(d))}${open.length > 1 ? ` · ${plural(open.length, 'day')} not answered` : ''}</span></span></div>
      ${yesBtns(d, false)}</section>`;
  }
  if (!planned(t)) return '';
  const a = attendOf(t), st = startOf(t), en = endOf(t);
  if (a?.s === 'in') {
    const x = hoursOf(t);
    return `<section class="card att done good" data-act="att-open"><span class="att-e">✅</span><span class="grow"><b>On duty · ${h(hoursText(t) || shiftText(t))}</b><span class="s">${x ? `${mins(x.mins)} of ${mins(planMins(t))}` : 'Full shift'}${sm.streak > 1 ? ` · 🔥 ${sm.streak} duty days in a row` : ''}</span></span>
      <button class="chip" data-act="att-hours" data-d="${t}">${x ? 'Edit hours' : 'Set hours'}</button></section>`;
  }
  if (a) {
    const [em, name, cls] = STATES[a.s];
    return `<button class="card att done ${cls}" data-act="att-open"><span class="att-e">${em}</span><span class="grow"><b>${name} · duty ${h(shiftText(t))}</b><span class="s">${sm.away} of ${sm.limit} days away used${sm.over ? ` · internship +${sm.over} ${sm.over === 1 ? 'day' : 'days'}` : ` · ${sm.left} left`}</span></span></button>`;
  }
  const before = st != null && nm < st, over = en != null && nm >= en, late = st != null && !over && nm >= st + 15;
  const head = st == null ? `Duty today · ${h(shiftText(t))}. Were you on duty?` : before ? `Duty today ${h(shiftText(t))} · in ${mins(st - nm)}` : over ? `Duty ${h(shiftText(t))} is over. Were you on duty today?` : `Duty started at ${ampm(st)}${nm > st ? `, ${mins(nm - st)} ago` : ''}. Are you on duty?`;
  const sub = before ? `Once it starts I'll ask whether you went.` : sm.streak > 1 ? `🔥 ${sm.streak} in a row. Keep it going.` : `Every shift needs an answer, so the count stays true.`;
  return `<section class="card att ${late || over ? 'bad' : ''}" data-act="att-open"><div class="att-h"><span class="att-e">🩺</span><span class="grow"><b>${head}</b><span class="s">${sub}</span></span>${lim}</div>
    ${before ? `<div class="att-b one"><button class="btn" data-act="att-no" data-d="${t}">Not going?</button></div>` : yesBtns(t, !over && st != null)}</section>`;
}

/* ---------- the attendance sheet ---------- */
function grid(t) {
  const mon = addDays(t, -((parse(t).getDay() + 6) % 7)), from = addDays(mon, -63), cells = [];
  for (let i = 0; i < 70; i++) {
    const d = addDays(from, i), a = attendOf(d), p = planned(d);
    const c = d > t ? (p ? 'fut p' : 'fut') : a ? `${a.s}${hoursOf(d) ? ' part' : ''}` : p ? (d < t ? 'open' : 'p') : '';
    cells.push(`<i class="${c}${d === t ? ' t' : ''}" title="${fmtDow(d)}${p ? ` · ${shiftText(d)}` : ''}"></i>`);
  }
  return `<div class="att-g">${cells.join('')}</div><div class="att-l"><span><i class="in"></i>On duty</span><span><i class="in part"></i>Part</span><span><i class="leave"></i>Leave</span><span><i class="missed"></i>Missed</span><span><i class="open"></i>No answer</span><span><i class="p"></i>Planned</span></div>`;
}
let noFor = null, hoursFor = null, back = false;
function sheet() {
  const t = today(), sm = summary(t), recent = sm.past.slice(-14).reverse(), open = openDays(t);
  const why = {}; for (const d of sm.by.missed) { const w = S.attend[d]?.why; if (w) why[w] = (why[w] || 0) + 1; }
  const pct = sm.past.length ? Math.round(sm.by.in.length / sm.past.length * 100) : null;
  const bar = Math.min(1, sm.limit ? sm.away / sm.limit : 1);
  return `<h3>Duty attendance</h3><div class="sub">Since ${fmtDay(sm.from)} · ${plural(sm.past.length, 'planned day')}</div>
    <div class="att-lim ${sm.over ? 'bad' : sm.left <= 3 ? 'warn' : ''}"><div class="att-n"><b class="num">${sm.away}</b><span> of ${sm.limit} days away</span></div>
      <div class="att-bar"><i style="width:${(bar * 100).toFixed(1)}%"></i></div>
      <div class="small">${sm.over ? `<b>${plural(sm.over, 'day')} over.</b> Your internship extends by ${plural(sm.over, 'day')}, repeated in that posting.` : `${plural(sm.left, 'day')} left before your internship gets extended.`}</div></div>
    <div class="stats"><div class="stat ${pct >= 90 ? 'good' : pct != null && pct < 75 ? 'bad' : ''}"><div class="v num">${pct == null ? '–' : `${pct}%`}</div><div class="k">attended</div></div>
      <div class="stat ${sm.streak >= 5 ? 'good' : ''}"><div class="v num">${sm.streak}</div><div class="k">in a row</div></div>
      <div class="stat"><div class="v num">${sm.month.in}/${sm.month.planned}</div><div class="k">this month</div></div></div>
    ${sm.month.plan ? `<p class="small">This month: <b>${mins(sm.month.done)}</b> on duty of ${mins(sm.month.plan)} planned, by your answers.</p>` : ''}
    <div class="att-sec">Last 10 weeks</div>${grid(t)}
    ${open.length ? `<div class="att-sec">No answer yet</div><ul class="list">${open.map(d => row(d, true)).join('')}</ul>` : ''}
    ${recent.length ? `<div class="att-sec">Recent duty days</div><ul class="list">${recent.filter(d => !open.includes(d)).map(d => row(d)).join('')}</ul>` : '<p class="small muted">Plan duty on the Plan tab and each shift shows up here.</p>'}
    ${Object.keys(why).length ? `<div class="att-sec">Why you missed</div><p class="small">${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${h(WHY.find(w => w[0] === k)?.[1] || k)} <b>${n}</b>`).join(' · ')}</p>` : ''}
    <div class="att-sec">Your internship</div>
    <label class="field"><span class="lbl">Started on</span><input class="inp" type="date" data-chg="att-start" value="${h(S.settings.internStart || '')}"></label>
    <label class="field"><span class="lbl">Leave allowed (days, whole internship)</span><input class="inp num" type="number" min="0" max="60" inputmode="numeric" data-chg="att-limit" value="${sm.limit}"></label>
    <p class="small muted">NMC's internship rules (CRMI Regulations 2021): up to 15 days of leave across the whole internship, with prior permission, and not all of it in one short posting. Medical leave counts toward it. Each day beyond extends the internship by that many days, in that posting, and stipend may stop for the extra days. Check your college's own rules too.</p>`;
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
  const d = noFor, sm = summary(), next = sm.away + 1, t = today(), n = new Date(), early = d === t && n.getHours() * 60 + n.getMinutes() < (endOf(d) ?? 1440);
  return `<h3>Not on duty${d === t ? ' today' : ''}?</h3><div class="sub">${fmtDow(d)} · ${h(shiftText(d))}</div>
    <div class="att-lim ${next > sm.limit ? 'bad' : next >= sm.limit - 2 ? 'warn' : ''}"><div class="att-n"><b class="num">${next}</b><span> of ${sm.limit} days away</span></div>
      <div class="small">${next > sm.limit ? `This one goes past ${sm.limit}: one more day added to your internship.` : `${plural(sm.limit - next, 'day')} would be left. After that, every day away is a day added to your internship.`}</div></div>
    ${early ? '<button class="btn primary block" data-act="att-go" style="margin:6px 0 14px">I\'ll go. Leaving now</button>' : ''}
    <button class="btn block" data-act="att-leave" data-d="${d}" style="margin-bottom:14px">🏖️ Approved leave</button>
    <div class="lbl" style="margin-bottom:8px">Missed it? Why?</div>
    <div class="chips">${WHY.map(([k, l]) => `<button class="chip" data-act="att-why" data-v="${k}">${l}</button>`).join('')}</div>
    <p class="small muted" style="margin-top:12px">Leave and missed days both count toward ${sm.limit}. Leave is approved; a missed day is an absence.</p>`;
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
  'att-in': el => { mark(el.dataset.d, 'in'); if (inSheet()) openSheet(sheet); },
  'att-part': el => { const d = el.dataset.d; hoursFor = d; back = inSheet(); if (attendOf(d)?.s !== 'in') mark(d, 'in', {}, true); openSheet(hoursSheet); },
  'att-hours': el => { hoursFor = el.dataset.d; back = inSheet(); openSheet(hoursSheet); },
  'att-full': el => { const a = S.attend?.[el.dataset.d]; if (a) { delete a.from; delete a.to; save(); } openSheet(hoursSheet); },
  'att-done': () => { const d = hoursFor; hoursFor = null; const x = hoursOf(d); toast(`✅ ${fmtDow(d)}: on duty${x ? ` ${hoursText(d)}, ${mins(x.mins)}` : ', full shift'}`); reopen(); },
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
  if (k === 'att-limit') { const n = Math.round(+el.value); if (n >= 0 && n <= 60) { S.settings.leaveLimit = n; save(); } return 'sheet'; }
  if ((k === 'att-from' || k === 'att-to') && hoursFor && /^\d\d:\d\d$/.test(el.value)) {
    const root = el.closest('.sheet'), f = root.querySelector('[data-chg="att-from"]').value, t = root.querySelector('[data-chg="att-to"]').value;
    if (/^\d\d:\d\d$/.test(f) && /^\d\d:\d\d$/.test(t)) setHours(hoursFor, f, t);
    return 'sheet';
  }
  return null;
}
