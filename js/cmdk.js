// Study Spotlight (⌘K, "/", or the search button): type a command or search everything.
// Commands: "25m medicine" starts a 25-minute session on that subject; "50q path 38" or
// "log 40q pharma 31 right" logs a Q-bank session (questions, subject, right); "cockpit",
// "recall", "overdue". Anything else searches subjects, lectures (WOR and BTR), PYT topics,
// open mistakes and pins, and jumps to the one you pick.
import { S, ALL, BY, SUBJECTS, save, today, h, subjDot, uid } from './core.js';
import { haptic, toast } from './ui.js';
import { playSfx } from './sfx.js';
import { startSprint } from './views/focus.js';
import { getPack } from './views/pyt.js';

const ALIAS = {
  anat: 'Anatomy', physio: 'Physiology', biochem: 'Biochemistry', bio: 'Biochemistry', path: 'Pathology', patho: 'Pathology',
  pharma: 'Pharmacology', pharm: 'Pharmacology', micro: 'Microbiology', fmt: 'Forensic Medicine', forensic: 'Forensic Medicine',
  psm: 'Community Medicine', spm: 'Community Medicine', cm: 'Community Medicine', community: 'Community Medicine', ent: 'ENT',
  eye: 'Ophthalmology', ophtho: 'Ophthalmology', ophth: 'Ophthalmology', med: 'Medicine', medicine: 'Medicine', surg: 'Surgery',
  obg: 'Obstetrics & Gynaecology', obgy: 'Obstetrics & Gynaecology', gynae: 'Obstetrics & Gynaecology', peds: 'Paediatrics',
  paeds: 'Paediatrics', pedia: 'Paediatrics', ortho: 'Orthopaedics', derm: 'Dermatology', derma: 'Dermatology', psych: 'Psychiatry',
  psy: 'Psychiatry', anaes: 'Anaesthesia', anesth: 'Anaesthesia', radio: 'Radiology', rad: 'Radiology',
};
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
export function findSubject(word) {
  const w = norm(word); if (!w) return null;
  const a = ALIAS[w] || ALIAS[w.split(' ')[0]];
  if (a && SUBJECTS.includes(a)) return a;
  return SUBJECTS.find(s => norm(s).startsWith(w)) || SUBJECTS.find(s => norm(s).includes(w)) || null;
}

// Run an app action exactly as a tap would (main.js saves, redraws and navigates).
function run(act, data = {}) {
  const b = document.createElement('button'); b.hidden = true; b.dataset.act = act;
  for (const [k, v] of Object.entries(data)) b.dataset[k] = v;
  document.getElementById('view').appendChild(b); b.click(); b.remove();
}

function parseCmd(q) {
  const s = norm(q);
  let m = s.match(/^(\d{1,3})\s*(?:m|min|mins|minutes)\s+(.+)$/);
  if (m) { const sj = findSubject(m[2]), n = +m[1]; if (sj && n >= 5 && n <= 240) return { kind: 'sprint', n, sj, label: `Start ${n} min · ${sj}`, sub: 'Focus session tagged with the subject' }; }
  m = s.match(/^(?:log\s+)?(\d{1,4})\s*q(?:s|uestions)?\s+(.+?)(?:\s+(\d{1,4})(?:\s*(?:right|correct|r))?)?(?:\s+(\d{1,3})\s*m(?:in)?)?$/);
  if (m) {
    const sj = findSubject(m[2]), q = +m[1], c = m[3] != null ? +m[3] : null, mn = m[4] != null ? +m[4] : null;
    if (sj && q > 0 && (c == null || c <= q)) return { kind: 'log', q, c, sj, mn, label: `Log ${q} questions · ${sj}${c != null ? ` · ${c} right` : ''}`, sub: `Q-bank session today${mn ? `, ${mn} min` : ', about a minute a question'}` };
  }
  if (/^(cockpit|focus)$/.test(s)) return { kind: 'cockpit', label: 'Open the study cockpit', sub: 'Full-screen focus timer' };
  if (/^(recall|cards|flashcards)$/.test(s)) return { kind: 'recall', label: 'Recall Arena', sub: 'Your due pins and missed points' };
  if (/^(overdue|debt)$/.test(s)) return { kind: 'overdue', label: 'Subjects by what is overdue', sub: 'Mistakes, pins, recall and stale questions first' };
  return null;
}

function search(q) {
  const s = norm(q); if (s.length < 2) return [];
  const words = s.split(' '), hit = t => { const n = norm(t); return words.every(w => n.includes(w)); };
  const out = [];
  for (const sj of SUBJECTS) if (hit(sj) || findSubject(s) === sj) out.push({ kind: 'subj', sj, label: sj, sub: 'Subject', g: 0 });
  for (const v of ALL) if (hit(v.title)) { out.push({ kind: 'vid', id: v.id, sj: v.subject, label: v.title, sub: `${v.src === 'btr' ? 'CoreBTR' : 'Marrow WOR'} · ${v.subject}`, g: 1 }); if (out.length > 40) break; }
  const pack = getPack();
  if (pack?.tables) { let n = 0; for (const x of pack.tables) if (x.t && hit(x.t)) { out.push({ kind: 'pyt', k: x.k, sj: x.s, label: x.t, sub: `PYT topic${x.s ? ` · ${x.s}` : ''}`, g: 2 }); if (++n >= 8) break; } }
  for (const x of S.mistakes || []) if (!x.done && hit(`${x.note || ''} ${x.subject || ''}`)) out.push({ kind: 'mis', id: x.id, sj: x.subject, label: x.note || 'Mistake', sub: `Open mistake · ${x.subject || ''}`, g: 3 });
  for (const p of S.pins || []) if (!p.done && hit(p.text || '')) out.push({ kind: 'pin', id: p.video, sj: BY[p.video]?.subject, label: p.text, sub: `Pin · ${BY[p.video]?.title || ''}`, g: 4 });
  return out.sort((a, b) => a.g - b.g).slice(0, 30);
}

