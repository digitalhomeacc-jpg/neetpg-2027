// Shared bits of UI: rings, list rows, the bottom sheet, toasts.
import { S, prog, PASSES, frSource, metrics, passMins, h, mins, sp, fmtDow, subjDot } from './core.js';
export const clockTime = iso => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

export const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
export const ICON = {
  flame: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 3c.5 3-2 4.5-2 7a2 2 0 0 0 4 0c0-.8-.3-1.5-.6-2 2.3 1.2 4.1 3.8 4.1 6.5A5.5 5.5 0 0 1 12 20a5.5 5.5 0 0 1-5.5-5.5C6.5 9.5 11 8 12 3z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 5v14M5 12h14"/></svg>',
  chev: '<svg viewBox="0 0 24 24" class="ic"><path d="M9 6l6 6-6 6"/></svg>',
  gear: '<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/></svg>',
  back: '<svg viewBox="0 0 24 24" class="ic"><path d="M15 6l-6 6 6 6"/></svg>',
  cal: '<svg viewBox="0 0 24 24" class="ic"><rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  share: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 3.5v12M7.5 8L12 3.5 16.5 8"/><path d="M5.5 12.5v5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-5"/></svg>',
  play: '<svg viewBox="0 0 24 24" class="ic"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>',
  x: '<svg viewBox="0 0 24 24" class="ic"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  down: '<svg viewBox="0 0 24 24" class="ic"><path d="M6 9l6 6 6-6"/></svg>',
  timer: '<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/></svg>',
  test: '<svg viewBox="0 0 24 24" class="ic"><path d="M8 4.5h8M9 4.5v5.2L4.8 17.4A2 2 0 0 0 6.6 20.5h10.8a2 2 0 0 0 1.8-3.1L15 9.7V4.5"/></svg>',
  bug: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 20a6 6 0 0 1-6-6v-3a6 6 0 0 1 12 0v3a6 6 0 0 1-6 6zM12 9v11M6 13H3M21 13h-3M7 6.5L5 4.5M17 6.5l2-2"/></svg>',
  search: '<svg viewBox="0 0 24 24" class="ic"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
  copy: '<svg viewBox="0 0 24 24" class="ic"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>',
};

