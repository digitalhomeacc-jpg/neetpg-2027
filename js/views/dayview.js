// A day's page: one day at a time on a 24-hour timeline, for any past, present or future day.
// Two lanes: what you planned (study blocks you schedule) and what happened (every lecture,
// revision, Study now and Focus session at its real time, a running timer live). Sleep from
// Apple Health and duty shifts are drawn behind both. The summary compares plan with reality,
// including how much of your study happened at the times you planned it.
import { S, VIDS, BY, PASSES, PLABEL, FOCUS_KINDS, SUBJECTS, revisionsDue, prog, passMins, dutyOn, dayHours, dayNeed, needAtStart, speedLabel, addDays, today, iso, save, uid, h, mins, fmtDow, fmtDayLong, metrics, forecast, sp, dutyNetOn } from '../core.js';
import { sectionH, openSheet, closeSheet, toast, seg } from '../ui.js';
import { ledger, bar } from './duty.js';
import { attendOf, absent, hoursOf } from './attend.js';
import { moveDays } from '../sync.js';
import { dpMoves } from '../bridge.js';

const PX = 1.1;                       // pixels per minute on the timeline
const KIND = Object.fromEntries([['lectures', 'New lectures'], ['revision', 'Revision'], ...FOCUS_KINDS]);
const toMin = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const clock = m => { const hh = Math.floor(m / 60) % 24, mm = m % 60; return `${hh % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''}${hh < 12 ? 'a' : 'p'}`; };
// Minutes from day d's midnight (past 1440 for a session counted on d that ended after midnight); null when far off.
const minOf = (t, d) => { const x = new Date(t), d0 = new Date(`${d}T00:00`), m = Math.round((x - d0) / 6e4); return Number.isFinite(m) && m > -720 && m < 2160 ? m : null; };
// A timed entry kept to the day's own 24 hours (the part before or after midnight is cut), or untimed.
const place = (timed, untimed, it, a, b) => { const x = Math.max(0, a), y = Math.min(1440, b); if (y > x) timed.push({ ...it, a: x, b: y }); else untimed.push(it); };
export const blocksOn = d => (S.blocks?.[d] || []).slice().sort((a, b) => toMin(a.from) - toMin(b.from));
// What a block is, in words: its kind (and subject), and what's in it.
export const blockTitle = b => `${KIND[b.kind] || 'Study'}${b.subj ? ` · ${b.subj}` : ''}`;
export const blockWhat = b => [...(b.ids || []).filter(id => BY[id]).slice(0, 3).map(id => BY[id].title), ...(b.revs || []).map(revOf).filter(Boolean).slice(0, 3).map(x => `${PLABEL[x.k] || x.k} ${x.v.title}`), b.note].filter(Boolean).join(' · ').slice(0, 140);
// A revision picked for a block: "<video>:<pass>".
const revOf = r => { const [id, k] = String(r).split(':'); return BY[id] && k ? { v: BY[id], id, k, done: !!prog(id)[k] } : null; };

/* ---------- DayPulse's day, in this Flow ---------- */
// What DayPulse's Flow has (routines, brush, shower, gym, dinner, anything at a time), sent with its
// synced row. A tick or "ordered" made here shows at once and goes back through the digest
// (S.dpTicks); it wins until DayPulse has taken it in (x.pt).
const readJ = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export function dpFlow(d) {
  const L = (readJ('pg27.dpflow') || []).filter(x => x?.d === d && x.k), T = S.dpTicks || [];
  return L.map(x => {
    const mine = T.filter(y => y.d === d && y.k === x.k).sort((a, b) => a.at - b.at), last = mine.filter(y => y.f !== 'ord').pop(), ord = mine.find(y => y.f === 'ord');
    return { ...x, done: last && last.at > (+x.pt || 0) ? last.f === 'done' : !!x.done, od: +x.od || (ord ? ord.at : 0) };
  });
}
function dpTick(d, k, f) {
  const old = addDays(today(), -3); S.dpTicks = [...(S.dpTicks || []).filter(x => x.d >= old), { d, k, f, at: Date.now() }].slice(-200); save();
}
// Busy minutes from DayPulse's timed tasks (so study blocks are planned around dinner and the gym).
const dpSegs = d => dpFlow(d).filter(x => x.at).map(x => [toMin(x.at), toMin(x.at) + Math.max(10, +x.m || 30)]);

// What happened on day d, with clock times where they were saved.
export function actual(d) {
  const timed = [], untimed = [];
  for (const v of VIDS) for (const k of PASSES) {
    const x = prog(v.id)[k]; if (x?.d !== d) continue;
    const m = passMins(v, x), e = x.t ? minOf(x.t, d) : null;
    const it = { label: v.title, sub: PLABEL[k], m, k, id: v.id, kind: k === 'fr' ? 'lectures' : 'revision' };
    if (e != null) place(timed, untimed, it, Math.round(e - m), e); else untimed.push(it);
  }
  for (const s of S.sessions) {
    if (s.d !== d) continue;
    const e = s.t ? minOf(s.t, d) : null, it = { label: KIND[s.kind] || 'Study', sub: 'Focus', m: s.m, sid: s.id, kind: s.kind };
    if (e != null) place(timed, untimed, it, Math.round(e - s.m), e); else untimed.push(it);
  }
  // A timer running right now shows live.
  const now = new Date();
  if (d === iso(now)) {
    const n = now.getHours() * 60 + now.getMinutes();
    if (S.watch?.phase === 'run' && S.watch.first) { const a = minOf(new Date(S.watch.first).toISOString(), d); if (a != null) timed.push({ a: Math.max(0, a), b: Math.max(Math.max(0, a) + 1, n), label: BY[S.watch.id]?.title || 'Lecture', sub: 'Watching now', live: true, kind: 'lectures' }); }
    // Focus: only the minutes it has run (a paused one doesn't keep growing to now).
    if (S.focus?.startedAt && !S.focus.ask) {
      const f = S.focus, e = Math.round(((+f.elapsed || 0) + (f.running ? (Date.now() - f.startedAt) / 1000 : 0)) / 60), sa = minOf(new Date(f.startedAt).toISOString(), d);
      if (sa != null && e > 0) { const b = f.running ? n : Math.min(n, Math.max(0, sa) + e), a = Math.max(0, b - e); timed.push({ a, b: Math.max(a + 1, b), label: KIND[f.kind] || 'Focus', sub: f.running ? 'Focus now' : 'Focus · paused', live: true, kind: f.kind }); }
    }
  }
  return { timed: timed.sort((x, y) => x.a - y.a), untimed };
}

// The minutes of the day with timed study (overlapping entries count once).
const didMap = act => { const did = new Uint8Array(1440); for (const x of act.timed) for (let i = Math.max(0, Math.round(x.a)); i < Math.min(1440, Math.round(x.b)); i++) did[i] = 1; return did; };
export const timedMins = act => didMap(act).reduce((a, x) => a + x, 0);
// Minutes of real study that fell inside planned blocks.
export function onPlan(d, act) {
  const plan = new Uint8Array(1440);
  for (const b of blocksOn(d)) for (let i = toMin(b.from); i < Math.min(1440, toMin(b.from) + b.mins); i++) plan[i] = 1;
  const did = didMap(act);
  let n = 0; for (let i = 0; i < 1440; i++) if (plan[i] && did[i]) n++;
  return n;
}

function dayStrip(d) {
  const t = today(), start = addDays(d, -3);
  return `<div class="dv-strip"><button class="dv-arrow" data-act="dv-go" data-d="${addDays(d, -1)}" aria-label="Previous day">‹</button>${Array.from({ length: 7 }, (_, i) => addDays(start, i)).map(x => {
    const p = blocksOn(x).reduce((a, b) => a + b.mins, 0);
    return `<button class="dv-d${x === d ? ' on' : ''}${x === t ? ' today' : ''}" data-act="dv-go" data-d="${x}"><span>${fmtDow(x).split(' ')[0].slice(0, 2)}</span><b class="num">${+x.slice(8)}</b><i>${p ? '•' : ''}</i></button>`;
  }).join('')}<button class="dv-arrow" data-act="dv-go" data-d="${addDays(d, 1)}" aria-label="Next day">›</button></div>`;
}

// Apply DayPulse per-item moves/inbox flags (dpMoves) to PG27's planned study blocks so "Your day" matches DayPulse Flow 1-to-1.
function applyDpMoves(d, blocks) {
  const moves = dpMoves(d), keys = Object.keys(moves);
  if (!keys.length) return { blocks, moved: [] };
  const spd = metrics().planSpeed || S.settings.speed || 1;
  const emitted = new Set(), moved = [], outBlocks = [];
  const pushMoved = (k, mv) => {
    if (!mv || mv.ib || !mv.at || !/^\d{1,2}:\d{2}/.test(mv.at) || emitted.has(k)) return;
    if (k.startsWith('new:')) {
      const id = k.slice(4), v = BY[id]; if (!v) return;
      emitted.add(k);
      moved.push({ k, id, kind: 'lectures', title: v.title, sub: v.subj || '', at: toMin(mv.at), len: Math.max(10, Math.round((v.mins || 30) / spd)), done: !!prog(id).fr, g: mv.g || null, act: `data-act="study-now" data-id="${id}"` });
    } else if (k.startsWith('rev:')) {
      const [, id, pass] = k.split(':'), v = BY[id]; if (!v) return;
      emitted.add(k);
      moved.push({ k, id, pass, kind: 'revision', title: `${PLABEL[pass] || pass} · ${v.title}`, sub: v.subj || '', at: toMin(mv.at), len: Math.max(10, Math.round(passMins(v, { k: pass }) || 20)), done: !!prog(id)[pass], g: mv.g || null, act: `data-act="revise" data-id="${id}"` });
    }
  };
  const hasNewMoves = keys.some(k => k.startsWith('new:'));
  for (const b of blocks) {
    if (b.kind === 'lectures') {
      const ids = b.ids || [];
      for (const id of ids) if (moves[`new:${id}`]) pushMoved(`new:${id}`, moves[`new:${id}`]);
      const kept = ids.filter(id => !moves[`new:${id}`]);
      if (ids.length && kept.length < ids.length) {
        if (kept.length) outBlocks.push({ ...b, ids: kept, mins: Math.max(15, Math.round(kept.reduce((s, id) => s + ((BY[id]?.mins || 30) / spd), 0))) });
      } else if (!ids.length && hasNewMoves) {
        // Generic cumulative lectures wrapper suppressed when individual lectures were moved/inboxed in DayPulse.
      } else outBlocks.push(b);
    } else if (b.kind === 'revision' && b.revs?.length) {
      for (const r of b.revs) if (moves[`rev:${r}`]) pushMoved(`rev:${r}`, moves[`rev:${r}`]);
      const kept = b.revs.filter(r => !moves[`rev:${r}`]);
      if (kept.length) outBlocks.push({ ...b, revs: kept });
    } else outBlocks.push(b);
  }
  for (const [k, mv] of Object.entries(moves)) pushMoved(k, mv);
  return { blocks: outBlocks, moved };
}

