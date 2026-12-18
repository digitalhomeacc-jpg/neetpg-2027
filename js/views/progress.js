import {
  S, VIDS, SUBJECTS, PASSES, prog, metrics, isRest, addDays, dayDiff, parse,
  h, mins, hrs, needAtStart, dutyOn, DOW_SHORT, sp, pctWor, roundTo, speedLabel, fmtDay, MON, subjDot, subjHue, passMins, srcName, revCount, plural,
} from '../core.js';
import { ring, sectionH, more, tools } from '../ui.js';
import { qToday } from './focus.js';

// Last 14 days: study (lectures + sessions, real minutes) against what each day asked for when it began.
function studyCurve(m) {
  const pts = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(m.t, -i), dt = parse(d);
    pts.push({ d, lab: i === 0 ? 'Today' : `${DOW_SHORT[dt.getDay()]} ${dt.getDate()}`, lab2: i === 0 ? 'Today' : fmtDay(d),
      v: Math.round((m.byDay[d] || 0) + (m.sessDay[d] || 0)), tgt: d < S.settings.start ? 0 : Math.round(needAtStart(d)), q: qToday(d).q, duty: Math.round(dutyOn(d).mins || 0) });
  }
  const tot = pts.reduce((a, p) => a + p.v, 0);
  return `${sectionH('Last 14 days', `${hrs(tot)} studied · drag to scrub`)}
  <section class="card cx-card"><div class="cx" data-chart="study" data-pts='${h(JSON.stringify(pts))}'><div class="cx-pill"></div><canvas></canvas></div>
    <div class="legend"><span><i></i>Studied (lectures + sessions)</span><span><i class="plan"></i>What the day asked for</span></div></section>`;
}

function paceChart(m) {
  const st = S.settings;
  const days = dayDiff(st.start, st.target) + 1;
  if (days < 2) return '';
  const W = 360, H = 190, L = 30, R = 6, T = 10, B = 22;
  const x = i => L + (i / (days - 1)) * (W - L - R);
  const totH = m.total / 60;
  const y = v => T + (1 - v / totH) * (H - T - B);
  const byDate = {};
  for (const v of VIDS) { const p = prog(v.id); if (p.fr) byDate[p.fr.d] = (byDate[p.fr.d] || 0) + v.mins; }
  const plan = [], act = [];
  let cumPlan = 0, cumAct = 0;
  const perDay = m.total / (m.totalDays || 1);
  for (const [d, val] of Object.entries(byDate)) if (d < st.start) cumAct += val;
  for (let i = 0; i < days; i++) {
    const d = addDays(st.start, i);
    if (!isRest(d)) cumPlan += perDay;
    plan.push(`${x(i).toFixed(1)},${y(cumPlan / 60).toFixed(1)}`);
    if (d <= m.t) { cumAct += byDate[d] || 0; act.push(`${x(i).toFixed(1)},${y(cumAct / 60).toFixed(1)}`); }
  }
  const ticks = [0, .25, .5, .75, 1].map(f => {
    const v = totH * f;
    return `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`;
  }).join('');
  const months = [];
  for (let i = 0; i < days; i++) { const d = addDays(st.start, i); if (d.endsWith('-01') || i === 0) months.push(`<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : 'middle'}">${MON[parse(d).getMonth()]}</text>`); }
  const nowI = dayDiff(st.start, m.t);
  const nowLine = nowI >= 0 && nowI < days ? `<line class="now" x1="${x(nowI)}" x2="${x(nowI)}" y1="${T}" y2="${H - B}"/>` : '';
  const area = act.length ? `<polygon class="area" points="${x(0)},${y(0)} ${act.join(' ')} ${act[act.length - 1].split(',')[0]},${y(0)}"/>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hours of first read watched against the plan">
    ${ticks}${months.join('')}${nowLine}<polyline class="plan" points="${plan.join(' ')}"/>${area}
    ${act.length ? `<polyline class="actual" points="${act.join(' ')}"/>` : ''}</svg>
  <div class="legend"><span><i></i>Watched (runtime hours)</span><span><i class="plan"></i>Schedule: equal share each study day to ${fmtDay(st.target)}</span></div>`;
}

