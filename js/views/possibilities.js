// Possibilities: explore what fits before each upcoming exam — WOR alone, CoreBTR alone, or both,
// at any daily study hours and watch speed, how much daily time each option requires, and how many
// note revisions (R1–R8) can be accomplished before each exam.
import {
  S, ALL, D, btrVideos, btrReady, MAX_REVS, PLABEL, SPEEDS,
  prog, passBudget, metrics, exams, frSource, revCount, srcName,
  studyDays, dayDiff, addDays, isRest, today, save,
  h, mins, hrs, sp, plural, fmtDay, fmtDayYear,
} from '../core.js';
import { sectionH, CHECK, toast } from '../ui.js';

const nthStudy = (from, n) => {
  if (n <= 0) return null;
  let d = from, k = 0, last = null;
  for (let g = 0; g < 4000 && k < n; d = addDays(d, 1), g++) if (!isRest(d)) { last = d; k++; }
  return k < n ? null : last;
};

function uiState(m) {
  const cur = frSource();
  const p = (S.ui.poss ||= {});
  if (p.wor == null) p.wor = cur === 'wor' || cur === 'both';
  if (p.btr == null) p.btr = (cur === 'btr' || cur === 'both') && btrReady();
  if (!p.wor && !p.btr) p.wor = true;
  if (p.hours == null) p.hours = Math.max(1, Math.min(12, Math.round(((m.perDay / m.planSpeed) / 60) * 4) / 4 || 4));
  if (p.speed == null) p.speed = S.settings.speed || 1.5;
  if (p.revs == null) p.revs = revCount();
  return p;
}

function videosFor(wantWor, wantBtr) {
  return ALL.filter(v => (wantWor && v.src === 'wor') || (wantBtr && v.src === 'btr'));
}

function comboKey(wantWor, wantBtr) {
  return wantWor && wantBtr ? 'both' : wantBtr ? 'btr' : 'wor';
}

function comboLabel(wantWor, wantBtr) {
  return wantWor && wantBtr ? 'WOR + BTR' : wantBtr ? 'BTR alone' : 'WOR alone';
}

// Evaluate a source combination (WOR, BTR, or both) against a specific exam date at daily clock
// hours `hoursPerDay` and playback speed `speed`.
function evalCombo(wantWor, wantBtr, examDate, hoursPerDay, speed, t, startDay) {
  const vs = videosFor(wantWor, wantBtr);
  const availDays = examDate > startDay ? studyDays(startDay, addDays(examDate, -1)) : 0;
  const dailyMins = Math.max(15, Math.round(hoursPerDay * 60));

  let frVideoLeft = 0, frVideoTotal = 0, frDoneCount = 0;
  for (const v of vs) {
    frVideoTotal += v.mins;
    if (prog(v.id).fr) frDoneCount++;
    else frVideoLeft += v.mins;
  }
  const frClockLeft = frVideoLeft / speed;
  const frDays = frClockLeft > 0 ? Math.ceil(frClockLeft / dailyMins - 1e-6) : 0;

  // Lay first read + R1..R8 sequentially on study days from startDay.
  let cur = startDay;
  let frTo = null;
  if (frDays > 0) {
    frTo = nthStudy(cur, frDays);
    cur = frTo ? addDays(frTo, 1) : null;
  }
  const frFits = !frDays || (!!frTo && frTo < examDate);

  const revs = [];
  let maxRevsFit = 0;
  let allPrevFit = frFits;
  let cumRevMins = 0;
  const revMinsByN = [0]; // index N = total note-revision minutes for R1..RN

  for (let i = 1; i <= MAX_REVS; i++) {
    const k = `r${i}`;
    let rMins = 0;
    for (const v of vs) if (!prog(v.id)[k]) rMins += passBudget(v, k, t);
    cumRevMins += rMins;
    revMinsByN.push(cumRevMins);
    const days = rMins > 0 ? Math.ceil(rMins / dailyMins - 1e-6) : 0;
    let to = null;
    if (days > 0 && cur) {
      to = nthStudy(cur, days);
      cur = to ? addDays(to, 1) : null;
    } else if (days === 0) {
      to = frTo;
    }
    const fits = allPrevFit && (!days || (!!to && to < examDate));
    if (fits) maxRevsFit = i;
    else allPrevFit = false;
    revs.push({ i, k, label: PLABEL[k], mins: rMins, days, to, fits });
  }

  // Daily clock minutes required before this exam for First Read + N revisions.
  const reqClock = n => availDays > 0 ? (frClockLeft + revMinsByN[n]) / availDays : Infinity;
  const reqVideoFr = availDays > 0 ? frVideoLeft / availDays : Infinity;

  // Spare study days after the last fitting stage (or days over for first read).
  const lastFitDate = maxRevsFit > 0 ? revs[maxRevsFit - 1].to : frTo;
  const spareAfterFit = frFits && lastFitDate && lastFitDate < examDate ? studyDays(addDays(lastFitDate, 1), addDays(examDate, -1)) : 0;
  const frOverDays = !frFits && frTo ? studyDays(examDate, frTo) : 0;

  return {
    count: vs.length,
    frDoneCount,
    frVideoTotal,
    frVideoLeft,
    frClockLeft,
    frDays,
    frTo,
    frFits,
    frOverDays,
    revs,
    maxRevsFit,
    spareAfterFit,
    availDays,
    reqClock,
    reqVideoFr,
    revMinsByN,
  };
}

