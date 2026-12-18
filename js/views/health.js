// Sleep and energy: a one-tap morning check-in, plus Apple Health data sent in by an
// iPhone Shortcut (web apps can't read Health directly, but a Shortcut can open this app
// with last night's numbers in the link).
import { S, save, today, addDays, parse, iso, MON, h, mins, hrs, fmtDow } from '../core.js';
import { toast, copy, askConfirm } from '../ui.js';
import * as sync from '../sync.js';

const ENERGY = [[1, '😴'], [2, '😕'], [3, '🙂'], [4, '😊'], [5, '⚡']];
const num = (v, lo, hi) => { const n = parseFloat(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 10) / 10 : null; };

// Shortcuts sends a sleep total in many shapes depending on the phone's language and iOS version:
// "7.4", "7,4", "444", "26,640", "26640 s", "444 min", "7.4 hr", "7 hr 24 min", "7:24". Hours out.
export function sleepHours(raw) {
  if (raw == null) return null;
  let s = String(raw).toLowerCase().trim().replace(/\u00a0/g, ' ');
  if (!s) return null;
  const hm = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hm) return +hm[1] + +hm[2] / 60;
  const hPart = s.match(/([\d.,]+)\s*(h|hr|hrs|hour|hours)\b/), mPart = s.match(/([\d.,]+)\s*(m|min|mins|minute|minutes)\b/);
  const n = x => { x = x.replace(/,(\d{3})(?!\d)/g, '$1'); return parseFloat(x.replace(',', '.')); };
  if (hPart || mPart) return (hPart ? n(hPart[1]) : 0) + (mPart ? n(mPart[1]) / 60 : 0);
  const v = n(s);
  if (!Number.isFinite(v)) return null;
  if (/\b(s|sec|secs|second|seconds)\b/.test(s)) return v / 3600;
  if (v > 1000) return v / 3600;   // seconds
  if (v > 24) return v / 60;       // minutes
  return v;
}