function timeline(d) {
  const L = ledger(d), act = actual(d), hl = S.health[d] || {}, du = dutyNetOn(d), t = today();
  const y = m => (m * PX).toFixed(1), H = (b, a) => Math.max(14, (b - a) * PX).toFixed(1);
  const bands = [
    ...(hl.slp || []).map(([a, b]) => `<div class="dv-band sleep" style="top:${y(a)}px;height:${H(b, a)}px"><span>Sleep ${mins(b - a)}</span></div>`),
    ...du.segs.map(([a, b]) => `<div class="dv-band duty" style="top:${y(a)}px;height:${H(b, a)}px"><span>Duty ${clock(a)}–${clock(b % 1440)}</span></div>`),
  ].join('');
  const { blocks: tlBlocks, moved: tlMoved } = applyDpMoves(d, blocksOn(d));
  const planned = [
    ...tlBlocks.map(b => { const a = toMin(b.from), e = Math.min(1440, a + b.mins);
      return `<button class="dv-blk plan k-${b.kind}" data-act="dv-edit" data-id="${b.id}" style="top:${y(a)}px;height:${H(e, a)}px"><b>${b.alarm != null ? '⏰ ' : ''}${h(KIND[b.kind] || 'Study')}</b><span>${clock(a)}–${clock(e)}${b.ids?.length ? ` · ${b.ids.length} lecture${b.ids.length > 1 ? 's' : ''}` : ''}${b.note ? ` · ${h(b.note)}` : ''}</span></button>`; }),
    ...tlMoved.map(mv => { const a = mv.at, e = Math.min(1440, a + mv.len);
      return `<button class="dv-blk plan k-${mv.kind}" ${mv.act} style="top:${y(a)}px;height:${H(e, a)}px"><b>${h(mv.title)}</b><span>${clock(a)}–${clock(e)}${mv.sub ? ` · ${h(mv.sub)}` : ''} · DayPulse</span></button>`; }),
  ].join('');
  const done = act.timed.map(x => `<button class="dv-blk done k-${x.kind}${x.live ? ' live' : ''}" ${x.live ? '' : x.sid ? `data-act="pd-edit-s" data-id="${x.sid}"` : `data-act="pd-edit-p" data-id="${x.id}" data-k="${x.k}"`} style="top:${y(x.a)}px;height:${H(x.b, x.a)}px"><b>${h(x.label)}</b><span>${x.sub} · ${clock(x.a)}–${clock(x.b)}</span></button>`).join('');
  const nowLine = d === t ? (() => { const n = new Date(); const m = n.getHours() * 60 + n.getMinutes(); return `<div class="dv-now" id="dv-now" style="top:${y(m)}px"><span>${clock(m)}</span></div>`; })() : '';
  const hours = Array.from({ length: 25 }, (_, i) => `<div class="dv-hr" style="top:${y(i * 60)}px"><span>${i === 24 ? '' : clock(i * 60)}</span></div>`).join('');
  return { L, act, html: `<div class="dv-lanes"><span>Planned</span><span>Done</span></div>
    <div class="dv-tl" style="height:${y(1440)}px">${hours}<div class="dv-slots">${Array.from({ length: 24 }, (_, i) => `<button class="dv-slot" data-act="dv-new" data-at="${i * 60}" style="top:${y(i * 60)}px" aria-label="Plan ${clock(i * 60)}"></button>`).join('')}</div>${bands}<div class="dv-lane l">${planned}</div><div class="dv-lane r">${done}</div>${nowLine}</div>` };
}

// The day at a glance: a 24-hour bar of where the hours went, the figures in one line, and plan
// against reality. Future days show duty, free time and what's planned.
function summary(d, L, act, x) {
  const t = today(), fig = (cls, v, k) => `<span class="dv-f ${cls}"><i></i><b class="num">${v}</b> ${k}</span>`;
  const blocks = blocksOn(d);
  if (x.future) {
    // The same figures as the week planner: 24h less duty, your average sleep and meals/travel/rest;
    // the need in video runtime + revision limits, and the time it takes at your pace.
    const H = dayHours(d), N = dayNeed(d), ids = x.lecturesPlanned;
    return `<section class="card dv-sum"><div class="dv-figs dv-glance">${fig('duty', H.entered ? mins(H.duty) : '—', 'duty')}${fig('free', mins(H.free), 'free to study')}${fig('study', mins(x.plannedMin), 'study planned')}</div>
      <p class="dv-note num">24h − ${H.entered ? `${mins(H.duty)} duty` : 'no duty entered (counted as off)'} − ${mins(H.sleep)} sleep (your average) − ${mins(H.ess)} meals, travel, rest = <b>${mins(H.free)}</b> free${H.lost ? `: the duty leaves no room for ${mins(H.lost)} of your usual sleep and meals` : ''}.</p>
      <p class="dv-note">${N.need ? `Needs <b>${mins(N.need)}</b>${N.fresh && N.rev ? `: ${mins(N.fresh)} of new videos + ${mins(N.rev)} of revisions` : N.rev ? ' of revisions' : ' of new videos'}${N.fresh ? `, about ${mins(N.time)} at ${speedLabel()}` : ''}${N.time > H.free ? `, <b class="bad-t">${mins(N.time - H.free)} more than its free time</b>` : ''}.` : 'Nothing needed that day.'} ${ids.length ? `${ids.length} lecture${ids.length > 1 ? 's' : ''} planned.` : 'No lectures planned yet.'} <button class="linkish" data-act="plan-day" data-v="${d}">${ids.length ? 'Change lectures' : 'Pick lectures'}</button></p></section>`;
  }
  const n = new Date(), nowM = n.getHours() * 60 + n.getMinutes();
  const still = d === t ? blocks.reduce((a, b) => { const s = toMin(b.from), e = s + b.mins; return a + Math.max(0, e - Math.max(s, nowM)); }, 0) : 0;
  const timed = timedMins(act);
  const pctPlan = x.plannedMin ? Math.round(Math.min(1, x.studied / x.plannedMin) * 100) : null;
  return `<section class="card dv-sum">
    ${bar(L)}
    <div class="dv-split">
      ${(() => {
        // The night is the Health app's: 6 pm the day before → 6 pm this day, filed under this day.
        // Awake today counts from the last recorded wake-up, not from midnight.
        const hl = S.health[d] || {}, tm = ms => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
        const prevDow = fmtDow(addDays(d, -1)).split(' ')[0], nowMs = n.getTime();
        const nightSub = hl.bed ? `${tm(hl.bed)}${iso(new Date(hl.bed)) < d ? ` ${prevDow}` : ''} → ${tm(hl.wake)}${iso(new Date(hl.wake)) < d ? ` ${prevDow}` : ''}${d === t ? ' · so far' : ''}` : `6 pm ${prevDow} → 6 pm`;
        const sleepCell = `<div><span class="dv-f sleep"><i></i>${d === t ? 'Sleep since 6 pm ' + prevDow : "Night's sleep"}</span><b class="num">${L.sleepKnown ? mins(L.night) : '—'}</b><em>${L.sleepKnown ? nightSub : 'not recorded'}</em></div>`;
        const awakeCell = d === t && hl.wake && hl.wake < nowMs
          ? `<div><span class="dv-f awake"><i></i>Awake since</span><b class="num">${mins((nowMs - hl.wake) / 60000)}</b><em>last sleep ended ${tm(hl.wake)}${iso(new Date(hl.wake)) < d ? ` ${prevDow}` : ''}</em></div>`
          : `<div><span class="dv-f awake"><i></i>${d === t ? 'Awake so far' : 'Awake'}</span><b class="num">${L.sleepKnown ? mins(L.upTo - L.sleep) : '—'}</b><em>${d === t ? 'since midnight' : 'midnight to midnight'}</em></div>`;
        return sleepCell + awakeCell;
      })()}
      ${d === t ? `<div><span class="dv-f left"><i></i>Left today</span><b class="num">${mins(1440 - nowM)}</b></div>` : ''}
    </div>
    <div class="dv-figs dv-glance"><span class="dv-of">${d === t ? 'Since midnight:' : L.sleepKnown ? 'Of the awake hours:' : 'So far:'}</span>
      ${fig('duty', mins(L.duty), 'duty')}
      ${fig('study', mins(L.study), 'studied')}
      ${L.sleepKnown ? (mv => `${mv ? fig('move', mins(mv), 'exercise') : ''}${fig('other', mins(L.other - mv), 'other')}`)(Math.min(+moveDays()[d]?.m || 0, L.other)) : ''}
    </div>
    ${x.plannedMin ? `<div class="dv-plan"><div class="row"><span class="grow">Planned <b class="num">${mins(x.plannedMin)}</b> · done <b class="num">${mins(x.studied)}</b></span><b class="num">${pctPlan}%</b></div>
      <div class="bar-line"><i style="width:${pctPlan}%"></i></div>
      <p class="dv-note">${timed ? `${Math.round((x.on / timed) * 100)}% of your study happened at the planned times` : 'No timed study yet'}${d === t && still ? ` · ${mins(still)} planned still to come` : ''}${x.need ? ` · ${d === t ? 'today needs' : 'the day needed'} ${mins(x.need)}${d === t ? '' : ' of new videos'}` : ''}.</p></div>`
      : `<p class="dv-note">${d === t ? `No study blocks planned today${x.need ? `; today needs ${mins(x.need)}` : ''}. Tap an hour on the timeline to plan one.` : 'No study blocks were planned this day.'}</p>`}
    ${!L.sleepKnown ? '<p class="dv-note faint">"Other" (time not spent sleeping, on duty or studying) shows once sleep is in, from Apple Health or the morning check-in.</p>' : ''}
  </section>`;
}

