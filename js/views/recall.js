// Recall: the facts you pinned and the points you missed in tests, back in front of you on a spaced
// schedule. A card is due the day after you wrote it, then again after the gap your answer earns
// (Again 1 day, Hard 2 days then ×1.2, Good 3 days then ×2.5, Easy a week then ×4, at most 180 days).
// "Fact: answer" (or —, =, →) splits into a question and its answer; anything else asks you to say
// the fact from its topic. Schedules live in S.recall[cardId] = { due, iv, n, l, last }.
import { S, BY, REASONS, save, today, addDays, h, plural, subjDot, subjHue, fmtDay } from '../core.js';
import { playSfx } from '../sfx.js';
import { sectionH, toast, closeSheet, haptic } from '../ui.js';

const reasonName = Object.fromEntries(REASONS);
const MAX = 20;          // cards in one sitting
const SEC = 15;          // a card takes about this long
const SPLIT = [': ', ' — ', ' – ', ' - ', ' = ', ' → ', ' -> ', ':'];

function split(text) {
  const t = String(text || '').trim();
  for (const s of SPLIT) { const i = t.indexOf(s); if (i >= 3 && i < t.length - s.length - 1) return [t.slice(0, i).trim(), t.slice(i + s.length).trim()]; }
  return [null, t];
}

// Every card you have: pins not yet marked learned, and every mistake with a note.
export function cards(subj = null) {
  const out = [];
  for (const p of S.pins || []) {
    if (p.done || !p.text) continue;
    const v = BY[p.video], [q, a] = split(p.text);
    out.push({ id: 'p:' + p.id, kind: 'pin', q, a, topic: v?.title || '', subj: v?.subject || '', made: p.d || today() });
  }
  for (const x of S.mistakes || []) {
    if (!x.note) continue;
    const [q, a] = split(x.note);
    out.push({ id: 'm:' + x.id, kind: 'mistake', q, a, topic: x.video ? BY[x.video]?.title || '' : '', subj: x.subject || BY[x.video]?.subject || '', made: x.date || today(), why: reasonName[x.reason] || '' });
  }
  return subj ? out.filter(c => (c.subj || 'Other') === subj) : out; // 'Other': cards with no subject
}
const dueOn = c => S.recall?.[c.id]?.due || addDays(c.made, 1);
export function due(subj = null, d = today()) { return cards(subj).filter(c => dueOn(c) <= d).sort((a, b) => dueOn(a).localeCompare(dueOn(b)) || a.id.localeCompare(b.id)); }

// The gap each answer gives, in days.
function nextIv(prev, r) {
  const iv = prev?.iv || 0;
  const n = r === 'again' ? 1 : r === 'hard' ? (iv ? Math.max(1, Math.round(iv * 1.2)) : 2) : r === 'good' ? (iv ? Math.max(iv + 1, Math.round(iv * 2.5)) : 3) : (iv ? Math.max(iv + 2, Math.round(iv * 4)) : 7);
  return Math.min(180, n);
}
const ivTxt = n => n < 7 ? `${n}d` : n < 30 ? `${Math.round(n / 7)}w` : `${Math.round(n / 30)}mo`;

// Today: how many are waiting, with one tap to start.
export function recallCard() {
  const n = due().length;
  if (!n) return '';
  const k = Math.min(n, MAX), m = Math.max(1, Math.round(k * SEC / 60));
  return `<button class="card tomorrow rc-entry" data-act="recall-go"><span class="rbadge" style="--h:265">🧠</span>
    <span class="grow"><span class="t">Recall · ${plural(n, 'card')} due</span><span class="s">Your pins and missed points · about ${m} min${n > MAX ? ` for the first ${MAX}` : ''}</span></span><span class="btn small-btn primary">Start</span></button>`;
}

function start(subj = null) {
  const ids = due(subj).slice(0, MAX).map(c => c.id);
  S.ui.rc = { ids, i: 0, shown: false, again: [], hist: [], tally: { again: 0, hard: 0, good: 0, easy: 0 }, subj };
}