// A date as Shortcuts writes it: ISO 8601 ("2026-11-21T03:12:00+05:30", from Format Date →
// ISO 8601) or the phone's medium style ("21 Nov 2026 at 3:12 AM", "Nov 21, 2026 at 3:12 AM").
const MONS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
// Day before month (India, UK) or month before day (US), as this phone writes dates.
const DAY_FIRST = (() => { try { const p = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'numeric' }).formatToParts(new Date(2026, 10, 20)); return p.findIndex(x => x.type === 'day') < p.findIndex(x => x.type === 'month'); } catch { return true; } })();
const NUM_RE = /(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4}),?\s*(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?\s?m\.?)?/i;
// Which comes first in "01/12/26"? The phone's own locale can't be trusted for this: Safari may
// say month-first (US) while Shortcuts writes day-first (India), and then 01/12 becomes 12 Jan.
// So decide from the whole delivery: one date like 30/11 or 11/30 settles it; if every date is
// ambiguous, take the reading that puts the dates in the days before the run; else the locale.
export function numOrder(text, at) {
  const all = [...String(text || '').replace(/\u202f|\u00a0/g, ' ').matchAll(new RegExp(NUM_RE.source, 'gi'))];
  if (!all.length) return DAY_FIRST;
  if (all.some(x => +x[1] > 12)) return true;
  if (all.some(x => +x[2] > 12)) return false;
  if (Number.isFinite(at)) {
    const near = df => all.filter(x => { const t = parseWhen(x[0], df); return t <= at + 864e5 && t >= at - 40 * 864e5; }).length;
    const d = near(true), m = near(false);
    if (d !== m) return d > m;
  }
  return DAY_FIRST;
}
export function parseWhen(s, order) {
  s = String(s || '').trim().replace(/\u202f|\u00a0/g, ' ');
  // 2026-12-17 07:30(:00), with a space: the phone's local time.
  const y4 = s.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/); if (y4) return new Date(+y4[1], +y4[2] - 1, +y4[3], +y4[4], +y4[5]).getTime();
  if (!s) return NaN;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return Date.parse(s);
  const n = s.match(NUM_RE);
  if (n) {
    let [, a, b, y, hh, mm, ap] = n; a = +a; b = +b; y = +y; if (y < 100) y += 2000;
    // Whichever can't be a month settles it; otherwise follow the phone's own order.
    const dayFirst = a > 12 ? true : b > 12 ? false : order ?? DAY_FIRST;
    const day = dayFirst ? a : b, mon = dayFirst ? b : a;
    hh = +hh; if (ap) { const pm = /p/i.test(ap); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
    return new Date(y, mon - 1, day, hh, +mm).getTime();
  }
  let m = s.match(/(\d{1,2})[\s\-/.]+([A-Za-z]{3})[A-Za-z]*\.?[\s\-/.,]+(\d{4}),?\s+(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?m\.?)?/i)
    || s.match(/([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?m\.?)?/i);
  if (!m) return NaN;
  let [, a, b, y, hh, mm, ap] = m;
  const [day, mon] = /\d/.test(a) ? [+a, b] : [+b, a];
  const mi = MONS.indexOf(mon.slice(0, 3).toLowerCase()); if (mi < 0) return NaN;
  hh = +hh; if (ap) { const pm = /p/i.test(ap); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
  return new Date(+y, mi, day, hh, +mm).getTime();
}
const YMD_RE = /\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}(?::\d{2})?/g;
// Every date in a list, however it was joined (commas, new lines, spaces).
const ISO_RE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/g;
const MED_RE = /\d{1,2}[\s\-/.]+[A-Za-z]{3}[A-Za-z]*\.?[\s\-/.,]+\d{4},?\s+(?:at\s+)?\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?|[A-Za-z]{3}[A-Za-z]*\.?\s+\d{1,2},?\s+\d{4},?\s+(?:at\s+)?\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?/gi;
export function listWhens(s, order) {
  s = String(s || '').replace(/\u202f|\u00a0/g, ' ');
  const iso = s.match(ISO_RE);
  const ymd = iso && iso.length ? null : s.match(YMD_RE);
  const parts = iso && iso.length ? iso : ymd && ymd.length ? ymd : (s.match(MED_RE) || s.match(new RegExp(NUM_RE.source, 'gi')) || []);
  const bits = s.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
  return { list: parts.map(x => parseWhen(x, order)), found: parts.length, guess: bits[0] || '' };
}
const dayStart = d => parse(d).getTime();
// Sleep segments (start and end lists, in the same order) → minutes asleep in each calendar day.
// Overlapping samples (Watch and iPhone both tracking, or stages) are merged first, so nothing
// counts twice. The run time `at` decides which days are complete: the day it ran and the day
// before (the Shortcut looks back 2 days, so both are fully covered).
export function sleepByDay(ss, se, at) {
  const order = numOrder(`${ss || ''} ${se || ''}`, at);
  const A = listWhens(ss, order), B = listWhens(se, order);
  if (!A.found && !B.found) return { err: String(ss || se || '').trim() ? `couldn't read the times (it sent "${String(ss || se).slice(0, 30)}")` : 'no sleep samples were sent (check the filters, or nothing was recorded)' };
  if (A.found !== B.found) return { err: `${A.found} start times but ${B.found} end times` };
  const iv = [];
  for (let i = 0; i < A.found; i++) {
    const a = A.list[i], b = Math.min(B.list[i], at);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return { err: 'couldn\'t read one of the times' };
    // Checks before anything is saved: every sample ends after it starts, and none is in the
    // future or impossibly old. One bad sample and the whole delivery is refused.
    if (B.list[i] < a) return { err: `a sample ends before it starts (${new Date(a).toLocaleString('en-IN')}); nothing saved` };
    if (a > at + 36e5 || a < at - 60 * 864e5) return { err: `a sample is dated ${new Date(a).toLocaleString('en-IN')}, outside the Shortcut's window; nothing saved` };
    if (b > a) iv.push([a, b]);
  }
  iv.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const x of iv) { const l = merged[merged.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else merged.push([...x]); }
  // Every day the samples reach into, except the first (the Shortcut's window starts partway
  // through it). With "last 2 days" that's yesterday and today; a longer window fills history.
  if (!iv.length) return { err: 'no sleep samples were sent (check the filters, or nothing was recorded)' };
  const runDay = iso(new Date(at)), days = {}, first = merged.length ? iso(new Date(merged[0][0])) : runDay;
  const list = [];
  for (let d = [addDays(first, 1), addDays(runDay, -1)].sort()[0]; d <= runDay; d = addDays(d, 1)) list.push(d);
  for (const d of list) {
    const d0 = dayStart(d), d1 = dayStart(addDays(d, 1));
    const segs = merged.map(([a, b]) => [Math.max(a, d0), Math.min(b, d1)]).filter(([a, b]) => b > a).map(([a, b]) => [Math.round((a - d0) / 60000), Math.round((b - d0) / 60000)]);
    // The night as the Health app counts it: asleep from 6 pm the day before to 6 pm this day,
    // shown under the day you woke up (so 11:30 pm → 6 am is one night, not two half days).
    const n0 = d0 - 6 * 36e5, n1 = Math.min(d0 + 18 * 36e5, at);
    const night = Math.round(merged.reduce((t, [a, b]) => t + Math.max(0, Math.min(b, n1) - Math.max(a, n0)), 0) / 60000);
    // Complete only if the delivery reaches back past the night's 6 pm start: the Shortcut's
    // window opens at or before its earliest sample, so a night starting after that sample was
    // fully inside the window. A night cut by the window's edge is never saved.
    const inNight = merged.filter(([a, b]) => b > n0 && a < n1);
    const complete = n0 >= iv[0][0];
    days[d] = { mins: segs.reduce((t, [a, b]) => t + b - a, 0), night, complete, segs, upTo: d === runDay ? Math.round((at - d0) / 60000) : 1440,
      bed: inNight.length ? Math.max(inNight[0][0], n0) : null, wake: inNight.length ? Math.min(inNight[inNight.length - 1][1], n1) : null, parts: inNight.length };
  }
  return { days, first, span: (at - merged[0][0]) / 864e5 }; // span: how many days back the Shortcut looked
}
// Apply what a Shortcut sent: sleep segments (ss/se) or a single total (sleep), plus HRV and RHR.
// Returns a line for the toast.
export function applyHealth(q, at = Date.now()) {
  const g = k => q[k] ?? null;
  const hrv = num(g('hrv'), 1, 300), rhr = num(g('rhr'), 20, 200), runDay = iso(new Date(at));
  if (g('ss') != null || g('se') != null) {
    const r = sleepByDay(g('ss'), g('se'), at);
    const rec = { ...(S.health[runDay] || {}), src: 'health' };
    const skipped = [];
    if (r.err) { rec.err = r.err; rec.raw = String(g('ss') || '').slice(0, 40); }
    else {
      for (const [d, x] of Object.entries(r.days)) {
        const o = d === runDay ? rec : { ...(S.health[d] || {}), src: 'health' };
        // Today with no sleep yet (the Shortcut ran before you slept) isn't "0h": leave it open.
        if (d === runDay && !x.mins && !x.night) { delete o.sleep; delete o.slp; delete o.err; delete o.raw; continue; }
        // Older days with nothing recorded (no Watch that night): leave what's there.
        // An older night with no sleep in it (no Watch) stays unknown, though its calendar day
        // may still hold the start of the next night, which goes on its timeline.
        if (d < addDays(runDay, -1) && !x.night) { if (x.mins && x.complete) { o.slp = x.segs; o.upTo = x.upTo; S.health[d] = o; } continue; }
        // A night only partly inside this delivery: keep what an earlier delivery saved.
        if (!x.complete) { skipped.push(d); continue; }
        // Same total as the last delivery that covered this night? Count the agreement.
        const was = S.health[d]?.src === 'health' && S.health[d].sleep != null ? Math.round(S.health[d].sleep * 60) : null;
        o.agree = was === x.night ? (o.agree || 1) + 1 : 1;
        o.bed = x.bed; o.wake = x.wake; o.parts = x.parts; o.hat = at; // hat: when this delivery came (DayPulse keeps the newest)
        // sleep = that night in hours, to the minute (as Health shows it); slp = where it fell on
        // this calendar day, for the day's timeline.
        if (x.night || d !== runDay) o.sleep = x.night / 60; else delete o.sleep;
        o.slp = x.segs; o.upTo = x.upTo; delete o.err; delete o.raw;
        if (d !== runDay) S.health[d] = o;
      }
      // Clear what an earlier misreading left behind (2 Dec saved as 12 Feb): Health days after
      // this run, or long before both your start and this delivery, can't be real.
      const floor = addDays([S.settings.start || r.first, r.first].sort()[0], -31);
      for (const d of Object.keys(S.health)) if (S.health[d]?.src === 'health' && (d > runDay || d < floor)) delete S.health[d];
    }
    if (!r.err) rec.span = Math.round(r.span * 10) / 10;
    if (hrv != null) rec.hrv = hrv;
    if (rhr != null) rec.rhr = rhr;
    S.health[runDay] = rec; save();
    return r.err ? `Health data arrived, but sleep couldn't be read: ${r.err}` : `Sleep updated (as in Health): last night ${rec.sleep != null ? hm(rec.sleep) : 'not recorded yet'}, the night before ${S.health[addDays(runDay, -1)]?.sleep != null ? hm(S.health[addDays(runDay, -1)].sleep) : 'not recorded'}`;
  }
  return null;
}

// ?health=1&ss=…&se=…&hrv=55&rhr=58   (sleep segments)
// ?health=1&date=2026-11-19&sleep=7.4&hrv=55&rhr=58&steps=9000   (a total)
export function ingestFromUrl() {
  const q = new URLSearchParams(location.search);
  if (!q.has('health')) return false;
  if (q.has('ss') || q.has('se')) {
    const msg = applyHealth(Object.fromEntries(q));
    history.replaceState(null, '', location.pathname);
    toast(msg); return true;
  }
  const d = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '') ? q.get('date') : today();
  const rec = { ...(S.health[d] || {}), src: 'health' };
  const raw = q.get('sleep');
  let sl = sleepHours(raw);
  if (sl != null && sl < 0.5) sl = NaN; // 0h: the Shortcut's filters most likely removed every sample
  const sleep = num(sl, 0, 16), hrv = num(q.get('hrv'), 1, 300), rhr = num(q.get('rhr'), 20, 200), steps = num(q.get('steps'), 0, 100000);
  // Keep what arrived and, if it couldn't be used, why: shown on Today, not only in a toast.
  rec.raw = raw == null ? null : String(raw).slice(0, 40);
  rec.err = raw == null ? 'no sleep value in the link' : Number.isNaN(sl) ? '0h (the filters probably removed every sample)' : sleep == null ? `couldn't read "${String(raw).slice(0, 24)}"` : null;
  if (!rec.err) delete rec.err;
  if (sleep != null) rec.sleep = sleep;
  if (hrv != null) rec.hrv = hrv;
  if (rhr != null) rec.rhr = rhr;
  if (steps != null) rec.steps = Math.round(steps);
  S.health[d] = rec; save();
  history.replaceState(null, '', location.pathname); // tidy the link so a refresh doesn't re-import
  toast(raw && Number.isNaN(sl) ? 'The Shortcut sent 0h of sleep, so nothing was saved. Its filters probably removed every sample: see Settings → Apple Health.'
    : raw && sleep == null ? `Couldn't read the sleep value "${String(raw).slice(0, 24)}". Check the Shortcut steps in Settings → Apple Health.`
    : `Health data saved${sleep != null ? `: ${sleep}h sleep` : ''}${hrv != null ? `, HRV ${hrv}` : ''}`);
  return true;
}