export function view() {
  const t = today(), d = S.ui.dvDay || t, m = metrics();
  // Blocks planned before they carried lecture names get them now, once (and the names reach DayPulse).
  if (d >= t && nameBlocks(d)) setTimeout(save, 0);
  const tl = timeline(d), L = tl.L, act = tl.act;
  const plannedMin = blocksOn(d).reduce((a, b) => a + b.mins, 0);
  const studied = L.study, on = onPlan(d, act);
  const past = d < t, future = d > t;
  // Today: Today's goal. Later: the plan's need (as on Plan). Earlier: the new videos it needed when
  // it began (as on the week strip and in Hindsight).
  const need = d === t ? m.goal : future ? dayNeed(d).need : needAtStart(d);
  const lecturesPlanned = (S.plan[d] || []).filter(id => BY[id]);
  const flowMode = (S.ui.dvMode || 'flow') === 'flow';
  const modeSeg = `<div class="dv-mode">${seg('dv-mode', [['flow', 'Flow'], ['timeline', 'Timeline']], flowMode ? 'flow' : 'timeline')}</div>`;
  const pills = `<div class="dv-acts">
    <button class="dv-pill primary" data-act="dv-new" data-at="${d === t ? Math.ceil((new Date().getHours() * 60 + new Date().getMinutes()) / 30) * 30 : 19 * 60}">＋ Study block</button>
    <button class="dv-pill" data-act="du-edit" data-d="${d}">${S.duty[d] != null ? 'Duty' : '＋ Duty'}</button>
    <button class="dv-pill" data-act="dv-copy" data-d="${d}">Copy ${fmtDow(addDays(d, -1)).split(' ')[0]}</button>
    ${d !== t ? `<button class="dv-pill" data-act="dv-go" data-d="${t}">Today</button>` : ''}
  </div>`;
  const untimed = act.untimed.length ? `${sectionH('Logged without a time', 'counted, not drawn')}<ul class="card flush list">${act.untimed.map(x => `<li class="item"><span class="rbadge" style="--h:${x.kind === 'lectures' ? 160 : 260}">${x.k ? (x.k === 'fr' ? 'FW' : x.k.toUpperCase()) : 'F'}</span><div class="grow"><div class="t">${h(x.label)}</div><div class="s">${x.sub} · ${mins(x.m)}</div></div><button class="btn small-btn" ${x.sid ? `data-act="pd-edit-s" data-id="${x.sid}"` : `data-act="pd-edit-p" data-id="${x.id}" data-k="${x.k}"`}>Edit</button></li>`).join('')}</ul>` : '';
  if (flowMode) return {
    title: d === t ? 'Your day' : fmtDow(d),
    meta: d === t ? fmtDayLong(d) : past ? 'Looking back' : 'Planning ahead',
    html: `${dayStrip(d)}
  <div class="ipad-split">
  <div class="ipad-col sticky-col">
  ${flowHead(d, L, act, m)}
  ${modeSeg}
  ${pills}
  ${untimed}
  </div>
  <div class="ipad-col">
  ${flowList(d, act, m)}
  <p class="hint center" style="margin-top:12px">Tap a block to change it. Study you time with <b>Study now</b> or Focus lands in the block it happened in, so each block says whether it was done.</p>
  </div>
  </div>`,
  };
  return {
    title: d === t ? 'Your day' : fmtDow(d),
    meta: d === t ? fmtDayLong(d) : past ? 'Looking back' : 'Planning ahead',
    html: `${dayStrip(d)}
  <div class="ipad-split">
  <div class="ipad-col sticky-col">
  ${summary(d, L, act, { plannedMin, studied, on, need, future, past, lecturesPlanned })}
  ${modeSeg}
  ${pills}
  ${untimed}
  <p class="hint center" style="margin-top:12px">Tap an empty hour to plan it. Lectures and revisions you time with <b>Study now</b>, and Focus sessions, appear in “Done” at the real times.</p>
  </div>
  <div class="ipad-col">
  <section class="card flush dv-card">${tl.html}</section>
  </div>
  </div>`,
  };
}

/* ---------- Flow: the day top to bottom ---------- */
// The day as a list, like a to-do with times: duty, each study block as a coloured pill as tall as
// it is long, study that happened outside any block, and the free time between them (tap to plan
// it). Each block says how it went from what you actually timed inside it: done, partly, missed,
// on now or still to come. A red "now" line sits where you are. On now: Start. Missed today: Move
// to the next free time. Not enough planned for what the day needs: Plan it for me.
const ICONK = { lectures: '🎬', revision: '🔁', anki: '🃏', qbank: '❓', pyq: '📜', notes: '📝', other: '📚' };
const colK = k => k === 'lectures' ? 'var(--accent)' : k === 'revision' ? 'hsl(265 45% 56%)' : 'hsl(205 55% 48%)';
// Zoom: Compact, Normal, Detailed, Hour by hour. From Detailed up a pill's height is its length
// (pixels a minute), so a 2-hour block looks twice a 1-hour one; free time is drawn to scale too.
const ZOOM = [{ n: 'Compact', f: 0.45, max: 80 }, { n: 'Normal', f: 0.9, max: 140 }, { n: 'Detailed', f: 1.6, max: 1e4 }, { n: 'Hour by hour', f: 2.6, max: 1e4 }];
const zoomI = () => Math.max(0, Math.min(3, S.ui.pfZoom ?? 1)), Z = () => ZOOM[zoomI()];
const pxMin = () => Z().f;
const pillH = len => { const z = Z(); return Math.round(Math.max(z.f >= 1.6 ? 30 : 34, Math.min(z.max, (z.f >= 1.6 ? 0 : 22) + len * z.f))); };
// Planned against done: the pill is what you planned; the fill rises with what you did, and a red
// tail hangs below for minutes past the plan.
const fillOf = (got, plan) => plan > 0 && got > 0 ? `<i class="pf-fill" style="height:${Math.round(Math.min(1, got / plan) * 100)}%"></i>` : '';
const overOf = (got, plan) => plan > 0 && got > plan + 2 ? `<i class="pf-over" style="height:${Math.round(Math.max(6, Math.min(240, (got - plan) * pxMin())))}px" title="${mins(got - plan)} over"></i>` : '';
// Over by up to 10%: on plan; up to 25%: a bit over; more: well over.
const vsCls = (got, plan) => !plan || !got ? '' : got <= plan * 1.1 ? 'good-t' : got <= plan * 1.25 ? 'warn-t' : 'bad-t';
// Pinch the Flow (iPhone): out to see more, in for detail.
let pinch = 1;
document.addEventListener('gesturestart', e => { if (e.target?.closest?.('.pf-list')) { e.preventDefault(); pinch = 1; } }, { passive: false });
document.addEventListener('gesturechange', e => { if (e.target?.closest?.('.pf-list')) { e.preventDefault(); pinch = e.scale; } }, { passive: false });
document.addEventListener('gestureend', e => {
  if (!e.target?.closest?.('.pf-list')) return;
  const d = pinch > 1.25 ? 1 : pinch < 0.8 ? -1 : 0; pinch = 1; if (!d) return;
  const z = Math.max(0, Math.min(3, zoomI() + d)); if (z === zoomI()) return;
  S.ui.pfZoom = z; save(); document.dispatchEvent(new Event('pg27:render'));
});
const r5 = m => Math.ceil(m / 5) * 5;
const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
// Where "now" is on day d: minutes today, past the end for an earlier day, before the start for a later one.
const nowOn = d => d === today() ? nowMin() : d < today() ? 1e5 : -1;

// Duty that takes up the day's hours: none on a day you missed or took leave; only the hours you
// gave when you were there for part of the shift.
function dutySegs(d) {
  if (absent(d)) return [];
  const hx = hoursOf(d);
  return hx ? [[hx.a, Math.min(1440, hx.a + hx.mins)]] : dutyOn(d).segs;
}
// First start at or after `from` (5-minute steps) where len minutes fit before `until`, `pad`
// minutes clear of duty and of every other block.
function freeAt(d, len, from, until = 1440, skip = null, pad = 10) {
  const B = [...dutySegs(d), ...dpSegs(d), ...blocksOn(d).filter(b => b.id !== skip).map(b => [toMin(b.from), toMin(b.from) + b.mins])];
  for (let s = r5(Math.max(0, from)); s + len <= until; s += 5) if (!B.some(([a, b]) => s < b + pad && a < s + len + pad)) return s;
  return null;
}
// How a block went, from the study timed inside it (any kind counts).
function blockState(b, did, M) {
  const a = toMin(b.from), e = Math.min(1440, a + b.mins);
  let got = 0; for (let i = a; i < e; i++) got += did[i];
  if (M < a) return { s: 'plan', a, e, got };
  if (M < e) return { s: 'live', a, e, got, left: e - M, idle: got ? 0 : M - a };
  return { s: got >= b.mins * 0.8 ? 'done' : got >= Math.min(10, b.mins / 2) ? 'part' : 'miss', a, e, got };
}
// What's left of the day's need, as time at your pace: new videos ÷ speed + revisions due.
function needLeft(d, m) {
  if (d === today()) { const sp = m.planSpeed || 1, fresh = Math.max(0, m.target - m.frToday); return { watch: Math.round(fresh / sp), rev: Math.round(m.dueMins), fresh }; }
  const N = dayNeed(d); return { watch: N.watch, rev: N.rev, fresh: N.fresh };
}
// Block minutes still ahead on d, by kind (lectures / revision / other).
function ahead(d, M) {
  const o = { lectures: 0, revision: 0, other: 0 };
  for (const b of blocksOn(d)) { const a = toMin(b.from), left = Math.max(0, a + b.mins - Math.max(a, M)); o[b.kind in o ? b.kind : 'other'] += left; }
  return o;
}
// What Start means for a block: the next lecture timer, the next revision due, or a Focus session.
const revNext = b => (b.revs || []).map(revOf).find(x => x && !x.done) || null;
function startOf(b, nextId, dueId) {
  const lec = (b.ids || []).find(id => BY[id] && !prog(id).fr) || nextId;
  const act = b.kind === 'lectures' ? (lec ? `data-act="study-now" data-id="${lec}"` : '')
    : b.kind === 'revision' ? (revNext(b) || dueId ? `data-act="revise" data-id="${revNext(b)?.id || dueId}"` : 'data-act="log-rev"')
    : `data-act="focus-as" data-v="${h(b.kind)}"${b.subj ? ` data-subj="${h(b.subj)}"` : ''}`;
  const rn = revNext(b), what = b.kind === 'lectures' && lec ? h(BY[lec].title) : b.kind === 'revision' ? (rn ? `${PLABEL[rn.k] || rn.k} · ${h(rn.v.title)}` : dueId ? `R · ${h(BY[dueId]?.title || '')}` : 'from your notes') : `${mins(b.mins)} session${b.subj ? ` · ${h(b.subj)}` : ''}`;
  return { act, what, lbl: b.kind === 'revision' && !dueId ? 'Log' : 'Start' };
}
const nextLecture = m => { const fc = forecast(m); return (fc[0]?.date === m.t ? fc[0].items[0]?.v.id : null) || (S.plan[m.t] || []).find(id => BY[id] && !prog(id).fr) || null; };

