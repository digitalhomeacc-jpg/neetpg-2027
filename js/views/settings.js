import {
  S, VIDS, D, DB, SOURCES, MAX_REVS, REV, btrVideos, btrReady, frSource, srcName, revCount, parseBtrText,
  metrics, roadmap, speedLabel, mins, fmtDay, fmtDayFar, DOW, DOW_LONG, SPEEDS, save, today, h, hrs, sp, plural, mergeState, replaceState, resetProgress,
} from '../core.js';
import { seg, sectionH, toast, copy, ICON, askConfirm } from '../ui.js';
import { playSfx } from '../sfx.js';
import { fitVerdict } from './plan.js';
import { pushSupported, isInstalled, isIOS, enablePush, testNotification, summaryLine } from '../notify.js';
import * as sync from '../sync.js';
import { APP_VERSION } from '../version.js';
import { checkForUpdate } from '../update.js';
import { healthSettings } from './health.js';
import { summary as attSummary } from './attend.js';
const attSub = () => { const s = attSummary(); return `${s.leaves}/${s.limit} leave${s.missed ? ` · ${s.missed} missed` : ''}${s.over ? ` (+${s.over}d)` : ''} · ${s.present}/${s.past.length} attended`; };

function syncCard() {
  if (!sync.configured()) {
    return `<p class="small muted" style="margin:0 0 10px">Sign in on your iPhone and iPad to keep them in step. This needs the app's sync server to be set up once.</p>
      <details class="setup"><summary>Set up sync (repo owner, once)</summary><ol class="small">
        <li>Create a free project at supabase.com.</li>
        <li>SQL Editor → paste <code>tools/supabase.sql</code> from the repo → Run.</li>
        <li>Authentication → Sign In / Providers → Email: turn <b>Confirm email</b> off (or confirm each new account from its email).</li>
        <li>Project Settings → API: copy the Project URL and the <b>anon public</b> key, and send them to Claude to put in <code>js/config.js</code>. Or enter them below on each device.</li></ol>
        <div class="field"><label for="sy-url">Project URL</label><input id="sy-url" class="inp" placeholder="https://xxxx.supabase.co" autocomplete="off"></div>
        <div class="field"><label for="sy-key">Anon public key</label><input id="sy-key" class="inp" autocomplete="off"></div>
        <button class="btn block" data-act="sync-config">Save server details</button></details>`;
  }
  const a = sync.account(), st = sync.status;
  if (!a) {
    const up = auth.mode === 'up';
    return `<div class="auth">
      <div class="seg auth-seg"><button data-act="auth-mode" data-v="in" aria-pressed="${!up}">Sign in</button><button data-act="auth-mode" data-v="up" aria-pressed="${up}">Create account</button></div>
      <p class="small muted auth-lead">${up ? 'One account for all your devices. Your progress on this phone becomes your starting point.' : 'Use the same email and password on iPhone and iPad. Edits on both are merged.'}</p>
      <label class="auth-field"><span>Email</span><input id="sy-email" class="inp" type="email" autocomplete="username" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com" value="${h(auth.email || sync.lastEmail())}"></label>
      <label class="auth-field"><span>Password</span><div class="pw"><input id="sy-pass" class="inp" type="${auth.show ? 'text' : 'password'}" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="${up ? 'At least 6 characters' : 'Your password'}" value="${h(auth.pass)}">
        <button class="pw-eye" data-act="auth-show" aria-label="${auth.show ? 'Hide' : 'Show'} password">${auth.show ? 'Hide' : 'Show'}</button></div></label>
      ${up ? `<label class="auth-field"><span>Confirm password</span><input id="sy-pass2" class="inp" type="${auth.show ? 'text' : 'password'}" autocomplete="new-password" placeholder="Type it again" value="${h(auth.pass2)}"></label>` : ''}
      ${auth.error ? `<div class="auth-msg bad" role="alert">${h(auth.error)}</div>` : auth.note ? `<div class="auth-msg good" role="status">${h(auth.note)}</div>` : ''}
      <button class="btn primary block auth-go${auth.busy ? ' busy' : ''}" data-act="${up ? 'sync-up' : 'sync-in'}" ${auth.busy ? 'disabled' : ''}>${auth.busy ? `<span class="spin"></span>${up ? 'Creating account…' : 'Signing in…'}` : up ? 'Create account' : 'Sign in'}</button>
      ${up ? '' : `<button class="link auth-forgot" data-act="auth-forgot">Forgot password?</button>`}
    </div>`;
  }
  const pill = st.state === 'syncing' ? '<span class="sync-pill busy"><span class="spin"></span>Syncing…</span>'
    : st.state === 'error' ? '<span class="sync-pill bad">● Not synced</span>'
    : st.at ? `<span class="sync-pill good">● Synced ${st.at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span>` : '<span class="sync-pill good">● Connected</span>';
  return `<div class="acct"><div class="avatar">${h(a.email[0].toUpperCase())}</div>
      <div class="grow"><div class="t">${h(a.email)}</div>${pill}</div></div>
    ${st.state === 'error' ? `<div class="auth-msg bad">${h(st.error)}</div>` : '<p class="small muted" style="margin:10px 0 12px">Changes sync a few seconds after you make them, and when you open the app.</p>'}
    <div class="btns"><button class="btn" data-act="sync-now" ${st.state === 'syncing' ? 'disabled' : ''}>Sync now</button><button class="btn danger" data-act="sync-out">Sign out</button></div>`;
}