function fmtReq(m) {
  if (!Number.isFinite(m)) return '—';
  if (m <= 0) return 'Done';
  return `${mins(Math.ceil(m))}/day`;
}

function examCard(ex, p, t, startDay) {
  const calDays = Math.max(0, dayDiff(t, ex.date));
  const sDays = ex.date > startDay ? studyDays(startDay, addDays(ex.date, -1)) : 0;
  const restDays = Math.max(0, calDays - sDays);
  const availHrs = sDays * p.hours;

  const E = evalCombo(p.wor, p.btr, ex.date, p.hours, p.speed, t, startDay);
  const label = comboLabel(p.wor, p.btr);
  const targetRev = p.revs;
  const targetOk = E.frFits && E.maxRevsFit >= targetRev;
  const targetEnd = targetRev > 0 ? E.revs[targetRev - 1]?.to : E.frTo;

  const banner = !E.frFits
    ? `<div class="fit-banner bad"><b class="bad-t">⚠ ${h(label)} first read won't finish before ${h(ex.name)}</b> at ${p.hours}h/day (${sp(p.speed)}). Needs at least <b class="num">${fmtReq(E.reqClock(0))}</b> for first read alone${E.frOverDays ? ` (${plural(E.frOverDays, 'study day')} over)` : ''}.</div>`
    : targetOk
    ? `<div class="fit-banner ok"><b class="good-t">✓ ${h(label)} + ${plural(targetRev, 'revision')} fits</b> before ${h(ex.name)}${targetEnd ? ` (done ${fmtDay(targetEnd)})` : ''}. Up to <b class="num">${plural(E.maxRevsFit, 'revision')}</b> fit at ${p.hours}h/day${E.spareAfterFit ? ` with ${plural(E.spareAfterFit, 'study day')} spare` : ''}.</div>`
    : `<div class="fit-banner warn"><b class="warn-t">◐ ${h(label)} first read fits, with ${plural(E.maxRevsFit, 'revision')}</b> (wanted ${targetRev}). To fit ${plural(targetRev, 'revision')} before ${h(ex.name)}, you need <b class="num">${fmtReq(E.reqClock(targetRev))}</b>.</div>`;

  // 3-way comparison for this exam: WOR alone, BTR alone, WOR + BTR
  const rows = [
    ['wor', true, false, 'WOR alone'],
    ...(btrReady() ? [['btr', false, true, 'BTR alone'], ['both', true, true, 'WOR + BTR']] : []),
  ].map(([k, w, b, name]) => {
    const r = evalCombo(w, b, ex.date, p.hours, p.speed, t, startDay);
    const active = p.wor === w && p.btr === b;
    const status = !r.frFits
      ? `<span class="bad-t">Needs ${fmtReq(r.reqClock(0))}</span>`
      : `<span class="good-t">✓ ${plural(r.maxRevsFit, 'rev')}</span>`;
    return `<button class="poss-cmp-row${active ? ' on' : ''}" data-act="poss-pick" data-v="${k}">
      <span class="poss-cmp-name"><b>${name}</b><em class="num">${hrs(r.frVideoLeft)} left · ${hrs(r.frClockLeft)} at ${sp(p.speed)}</em></span>
      <span class="poss-cmp-req num"><b>${fmtReq(r.reqClock(0))}</b><em>${fmtReq(r.reqClock(targetRev))} w/ ${targetRev}R</em></span>
      <span class="poss-cmp-fit num">${status}<em>${r.frTo ? `FR ${fmtDay(r.frTo)}` : 'FR done'}</em></span>
    </button>`;
  }).join('');

  return `<section class="card poss-exam">
    <div class="row" style="align-items:flex-start;margin-bottom:10px">
      <div class="grow">
        <div class="poss-ex-name">${h(ex.name)}${ex.main ? ' <span class="pill accent">Main</span>' : ''}</div>
        <div class="small muted num">${fmtDayYear(ex.date)} · <b>${plural(calDays, 'day')}</b> left (${plural(sDays, 'study day')}, ${restDays} rest)</div>
      </div>
      <div style="text-align:right">
        <div class="poss-ex-hrs num">${Math.round(availHrs)}h</div>
        <div class="small faint">at ${p.hours}h/day</div>
      </div>
    </div>

    ${banner}

    <div class="cap-grid" style="margin-top:10px">
      <div class="cap-cell"><div class="k">First read</div><div class="v num">${fmtReq(E.reqClock(0))}</div><div class="s num">${E.frVideoLeft > 0 ? `${mins(Math.ceil(E.reqVideoFr))} video` : 'done'}</div></div>
      <div class="cap-cell"><div class="k">+ 2 revs</div><div class="v num">${fmtReq(E.reqClock(2))}</div><div class="s num">${hrs(E.frClockLeft + E.revMinsByN[2])} total</div></div>
      <div class="cap-cell"><div class="k">+ 4 revs</div><div class="v num">${fmtReq(E.reqClock(4))}</div><div class="s num">${hrs(E.frClockLeft + E.revMinsByN[4])} total</div></div>
      <div class="cap-cell"><div class="k">At ${p.hours}h/day</div><div class="v num ${E.frFits ? 'good-t' : 'bad-t'}">${E.frFits ? `${E.maxRevsFit} rev${E.maxRevsFit === 1 ? '' : 's'}` : 'Over'}</div><div class="s num">${E.frFits ? (E.spareAfterFit ? `${E.spareAfterFit}d spare` : 'exact fit') : `${E.frOverDays}d late`}</div></div>
    </div>

    <div class="rounds" style="margin-top:10px">
      <div class="round${E.frFits ? '' : ' miss'}"><span>First read</span><b class="num">${E.frTo ? fmtDay(E.frTo) : 'Done'}</b><em class="num">${E.frDays ? `${E.frDays}d` : '—'}</em></div>
      ${E.revs.map(r => `<div class="round${r.fits ? '' : ' miss'}"><span>${r.label}</span><b class="num">${r.to ? fmtDay(r.to) : '—'}</b><em class="num">${r.fits ? `${r.days}d` : 'after exam'}</em></div>`).join('')}
    </div>

    <div class="poss-cmp">
      <div class="poss-cmp-h"><span>Compare at ${p.hours}h/day · ${sp(p.speed)}</span><span>Daily needed</span><span>Fits exam</span></div>
      ${rows}
    </div>
  </section>`;
}

