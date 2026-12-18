// Sync between your phones and tablets through your own Supabase project.
// Sign in with email + password; each account sees only its own row (row-level security).
// The whole study state is one JSON document per account. When two devices both changed
// it, the two are merged so nothing logged on either is lost.
import { S, save, onSave, replaceState, mergeState, alarmsOut } from './core.js';
import { SYNC } from './config.js';
import { startHistory } from './history.js';

const AUTH_KEY = 'pg27.auth';
const conf = () => ({ url: (S.settings.syncUrl || SYNC.url || '').trim().replace(/\/+(rest|auth)\/v1\/?$/, '').replace(/\/$/, ''), key: S.settings.syncKey || SYNC.anonKey || '' });
export const configured = () => !!(conf().url && conf().key);
let auth = null;
try { auth = JSON.parse(localStorage.getItem(AUTH_KEY)); } catch { auth = null; }
const saveAuth = a => { auth = a; try { a ? localStorage.setItem(AUTH_KEY, JSON.stringify(a)) : localStorage.removeItem(AUTH_KEY); } catch { /* ignore */ } };
export const account = () => auth ? { email: auth.email } : null;
export const status = { state: 'idle', at: null, error: '', packError: '', health: null, healthError: '' };

async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
  const { url, key } = conf();
  const res = await fetch(url + path, {
    method,
    headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; } // e.g. a Wi-Fi login page instead of the server
  if (!res.ok || (text && data === null)) {
    const err = new Error(data?.msg || data?.error_description || data?.message || data?.error || `HTTP ${res.status}`);
    err.status = res.ok ? 0 : res.status;
    throw err;
  }
  return data;
}
const keep = d => saveAuth({ token: d.access_token, refresh: d.refresh_token, exp: Date.now() + (d.expires_in - 60) * 1000, uid: d.user.id, email: d.user.email });

// A new sign-in starts without a sync base: what this device agreed with another account (or an
// old sign-in) must never decide this merge.
export async function signIn(email, password) { keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); dropBase(); S.sync = { lastPulled: null, dirty: true }; save(); return syncNow(); }
export async function signUp(email, password) {
  const d = await call('/auth/v1/signup', { method: 'POST', body: { email, password } });
  if (!d.access_token) return 'confirm'; // the project asks new accounts to confirm their email first
  keep(d); dropBase(); S.sync = { lastPulled: null, dirty: true }; save(); await syncNow(); return 'ok';
}
export const resetPassword = email => call('/auth/v1/recover', { method: 'POST', body: { email } });
export function signOut() { saveAuth(null); dropBase(); S.sync = null; save(); }

// The sign-in lasts an hour and is renewed with a one-time refresh code. Only the server saying
// "this sign-in is no longer valid" signs you out. No connection, a slow network, the app being
// put away mid-request, a Wi-Fi login page or a server hiccup keep you signed in; it simply tries
// again on the next sync. Only one renewal runs at a time (each refresh code works once).
let refreshing = null;
export const lastEmail = () => { try { return localStorage.getItem('pg27.lastEmail') || ''; } catch { return ''; } };
async function token() {
  if (!auth) throw new Error('Not signed in');
  if (Date.now() < auth.exp) return auth.token;
  refreshing ||= (async () => {
    const used = auth.refresh;
    try { keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: used } })); }
    catch (e) {
      if (auth && auth.refresh !== used) return; // renewed meanwhile
      if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) {
        try { localStorage.setItem('pg27.lastEmail', auth.email); } catch { /* ignore */ }
        saveAuth(null); dropBase(); throw new Error('Signed out. Please sign in again.');
      }
      throw e; // offline or server trouble: stay signed in
    } finally { refreshing = null; }
  })();
  await refreshing;
  return auth.token;
}

