// Video panels: quick "mark watched" and the full detail with passes, Anki tags and mistakes.
import { S, BY, PASSES, PLABEL, prog, save, today, h, mins, sp, fmtDay, fmtDow, fmtDayLong, subjDot, REASONS, revInfo, passMins, passTimed, estSpeed, passBudget, ratingName, plannedOn } from '../core.js';
import { openSheet, closeSheet, toast, clockTime, askConfirm, haptic } from '../ui.js';
import { playSfx } from '../sfx.js';
import { openMistake } from './tests.js';
import { pinBox } from './pins.js';
import { ankiBlock, chaptersList } from './anki.js';
import { getPack, countFor } from './pyt.js';

let ctx = null; // { id, kind, speed, date }

function body() {
  const v = BY[ctx?.id];
  if (!v) return '<h3>Not in your list</h3><div class="sub">This lecture was removed (here or on another device).</div><button class="btn block" data-act="close">Close</button>';
  const p = prog(v.id), isBtr = v.src === 'btr';
  const head = `<h3>${h(v.title)}</h3>
    <div class="sub num">${subjDot(v.subject)}${h(v.subject)}${isBtr ? ' · CoreBTR' : v.block != null ? ` · Block ${v.block}` : ''} · <button class="link num" data-act="vs-rt">${mins(v.mins)} runtime${S.runtimes[v.id] ? ' (corrected)' : ''} ✎</button></div>
    ${ctx.rt ? `<div class="field rt-edit"><label for="vs-rt">Runtime in ${isBtr ? 'CoreBTR' : 'Marrow'} (minutes)</label>
      <div class="row"><input id="vs-rt" class="inp num" type="number" inputmode="numeric" min="1" max="300" value="${ctx.rtVal ?? Math.round(v.mins)}" style="max-width:110px">
      <button class="btn primary" data-act="vs-rt-save">Save</button><button class="btn ghost" data-act="vs-rt-cancel">Cancel</button></div>
      <p class="hint">Your list says ${mins(v.sheetMins)}.${S.runtimes[v.id] ? ` <button class="link" data-act="vs-rt-reset">Go back to ${mins(v.sheetMins)}</button>` : ''} Revision limits and plans follow the new runtime.</p></div>` : ''}
    ${p.fr ? `<div class="stamp-big">✓ Watched on ${fmtDayLong(p.fr.d)}${p.fr.t ? ` at ${clockTime(p.fr.t)}` : ''} · ${p.fr.m != null ? `${mins(p.fr.m)} studied` : `time not recorded (~${mins(passMins(v, p.fr))} estimated)`}${p.fr.breaks ? `<span class="span-note">across ${mins(p.fr.span)} with ${p.fr.breaks} break${p.fr.breaks > 1 ? 's' : ''}</span>` : ''}</div>` : plannedOn(v.id) ? `<div class="stamp-big plan">Planned for ${fmtDayLong(plannedOn(v.id))}</div>` : ''}`;
  if (ctx.kind === 'mark') {
    return `${head}
      <div class="field"><label for="vs-took">How long did it take? (minutes, pauses and notes included)</label><input id="vs-took" class="inp num" type="number" inputmode="numeric" min="1" max="600" value="${ctx.took ?? ''}" placeholder="e.g. ${Math.round(v.mins / estSpeed())}"></div>
      <div class="field"><label for="vs-date">On</label><input id="vs-date" type="date" value="${ctx.date}" max="${today()}"></div>
      <button class="btn primary block" data-act="vs-confirm">Mark watched</button>
      <p class="hint">Leave the time blank if you don't remember: it's shown as an estimate (~${mins(v.mins / estSpeed())}) and doesn't count toward your real pace. Next time, ▶ Study now times it for you.</p>`;
  }
  const r = revInfo(v);
  const rows = PASSES.map(k => {
    const x = p[k];
    let info, btn = '';
    if (x) {
      const lim = k === 'fr' ? null : passBudget(v, k, x.d);
      const took = passMins(v, x), over = lim && took > lim * 1.15; // over by more than 15%, as on Revisions and Revision times
      info = ctx.editK === k
        ? `<span class="row" style="gap:8px"><input id="vs-min" class="inp num" type="number" inputmode="numeric" min="1" value="${passTimed(x) ? Math.round(took) : ''}" placeholder="~${Math.round(took)}" style="max-width:84px;min-height:38px;padding:6px 10px"> min
            <button class="btn ghost" data-act="vs-time-save" data-k="${k}">Save</button></span>`
        : `<span class="stamp">✓ ${fmtDow(x.d)}${x.t ? ` · ${clockTime(x.t)}` : ''}</span>
           <button class="time-chip${over ? ' over' : ''}" data-act="vs-time" data-k="${k}" aria-label="Edit time">${passTimed(x) ? '' : '~'}${mins(took)}${lim ? ` / ${mins(lim)}` : ''}</button>${k === 'fr' ? (passTimed(x) ? ` · ${sp(Math.round(v.mins / x.m * 100) / 100)} real` : ' · tap to enter the time') : ''}${x.q ? ` · recalled ${ratingName(x.q).toLowerCase()}` : ''}${x.breaks ? ` · <span class="faint">over ${mins(x.span)}, ${x.breaks} break${x.breaks > 1 ? 's' : ''}</span>` : ''}`;
      const latest = PASSES.filter(kk => p[kk]).pop() === k;
      btn = latest ? `<button class="btn ghost danger" data-act="vs-unpass" data-k="${k}">Undo</button>` : '';
    } else if (k === 'fr') {
      info = 'Not watched yet';
      btn = `<button class="btn ghost" data-act="mark" data-id="${v.id}">Mark</button>`;
    } else if (r?.k === k) {
      info = r.waiting
        ? `<span class="faint">${r.afterFr ? 'After first read (from notes)' : `When all of ${h(v.subject)} has had ${k === 'r1' ? 'its first watch' : PASSES[PASSES.indexOf(k) - 1].toUpperCase()}`}</span> · ${mins(r.budget)} limit`
        : `<b class="${r.overdue > 0 ? 'bad-t' : r.overdue === 0 ? 'good-t' : ''}">${r.overdue > 0 ? `${r.overdue}d overdue` : r.overdue === 0 ? 'Due today' : `${r.block ? 'Planned' : 'Due'} ${fmtDay(r.due)}`}</b> · ${mins(r.budget)} limit${r.pulled ? ' · moved up by a mistake' : ''}`;
      btn = `<span class="row" style="gap:4px"><button class="btn ghost small-btn" data-act="vs-log" data-k="${k}">Log</button><button class="btn ghost small-btn" data-act="revise" data-id="${v.id}">Timer</button></span>`;
    } else {
      info = `${mins(passBudget(v, k, today()))} limit`;
    }
    return `<div class="pass${r?.k === k ? ' next' : ''}"><div class="pn">${PLABEL[k]}</div><div class="pd num">${info}</div>${btn}</div>`;
  }).join('');
  const logBox = ctx.logK && r?.k === ctx.logK ? `<div class="field rt-edit"><label for="vs-rev-min">Log ${ctx.logK.toUpperCase()} (from notes)</label>
    <div class="row" style="gap:8px;flex-wrap:wrap">
      <input id="vs-rev-min" class="inp num" type="number" inputmode="numeric" min="1" max="600" value="${ctx.logMin ?? r.budget}" style="max-width:96px"> <span class="small muted">min</span>
      <input id="vs-rev-date" class="inp" type="date" value="${ctx.logDate || today()}" max="${today()}" style="max-width:154px">
      <button class="btn primary small-btn" data-act="vs-log-save" data-k="${ctx.logK}">Save ${ctx.logK.toUpperCase()}</button>
      <button class="btn ghost small-btn" data-act="vs-log-cancel">Cancel</button>
    </div>
    <p class="hint">Limit is ${mins(r.budget)}. Log on any day you revised this topic from your notes.</p></div>` : '';
  const ms = S.mistakes.filter(x => x.video === v.id);
  const reason = Object.fromEntries(REASONS);
  return `${head}
    ${p.fr ? '' : `<button class="btn primary block" data-act="study-now" data-id="${v.id}" style="margin:0 0 14px">▶ Study now</button>`}
    ${getPack() && !isBtr ? `<button class="btn block pyt-btn" data-act="pyt-video" data-id="${v.id}">📚 PYTs & what was asked · ${countFor(v.id)}</button>` : ''}
    ${v.chapters?.length ? chaptersList(v) : v.notes ? `<p class="small" style="margin:0 0 4px">${h(v.notes)}</p>` : ''}
    <div class="field"><label for="v-notes">My notes</label>
      <textarea id="v-notes" class="inp" rows="3" placeholder="High-yield points in your own words. They show up in this topic's recall check.">${h(S.notes[v.id] || '')}</textarea>
      <p class="hint">Saved as you type. Tip: tap the 🎤 on the keyboard to dictate.</p>
      ${pinBox(v.id)}
      ${S.pins.filter(x => x.video === v.id).length ? `<button class="link" data-act="pins" style="margin-top:6px">📌 ${S.pins.filter(x => x.video === v.id).length} pinned from this topic</button>` : ''}</div>
    <div class="field"><span class="lbl">Passes · revisions are from your notes, not videos</span><div class="passes">${rows}</div>${logBox}</div>

    ${!isBtr || v.tags?.length ? ankiBlock(v) : ''}

    <p class="hint">Tap a time to correct it, or tap <b>Log</b> to record a note revision on any day.</p>
    ${(() => { const hs = (S.history || []).filter(e => e.key === `video:${v.id}`).slice(0, 5);
      return hs.length ? `<div class="field"><span class="lbl">Recent history</span><ul class="list mini-list vh">${hs.map(e => `<li class="item"><span class="pill ${e.action === 'undone' ? 'bad' : e.action === 'edit' ? 'warn' : 'good'}">${{ done: 'Done', undone: 'Undone', edit: 'Changed', create: 'Added', delete: 'Deleted' }[e.action] || e.action}</span>
        <span class="grow small">${h(Object.entries(e.after || e.before || {}).filter(([, val]) => val).map(([kk]) => kk).slice(-1)[0] || '')}</span><span class="small faint num">${new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></li>`).join('')}</ul></div>`
        : `<div class="field"><span class="lbl">Recent history</span><p class="small faint" style="margin:0">Nothing recorded yet. Every tick, revision and time change will show here.</p></div>`; })()}
    <div class="btns" style="margin-top:14px"><button class="btn" data-act="times" data-v="${h(v.subject)}">Revision times</button><button class="btn" data-act="hist-open" data-v="video:${v.id}">History</button></div>

    <div class="field"><div class="row"><span class="lbl grow" style="margin:0">Mistakes on this video · ${ms.length}</span>
      <button class="btn ghost" data-act="vs-mistake">+ Log one</button></div>
      ${ms.length ? `<ul class="list mini-list">${ms.map(x => `<li class="item"><span class="pill ${x.done ? '' : 'bad'}">${reason[x.reason] || x.reason}</span>
        <div class="grow small">${h(x.note || 'No note')}</div><span class="small faint">${fmtDay(x.date)}</span></li>`).join('')}</ul>` : ''}
    </div>`;
}

