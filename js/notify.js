// Reminders. The phone keeps a small summary of the next two weeks in the cache.
// A daily push from GitHub Actions wakes the service worker (sw.js), which turns
// that summary into "today: revise these, at least this much". No server holds your data.
import { S, metrics, forecast, revisionsDue, needsAhead, addDays, today, mins, save } from './core.js';

export const VAPID_PUBLIC = 'BFKylOuFRAn3heoYUOXzrYXdJvk-8uJgZDkLbbeE-gkhvU5Guokxo8Ny6_gdwJgXDGuMM-etVowG4VXVy8rohnU';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || !!window.DoctorMe;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

// Each day's numbers use exactly the formula the app uses (needsOn): today's are today's, and a
// later day's are what the app will show that morning if nothing more is logged before then.
// Whenever you log something the app rewrites this summary, so it never goes stale silently.
export function buildSummary() {
  const m = metrics(), t = m.t;
  const fc = forecast(m);
  const days = {};
  for (let i = 0; i < 14; i++) {
    const d = addDays(t, i);
    const fd = fc.find(x => x.date === d);
    const N = i === 0 ? { goal: m.goal, minimum: m.minimum } : needsAhead(d);
    const rev = (i === 0 ? m.due : revisionsDue(d)).map(({ v, r }) => ({ title: v.title, k: r.k.toUpperCase(), m: r.budget }));
    days[d] = {
      min: Math.round(N.minimum), goal: Math.round(N.goal),
      rev: rev.slice(0, 6), revN: rev.length,
      news: fd ? fd.items.slice(0, 4).map(x => x.v.title) : [], newN: fd ? fd.items.length : 0,
    };
  }
  return { updated: new Date().toISOString(), today: t, real: { [t]: Math.round(m.doneToday) }, streak: m.streak, days };
}

let timer;
export function writeSummary() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      const c = await caches.open('pg27-data');
      await c.put('summary.json', new Response(JSON.stringify(buildSummary()), { headers: { 'Content-Type': 'application/json' } }));
    } catch { /* no cache storage here (e.g. plain http) */ }
  }, 400);
}

const b64ToBytes = s => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

export async function enablePush() {
  if (!pushSupported()) throw new Error('unsupported');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('denied');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) });
  S.push = JSON.stringify(sub.toJSON()); save();
  writeSummary();
  return S.push;
}

export async function testNotification(kind = 'morning') {
  if (!('Notification' in window) || Notification.permission !== 'granted') throw new Error('Notifications are not allowed for PG 2027');
  const sum = buildSummary();
  await caches.open('pg27-data').then(c => c.put('summary.json', new Response(JSON.stringify(sum)))).catch(() => {});
  const n = window.PG27Note.build(sum, kind);
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('Background worker not running. Close and reopen the app.')), 4000))]);
  await reg.showNotification(n.title, { body: n.body, tag: `pg27-test-${kind}`, icon: 'icons/icon-192.png', data: { url: './' } });
  return n;
}

export function summaryLine() {
  const s = buildSummary().days[today()];
  return `${mins(s.goal)} target · ${s.revN} revisions · ${s.newN} new videos`;
}