export function ring(frac, big, of, size = 116, mark = 0) {
  const r = 48, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
  // `mark` draws a notch on the ring, e.g. where the bare minimum sits.
  const a = mark * 2 * Math.PI, mx = 58 + r * Math.cos(a), my = 58 + r * Math.sin(a);
  const notch = mark > 0 && mark < 1 ? `<circle class="notch" cx="${mx}" cy="${my}" r="4"/>` : '';
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 116 116"><circle class="track" cx="58" cy="58" r="${r}"/>
    <circle class="bar" cx="58" cy="58" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}"${f === 0 ? ' style="opacity:0"' : ''}/>${notch}</svg>
    <div class="label"><div class="big num">${big}</div><div class="of">${of}</div></div></div>`;
}
export function miniRing(frac, cls = '') {
  const r = 9, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
  return `<svg class="mini ${cls}" viewBox="0 0 24 24"><circle class="track" cx="12" cy="12" r="${r}"/>
    <circle class="bar" cx="12" cy="12" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}"${f === 0 ? ' style="opacity:0"' : ''}/>
    ${f >= 1 ? `<path class="tick" d="M8 12.3l2.6 2.6L16 9.5"/>` : ''}</svg>`;
}

export function revPill(p) {
  let n = 0; for (const k of PASSES.slice(1)) if (p[k]) n++;
  return n ? `<span class="pill good">R${n}</span>` : '';
}

// A lecture in a list: its runtime first (what targets count), then about how long it takes you at
// the pace the planner uses (the same speed it's labelled with).
export function videoItem(v, { showSubject = false, showBlock = true, note = '' } = {}) {
  const p = prog(v.id), done = !!p.fr, both = frSource() === 'both';
  const bits = [];
  if (both) bits.push(`<span class="src-tag ${v.src}">${v.src === 'btr' ? 'BTR' : 'WOR'}</span>`);
  if (showSubject) bits.push(h(v.subject));
  if (showBlock && !done && v.block != null) bits.push(`Block ${v.block}`);
  if (done) bits.push(`<span class="stamp">✓ Watched ${fmtDow(p.fr.d)}${p.fr.t ? ` · ${clockTime(p.fr.t)}` : ''}</span> ${p.fr.m != null ? mins(p.fr.m) : `~${mins(passMins(v, p.fr))}`}`);
  else { const s = metrics().planSpeed; bits.push(`${mins(v.mins)} · ~${mins(v.mins / s)} at ${sp(s)}`); }
  if (note) bits.push(`<span class="warn-t">${h(note)}</span>`);
  const open = S.mistakes.filter(x => x.video === v.id && !x.done).length;
  return `<li class="item${done ? ' done' : ''}">
    <button class="check${done ? ' on' : ''}" data-act="${done ? 'unmark' : 'mark'}" data-id="${v.id}" aria-label="${done ? 'Watched: tap to undo' : 'Mark watched'}">${CHECK}</button>
    <button class="open" data-act="open-video" data-id="${v.id}">
      <div class="t">${h(v.title)}</div>
      <div class="s num">${showSubject ? subjDot(v.subject) : ''}${bits.join(' · ')}</div></button>
    <div class="end">${open ? `<span class="pill bad">${open}</span>` : ''}${revPill(p)}${done ? '' : `<button class="play" data-act="study-now" data-id="${v.id}" aria-label="Study now">${ICON.play}</button>`}</div>
  </li>`;
}

/* ---------- in-place DOM morphing (preserves CSS transitions & scroll) ---------- */
function nodeKey(n) {
  if (n.nodeType === 3) return '#t';
  if (n.nodeType === 8) return '#c';
  if (n.nodeType !== 1) return '';
  if (n.id) return `#${n.id}`;
  const ds = n.dataset;
  if (ds?.act) {
    const act = ds.act === 'mark' || ds.act === 'unmark' ? 'mark*' : ds.act;
    return `a:${act}:${ds.id || ''}:${ds.v || ''}:${ds.k || ''}:${ds.d || ''}:${ds.s || ''}`;
  }
  if (ds?.sec) return `sec:${ds.sec}`;
  if (n.tagName === 'LI') {
    const idEl = n.querySelector('[data-id]');
    if (idEl) return `li:${idEl.dataset.id}:${idEl.dataset.k || ''}`;
  }
  const c = n.classList;
  return c?.length ? `${n.tagName}.${c[0]}${c[1] ? '.' + c[1] : ''}` : n.tagName;
}

const canMorph = (cur, next, cKey, nKey) =>
  cur.nodeType === next.nodeType && cKey === nKey &&
  (cur.nodeType !== 1 || (cur.tagName === next.tagName && cur.namespaceURI === next.namespaceURI));

function morphAttrs(cur, next) {
  const isSeg = cur.classList?.contains('seg');
  const segReady = isSeg && cur.classList.contains('seg-ready');
  const segVars = isSeg ? ['--seg-x', '--seg-y', '--seg-w', '--seg-h'].map(k => [k, cur.style.getPropertyValue(k)]) : null;
  const isDetails = cur.tagName === 'DETAILS';

  for (let i = cur.attributes.length - 1; i >= 0; i--) {
    const name = cur.attributes[i].name;
    if (name === 'open' && isDetails && !cur.classList.contains('lib-sec')) continue;
    if (name === 'style' && isSeg && !next.hasAttribute('style')) continue;
    if (!next.hasAttribute(name)) cur.removeAttribute(name);
  }
  for (let i = 0; i < next.attributes.length; i++) {
    const { name, value } = next.attributes[i];
    if (name === 'class' && segReady) {
      const target = `${value} seg-ready`;
      if (cur.getAttribute('class') !== target) cur.setAttribute('class', target);
      continue;
    }
    if (cur.getAttribute(name) !== value) cur.setAttribute(name, value);
  }
  if (segVars) {
    for (const [k, val] of segVars) if (val) cur.style.setProperty(k, val);
  }

  if (isDetails && next.hasAttribute('open')) cur.open = true;
  else if (isDetails && cur.classList.contains('lib-sec') && !next.hasAttribute('open')) cur.open = false;

  const active = document.activeElement === cur;
  if (cur.tagName === 'INPUT') {
    if (cur.type === 'checkbox' || cur.type === 'radio') {
      cur.checked = next.hasAttribute('checked');
    } else if (cur.type !== 'file' && !active) {
      const v = next.hasAttribute('value') ? next.getAttribute('value') : '';
      if (cur.value !== v) cur.value = v;
    }
  } else if (cur.tagName === 'TEXTAREA' && !active) {
    const v = next.textContent;
    if (cur.value !== v) cur.value = v;
  }
}

