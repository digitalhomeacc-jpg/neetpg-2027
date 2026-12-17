// Close the day: in the evening (or the next morning, if you forgot) a short look at what the day
// was against what it needed, what got in the way, and tomorrow, with one tap to plan it.
// Saved as S.closes[date] = { b: [blocker keys], note, at }. Hindsight counts the blockers.
import { S, VIDS, PASSES, prog, save, today, addDays, metrics, needAtStart, dayNeed, dutyOn, isRest, h, mins, plural, fmtDow, pct } from '../core.js';
import { openSheet, closeSheet, toast } from '../ui.js';
import { qToday } from './focus.js';
import { blocksOn, actual, onPlan } from './dayview.js';

export const BLOCKERS = [['duty', 'Duty ran late'], ['tired', 'Tired / slept badly'], ['phone', 'Phone / reels'], ['late', 'Started late'], ['big', 'Plan too big'],
  ['low', 'Felt low'], ['sick', 'Unwell'], ['people', 'Plans with people'], ['none', 'Nothing: good day']];
const NAME = Object.fromEntries(BLOCKERS);

// The day in numbers: new video against what it needed, revisions, questions, focus, plan kept.
export function dayFacts(d) {
  const m = metrics();
  let fr = 0, rev = 0;
  for (const v of VIDS) { const p = prog(v.id); if (p.fr?.d === d) fr += v.mins; for (const k of PASSES) if (k !== 'fr' && p[k]?.d === d) rev++; }
  const need = d === m.t ? Math.round(m.target) : Math.round(needAtStart(d));
  const study = Math.round((m.byDay[d] || 0) + (m.sessDay[d] || 0));
  const planned = blocksOn(d).reduce((a, b) => a + b.mins, 0);
  const kept = planned ? onPlan(d, actual(d)) : 0;
  return { fr, need, rev, q: qToday(d).q, study, planned, kept, rest: isRest(d) };
}

// Which day wants closing now: today from 8 pm; yesterday until noon if it wasn't closed.
function target() {
  const t = today(), hr = new Date().getHours(), y = addDays(t, -1);
  if (hr >= 20 && !S.closes?.[t]) return t;
  if (hr < 12 && !S.closes?.[y] && S.settings.start <= y) return y;
  return null;
}

export function closeCard() {
  const d = target(); if (!d) return '';
  const f = dayFacts(d), y = d !== today();
  return `<button class="card tomorrow cl-entry" data-act="close-open" data-d="${d}"><span class="rbadge" style="--h:250">🌙</span>
    <span class="grow"><span class="t">Close ${y ? 'yesterday' : 'the day'}</span><span class="s">${mins(f.study)} studied${f.need ? ` · ${mins(f.fr)} of ${mins(f.need)} new video` : ''} · what got in the way, and tomorrow</span></span><span class="faint">›</span></button>`;
}