// "1h 8m of new videos (about 39 min at 1.75×) + 45 min of revisions": runtime, then watching time.
const needTxt = N => [N.fresh && `${mins(N.fresh)} of new videos (about ${mins(N.watch)} at ${sp(metrics().planSpeed || 1)})`, N.rev && `${mins(N.rev)} of revisions`].filter(Boolean).join(' + ');
function flowHead(d, L, act, m) {
  const t = today(), M = nowOn(d), blocks = blocksOn(d), did = didMap(act);
  const st = blocks.map(b => blockState(b, did, M)), cnt = s => st.filter(x => x.s === s).length;
  const planned = blocks.reduce((a, b) => a + b.mins, 0);
  const fig = (v, k, cls = '') => `<div class="fh-f ${cls}"><b class="num">${v}</b><span>${k}</span></div>`;
  let figs, say = '', btn = '';
  if (d < t) {
    const on = onPlan(d, act), timed = timedMins(act);
    figs = fig(mins(L.study), 'studied', 'study') + fig(planned ? mins(planned) : '—', 'planned') + fig(timed && planned ? `${Math.round(on / timed * 100)}%` : '—', 'at planned times');
    say = blocks.length ? [cnt('done') && `✓ ${cnt('done')} done`, cnt('part') && `◐ ${cnt('part')} partly`, cnt('miss') && `✗ ${cnt('miss')} missed`].filter(Boolean).join(' · ') : 'No study blocks were planned this day.';
  } else {
    const N = needLeft(d, m), want = N.watch + N.rev, A = ahead(d, M), have = A.lectures + A.revision;
    const short = Math.max(0, N.watch - A.lectures) + Math.max(0, N.rev - A.revision);
    figs = d === t
      ? fig(mins(L.study), 'studied', 'study') + fig(want ? mins(want) : 'Done', want ? 'left to study' : 'today’s need', want ? '' : 'good') + fig(mins(A.lectures + A.revision + A.other), 'planned ahead')
      : fig(want ? mins(want) : '—', 'to study') + fig(planned ? mins(planned) : 'None', 'planned') + fig(mins(dayHours(d).free), 'free to study');
    if (!want) say = d === t ? '✓ Today’s new videos and revisions are covered. Anything extra lowers the days ahead.' : 'Nothing needed that day.';
    else if (short < 10) say = `✓ The blocks ${d === t ? 'still ahead' : 'planned'} cover ${d === t ? 'what’s left' : 'what it needs'}: ${needTxt(N)}.`;
    else {
      say = `<b>${mins(short)} not planned yet.</b> ${d === t ? 'Left today' : 'It needs'}: ${needTxt(N)}${have ? `; study blocks ${d === t ? 'ahead' : 'planned'} cover ${mins(have)}` : ''}.`;
      btn = `<button class="btn small-btn primary" data-act="dv-auto" data-d="${d}">Plan it for me</button>`;
    }
    if (d === t && blocks.length && (cnt('done') || cnt('part') || cnt('miss'))) say += ` <span class="faint">So far: ${[cnt('done') && `${cnt('done')} done`, cnt('part') && `${cnt('part')} partly`, cnt('miss') && `${cnt('miss')} missed`].filter(Boolean).join(', ')}.</span>`;
  }
  return `<section class="card dv-sum fh">${d <= t ? bar(L) : ''}<div class="fh-figs">${figs}</div><div class="fh-say"><p>${say}</p>${btn}</div></section>`;
}

function flowList(d, act, m) {
  const t = today(), M = nowOn(d), isT = d === t, did = didMap(act), blocks = blocksOn(d);
  // A lecture timer (counting down to start, running or paused) or a Focus session: no second Start.
  const running = isT && (S.watch ? (S.watch.phase === 'run' ? 'run' : S.watch.phase === 'ready' ? 'ready' : 'open') : S.focus?.startedAt && !S.focus.ask ? 'run' : '');
  const nextId = isT ? nextLecture(m) : null, dueId = isT ? m.due[0]?.v.id : null;
  const items = [];
  // Waking up, from Apple Health or the check-in, when it was on this day.
  const wk = S.health[d]?.wake; if (wk && iso(new Date(wk)) === d) { const x = new Date(wk); items.push({ at: x.getHours() * 60 + x.getMinutes(), len: 0, type: 'wake' }); }
  const a0 = attendOf(d), off = absent(d), hx = hoursOf(d);
  // Off duty early (or came late): the row is the hours you were there; the planned shift is named in it.
  for (const [a, b] of hx ? [[hx.a, Math.min(1440, hx.a + hx.mins)]] : dutyOn(d).segs) items.push({ at: a, len: b - a, type: 'duty', off, part: hx });
  const { blocks: flBlocks, moved: flMoved } = applyDpMoves(d, blocks);
  for (const b of flBlocks) items.push({ at: toMin(b.from), len: b.mins, type: 'blk', b, st: blockState(b, did, M) });
  for (const mv of flMoved) items.push({ at: mv.at, len: mv.len, type: 'mv', mv });
  const DPF = dpFlow(d), dpWake = DPF.filter(x => !x.at);
  for (const x of DPF.filter(y => y.at)) items.push({ at: toMin(x.at), len: Math.max(10, +x.m || 30), type: 'dp', x });
  // Study outside every block: at least half of it fell outside the planned times.
  const inBlk = x => flBlocks.reduce((n, b) => n + Math.max(0, Math.min(x.b, toMin(b.from) + b.mins) - Math.max(x.a, toMin(b.from))), 0);
  for (const x of act.timed) if (inBlk(x) < (x.b - x.a) / 2) items.push({ at: x.a, len: Math.max(1, x.b - x.a), type: 'did', x });
  items.sort((p, q) => p.at - q.at || (p.type === 'wake' ? -1 : 0));
  const out = []; let end = null, nowPut = !isT;
  const nowRow = txt => `<div class="pf-now" id="dv-now"><span class="pf-tm num">${clock(M)}</span><i></i><span class="pf-nt">Now${txt ? ` · ${txt}` : ''}</span></div>`;
  const gapRow = (a, len, word = 'free') => `<button class="pf-gap" data-act="dv-new" data-at="${Math.min(1410, r5(a))}"><span class="pf-tm num">${clock(a % 1440)}</span><i${pxMin() >= 1.6 ? ` style="height:${Math.round(Math.max(26, Math.min(400, len * pxMin() * 0.6)))}px"` : ''}></i><span class="pf-gt">${mins(len)} ${word} <b>＋</b></span></button>`;
  const nextName = x => x.type === 'blk' ? blockTitle(x.b) : x.type === 'mv' ? h(x.mv.title) : x.type === 'duty' ? 'Duty' : x.type === 'dp' ? h(x.x.n) : '';
  if (dpWake.length) out.push(`<div class="pf-sec">When you're up · from DayPulse</div>${dpWake.map(x => dpItem(d, { x, at: null, len: Math.max(10, +x.m || 30) }, M)).join('')}`);
  for (const x of items) {
    if (x.type !== 'wake' && end != null && x.at - end >= 30) {
      if (!nowPut && M >= end && M < x.at) { nowPut = true; out.push(nowRow(`${mins(x.at - M)} free till ${clock(x.at)}`)); }
      else out.push(gapRow(end, x.at - end));
    }
    const cur = isT && M >= x.at && M < x.at + x.len && x.type !== 'did' && !(x.type === 'duty' && x.off);
    if (!nowPut && (M < x.at || cur)) { nowPut = true; if (!cur) out.push(nowRow(nextName(x) ? `next: ${nextName(x)} in ${mins(x.at - M)}` : '')); }
    out.push(x.type === 'wake' ? `<div class="pf-i pf-wake"><div class="pf-tm num">${clock(x.at)}</div><div class="pf-p dot"><span>☀️</span></div><div class="pf-b"><div class="pf-n"><b>Up</b><small>from ${S.health[d]?.src === 'health' ? 'Apple Health' : 'your check-in'}</small></div></div></div>`
      : x.type === 'duty' ? dutyItem(d, x, M, cur, a0)
      : x.type === 'did' ? didItem(x.x)
      : x.type === 'dp' ? dpItem(d, x, M, cur)
      : x.type === 'mv' ? movedItem(d, x, M, cur)
      : blockItem(d, x, M, running, nextId, dueId));
    if (x.type !== 'wake' && !(x.type === 'duty' && x.off)) end = Math.max(end ?? 0, x.at + x.len);
  }
  if (!nowPut) out.push(nowRow(blocks.length ? 'nothing else planned' : ''));
  const from = isT ? Math.max(end ?? 0, M) : end;
  if (d >= t && from != null && 1440 - from >= 30) out.push(gapRow(from, 1440 - from, 'free till midnight'));
  const list = out.join(''), zi = zoomI();
  const zbar = `<div class="pf-zoom"><span class="pf-leg"><i class="lg-p"></i>planned <i class="lg-f"></i>done <i class="lg-o"></i>over</span><span class="pf-zb"><button data-act="pf-zoom" data-v="-1" aria-label="Zoom out"${zi ? '' : ' disabled'}>−</button><b>${ZOOM[zi].n}</b><button data-act="pf-zoom" data-v="1" aria-label="Zoom in"${zi < 3 ? '' : ' disabled'}>＋</button></span></div>`;
  return `<section class="card pf-card">${items.length || dpWake.length ? `${zbar}<div class="pf-list z${zi}">${list}</div>`
    : `<div class="pf-empty"><p>${d < t ? 'Nothing planned or timed this day.' : `Nothing on the clock ${isT ? 'today' : 'that day'} yet.`}</p>${d >= t ? `<div class="btns"><button class="btn primary small-btn" data-act="dv-auto" data-d="${d}">Plan it for me</button><button class="btn small-btn" data-act="dv-new" data-at="${isT ? Math.min(1410, r5(M + 10)) : 19 * 60}">＋ Study block</button></div>` : ''}${isT ? `<div class="pf-list">${list}</div>` : ''}</div>`}</section>`;
}