function morphNode(cur, next) {
  if (cur.nodeType === 3 || cur.nodeType === 8) {
    if (cur.nodeValue !== next.nodeValue) cur.nodeValue = next.nodeValue;
    return;
  }
  if (cur.nodeType !== 1) return;
  morphAttrs(cur, next);
  if (cur.tagName === 'TEXTAREA') return;
  morphChildren(cur, next);
  if (cur.tagName === 'SELECT' && document.activeElement !== cur) {
    const sel = next.querySelector('option[selected]');
    const v = sel ? sel.value : next.value;
    if (cur.value !== v) cur.value = v;
  }
}

function morphChildren(curParent, nextParent) {
  const nextNodes = [...nextParent.childNodes];
  const nextKeys = nextNodes.map(nodeKey);
  const curNodes = [...curParent.childNodes];
  const neededFrom = from => {
    const s = new Set();
    for (let k = from; k < nextKeys.length; k++) s.add(nextKeys[k]);
    return s;
  };
  let ci = 0;
  for (let ni = 0; ni < nextNodes.length; ni++) {
    const next = nextNodes[ni], nKey = nextKeys[ni];
    let matchIdx = -1;
    if (ci < curNodes.length) {
      if (canMorph(curNodes[ci], next, nodeKey(curNodes[ci]), nKey)) {
        matchIdx = ci;
      } else {
        for (let j = ci + 1; j < curNodes.length; j++) {
          if (canMorph(curNodes[j], next, nodeKey(curNodes[j]), nKey)) { matchIdx = j; break; }
        }
      }
    }
    if (matchIdx === ci) {
      morphNode(curNodes[ci], next);
      ci++;
    } else if (matchIdx > ci) {
      const later = neededFrom(ni + 1);
      while (ci < matchIdx) {
        if (later.has(nodeKey(curNodes[ci]))) break;
        curNodes[ci].remove();
        curNodes.splice(ci, 1);
        matchIdx--;
      }
      if (ci === matchIdx) {
        morphNode(curNodes[ci], next);
        ci++;
      } else {
        const matched = curNodes[matchIdx];
        curParent.insertBefore(matched, curNodes[ci]);
        curNodes.splice(matchIdx, 1);
        curNodes.splice(ci, 0, matched);
        morphNode(matched, next);
        ci++;
      }
    } else {
      if (ci < curNodes.length) {
        const later = neededFrom(ni + 1);
        while (ci < curNodes.length && !later.has(nodeKey(curNodes[ci]))) {
          curNodes[ci].remove();
          curNodes.splice(ci, 1);
        }
      }
      const clone = document.importNode(next, true);
      curParent.insertBefore(clone, curNodes[ci] || null);
      curNodes.splice(ci, 0, clone);
      ci++;
    }
  }
  while (ci < curNodes.length) {
    curNodes[ci].remove();
    curNodes.splice(ci, 1);
  }
}

export function patchDOM(container, nextHtml) {
  if (!container) return;
  if (!container.firstChild) { container.innerHTML = nextHtml; return; }
  const tpl = document.createElement('template');
  tpl.innerHTML = nextHtml;
  morphChildren(container, tpl.content);
}

