// The week planner, at the top of the Plan tab. A week is 24 hours × its days, less the duty you
// enter, your probable sleep (your own average) and meals/travel/rest: what's left is your time to
// study, day by day, against what each day needs. Enter duty and pick or fill each day's lectures
// right here; a day's timeline is on its Day page. What a day needs is in video runtime + revision
// limits (as on Today); what it takes out of the free hours is the videos at your pace + revisions.
import { S, VIDS, BY, SUBJECTS, activeVid, prog, save, metrics, today, addDays, weekStart, dow, isRest, weekHours, sleepGuess, speedLabel, shiftsOf, shiftMins, h, mins, plural, fmtDow, fmtDay, subjDot } from '../core.js';
import { openSheet, closeSheet, toast, seg } from '../ui.js';
import { covered } from './planner.js';
import { dutyShort } from './duty.js';

// "Heavy" subjects have the most runtime; the rest are "light".
const runtime = s => VIDS.filter(v => v.subject === s).reduce((a, v) => a + v.mins, 0);
// Worked out when used, so a custom video list (or a newly added one) counts.
// Keyed on the runtimes themselves, so an edited runtime or a same-length swap of the video list counts.
let hv = null, hvK = null;
const heavy = () => { let k = VIDS.length; for (const v of VIDS) { k = (k * 31 + Math.round(v.mins * 10)) | 0; for (const c of String(v.subject)) k = (k * 31 + c.charCodeAt(0)) | 0; } if (hvK !== k) { hv = SUBJECTS.filter(s => runtime(s) >= 12 * 60); hvK = k; } return hv; };
const dname = d => fmtDow(d).split(' ').slice(0, 2).join(' ');
const andList = xs => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

// This week (from today) or next week. Sunday opens on next week; a choice you make lasts the day.
export function weekRange() {
  const t = today(), p = S.ui.wkPick, off = p?.d === t ? p.v : dow(t) === 0 ? 1 : 0, mon = addDays(weekStart(t), 7 * off);
  return { off, from: off ? mon : t, to: addDays(mon, 6) };
}
const sleepFrom = g => g.health === g.nights ? 'Apple Health' : g.health ? 'Apple Health and check-ins' : 'your check-ins';