const SLAB = { done: ['✓ done', 'good-t'], part: ['◐ partly', 'warn-t'], miss: ['✗ missed', 'bad-t'], live: ['', ''], plan: ['', ''] };
function blockItem(d, x, M, running, nextId, dueId) {
  const b = x.b, st = x.st, [lab, vc] = SLAB[st.s], isT = d === today();
  const lec = (b.ids || []).filter(id => BY[id]);
  let sub = `${clock(st.a)}–${clock(st.e)} · ${mins(b.mins)}`;
  if (st.s === 'done' || st.s === 'part') sub += ` · <span class="${vc}">${lab} ${mins(st.got)}</span>`;
  else if (st.s === 'miss') sub += ` · <span class="${vc}">${lab}</span>`;
  if (b.alarm != null) sub += ' · ⏰';
  if (b.note) sub += ` · ${h(b.note)}`;
  const rvs = (b.revs || []).map(revOf).filter(Boolean);
  const revL = rvs.length ? `<div class="pf-lec">${rvs.slice(0, 4).map(x => `<span class="${x.done ? 'on' : ''}">${x.done ? '✓' : '○'} ${h(PLABEL[x.k] || x.k)} ${h(x.v.title)}</span>`).join('')}${rvs.length > 4 ? `<span class="faint">+${rvs.length - 4} more</span>` : ''}</div>` : '';
  const lecs = lec.length ? `<div class="pf-lec">${lec.slice(0, 4).map(id => `<span class="${prog(id).fr ? 'on' : ''}">${prog(id).fr ? '✓' : '○'} ${h(BY[id].title)}</span>`).join('')}${lec.length > 4 ? `<span class="faint">+${lec.length - 4} more</span>` : ''}</div>` : '';
  let box = '';
  if (st.s === 'live') {
    const S2 = startOf(b, nextId, dueId);
    const head = running ? `<b class="good-t">${running === 'run' ? '● Studying now' : running === 'ready' ? '● Starting…' : '⏸ Timer open'}</b> · ${mins(st.left)} left` : st.idle >= 10 ? `<b class="warn-t">${mins(st.idle)} in, not started</b> · ${mins(st.left)} left` : `<b class="pf-acc">Now</b> · ${st.got ? `${mins(st.got)} done · ` : ''}${mins(st.left)} left`;
    box = `<div class="pf-c"><p class="small">${head}${!running && S2.act ? ` · <span class="faint">${S2.what}</span>` : ''}</p>${!running && S2.act ? `<div class="pf-bt"><button class="btn small-btn primary" ${S2.act}>${S2.lbl}</button></div>` : ''}</div>`;
  } else if (st.s === 'miss' && isT) {
    box = `<div class="pf-c"><p class="small">Nothing timed in it. Its ${mins(b.mins)} can still happen later.</p><div class="pf-bt"><button class="btn small-btn" data-act="dv-move" data-id="${b.id}">Move to the next free time</button></div></div>`;
  } else if (st.s === 'plan' && isT && !running && st.a - M <= 15) {
    const S2 = startOf(b, nextId, dueId);
    if (S2.act) box = `<div class="pf-c"><p class="small">Starts in ${mins(st.a - M)} · <span class="faint">${S2.what}</span></p><div class="pf-bt"><button class="btn small-btn primary" ${S2.act}>Start early</button></div></div>`;
  }
  const cls = `pf-i pf-blk s-${st.s}${st.s === 'live' ? ' pf-cur' : ''}`;
  return `<div class="${cls}"><div class="pf-tm num">${clock(st.a)}<small>${clock(st.e)}</small></div><div class="pf-p pf-pv" style="--c:${colK(b.kind)};height:${pillH(b.mins)}px">${fillOf(st.got, b.mins)}<span>${ICONK[b.kind] || '📚'}</span>${st.s === 'live' && running === 'run' ? '<i class="pf-pulse"></i>' : ''}</div>
    <div class="pf-b"><button class="pf-n" data-act="dv-edit" data-id="${b.id}"><b>${h(blockTitle(b))}</b><small>${sub}</small></button>${lecs}${revL}${box}</div></div>`;
}
function movedItem(d, x, M, cur) {
  const mv = x.mv, a = mv.at, e = Math.min(1440, a + mv.len), isT = d === today();
  const s = mv.done ? 'done' : isT && M >= a && M < e ? 'live' : 'plan';
  const sub = `${clock(a)}–${clock(e)} · ${mins(mv.len)}${mv.sub ? ` · ${h(mv.sub)}` : ''}${mv.done ? ' · <span class="good-t">✓ done</span>' : ''}${mv.g && typeof mv.g === 'string' ? ` · 📦 ${h(mv.g)}` : ''} · <span class="faint">DayPulse</span>`;
  return `<div class="pf-i pf-blk s-${s}${cur ? ' pf-cur' : ''}"><div class="pf-tm num">${clock(a)}<small>${clock(e)}</small></div><div class="pf-p pf-pv" style="--c:${colK(mv.kind)};height:${pillH(mv.len)}px">${mv.done ? '<i class="pf-fill" style="height:100%"></i>' : ''}<span>${ICONK[mv.kind] || '🎬'}</span></div>
    <div class="pf-b"><button class="pf-n" ${mv.act}><b>${h(mv.title)}</b><small>${sub}</small></button></div></div>`;
}
// One of DayPulse's tasks: its colour, planned against how it went, tick it here, order food here.
function dpItem(d, it, M, cur) {
  const x = it.x, a = it.at, len = it.len, isT = d === today(), t = today();
  const late = a != null && x.st != null ? x.st - a : null;
  const past = a != null && (d < t || (isT && M >= a + len));
  let sub = a != null ? `${clock(a)}–${clock((a + len) % 1440)} · ${mins(len)}` : `${x.m ? mins(+x.m) : 'First thing'}`;
  if (x.done) sub += ` · <span class="good-t">✓ done</span>${x.took ? ` · <span class="${vsCls(x.took, +x.m || len)}">took ${mins(x.took)}${x.m ? (Math.abs(x.took - x.m) < 3 ? ' (on plan)' : x.took > x.m ? ` (+${mins(x.took - x.m)})` : ` (−${mins(x.m - x.took)})`) : ''}</span>` : ''}`;
  else if (x.took) sub += ` · ${mins(x.took)} so far`;
  if (late != null && late > 10) sub += ` · <span class="warn-t">started ${mins(late)} late</span>`;
  else if (late != null && late >= -5) sub += ' · <span class="good-t">on time</span>';
  else if (past && !x.done) sub += ' · <span class="faint">not ticked</span>';
  let box = '';
  if (x.o && a != null && !x.done) {
    if (x.od) sub += ` · <span class="good-t">🛵 ordered</span>`;
    else {
      sub += ` · 🛵 order by ${clock((a - x.o + 1440) % 1440)}`;
      if (isT && M >= a - x.o - 5 && M < a + 30) { const eta = Math.max(a, M + x.o); box = `<div class="pf-c"><p class="small"><b class="pf-acc">🛵 Time to order</b> · ${eta > a + 4 ? `ordered now, here around ${clock(eta % 1440)}` : `about ${mins(x.o)} to come`}</p><div class="pf-bt"><button class="btn small-btn primary" data-act="dp-ord" data-d="${d}" data-k="${h(x.k)}">Ordered</button></div></div>`; }
    }
  }
  const isCur = isT && cur && a != null && M >= a && M < a + len && !x.done;
  const st = x.done ? 's-done' : past ? 's-miss' : isCur ? 's-live' : 's-plan';
  return `<div class="pf-i pf-dp ${st}${isCur ? ' pf-cur' : ''}"><div class="pf-tm num">${a != null ? `${clock(a)}<small>${clock((a + len) % 1440)}</small>` : '☀️'}</div><div class="pf-p" style="--c:${/^#[0-9a-f]{3,8}$/i.test(x.c || '') ? x.c : 'hsl(170 45% 42%)'};height:${pillH(len)}px">${x.done && !x.took ? '<i class="pf-fill" style="height:100%"></i>' : fillOf(+x.took || 0, len)}<span>${h(x.i || '•')}</span>${overOf(+x.took || 0, len)}</div>
    <div class="pf-b"><a class="pf-n" href="../daypulse/"><b>${x.star ? '★ ' : ''}${h(x.n)}</b><small>${sub} · <span class="faint">DayPulse</span></small></a>${box}</div>
    <button class="pf-ck${x.done ? ' on' : ''}" data-act="dp-tick" data-d="${d}" data-k="${h(x.k)}" aria-label="${x.done ? 'Not done' : 'Done'}: ${h(x.n)}">✓</button></div>`;
}
function didItem(x) {
  const edit = x.live ? '' : x.sid ? `data-act="pd-edit-s" data-id="${x.sid}"` : `data-act="pd-edit-p" data-id="${x.id}" data-k="${x.k}"`;
  return `<div class="pf-i pf-did${x.live ? ' pf-cur' : ''}"><div class="pf-tm num">${clock(x.a)}<small>${clock(x.b)}</small></div><div class="pf-p dot" style="--c:${colK(x.kind)}"><span>${x.live ? '●' : '✓'}</span></div>
    <div class="pf-b"><button class="pf-n" ${edit}><b>${h(x.label)}</b><small>${h(x.sub)} · ${mins(x.b - x.a)} · ${x.live ? 'going now' : 'not in a block'}</small></button></div></div>`;
}
function dutyItem(d, x, M, cur, a0) {
  const t = today(), end = x.at + x.len;
  let sub = `${clock(x.at)}–${clock(end % 1440)}`, box = '';
  if (a0?.s === 'missed') sub += ' · <span class="bad-t">✗ missed</span> · its hours are free';
  else if (a0?.s === 'leave') sub += ' · on leave · its hours are free';
  else if (a0?.s === 'in') {
    const pl = dutyOn(d), pa = pl.segs[0]?.[0], pb = pl.segs[pl.segs.length - 1]?.[1], early = x.part && pb != null ? pb - (x.part.a + x.part.mins) : 0;
    sub += ` · <span class="good-t">✓ on duty</span>${x.part && pa != null ? ` · shift ${clock(pa)}–${clock(pb % 1440)}${early > 0 ? ` · left ${mins(early)} early` : ''}` : ''}`;
    if (d === t && cur && !x.part) box = `<div class="pf-c"><p class="small"><b class="pf-acc">Now</b> · ${mins(end - M)} left. Work over?</p><div class="pf-bt"><button class="btn small-btn" data-act="att-off" data-d="${d}">🏠 Off duty now</button></div></div>`;
  }
  else if (d < t || (d === t && M >= x.at)) box = `<div class="pf-c"><p class="small">${d === t && M < end ? `<b class="pf-acc">Now</b> · ${mins(end - M)} left. ` : ''}Were you there?</p><div class="pf-bt"><button class="btn small-btn primary" data-act="att-in" data-d="${d}">Yes, on duty</button>${d === t && M < end ? `<button class="btn small-btn" data-act="att-off" data-d="${d}">Yes, off now</button>` : `<button class="btn small-btn" data-act="att-part" data-d="${d}">Part of it</button>`}<button class="btn small-btn" data-act="att-no" data-d="${d}">No</button></div></div>`;
  return `<div class="pf-i pf-duty${x.off ? ' off' : ''}${cur ? ' pf-cur' : ''}"><div class="pf-tm num">${clock(x.at)}<small>${clock(end % 1440)}</small></div><div class="pf-p" style="--c:${x.off ? 'var(--faint)' : 'var(--bad)'};height:${pillH(Math.min(x.len, zoomI() >= 2 ? 60 : 120))}px"><span>🩺</span></div>
    <div class="pf-b"><button class="pf-n" data-act="du-edit" data-d="${d}"><b>Duty</b><small>${sub}</small></button>${box}</div></div>`;
}

