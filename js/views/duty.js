// Duty: the editor for a day's hospital duty (shifts with times, or just hours), and the ledger of
// where a day's 24 hours went (sleep, duty, study, everything else) that the Day page and Hindsight
// draw. Free time ahead is in the week planner (Plan tab).
import { S, VIDS, PASSES, shiftsOf, dutyHours, dutyOn, shiftMins, passMins, iso, save, h, mins, fmtDow } from '../core.js';
import { openSheet, closeSheet, toast, askPrompt, haptic } from '../ui.js';
import { hoursOf, absent } from './attend.js';

/* ---------- where the day went: sleep, duty, study, everything else ---------- */
const minOfDay = (isoTime, d) => { const t = new Date(isoTime); return iso(t) === d ? t.getHours() * 60 + t.getMinutes() : null; };
// Study blocks with a clock time: each logged lecture, revision or focus session ends at its
// saved time and lasts its real minutes. Ones without a time still count in the total.
function studyOn(d) {
  const blocks = []; let total = 0;
  for (const v of VIDS) for (const k of PASSES) { const x = S.progress[v.id]?.[k]; if (x?.d === d) { const m = passMins(v, x); total += m; const e = x.t ? minOfDay(x.t, d) : null; if (e != null) blocks.push([Math.max(0, Math.round(e - m)), e]); } }
  for (const x of S.sessions) if (x.d === d) { total += x.m; const e = x.t ? minOfDay(x.t, d) : null; if (e != null) blocks.push([Math.max(0, Math.round(e - x.m)), e]); }
  return { blocks, total };
}
export function ledger(d, now = new Date()) {
  const upTo = d === iso(now) ? now.getHours() * 60 + now.getMinutes() : d > iso(now) ? 0 : 1440;
  // Your answer in Attendance wins: no duty on a day you missed or took leave for, and only the
  // hours you gave when you were there for part of the shift.
  const hl = S.health[d] || {}, st = studyOn(d), hx = hoursOf(d), seg = hx && [hx.a, Math.min(1440, hx.a + hx.mins)];
  const du = absent(d) ? { segs: [], untimed: 0, mins: 0, entered: true } : hx ? { segs: [seg], untimed: 0, mins: seg[1] - seg[0], entered: true } : dutyOn(d);
  const slot = new Uint8Array(1440); // 0 other, 1 sleep, 2 duty, 3 study
  const paint = (segs, c) => { for (const [a, b] of segs) for (let i = Math.max(0, Math.round(a)); i < Math.min(upTo, Math.round(b)); i++) if (!slot[i]) slot[i] = c; };
  // Study is drawn before duty, so studying on a quiet shift shows (and counts) as study.
  paint(hl.slp || [], 1); paint(st.blocks, 3); paint(du.segs, 2);
  const placed = [0, 0, 0, 0]; for (let i = 0; i < upTo; i++) placed[slot[i]]++;
  // Totals with no clock times can't be drawn but still count: sleep from the check-in, duty
  // entered as hours, study without a saved time. Everything is capped so the day adds up.
  const sleep = hl.slp ? placed[1] : Math.min(upTo, hl.sleep != null ? Math.round(hl.sleep * 60) : 0);
  const study = Math.min(upTo - sleep, st.total);
  const dutyNet = Math.min(upTo - sleep - study, placed[2] + du.untimed);
  const other = Math.max(0, upTo - sleep - dutyNet - study);
  return { d, upTo, slot, sleep, duty: dutyNet, study, other, free: Math.max(0, upTo - sleep - dutyNet), sleepKnown: hl.sleep != null, night: hl.sleep != null ? Math.round(hl.sleep * 60) : null, timedSleep: !!hl.slp, dutyEntered: du.entered, dutyUntimed: du.untimed > 0 };
}
export function bar(L) {
  // Runs of the same kind → one rectangle each.
  const COL = ['other', 'sleep', 'duty', 'study'], out = [];
  for (let i = 0; i < L.upTo;) { let j = i; while (j < L.upTo && L.slot[j] === L.slot[i]) j++; out.push(`<i class="tl-${COL[L.slot[i]]}" style="left:${(i / 14.4).toFixed(2)}%;width:${((j - i) / 14.4).toFixed(2)}%"></i>`); i = j; }
  return `<div class="tl">${out.join('')}${L.upTo < 1440 ? `<b class="tl-now" style="left:${(L.upTo / 14.4).toFixed(2)}%"></b>` : ''}</div>
    <div class="tl-ticks"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span></div>`;
}
const oneShift = x => `${x.from}–${x.to}${shiftMins(x) + +x.from.slice(0, 2) * 60 + +x.from.slice(3) > 1440 ? ' (next day)' : ''}`;
const dutyLabel = x => x == null ? '' : typeof x === 'number' ? (x ? `${x}h` : 'Off') : shiftsOf(x).map(oneShift).join(', ');