/* ---------- sliding segmented controls ---------- */
export function syncSegs(root = document) {
  if (!root?.querySelectorAll) return;
  for (const s of root.querySelectorAll('.seg')) {
    const on = s.querySelector('button[aria-pressed="true"]');
    if (!on) { s.style.setProperty('--seg-w', '0px'); continue; }
    const w = on.offsetWidth, ht = on.offsetHeight;
    if (!w || !ht) continue;
    s.style.setProperty('--seg-x', `${on.offsetLeft}px`);
    s.style.setProperty('--seg-y', `${on.offsetTop}px`);
    s.style.setProperty('--seg-w', `${w}px`);
    s.style.setProperty('--seg-h', `${ht}px`);
    if (!s.classList.contains('seg-ready')) {
      requestAnimationFrame(() => s.classList.add('seg-ready'));
    }
  }
}

/* ---------- bottom sheet ---------- */
let sheetFn = null, sheetGuard = null, dismissing = false;
export function openSheet(fn, opts = {}) {
  const existing = document.querySelector('#sheet-root .sheet:not(.leave):not(.gone)');
  const prev = sheetFn, swap = !!existing && sheetFn && sheetFn !== fn;
  sheetFn = fn;
  sheetGuard = typeof opts?.guard === 'function' ? opts.guard : null;
  if (prev && prev !== fn) document.dispatchEvent(new CustomEvent('pg27:sheetclose', { detail: prev }));
  if (swap) {
    const content = existing.querySelector('.sheet-content');
    if (content) {
      existing.scrollTop = 0;
      content.innerHTML = sheetFn();
      content.classList.remove('swap');
      void content.offsetWidth;
      content.classList.add('swap');
      syncSegs(content);
      return;
    }
  }
  renderSheet(true);
}
export function closeSheet() {
  const prev = sheetFn;
  sheetFn = null; sheetGuard = null; document.body.classList.remove('locked');
  if (prev) document.dispatchEvent(new CustomEvent('pg27:sheetclose', { detail: prev }));
  const root = document.getElementById('sheet-root'), sh = root.querySelector('.sheet');
  if (!sh || matchMedia('(prefers-reduced-motion: reduce)').matches) { root.innerHTML = ''; return; }
  // Keep the old sheet on screen just long enough to slide away; a new sheet replaces it at once.
  const scrim = root.querySelector('.scrim');
  if (scrim) { scrim.classList.remove('enter'); scrim.classList.add('leave'); }
  sh.classList.remove('enter'); sh.classList.add('leave');
  root.querySelectorAll('[data-act]').forEach(el => el.removeAttribute('data-act'));
  setTimeout(() => { if (!sheetFn && root.querySelector('.sheet.leave')) root.innerHTML = ''; }, 280);
}
export async function dismissSheet() {
  if (!sheetFn || dismissing) return false;
  const g = sheetGuard ? sheetGuard() : null;
  if (g) {
    dismissing = true;
    const ok = await askConfirm(g);
    dismissing = false;
    if (!ok) return false;
  }
  closeSheet();
  document.dispatchEvent(new Event('pg27:render'));
  return true;
}
export const sheetOpen = () => !!sheetFn;
export function renderSheet(first = false) {
  const root = document.getElementById('sheet-root');
  if (!sheetFn) { if (!root.querySelector('.sheet.leave, .sheet.gone')) root.innerHTML = ''; return; }
  const existing = root.querySelector('.sheet:not(.leave):not(.gone)');
  const content = existing?.querySelector('.sheet-content');
  if (!first && existing && content) {
    patchDOM(content, sheetFn());
    syncSegs(content);
    document.body.classList.add('locked');
    return;
  }
  root.innerHTML = `<div class="scrim enter" data-act="close"></div>
    <div class="sheet enter" role="dialog" aria-modal="true"><div class="grab-area"><div class="grab"></div></div><div class="sheet-content">${sheetFn()}</div></div>`;
  const sh = root.querySelector('.sheet'), scrim = root.querySelector('.scrim');
  document.body.classList.add('locked');
  dragToClose(sh, scrim);
  syncSegs(sh);
}