// Blocks for what's not planned yet, in the free time left (from now today, from 7 am on a later
// day, until 11:30 pm; after duty first): new videos first in up-to-90-minute blocks with the day's planned lectures,
// then revisions in up-to-60-minute blocks, 15 minutes apart and clear of duty.
const UNTIL = 23 * 60 + 30;
// The lectures lined up for day d (planned or suggested), not watched yet, in order.
export const lecturesFor = (d, m = metrics()) => (forecast(m).find(x => x.date === d)?.items || []).map(x => x.v.id).filter(id => BY[id] && !prog(id).fr);
// Each lectures block's lectures: its own, or for a block planned without names (older plans did
// that), the day's next unclaimed lectures that fit it. Never a nameless "New lectures" when the
// day has lectures lined up.
export function blockLectures(d) {
  const L = blocksOn(d), out = new Map(), taken = new Set(L.flatMap(b => b.ids || [])), pool = lecturesFor(d).filter(id => !taken.has(id));
  for (const b of L) {
    if (b.kind !== 'lectures') continue;
    if (b.ids?.length) { out.set(b.id, b.ids.filter(id => BY[id])); continue; }
    if (b.pick) continue; // emptied by hand: stays as you left it
    const ids = []; let fill = 0;
    while (pool.length && (!ids.length || fill + BY[pool[0]].mins / speed() <= b.mins + 5)) { fill += BY[pool[0]].mins / speed(); ids.push(pool.shift()); }
    if (ids.length) out.set(b.id, ids);
  }
  return out;
}
// Puts those names on the blocks for good. Returns how many blocks got them.
function nameBlocks(d) {
  let n = 0;
  for (const [id, ids] of blockLectures(d)) { const b = (S.blocks?.[d] || []).find(x => x.id === id); if (b && !b.ids?.length && ids.length) { b.ids = ids; n++; } }
  return n;
}
function autoPlan(d, m) {
  const named = nameBlocks(d);
  const t = today(), M = nowOn(d), N = needLeft(d, m), A = ahead(d, M);
  let w = Math.max(0, N.watch - A.lectures), r = Math.max(0, N.rev - A.revision);
  const taken = new Set(blocksOn(d).flatMap(x => x.ids || []));
  // The day's lectures: the ones you planned, else the ones the roadmap lines up for that day.
  const mine = (S.plan[d] || []).filter(id => BY[id] && !prog(id).fr);
  const pool = (mine.length ? mine : lecturesFor(d, m)).filter(id => !taken.has(id));
  // After duty first (30 minutes to get back), then any earlier free time.
  const start = d === t ? Math.max(M + 10, 7 * 60) : 7 * 60, du = dutySegs(d).filter(([, b]) => b < UNTIL);
  const after = du.length ? Math.max(start, du[du.length - 1][1] + 30) : start;
  const out = [];
  const place = (kind, len) => {
    const s = freeAt(d, len, after, UNTIL, null, 15) ?? (after > start ? freeAt(d, len, start, UNTIL, null, 15) : null); if (s == null) return null;
    const b = { id: uid(), from: hhmm(s), mins: len, kind, auto: 1 }; (S.blocks ||= {})[d] = [...(S.blocks[d] || []), b]; return b;
  };
  while (w >= 10) {
    // Each block holds named lectures: always the next one (the block grows to fit it, so a long
    // lecture never leaves a nameless block), then more while they fit in about 90 minutes.
    const ids = []; let fill = 0;
    while (pool.length && (!ids.length || fill + BY[pool[0]].mins / speed() <= 95)) { fill += BY[pool[0]].mins / speed(); ids.push(pool.shift()); }
    const len = ids.length ? Math.max(30, r5(fill)) : Math.max(30, r5(Math.min(90, w)));
    const b = place('lectures', len) || (len > 90 ? place('lectures', 90) : null);
    if (!b) { pool.unshift(...ids); break; }
    if (ids.length) b.ids = ids;
    out.push(b); w -= b.mins;
  }
  while (r >= 10) { const len = Math.max(30, r5(Math.min(60, r))), b = place('revision', len); if (!b) break; out.push(b); r -= len; }
  return { out, left: Math.max(0, w) + Math.max(0, r), named };
}

