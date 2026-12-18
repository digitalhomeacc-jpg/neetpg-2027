// One screen per revision pass (R1–R8): every topic with its due or done date, time limit
// and the time it really took from your notes, plus totals. Times can be corrected right here.
import { S, VIDS, PASSES, REV, BLOCK_GAP, afterMode, blockMode, srcName, prog, passMins, passBudget, revInfo, save, today, addDays, dayDiff, dutyOn, h, mins, hrs, fmtDay, fmtDow, subjDot, DOW_SHORT, parse } from '../core.js';
import { openSheet, closeSheet, toast, haptic } from '../ui.js';
import { playSfx } from '../sfx.js';

// The limit the plan gives a pass on a day (30% less in the last six weeks before the exam).
const limitOf = (v, k, d = today()) => passBudget(v, k, d);
let edit = null; // { id, k }

// ---------- 7-day load, and moving revisions off heavy duty days ----------
const HEAVY = 720;   // 12h+ of duty: a heavy (or 24h) day
const MAXON = 6;     // more revisions than this on a heavy duty day is worth smoothing
// Revisions per day from today: overdue ones count on today. Ten days, so moves can look ahead.
function load(n = 10) {
  const t = today(), days = Array.from({ length: n }, (_, i) => { const d = addDays(t, i), du = dutyOn(d); return { d, items: [], duty: du.mins || 0 }; });
  const at = Object.fromEntries(days.map((x, i) => [x.d, i]));
  for (const v of VIDS) {
    const r = revInfo(v, t); if (!r?.k || !r.due) continue;
    const od = r.due < t, i = at[od ? t : r.due]; if (i == null) continue;
    days[i].items.push({ v, r, od });
  }
  return days;
}
function smoothPlan() {
  const days = load(10), t = today(), cnt = Object.fromEntries(days.map(x => [x.d, x.items.length]));
  const onDuty = d => (days.find(x => x.d === d)?.duty || 0) > 0, moves = [];
  for (const day of days.slice(0, 7)) {
    if (day.duty < HEAVY || cnt[day.d] <= MAXON) continue;
    // Later passes first (a day either way matters least for them), never overdue or mistake-pulled ones.
    const cands = day.items.filter(x => !x.od && !x.r.pulled).sort((a, b) => PASSES.indexOf(b.r.k) - PASSES.indexOf(a.r.k));
    for (const c of cands) {
      if (cnt[day.d] <= MAXON) break;
      let best = null;
      for (const o of [-1, 1, -2, 2]) {
        const d2 = addDays(day.d, o);
        if (d2 < t || (c.r.prev && d2 <= c.r.prev) || dayDiff(d2, S.settings.exam) < 3 || onDuty(d2) || !(d2 in cnt)) continue;
        if (cnt[d2] + 1 >= cnt[day.d]) continue; // only onto a lighter day
        if (!best || cnt[d2] < cnt[best]) best = d2;
      }
      if (!best) continue;
      moves.push({ id: c.v.id, k: c.r.k, from: c.r.shifted || c.r.due, at: day.d, to: best, v: c.v });
      cnt[day.d]--; cnt[best]++;
    }
  }
  return moves;
}
function forecast() {
  const days = load(7), max = Math.max(4, ...days.map(x => x.items.length)), revs = PASSES.slice(1);
  const col = k => `hsl(${172 - revs.indexOf(k) * 14} ${62 - revs.indexOf(k) * 3}% ${44 + revs.indexOf(k) * 4}%)`;
  const bars = days.map((x, i) => {
    const od = x.items.filter(y => y.od).length, by = revs.map(k => [k, x.items.filter(y => !y.od && y.r.k === k).length]).filter(([, n]) => n);
    const segs = `${od ? `<i class="od" style="flex:${od}" title="${od} overdue"></i>` : ''}${by.map(([k, n]) => `<i style="flex:${n};background:${col(k)}" title="${k.toUpperCase()} ${n}"></i>`).join('')}`;
    const dt = parse(x.d), hv = x.duty >= HEAVY;
    return `<div class="rf-col${hv ? ' heavy' : ''}"><b class="num">${x.items.length || ''}</b>
      <div class="rf-bar" style="height:${(x.items.length / max * 100).toFixed(1)}%">${segs}</div>
      <span class="rf-d">${i === 0 ? 'Today' : DOW_SHORT[dt.getDay()]}</span>
      ${x.duty ? `<span class="rf-duty${hv ? ' hv' : ''}" title="${mins(x.duty)} on duty">${hv ? (x.duty >= 1320 ? '24h' : mins(x.duty)) : 'Duty'}</span>` : '<span class="rf-duty none"></span>'}</div>`;
  }).join('');
  const used = revs.filter(k => days.some(x => x.items.some(y => !y.od && y.r.k === k)));
  const mv = smoothPlan(), hvDays = [...new Set(mv.map(m => m.at))];
  return `<section class="card rf">
    <div class="rf-h"><b>Next 7 days</b><span class="muted small">revisions due · duty days marked</span></div>
    <div class="rf-chart">${bars}</div>
    <div class="rf-key"><span><i class="od"></i>Overdue</span>${used.map(k => `<span><i style="background:${col(k)}"></i>${k.toUpperCase()}</span>`).join('')}<span><i class="hv"></i>12h+ duty</span></div>
    ${mv.length ? `<button class="btn primary block rf-go" data-act="rv-smooth">Smooth around duty · ${mv.length} to move off ${hvDays.map(d => fmtDow(d)).join(', ')}</button>` : ''}
  </section>`;
}
function smoothBody() {
  const mv = smoothPlan();
  if (!mv.length) return '<h3>Smooth around duty</h3><div class="sub">Nothing needs moving now.</div>';
  return `<h3>Smooth around duty</h3>
    <div class="sub">${mv.length} revision${mv.length > 1 ? 's' : ''} move a day or two onto lighter days off duty. Overdue ones and ones pulled forward by a mistake stay put.</div>
    <ul class="ins-list">${mv.map(m => `<li class="ins-row"><span>${subjDot(m.v.subject)}${h(m.v.title)} <span class="faint">${m.k.toUpperCase()}</span></span><span class="num">${fmtDow(m.at)} → <b>${fmtDow(m.to)}</b></span></li>`).join('')}</ul>
    <button class="btn primary block" data-act="rv-smooth-apply" style="margin-top:12px">Apply</button>`;
}