// Swipe a sheet down (with flick velocity & subtle upward rubber-band) like a native iOS sheet.
function dragToClose(sh, scrim) {
  let y0 = null, dy = 0, lastY = 0, lastT = 0, vy = 0, engaged = false, canRubberUp = false, snapTimer = 0;
  sh.addEventListener('touchstart', e => {
    if (sh.classList.contains('leave') || sh.classList.contains('gone')) return;
    if (sh.scrollTop > 0 || e.target.closest('input, textarea, select, input[type=range]')) return;
    clearTimeout(snapTimer);
    sh.style.transition = '';
    if (scrim) scrim.style.transition = '';
    y0 = lastY = e.touches[0].clientY;
    lastT = performance.now();
    dy = 0; vy = 0; engaged = false;
    canRubberUp = !!e.target.closest('.grab-area') || sh.scrollHeight <= sh.clientHeight + 1;
  }, { passive: true });

  sh.addEventListener('touchmove', e => {
    if (y0 == null) return;
    const nowY = e.touches[0].clientY, nowT = performance.now(), dt = nowT - lastT;
    if (dt > 0) vy = 0.6 * ((nowY - lastY) / dt) + 0.4 * vy;
    lastY = nowY; lastT = nowT;
    dy = nowY - y0;
    if (!engaged) {
      if (dy > 4) engaged = true;
      else if (dy < -4 && canRubberUp) engaged = true;
      else if (dy < -4) { y0 = null; return; }
      else return;
    }
    sh.classList.add('dragging');
    if (dy >= 0) {
      sh.style.transform = `translate3d(0, ${dy}px, 0)`;
      if (scrim) scrim.style.opacity = String(Math.max(0, 1 - dy / (Math.max(260, sh.offsetHeight) * 0.85)));
    } else {
      const rubber = -Math.pow(-dy, 0.68);
      sh.style.transform = `translate3d(0, ${rubber}px, 0)`;
      if (scrim) scrim.style.opacity = '';
    }
    e.preventDefault();
  }, { passive: false });

  const finish = () => {
    if (y0 == null) return;
    const wasEngaged = engaged, d = dy, v = vy;
    y0 = null; engaged = false;
    sh.classList.remove('dragging');
    if (!wasEngaged) return;
    if (d > 95 || (d > 28 && v > 0.55)) {
      if (sheetGuard && sheetGuard()) {
        sh.style.transition = 'transform .36s var(--ease-spring, cubic-bezier(.22, 1, .36, 1))';
        sh.style.transform = '';
        if (scrim) { scrim.style.transition = 'opacity .25s ease'; scrim.style.opacity = ''; }
        snapTimer = setTimeout(() => { sh.style.transition = ''; if (scrim) scrim.style.transition = ''; }, 360);
        dismissSheet();
        return;
      }
      const root = document.getElementById('sheet-root'), prev = sheetFn;
      sheetFn = null; sheetGuard = null;
      document.body.classList.remove('locked');
      if (prev) document.dispatchEvent(new CustomEvent('pg27:sheetclose', { detail: prev }));
      root.querySelectorAll('[data-act]').forEach(el => el.removeAttribute('data-act'));
      // Marked as leaving, so a sheet opened in the next moment starts fresh instead of filling this one.
      sh.classList.add('gone'); // (not .leave: that runs the slide-down animation over the drag's own)
      sh.style.transition = 'transform .24s cubic-bezier(.32, .72, 0, 1)';
      sh.style.transform = 'translate3d(0, 105%, 0)';
      if (scrim) { scrim.style.transition = 'opacity .22s ease'; scrim.style.opacity = '0'; }
      setTimeout(() => {
        if (!sheetFn && sh.parentNode === root) root.innerHTML = '';
        document.dispatchEvent(new Event('pg27:render'));
      }, 230);
    } else {
      sh.style.transition = 'transform .36s cubic-bezier(.22, 1, .36, 1)';
      sh.style.transform = '';
      if (scrim) { scrim.style.transition = 'opacity .25s ease'; scrim.style.opacity = ''; }
      snapTimer = setTimeout(() => {
        sh.style.transition = '';
        if (scrim) scrim.style.transition = '';
      }, 360);
    }
  };
  sh.addEventListener('touchend', finish);
  sh.addEventListener('touchcancel', finish);
}