function hm(x) { const t = Math.round(x * 60); return `${Math.floor(t / 60)}h ${String(t % 60).padStart(2, '0')}m`; }
// Signs the Health Shortcut is set up so the nights can't match the Health app (DayPulse runs the
// same check): it looks back under 3 days, or the last 5+ Watch nights each came as one unbroken
// block (a Watch night almost always has short wakes, so awake or in-bed time is being counted).
export function shortcutCheck() {
  const ds = Object.keys(S.health).filter(d => S.health[d]?.src === 'health').sort().reverse();
  const span = ds.map(d => S.health[d].span).find(x => x != null);
  const ns = ds.filter(d => S.health[d].sleep != null && S.health[d].parts != null).slice(0, 7).map(d => S.health[d]);
  const out = [];
  if (ns.length >= 5 && ns.every(n => n.parts === 1)) out.push('Your last nights each arrived as one unbroken block, so awake time is probably counted as sleep. In the Health Shortcut, <b>Find Health Samples</b> needs two filters: <b>Value is not In Bed</b> and <b>Value is not Awake</b>.');
  if (span != null && span < 3) out.push(`The Health Shortcut looks back only ${Math.max(1, Math.round(span))} ${Math.round(span) === 1 ? 'day' : 'days'}. Set <b>Find Health Samples</b> → Start Date <b>is in the last 14 days</b>, so a night either app missed is filled in next run.`);
  return out;
}
// Sleep the Watch sent for last night is exact: the check-in then asks only about energy, so a
// rounded tap (5h–9h) can never replace it.
const watchSlept = x => x.src === 'health' && x.sleep != null && !x.err;
export function checkinCard() {
  const t = today(), x = S.health[t] || {};
  if (x.energy && x.sleep != null && !S.ui.editCheckin) {
    return `<button class="checkin done" data-act="ci-edit"><span>🌙 <b class="num">${hm(x.sleep)}</b> sleep${x.hrv ? ` · HRV <b class="num">${x.hrv}</b>` : ''} · energy ${ENERGY[x.energy - 1][1]}</span><span class="faint small">Edit</span></button>`;
  }
  return `<section class="card checkin">
    <div class="ci-q">How did you sleep?${x.src === 'health' ? ` <span class="pill accent">from Health${x.sleep ? `: ${hm(x.sleep)}` : ''}</span>` : ''}</div>
    ${x.src === 'health' && x.err ? `<p class="small warn-t" style="margin:4px 0 8px">The Shortcut ran, but sleep wasn't saved: ${h(x.err)}${x.raw != null && !/it sent/.test(x.err) ? ` (it sent "${h(x.raw)}")` : ''}. Pick your hours below, and see Settings → Apple Health.</p>` : ''}
    ${watchSlept(x) && shortcutCheck().length ? `<p class="small warn-t" style="margin:4px 0 0">⚠️ Sleep may not match the Health app: see Settings → Apple Health.</p>` : ''}
    ${watchSlept(x) ? `<p class="small muted" style="margin:4px 0 0">From your Watch${x.bed ? `: ${new Date(x.bed).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} → ${new Date(x.wake).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : ''}. It updates by itself.</p>`
      : `<div class="chips">${[5, 6, 7, 8, 9].map(n => `<button class="chip" data-act="ci-sleep" data-v="${n}" aria-pressed="${!!x.sleep && Math.min(9, Math.max(5, Math.round(x.sleep))) === n}">${n === 5 ? '≤5h' : n === 9 ? '9h+' : `${n}h`}</button>`).join('')}</div>`}
    <div class="ci-q" style="margin-top:12px">Energy right now?</div>
    <div class="chips energy">${ENERGY.map(([n, e]) => `<button class="chip" data-act="ci-energy" data-v="${n}" aria-pressed="${x.energy === n}">${e}</button>`).join('')}</div>
  </section>`;
}

// Study hours against sleep for the last 14 days, and what the difference has been.
export function sleepCard(m) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(m.t, i - 13));
  const study = d => ((m.byDay[d] || 0) + (m.sessDay[d] || 0)) / 60;
  const have = days.filter(d => S.health[d]?.sleep != null);
  if (have.length < 3) {
    return `<section class="card empty small"><div class="ei">🌙</div><div class="e1">Sleep and study</div>Check in on Today for a few days (or connect Apple Health in Settings) to see how sleep affects your study.</section>`;
  }
  const W = 360, H = 150, L = 24, B = 20, T = 8, bw = (W - L) / 14;
  const maxS = Math.max(6, ...days.map(study));
  const y = (v, max) => T + (1 - v / max) * (H - T - B);
  const bars = days.map((d, i) => `<rect x="${L + i * bw + 3}" width="${bw - 6}" y="${y(study(d), maxS)}" height="${H - B - y(study(d), maxS)}" rx="3" class="sbar"/>`).join('');
  const pts = days.map((d, i) => S.health[d]?.sleep != null ? [L + i * bw + bw / 2, y(S.health[d].sleep, 12)] : null);
  const line = pts.filter(Boolean).map(p => p.join(',')).join(' ');
  const labels = days.map((d, i) => i % 3 === 0 ? `<text x="${L + i * bw + bw / 2}" y="${H - 5}" text-anchor="middle">${parse(d).getDate()} ${MON[parse(d).getMonth()]}</text>` : '').join('');
  // Averages use finished days only: today's study (and maybe its night) isn't over yet.
  const fin = have.filter(d => d < m.t);
  const good = fin.filter(d => S.health[d].sleep >= 7), poor = fin.filter(d => S.health[d].sleep < 7);
  const avg = ds => ds.reduce((a, d) => a + study(d), 0) / ds.length;
  const insight = good.length >= 2 && poor.length >= 2
    ? `After 7h+ of sleep you studied <b>${hrs(avg(good) * 60)}</b> a day, against <b>${hrs(avg(poor) * 60)}</b> after less.`
    : fin.length ? `Average sleep: <b>${hm(fin.reduce((a, d) => a + Math.round(S.health[d].sleep * 60), 0) / fin.length / 60)}</b> over ${fin.length} finished night${fin.length > 1 ? 's' : ''}.` : ''; // each night in whole minutes, as everywhere else
  return `<section class="card"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Study hours and sleep, last 14 days">${bars}
    ${line ? `<polyline class="sleep-line" points="${line}"/>` : ''}${pts.filter(Boolean).map(p => `<circle class="sleep-pt" cx="${p[0]}" cy="${p[1]}" r="3"/>`).join('')}${labels}</svg>
    <div class="legend"><span><i class="bar-key"></i>Study hours</span><span><i class="sleep-key"></i>Sleep (0–12h)</span></div><p class="hint">Sleep is counted the way the Health app does: each night from 6 pm to 6 pm, shown under the day you woke up, Awake and In Bed time left out.</p>
    <p class="small" style="margin:10px 0 0">${insight}</p></section>`;
}