function heatmap(m) {
  const weeks = 15;
  const end = addDays(m.t, 6 - parse(m.t).getDay());
  const start = addDays(end, -(weeks * 7) + 1);
  let cells = '';
  for (let d = start; d <= end; d = addDays(d, 1)) {
    // Shade = hours studied that day (any study: lectures, revisions, focus sessions).
    const val = (m.byDay[d] || 0) + (m.sessDay[d] || 0);
    const l = val <= 0 ? 0 : val < 60 ? 1 : val < 120 ? 2 : val < 240 ? 3 : 4;
    const cls = [d > m.t ? 'future' : '', isRest(d) && !val ? 'rest' : '', d === m.t ? 'today' : ''].filter(Boolean).join(' ');
    cells += `<i data-l="${l}"${cls ? ` class="${cls}"` : ''} title="${fmtDay(d)}: ${mins(val)} studied"></i>`;
  }
  return `<div class="heat">${cells}</div>
    <div class="legend"><span>Last ${weeks} weeks · darker = more study: under 1h, 1–2h, 2–4h, 4h+ · dashed = rest day</span></div>`;
}

// Hindsight's last part: how far you've come. First read watched, pace against the plan, each subject;
// the syllabus map, activity and passes below the fold.
export function progressPart(m = metrics()) {
  const subj = SUBJECTS.map(s => {
    const vs = VIDS.filter(v => v.subject === s);
    const tot = vs.reduce((a, v) => a + v.mins, 0);
    const dn = vs.reduce((a, v) => a + (prog(v.id).fr ? v.mins : 0), 0);
    const cnt = vs.filter(v => prog(v.id).fr).length;
    return `<li class="item"><button class="open" data-act="goto-subject" data-s="${h(s)}" style="--h:${subjHue(s)}">
      <div class="row"><div class="t grow">${subjDot(s)}${h(s)}</div><div class="small muted num">${cnt}/${vs.length} · ${hrs(dn)} / ${hrs(tot)}</div></div>
      <div class="bar-line subj-bar" style="margin-top:8px"><i style="width:${(dn / tot) * 100}%"></i></div></button></li>`;
  }).join('');
  const passCounts = PASSES.map(k => VIDS.filter(v => prog(v.id)[k]).length);
  const weekReal = Array.from({ length: 7 }, (_, i) => (m.byDay[addDays(m.t, -i)] || 0) + (m.sessDay[addDays(m.t, -i)] || 0)).reduce((a, b) => a + b, 0);
  const mosaic = SUBJECTS.map(s => `<div class="mz-row" style="--h:${subjHue(s)}"><div class="mz-name">${h(s)}</div><div class="mz-tiles">${
    VIDS.filter(v => v.subject === s).map(v => { const p = prog(v.id); const doneN = PASSES.filter(k => p[k]).length;
      const l = !doneN ? 0 : doneN >= PASSES.length ? 5 : doneN === 1 ? 1 : 1 + Math.min(3, Math.ceil(((doneN - 1) / Math.max(1, PASSES.length - 2)) * 3));
      return `<button data-act="open-video" data-id="${v.id}" data-l="${l}" aria-label="${h(v.title)}"></button>`; }).join('')}</div></div>`).join('');
  // Watched + left = total in the tenths of an hour shown (rounded together so they add up).
  const [dT, lT] = roundTo([m.done / 6, m.remaining / 6], m.total / 6), tT = dT + lT, h1 = x => `${(x / 10).toFixed(1)}h`;
  return `
  ${sectionH('Progress', `${pctWor(m.done / m.total)} of ${srcName()}`)}
  <section class="card">
    <div class="hero">
      ${ring(m.done / m.total, pctWor(m.done / m.total), 'watched')}
      <div class="hero-text grow">
        <p class="status num">${h1(dT)} of ${h1(tT)}</p>
        <p class="num">${m.doneCount} of ${VIDS.length} videos</p>
        <p class="num">${h1(lT)} of video left${m.remaining > 0 ? `, about ${hrs(m.remaining / m.planSpeed)} at ${speedLabel(m)}` : ''}</p>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><div class="v num">${hrs(weekReal)}</div><div class="k">studied, last 7 days with today</div></div>
      <div class="stat"><div class="v num">${m.avgSpeed ? sp(m.avgSpeed) : '—'}</div><div class="k">your average speed</div></div>
      <div class="stat"><div class="v num">${hrs(m.realAll)}</div><div class="k">total time watching</div></div>
    </div>
  </section>

  ${studyCurve(m)}

  ${tools([['times', '⏱️', 'Revision times'], ['revisions', '🔁', 'Revisions', 'data-v="r1"'], ['anki', '🗂️', 'Anki']])}

  ${sectionH('Pace', `${fmtDay(S.settings.start)} – ${fmtDay(S.settings.target)}`)}
  <section class="card">${paceChart(m)}</section>

  ${sectionH('Subjects')}
  <ul class="card flush list">${subj}</ul>
  ${more('progress', 'More: syllabus map, activity, passes', `  ${sectionH('Syllabus map', 'every video, by pass')}
  <section class="card"><div class="mosaic">${mosaic}</div>
    <div class="mz-key"><span>Not watched</span><i style="opacity:.15"></i><i style="opacity:.42"></i><i style="opacity:.56"></i><i style="opacity:.68"></i><i style="opacity:.75"></i><i></i><span>All ${plural(revCount(), 'revision')}</span></div></section>

  ${sectionH('Activity')}
  <section class="card">${heatmap(m)}</section>

  ${sectionH('Passes', 'videos covered in each pass')}
  <section class="card"><div class="stats five" style="margin:0;grid-template-columns:repeat(${Math.min(5, PASSES.length)},1fr)">
    ${PASSES.map((k, i) => `<div class="stat"><div class="v num">${passCounts[i]}</div><div class="k">${k === 'fr' ? 'First' : k.toUpperCase()}</div></div>`).join('')}
  </div></section>
`)}`;
}