function rows(k) {
  const t = today();
  return VIDS.map(v => {
    const p = prog(v.id), x = p[k], lim = limitOf(v, k, x?.d);
    if (x) return { v, state: 'done', date: x.d, lim, took: Math.round(passMins(v, x)), x }; // whole minutes, as shown
    const r = revInfo(v, t);
    if (r?.k === k && r.waiting) return { v, state: 'waiting', date: null, lim: r.budget, took: null, afterFr: r.afterFr };
    if (r?.k === k) return { v, state: r.due < t ? 'overdue' : r.due === t ? 'today' : 'due', date: r.due, lim: r.budget, took: null, over: r.overdue };
    return { v, state: p.fr ? 'later' : 'unwatched', date: null, lim, took: null };
  });
}

export function view() {
  const revPasses = PASSES.slice(1);
  const k = revPasses.includes(S.ui.revTab) ? S.ui.revTab : 'r1';
  const all = rows(k);
  const show = S.ui.revShow || 'active';
  const list = all.filter(r => show === 'all' ? true : show === 'done' ? r.state === 'done' : ['overdue', 'today', 'due', 'waiting', 'done'].includes(r.state));
  const order = { overdue: 0, today: 1, due: 2, waiting: 3, done: 4, later: 5, unwatched: 6 };
  list.sort((a, b) => order[a.state] - order[b.state] || (a.date || '9').localeCompare(b.date || '9') || (a.state === 'done' ? (b.date || '').localeCompare(a.date || '') : 0));
  const done = all.filter(r => r.state === 'done');
  const totalLimit = all.reduce((a, r) => a + r.lim, 0);
  const doneLimit = done.reduce((a, r) => a + r.lim, 0);
  const taken = done.reduce((a, r) => a + r.took, 0);
  const pending = all.filter(r => ['overdue', 'today'].includes(r.state)); // due now: today's and overdue
  const over = done.filter(r => r.took > r.lim * 1.15).length;
  const counts = Object.fromEntries(revPasses.map(kk => [kk, VIDS.filter(v => prog(v.id)[kk]).length]));
  const stateTxt = r => r.state === 'done' ? `<span class="good-t">✓ ${fmtDow(r.date)}</span>`
    : r.state === 'overdue' ? `<span class="bad-t">${r.over}d overdue</span>`
    : r.state === 'today' ? '<b>Due today</b>' : r.state === 'due' ? `Planned ${fmtDay(r.date)}` : r.state === 'waiting' ? `<span class="faint">${r.afterFr ? 'After first read' : `When ${h(r.v.subject)} is ready`}</span>` : r.state === 'later' ? '<span class="faint">After the pass before</span>' : '<span class="faint">Not watched</span>';
  return {
    title: 'Revisions',
    meta: `${revPasses.map(kk => `${kk.toUpperCase()} ${counts[kk]}`).join(' · ')} of ${VIDS.length}`,
    html: `
  ${forecast()}
  <div class="seg rv-tabs">${revPasses.map(kk => `<button data-act="rv-tab" data-v="${kk}" aria-pressed="${kk === k}">${kk.toUpperCase()}</button>`).join('')}</div>
  <section class="card">
    <div class="stats" style="margin:0">
      <div class="stat"><div class="v num">${hrs(totalLimit)}</div><div class="k">total time limit (all ${VIDS.length})</div></div>
      <div class="stat ${taken > doneLimit * 1.15 ? 'warn' : 'good'}"><div class="v num">${hrs(taken)}</div><div class="k">total time taken (${done.length} done)</div></div>
      <div class="stat"><div class="v num">${hrs(pending.reduce((a, r) => a + r.lim, 0))}</div><div class="k">${pending.length} due now (today and overdue)</div></div>
    </div>
    <p class="hint">${k.toUpperCase()} is from your notes (not videos), budgeted at ${Math.round(REV[k].budget * 100)}% of each topic's runtime (30% less in the last six weeks). ${afterMode() ? `Scheduled after your ${h(srcName())} first read is done; on any day you choose to revise early (e.g. right after finishing a subject), tap <b>Log a revision</b> below.` : blockMode() ? `Revised by subject: a subject's ${k.toUpperCase()} opens ${BLOCK_GAP[k]} days after it finished ${k === 'r1' ? 'its first watch' : PASSES[PASSES.indexOf(k) - 1].toUpperCase()}.` : ''} ${done.length ? `Done ones used ${Math.round((taken / Math.max(1, doneLimit)) * 100)}% of their limits${over ? `, ${over} ran over` : ''}.` : ''} Tap a time to enter what it really took.</p>
    <button class="btn primary block" data-act="log-rev" style="margin-top:10px">✍️ Log a revision (subject or topic)</button>
  </section>
  <div class="chips" style="margin:6px 0">${[['active', 'Due & done'], ['done', 'Done only'], ['all', 'All topics']].map(([v, l]) => `<button class="chip" data-act="rv-show" data-v="${v}" aria-pressed="${show === v}">${l}</button>`).join('')}</div>
  ${list.length ? `<div class="card flush rtable">
    <div class="rt-row rt-head"><span>Topic</span><span>Date</span><span class="num">Limit</span><span class="num">Taken</span></div>
    ${list.map(r => `<div class="rt-row ${r.state}">
      <button class="rt-topic" data-act="open-video" data-id="${r.v.id}">${subjDot(r.v.subject)}<span>${h(r.v.title)}</span></button>
      <span class="rt-date">${stateTxt(r)}</span>
      <span class="num rt-lim">${mins(r.lim)}</span>
      ${r.state === 'done' ? `<button class="num rt-took${r.took > r.lim * 1.15 ? ' over' : ''}" data-act="rv-edit" data-id="${r.v.id}">${mins(r.took)}</button>`
        : ['overdue', 'today', 'due', 'waiting'].includes(r.state) ? `<button class="rt-go" data-act="revise" data-id="${r.v.id}">Start</button>` : '<span class="faint">—</span>'}
    </div>`).join('')}
    <div class="rt-row rt-foot"><span>Total (${list.length})</span><span></span><span class="num">${mins(list.reduce((a, r) => a + r.lim, 0))}</span><span class="num">${mins(list.reduce((a, r) => a + (r.took || 0), 0))}</span></div>
  </div>` : `<section class="card empty"><div class="ei">🧠</div><div class="e1">No ${k.toUpperCase()}s yet</div>${k === 'r1' ? (afterMode() ? `Revisions begin from your notes once ${h(srcName())} first read is done — or tap <b>Log a revision</b> above on any day you revise a finished subject.` : blockMode() ? `A subject's R1 opens ${BLOCK_GAP.r1} days after you've watched all its videos.` : `R1 falls due ${REV.r1.gap} days after you first watch a video.`) : `${k.toUpperCase()} comes after ${PASSES[PASSES.indexOf(k) - 1].toUpperCase()}.`}</section>`}`,
  };
}

function editBody() {
  const v = VIDS.find(x => x.id === edit.id), x = S.progress[v.id][edit.k], lim = limitOf(v, edit.k, x?.d);
  return `<h3>${h(v.title)}</h3><div class="sub">${edit.k.toUpperCase()} on ${fmtDow(x.d)} · limit ${mins(lim)}</div>
    <div class="field"><label for="rv-real">How long did it really take?</label>
      <div class="row"><input id="rv-real" class="inp num" type="number" inputmode="numeric" min="1" value="${edit.val ?? Math.round(passMins(v, x))}" style="max-width:120px"><span class="muted">minutes</span></div>
      <div class="chips" style="margin-top:10px">${[5, 10, 15, 30].map(d => `<button class="chip" data-act="rv-plus" data-v="${d}">+${d}</button>`).join('')}</div></div>
    <button class="btn primary block" data-act="rv-edit-save">Save</button>`;
}

export const actions = {
  'rv-smooth': () => { haptic('log'); openSheet(smoothBody); },
  'rv-smooth-apply': () => {
    const mv = smoothPlan(); if (!mv.length) { closeSheet(); return; }
    const snap = JSON.parse(JSON.stringify(S.revShift || {}));
    S.revShift ||= {};
    for (const [id, x] of Object.entries(S.revShift)) if (x.to < today()) delete S.revShift[id]; // lapsed moves
    for (const m of mv) S.revShift[m.id] = { k: m.k, from: m.from, to: m.to };
    save(); closeSheet(); playSfx('done'); haptic('done');
    toast(`Moved ${mv.length} revision${mv.length > 1 ? 's' : ''} off duty days`, () => { S.revShift = snap; save(); document.dispatchEvent(new Event('pg27:render')); });
  },
  'revisions': el => { S.ui.revBack = S.ui.tab === 'revisions' ? S.ui.revBack : S.ui.tab; S.ui.tab = 'revisions'; if (el?.dataset?.v) S.ui.revTab = el.dataset.v; closeSheet(); return 'enter'; },
  'rv-tab': el => { S.ui.revTab = el.dataset.v; },
  'rv-show': el => { S.ui.revShow = el.dataset.v; },
  'rv-edit': el => { const revPasses = PASSES.slice(1), k = revPasses.includes(S.ui.revTab) ? S.ui.revTab : 'r1'; edit = { id: el.dataset.id, k, val: null }; openSheet(editBody); },
  // Keep the number in state: every tap redraws the panel.
  'rv-plus': el => { const i = document.getElementById('rv-real'); edit.val = Math.max(1, (+i.value || 0) + +el.dataset.v); },
  'rv-edit-save': () => {
    const n = Math.round(+document.getElementById('rv-real').value);
    if (!(n >= 1)) { toast('Enter the minutes'); return; }
    const x = S.progress[edit.id][edit.k], was = x.m;
    x.m = n; save(); closeSheet();
    toast(`Saved ${mins(n)}`, () => { x.m = was; save(); });
  },
};