function reminders() {
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  if (isIOS() && !isInstalled()) {
    return `<p class="small" style="margin:0">On iPhone, reminders only work from the home-screen app. In Safari tap <b>Share → Add to Home Screen</b>, open PG 2027 from there, and come back here.</p>`;
  }
  if (!pushSupported()) return `<p class="small muted" style="margin:0">This browser can't receive push notifications.</p>`;
  if (!S.push || perm !== 'granted') {
    return `<p class="small muted" style="margin:0 0 12px">A notification at 7 am with today's bare minimum and what to revise, and one at 9 pm if you're short.</p>
      <button class="btn primary block" data-act="push-on">Turn on reminders</button>
      ${perm === 'denied' ? '<p class="hint">Notifications are blocked. Allow them for PG 2027 in iPhone Settings → Notifications.</p>' : ''}`;
  }
  return `<p class="small" style="margin:0 0 4px"><b>On for this device.</b> Today: ${summaryLine()}.</p>
    <div class="btns" style="margin:12px 0"><button class="btn" data-act="push-test" data-v="morning">Test morning</button><button class="btn" data-act="push-test" data-v="evening">Test evening</button></div>
    <button class="btn block" data-act="push-copy">Copy my reminder code</button>
    <p class="hint">Reminders reach a phone only once its code is saved in the app's GitHub repo. Friends: send this code to whoever runs the repo. It contains no study data.</p>
    <details class="setup"><summary>Repo owner: adding codes on GitHub</summary>
      <ol class="small">
        <li>In GitHub, open the <b>neetpg-2027</b> repo → Settings → Secrets and variables → Actions.</li>
        <li>Edit <code>PUSH_SUBSCRIPTION</code>. Paste <b>every</b> code, yours and your friends', <b>one per line</b>. GitHub doesn't show the old value, so keep all the codes together somewhere (a note or a WhatsApp chat to yourself).</li>
        <li><code>VAPID_PRIVATE_KEY</code> stays as it is. One key works for everyone.</li>
        <li>Actions tab → Daily reminders → <b>Run workflow</b>. The log shows a line per phone.</li>
      </ol>
    </details>`;
}

function btrManager() {
  const btr = btrVideos(), worMins = D.videos.reduce((a, v) => a + v.mins, 0), btrMins = btr.reduce((a, v) => a + v.mins, 0);
  const chosen = S.settings.frSource || 'wor';
  const summary = chosen === 'wor'
    ? `Marrow WOR only · ${D.videos.length} videos (${hrs(worMins)} runtime).`
    : !btr.length
    ? `<span class="warn-t">CoreBTR video list is empty right now — using WOR until CoreBTR videos are added below (or built into <code>js/data-btr.js</code>).</span>`
    : chosen === 'btr'
    ? `CoreBTR only · ${btr.length} videos (${hrs(btrMins)} runtime).`
    : `Marrow WOR first (${D.videos.length} videos, ${hrs(worMins)}), then CoreBTR (${btr.length} videos, ${hrs(btrMins)}) · ${hrs(worMins + btrMins)} total.`;
  return `<p class="hint">${summary}</p>
    <details class="setup"${chosen !== 'wor' && !btr.length ? ' open' : ''}><summary>${btr.length ? `CoreBTR database · ${btr.length} videos (${hrs(btrMins)})${S.btrVideos?.length ? ' · device override' : ''}` : 'Add CoreBTR video list (CSV or JSON)'}</summary>
      <p class="small muted" style="margin:6px 0 8px">One video per line: <code>subject, title, runtime</code> (minutes like <code>95</code>, <code>1h 35m</code>, <code>45:30</code> mm:ss, or <code>1:35:00</code> h:mm:ss). Common abbreviations like <code>PSM</code>, <code>OBGY</code>, <code>FMT</code>, <code>Pharma</code> work.</p>
      <textarea id="btr-csv" class="inp" rows="4" placeholder="Anatomy, Upper Limb & Lower Limb BTR, 1:45:00&#10;Pharmacology, General Pharma & ANS BTR, 110">${h(btrDraft)}</textarea>
      <div class="btns" style="margin-top:8px">
        <button class="btn primary small-btn" data-act="btr-save">Save CoreBTR list</button>
        <label class="btn small-btn" for="btr-file">Import CSV / JSON</label>
        <input id="btr-file" type="file" accept=".csv,.tsv,.txt,.json,text/csv,application/json" hidden>
        ${btr.length ? `<button class="btn small-btn" data-act="btr-export">Export CSV</button>` : ''}
        ${S.btrVideos?.length ? `<button class="btn ghost danger small-btn" data-act="btr-reset">${DB.videos.length ? 'Use built-in list' : 'Clear custom list'}</button>` : ''}
      </div>
    </details>`;
}