export function weekPlanner() {
  const m = metrics(), t = m.t, R = weekRange(), W = weekHours(R.from, R.to), n = W.days.length, g = W.g;
  const essSet = Math.round((S.settings.essentials ?? 3) * 60);
  const nights = g.nights === 7 ? 'last 7 nights' : `${g.nights} of the last 7 nights recorded`;
  const live0 = W.days[0]?.live;
  const totalLbl = live0 ? (n > 1 ? `${mins(W.days[0].total)} left today + ${plural(n - 1, 'day')} × 24h` : 'left today') : `${plural(n, 'day')} × 24h`;
  const sleepNights = W.days.filter(x => x.sleep > 0).length;
  const sleepSub = live0 && !W.days[0].sleep ? (sleepNights ? ` · ${plural(sleepNights, 'night')} ahead` : ' · tonight counts on tomorrow') : '';
  const eq = [
    [mins(W.total), totalLbl],
    [`− ${W.duty ? mins(W.duty) : '0h'}`, `duty${live0 ? ' left' : ''}${W.missing.length ? ` <em class="warn-t">${W.missing.length === n ? 'none entered yet: tap + Duty on each day' : `none entered for ${andList(W.missing.map(dname))}: counted as off`}</em>` : ''}`],
    [`− ${mins(W.sleep)}`, `sleep · ${mins(g.mins)} a night${sleepSub} <em>${g.nights ? `your average, ${nights} · ${sleepFrom(g)}` : `no sleep recorded in the last 7 nights: 24h − your ${S.settings.awake ?? 16}h awake`}</em>`],
    [`− ${mins(W.ess)}`, `meals, travel, rest · ${mins(essSet)} a day <button class="linkish" data-act="pw-hours">Change</button>`],
  ];
  const lost = W.days.filter(x => x.lost > 0);
  // Fits = the time the days take (videos at your pace + revisions) against their free time, to the minute.
  const spare = W.free - W.time, short = W.days.filter(x => x.time > x.free);
  const need = !W.need ? `<p class="pw-need muted">${m.remaining > 0 ? 'Nothing new or due on these days.' : 'The first read is done, and no revision is due on these days.'}</p>`
    : `<p class="pw-need">Needs <b class="num">${mins(W.need)}</b>${W.rev && W.fresh ? ` (${mins(W.fresh)} new + ${mins(W.rev)} rev)` : W.rev ? ' rev' : ' new'}${W.fresh ? ` · <b class="num">${mins(W.time)}</b> at ${speedLabel(m)}` : ''}: ${spare >= 0
      ? `<b class="good-t">Fits${spare ? `, +${mins(spare)} spare` : ' exactly'}.</b>${short.length ? ` ${andList(short.map(x => dname(x.d)))} tight — Fill balances.` : ''}`
      : `<b class="bad-t">${mins(-spare)} short of free time.</b>`}</p>`;

  const rows = W.days.map(x => {
    const d = x.d, ids = (S.plan[d] || []).filter(activeVid), cov = covered(m, d, ids), rest = isRest(d), over = x.time > x.free;
    // A shift that runs past midnight counts on both days, so say where the morning's duty came from.
    const own = S.duty[d], night = shiftsOf(S.duty[addDays(d, -1)]).some(z => +z.from.slice(0, 2) * 60 + +z.from.slice(3, 5) + shiftMins(z) > 1440);
    const mine = typeof own === 'number' ? own > 0 : shiftsOf(own).length > 0;
    const work = x.duty ? `${mins(x.duty)} duty${x.live ? ' left' : ''}${night ? ` (${mine ? 'incl. ' : ''}${dname(addDays(d, -1))} night)` : ''}` : x.live && x.dutyFull ? 'duty done' : x.entered ? 'off duty' : '';
    const sub = [x.fresh ? `needs ${mins(x.fresh)} of video` : '', ids.length ? `${mins(cov)} planned` : x.fresh || rest ? 'nothing planned' : 'no new videos needed', x.rev ? `${mins(x.rev)} revisions` : ''].filter(Boolean).join(' · ');
    return `<li class="pw-day${over ? ' over' : ''}">
      <button class="pw-open" data-act="plan-day" data-v="${d}">
        <span class="pw-l"><b>${dname(d)}</b><em>${d === t ? 'Today' : d === addDays(t, 1) ? 'Tomorrow' : rest ? 'Rest day' : ''}</em></span>
        <span class="pw-m"><span class="pw-top"><b class="num">${x.free ? mins(x.free) : '0h'}</b> ${x.live ? 'free left' : 'free'}${work ? ` <span class="muted">· ${work}</span>` : ''}${over ? ` <b class="bad-t num">· ${mins(x.time - x.free)} short</b>` : ''}</span>
          <span class="pw-sub num">${sub.charAt(0).toUpperCase() + sub.slice(1)}${ids.length ? ` <span class="pw-subj" title="${h([...new Set(ids.map(id => BY[id].subject))].join(', '))}">${[...new Set(ids.map(id => BY[id].subject))].map(x => subjDot(x)).join('')}</span>` : ''}</span>
          ${x.fresh || ids.length ? `<span class="bar-line"><i style="width:${x.fresh ? Math.min(100, (cov / x.fresh) * 100) : 100}%"></i></span>` : ''}</span>
      </button>
      <button class="pw-duty${own == null ? ' none' : own === 0 ? ' off' : ''}" data-act="du-edit" data-d="${d}">${own == null ? '+ Duty' : h(dutyShort(own))}</button>
    </li>`;
  }).join('');
  const copyable = W.days.filter(x => S.duty[x.d] == null && S.duty[addDays(x.d, -7)] != null).length;
  const anyPlanned = W.days.some(x => x.d >= t && (S.plan[x.d] || []).length);
  return `<div class="pw-week">${seg('wk-week', [['0', 'This week'], ['1', 'Next week']], String(R.off))}</div>
  <section class="card pw">
    <div class="pw-range num">${fmtDay(R.from)} – ${fmtDay(R.to)}${R.off ? '' : R.from === weekStart(t) ? '' : ' · the days left'}</div>
    <div class="cap-grid">
      <div class="cap-cell"><span>Total</span><b class="num">${mins(W.total)}</b><em>${totalLbl}</em></div>
      <div class="cap-cell"><span>− Duty${live0 ? ' left' : ''}</span><b class="num">${W.duty ? mins(W.duty) : '0h'}</b><em${W.missing.length ? ' class="warn-t"' : ''}>${W.missing.length ? `${W.missing.length}d unmarked` : 'logged'}</em></div>
      <div class="cap-cell"><span>− Sleep</span><b class="num">${mins(W.sleep)}</b><em>${mins(g.mins)}/nt${sleepSub}</em></div>
      <div class="cap-cell"><span>− Rest <button class="linkish" data-act="pw-hours" aria-label="Edit essentials hours">✎</button></span><b class="num">${mins(W.ess)}</b><em>${mins(essSet)}/day</em></div>
    </div>
    <div class="pw-verdict">
      <span class="pw-free num">= ${mins(W.free)} free</span>
      <span class="small muted num">${n > 1 ? `${mins(W.free / n)}/day avg` : live0 ? 'left today' : 'that day'}</span>
    </div>
    ${lost.length ? `<p class="hint">${lost.map(x => `${dname(x.d)}: ${mins(x.duty)} duty leaves ${x.sleep + x.ess ? `${mins(x.sleep + x.ess)}` : '0m'} rest/sleep`).join('; ')}.</p>` : ''}
    ${need}
  </section>
  ${copyable ? `<button class="btn block pw-copy" data-act="wk-dutycopy">Same duty as last week (${plural(copyable, 'day')})</button>` : ''}
  <ul class="card flush list pw-days">${rows}</ul>
  <div class="pw-fill">
    ${seg('wk-mode', [['mix', 'Heavy + light'], ['order', 'Sheet order']], S.ui.weekMode || 'mix')}
    <div class="btns"><button class="btn primary" data-act="wk-fill">Fill empty days</button>${anyPlanned ? '<button class="btn" data-act="wk-clear">Clear</button>' : ''}</div>
    <p class="hint">Fills empty study days after revisions (${S.ui.weekMode === 'order' ? 'sheet order' : `heavy + light mix: ${heavy().slice(0, 3).join(', ')}…`}); busy-day overflow shifts to lighter days.</p>
  </div>`;
}