export function view() {
  const m = metrics(), st = S.settings, t = m.t;
  const p = uiState(m);
  const startDay = m.beforeStart ? st.start : t;
  const upcoming = exams().filter(e => e.date >= t);

  const worLeft = D.videos.reduce((a, v) => a + (prog(v.id).fr ? 0 : v.mins), 0);
  const worTot = D.videos.reduce((a, v) => a + v.mins, 0);
  const btrV = btrVideos();
  const btrLeft = btrV.reduce((a, v) => a + (prog(v.id).fr ? 0 : v.mins), 0);
  const btrTot = btrV.reduce((a, v) => a + v.mins, 0);

  const selKey = comboKey(p.wor, p.btr);
  const selLeft = (p.wor ? worLeft : 0) + (p.btr ? btrLeft : 0);
  const selClock = selLeft / p.speed;
  const curSrc = frSource(), curRevs = revCount();
  const diffFromPlan = selKey !== curSrc || p.revs !== curRevs;

  return {
    title: 'Possibilities',
    meta: `${comboLabel(p.wor, p.btr)} · ${p.hours}h/day at ${sp(p.speed)}`,
    html: `
  <div class="ipad-split">
  <div class="ipad-col sticky-col">
    ${sectionH('What if you choose', 'tap checkboxes & slide')}
    <section class="card poss-ctl">
      <span class="lbl">Sources to complete</span>
      <div class="poss-checks">
        <button class="poss-chk${p.wor ? ' on' : ''}" data-act="poss-toggle" data-v="wor" aria-pressed="${p.wor}">
          <span class="check sm${p.wor ? ' on' : ''}">${CHECK}</span>
          <span class="grow"><b>Marrow WOR</b><em class="num">${D.videos.length} videos · ${hrs(worLeft)} left of ${hrs(worTot)}</em></span>
        </button>
        <button class="poss-chk${p.btr ? ' on' : ''}" data-act="poss-toggle" data-v="btr" aria-pressed="${p.btr}"${!btrReady() ? ' disabled' : ''}>
          <span class="check sm${p.btr ? ' on' : ''}">${CHECK}</span>
          <span class="grow"><b>CoreBTR</b><em class="num">${btrReady() ? `${btrV.length} videos · ${hrs(btrLeft)} left of ${hrs(btrTot)}` : 'Not loaded yet'}</em></span>
        </button>
      </div>

      <div class="poss-slider-blk">
        <div class="row"><span class="lbl grow" style="margin:0">Study hours per study day</span><b class="poss-hv num">${p.hours}h/day</b></div>
        <input type="range" id="poss-hours" min="1" max="12" step="0.25" value="${p.hours}" aria-label="Study hours per study day">
        <div class="chips" style="margin-top:8px">${[3, 4, 5, 6, 8, 10].map(v => `<button class="chip" data-act="poss-hrs" data-v="${v}" aria-pressed="${p.hours === v}">${v}h</button>`).join('')}</div>
      </div>

      <div class="poss-row-ctl">
        <span class="lbl">Watch speed (first read)</span>
        <div class="chips">${SPEEDS.map(v => `<button class="chip" data-act="poss-speed" data-v="${v}" aria-pressed="${p.speed === v}">${sp(v)}</button>`).join('')}</div>
      </div>

      <div class="poss-row-ctl">
        <span class="lbl">Target note revisions (R1–R${MAX_REVS})</span>
        <div class="chips">${Array.from({ length: MAX_REVS }, (_, i) => i + 1).map(n => `<button class="chip" data-act="poss-revs" data-v="${n}" aria-pressed="${p.revs === n}">${n}</button>`).join('')}</div>
      </div>

      <div class="pw-verdict" style="margin-top:12px">
        <span>Selected: <b>${comboLabel(p.wor, p.btr)}</b></span>
        <span class="num"><b>${hrs(selLeft)}</b> video · <b class="pw-free">${hrs(selClock)}</b> at ${sp(p.speed)}</span>
      </div>

      ${diffFromPlan ? `<button class="btn primary block" data-act="poss-apply" style="margin-top:12px">Use ${srcName(selKey)} + ${plural(p.revs, 'revision')} as my plan</button>` : `<p class="hint" style="margin:10px 0 0">Matches your active plan (${srcName(curSrc)} + ${plural(curRevs, 'revision')}).</p>`}
    </section>
  </div>

  <div class="ipad-col">
    ${sectionH('Exam possibilities', `${plural(upcoming.length, 'upcoming exam')}`)}
    ${upcoming.length ? upcoming.map(ex => examCard(ex, p, t, startDay)).join('') : '<section class="card empty small">No upcoming exams set. Add exam dates in Settings.</section>'}
  </div>
  </div>`,
  };
}

