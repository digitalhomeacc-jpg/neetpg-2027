// Scrubbable canvas charts (no libraries). A view renders <div class="cx" data-chart="study|tests" data-pts='[…]'>
// with a <canvas> and a readout pill inside; this module finds them after each render, draws at the
// screen's pixel density and lets a finger scrub sideways, snapping to each day/test with a light detent.
import { haptic } from './ui.js';
import { fmtDay, mins } from './core.js';

const state = new WeakMap(); // canvas → { key, pts, sel, kind }
const alpha = (c, a) => /^#[0-9a-f]{6}$/i.test(c) ? c + Math.round(a * 255).toString(16).padStart(2, '0') : `rgba(76,201,192,${a})`;
const css = (el, v, d) => getComputedStyle(el).getPropertyValue(v).trim() || d;
const PAD = { l: 8, r: 8, t: 14, b: 22 };

function geom(cv, n) {
  const w = cv.clientWidth, h = cv.clientHeight;
  const x = i => PAD.l + (n < 2 ? (w - PAD.l - PAD.r) / 2 : (i / (n - 1)) * (w - PAD.l - PAD.r));
  return { w, h, x };
}

function draw(cv) {
  const st = state.get(cv); if (!st) return;
  const { pts, sel, kind } = st, n = pts.length;
  const dpr = window.devicePixelRatio || 1, { w, h, x } = geom(cv, n);
  if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const acc = css(cv, '--accent', '#4cc9c0'), muted = css(cv, '--faint', '#888'), line = css(cv, '--line', 'rgba(127,127,127,.2)');
  const gold = '#e5b84b';
  const vals = kind === 'study' ? pts.map(p => p.v) : pts.map(p => p.acc);
  const tg = kind === 'study' ? pts.map(p => p.tgt) : pts.map(() => st.target);
  const hi = kind === 'study' ? Math.max(60, ...vals, ...tg) * 1.12 : 100;
  const lo = kind === 'study' ? 0 : Math.max(0, Math.floor(Math.min(...vals, st.target) / 10) * 10 - 10);
  const y = v => PAD.t + (1 - (v - lo) / (hi - lo)) * (h - PAD.t - PAD.b);
  // grid
  g.strokeStyle = line; g.lineWidth = 1;
  for (const f of [0, .5, 1]) { const yy = Math.round(PAD.t + f * (h - PAD.t - PAD.b)) + .5; g.beginPath(); g.moveTo(PAD.l, yy); g.lineTo(w - PAD.r, yy); g.stroke(); }
  // target line (dashed)
  g.setLineDash([4, 4]); g.strokeStyle = gold; g.globalAlpha = .75; g.lineWidth = 1.5; g.beginPath();
  tg.forEach((v, i) => { const X = x(i), Y = y(v); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  // series: smooth curve via midpoints
  const P = vals.map((v, i) => [x(i), y(v)]);
  const path = () => { g.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i], mx = (x0 + x1) / 2; g.bezierCurveTo(mx, y0, mx, y1, x1, y1); } };
  if (kind === 'study' && n > 1) {
    const grad = g.createLinearGradient(0, PAD.t, 0, h - PAD.b); grad.addColorStop(0, alpha(acc, .4)); grad.addColorStop(1, alpha(acc, 0));
    g.beginPath(); path(); g.lineTo(P[n - 1][0], y(lo)); g.lineTo(P[0][0], y(lo)); g.closePath(); g.fillStyle = grad; g.fill();
  }
  g.beginPath(); if (n > 1) path(); g.strokeStyle = acc; g.lineWidth = 2.2; g.lineJoin = 'round'; g.stroke();
  // nodes (tests glow; study gets a dot only where selected)
  if (kind === 'tests') P.forEach(([X, Y], i) => { const hit = vals[i] >= st.target; g.save(); g.shadowColor = hit ? gold : acc; g.shadowBlur = i === sel ? 14 : 7; g.fillStyle = hit ? gold : acc; g.beginPath(); g.arc(X, Y, i === sel ? 5.5 : 3.8, 0, 7); g.fill(); g.restore(); });
  // scrub line + selected node
  if (sel != null && P[sel]) {
    const [X, Y] = P[sel];
    g.strokeStyle = muted; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(X) + .5, PAD.t - 6); g.lineTo(Math.round(X) + .5, h - PAD.b); g.stroke();
    g.save(); g.shadowColor = acc; g.shadowBlur = 12; g.fillStyle = acc; g.beginPath(); g.arc(X, Y, 5, 0, 7); g.fill(); g.restore();
    g.fillStyle = css(cv, '--surface', '#111'); g.beginPath(); g.arc(X, Y, 2.2, 0, 7); g.fill();
  }
  // x labels: first, middle, last
  g.fillStyle = muted; g.font = '600 10.5px -apple-system, system-ui, sans-serif'; g.textBaseline = 'alphabetic';
  const lab = i => kind === 'study' ? pts[i].lab : `${i + 1}`;
  for (const i of [...new Set([0, Math.floor((n - 1) / 2), n - 1])]) { g.textAlign = i === 0 ? 'left' : i === n - 1 ? 'right' : 'center'; g.fillText(lab(i), x(i), h - 6); }
  pill(cv);
}