export function view() {
  const R = S.ui.rc, all = cards(), byId = Object.fromEntries(all.map(c => [c.id, c]));
  const t = today();
  // Not in a sitting: what's waiting, by subject, and when the rest come back.
  if (!R || !R.ids) {
    const d = due(), week = all.filter(c => dueOn(c) > t && dueOn(c) <= addDays(t, 7)).length;
    const bySubj = {}; for (const c of d) bySubj[c.subj || 'Other'] = (bySubj[c.subj || 'Other'] || 0) + 1;
    return { title: 'Recall', meta: `${plural(all.length, 'card')} · ${d.length} due`, html: `
  <section class="card rc-home">
    <div class="rc-big num">${d.length}</div><div class="muted">due now${week ? ` · ${week} more this week` : ''}</div>
    ${d.length ? `<button class="btn primary block" data-act="recall-go" style="margin-top:14px">Start ${Math.min(d.length, MAX)} card${Math.min(d.length, MAX) > 1 ? 's' : ''}</button>` : `<p class="hint">${all.length ? 'Nothing due. Come back tomorrow.' : 'Cards come from the facts you pin while watching and the points you write in the mistakes diary.'}</p>`}
  </section>
  ${Object.keys(bySubj).length > 1 ? `${sectionH('By subject', 'tap to recall just one')}<div class="chips">${Object.entries(bySubj).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<button class="chip" data-act="recall-go" data-subj="${h(s)}">${subjDot(s)}${h(s)} <b class="num">${n}</b></button>`).join('')}</div>` : ''}
  <p class="hint" style="margin-top:14px">Write pins and mistakes as <b>question: answer</b> (e.g. <i>DOC for absence seizures: ethosuximide</i>) and the card asks the question. Answer honestly: <b>Again</b> brings it back tomorrow; <b>Good</b> waits 3 days, then longer each time.</p>` };
  }
  // Finished: how it went.
  if (R.i >= R.ids.length) {
    const T = R.tally, n = T.again + T.hard + T.good + T.easy, ok = T.good + T.easy + T.hard;
    const uniq = new Set(R.hist.map(x => x.id)).size, after = all.map(dueOn).filter(d => d > t).sort()[0];
    const tmr = all.filter(c => dueOn(c) <= addDays(t, 1)).length, wk = all.filter(c => dueOn(c) <= addDays(t, 7)).length;
    return { title: 'Recall', meta: 'Done', html: `
  <section class="card ra-done">
    <div class="ra-glow"></div>
    <div class="ra-dk">Session complete</div>
    <div class="ra-dgrid">
      <div><b class="num">${uniq}</b><span>cards reviewed</span></div>
      <div><b class="num">${n ? Math.round(ok / n * 100) : 0}%</b><span>accuracy · ${plural(n, 'answer')}</span></div>
      <div><b class="num">${after ? (after === addDays(t, 1) ? 'Tmrw' : fmtDay(after)) : '—'}</b><span>next due</span></div>
    </div>
    <div class="ra-split"><span class="good-t">${T.good + T.easy} good or easy</span><span class="warn-t">${T.hard} hard</span><span class="bad-t">${T.again} again</span></div>
    <p class="hint">Due tomorrow: ${tmr} · this week: ${wk}.${due().length ? ` ${due().length} still due now.` : ''}</p>
    ${due().length ? '<button class="btn block" data-act="recall-go">Do the next batch</button>' : ''}
    <button class="btn primary block" data-act="recall-end" style="margin-top:8px">Done</button>
  </section>` };
  }
  const c = byId[R.ids[R.i]];
  if (!c) { R.i++; return view(); }
  const st = S.recall?.[c.id], ivs = ['again', 'hard', 'good', 'easy'].map(r => [r, nextIv(st, r)]);
  let streak = 0; for (let k = R.hist.length - 1; k >= 0 && R.hist[k].r !== 'again'; k--) streak++;
  const fresh = R.fresh; R.fresh = false; // a new card arrives face up, without flipping back through the last answer
  const prompt = c.q ? h(c.q) : `What's the fact you ${c.kind === 'pin' ? 'pinned' : 'missed'} here?`;
  const pill = c.subj ? `<span class="ra-subj" style="--h:${subjHue(c.subj)}">${h(c.subj)}</span>` : '';
  const src = `<span class="ra-src ${c.kind}">${c.kind === 'pin' ? 'Pin' : 'Test Mistake'}</span>`;
  return { title: 'Recall', meta: `${R.i + 1} of ${R.ids.length}`, html: `
  <div class="ra-top"><div class="ra-bar"><i style="width:${(R.i / R.ids.length * 100).toFixed(1)}%"></i></div><b class="num">${R.i + 1} / ${R.ids.length}</b>${streak >= 2 ? `<span class="ra-streak num">🔥 ${streak}</span>` : ''}</div>
  <div class="ra-scene">
    <div class="ra-card${R.shown ? ' flipped' : ''}${fresh ? ' ra-enter' : ''}" ${R.shown ? 'data-ra-swipe' : 'data-act="recall-show" role="button" aria-label="Flip the card"'}>
      <div class="ra-face ra-front">
        <div class="ra-tags">${pill}${src}${c.why ? `<span class="ra-why">${h(c.why)}</span>` : ''}</div>
        <div class="ra-q">${prompt}</div>
        ${c.topic ? `<div class="ra-topic">${h(c.topic)}</div>` : ''}
        <div class="ra-meta faint">${st ? `Seen ${plural(st.n, 'time')}${st.l ? ` · forgot ${st.l}×` : ''} · last ${fmtDay(st.last)}` : 'New card'} · tap to flip</div>
      </div>
      <div class="ra-face ra-back">
        ${R.shown ? `<div class="ra-tags">${pill}${src}</div><div class="ra-qs">${prompt}</div><div class="ra-a">${h(c.a)}</div><div class="ra-meta faint">Swipe left: Again · right: Good</div>` : ''}
      </div>
    </div>
  </div>
  ${R.shown ? `<div class="rc-rate">${ivs.map(([r, n]) => `<button class="rc-b ${r}" data-act="recall-rate" data-v="${r}"><b>${r[0].toUpperCase() + r.slice(1)}</b><span>${ivTxt(n)}</span></button>`).join('')}</div>`
    : `<button class="btn primary block rc-show" data-act="recall-show">Show answer</button>`}
  <div class="rc-foot">${R.hist.length ? '<button class="link" data-act="recall-undo">↶ Undo last</button>' : '<span></span>'}<button class="link" data-act="recall-end">End</button></div>` };
}

export const actions = {
  'recall-go': el => {
    closeSheet(); // started from a sheet (Today's card menu): it goes, the cards come up
    start(el?.dataset?.subj || null);
    if (!S.ui.rc.ids.length) { S.ui.rc = null; toast('Nothing due right now'); return; }
    if (S.ui.tab !== 'recall') { S.ui.recallBack = S.ui.tab; S.ui.tab = 'recall'; return 'enter'; }
  },
  'recall': () => { S.ui.rc = null; if (S.ui.tab !== 'recall') { S.ui.recallBack = S.ui.tab; S.ui.tab = 'recall'; } return 'enter'; },
  'recall-show': () => { if (S.ui.rc && !S.ui.rc.shown) { S.ui.rc.shown = true; haptic('log'); playSfx('tick'); } },
  'recall-rate': el => {
    const R = S.ui.rc, id = R?.ids[R.i], r = el.dataset.v; if (!id) return;
    S.recall ||= {};
    const prev = S.recall[id], t = today(), iv = nextIv(prev, r);
    const requeue = r === 'again' && !R.again.includes(id);
    R.hist.push({ id, prev: prev ? { ...prev } : null, i: R.i, len: R.ids.length, r, requeue });
    S.recall[id] = { due: addDays(t, iv), iv, n: (prev?.n || 0) + 1, l: (prev?.l || 0) + (r === 'again' ? 1 : 0), last: t };
    R.tally[r]++;
    // Again: once more at the end of this sitting, so you leave having got it right.
    if (requeue) { R.again.push(id); R.ids.push(id); }
    R.i++; R.shown = false; R.fresh = true; save();
    if (R.i >= R.ids.length) { haptic('done'); playSfx('done'); } else haptic(r === 'again' ? 'log' : 'done');
  },
  'recall-undo': () => {
    const R = S.ui.rc, x = R?.hist.pop(); if (!x) return;
    if (x.prev) S.recall[x.id] = x.prev; else delete S.recall[x.id];
    R.tally[x.r]--; R.ids.length = x.len; if (x.requeue) R.again = R.again.filter(y => y !== x.id);
    R.i = x.i; R.shown = true; R.fresh = true; save(); haptic('undo');
  },
  'recall-end': () => { S.ui.rc = null; S.ui.tab = S.ui.recallBack || 'today'; return 'pop'; },
};

// Swipe a flipped card: left = Again, right = Good. The card follows the finger, tints as it
// crosses the line (with a detent), then flies off and the rating is logged like a tap.
let sw = null;
document.addEventListener('pointerdown', e => {
  const c = e.target.closest('[data-ra-swipe]'); if (!c || e.button > 0) return;
  sw = { c, x0: e.clientX, y0: e.clientY, lock: null, dx: 0, armed: 0, id: e.pointerId };
}, { passive: true });
document.addEventListener('pointermove', e => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
  if (!sw.lock) { if (Math.hypot(dx, dy) < 8) return; sw.lock = Math.abs(dx) > 1.2 * Math.abs(dy) ? 'x' : 'y'; if (sw.lock === 'y') { sw = null; return; } sw.c.classList.add('ra-drag'); }
  sw.dx = dx;
  sw.c.style.setProperty('--dx', `${dx}px`); sw.c.style.setProperty('--rot', `${dx / 22}deg`);
  const armed = dx <= -80 ? -1 : dx >= 80 ? 1 : 0;
  sw.c.classList.toggle('ra-l', dx < -20); sw.c.classList.toggle('ra-r', dx > 20); sw.c.classList.toggle('ra-arm', !!armed);
  if (armed !== sw.armed) { sw.armed = armed; if (armed) haptic('swipeDetent'); }
});
const swEnd = e => {
  if (!sw || e.pointerId !== sw.id) return;
  const { c, lock, armed } = sw; sw = null; if (lock !== 'x') return;
  c.classList.remove('ra-drag');
  if (armed && e.type === 'pointerup') {
    c.classList.add(armed < 0 ? 'ra-fly-l' : 'ra-fly-r');
    setTimeout(() => { document.querySelector(`[data-act="recall-rate"][data-v="${armed < 0 ? 'again' : 'good'}"]`)?.click(); }, 170);
  } else { c.style.removeProperty('--dx'); c.style.removeProperty('--rot'); c.classList.remove('ra-l', 'ra-r', 'ra-arm'); }
};
document.addEventListener('pointerup', swEnd); document.addEventListener('pointercancel', swEnd);