export function view() {
  const st = S.settings, sn = h(srcName()), revs = revCount(), rm = st.revMode || 'after';
  const revNums = Array.from({ length: MAX_REVS }, (_, i) => [i + 1, String(i + 1)]);
  const bnds = Array.from({ length: revs }, (_, i) => `R${i + 1} ${Math.round(REV[`r${i + 1}`].budget * 100)}%`).join(', ');
  return {
    title: 'Settings',
    meta: '',
    html: `
  <div class="ipad-split">
  <div class="ipad-col">
  ${sectionH('Plan')}
  <section class="card">
    <div class="field" style="margin-top:0"><label for="s-name">Your name</label><input id="s-name" class="inp" data-set="name" value="${h(st.name || '')}" placeholder="For the welcome screen, e.g. Dr. Sanket" autocomplete="off">
      <p class="hint">Shown when the app opens. Leave it empty for a plain greeting.</p></div>
    <div class="field"><span class="lbl">First read</span>${seg('frsource', SOURCES, st.frSource || 'wor')}
      ${btrManager()}</div>
    <div class="field"><span class="lbl">Revisions intended (from notes, after first read)</span>${seg('revs', revNums, revs)}
      <p class="hint">Default is 4 (up to 8). Once ${sn} videos are done, revisions are of those topics from your notes — not by rewatching videos.</p>
      ${fitVerdict()}</div>
    <div class="field"><label for="s-start">Started on</label><input id="s-start" type="date" data-set="start" value="${st.start}">
      <p class="hint">"Behind/ahead" is measured from this date. Set it to today for a fresh start.</p></div>
    <div class="field"><label for="s-target">Finish ${sn} first watch by</label><input id="s-target" type="date" data-set="target" value="${st.target}"></div>
    <div class="field"><label for="s-exam">First exam</label><input id="s-exam" type="date" data-set="exam" value="${st.exam}">
      <input class="inp" style="grid-column:1 / -1;margin-top:8px" data-set="examName" value="${h(st.examName || '')}" placeholder="Name, e.g. INICET May">
      <p class="hint">Your plan aims here: phases, the exam-fit check and the final-weeks revision limits follow this date.</p></div>
    <div class="field"><span class="lbl">Later exams</span>
      ${(st.exams || []).map((x, i) => `<div class="row" style="gap:8px;margin:0 0 8px"><input class="inp" style="flex:1" data-exam-i="${i}" data-exam-k="name" value="${h(x.name || '')}" placeholder="Name"><input type="date" class="inp" style="flex:0 0 150px" data-exam-i="${i}" data-exam-k="date" value="${x.date || ''}"><button class="btn small-btn danger" data-act="exam-rm" data-i="${i}">✕</button></div>${x.date && x.date < today() ? `<p class="small warn-t" style="margin:-4px 0 8px">This date has already passed, so it isn't shown anywhere. <button class="link" data-act="exam-year" data-i="${i}">Change it to ${+x.date.slice(0, 4) + 1}</button></p>` : x.date && x.date < st.exam ? '<p class="small muted" style="margin:-4px 0 8px">Before your first exam: it is counted down, but the plan aims at the first exam.</p>' : ''}`).join('')}
      <button class="btn small-btn" data-act="exam-add">＋ Add an exam</button>
      <p class="hint">Countdowns show the next exam by name and move on to the following one once it's past.</p></div>
    <div class="field"><span class="lbl">Rest days</span><div class="days">${DOW.map((d, i) => `<button data-act="rest" data-v="${i}" aria-pressed="${st.rest.includes(i)}" aria-label="${DOW_LONG[i]}">${d}</button>`).join('')}</div></div>
    <div class="field"><span class="lbl">Questions a day</span>${seg('qgoal', [[0, 'Off'], [50, '50'], [100, '100'], [150, '150'], [200, '200']], st.qGoal || 0)}
      <p class="hint">Q-bank and PYQ sessions ask how many you did when you finish. Today and DayPulse show the day against this.</p></div>
    <div class="field"><span class="lbl">Usual watching speed</span>${seg('speed', SPEEDS.map(s => [s, sp(s)]), st.speed)}
      <p class="hint">Pre-selected when you mark a video.</p>
      ${(() => { const m = metrics(); return m.avgSpeed && m.wMins >= 120 ? `<span class="lbl" style="margin-top:12px">Plan your hours with</span>${seg('planby', [['real', `Real pace ${sp(Math.round(m.avgSpeed * 100) / 100)}`], ['set', `Set speed ${sp(st.speed)}`]], st.planBy === 'set' ? 'set' : 'real')}
      <p class="hint">Real pace is runtime ÷ the time you actually took (pauses included), from ${hrs(m.wMins)} of timed lectures. It's usually the more honest number. Daily targets don't depend on it (they count video runtime); it turns that video into hours of your day: the week planner's fit, the what-if and the time estimates.</p>` : '<p class="hint">After 2 hours of timed lectures, you can plan with your real pace (pauses included) instead.</p>'; })()}</div>
    <div class="field"><details class="setup"><summary>How times are counted (video runtime vs clock time)</summary>
      <ul class="small" style="margin:8px 0 0;padding-left:18px;line-height:1.45">
        <li><b>Video runtime</b>: a video's length at 1×, as in the Library. Daily targets, "behind schedule", your pace, the roadmap's first read and Hindsight all count new videos this way, so watching faster doesn't change them.</li>
        <li><b>Progress toward today's target</b>: the runtime of the new videos watched today, plus revision minutes. So finishing the ring keeps tomorrow's need where it is.</li>
        <li><b>Watching time</b>: runtime ÷ ${(() => { const m = metrics(); return speedLabel(m); })()}. Used only where video has to fit your hours: the week planner, the what-if and "about X" estimates.</li>
        <li><b>Note revisions</b>: real minutes from your notes, each round shorter (${bnds} of runtime; 30% less in the last 6 weeks).</li>
        <li><b>Clock time</b>: the minutes you actually spent (timer or your entry). Shown as "studied" and "spent".</li>
      </ul></details></div>
    <div class="field" style="margin-bottom:0"><span class="lbl">Questions in a full test</span>${seg('questions', [[200, '200'], [180, '180']], st.questions)}
      <p class="hint">Reports conflict on whether 2026 had 180 or 200 questions. This only sets the default when you log a test.</p></div>
  </section>

  ${sectionH('Daily targets')}
  <section class="card">
    <div class="field" style="margin-top:0"><span class="lbl">When revisions run</span>${seg('revmode', [['after', 'After first read'], ['block', 'After each subject'], ['spaced', 'Spaced']], rm)}
      <p class="hint">${rm === 'after' ? `No revisions scheduled during your ${sn} first read. Once ${sn} videos are done, R1–R${revs} run subject by subject from your notes. On any day you choose to revise early (e.g. right after finishing a subject), tap <b>Log revision</b>.` : rm === 'block' ? `Whole subjects, round by round: a subject's R1 from notes opens once all its videos are watched, then R2…R${revs}.` : `Each topic comes back on its own schedule after watching (3, 10, 30, 60… days).`}</p></div>
    ${rm !== 'spaced' ? `<div class="field"><span class="lbl">${rm === 'after' ? 'Minimum daily revision floor (once first read is done)' : 'Revision time on study days'}</span>${seg('revdaily', [[30, '30m'], [60, '1h'], [90, '1.5h'], [120, '2h'], [180, '3h']], st.revDaily ?? 90)}</div>
    <div class="field"><span class="lbl">Revision time on rest days</span>${seg('revrest', [[0, 'None'], [60, '1h'], [120, '2h'], [180, '3h'], [240, '4h']], st.revRest ?? 0)}
      <p class="hint">${rm === 'after' ? 'Once first read is finished, study days use your Roadmap hours/day for that round (or this floor). You can also set revision time on any single day from Today.' : 'Change any single day from Today or the lecture picker.'}</p></div>`
    : `<div class="field"><span class="lbl">Most revision per day</span>${seg('revcap', [[60, '1h'], [90, '1.5h'], [120, '2h'], [180, '3h'], [0, 'No cap']], st.revCap ?? 120)}
      <p class="hint">When more revisions than this fall on one day, some R2–R${revs} move a few days earlier so they don't pile up.</p></div>`}
    <div class="field"><span class="lbl">Get-ready time before Study now</span>${seg('breath', [[0, 'None'], [60, '1 min'], [120, '2 min'], [180, '3 min']], st.breath ?? 120)}</div>
    <div class="field"><label for="s-marrow">“Open Marrow” link</label><input id="s-marrow" class="inp" data-set="marrowUrl" value="${h(st.marrowUrl || 'https://www.marrow.com/')}" autocomplete="off">
      <p class="hint">Opens Marrow during the get-ready time for WOR videos.</p></div>
    <div class="field" style="margin-bottom:0"><label for="s-btr">“Open CoreBTR” link</label><input id="s-btr" class="inp" data-set="btrUrl" value="${h(st.btrUrl || 'https://corebtr.com/')}" autocomplete="off">
      <p class="hint">Opens CoreBTR during the get-ready time for BTR videos.</p></div>
  </section>

  <section class="card flush"><ul class="list"><li class="item"><span class="rbadge" style="--h:30">🕘</span>
    <button class="open" data-act="history"><div class="t">Change history</div><div class="s">Every change, with the exact time and what it was before</div></button><span class="faint">${ICON.chev}</span></li></ul></section>
  </div>

  <div class="ipad-col">
  ${sectionH('Sync between devices')}
  <section class="card">${syncCard()}</section>

  ${sectionH('Duty')}
  <section class="card flush"><ul class="list"><li class="item"><span class="rbadge" style="--h:200">🩺</span><button class="open" data-act="att-open"><div class="t">Duty attendance</div><div class="s">${attSub()}</div></button></li></ul></section>
  ${sectionH('Apple Health & alarms')}
  <section class="card">${healthSettings()}</section>

  ${sectionH('Share with friends')}
  <section class="card">
    <p class="small muted" style="margin:0 0 12px">Friends open the same link and get their own plan. Their progress stays on their phone, and nobody sees anyone else's.</p>
    <button class="btn primary block" data-act="share-app">${ICON.share}Share PG 2027</button>
  </section>

  ${sectionH('Reminders')}
  <section class="card">${reminders()}</section>

  ${sectionH('Appearance')}
  <section class="card">${seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], st.theme)}
    <div class="field" style="margin-bottom:0"><span class="lbl">UI sounds</span>${seg('sfx', [['on', 'On'], ['off', 'Off']], st.sfx === false ? 'off' : 'on')}
      <p class="hint">A soft tick when you log something, a chime when the day's target is hit, a gong when a sprint or break ends. In DoctorMe they mix in, so your music keeps playing.</p></div></section>

  ${sectionH('PYT pack')}
  <section class="card">
    <p class="small muted" style="margin:0 0 12px">Previous-year topics and questions, linked to your lectures. Signed in? Import it on one device and it syncs to your others, with your links.</p>${sync.status.packError ? `<p class="small bad-t" style="margin:0 0 12px">${h(sync.status.packError)}</p>` : ''}
    <div class="btns"><button class="btn" data-act="pyt-import">Import PYT pack</button><button class="btn" data-act="pyts">Open PYTs</button></div>
  </section>

  ${sectionH('Backup')}
  <section class="card">
    <p class="small muted" style="margin:0 0 12px">Everything is saved on this device only. Export a backup now and then; import it to move to another phone or browser.</p>
    <div class="btns">
      <button class="btn" data-act="export">Export backup</button>
      <label class="btn" for="import-file">Import backup</label>
      <input id="import-file" type="file" accept="application/json,.json" hidden>
    </div>
    <div class="spacer"></div>
    <button class="btn ghost danger" data-act="reset">Reset all progress</button>
  </section>
  </div>
  </div>

  <p class="small faint center">${VIDS.length} ${sn} videos · ${hrs(VIDS.reduce((a, v) => a + v.mins, 0))} runtime · ${plural(revs, 'note revision')}</p>
  <p class="small faint center version-stamp">PG 2027 · version ${APP_VERSION.v} · updated ${new Date(APP_VERSION.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
  <div class="center" style="margin:-4px 0 18px"><button class="btn small-btn" data-act="check-update">Check for updates</button>
    <p class="hint center" style="margin-top:6px">Updates also install by themselves when you come back to the app. Your data stays as it is.</p></div>`,
  };
}


// Sign-in form state and CoreBTR CSV draft live here, so redraws keep what was typed.
let btrDraft = '';
const auth = { mode: 'in', email: '', pass: '', pass2: '', show: false, busy: false, error: '', note: '' };
const friendly = m => /invalid login credentials/i.test(m) ? 'Wrong email or password.'
  : /already registered|already exists/i.test(m) ? 'This email already has an account. Sign in instead.'
  : /email not confirmed/i.test(m) ? 'Confirm your email first (check your inbox), then sign in.'
  : /password should be at least|weak password/i.test(m) ? 'Choose a password with at least 6 characters.'
  : /rate limit|too many/i.test(m) ? 'Too many tries. Wait a minute and try again.'
  : /failed to fetch|network/i.test(m) ? 'No connection. Check your internet and try again.'
  : m;
const rerender = () => document.dispatchEvent(new Event('pg27:render'));

function saveBtrFromText(txt) {
  const vids = parseBtrText(txt);
  S.btrVideos = vids;
  btrDraft = '';
  delete S.ui.frWhat;
  save();
  toast(`Saved ${vids.length} CoreBTR videos (${hrs(vids.reduce((a, v) => a + v.mins, 0))})`);
}

function authAct(kind) {
  const email = (auth.email || sync.lastEmail()).trim(), pass = auth.pass;
  auth.error = ''; auth.note = '';
  if (!/^\S+@\S+\.\S+$/.test(email)) { auth.error = 'Enter a valid email.'; return; }
  if (pass.length < 6) { auth.error = 'Passwords have at least 6 characters.'; return; }
  if (kind === 'up' && pass !== auth.pass2) { auth.error = "The two passwords don't match."; return; }
  auth.busy = true; sync.status.error = '';
  (kind === 'in' ? sync.signIn(email, pass) : sync.signUp(email, pass))
    .then(r => {
      auth.busy = false;
      if (r === 'confirm') { auth.mode = 'in'; auth.note = `Account created. Open the email sent to ${email} to confirm it, then sign in here.`; }
      else { auth.pass = auth.pass2 = ''; toast(kind === 'up' ? 'Account created. Syncing…' : 'Signed in. Syncing…'); }
      rerender();
    })
    .catch(e => { auth.busy = false; auth.error = friendly(e.message); rerender(); });
}

// Settings that reshape the plan: the change shows what it does to your numbers, with Undo.
// need = new video a study day to your deadline; time = today's videos at your planning speed;
// rev = when your last revision round ends.
function figure(kind) {
  const m = metrics();
  // [text before the figure, the figure, text after]
  if (kind === 'need') return m.frBase > 0 ? ['', mins(m.perDay), ` of video a study day to ${fmtDay(S.settings.target)}`] : null;
  if (kind === 'time') return m.target > 0 ? [`today's ${mins(m.target)} of video takes `, mins(m.target / m.planSpeed), ''] : null;
  const st = roadmap().stages.filter(x => x.to), last = st[st.length - 1];
  return last ? ['revisions end ', fmtDayFar(last.to, today()), ''] : null;
}
export function planChange(kind, label, mutate) {
  const snap = JSON.stringify(S.settings), b = figure(kind);
  mutate(); save();
  const a = figure(kind);
  const tail = a ? ` · ${a[0]}${a[1]}${a[2]}${b && b[1] !== a[1] ? ` (was ${b[1]})` : ''}` : '';
  toast(label + tail, () => { const o = JSON.parse(snap); for (const k of Object.keys(S.settings)) delete S.settings[k]; Object.assign(S.settings, o); save(); });
}

export const actions = {
  'frsource': el => {
    const v = el.dataset.v;
    if (v !== 'wor' && !btrReady()) { S.settings.frSource = v; delete S.ui.frWhat; save(); toast('Add the CoreBTR video list below to switch from WOR'); return; }
    planChange('need', `First read: ${({ wor: 'WOR', btr: 'CoreBTR', both: 'WOR + CoreBTR' })[v] || v}`, () => { S.settings.frSource = v; delete S.ui.frWhat; });
  },
  'revs': el => planChange('rev', `${el.dataset.v} revision round${+el.dataset.v > 1 ? 's' : ''}`, () => { S.settings.revs = +el.dataset.v; }),
  'btr-save': () => {
    try { saveBtrFromText(document.getElementById('btr-csv')?.value || btrDraft); }
    catch (e) { toast(e.message || 'Check the CSV/JSON format'); }
  },
  'btr-export': () => {
    const rows = ['subject,title,mins,chapters', ...btrVideos().map(v => {
      const ch = (v.chapters || []).map(c => `${c[0]} ${c[1]}`).join(' | ');
      const esc = s => /[",\n]/.test(String(s)) ? `"${String(s).replace(/"/g, '""')}"` : String(s);
      return [esc(v.subject), esc(v.title), v.sheetMins ?? v.mins, esc(ch)].join(',');
    })].join('\n');
    const blob = new Blob([rows], { type: 'text/csv' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'corebtr-videos.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  'btr-reset': async () => {
    if (!await askConfirm({ title: DB.videos.length ? 'Reset CoreBTR list?' : 'Remove custom list?', body: DB.videos.length ? 'Go back to the built-in CoreBTR video list?' : 'Remove the custom CoreBTR video list from this device?', ok: DB.videos.length ? 'Use built-in' : 'Remove', danger: true })) return;
    delete S.btrVideos; delete S.ui.frWhat; save();
    toast(DB.videos.length ? 'Using built-in CoreBTR list' : 'Custom CoreBTR list cleared');
    rerender();
  },
  // Planning by your real pace ignores this speed; say so rather than show an unchanged figure.
  'speed': el => {
    const m = metrics(), real = S.settings.planBy !== 'set' && m.avgSpeed && m.wMins >= 120;
    if (real) { const was = S.settings.speed; S.settings.speed = +el.dataset.v; save(); toast(`Usual speed ${sp(+el.dataset.v)} · plans still use your real pace ${sp(Math.round(m.avgSpeed * 100) / 100)} (change below)`, () => { S.settings.speed = was; save(); }); return; }
    planChange('time', `Usual speed ${sp(+el.dataset.v)}`, () => { S.settings.speed = +el.dataset.v; });
  },
  'qgoal': el => { S.settings.qGoal = +el.dataset.v || 0; save(); },
  'check-update': async el => { el.textContent = 'Checking…'; const r = await checkForUpdate(true); if (r === 'latest') { el.textContent = 'Check for updates'; toast(`You're on the latest version (${APP_VERSION.v})`); } else if (r === 'offline') { el.textContent = 'Check for updates'; toast('No connection. Try again when you\'re online.'); } },
  'exam-year': el => { const x = S.settings.exams[+el.dataset.i]; x.date = `${+x.date.slice(0, 4) + 1}${x.date.slice(4)}`; save(); toast(`${x.name || 'Exam'} moved to ${x.date.slice(0, 4)}`); },
  'exam-add': () => { (S.settings.exams ||= []).push({ name: '', date: '' }); save(); },
  'exam-rm': el => { S.settings.exams.splice(+el.dataset.i, 1); save(); },
  'planby': el => planChange('time', el.dataset.v === 'set' ? 'Planning at your set speed' : 'Planning at your real pace', () => { S.settings.planBy = el.dataset.v; }),
  'questions': el => { S.settings.questions = +el.dataset.v; save(); },
  'minpct': el => { S.settings.minPct = +el.dataset.v; save(); },
  'revcap': el => { S.settings.revCap = +el.dataset.v; save(); },
  'revmode': el => planChange('rev', `Revisions ${({ after: 'after the first read', block: 'after each subject', spaced: 'spaced' })[el.dataset.v]}`, () => { S.settings.revMode = el.dataset.v; }),
  'revdaily': el => { S.settings.revDaily = +el.dataset.v; save(); },
  'revrest': el => { S.settings.revRest = +el.dataset.v; save(); },
  'breath': el => { S.settings.breath = +el.dataset.v; save(); },
  'theme': el => { S.settings.theme = el.dataset.v; save(); },
  'sfx': el => { S.settings.sfx = el.dataset.v !== 'off'; save(); if (S.settings.sfx) playSfx('tick'); },
  'rest': el => {
    const i = +el.dataset.v, r = S.settings.rest;
    const next = r.includes(i) ? r.filter(x => x !== i) : [...r, i];
    if (next.length > 6) { toast('Keep at least one study day'); return; }
    planChange('need', next.length ? `Rest: ${[...next].sort().map(x => DOW_LONG[x].slice(0, 3)).join(', ')}` : 'No rest days', () => { S.settings.rest = next; });
  },
  'sync-config': () => {
    const url = document.getElementById('sy-url').value.trim(), key = document.getElementById('sy-key').value.trim();
    if (!/^https:\/\/.+/.test(url) || key.length < 20) { toast('Check the URL and key'); return; }
    S.settings.syncUrl = url; S.settings.syncKey = key; save(); toast('Server saved. Now sign in.');
  },
  'sync-in': () => authAct('in'),
  'sync-up': () => authAct('up'),
  'auth-mode': el => { auth.mode = el.dataset.v; auth.error = auth.note = ''; },
  'auth-show': () => { auth.show = !auth.show; },
  'auth-forgot': () => {
    auth.error = auth.note = '';
    // The email as it shows in the box (it can be prefilled from your last sign-in without being typed).
    const em = (document.getElementById('sy-email')?.value || auth.email || sync.lastEmail() || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(em)) { auth.error = 'Type your email above first.'; return; }
    auth.email = em;
    sync.resetPassword(em).then(() => { auth.note = `If ${em} has an account, a reset link is on its way.`; rerender(); })
      .catch(e => { auth.error = friendly(e.message); rerender(); });
  },
  'sync-now': () => { sync.syncNow(); },
  'sync-out': async () => { if (await askConfirm({ title: 'Sign out?', body: 'Your progress stays on this device and in your account.', ok: 'Sign out', danger: true })) { sync.signOut(); toast('Signed out'); rerender(); } },
  'push-on': () => {
    enablePush().then(() => { toast('Reminders on. Finish the GitHub setup below.'); document.dispatchEvent(new Event('pg27:render')); })
      .catch(e => toast(e.message === 'denied' ? 'Notifications were not allowed' : "Couldn't turn on reminders here"));
  },
  'push-test': el => {
    testNotification(el.dataset.v)
      .then(n => toast(`Sent: “${n.title}”. Check your notifications.`))
      .catch(e => toast(e.message || "Couldn't show a notification"));
  },
  'push-copy': () => copy(S.push, 'Copied. Send it to the repo owner, or add it to PUSH_SUBSCRIPTION yourself.'),
  'share-app': () => {
    const url = location.origin + location.pathname;
    const data = { title: 'PG 2027', text: 'My NEET PG 2027 planner: WOR & CoreBTR videos, note revisions, tests and daily targets. Add it to your home screen.', url };
    if (navigator.share) navigator.share(data).catch(() => {});
    else copy(url, 'Link copied. Send it to your friends.');
  },
  'export': () => {
    const blob = new Blob([JSON.stringify({ app: 'pg27', exported: new Date().toISOString(), state: S }, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `pg27-backup-${today()}.json`;
    S.lastBackup = today(); save();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  'reset': async () => {
    if (!await askConfirm({ title: 'Reset all progress?', body: 'Delete all progress, tests and mistakes on this device? Export a backup first if you might want it back.', ok: 'Reset everything', danger: true })) return;
    resetProgress(); S.ui.tab = 'settings'; save(); toast('Progress reset'); rerender();
  },
};

// Text settings save as you type, so closing the app with the keyboard up loses nothing.
let typeTimer = null, pending = null;
const flush = () => { clearTimeout(typeTimer); if (pending) { const f = pending; pending = null; f(); } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
export function onInput(e) {
  if (e.target.id === 's-name' || e.target.id === 's-marrow' || e.target.id === 's-btr') {
    const el = e.target, key = el.dataset.set;
    pending = () => { S.settings[key] = el.value.trim(); save(); };
    clearTimeout(typeTimer); typeTimer = setTimeout(flush, 300);
    return true;
  }
  if (e.target.id === 'btr-csv') { btrDraft = e.target.value; return true; }
  const k = { 'sy-email': 'email', 'sy-pass': 'pass', 'sy-pass2': 'pass2' }[e.target.id];
  if (!k) return false;
  auth[k] = e.target.value; return true;
}

export function onChange(e) {
  const el = e.target;
  if (el.dataset.examI != null) { const x = S.settings.exams?.[+el.dataset.examI]; if (x) { x[el.dataset.examK] = el.value.trim(); save(); } return true; }
  if (el.dataset.set === 'name') { S.settings.name = el.value.trim(); save(); return true; }
  if (el.dataset.set && el.value) {
    if (!['start', 'target', 'exam'].includes(el.dataset.set)) { S.settings[el.dataset.set] = el.value.trim(); save(); return true; }
    const next = { ...S.settings, [el.dataset.set]: el.value };
    if (next.target <= next.start) { toast(`The ${srcName()} deadline has to be after the start date`); return true; }
    if (next.exam <= next.target) { toast(`The exam has to be after the ${srcName()} deadline`); return true; }
    S.settings[el.dataset.set] = el.value; save(); return true;
  }
  if (el.id === 'btr-file' && el.files[0]) {
    el.files[0].text().then(txt => { saveBtrFromText(txt); rerender(); })
      .catch(err => toast(err.message || 'Check the CSV/JSON format'))
      .finally(() => { el.value = ''; });
    return false;
  }
  if (el.id === 'import-file' && el.files[0]) {
    el.files[0].text().then(async txt => {
      const data = JSON.parse(txt);
      if (data.app !== 'pg27' || !data.state?.progress) throw new Error('bad file');
      if (!await askConfirm({ title: 'Import backup?', body: `Replace everything on this device with the backup from ${data.exported?.slice(0, 10) || 'that file'}?`, ok: 'Replace & import', danger: true })) return;
      const n = mergeState(data.state); n.ui.tab = 'today';
      replaceState(n); document.dispatchEvent(new Event('pg27:render')); toast('Backup imported');
    }).catch(() => toast("That file isn't a PG 2027 backup")).finally(() => { el.value = ''; });
    return false;
  }
  return false;
}

// Return / "Go" on the keyboard submits the sign-in form.
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && ['sy-email', 'sy-pass', 'sy-pass2'].includes(e.target.id)) { e.preventDefault(); document.querySelector('.auth-go')?.click(); }
});