let root = null, items = [], sel = 0;
const G = ['Subjects', 'Lectures', 'PYT topics', 'Mistakes', 'Pins'];

function paint() {
  const q = root.querySelector('input').value, c = parseCmd(q);
  items = [...(c ? [{ ...c, g: -1 }] : []), ...search(q)];
  sel = Math.min(sel, Math.max(0, items.length - 1));
  let last = null;
  root.querySelector('.ck-res').innerHTML = !q.trim()
    ? `<div class="ck-tips"><b>Try</b><span>25m medicine</span><span>50q path 38</span><span>log 40q pharma 31 right</span><span>cockpit</span><span>recall</span><span>overdue</span></div>`
    : items.length ? items.map((x, i) => { const head = x.g !== last ? `<div class="ck-g">${x.g < 0 ? 'Command' : G[x.g]}</div>` : ''; last = x.g;
      return `${head}<button class="ck-it${i === sel ? ' on' : ''}${x.g < 0 ? ' cmd' : ''}" data-i="${i}">${x.sj ? subjDot(x.sj) : '<i class="ck-bolt">⌘</i>'}<span><b>${h(x.label)}</b><em>${h(x.sub || '')}</em></span></button>`; }).join('')
    : '<div class="ck-none">Nothing found. Try a subject, a lecture title, or a command like “25m surgery”.</div>';
  root.querySelector('.ck-it.on')?.scrollIntoView({ block: 'nearest' });
}

function choose(x) {
  if (!x) return;
  closeCmdK();
  if (x.kind === 'sprint') { startSprint({ goal: x.n, sprint: false, subj: x.sj }); haptic('start'); playSfx('tick'); return; }
  if (x.kind === 'log') {
    const id = uid(), m = x.mn || Math.max(1, Math.round(x.q));
    S.sessions.push({ id, d: today(), t: new Date().toISOString(), m, kind: 'qbank', q: x.q, ...(x.c != null ? { c: x.c } : {}), subj: x.sj });
    save(); playSfx('done'); haptic('done'); document.dispatchEvent(new Event('pg27:render'));
    toast(`Logged ${x.q} questions · ${x.sj}${x.c != null ? ` · ${x.c} right` : ''}`, () => { S.sessions = S.sessions.filter(s => s.id !== id); save(); document.dispatchEvent(new Event('pg27:render')); });
    return;
  }
  if (x.kind === 'cockpit') { if (!S.focus?.running) startSprint({ goal: 50, sprint: true }); setTimeout(() => run('cockpit-open'), 60); return; }
  if (x.kind === 'recall') return run('recall-go');
  if (x.kind === 'overdue') { S.ui.sbSort = 'overdue'; save(); return run('subjects'); }
  if (x.kind === 'subj') { run('subjects'); setTimeout(() => run('sb-open', { v: x.sj }), 80); return; }
  if (x.kind === 'vid' || x.kind === 'pin') return run('open-video', { id: x.id });
  if (x.kind === 'pyt') return run('pyt-open', { k: x.k });
  if (x.kind === 'mis') return run('edit-mistake', { id: x.id });
}

export function openCmdK() {
  if (root) return;
  root = document.createElement('div'); root.className = 'ck-wrap'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Search and commands');
  root.innerHTML = `<div class="ck-scrim"></div><div class="ck-panel"><div class="ck-in"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
    <input type="search" enterkeyhint="go" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search or type a command"><kbd>esc</kbd></div><div class="ck-res"></div></div>`;
  document.body.appendChild(root);
  const inp = root.querySelector('input');
  inp.addEventListener('input', () => { sel = 0; paint(); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); paint(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(items[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCmdK(); }
  });
  root.querySelector('.ck-scrim').addEventListener('click', closeCmdK);
  root.querySelector('.ck-res').addEventListener('click', e => { const b = e.target.closest('.ck-it'); if (b) choose(items[+b.dataset.i]); });
  sel = 0; paint(); haptic('log');
  requestAnimationFrame(() => { root?.classList.add('show'); inp.focus(); });
}
export const actions = { cmdk: () => { openCmdK(); } };
export function closeCmdK() {
  if (!root) return;
  const r = root; root = null; r.classList.remove('show');
  setTimeout(() => r.remove(), 200);
}

document.addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); root ? closeCmdK() : openCmdK(); }
  else if (e.key === '/' && !typing && !root) { e.preventDefault(); openCmdK(); }
});
