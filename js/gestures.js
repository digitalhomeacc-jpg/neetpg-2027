// Spring swipe rows. Any <li data-swipe-row data-sw="vid|rev" data-id> follows a sideways drag
// (angle-locked so vertical scrolling stays native): past 68px right it logs (a lecture: watched;
// a revision: opens its recall step, since logging one needs a rating), past 68px left it moves a
// lecture to tomorrow. Both lecture actions come with Undo. Short drags spring back.
import { S, BY, prog, save, today, addDays, metrics, forecast } from './core.js';
import { haptic, toast } from './ui.js';
import { playSfx } from './sfx.js';

const TRIP = 68, MAX = 132;
const rerender = () => { save(); document.dispatchEvent(new Event('pg27:render')); };

function watched(id) {
  if (prog(id).fr) { toast('Already watched'); return; }
  const before = S.progress[id] ? JSON.parse(JSON.stringify(S.progress[id])) : null;
  (S.progress[id] ||= {}).fr = { d: today(), t: new Date().toISOString() };
  playSfx('tick'); rerender();
  toast(`Watched: ${BY[id]?.title || 'lecture'}`, () => { if (before) S.progress[id] = before; else delete S.progress[id]; rerender(); });
}

function tomorrow(id) {
  if (prog(id).fr) { toast('Already watched'); return; }
  const t = today(), tmr = addDays(t, 1);
  const snap = { a: S.plan[t] ? [...S.plan[t]] : null, b: S.plan[tmr] ? [...S.plan[tmr]] : null };
  // An unplanned tomorrow would lose its suggestions once it holds one lecture: keep them in it.
  let next = S.plan[tmr]?.length ? [...S.plan[tmr]] : (forecast(metrics()).find(d => d.date === tmr)?.items || []).map(x => x.v.id);
  next = [id, ...next.filter(x => x !== id)];
  if (S.plan[t]) { S.plan[t] = S.plan[t].filter(x => x !== id); if (!S.plan[t].length) delete S.plan[t]; }
  S.plan[tmr] = next;
  playSfx('tick'); rerender();
  toast(`Moved to tomorrow: ${BY[id]?.title || 'lecture'}`, () => {
    if (snap.a) S.plan[t] = snap.a; else delete S.plan[t];
    if (snap.b) S.plan[tmr] = snap.b; else delete S.plan[tmr];
    rerender();
  });
}

function commit(row, dir) {
  const id = row.dataset.id, kind = row.dataset.sw;
  if (kind === 'rev') {
    if (dir > 0) { swallow = 0; row.querySelector('[data-act="revise"]')?.click(); }
    else toast('Revisions keep their interval: open one to log it, or skip it from Revisions');
    return;
  }
  if (dir > 0) watched(id); else tomorrow(id);
}

let g = null, swallow = 0;
const set = (row, x) => {
  row.style.setProperty('--sx', `${x}px`); row.style.setProperty('--sxa', `${Math.abs(x)}px`);
  row.classList.toggle('sw-r', x > 0); row.classList.toggle('sw-l', x < 0);
  row.classList.toggle('sw-armed', Math.abs(x) >= TRIP);
};
const reset = row => {
  row.classList.add('sw-back'); set(row, 0);
  setTimeout(() => row.classList.remove('sw-back', 'sw-r', 'sw-l', 'sw-armed'), 320);
};

export function bindSwipes(root = document) {
  if (root._sw) return; root._sw = 1;
  root.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('input,textarea,select,.check')) return;
    const row = e.target.closest('[data-swipe-row]'); if (!row || row.classList.contains('done')) return;
    g = { row, x0: e.clientX, y0: e.clientY, lock: null, dx: 0, armed: false, id: e.pointerId };
  }, { passive: true });
  root.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.lock) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      g.lock = Math.abs(dx) > 1.5 * Math.abs(dy) ? 'x' : 'y';
      if (g.lock === 'y') { g = null; return; }
      g.row.classList.remove('sw-back'); g.row.classList.add('sw-drag');
      try { g.row.setPointerCapture(e.pointerId); } catch { /* */ }
    }
    // Rubber band past the trip point.
    const a = Math.abs(dx), x = Math.sign(dx) * (a <= TRIP ? a : Math.min(MAX, TRIP + (a - TRIP) * 0.45));
    g.dx = dx; set(g.row, x);
    const armed = a >= TRIP;
    if (armed !== g.armed) { g.armed = armed; if (armed) haptic('swipeDetent'); }
  });
  const end = e => {
    if (!g || e.pointerId !== g.id) return;
    const { row, lock, dx } = g; g = null;
    if (lock !== 'x') return;
    row.classList.remove('sw-drag'); swallow = Date.now();
    if (e.type === 'pointerup' && Math.abs(dx) >= TRIP) {
      haptic('swipeDetent');
      row.classList.add('sw-back'); set(row, Math.sign(dx) * MAX);
      setTimeout(() => { reset(row); commit(row, Math.sign(dx)); }, 140);
    } else reset(row);
  };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  // The click that follows a swipe isn't a tap.
  root.addEventListener('click', e => { if (Date.now() - swallow < 400) { e.stopPropagation(); e.preventDefault(); swallow = 0; } }, true);
}