function alarmSetup(c) {
  const up = (S.alarmsOut || []).filter(a => Date.parse(a.at) > Date.now());
  const when = a => new Date(a.at).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return `<div class="hk-sec"><b>Alarms</b>
    <p class="small muted" style="margin:4px 0 8px">Duty shifts and study blocks with an alarm (set them on Plan's week or on a day's page) become real alarms in the Clock app, so they ring even through silent mode and sleep.</p>
    ${up.length ? `<ul class="list mini-list">${up.slice(0, 6).map(a => `<li class="item"><span class="grow small">⏰ <b>${h(when(a))}</b> · ${h(a.label)}</span></li>`).join('')}</ul>` : '<p class="small faint" style="margin:0 0 8px">No alarms set for the next two days.</p>'}
    <div class="btns" style="margin:4px 0 10px"><button class="btn" data-act="hk-test-alarm">Test alarm (in 3 min)</button><button class="btn" data-act="hk-resend">Send upcoming again</button></div>
    <div class="hk-row"><span class="hk-l">Alarms URL</span><code class="hk-v">${h(c.url)}/rest/v1/rpc/pg27_alarms?apikey=${h(c.key)}</code><button class="btn small-btn" data-act="hk-copy" data-k="alarms">Copy</button></div>
    <details class="setup"><summary>Add alarms to your Shortcut (5 minutes, once)</summary><ol class="small">
      <li>In the <b>Sleep</b> Shortcut, at the end, add another <b>Get Contents of URL</b>: paste the Alarms URL, <b>›</b> → Method <b>POST</b> (no header needed), Request Body <b>JSON</b> with one Text field <code>k</code> = your key.</li>
      <li>Add <b>Repeat with Each</b>; it repeats with each item in <i>Contents of URL</i>.</li>
      <li>Inside the repeat: <b>Get Dictionary Value</b> → Value for <code>secs</code> in <i>Repeat Item</i>.</li>
      <li>Still inside: <b>Adjust Date</b> → <b>Add</b> <i>Dictionary Value</i> <b>seconds</b> to <b>Current Date</b>. (No date text is read, so it works in any language or region.)</li>
      <li>Still inside: <b>Get Dictionary Value</b> → Value for <code>label</code> in <i>Repeat Item</i>.</li>
      <li>Still inside: <b>Create Alarm</b>. Tap its time and <b>don't type</b>: tap <b>Select Variable</b> and pick <i>Adjusted Date</i>. For the name pick the second <i>Dictionary Value</i> (the label). Turn off repeating.</li>
      <li>Your automations already run this Shortcut a few times a day, so each new alarm reaches the Clock app within hours of you setting it. Run it by hand after planning if the alarm is soon.</li>
    </ol><p class="hint">Each alarm is sent once, so running the Shortcut often never duplicates it. If you change or remove a block after its alarm was created, delete that alarm in the Clock app yourself: Shortcuts can't remove alarms.</p></details>
    <p class="hint">The account owner runs <code>tools/supabase_alarms.sql</code> once in Supabase first.</p></div>`;
}
// The nights saved from Health, newest first, so each one can be checked against the Health app:
// total asleep, first sleep → last wake inside that night (6 pm to 6 pm), and how many deliveries
// gave the very same total.
export function nightsList() {
  const t = today(), tm = ms => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const rows = [];
  for (let i = 0; i < 21; i++) {
    const d = addDays(t, -i), x = S.health[d];
    if (!x || x.src !== 'health' || x.sleep == null) { if (i < 15 && d >= (S.settings.start || d)) rows.push(`<div class="hn-row"><div class="hn-top"><span>${fmtDow(d)}</span><span class="muted">not recorded</span></div></div>`); continue; }
    rows.push(`<div class="hn-row"><div class="hn-top"><span>${fmtDow(d)}</span><b class="num">${hm(x.sleep)}</b></div><div class="hn-sub small"><span class="muted num">${x.bed ? `${tm(x.bed)} → ${tm(x.wake)}${x.parts > 1 ? ` · ${x.parts} parts` : ''}` : 'saved before times were kept'}</span><span class="${x.agree > 1 ? 'good-t' : 'muted'}">${x.agree > 1 ? `✓ ${x.agree} runs match` : x.bed ? '1 run so far' : ''}</span></div></div>`);
  }
  return `<details class="setup"><summary>Nights saved (compare with the Health app)</summary>
    <div class="hn">${rows.join('')}</div>
    <p class="hint">Each date is the night you woke up from, counted from 6 pm the day before to 6 pm, as the Health app's Sleep shows it ("Time Asleep"). A night is saved only when the Shortcut's window covers all of it; a night at the window's edge keeps what an earlier run saved, and nights older than the window are never touched. "Same in N runs" means N deliveries gave exactly this total. If a night differs from Health, check the Shortcut's filters (Value is not In Bed, Value is not Awake) and tell me which night.</p></details>`;
}
export function healthSettings() {
  if (sync.account()) sync.healthCheck(false);
  const st = sync.status, acct = sync.account(), c = sync.syncConf();
  // The key rides in the address itself, so the Shortcut needs no header (one less thing to go wrong).
  const rpc = `${c.url}/rest/v1/rpc/pg27_health_push?apikey=${c.key}`;
  const field = (label, val, k) => `<div class="hk-row"><span class="hk-l">${label}</span><code class="hk-v">${h(val)}</code><button class="btn small-btn" data-act="hk-copy" data-k="${k}">Copy</button></div>`;
  let top;
  if (!acct) top = `<p class="small">Sign in under <b>Sync between devices</b> above first. Health data travels through your account, so it reaches every device without opening Safari.</p>`;
  else if (st.healthError === 'needs-sql') top = `<p class="small warn-t">One-time setup: the account owner runs the "Apple Health without Safari" part at the end of <code>tools/supabase.sql</code> in Supabase (SQL Editor → Run).</p>
      ${st.healthErrorText ? `<p class="small faint" style="margin:0 0 10px">Supabase says: <code>${h(st.healthErrorText.slice(0, 220))}</code></p>` : ''}
      <button class="btn block" data-act="hk-check">I've run it: check again</button>`;
  else if (st.healthError) top = `<p class="small warn-t">Couldn't reach the Health table. Supabase says: <code>${h((st.healthErrorText || st.healthError).slice(0, 220))}</code></p><button class="btn block" data-act="hk-check">Check again</button>`;
  else if (!st.healthKey) top = `<p class="small" style="margin:0 0 10px">Your iPhone sends sleep (with exact times) to your account in the background, every time the Shortcut runs. The app picks it up whenever it's open, and every 15 minutes while it stays open.</p>
      <button class="btn primary block" data-act="hk-setup">Turn on automatic Health</button>`;
  else top = `<p class="small" style="margin:0 0 10px">${st.health?.at ? `Last delivery: <b>${new Date(st.health.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</b>.` : 'Waiting for the first delivery from your Shortcut.'} Copy these three into the Shortcut (they're yours: don't share the key).</p>
      ${shortcutCheck().map(t => `<p class="small warn-t" style="margin:0 0 10px">⚠️ ${t}</p>`).join('')}
      ${nightsList()}
      ${field('URL', rpc, 'url')}${field('k (your key)', st.healthKey, 'key')}
      <p class="hint">Shared your Shortcut with someone? It carried your key. <button class="linkish" data-act="hk-newkey">Make a new key</button>, then paste it into the <code>k</code> field of both Get Contents of URL actions. Friends use the key from their own app.</p>
      <p class="hint">The URLs now include the apikey, so the Shortcut doesn't need an apikey header. If you already added one, it can stay; just paste the new URLs in both Get Contents of URL actions.</p>
      <details class="setup" open><summary>Build the Shortcut (10 minutes, once)</summary><ol class="small">
        <li><b>Find Health Samples</b>: Type <i>Sleep</i>, Start Date <i>is in the last</i> <b>14 days</b> (each run then also fills any day a run missed; to load your whole prep once, set it to the days since you started, run it, then back to 14). With an Apple Watch, add two filters <i>Value · is not</i> and type <code>In Bed</code> and <code>Awake</code>. Without a Watch, no filters.</li>
        <li><b>Get Details of Health Samples</b> → <i>Start Date</i>. Then <b>Format Date</b> → Date Format <i>ISO 8601</i>, <i>Include Time</i> on. Then <b>Combine Text</b> → <i>Custom</i>, type a comma <code>,</code>. Then <b>Set Variable</b> named <code>Starts</code>.</li>
        <li>Again for the end: <b>Get Details of Health Samples</b> → <i>End Date</i> (tap its input and pick the <i>Health Samples</i> from step 1), <b>Format Date</b> ISO 8601, <b>Combine Text</b> with <code>,</code>, <b>Set Variable</b> <code>Ends</code>.</li>
        <li><b>Get Contents of URL</b>: paste the URL above. Tap <i>Show More</i>: Method <b>POST</b>. No header needed (the URL carries it). Request Body <b>JSON</b>: add Text fields <code>k</code> (your key), <code>ss</code> = variable <i>Starts</i>, <code>se</code> = variable <i>Ends</i>.</li>
        <li>Run it once. Add <b>Show Result</b> at the end the first time: it should say <code>ok</code>. Then open this app: Today shows the sleep, and each day's page shows when you slept.</li>
        <li><b>Run it by itself</b>: Automation tab → <b>+</b> → <i>Time of Day</i> → pick a time → <i>Daily</i> → <b>Run Immediately</b> (turn off <i>Notify When Run</i>) → this Shortcut. Make a few: e.g. 9 am, 1 pm, 6 pm, 11 pm. Also <b>+</b> → <i>Sleep</i> → <i>Waking Up</i> for right after you wake.</li>
      </ol><p class="hint">iPhone only lets Shortcuts read Health while the phone is unlocked, so a run while it's locked may send nothing; the next one catches up (each run covers the last 2 days).</p></details>`;
  return `<p class="small muted" style="margin:0 0 10px">Apps on the web can't read Apple Health directly, but an iPhone Shortcut can send your sleep (from your Watch or iPhone) to PG 2027.</p>
    ${top}
    ${st.healthKey ? alarmSetup(c) : ''}
    <details class="setup"><summary>Other way: open a link in Safari</summary><ol class="small">
      <li>Same as above up to <i>Set Variable Ends</i>, then a <b>Text</b> action with this link, putting <i>Starts</i> and <i>Ends</i> in place of the capitals, then <b>Open URLs</b>. It opens Safari each time, and Safari needs you signed in to Sync too.</li></ol>
      <div class="tag" style="margin:8px 0">${h(location.origin + location.pathname)}?health=1&amp;ss=STARTS&amp;se=ENDS</div>
      <button class="btn block" data-act="health-copy">Copy the link</button></details>`;
}

// Every check-in tap can be taken back: Undo restores the day exactly as it was.
function ciToast(t, was, msg) { toast(msg, () => { if (was) S.health[t] = was; else delete S.health[t]; save(); }); }
export const actions = {
  'ci-sleep': el => { const t = today(), was = S.health[t]; if (watchSlept(was || {})) return; const x = { ...(was || {}), sleep: +el.dataset.v, src: 'checkin' }; delete x.err; S.health[t] = x; save(); ciToast(t, was, `Slept ${(el.innerText || `${el.dataset.v}h`).trim()} · saved`); },
  'ci-energy': el => { const t = today(), was = S.health[t]; S.health[t] = { ...(was || {}), energy: +el.dataset.v }; S.ui.editCheckin = false; save(); ciToast(t, was, `Energy ${(ENERGY.find(([n]) => n === +el.dataset.v) || [])[1] || el.dataset.v} · saved`); },
  'ci-edit': () => { S.ui.editCheckin = true; },
  'health-copy': () => copy(`${location.origin + location.pathname}?health=1&ss=STARTS&se=ENDS`, 'Link copied. Paste it into the Shortcut’s Text action.'),
  'hk-setup': async () => {
    try { await sync.healthSetup(); toast('Automatic Health is on. Copy the three values into your Shortcut.'); }
    catch (e) { toast(/pg27_health/i.test(e.message) ? 'Run the Apple Health part of tools/supabase.sql in Supabase first' : `Couldn't turn it on: ${e.message}`); }
    document.dispatchEvent(new Event('pg27:render'));
  },
  'hk-check': async () => { toast('Checking…'); await sync.healthCheck(true); document.dispatchEvent(new Event('pg27:render')); toast(sync.status.healthError === 'needs-sql' ? 'Still not found. Make sure the whole Apple Health block ran without errors, then try again in a minute.' : 'Found it. Tap Turn on automatic Health.'); },
  'hk-test-alarm': async () => {
    const at = new Date(Date.now() + 3 * 60000); at.setSeconds(0, 0);
    S.testAlarm = { at: at.toISOString() }; save();
    await sync.syncNow();
    toast(`Test alarm set for ${at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}. Now run your Sleep Shortcut, then look in Clock → Alarms.`);
  },
  'hk-resend': async () => {
    try { await sync.syncNow(); await sync.resendAlarms(); toast('Done. The next Shortcut run creates all upcoming alarms again.'); }
    catch (e) { toast(/alarms_sent/.test(e.message) ? 'Run tools/supabase_alarms.sql in Supabase first' : `Couldn't do that: ${e.message}`); }
  },
  'hk-newkey': async () => {
    if (!await askConfirm({ title: 'Make a new key?', body: 'The old one stops working right away, so paste the new key into your Shortcut.', ok: 'Make new key', danger: true })) return;
    try { await sync.newHealthKey(); document.dispatchEvent(new Event('pg27:render')); toast('New key made. Copy it into the k field of both URL actions in your Shortcut.'); }
    catch (e) { toast(`Couldn't make a new key: ${e.message}`); }
  },
  'hk-copy': el => { const c = sync.syncConf(), k = el.dataset.k; copy(k === 'url' ? `${c.url}/rest/v1/rpc/pg27_health_push?apikey=${c.key}` : k === 'alarms' ? `${c.url}/rest/v1/rpc/pg27_alarms?apikey=${c.key}` : k === 'apikey' ? c.key : sync.status.healthKey, 'Copied'); },
};