function pill(cv) {
  const st = state.get(cv), el = cv.parentElement?.querySelector('.cx-pill'); if (!st || !el) return;
  const p = st.pts[st.sel]; if (!p) { el.textContent = ''; return; }
  if (st.kind === 'study') {
    el.innerHTML = `<b>${p.lab2}</b><span>${mins(p.v)} studied</span><span>${p.q} Qs</span>${p.duty ? `<span>${mins(p.duty)} duty</span>` : ''}`;
  } else {
    const prev = st.pts[st.sel - 1], d = prev ? p.acc - prev.acc : null;
    el.innerHTML = `<b>${p.name}</b><span>${fmtDay(p.date)}</span><span>${p.score}/${p.max} · ${Math.round(p.acc)}%</span>${d != null ? `<span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}</span>` : ''}`;
  }
  const { w, x } = geom(cv, st.pts.length), X = x(st.sel), pw = el.offsetWidth;
  el.style.transform = `translateX(${Math.max(0, Math.min(w - pw, X - pw / 2))}px)`;
}

function bind(cv) {
  if (cv._cx) return; cv._cx = 1;
  let start = null, lock = null;
  const at = e => { const st = state.get(cv), r = cv.getBoundingClientRect(), { x } = geom(cv, st.pts.length); let best = 0, bd = 1e9;
    st.pts.forEach((_, i) => { const d = Math.abs(x(i) - (e.clientX - r.left)); if (d < bd) { bd = d; best = i; } }); return best; };
  const pick = e => { const st = state.get(cv), i = at(e); if (i !== st.sel) { st.sel = i; haptic('swipeDetent'); draw(cv); } };
  cv.addEventListener('pointerdown', e => { start = [e.clientX, e.clientY]; lock = null; if (e.pointerType === 'mouse') { lock = 'x'; pick(e); } });
  cv.addEventListener('pointermove', e => {
    if (!start) return;
    if (!lock) { const dx = Math.abs(e.clientX - start[0]), dy = Math.abs(e.clientY - start[1]); if (dx + dy < 6) return; lock = dx > dy ? 'x' : 'y'; if (lock === 'x') try { cv.setPointerCapture(e.pointerId); } catch { /* */ } }
    if (lock === 'x') { e.preventDefault(); pick(e); }
  });
  const end = e => { if (start && !lock && e.type === 'pointerup') pick(e); start = null; lock = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  new ResizeObserver(() => draw(cv)).observe(cv);
}

export function mountCharts(root = document) {
  for (const box of root.querySelectorAll('.cx[data-chart]')) {
    const cv = box.querySelector('canvas'); if (!cv) continue;
    const key = box.dataset.pts + '|' + (box.dataset.target || '');
    const old = state.get(cv);
    if (!old || old.key !== key) {
      let pts = []; try { pts = JSON.parse(box.dataset.pts || '[]'); } catch { /* bad data: empty chart */ }
      state.set(cv, { key, pts, kind: box.dataset.chart, target: +box.dataset.target || 0, sel: old && old.sel < pts.length ? old.sel : pts.length - 1 });
    }
    bind(cv); draw(cv);
  }
}

// Re-mount whenever a render adds or changes a chart.
let queued = false;
new MutationObserver(recs => { if (queued || recs.every(r => r.target.closest?.('.cx-pill') || r.target.parentElement?.closest('.cx-pill'))) return; if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; mountCharts(); }); })
  .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-pts'] });