// One tap per shift: the shifts you enter most (learned from your own duty), then common ones.
const COMMON = [['09:00', '17:00'], ['09:00', '21:00'], ['08:00', '14:00'], ['08:00', '20:00'], ['21:00', '09:00'], ['09:00', '09:00']];
const toM = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const ampm = s => { const H = +s.slice(0, 2), M = s.slice(3, 5); return `${H % 12 || 12}${M !== '00' ? `:${M}` : ''}${H < 12 ? 'a' : 'p'}`; };
// Short label for a day's duty: 9a–5p, 9p–9a, 24h, 8h, Off.
export const dutyShort = x => typeof x === 'number' ? (x ? `${x}h` : 'Off') : shiftsOf(x).map(z => shiftMins(z) === 1440 ? '24h' : `${ampm(z.from)}–${ampm(z.to)}`).join(', ');
const shiftName = z => shiftMins(z) === 1440 ? `24h from ${ampm(z.from)}` : `${ampm(z.from)}–${ampm(z.to)}${toM(z.to) <= toM(z.from) ? ' night' : ''}`;
function quickShifts() {
  const n = new Map();
  for (const x of Object.values(S.duty || {})) for (const z of shiftsOf(x)) { const k = `${z.from}|${z.to}`; n.set(k, (n.get(k) || 0) + 1); }
  const mine = [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return [...new Set([...mine, ...COMMON.map(x => x.join('|'))])].slice(0, 8).map(k => { const [from, to] = k.split('|'); return { from, to }; });
}
// Or build one: when it starts and how long it runs.
const STARTS = ['06:00', '07:00', '08:00', '09:00', '10:00', '14:00', '17:00', '20:00', '21:00'];
const LENGTHS = [3, 4, 6, 8, 10, 12, 24];
let edit = null, dAlarm = null, pick = {};
// Set a day's duty and close the editor: one tap and the day is done. Undo puts it back.
function setDay(v) {
  const d = edit, was = S.duty[d];
  if (v == null) delete S.duty[d]; else S.duty[d] = v;
  save(); closeSheet();
  toast(v == null ? `Duty cleared: ${fmtDow(d)}` : `Duty ${fmtDow(d)}: ${dutyLabel(v)}`, () => { if (was === undefined) delete S.duty[d]; else S.duty[d] = was; save(); });
}
// Add a shift to the day (several shifts a day are fine; hours-only duty is replaced by shifts).
function addShift(z) {
  if (dAlarm != null) z.alarm = dAlarm;
  const list = [...shiftsOf(S.duty[edit]), z].sort((a, b) => a.from.localeCompare(b.from));
  setDay(list.length === 1 ? list[0] : list);
}
function addPicked() {
  const b = (toM(pick.from) + pick.len * 60) % 1440, z = { from: pick.from, to: `${String(Math.floor(b / 60)).padStart(2, '0')}:${String(b % 60).padStart(2, '0')}` };
  pick = {}; addShift(z);
}
const ALARMS = [[null, 'None'], [0, 'At start'], [30, '30 min before'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours']];
function editSheet() {
  const x = S.duty[edit], list = shiftsOf(x), last = list[list.length - 1];
  const tm = last ? { from: last.to, to: last.to } : { from: '09:00', to: '17:00' };
  return `<h3>Duty · ${fmtDow(edit)}</h3><div class="sub">${list.length ? 'Add another shift, or remove one.' : 'Tap a shift and you\'re done. One that ends before it starts runs into the next day.'}</div>
    ${list.length ? `<ul class="list mini-list">${list.map((z, i) => `<li class="item"><span class="grow"><b class="num">${h(oneShift(z))}</b> <span class="small muted">· ${mins(shiftMins(z))}${z.alarm != null ? ` · ⏰ ${z.alarm ? `${z.alarm} min before` : 'at start'}` : ''}</span></span><button class="btn small-btn danger" data-act="du-rm" data-i="${i}">Remove</button></li>`).join('')}</ul>` : ''}
    <div class="field"><span class="lbl">Wake-up alarm</span><div class="chips scroll-x">${ALARMS.map(([v, l]) => `<button class="chip" data-act="du-alarm" data-v="${v ?? ''}" aria-pressed="${dAlarm === v}">${l}</button>`).join('')}</div></div>
    <div class="field"><span class="lbl">${list.length ? 'Add a shift' : 'Your shifts'}</span><div class="chips">${quickShifts().map(z => `<button class="chip" data-act="du-preset" data-a="${z.from}" data-b="${z.to}">${shiftName(z)}</button>`).join('')}</div></div>
    <div class="field"><span class="lbl">Or: starts at</span><div class="chips">${STARTS.map(s => `<button class="chip" data-act="du-start" data-v="${s}" aria-pressed="${pick.from === s}">${ampm(s)}</button>`).join('')}</div>
      <span class="lbl" style="margin-top:12px">and runs for</span><div class="chips">${LENGTHS.map(n => `<button class="chip" data-act="du-len" data-v="${n}" aria-pressed="${pick.len === n}">${n}h</button>`).join('')}</div></div>
    <div class="field"><span class="lbl">Exact times</span><div class="row" style="gap:8px"><input id="du-from" class="inp num" type="time" value="${tm.from}"><span class="muted">to</span><input id="du-to" class="inp num" type="time" value="${tm.to}"></div>
      <button class="btn block" data-act="du-save" style="margin-top:10px">Add these times</button></div>
    <div class="field"><span class="lbl">Or just hours, no times</span><div class="chips">${CHIPS.map(c => `<button class="chip" data-act="du-hours" data-v="${c}" aria-pressed="${x === c}">${c === 0 ? 'Off' : `${c}h`}</button>`).join('')}<button class="chip" data-act="duty-other" data-d="${edit}">Other…</button></div></div>
    ${x != null ? '<button class="btn ghost danger block" data-act="du-clear">Clear this day</button>' : ''}`;
}

const CHIPS = [0, 4, 6, 8, 10, 12, 24];

export const actions = {
  // Old links to the Duty screen open the week planner, where duty is entered now.
  'duty-open': () => { closeSheet(); S.ui.tab = 'plan'; return 'enter'; },
  'du-edit': el => { edit = el.dataset.d; pick = {}; dAlarm = S.settings.dutyAlarm === undefined ? 60 : S.settings.dutyAlarm; openSheet(editSheet); },
  'du-alarm': el => { dAlarm = el.dataset.v === '' ? null : +el.dataset.v; S.settings.dutyAlarm = dAlarm; },
  'du-preset': el => { haptic('log'); addShift({ from: el.dataset.a, to: el.dataset.b }); },
  'du-start': el => { pick.from = el.dataset.v; if (pick.len) addPicked(); },
  'du-len': el => { pick.len = +el.dataset.v; if (pick.from) addPicked(); },
  'du-rm': el => {
    const d = edit, was = S.duty[d] ? JSON.parse(JSON.stringify(S.duty[d])) : undefined;
    const list = shiftsOf(S.duty[d]).filter((_, i) => i !== +el.dataset.i);
    if (list.length) S.duty[d] = list.length === 1 ? list[0] : list; else delete S.duty[d];
    save();
    toast(`Shift removed · ${fmtDow(d)}`, () => { if (was === undefined) delete S.duty[d]; else S.duty[d] = was; save(); });
  },
  'du-save': () => {
    const a = document.getElementById('du-from').value, b = document.getElementById('du-to').value;
    if (!/^\d{2}:\d{2}$/.test(a) || !/^\d{2}:\d{2}$/.test(b)) { toast('Pick both times'); return; }
    addShift({ from: a, to: b });
  },
  'du-hours': el => { haptic('log'); setDay(+el.dataset.v); },
  'du-clear': () => { haptic('log'); setDay(null); },
  'duty-other': async el => {
    const d = el.dataset.d, cur = dutyHours(S.duty[d]); // a day with shift times holds { from, to }, not hours
    const v = await askPrompt({
      title: 'Duty hours',
      body: `${fmtDow(d)} · enter hours between 0 and 24.`,
      value: cur == null ? '' : String(Math.round(cur * 10) / 10),
      placeholder: '0–24',
      type: 'number', inputmode: 'decimal', min: 0, max: 24, step: 0.5, ok: 'Save',
      validate: raw => {
        if (String(raw).trim() === '') return 'Enter hours between 0 and 24';
        const n = Math.round(+raw * 2) / 2;
        return n >= 0 && n <= 24 ? '' : 'Enter hours between 0 and 24';
      },
    });
    if (v == null) return;
    const n = Math.round(+v * 2) / 2;
    edit = d; setDay(n);
    document.dispatchEvent(new Event('pg27:render'));
  },
};
