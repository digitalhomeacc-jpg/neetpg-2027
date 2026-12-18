// Revision sessions (active recall + countdown from your notes) and quick logging for any day
// you choose to revise a finished subject or single topic from notes.
import {
  S, VIDS, SUBJECTS, BY, PASSES, PLABEL, RATINGS, save, today, revInfo, nextPass, passBudget, roundTo, revCount, ankiQuery, vTags, REASONS,
  h, mins, plural, fmtDay, subjDot,
} from '../core.js';
import { openSheet, closeSheet, seg, toast, haptic } from '../ui.js';
import { playSfx } from '../sfx.js';
import { pinBox } from './pins.js';

let ctx = null; // { id, k, step, dump, q, startedAt, elapsed, running }
let logCtx = null; // { mode: 'subject' | 'topic', subject, video, mins, date }
let timer = null;
const reasonName = Object.fromEntries(REASONS);

const elapsed = () => ctx.elapsed + (ctx.running ? (Date.now() - ctx.startedAt) / 1000 : 0);
const clock = sec => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function tick() {
  const el = document.getElementById('rv-clock'); if (!el || !ctx) return;
  const r = revInfo(BY[ctx.id]); if (!r) return;
  const left = r.budget * 60 - elapsed();
  el.textContent = left >= 0 ? clock(left) : `+${clock(-left)}`;
  el.classList.toggle('over', left < 0);
  const bar = document.getElementById('rv-bar');
  if (bar) bar.style.width = `${Math.min(100, (elapsed() / (r.budget * 60)) * 100)}%`;
}

function topics(v) {
  if (v.chapters?.length) return v.chapters.map(c => c[1]);
  return v.notes ? v.notes.split(/,\s*|\s+&\s+|;\s*/).map(x => x.trim()).filter(Boolean) : [];
}