let cx = null; // { d, b: [], note }
function sheet() {
  const d = cx.d, f = dayFacts(d), t = today(), tmr = addDays(d, 1), N = dayNeed(tmr), du = dutyOn(tmr);
  const ok = f.need ? f.fr >= f.need : f.study > 0;
  const tLabel = d === t ? 'Today' : fmtDow(d), tmrLabel = d === t ? 'Tomorrow' : tmr === t ? 'Today' : fmtDow(tmr);
  const tmrIds = (S.plan[tmr] || []).filter(id => !prog(id).fr);
  return `<h3>Close ${d === t ? 'the day' : fmtDow(d)}</h3>
    <div class="sub">${ok ? '✅ The day did what it needed.' : f.rest ? 'Rest day.' : f.study ? 'Short of what the day needed.' : 'Nothing logged.'}</div>
    <ul class="ins-list">
      <li class="ins-row"><span>New video</span><span class="num"><b class="${f.need && f.fr < f.need ? 'bad-t' : 'good-t'}">${mins(f.fr)}</b>${f.need ? ` of ${mins(f.need)}` : ''}</span></li>
      <li class="ins-row"><span>Revisions</span><span class="num">${f.rev}</span></li>
      <li class="ins-row"><span>Questions</span><span class="num">${f.q}${S.settings.qGoal ? ` of ${S.settings.qGoal}` : ''}</span></li>
      <li class="ins-row"><span>Studied in all</span><span class="num"><b>${mins(f.study)}</b></span></li>
      ${f.planned ? `<li class="ins-row"><span>Plan kept (studied at the planned times)</span><span class="num">${pct(Math.min(1, f.kept / f.planned))} of ${mins(f.planned)}</span></li>` : ''}
    </ul>
    <div class="field"><span class="lbl">What got in the way? ${tLabel}</span>
      <div class="chips">${BLOCKERS.map(([k, l]) => `<button class="chip" data-act="close-b" data-v="${k}" aria-pressed="${cx.b.includes(k)}">${l}</button>`).join('')}</div></div>
    <div class="field"><label for="cl-note" class="lbl">One line for tomorrow-you (optional)</label><input id="cl-note" class="inp" maxlength="140" value="${h(cx.note)}" placeholder="e.g. Phone in the other room from 7 pm"></div>
    <div class="cl-tmr"><b>${tmrLabel}</b>: ${du.mins ? `${mins(du.mins)} duty` : 'no duty entered'} · ${N.need ? `needs ${mins(N.need)}` : isRest(tmr) ? 'rest day' : 'nothing needed'}${tmrIds.length ? ` · ${plural(tmrIds.length, 'lecture')} picked` : ''}${blocksOn(tmr).length ? ` · ${plural(blocksOn(tmr).length, 'block')} planned` : ''}
      ${tmrIds.length ? '' : `<button class="link" data-act="close-plan" data-v="${tmr}">Pick ${tmrLabel.toLowerCase()}'s lectures ›</button>`}</div>
    <button class="btn primary block" data-act="close-save" style="margin-top:12px">Close ${d === t ? 'the day' : fmtDow(d)}</button>`;
}

export const actions = {
  'close-open': el => { const d = el?.dataset?.d || today(), was = S.closes?.[d]; cx = { d, b: [...(was?.b || [])], note: was?.note || '' }; openSheet(sheet); },
  'close-b': el => {
    cx.note = document.getElementById('cl-note')?.value ?? cx.note; /* a cleared note stays cleared */
    const k = el.dataset.v;
    // "Nothing: good day" and the blockers exclude each other.
    if (k === 'none') cx.b = cx.b.includes('none') ? [] : ['none'];
    else cx.b = cx.b.includes(k) ? cx.b.filter(x => x !== k) : [...cx.b.filter(x => x !== 'none'), k];
  },
  'close-plan': el => { cx.note = document.getElementById('cl-note')?.value ?? cx.note; /* a cleared note stays cleared */ import('./planner.js').then(p => p.openPlanner(el.dataset.v)); },
  'close-save': () => {
    const d = cx.d, note = (document.getElementById('cl-note')?.value || '').trim(), was = S.closes?.[d];
    S.closes ||= {};
    S.closes[d] = { b: cx.b, ...(note ? { note } : {}), at: new Date().toISOString() };
    save(); closeSheet();
    toast(`${d === today() ? 'Day' : fmtDow(d)} closed${cx.b.length && !cx.b.includes('none') ? ` · ${cx.b.map(k => NAME[k]).join(', ')}` : ''}`, () => { if (was) S.closes[d] = was; else delete S.closes[d]; save(); });
  },
};

// Hindsight: what got in the way over the last 30 closed days, and what those days cost.
export function blockerLines() {
  const t = today(), m = metrics(), days = Object.entries(S.closes || {}).filter(([d]) => d >= addDays(t, -30) && d <= t);
  if (days.length < 3) return days.length ? [`<li>You've closed ${plural(days.length, 'day')}. What got in the way shows here from 3.</li>`] : [];
  const study = d => (m.byDay[d] || 0) + (m.sessDay[d] || 0);
  const cnt = {}, good = days.filter(([, x]) => x.b?.includes('none')).map(([d]) => d);
  for (const [, x] of days) for (const k of x.b || []) if (k !== 'none') cnt[k] = (cnt[k] || 0) + 1;
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const avg = ds => ds.length ? ds.reduce((a, d) => a + study(d), 0) / ds.length : null;
  const gAvg = avg(good);
  const out = top.map(([k, n]) => {
    const ds = days.filter(([, x]) => x.b?.includes(k)).map(([d]) => d), a = avg(ds);
    return `<li><b>${NAME[k]}</b> got in the way on ${n} of ${plural(days.length, 'closed day')}: you studied ${mins(a)} on those${gAvg != null && good.length ? ` vs ${mins(gAvg)} on ${good.length > 1 ? 'your good days' : 'your good day'}` : ''}.</li>`;
  });
  if (!top.length) out.push(`<li>Nothing got in the way on any of your last ${plural(days.length, 'closed day')}.</li>`);
  return out;
}