/* ---------- planning blocks ---------- */
let ed = null;
const speed = () => metrics().planSpeed || S.settings.speed || 1;
const lecRaw = ids => (ids || []).reduce((a, id) => a + (BY[id] ? BY[id].mins / speed() : 0), 0);
const lecFit = ids => { const r = lecRaw(ids); return r ? Math.ceil(r / 5) * 5 : 0; };
function sheet() {
  // The day's lectures: the ones you planned, else the ones the roadmap lines up (as Plan it for me uses).
  const b = ed.b, d = ed.d, own = (S.plan[d] || []).filter(id => BY[id] && !prog(id).fr), lectures = own.length ? own : lecturesFor(d);
  return `<h3>${ed.isNew ? 'Plan a study block' : 'Study block'}</h3><div class="sub">${fmtDayLong(d)}</div>
    <div class="field"><span class="lbl">What</span><div class="chips">${Object.entries(KIND).map(([k, l]) => `<button class="chip" data-act="dv-kind" data-v="${k}" aria-pressed="${b.kind === k}">${l}</button>`).join('')}</div></div>
    <div class="field"><label for="dv-from">Starts</label><input id="dv-from" type="time" value="${b.from}"></div>
    ${pickBox(b, d, lectures)}
    <div class="field"><span class="lbl">How long</span><div class="chips">${(() => {
      const fit = b.kind === 'revision' ? revFit(b.revs) : lecFit(b.ids), opts = [30, 45, 60, 90, 120, 180, 240];
      const extra = [fit, b.mins].filter(n => n && !opts.includes(n));
      return [...new Set([...opts, ...extra])].sort((x, y) => x - y).map(n => `<button class="chip" data-act="dv-len" data-v="${n}" aria-pressed="${b.mins === n}">${mins(n)}${n === fit ? ` · fits ${b.kind === 'revision' ? 'revisions' : 'lectures'}` : ''}</button>`).join('');
    })()}</div>
      ${b.ids?.length ? `<p class="hint">${b.ids.length} lecture${b.ids.length > 1 ? 's' : ''}: ${mins(b.ids.reduce((a, id) => a + (BY[id]?.mins || 0), 0))} of video, ${mins(lecRaw(b.ids))} of watching at ${speedLabel()}, rounded up to ${mins(lecFit(b.ids))}.${b.mins < lecRaw(b.ids) ? ' <span class="warn-t">This block is shorter than that.</span>' : ''}</p>` : ''}</div>
    <div class="field"><span class="lbl">Alarm</span><div class="chips">${[[null, 'None'], [0, 'At start'], [5, '5 min before'], [10, '10 min'], [15, '15 min'], [30, '30 min']].map(([v, l]) => `<button class="chip" data-act="dv-alarm" data-v="${v ?? ''}" aria-pressed="${(b.alarm ?? null) === v}">${l}</button>`).join('')}</div>
      ${b.alarm != null ? '<p class="hint">Your Shortcut puts it in the Clock app as a real alarm (Settings → Apple Health & alarms).</p>' : ''}</div>
    <div class="field"><label for="dv-note">Note (optional)</label><input id="dv-note" class="inp" value="${h(b.note || '')}" placeholder="e.g. library, after duty"></div>
    ${ed.err ? `<p class="small bad-t" style="margin:0 0 10px">${h(ed.err)}</p>` : ''}
    <button class="btn primary block" data-act="dv-save">${ed.isNew ? 'Add to the day' : 'Save'}</button>
    ${ed.isNew ? '' : `<div class="btns" style="margin-top:8px">${ed.d === today() ? '<button class="btn" data-act="dv-start">Start now</button>' : ''}<button class="btn danger" data-act="dv-del">Remove</button></div>`}`;
}
// What to study in the block: lectures (the day's plan, or any subject's next unwatched ones),
// revisions due (each with its time), or a subject for Anki, Q-bank, PYQs and notes.
function pickBox(b, d, lectures) {
  const subjOf = id => BY[id]?.subject, sp = ed.subPick;
  const chip = (act, v, on, label) => `<button class="chip" data-act="${act}" data-v="${h(v)}" aria-pressed="${on}">${label}</button>`;
  if (b.kind === 'lectures') {
    const mine = (b.ids || []).filter(id => BY[id] && !lectures.includes(id));
    const subs = SUBJECTS.filter(sj => VIDS.some(v => v.subject === sj && !prog(v.id).fr));
    const more = sp ? VIDS.filter(v => v.subject === sp && !prog(v.id).fr && !lectures.includes(v.id) && !(b.ids || []).includes(v.id)).slice(0, 10) : [];
    // A lecture already in another block says which (picking it here moves it).
    const inOther = id => { const o = blocksOn(d).find(x => x.id !== b.id && (x.ids || []).includes(id)); return o ? ` <span class="faint">· in ${clock(toMin(o.from))}</span>` : ''; };
    return `<div class="field"><span class="lbl">Lectures${lectures.length ? ' lined up for this day' : ''}</span><p class="hint" style="margin:2px 0 6px">Tap to put a lecture in this block or take it out.</p><div class="chips">${[...lectures, ...mine].map(id => chip('dv-lec', id, (b.ids || []).includes(id), `${h(BY[id].title)}${inOther(id)} <span class="faint">${mins(BY[id].mins / speed())}</span>`)).join('') || '<span class="hint">None planned this day. Pick from a subject below.</span>'}</div>
      <span class="lbl" style="margin-top:10px">Or from a subject</span><div class="chips dv-subs">${subs.map(sj => chip('dv-sub', sj, sp === sj, h(sj))).join('')}</div>
      ${sp ? `<div class="chips" style="margin-top:6px">${more.map(v => chip('dv-lec', v.id, false, `＋ ${h(v.title)} <span class="faint">${mins(v.mins / speed())}</span>`)).join('') || `<span class="hint">Every ${h(sp)} lecture is already watched or picked.</span>`}</div>` : ''}</div>`;
  }
  if (b.kind === 'revision') {
    const due = revisionsDue(d < today() ? today() : d), picked = new Set(b.revs || []);
    const L = [...due.map(x => ({ key: `${x.v.id}:${x.r.k}`, v: x.v, k: x.r.k, m: Math.round(+x.r.budget || 0), over: x.r.overdue })), ...[...picked].map(revOf).filter(Boolean).filter(x => !due.some(y => `${y.v.id}:${y.r.k}` === `${x.id}:${x.k}`)).map(x => ({ key: `${x.id}:${x.k}`, v: x.v, k: x.k, m: 0 }))];
    // Not due yet, but watched: any subject's lectures can be revised early (their next round).
    const early = sp ? VIDS.filter(v => v.subject === sp && prog(v.id).fr && !L.some(x => x.v.id === v.id)).map(v => ({ v, k: PASSES.find(k => k !== 'fr' && !prog(v.id)[k]) })).filter(x => x.k).slice(0, 12) : [];
    const subs = [...new Set([...L.map(x => x.v.subject), ...SUBJECTS.filter(sj => VIDS.some(v => v.subject === sj && prog(v.id).fr))])], shown = sp ? L.filter(x => x.v.subject === sp || picked.has(x.key)) : L.slice(0, 12);
    const lab = x => `${h(PLABEL[x.k] || x.k)} · ${h(x.v.title)}`;
    return `<div class="field"><span class="lbl">Revisions due${L.length ? ` · ${L.length}` : ''}</span>
      <div class="chips" style="margin-top:6px">${shown.map(x => chip('dv-rev', x.key, picked.has(x.key), `${lab(x)}${x.m ? ` <span class="faint">${mins(x.m)}</span>` : ''}${x.over > 0 ? ` <span class="bad-t">${x.over}d late</span>` : ''}`)).join('') || `<span class="hint">${sp ? `Nothing due in ${h(sp)}.` : 'Nothing due today.'} Pick a subject to revise early, or keep it a block from your notes.</span>`}</div>
      ${!sp && L.length > 12 ? `<p class="hint">${L.length - 12} more: pick a subject to see them.</p>` : ''}
      ${subs.length ? `<span class="lbl" style="margin-top:10px">By subject</span><div class="chips dv-subs">${subs.map(sj => chip('dv-sub', sj, sp === sj, h(sj))).join('')}</div>` : ''}
      ${early.length ? `<div class="chips" style="margin-top:6px">${early.map(x => chip('dv-rev', `${x.v.id}:${x.k}`, picked.has(`${x.v.id}:${x.k}`), `＋ ${lab(x)} <span class="faint">early</span>`)).join('')}</div>` : ''}</div>`;
  }
  const subs = SUBJECTS;
  return `<div class="field"><span class="lbl">Subject (optional)</span><div class="chips dv-subs">${chip('dv-subj', '', !b.subj, 'Any')}${subs.map(sj => chip('dv-subj', sj, b.subj === sj, h(sj))).join('')}</div></div>`;
}
// Minutes for the revisions picked: each one's usual time when it's due; an early one, the same
// share of its video (a quarter of the runtime at your speed, at least 10 minutes).
const revFit = revs => { const due = revisionsDue(ed.d < today() ? today() : ed.d); const t = (revs || []).reduce((a, r) => { const x = due.find(y => `${y.v.id}:${y.r.k}` === r), v = revOf(r)?.v; return a + (x ? +x.r.budget || 0 : v ? Math.max(10, (v.mins || 40) / speed() / 4) : 0); }, 0); return t ? Math.max(15, Math.ceil(t / 5) * 5) : 0; };
const keep = () => { ed.b.from = document.getElementById('dv-from')?.value || ed.b.from; ed.b.note = document.getElementById('dv-note')?.value ?? ed.b.note; };
const overlaps = (d, b) => blocksOn(d).find(x => x.id !== b.id && toMin(x.from) < toMin(b.from) + b.mins && toMin(b.from) < toMin(x.from) + x.mins);