// Fill the empty study days in the range. Each gets its share of new videos (newNeedOn), as much as
// its free time after that day's revisions holds (a day with no duty entered counts as off duty);
// what a busy day can't hold is spread over the days with room. It all works in time out of the day
// (videos at your pace), since that's what has to fit. Returns the days filled and the video
// runtime that didn't fit anywhere.
function fill(R) {
  const m = metrics(), t = m.t, sp = m.planSpeed, W = weekHours(R.from, R.to), mode = S.ui.weekMode || 'mix';
  const open = W.days.filter(x => x.d >= t && !isRest(x.d) && !(S.plan[x.d] || []).length);
  const done = d => d === t ? m.frToday / sp : 0;
  const room = new Map(open.map(x => [x.d, Math.max(0, x.free - (x.live ? m.dueMins : x.rev))]));
  const tgt = new Map(); let spill = 0;
  for (const x of open) { const w = Math.max(0, x.fresh / sp - done(x.d)), r = room.get(x.d); tgt.set(x.d, Math.min(w, r)); spill += Math.max(0, w - r); }
  // Spread what didn't fit over the days with room, in proportion to the room each has left.
  const roomLeft = open.reduce((a, x) => a + room.get(x.d) - tgt.get(x.d), 0);
  if (spill >= 1 && roomLeft > 0) {
    const f = Math.min(1, spill / roomLeft);
    for (const x of open) tgt.set(x.d, tgt.get(x.d) + (room.get(x.d) - tgt.get(x.d)) * f);
    spill = Math.max(0, spill - roomLeft);
  }
  const taken = new Set(Object.values(S.plan).flat());
  const pool = VIDS.filter(v => !prog(v.id).fr && !taken.has(v.id));
  const take = pred => { const i = pool.findIndex(pred); return i < 0 ? null : pool.splice(i, 1)[0]; };
  let heavyS = null, lightS = null, n = 0;
  for (const x of open) {
    const d = x.d, target = tgt.get(d), cap = room.get(d);
    if (target < 10) continue;
    const ids = []; let real = 0;
    // A lecture goes in while the day stays within its share (a little over is fine) and its free time.
    const fits = (r, limit) => real + r <= (ids.length ? Math.min(limit, cap) : cap);
    if (mode === 'mix') {
      // About 60% of the day from the current heavy subject, the rest from the current light one.
      for (const [isHeavy, share] of [[true, 0.6], [false, 1]]) {
        let here = 0;
        while (real < target * share) {
          const cur = isHeavy ? heavyS : lightS;
          let v = cur && take(y => y.subject === cur);
          if (!v) { v = take(y => heavy().includes(y.subject) === isHeavy); if (v) { if (isHeavy) heavyS = v.subject; else lightS = v.subject; } }
          if (!v) break;
          const r = v.mins / sp;
          if (!fits(r, isHeavy ? target * share : here ? target * 1.15 : target * 1.4)) { pool.unshift(v); break; }
          ids.push(v.id); real += r; here++;
        }
      }
    } else {
      while (pool.length) { const r = pool[0].mins / sp; if (!fits(r, target * 1.15)) break; ids.push(pool.shift().id); real += r; if (real >= target) break; }
    }
    if (ids.length) { S.plan[d] = ids; n++; }
  }
  return { n, spill: spill * sp };
}

