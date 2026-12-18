// Tactile UI micro-sounds: a tick when something is done, a chime when the day's target is hit,
// a gong when a sprint or break timer runs out. Inside DoctorMe they're played natively, mixed
// in (Apple Music or Spotify keep playing); in a browser, a tiny Web Audio synth stands in.
// Settings → Appearance → UI sounds turns them off.
import { S } from './core.js';

let ctx = null, lastBig = 0;

export function playSfx(kind = 'tick') {
  if (S.settings?.sfx === false) return;
  const now = Date.now();
  // A tick right after a chime or gong (the same tap) would only muddy it.
  if (kind === 'tick' && now - lastBig < 900) return;
  if (kind !== 'tick') lastBig = now;
  try {
    const dm = window.webkit?.messageHandlers?.dm;
    if (dm) { dm.postMessage({ t: 'sfx', d: { k: kind } }); return; }
  } catch { /* fall back to Web Audio */ }
  try { synth(kind); } catch { /* no audio here */ }
}

// Partials: [start s, freq Hz, peak gain, decay rate] (the same shapes DoctorMe plays).
const SHAPES = {
  tick: { len: 0.06, parts: [[0, 3200, 0.10, 420], [0, 1600, 0.06, 380]] },
  done: { len: 0.6, parts: [[0, 659.3, 0.12, 9], [0, 1318.5, 0.03, 14], [0.09, 880, 0.13, 7], [0.09, 1760, 0.03, 12]] },
  gong: { len: 2.4, parts: [[0, 220, 0.12, 1.8], [0, 607.2, 0.05, 3.2], [0, 1188, 0.02, 5], [0, 440, 0.035, 2.6]] },
};

function synth(kind) {
  const shape = SHAPES[kind] || SHAPES.tick;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx ||= new AC();
  if (ctx.state === 'suspended') ctx.resume();
  const t0 = ctx.currentTime + 0.01, out = ctx.createGain();
  out.gain.value = 0.9;
  out.connect(ctx.destination);
  for (const [at, f, g, decay] of shape.parts) {
    const o = ctx.createOscillator(), v = ctx.createGain(), s = t0 + at, end = t0 + shape.len;
    o.type = 'sine';
    o.frequency.value = f;
    v.gain.setValueAtTime(0.0001, s);
    v.gain.linearRampToValueAtTime(g, s + 0.004);
    // Exponential decay: e^(-decay·t), reaching near-silence by the end of the sound.
    v.gain.setTargetAtTime(0.0001, s + 0.004, 1 / decay);
    o.connect(v).connect(out);
    o.start(s);
    o.stop(end + 0.05);
  }
  setTimeout(() => out.disconnect(), (shape.len + 0.2) * 1000);
}