export const actions = {
  day: el => { closeSheet(); if (S.ui.tab !== 'day') S.ui.dayBack = S.ui.tab; S.ui.tab = 'day'; S.ui.dvDay = el?.dataset?.d || today(); return () => setTimeout(scrollToFocus, 30); },
  'dv-go': el => { S.ui.dvDay = el.dataset.d; return () => setTimeout(scrollToFocus, 30); },
  'dv-mode': el => { S.ui.dvMode = el.dataset.v; return () => setTimeout(scrollToFocus, 30); },
  'dv-move': el => {
    const d = S.ui.dvDay || today(), list = S.blocks?.[d] || [], b = list.find(x => x.id === el.dataset.id); if (!b) return;
    const was = { d, list: JSON.parse(JSON.stringify(list)) }, tmr = addDays(d, 1);
    let s = d === today() ? freeAt(d, b.mins, nowMin() + 5, 1440, b.id) : null, to = d;
    if (s == null) { to = tmr; s = freeAt(tmr, b.mins, toMin(b.from), 1440, null) ?? freeAt(tmr, b.mins, 7 * 60, 1440, null); }
    if (s == null) { toast(`No free ${mins(b.mins)} left today or tomorrow`); return; }
    const wasT = S.blocks[tmr] ? JSON.parse(JSON.stringify(S.blocks[tmr])) : null;
    S.blocks[d] = list.filter(x => x.id !== b.id);
    (S.blocks[to] ||= []).push({ ...b, from: hhmm(s) });
    if (!S.blocks[d].length) delete S.blocks[d];
    save();
    toast(`${KIND[b.kind]} moved to ${to === d ? '' : 'tomorrow '}${clock(s)}–${clock(s + b.mins)}`, () => { S.blocks[d] = was.list; if (wasT) S.blocks[tmr] = wasT; else delete S.blocks[tmr]; save(); });
  },
  'dv-auto': el => {
    const d = el.dataset.d || S.ui.dvDay || today(), was = S.blocks?.[d] ? JSON.parse(JSON.stringify(S.blocks[d])) : null;
    const r = autoPlan(d, metrics());
    if (!r.out.length) {
      if (r.named) { save(); toast(`Named the lectures in ${r.named} block${r.named > 1 ? 's' : ''}`, () => { if (was) S.blocks[d] = was; else delete S.blocks[d]; save(); }); return; }
      toast(r.left ? `No free time left${d === today() ? ' today' : ''} before 11:30 pm` : 'Already planned'); return;
    }
    save();
    const tot = r.out.reduce((a, b) => a + b.mins, 0);
    toast(`${r.out.length} block${r.out.length > 1 ? 's' : ''} planned · ${mins(tot)}${r.left ? ` · ${mins(r.left)} didn't fit before 11:30 pm` : ''}`, () => { if (was) S.blocks[d] = was; else delete S.blocks[d]; save(); });
  },
  'dv-new': el => {
    const at = Math.min(1410, el.dataset.at != null && el.dataset.at !== '' ? +el.dataset.at : 19 * 60), d = S.ui.dvDay || today();
    // Start with the day's planned lectures that no other block has taken, sized to fit them.
    const taken = new Set(blocksOn(d).flatMap(x => x.ids || []));
    const own = (S.plan[d] || []).filter(id => BY[id] && !prog(id).fr), ids = own.length ? own.filter(id => !taken.has(id)) : lecturesFor(d).filter(id => !taken.has(id)).slice(0, 2);
    ed = { isNew: true, d, b: { id: uid(), from: hhmm(at), mins: lecFit(ids) || 60, kind: 'lectures', ids } };
    openSheet(sheet);
  },
  'dv-edit': el => { const d = S.ui.dvDay || today(); ed = { d, b: JSON.parse(JSON.stringify(blocksOn(d).find(x => x.id === el.dataset.id))) }; openSheet(sheet); },
  'dv-kind': el => { keep(); if (ed.b.kind !== el.dataset.v) { ed.subPick = null; if (el.dataset.v !== 'lectures') delete ed.b.ids; if (el.dataset.v !== 'revision') delete ed.b.revs; if (el.dataset.v === 'lectures' || el.dataset.v === 'revision') delete ed.b.subj; } ed.b.kind = el.dataset.v; },
  'dv-len': el => { keep(); ed.b.mins = +el.dataset.v; ed.manualLen = true; },
  'dv-alarm': el => { keep(); if (el.dataset.v === '') delete ed.b.alarm; else ed.b.alarm = +el.dataset.v; },
  'dv-sub': el => { keep(); ed.subPick = el.dataset.v && ed.subPick !== el.dataset.v ? el.dataset.v : null; },
  'dv-subj': el => { keep(); if (el.dataset.v) ed.b.subj = el.dataset.v; else delete ed.b.subj; },
  'dv-rev': el => {
    keep(); const s = new Set(ed.b.revs || []); s.has(el.dataset.v) ? s.delete(el.dataset.v) : s.add(el.dataset.v); ed.b.revs = [...s]; if (!ed.b.revs.length) delete ed.b.revs;
    // Its length follows the revisions picked (their usual time), until you set a length yourself.
    if (!ed.manualLen && ed.b.revs?.length) ed.b.mins = revFit(ed.b.revs);
    const sj = [...new Set((ed.b.revs || []).map(r => revOf(r)?.v.subject).filter(Boolean))]; if (sj.length === 1) ed.b.subj = sj[0]; else delete ed.b.subj;
  },
  'dv-lec': el => {
    keep(); const s = new Set(ed.b.ids || []); s.has(el.dataset.v) ? s.delete(el.dataset.v) : s.add(el.dataset.v); ed.b.ids = [...s];
    // The block's length follows the lectures picked (runtime ÷ your speed), until you set a length yourself.
    if (!ed.manualLen && ed.b.ids.length) ed.b.mins = lecFit(ed.b.ids);
    const sj = [...new Set(ed.b.ids.map(id => BY[id]?.subject).filter(Boolean))]; if (sj.length === 1) ed.b.subj = sj[0]; else delete ed.b.subj;
  },
  'dv-save': () => {
    keep();
    ed.err = '';
    if (!/^\d{2}:\d{2}$/.test(ed.b.from)) { ed.err = 'Pick a start time.'; return; }
    if (toMin(ed.b.from) + ed.b.mins > 1440) { ed.err = 'That runs past midnight: plan the rest on the next day.'; return; }
    const clash = overlaps(ed.d, ed.b);
    if (clash) { ed.err = `Overlaps your ${KIND[clash.kind]} block at ${clock(toMin(clash.from))}–${clock(toMin(clash.from) + clash.mins)}. Pick another time or length.`; return; }
    const list = (S.blocks ||= {})[ed.d] = (S.blocks[ed.d] || []).filter(x => x.id !== ed.b.id);
    // A lecture picked here leaves any other block it was in: never the same lecture twice.
    const mineIds = new Set(ed.b.ids || []);
    for (const x of list) if (x.ids?.some(id => mineIds.has(id))) { x.ids = x.ids.filter(id => !mineIds.has(id)); x.pick = 1; if (!x.ids.length) delete x.ids; }
    if (ed.b.kind === 'lectures') ed.b.pick = 1; // picked by hand: automatic naming leaves it alone
    list.push(ed.b); save(); closeSheet();
    toast(`${blockTitle(ed.b)} ${clock(toMin(ed.b.from))}–${clock(toMin(ed.b.from) + ed.b.mins)} planned${ed.b.revs?.length ? ` · ${ed.b.revs.length} revision${ed.b.revs.length > 1 ? 's' : ''}` : ''}`);
  },
  'dv-del': () => {
    const d = ed.d, was = S.blocks[d];
    S.blocks[d] = was.filter(x => x.id !== ed.b.id); if (!S.blocks[d].length) delete S.blocks[d];
    save(); closeSheet(); toast('Block removed', () => { S.blocks[d] = was; save(); });
  },
  // Starts what the block holds: its next lecture (named, or the one it was given), its next
  // revision, or a Focus session of its own kind.
  'dv-start': () => {
    const b = ed.b, d = ed.d; closeSheet();
    if (b.kind === 'lectures') { const id = [...(b.ids || []), ...(blockLectures(d).get(b.id) || [])].find(x => BY[x] && !prog(x).fr); if (id) { startLecture(id); return; } }
    if (b.kind === 'revision') { const r = (b.revs || []).map(x => String(x).split(':')).find(([id, k]) => BY[id] && k && !prog(id)[k]); if (r) { import('./revise.js').then(m => m.openRevise(r[0])); return; } }
    import('./focus.js').then(f => FOCUS_KINDS.some(([k]) => k === b.kind) ? f.openWith(b.kind) : f.openFocus());
  },
  'pf-zoom': el => { S.ui.pfZoom = Math.max(0, Math.min(3, zoomI() + +el.dataset.v)); save(); },
  'dp-tick': el => {
    const d = el.dataset.d, k = el.dataset.k, x = dpFlow(d).find(y => y.k === k); if (!x) return;
    const was = JSON.stringify(S.dpTicks || []); dpTick(d, k, x.done ? 'undo' : 'done');
    toast(`${x.done ? `${x.n}: not done` : `✓ ${x.n}`} · DayPulse gets it on its next sync`, () => { S.dpTicks = JSON.parse(was); save(); });
  },
  'dp-ord': el => {
    const d = el.dataset.d, k = el.dataset.k, x = dpFlow(d).find(y => y.k === k); if (!x) return;
    const was = JSON.stringify(S.dpTicks || []); dpTick(d, k, 'ord');
    toast(`🛵 Ordered · ${x.n}`, () => { S.dpTicks = JSON.parse(was); save(); });
  },
  'dv-copy': el => {
    const d = el.dataset.d, from = addDays(d, -1), src = blocksOn(from);
    if (!src.length) { toast(`Nothing planned on ${fmtDow(from)}`); return; }
    const was = S.blocks?.[d];
    // Lectures still unwatched stay named; revisions already done aren't copied again.
    const keep = b => ({ ...b, id: uid(), ids: (b.ids || []).filter(id => BY[id] && !prog(id).fr), ...(b.revs ? { revs: b.revs.filter(x => { const [id, k] = String(x).split(':'); return BY[id] && k && !prog(id)[k]; }) } : {}) });
    const mine = blocksOn(d), add = src.map(keep).filter(b => !mine.some(x => toMin(x.from) < toMin(b.from) + b.mins && toMin(b.from) < toMin(x.from) + x.mins));
    if (!add.length) { toast('Those times are already planned'); return; }
    (S.blocks ||= {})[d] = [...mine, ...add]; save();
    toast(`Copied ${add.length} block${add.length > 1 ? 's' : ''} from ${fmtDow(from)}`, () => { if (was) S.blocks[d] = was; else delete S.blocks[d]; save(); });
  },
};
function startLecture(id) {
  const btn = document.createElement('button'); btn.dataset.act = 'study-now'; btn.dataset.id = id; btn.hidden = true;
  document.body.append(btn); btn.click(); btn.remove();
}
function scrollToFocus() {
  const d = S.ui.dvDay || today(), now = document.getElementById('dv-now');
  const first = document.querySelector('.dv-blk, .pf-i');
  const target = document.querySelector('.pf-cur') || now || first;
  if (target && document.querySelector('.pf-list')) { const r = target.getBoundingClientRect(); if (r.top > innerHeight - 180) window.scrollTo({ top: r.top + scrollY - 240, behavior: 'auto' }); return; }
  if (!target) { const tl = document.querySelector('.dv-tl'); if (tl) window.scrollTo({ top: tl.getBoundingClientRect().top + scrollY + 7 * 60 * PX - 120 }); return; }
  window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - 220, behavior: 'auto' });
}

// Today's hero: the block you're in, or the next one today, with one tap that starts the right
// thing: a lecture timer, the next revision due, or a Focus session of the block's kind. Hidden
// while a lecture timer or Focus session is already running (their pills show instead).
export function nowStrip(nextId, dueId) {
  if (S.watch || S.focus?.startedAt) return '';
  const t = today(), n = new Date(), nowM = n.getHours() * 60 + n.getMinutes();
  const b = blocksOn(t).find(x => toMin(x.from) + x.mins > nowM);
  if (!b) return '';
  const a = toMin(b.from), e = Math.min(1440, a + b.mins), live = a <= nowM;
  // What "Start" means for this block.
  const { act, what, lbl } = startOf(b, nextId, dueId);
  // In a block with no study timed since it began: say how late you are.
  let late = 0;
  if (live) { const act2 = actual(t); late = act2.timed.some(x => x.b > a && x.a <= nowM) ? 0 : nowM - a; }
  return `<div class="now-strip${live ? ' live' : ''}${late >= 10 ? ' late' : ''}">
    <button class="ns-main" data-act="day"><span class="ns-k">${live ? (late >= 10 ? `Now · ${mins(late)} in, not started` : `Now · until ${clock(e)}`) : `Next at ${clock(a)} · in ${mins(a - nowM)}`}</span>
      <span class="ns-t">${h(KIND[b.kind] || 'Study')} <span class="faint">· ${what}</span></span></button>
    ${act ? `<button class="btn small-btn${live ? ' primary' : ''}" ${act}>${lbl}</button>` : ''}
  </div>`;
}

export function todayCard() {
  const t = today(), b = blocksOn(t), n = new Date(), nowM = n.getHours() * 60 + n.getMinutes();
  const next = b.find(x => toMin(x.from) + x.mins > nowM);
  const total = b.reduce((a, x) => a + x.mins, 0);
  return `<button class="card tomorrow" data-act="day"><span class="rbadge" style="--h:190">🗓</span>
    <span class="grow"><span class="t">Your day</span><span class="s">${next ? `${toMin(next.from) <= nowM ? 'Now' : `Next at ${clock(toMin(next.from))}`}: ${h(KIND[next.kind])} for ${mins(next.mins)}` : total ? `${mins(total)} planned today, all past` : 'Plan today’s study hours on a timeline'}</span></span><span class="faint">›</span></button>`;
}