function hoursSheet() {
  const st = S.settings, g = sleepGuess(), ess = st.essentials ?? 3, awake = st.awake ?? 16;
  const chip = (act, v, cur) => `<button class="chip" data-act="${act}" data-v="${v}" aria-pressed="${v === cur}">${v}h</button>`;
  return `<h3>Hours that aren't free</h3><div class="sub">Every day loses these before what's left to study.</div>
    <div class="field"><span class="lbl">Meals, travel, rest · a day</span><div class="chips">${[1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6].map(v => chip('pw-ess', v, ess)).join('')}</div></div>
    <div class="field"><span class="lbl">Sleep</span>
      <p class="small" style="margin:0 0 10px">${g.nights ? `<b>${mins(g.mins)}</b> a night: your average over ${g.nights === 7 ? 'the last 7 nights' : `the ${g.nights} nights recorded of the last 7`}, from ${sleepFrom(g)}. It updates every morning.` : `No sleep recorded in the last 7 nights, so the planner counts 24h − ${awake}h awake = <b>${mins(g.mins)}</b> a night.`}</p>
      <span class="lbl">Hours awake, used while no sleep is recorded</span><div class="chips">${[14, 15, 16, 17, 18, 19].map(v => chip('pw-awake', v, awake)).join('')}</div>
      <p class="hint">Sleep comes from Apple Health (Settings → Apple Health) or from the morning check-in on Today.</p></div>
    <button class="btn primary block" data-act="close">Done</button>`;
}

export const actions = {
  'plan-week': el => { closeSheet(); if (el?.dataset?.v) S.ui.wkPick = { v: +el.dataset.v, d: today() }; S.ui.tab = 'plan'; return 'enter'; },
  'wk-week': el => { S.ui.wkPick = { v: +el.dataset.v, d: today() }; },
  'wk-mode': el => { S.ui.weekMode = el.dataset.v; },
  'wk-fill': () => {
    const was = JSON.parse(JSON.stringify(S.plan)), r = fill(weekRange()); save();
    const left = r.spill >= 0.5 ? `${mins(r.spill)} of new videos didn't fit the free time` : '';
    toast(r.n ? `Planned ${plural(r.n, 'day')}${left ? ` · ${left}` : ''}` : left ? `Nothing planned: ${left}` : 'No empty study day left to fill', r.n ? () => { S.plan = was; save(); } : null);
  },
  'wk-clear': () => {
    const was = JSON.parse(JSON.stringify(S.plan)), t = today(), R = weekRange();
    for (let d = R.from; d <= R.to; d = addDays(d, 1)) if (d >= t) delete S.plan[d];
    save(); toast('Lectures cleared from these days', () => { S.plan = was; save(); });
  },
  'wk-dutycopy': () => {
    const R = weekRange(), was = JSON.parse(JSON.stringify(S.duty)); let n = 0;
    for (let d = R.from; d <= R.to; d = addDays(d, 1)) { const src = S.duty[addDays(d, -7)]; if (S.duty[d] == null && src != null) { S.duty[d] = JSON.parse(JSON.stringify(src)); n++; } }
    save(); toast(`Last week's duty copied to ${plural(n, 'day')}`, () => { S.duty = was; save(); });
  },
  'pw-hours': () => openSheet(hoursSheet),
  'pw-ess': el => { S.settings.essentials = +el.dataset.v; save(); },
  'pw-awake': el => { S.settings.awake = +el.dataset.v; save(); },
};