// In the iPhone app (DoctorMe) only: its own tap patterns (Safari, where friends use PG27, stays silent).
export function haptic(k = 'log') { try { window.webkit?.messageHandlers?.dm?.postMessage({ t: 'haptic', d: { k } }); } catch { /* not in the app */ } }
export function confetti() {
  haptic('floor');
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#34d399', '#2dd4bf', '#60a5fa', '#fbbf5a', '#f472b6', '#a78bfa'];
  for (let i = 0; i < 70; i++) {
    const c = document.createElement('i');
    c.style.left = `${Math.random() * 100}%`;
    c.style.background = colors[i % colors.length];
    c.style.animationDelay = `${Math.random() * 0.35}s`;
    c.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
    c.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    box.appendChild(c);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2600);
}

/* ---------- toast + clipboard ---------- */
let toastTimer, toastUndo = null;
// toast('Saved') or toast('Unmarked', () => putItBack()) for a toast with an Undo button.
let queued = null;
export function toast(msg, undo = null) {
  const el = document.getElementById('toast');
  // Never cover an Undo that's still on screen: show plain messages after it.
  if (!undo && toastUndo && el.classList.contains('show')) { queued = msg; return; }
  toastUndo = undo; if (undo) haptic('done'); // something changed, and can be undone
  el.innerHTML = `<span>${String(msg).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</span>${undo ? '<button data-act="toast-undo">Undo</button>' : ''}`;
  el.classList.toggle('has-undo', !!undo);
  el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.classList.remove('show'); toastUndo = null; flushQueued(); }, undo ? 5000 : 2400);
}
function flushQueued() { if (queued) { const m = queued; queued = null; setTimeout(() => toast(m), 300); } }
export function runToastUndo() {
  const fn = toastUndo; toastUndo = null;
  document.getElementById('toast').classList.remove('show');
  clearTimeout(toastTimer);
  if (fn) fn();
  flushQueued();
}
export async function copy(text, msg = 'Copied. Paste it into Anki search.') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast(msg);
}