export const actions = {
  possibilities: () => {
    S.ui.possBack = S.ui.tab;
    S.ui.tab = 'possibilities';
    return 'push';
  },
  'poss-toggle': el => {
    const p = uiState(metrics()), k = el.dataset.v;
    if (k === 'btr' && !btrReady()) { toast('CoreBTR list is not loaded yet'); return; }
    const nextWor = k === 'wor' ? !p.wor : p.wor;
    const nextBtr = k === 'btr' ? !p.btr : p.btr;
    if (!nextWor && !nextBtr) { toast('Keep at least one source selected'); return; }
    p.wor = nextWor; p.btr = nextBtr;
  },
  'poss-pick': el => {
    const p = uiState(metrics()), v = el.dataset.v;
    p.wor = v === 'wor' || v === 'both';
    p.btr = (v === 'btr' || v === 'both') && btrReady();
  },
  'poss-hrs': el => { uiState(metrics()).hours = +el.dataset.v; },
  'poss-speed': el => { uiState(metrics()).speed = +el.dataset.v; },
  'poss-revs': el => { uiState(metrics()).revs = +el.dataset.v; },
  'poss-apply': () => {
    const p = uiState(metrics());
    const wasSrc = S.settings.frSource, wasRevs = S.settings.revs;
    const nextSrc = comboKey(p.wor, p.btr);
    S.settings.frSource = nextSrc;
    S.settings.revs = p.revs;
    delete S.ui.frWhat;
    save();
    toast(`Plan updated: ${srcName(nextSrc)} + ${plural(p.revs, 'revision')}`, () => {
      S.settings.frSource = wasSrc; S.settings.revs = wasRevs; save();
    });
  },
};

export function onInput(e) {
  if (e.target.id !== 'poss-hours') return false;
  const v = +e.target.value;
  uiState(metrics()).hours = v;
  const lbl = document.querySelector('.poss-hv');
  if (lbl) lbl.textContent = `${v}h/day`;
  return true;
}

export function onChange(e) {
  if (e.target.id !== 'poss-hours') return false;
  uiState(metrics()).hours = +e.target.value;
  save();
  return true;
}