export function openMark(id) { ctx = { id, kind: 'mark', speed: S.settings.speed, date: today() }; openSheet(body); }
export function openVideo(id) { ctx = { id, kind: 'detail', speed: S.settings.speed, editK: null }; openSheet(body); }

const ACTS = {
  'vs-rt': () => { ctx.rt = true; ctx.rtVal = null; return () => document.getElementById('vs-rt')?.select(); },
  'vs-rt-cancel': () => { ctx.rt = false; },
  'vs-rt-save': async () => {
    const v = BY[ctx.id], n = Math.round(+document.getElementById('vs-rt').value);
    if (!(n >= 1 && n <= 300)) { toast('Enter the runtime in minutes'); return; }
    if (n === Math.round(v.mins)) { ctx.rt = false; return; }
    ctx.rtVal = n; // keep the typed number if the panel redraws
    if (!await askConfirm({ title: 'Change runtime?', body: `Change "${v.title}" from ${mins(v.mins)} to ${mins(n)}?\n\nIts revision limits and your plans will use ${mins(n)}.`, ok: 'Change runtime' })) return;
    const was = S.runtimes[v.id];
    if (n === Math.round(v.sheetMins)) delete S.runtimes[v.id]; else S.runtimes[v.id] = n;
    if (ctx) { ctx.rt = false; ctx.rtVal = null; } save();
    toast(`Runtime set to ${mins(n)}`, () => { if (was) S.runtimes[v.id] = was; else delete S.runtimes[v.id]; save(); });
    document.dispatchEvent(new Event('pg27:render'));
  },
  'vs-rt-reset': async () => {
    const v = BY[ctx.id], was = S.runtimes[v.id];
    if (!await askConfirm({ title: 'Reset runtime?', body: `Go back to the sheet's runtime, ${mins(v.sheetMins)}?`, ok: 'Reset' })) return;
    delete S.runtimes[v.id]; if (ctx) ctx.rt = false; save();
    toast(`Runtime back to ${mins(v.sheetMins)}`, () => { S.runtimes[v.id] = was; save(); });
    document.dispatchEvent(new Event('pg27:render'));
  },
  'mark': el => openMark(el.dataset.id),
  'open-video': el => openVideo(el.dataset.id),
  'vs-confirm': () => {
    const d = document.getElementById('vs-date').value || today(), raw = document.getElementById('vs-took').value.trim(), n = Math.round(+raw);
    if (raw && !(n >= 1 && n <= 600)) { toast('Enter the minutes it took (1–600), or leave it blank'); return; }
    if (d > today()) { toast("That day hasn't come yet"); return; }
    (S.progress[ctx.id] ||= {}).fr = { d, ...(raw ? { m: n } : {}), ...(d === today() ? { t: new Date().toISOString() } : {}) };
    save(); const id = ctx.id, title = BY[id].title; closeSheet(); playSfx('tick');
    toast(`Watched: ${title}`, () => { delete S.progress[id].fr; if (!Object.keys(S.progress[id]).length) delete S.progress[id]; save(); });
  },
  'unmark': el => {
    const id = el.dataset.id, p = S.progress[id];
    if (!p?.fr) return;
    // With revisions logged, open the details so only the latest pass can be undone.
    if (Object.keys(PLABEL).slice(1).some(k => p[k])) return openVideo(id);
    const was = p.fr;
    delete p.fr; if (!Object.keys(p).length) delete S.progress[id];
    save();
    toast(`Unmarked: ${BY[id].title}`, () => { (S.progress[id] ||= {}).fr = was; save(); });
  },
  'vs-log': el => { ctx.logK = ctx.logK === el.dataset.k ? null : el.dataset.k; ctx.logDate = today(); ctx.logMin = null; return () => document.getElementById('vs-rev-min')?.select(); },
  'vs-log-cancel': () => { ctx.logK = null; },
  'vs-log-save': el => {
    const id = ctx.id, k = el.dataset.k, v = BY[id];
    const m = Math.round(+document.getElementById('vs-rev-min').value);
    const d = document.getElementById('vs-rev-date').value || today();
    if (!(m >= 1 && m <= 600)) { toast('Enter the minutes spent revising (1–600)'); return; }
    if (d > today()) { toast("That day hasn't come yet"); return; }
    // Not before the pass it follows (R2 after R1, R1 after the first watch).
    const ks = Object.keys(PLABEL), pk = ks[ks.indexOf(k) - 1], pd = pk && S.progress[id]?.[pk]?.d;
    if (pd && d < pd) { toast(`${PLABEL[k]} can't be before ${pk === 'fr' ? 'the first watch' : PLABEL[pk]} (${fmtDay(pd)})`); return; }
    (S.progress[id] ||= {})[k] = { d, m, ...(d === today() ? { t: new Date().toISOString() } : {}) };
    ctx.logK = null; save(); playSfx('tick');
    toast(`${PLABEL[k]} logged for ${v.title} (${mins(m)})`, () => { delete S.progress[id][k]; save(); });
  },
  'vs-time': el => { ctx.editK = el.dataset.k; return () => document.getElementById('vs-min')?.select(); },
  'vs-time-save': el => {
    const k = el.dataset.k, x = S.progress[ctx.id][k], n = Math.round(+document.getElementById('vs-min').value);
    if (n >= 1) { x.m = n; save(); }
    ctx.editK = null;
  },
  'vs-unpass': el => {
    const id = ctx.id, k = el.dataset.k, p = S.progress[id], was = p[k];
    delete p[k]; if (!Object.keys(p).length) delete S.progress[id];
    save();
    toast(`${PLABEL[k]} undone`, () => { (S.progress[id] ||= {})[k] = was; save(); });
  },
  'vs-mistake': () => openMistake({ video: ctx.id, subject: BY[ctx.id].subject }),
};
// Every action on this sheet needs its lecture: one deleted meanwhile does nothing (the sheet says so).
const NEEDS = new Set(Object.keys(ACTS).filter(k => k.startsWith('vs-')));
export const actions = Object.fromEntries(Object.entries(ACTS).map(([k, f]) => [k, NEEDS.has(k) ? (...a) => (ctx && BY[ctx.id] ? f(...a) : undefined) : f]));

let noteTimer, pendingNote = null;
const writeNote = () => { clearTimeout(noteTimer); const x = pendingNote; pendingNote = null; if (!x) return; if (x.val.trim()) S.notes[x.id] = x.val; else delete S.notes[x.id]; save(); };
export function onInput(e) {
  if (e.target.id !== 'v-notes' || !ctx) return false;
  pendingNote = { id: ctx.id, val: e.target.value };
  clearTimeout(noteTimer); noteTimer = setTimeout(writeNote, 500);
  return true;
}
// Closing the sheet (or the page going away) within half a second of typing keeps the last words.
export function onSheetClose() { writeNote(); }
addEventListener('pagehide', writeNote);