export const seg = (act, opts, cur, extra = '') => {
  const idx = Math.max(0, opts.findIndex(([v]) => String(v) === String(cur)));
  return `<div class="seg" style="--seg-count:${opts.length};--seg-idx:${idx}">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${h(v)}" ${extra} aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
};

// Secondary content, folded away until you want it. Remembers open/closed per screen.
export const more = (id, label, html) => !String(html).trim() ? '' : `<div class="more"><button class="more-h" data-act="more" data-v="${id}" aria-expanded="${!!S.ui.more?.[id]}"><span class="grow">${label}</span><svg viewBox="0 0 24 24" class="ic"><path d="M7 10l5 5 5-5"/></svg></button>${S.ui.more?.[id] ? `<div class="more-b">${html}</div>` : ''}</div>`;
// A compact grid of shortcuts: [act, icon, label, extra attributes].
export const tools = items => `<div class="tools">${items.map(([act, ic, label, attrs = '']) => `<button class="tool" data-act="${act}" ${attrs}><span class="tool-i">${ic}</span><span class="tool-l">${label}</span></button>`).join('')}</div>`;
export const sectionH = (title, aside = '') => `<div class="section-h"><h2>${title}</h2>${aside ? `<span class="aside">${aside}</span>` : ''}</div>`;

/* ---------- in-app OLED confirm / prompt dialogs ---------- */
let dlgResolve = null, dlgValidate = null, dlgRoot = null, dlgCancelVal = false;
const ensureDlgRoot = () => {
  if (dlgRoot && dlgRoot.isConnected) return dlgRoot;
  dlgRoot = document.getElementById('dialog-root');
  if (!dlgRoot) {
    dlgRoot = document.createElement('div');
    dlgRoot.id = 'dialog-root';
    document.body.appendChild(dlgRoot);
  }
  if (!dlgRoot._bound) {
    dlgRoot._bound = true;
    dlgRoot.addEventListener('click', e => {
      const btn = e.target.closest('[data-dlg]');
      if (!btn) return;
      e.stopPropagation();
      if (btn.dataset.dlg === 'cancel') { closeDialog(dlgCancelVal); return; }
      if (btn.dataset.dlg === 'ok') submitDialog();
    });
    dlgRoot.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target?.matches?.('#dlg-input')) { e.preventDefault(); submitDialog(); }
    });
  }
  return dlgRoot;
};
function submitDialog() {
  const inp = dlgRoot?.querySelector('#dlg-input');
  if (inp) {
    const val = inp.value;
    if (dlgValidate) {
      const err = dlgValidate(val);
      if (err) {
        const em = dlgRoot.querySelector('.dlg-err');
        if (em) em.textContent = err;
        haptic('cap');
        inp.focus();
        return;
      }
    }
    closeDialog(val);
    return;
  }
  closeDialog(true);
}
export const dialogOpen = () => !!dlgResolve;
export function closeDialog(val = dlgCancelVal) {
  const res = dlgResolve;
  dlgResolve = null; dlgValidate = null;
  if (dlgRoot) {
    const sh = dlgRoot.querySelector('.dlg-sheet'), sc = dlgRoot.querySelector('.dlg-scrim');
    if (sh && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      sh.classList.add('leave');
      sc?.classList.add('leave');
      setTimeout(() => { if (!dlgResolve && dlgRoot) dlgRoot.innerHTML = ''; }, 240);
    } else {
      dlgRoot.innerHTML = '';
    }
  }
  if (res) res(val);
}
function showDialog({ title, body = '', ok = 'Confirm', cancel = 'Cancel', danger = false, input = null, cancelVal = false, validate = null }) {
  if (dlgResolve) closeDialog(dlgCancelVal);
  const root = ensureDlgRoot();
  dlgCancelVal = cancelVal;
  dlgValidate = validate;
  const bodyHtml = body ? `<p class="dlg-body">${String(body).split('\n').map(l => h(l)).join('<br>')}</p>` : '';
  const inputHtml = input ? `<div class="dlg-field"><input id="dlg-input" class="inp dlg-in" type="${h(input.type || 'text')}"${input.inputmode ? ` inputmode="${h(input.inputmode)}"` : ''}${input.min != null ? ` min="${h(input.min)}"` : ''}${input.max != null ? ` max="${h(input.max)}"` : ''}${input.step != null ? ` step="${h(input.step)}"` : ''}${input.placeholder ? ` placeholder="${h(input.placeholder)}"` : ''} value="${h(input.value ?? '')}" autocomplete="off"><div class="dlg-err" role="alert"></div></div>` : '';
  root.innerHTML = `<div class="dlg-scrim" data-dlg="cancel"></div>
    <div class="dlg-sheet" role="alertdialog" aria-modal="true" aria-label="${h(title || 'Confirm')}">
      <div class="grab-area"><div class="grab"></div></div>
      ${title ? `<h3 class="dlg-title">${h(title)}</h3>` : ''}
      ${bodyHtml}${inputHtml}
      <div class="dlg-acts">
        <button type="button" class="btn" data-dlg="cancel">${h(cancel)}</button>
        <button type="button" class="btn ${danger ? 'dlg-danger' : 'primary'}" data-dlg="ok">${h(ok)}</button>
      </div>
    </div>`;
  if (input) {
    setTimeout(() => {
      const inp = root.querySelector('#dlg-input');
      if (inp) { inp.focus(); inp.select?.(); }
    }, 60);
  }
  return new Promise(resolve => { dlgResolve = resolve; });
}
export function askConfirm(opts) {
  const o = typeof opts === 'string' ? { title: 'Confirm', body: opts } : opts;
  return showDialog({ ...o, cancelVal: false });
}
export function askPrompt(opts) {
  const { validate, ...rest } = opts || {};
  return showDialog({
    title: rest.title || 'Enter value',
    body: rest.body || '',
    ok: rest.ok || 'Save',
    cancel: rest.cancel || 'Cancel',
    cancelVal: null,
    validate: typeof validate === 'function' ? validate : null,
    input: { type: rest.type || 'text', inputmode: rest.inputmode || '', min: rest.min, max: rest.max, step: rest.step, placeholder: rest.placeholder || '', value: rest.value ?? '' },
  });
}