function body() {
  const v = BY[ctx.id], r = revInfo(v), totalRevs = revCount();
  if (!r?.k) return `<h3>${h(v.title)}</h3><p class="muted">All ${totalRevs} revision${totalRevs > 1 ? 's are' : ' is'} done.</p>`;
  const n = PASSES.indexOf(r.k);
  const steps = ['Recall', 'Check', 'Revise'];
  const si = { recall: 0, rate: 1, timer: 2, log: 2 }[ctx.step];
  const head = `<div class="rv-steps">${steps.map((s, i) => `<span class="${i === si ? 'on' : i < si ? 'done' : ''}">${i + 1}. ${s}</span>`).join('')}</div>
    <h3>${h(v.title)}</h3>
    <div class="sub num">${subjDot(v.subject)}${h(v.subject)} · Revision ${n} of ${totalRevs} · ${mins(r.budget)} limit${r.overdue > 0 ? ` · <span class="bad-t">${r.overdue}d overdue</span>` : ''}</div>`;

  if (ctx.step === 'recall') {
    return `${head}
      <div class="recall-card">
        <div class="rc-k">Active recall</div>
        <p>Before opening your notes, write or say out loud everything you remember about this topic. Key facts, numbers, drugs of choice, classic presentations.</p>
      </div>
      <div class="field"><label for="rv-dump">Brain dump (optional, only you see it)</label>
        <textarea id="rv-dump" class="inp" rows="5" placeholder="Type what comes to mind…">${h(ctx.dump)}</textarea>
        <p class="hint">Faster: tap the 🎤 on the keyboard and say it out loud.</p></div>
      <button class="btn primary block" data-act="rv-reveal">I've recalled what I can · show the topics</button>`;
  }

  if (ctx.step === 'rate') {
    const ms = S.mistakes.filter(x => x.video === v.id && !x.done);
    const tp = topics(v);
    return `${head}
      ${ctx.dump ? `<div class="field"><span class="lbl">What you recalled</span><div class="dump">${h(ctx.dump)}</div></div>` : ''}
      <div class="field"><span class="lbl">What this topic covers</span>
        ${tp.length ? `<ul class="topics">${tp.map(t => `<li>${h(t)}</li>`).join('')}</ul>` : '<p class="small muted">No topic list for this entry yet.</p>'}</div>
      ${S.notes[v.id] ? `<div class="field"><span class="lbl">Your notes</span><div class="dump">${h(S.notes[v.id])}</div></div>` : ''}
      <div class="field"><span class="lbl">Missed something important?</span>${pinBox(v.id)}</div>
      ${ms.length ? `<div class="field"><span class="lbl">Your open mistakes here</span><ul class="topics bad">${ms.map(x => `<li>${h(x.note || 'No note')} ${reasonName[x.reason] ? `<span class="faint">· ${reasonName[x.reason]}</span>` : ''}</li>`).join('')}</ul></div>` : ''}
      <div class="field"><span class="lbl">How much did you recall?</span>
        <div class="rate">${RATINGS.map(([q, l]) => `<button data-act="rv-rate" data-v="${q}" class="q${q}"><b>${l}</b><span>${['Next one sooner', 'A bit sooner', 'On schedule', 'Later'][q - 1]}</span></button>`).join('')}</div></div>`;
  }

  if (ctx.step === 'log') {
    return `${head}
      <div class="field"><label for="rv-min">How long did this note revision take? Over the limit is fine, enter the real time.</label>
        <div class="row"><input id="rv-min" class="inp num" type="number" inputmode="numeric" min="1" value="${ctx.spent}" style="max-width:120px"><span class="muted">minutes · limit ${mins(r.budget)}</span></div>
        <div class="chips" style="margin-top:10px">${[-5, -1, 1, 5, 10, 15, 30].map(d => `<button class="chip" data-act="rv-time" data-v="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>
        <p class="hint">${ctx.elapsed >= 45 ? `From the timer: ${mins(ctx.elapsed / 60)}.` : 'The timer wasn’t used, so this starts at the limit. Change it to what it really took.'}</p></div>
      <button class="btn primary block" data-act="rv-save">Save ${r.k.toUpperCase()}</button>`;
  }
  const left = r.budget * 60 - elapsed();
  return `${head}
    <div class="timer">
      <div id="rv-clock" class="clock num${left < 0 ? ' over' : ''}">${left >= 0 ? clock(left) : `+${clock(-left)}`}</div>
      <div class="bar-line"><i id="rv-bar" style="width:${Math.min(100, (elapsed() / (r.budget * 60)) * 100)}%"></i></div>
      <p class="small muted">Revise from your notes — focus on what you missed or were unsure of, and stop when the time's up.</p>
    </div>
    <div class="btns">
      <button class="btn${ctx.running ? '' : ' primary'}" data-act="rv-toggle">${ctx.running ? 'Pause' : elapsed() ? 'Resume' : 'Start timer'}</button>
      <button class="btn${ctx.running || elapsed() ? ' primary' : ''}" data-act="rv-finish">Finish revision</button>
    </div>
    ${vTags(v).length ? `<div class="spacer"></div><button class="btn block" data-act="copy" data-q="${h(ankiQuery([v], false))}">Copy Anki search for this topic</button>` : ''}`;
}

function reviseGuard() {
  if (!ctx) return null;
  const dumpEl = document.getElementById('rv-dump');
  if (dumpEl) ctx.dump = dumpEl.value;
  const dump = (ctx.dump || '').trim();
  const active = ctx.running || elapsed() >= 5;
  if (active) return { title: 'Discard revision?', body: 'A revision timer is running. Closing now discards this session without saving.', ok: 'Discard', danger: true };
  if (dump) return { title: 'Discard recall notes?', body: 'You have an unsaved brain dump in this revision.', ok: 'Discard', danger: true };
  return null;
}

export function openRevise(id) {
  logCtx = null;
  ctx = { id, step: 'recall', dump: '', q: null, startedAt: 0, elapsed: 0, running: false };
  clearInterval(timer); timer = setInterval(tick, 500);
  openSheet(body, { guard: reviseGuard });
}

// Topics of a subject eligible for their next revision round: watched topics that still have a pass left.
function subjEligible(subj) {
  const all = VIDS.filter(v => v.subject === subj);
  const watched = all.filter(v => S.progress[v.id]?.fr);
  const withNext = watched.map(v => ({ v, k: nextPass(S.progress[v.id] || {}) })).filter(x => x.k && x.k !== 'fr');
  if (!withNext.length) return { all, watched, items: [], k: null, limit: 0 };
  // Lowest undone revision pass across watched topics of this subject (so R1 finishes before R2).
  const minIdx = Math.min(...withNext.map(x => PASSES.indexOf(x.k)));
  const k = PASSES[minIdx];
  const items = withNext.filter(x => x.k === k).map(x => x.v);
  const limit = items.reduce((a, v) => a + passBudget(v, k, logCtx?.date || today()), 0);
  return { all, watched, items, k, limit };
}

function logBody() {
  if (!SUBJECTS.length) return `<h3>Log a revision</h3><p class="muted">No topics in your plan yet.</p>`;
  const subj = SUBJECTS.includes(logCtx.subject) ? logCtx.subject : SUBJECTS[0];
  logCtx.subject = subj;
  const info = subjEligible(subj);
  const topicOpts = info.watched.map(v => {
    const k = nextPass(S.progress[v.id] || {});
    return k && k !== 'fr' ? { v, k, lim: passBudget(v, k, logCtx.date) } : null;
  }).filter(Boolean);
  if (logCtx.mode === 'topic' && (!logCtx.video || !topicOpts.some(x => x.v.id === logCtx.video))) {
    logCtx.video = topicOpts[0]?.v.id || '';
  }
  const picked = topicOpts.find(x => x.v.id === logCtx.video) || topicOpts[0] || null;
  const defMins = logCtx.mode === 'topic' ? (picked?.lim || 20) : (info.limit || 60);
  return `<h3>Log a revision</h3>
    <div class="sub">Revised from your notes today or earlier? Record it here any day.</div>
    <div class="field"><span class="lbl">Scope</span>${seg('lr-mode', [['subject', 'Subject'], ['topic', 'Single topic']], logCtx.mode)}</div>
    <div class="field"><label for="lr-subj">Subject</label>
      <select id="lr-subj" class="inp">${SUBJECTS.map(s => {
        const st = subjEligible(s);
        const tag = !st.watched.length ? 'not watched yet' : !st.k ? `all ${revCount()} done` : `${st.k.toUpperCase()} · ${st.items.length}/${st.all.length} topics`;
        return `<option value="${h(s)}"${s === subj ? ' selected' : ''}>${h(s)} (${tag})</option>`;
      }).join('')}</select></div>
    ${!info.watched.length
      ? `<p class="small warn-t">No watched videos in ${h(subj)} yet. Mark its videos watched first, then log revisions from your notes.</p>`
      : !info.k
      ? `<p class="small good-t">All ${plural(revCount(), 'revision')} are already logged for the watched topics of ${h(subj)}.</p>`
      : logCtx.mode === 'topic'
      ? `<div class="field"><label for="lr-vid">Topic</label>
          <select id="lr-vid" class="inp">${topicOpts.map(x => `<option value="${x.v.id}"${x.v.id === picked?.v.id ? ' selected' : ''}>${h(x.v.title)} (${x.k.toUpperCase()} · ${mins(x.lim)} limit)</option>`).join('')}</select></div>
         <div class="field"><label for="lr-min">Minutes spent with your notes</label>
          <input id="lr-min" class="inp num" type="number" inputmode="numeric" min="1" max="600" value="${logCtx.mins ?? defMins}">
          <p class="hint">Limit for ${picked.k.toUpperCase()} is ${mins(picked.lim)}.</p></div>
         <div class="field"><label for="lr-date">On</label><input id="lr-date" class="inp" type="date" value="${logCtx.date}" max="${today()}"></div>
         <button class="btn primary block" data-act="lr-save">Save ${picked.k.toUpperCase()} · ${h(picked.v.title)}</button>`
      : `<div class="field"><label for="lr-min">Total minutes spent revising ${h(subj)} notes</label>
          <input id="lr-min" class="inp num" type="number" inputmode="numeric" min="1" max="2400" value="${logCtx.mins ?? defMins}">
          <p class="hint">Logs <b>${info.k.toUpperCase()}</b> across ${info.items.length === info.all.length ? `all ${info.all.length}` : `${info.items.length} watched (of ${info.all.length})`} topics of ${h(subj)}, split in proportion to topic length (combined limit ${mins(info.limit)}).</p></div>
         <div class="field"><label for="lr-date">On</label><input id="lr-date" class="inp" type="date" value="${logCtx.date}" max="${today()}"></div>
         <button class="btn primary block" data-act="lr-save">Save ${info.k.toUpperCase()} for ${h(subj)} (${plural(info.items.length, 'topic')})</button>`}`;
}

export function openLogRev({ subject = null, video = null } = {}) {
  clearInterval(timer); ctx = null;
  const defSubj = subject || (video && BY[video]?.subject) || SUBJECTS.find(s => subjEligible(s).k) || SUBJECTS[0];
  logCtx = { mode: video ? 'topic' : 'subject', subject: defSubj, video: video || '', mins: null, date: today() };
  openSheet(logBody);
}

export const actions = {
  'revise': el => openRevise(el.dataset.id),
  'log-rev': el => openLogRev({ subject: el.dataset.subj || null, video: el.dataset.id || null }),
  'lr-mode': el => { logCtx.mode = el.dataset.v; logCtx.mins = null; },
  'lr-save': () => {
    const d = document.getElementById('lr-date')?.value || today();
    const total = Math.round(+document.getElementById('lr-min')?.value);
    if (d > today()) { toast("That day hasn't come yet"); return; }
    if (!(total >= 1 && total <= 2400)) { toast('Enter the minutes spent revising'); return; }
    const stamp = d === today() ? { t: new Date().toISOString() } : {};
    if (logCtx.mode === 'topic') {
      const id = document.getElementById('lr-vid')?.value || logCtx.video, v = BY[id];
      if (!v) return;
      const k = nextPass(S.progress[id] || {});
      if (!k || k === 'fr') return;
      (S.progress[id] ||= {})[k] = { d, m: total, ...stamp };
      save(); closeSheet(); playSfx('tick');
      toast(`${PLABEL[k]} logged for ${v.title} (${mins(total)})`, () => { delete S.progress[id][k]; save(); });
      return;
    }
    const info = subjEligible(logCtx.subject);
    if (!info.k || !info.items.length) return;
    const weights = info.items.map(v => Math.max(1, v.mins));
    const sumW = weights.reduce((a, x) => a + x, 0);
    const shares = roundTo(weights.map(w => (w / sumW) * total), total);
    const ids = info.items.map(v => v.id), k = info.k, subj = logCtx.subject;
    ids.forEach((id, i) => { (S.progress[id] ||= {})[k] = { d, m: shares[i], ...stamp }; });
    save(); closeSheet(); playSfx('tick');
    toast(`${PLABEL[k]} logged for ${subj} (${plural(ids.length, 'topic')} · ${mins(total)})`, () => {
      for (const id of ids) if (S.progress[id]) delete S.progress[id][k];
      save();
    });
  },
  'rv-reveal': () => { ctx.dump = document.getElementById('rv-dump')?.value.trim() || ''; ctx.step = 'rate'; },
  'rv-rate': el => { ctx.q = +el.dataset.v; ctx.step = 'timer'; ctx.startedAt = Date.now(); ctx.first = Date.now(); ctx.breaks = 0; ctx.running = true; haptic('log'); },
  'rv-toggle': () => {
    if (ctx.running) { ctx.elapsed = elapsed(); ctx.running = false; ctx.breaks = (ctx.breaks || 0) + 1; }
    else { ctx.startedAt = Date.now(); ctx.running = true; }
    haptic(ctx.running ? 'start' : 'stop');
  },
  'rv-finish': () => {
    const r = revInfo(BY[ctx.id]);
    ctx.elapsed = elapsed(); ctx.running = false;
    ctx.spent = ctx.elapsed >= 45 ? Math.round(ctx.elapsed / 60) : r.budget;
    ctx.step = 'log';
    haptic('done');
  },
  'rv-time': el => { const i = document.getElementById('rv-min'); ctx.spent = Math.max(1, (+i.value || 0) + +el.dataset.v); },
  'rv-save': () => {
    const v = BY[ctx.id], r = revInfo(v), totalRevs = revCount();
    const spent = Math.max(1, Math.round(+document.getElementById('rv-min').value || ctx.spent));
    const span = ctx.first ? Math.round((Date.now() - ctx.first) / 60000) : null;
    (S.progress[v.id] ||= {})[r.k] = { d: today(), t: new Date().toISOString(), m: spent, q: ctx.q ?? 3, ...(ctx.breaks && span ? { span, breaks: ctx.breaks } : {}) };
    save(); clearInterval(timer); closeSheet(); playSfx('tick');
    const nx = revInfo(v);
    toast(nx?.k ? `${r.k.toUpperCase()} done in ${mins(spent)}. ${nx.k.toUpperCase()} ${nx.due ? `planned ${fmtDay(nx.due)}` : nx.afterFr ? 'scheduled after first read' : `when the rest of ${v.subject} has had ${r.k.toUpperCase()}`}` : `All ${totalRevs} revision${totalRevs > 1 ? 's' : ''} done for ${v.title}`,
      () => { delete S.progress[v.id][r.k]; save(); });
  },
};

export function onInput(e) {
  if (e.target.id === 'rv-dump' && ctx) { ctx.dump = e.target.value; return true; }
  return false;
}

export function onChange(e) {
  if (!logCtx) return false;
  if (e.target.id === 'lr-subj') { logCtx.subject = e.target.value; logCtx.video = ''; logCtx.mins = null; return 'sheet'; }
  if (e.target.id === 'lr-vid') { logCtx.video = e.target.value; logCtx.mins = null; return 'sheet'; }
  if (e.target.id === 'lr-date') { logCtx.date = e.target.value || today(); return 'sheet'; }
  return false;
}

export function onSheetClose(closedFn) {
  if (!closedFn || closedFn === body) { clearInterval(timer); timer = null; ctx = null; }
  if (!closedFn || closedFn === logBody) { logCtx = null; }
}
