import { S, VIDS, SUBJECTS, frSource, srcLong, prog, save, h, hrs, pctOf, subjDot, subjHue } from '../core.js';
import { videoItem, sectionH, seg } from '../ui.js';
import { libraryCard } from './pyt.js';
import { libraryCard as ankiCard } from './anki.js';
import { cards as recallCards, due as recallDue } from './recall.js';

const libFilter = () => {
  const src = frSource();
  const pick = src === 'both' ? (S.ui.libSrc || 'all') : 'all';
  const pool = pick === 'all' ? VIDS : VIDS.filter(v => v.src === pick);
  const subjs = SUBJECTS.filter(s => pool.some(v => v.subject === s));
  return { src, pick, pool, subjs };
};

export function results() {
  const ui = S.ui, { src, pick, pool, subjs } = libFilter();
  const q = ui.q.trim().toLowerCase();
  const grid = subjs.map(s => {
    const vs = pool.filter(v => v.subject === s);
    const tot = vs.reduce((a, v) => a + v.mins, 0);
    const dn = vs.reduce((a, v) => a + (prog(v.id).fr ? v.mins : 0), 0);
    return `<button class="subj" data-act="subject" data-s="${h(s)}" aria-pressed="${ui.subject === s}" style="--h:${subjHue(s)}">
      <div class="n">${h(s)}</div><span class="pc num">${pctOf(dn, tot)}</span>
      <div class="m num">${vs.filter(v => prog(v.id).fr).length}/${vs.length} · ${tot - dn > 0 ? `${hrs(tot - dn)} left` : 'Done'}</div>
      <div class="bar-line subj-bar"><i style="width:${tot ? (dn / tot) * 100 : 0}%"></i></div>
    </button>`;
  }).join('');

  let list = '';
  if (q) {
    const hits = VIDS.filter(v => (v.title + ' ' + v.subject + ' ' + (v.notes || '') + ' ' + (v.tags || []).join(' ') + ' ' + (v.chapters || []).map(c => c[1]).join(' ') + ' ' + (S.notes[v.id] || '')).toLowerCase().includes(q));
    list = sectionH('Results', `<span class="num">${hits.length}</span>`) +
      (hits.length ? `<ul class="card flush list">${hits.map(v => videoItem(v, { showSubject: true })).join('')}</ul>`
        : `<div class="card empty"><div class="e1">No videos match “${h(ui.q)}”</div>Try a shorter word, like “thyroid”.</div>`);
  } else if (ui.subject) {
    const vs = pool.filter(v => v.subject === ui.subject);
    const tot = vs.reduce((a, v) => a + v.mins, 0);
    list = `<div id="subject-list">${sectionH(`${subjDot(ui.subject)}${h(ui.subject)}`, `<span class="num">${vs.length} videos · ${hrs(tot)}</span>`)}</div>
      <ul class="card flush list">${vs.map(v => videoItem(v)).join('')}</ul>`;
  }

  const pinsCard = S.pins.length ? `<button class="card tomorrow" data-act="pins"><span class="rbadge" style="--h:45">📌</span><span class="grow"><span class="t">High-yield</span><span class="s">${S.pins.length} pinned fact${S.pins.length > 1 ? 's' : ''}, by subject</span></span><span class="faint">›</span></button>` : '';
  const rcAll = recallCards().length, rcDue = recallDue().length;
  const recallTile = rcAll ? `<button class="card tomorrow" data-act="recall"><span class="rbadge" style="--h:265">🧠</span><span class="grow"><span class="t">Recall</span><span class="s">${rcDue ? `${rcDue} due` : 'Nothing due'} · ${rcAll} card${rcAll > 1 ? 's' : ''}</span></span><span class="faint">›</span></button>` : '';
  const hubCards = `${libraryCard()}${ankiCard()}${recallTile}${pinsCard}`;
  const hub = hubCards ? `<div class="lib-hub">${hubCards}</div>` : '';
  const head = src === 'both' ? ({ all: 'Marrow WOR + CoreBTR', wor: 'Marrow WOR', btr: 'CoreBTR' }[pick] || 'Marrow WOR + CoreBTR') : srcLong();
  const filterBar = src === 'both' ? `<div style="margin:6px 0 10px">${seg('lib-src', [['all', 'All'], ['wor', 'WOR'], ['btr', 'CoreBTR']], pick)}</div>` : '';

  return q ? list : `${hub}${sectionH(head, 'tap a subject')}${filterBar}<div class="subjects">${grid}</div>${list}`;
}

export function view() {
  const { pool } = libFilter();
  return {
    title: 'Library',
    meta: `<span class="num">${pool.filter(v => prog(v.id).fr).length} / ${pool.length}</span> watched`,
    html: `
  <div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>
    <input id="q" type="search" placeholder="Search videos, topics, tags" value="${h(S.ui.q)}" autocomplete="off" enterkeyhint="search"></div>
  <div id="lib-results">${results()}</div>`,
  };
}

export const actions = {
  'lib-src': el => { S.ui.libSrc = el.dataset.v; S.ui.subject = null; save(); },
  'subject': el => {
    S.ui.subject = S.ui.subject === el.dataset.s ? null : el.dataset.s; save();
    return () => S.ui.subject && document.getElementById('subject-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
};