// Things that only matter on this device: never sent, never overwritten.
const LOCAL = ['ui', 'sync', 'focus', 'watch', 'push'];
const strip = st => { const o = { ...st }; for (const k of LOCAL) delete o[k]; o.settings = { ...st.settings }; delete o.settings.syncUrl; delete o.settings.syncKey; delete o.settings.theme; return o; };

const byId = (a = [], b = []) => { const m = new Map(); for (const x of [...a, ...b]) m.set(x.id, { ...(m.get(x.id) || {}), ...x }); return [...m.values()]; };
const later = (x, y) => (x?.t || x?.d || '') >= (y?.t || y?.d || '') ? x : y;
// Merge this device's state with the other device's. With `base` (what both last agreed on,
// saved after every sync) it's a three-way merge: for each plan day, note, setting, pass…
// whichever side changed it since the last sync wins, so an edit here is never undone by a
// stale copy there, and deletions (removing a lecture, undoing a tick) stick.
// Without a base it falls back to: union of everything, the other side wins on clashes.
const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
function pick3(mine, theirs, base) {
  if (base === undefined) return theirs !== undefined ? theirs : mine;
  if (!same(mine, base)) return mine;       // changed here: keep it (even if that's a deletion)
  return theirs;                             // unchanged here: take theirs (their edit or deletion)
}
const plain = x => !!x && typeof x === 'object' && !Array.isArray(x);
// Changed on both sides (a day's blocks edited here and there): merged a level deeper, so both
// edits stay; only the very same field changed on both goes to this device.
function deep3(mine, theirs, base, depth) {
  // New on both sides since the last sync (a day both devices started): keys from both, not one side's.
  if (base === undefined) return depth < 3 && plain(mine) && plain(theirs) ? dict3(mine, theirs, {}, false, depth + 1) : theirs !== undefined ? theirs : mine;
  if (same(mine, base)) return theirs;
  if (same(theirs, base) || same(mine, theirs)) return mine;
  if (depth < 3 && plain(mine) && plain(theirs)) return dict3(mine, theirs, plain(base) ? base : {}, false, depth + 1);
  return mine;
}
// keepNull: null is a mark ("unlinked") that must travel, not an empty value.
function dict3(mine = {}, theirs = {}, base, keepNull = false, depth = 0) {
  const out = {};
  for (const k of new Set([...Object.keys(mine || {}), ...Object.keys(theirs || {}), ...Object.keys(base || {})])) {
    const v = base ? deep3(mine?.[k], theirs?.[k], base[k], depth) : (theirs?.[k] !== undefined ? theirs[k] : mine?.[k]);
    if (v !== undefined && (v !== null || keepNull)) out[k] = v;
  }
  return out;
}
export function merge(mine, theirs, theirsNewer, base = null) {
  const [older, newer] = theirsNewer ? [mine, theirs] : [theirs, mine];
  const out = { ...older, ...newer };
  if (base) for (const k of Object.keys(out)) if (typeof out[k] !== 'object' || out[k] === null) out[k] = pick3(mine[k], theirs[k], base[k]);
  out.progress = {};
  for (const id of new Set([...Object.keys(mine.progress || {}), ...Object.keys(theirs.progress || {})])) {
    const a = mine.progress?.[id] || {}, b = theirs.progress?.[id] || {}, o = base?.progress?.[id], p = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (o && o[k] !== undefined) {
        // Present at the last sync: whichever side changed it since wins, so a corrected time or an
        // undo on one device isn't overwritten by the other's unchanged copy.
        const v = pick3(a[k], b[k], o[k]); if (v) p[k] = v; continue;
      }
      // New since the last sync (or no base): both sides logged it, keep the later one.
      p[k] = a[k] && b[k] ? later(a[k], b[k]) : a[k] || b[k];
    }
    if (Object.keys(p).length) out.progress[id] = p;
  }
  for (const k of ['tests', 'mistakes', 'sessions', 'pins', 'pairs', 'rehearsals']) {
    if (!base) { out[k] = byId(older[k], newer[k]); continue; }
    // Item by item: whichever side changed it since the last sync wins (an edit, like a mistake
    // ticked off, or a deletion); unchanged on both, it stays as it was. New ones from either side
    // are kept. Order: this device's list, then the other's new ones.
    const B = new Map((base[k] || []).map(x => [x.id, x])), M = new Map((mine[k] || []).map(x => [x.id, x])), T = new Map((theirs[k] || []).map(x => [x.id, x]));
    out[k] = [...new Set([...M.keys(), ...T.keys()])].map(id => pick3(M.get(id), T.get(id), B.get(id))).filter(Boolean);
  }
  out.history = byId(older.history, newer.history).sort((x, y) => y.at.localeCompare(x.at)).slice(0, 5000);
  for (const k of ['plan', 'notes', 'health', 'days', 'goals', 'badges', 'reflect', 'runtimes', 'duty', 'attend', 'revTime', 'pytLinks', 'mastery', 'blocks', 'recall', 'closes', 'revShift', 'dpApplied']) out[k] = base ? dict3(mine[k], theirs[k], base[k], k === 'pytLinks') : { ...(older[k] || {}), ...(newer[k] || {}) };
  out.settings = base ? dict3(mine.settings, theirs.settings, base.settings) : { ...older.settings, ...newer.settings };
  if (mine.btrVideos || theirs.btrVideos) { const bv = base ? pick3(mine.btrVideos, theirs.btrVideos, base.btrVideos) : (newer.btrVideos || older.btrVideos); if (bv?.length) out.btrVideos = bv; else delete out.btrVideos; }
  // Ticks made here for DayPulse: both devices' (each tick is kept once), the last 200.
  if (mine.dpTicks || theirs.dpTicks) { const seen = new Set(); out.dpTicks = [...(theirs.dpTicks || []), ...(mine.dpTicks || [])].filter(x => { const k = `${x?.d}|${x?.k}|${x?.at}`; if (!x || seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-200); }
  // The test alarm: the one set most recently wins, whichever device set it.
  const ta = [mine.testAlarm, theirs.testAlarm].filter(x => x?.at).sort((x, y) => y.at.localeCompare(x.at))[0];
  if (ta) out.testAlarm = ta; else delete out.testAlarm;
  // The alarm list is derived: rebuild it from the merged plan, never copy either side's.
  try { out.alarmsOut = alarmsOut(out); } catch { /* keep going */ }
  return out;
}

// What both devices last agreed on (the copy this device last pushed or pulled).
const BASE_KEY = 'pg27.syncbase';
const readBase = () => { try { return JSON.parse(localStorage.getItem(BASE_KEY)); } catch { return null; } };
const writeBase = d => { try { localStorage.setItem(BASE_KEY, JSON.stringify(d)); } catch { /* full or private: falls back to two-way */ } };
function dropBase() { try { localStorage.removeItem(BASE_KEY); } catch { /* ignore */ } }

let pushTimer = null, busy = false, quiet = false;
export async function syncNow() {
  if (!configured() || !auth || busy) return;
  busy = true; status.state = 'syncing'; status.error = '';
  const startVersion = saveCount;
  const startSnap = JSON.parse(JSON.stringify(strip(S))); // the common ancestor if you edit during this sync
  let pushed = null;
  try {
    const tk = await token();
    let next = S, stamp = null, ok = false;
    // Read, merge, then write only if nobody wrote in between; otherwise go round again.
    for (let attempt = 0; attempt < 4; attempt++) {
      const rows = await call(`/rest/v1/pg27_state?user_id=eq.${auth.uid}&select=data,updated_at`, { token: tk });
      const remote = rows?.[0];
      const sync = next.sync || { lastPulled: null, dirty: true };
      if (remote && remote.updated_at !== sync.lastPulled) {
        // Your other device saved since this one last looked.
        const theirs = mergeState({ ...remote.data, ui: S.ui });
        const merged = sync.dirty ? merge(next, theirs, true, readBase()) : { ...theirs };
        for (const k of LOCAL) merged[k] = S[k];
        merged.settings = { ...merged.settings, syncUrl: S.settings.syncUrl, syncKey: S.settings.syncKey, theme: S.settings.theme };
        merged.sync = { lastPulled: remote.updated_at, dirty: sync.dirty };
        next = merged;
      }
      stamp = remote?.updated_at || null;
      if (!(next.sync?.dirty ?? true) && remote) { ok = true; break; }
      const at = new Date().toISOString();
      const body = { user_id: auth.uid, data: strip(next), updated_at: at };
      pushed = JSON.parse(JSON.stringify(body.data)); // a frozen copy: later edits mustn't change it
      if (!remote) {
        await call('/rest/v1/pg27_state', { method: 'POST', token: tk, headers: { Prefer: 'return=minimal' }, body });
      } else {
        const done = await call(`/rest/v1/pg27_state?user_id=eq.${auth.uid}&updated_at=eq.${encodeURIComponent(remote.updated_at)}`,
          { method: 'PATCH', token: tk, headers: { Prefer: 'return=representation' }, body: { data: body.data, updated_at: at } });
        if (!done?.length) continue; // someone wrote first: re-read and merge
      }
      stamp = at; ok = true;
      break;
    }
    // Another device kept saving first, four times: nothing was written. Your changes stay waiting
    // (still marked to send, the sync base untouched) and it tries again shortly.
    if (!ok) { clearTimeout(pushTimer); pushTimer = setTimeout(syncNow, 5000); throw new Error('Your other device was saving at the same moment. Trying again…'); }
    const finalSync = { lastPulled: stamp, dirty: false };
    if (saveCount === startVersion) writeBase(pushed || strip(next));
    if (saveCount !== startVersion) {
      // You changed something while this sync was talking to the server. Don't overwrite it:
      // keep your copy and sync again right away. If the server copy has the other device's
      // changes, the next round pulls it and merges, with this sync's starting point as the base.
      writeBase(next !== S ? startSnap : (pushed || strip(next)));
      S.sync = { lastPulled: next !== S ? null : stamp, dirty: true }; saveQuiet();
      clearTimeout(pushTimer); pushTimer = setTimeout(syncNow, 300);
    } else if (next !== S) { next.sync = finalSync; quiet = true; replaceState(next); startHistory(); quiet = false; document.dispatchEvent(new Event('pg27:render')); }
    else { S.sync = finalSync; saveQuiet(); }
    lastSig = sigNow(); // what's synced now is the starting point for 'did anything change'
    status.state = 'ok'; status.at = new Date();
    await syncPack(tk);
    await syncHealth(tk);
    await syncScreen(tk);
  } catch (e) {
    status.state = 'error';
    status.error = /failed to fetch|load failed|network|HTTP 5|HTTP 0|timed out/i.test(e.message) || e.status === 0 || e.status >= 500 ? 'No connection. It will sync when you\'re back online.'
      : /signed out/i.test(e.message) ? e.message
      : /permission denied for table/i.test(e.message)
      ? 'The sync table needs access rights. In Supabase (this app\'s project), open SQL Editor and run the "grant" lines at the end of tools/supabase.sql, then tap Sync now.'
      : e.message;
  } finally { busy = false; document.dispatchEvent(new Event('pg27:sync')); }
}

// The PYT pack (about 600 KB) lives in its own column, so the everyday sync stays small.
// The newer import wins; each device downloads it only when the stamp differs.
async function syncPack(tk) {
  try {
    const pyt = await import('./views/pyt.js');
    const mine = pyt.getPack();
    const rows = await call(`/rest/v1/pg27_state?user_id=eq.${auth.uid}&select=pyt_at:pyt->at`, { token: tk });
    if (!rows?.length) return;
    const theirs = +rows[0].pyt_at || 0, at = mine ? +mine.at || 0 : 0;
    if (mine && (!theirs || at > theirs)) {
      if (!at) { mine.at = Date.now(); pyt.setPack(mine); }
      await call(`/rest/v1/pg27_state?user_id=eq.${auth.uid}`, { method: 'PATCH', token: tk, headers: { Prefer: 'return=minimal' }, body: { pyt: mine } });
    } else if (theirs && theirs !== at) {
      const got = await call(`/rest/v1/pg27_state?user_id=eq.${auth.uid}&select=pyt`, { token: tk });
      const p = got?.[0]?.pyt;
      if (p?.kind === 'pg27-pyt') pyt.setPack(p);
    }
    status.packError = '';
  } catch (e) {
    status.packError = /pyt/i.test(e.message) && /column|schema/i.test(e.message)
      ? 'To sync the PYT pack, the account owner runs the "pyt" line at the end of tools/supabase.sql once in Supabase (SQL Editor). Until then, import the pack on each device.'
      : '';
  }
}
document.addEventListener('pg27:pack', () => syncNow());

// Apple Health sent in the background: the Shortcut writes sleep times to your own health row
// (with a private key); the app applies them here, once per new delivery.
const HEALTH_AT = 'pg27.healthAt', PARSER = 'p6';
const missingHealth = e => /pg27_health/i.test(e.message) && /exist|schema|relation|could not find/i.test(e.message);
async function syncHealth(tk) {
  try {
    const rows = await call(`/rest/v1/pg27_health?user_id=eq.${auth.uid}&select=key,data,updated_at`, { token: tk });
    const r = rows?.[0];
    status.healthKey = r?.key || null; status.healthError = ''; status.healthErrorText = '';
    if (!r?.data) return;
    let seen = null; try { seen = localStorage.getItem(HEALTH_AT); } catch { /* ignore */ }
    status.health = { at: r.updated_at };
    if (seen === `${r.updated_at}|${PARSER}`) return;
    const { applyHealth } = await import('./views/health.js');
    status.health.msg = applyHealth(r.data, Date.parse(r.data.at || r.updated_at));
    try { localStorage.setItem(HEALTH_AT, `${r.updated_at}|${PARSER}`); } catch { /* ignore */ }
    document.dispatchEvent(new Event('pg27:render'));
  } catch (e) {
    status.healthError = missingHealth(e) ? 'needs-sql' : /failed to fetch|load failed|network/i.test(e.message) ? '' : e.message;
    status.healthErrorText = `${e.status ? `HTTP ${e.status}: ` : ''}${e.message}`;
  }
}
// Screen Time from DayPulse (read only): iPhone + iPad minutes a day, which DayPulse collects from
// App opened/closed automations and saves in its own synced row. Kept on this device only.
export const screenDays = () => { try { return JSON.parse(localStorage.getItem('pg27.screen')) || {}; } catch { return {}; } };
// Exercise and sport per day from DayPulse (gym, walks, Watch workouts): { d: { m, by: { name: m } } }.
export const moveDays = () => { try { return JSON.parse(localStorage.getItem('pg27.move')) || {}; } catch { return {}; } };
// All non-study/duty/sleep DayPulse group totals per day: { d: { name: { m, c, i, k, id } } }.
export const groupDays = () => { try { return JSON.parse(localStorage.getItem('pg27.groups')) || {}; } catch { return {}; } };
async function syncScreen(tk) {
  try {
    const rows = await call(`/rest/v1/daypulse_state?user_id=eq.${auth.uid}&select=screen:data->screenDays,pgDone:data->pgDone,alarms:data->alarmsOut,brief:data->brief,flow:data->flowOut,move:data->moveDays,groups:data->groupDays`, { token: tk });
    const s = rows?.[0]?.screen;
    if (s && typeof s === 'object') { const merged = { ...screenDays(), ...s }; localStorage.setItem('pg27.screen', JSON.stringify(merged)); }
    const mv = rows?.[0]?.move; if (mv && typeof mv === 'object') localStorage.setItem('pg27.move', JSON.stringify({ ...moveDays(), ...mv }));
    const gr = rows?.[0]?.groups; if (gr && typeof gr === 'object') localStorage.setItem('pg27.groups', JSON.stringify({ ...groupDays(), ...gr }));
    if (rows?.[0]) { const { ingestDp } = await import('./bridge.js'); ingestDp(rows[0]); }
  } catch { /* DayPulse not set up: nothing to show */ }
}
// Look again now (Settings open, or "Check again"). Quietly at most every 20 seconds.
let lastHealthCheck = 0, checking = false;
export async function healthCheck(force) {
  if (!auth || checking || (!force && Date.now() - lastHealthCheck < 20000)) return;
  lastHealthCheck = Date.now(); checking = true;
  const before = JSON.stringify([status.healthError, status.healthKey]);
  try { await syncHealth(await token()); } catch { /* offline: try later */ } finally { checking = false; }
  if (!force && JSON.stringify([status.healthError, status.healthKey]) !== before) document.dispatchEvent(new Event('pg27:sync'));
}
// Turn on background Health: make (or keep) your private key.
export async function healthSetup() {
  const tk = await token();
  const rows = await call(`/rest/v1/pg27_health?user_id=eq.${auth.uid}&select=key`, { token: tk });
  if (rows?.[0]?.key) return (status.healthKey = rows[0].key);
  const b = crypto.getRandomValues(new Uint8Array(18));
  const key = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await call('/rest/v1/pg27_health', { method: 'POST', token: tk, headers: { Prefer: 'return=minimal' }, body: { user_id: auth.uid, key } });
  return (status.healthKey = key);
}
// Replace the private key (e.g. after sharing a Shortcut that had it). The old key stops working
// at once; the "already sent" list is cleared so alarms someone else collected come back.
export async function newHealthKey() {
  const tk = await token();
  const b = crypto.getRandomValues(new Uint8Array(18));
  const key = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await call(`/rest/v1/pg27_health?user_id=eq.${auth.uid}`, { method: 'PATCH', token: tk, headers: { Prefer: 'return=minimal' }, body: { key, alarms_sent: [] } });
  return (status.healthKey = key);
}
export const syncConf = () => conf();
// Hand out the upcoming alarms again (after a Shortcut run that collected them but failed to
// create them). Clears the "already sent" list on your own health row.
export async function resendAlarms() {
  const tk = await token();
  await call(`/rest/v1/pg27_health?user_id=eq.${auth.uid}`, { method: 'PATCH', token: tk, headers: { Prefer: 'return=minimal' }, body: { alarms_sent: [] } });
}

function saveQuiet() { quiet = true; save(); quiet = false; }
let saveCount = 0, lastSig = null;
// Only a real change is sent: opening a screen or switching tabs saves too, but changes nothing
// that syncs (those taps no longer push to the cloud).
const sigNow = () => { try { return JSON.stringify(strip(S)); } catch { return null; } };
onSave(() => {
  if (quiet || !auth || !configured()) return;
  const sig = sigNow(); if (sig && sig === lastSig) return; lastSig = sig;
  saveCount++;
  if (!S.sync?.dirty) { S.sync = { ...(S.sync || {}), dirty: true }; saveQuiet(); }
  clearTimeout(pushTimer); pushTimer = setTimeout(syncNow, 2500);
});

export function startSync() {
  // Listen even when signed out, so signing in later still syncs on every reopen.
  // Put away with a change still waiting (a focus session or video timer just started): send it now,
  // before iOS freezes the app, so DayPulse sees it straight away.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow();
    else if (S.sync?.dirty) { clearTimeout(pushTimer); syncNow(); }
  });
  window.addEventListener('online', syncNow);
  // While the app stays open, look for new Health data (and other devices' edits) every 15 minutes.
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 15 * 60 * 1000);
  syncNow();
}