export const actions = {
  'goto-subject': el => {
    S.ui.tab = 'videos'; S.ui.subject = el.dataset.s; S.ui.q = '';
    return () => document.getElementById('subject-list')?.scrollIntoView({ block: 'start' });
  },
};

// When you study and when you recall best, in 2-hour bands (lectures, revisions, focus sessions).
export function bestHours() {
  const bands = Array.from({ length: 12 }, () => ({ m: 0, q: 0, qn: 0 }));
  const add = (iso, mm, q) => { if (!iso || !mm) return; const start = new Date(new Date(iso).getTime() - mm * 60000); const b = Math.floor(start.getHours() / 2); bands[b].m += mm; if (q) { bands[b].q += q; bands[b].qn++; } };
  for (const v of VIDS) { const p = prog(v.id); for (const k of PASSES) { const x = p[k]; if (x?.t) add(x.t, passMins(v, x), k === 'fr' ? 0 : x.q); } }
  for (const x of S.sessions) if (x.t) add(x.t, x.m, 0);
  const total = bands.reduce((a, b) => a + b.m, 0);
  if (total < 120) return `<section class="card empty small"><div class="ei">🕰️</div><div class="e1">Your best hours</div>After a few days of using the timers, this shows when you study most and when you recall best.</section>`;
  const max = Math.max(...bands.map(b => b.m));
  const top = bands.map((b, i) => ({ i, m: b.m })).sort((a, b) => b.m - a.m)[0];
  const recall = bands.map((b, i) => ({ i, q: b.qn >= 2 ? b.q / b.qn : 0 })).filter(x => x.q).sort((a, b) => b.q - a.q)[0];
  const lab = i => { const s = (i * 2) % 24; return `${s % 12 || 12}${s < 12 ? 'am' : 'pm'}`; };
  return `<section class="card"><div class="hours">${bands.map((b, i) => `<div class="hr"><span class="hb2" style="height:${max ? Math.max(2, (b.m / max) * 100) : 2}%"></span><span class="hl2">${i % 2 ? '' : lab(i)}</span></div>`).join('')}</div>
    <p class="small" style="margin:10px 0 0">You study most between <b>${lab(top.i)}–${lab(top.i + 1)}</b>${recall ? `, and recall best when revising around <b>${lab(recall.i)}</b>` : ''}. Put the hardest subjects there.</p></section>`;
}
