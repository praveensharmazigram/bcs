// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: soft background sounds for the Cipher theme. Every sound is made on the phone (Web Audio), so there
 * are no files to download and it works offline. Each one is built from random choices (instrument, scale,
 * note, length, left/right, echo), so it is practically never the same twice. Medium volume, a few seconds
 * apart, and silent whenever the app is hidden. Off until switched on (Settings › Look, or the speaker button).
 */
type Voice = (c: AudioContext, out: AudioNode, t: number) => void;

const SCALES = [
  [0, 2, 4, 7, 9], // major pentatonic
  [0, 3, 5, 7, 10], // minor pentatonic
  [0, 2, 3, 7, 8], // hirajoshi
  [0, 2, 4, 6, 9], // lydian-ish
  [0, 1, 5, 7, 10], // in scale
  [0, 4, 7, 11, 14] // major seventh chord tones
];
const r = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
let scale = pick(SCALES);
let root = r(196, 330);
const note = (octave = 0) => root * Math.pow(2, (pick(scale) + 12 * octave) / 12);

/** A gain that rises and falls smoothly, so nothing clicks. */
function env(c: AudioContext, t: number, peak: number, attack: number, release: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  return g;
}
function osc(c: AudioContext, type: OscillatorType, f: number, t: number, dur: number, into: AudioNode, detune = 0) {
  const o = c.createOscillator();
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  o.connect(into); o.start(t); o.stop(t + dur + 0.05);
  return o;
}

const VOICES: Record<string, Voice> = {
  chime(c, out, t) { const f = note(1); const g = env(c, t, 0.5, 0.01, r(1.5, 3)); g.connect(out); osc(c, 'sine', f, t, 3, g); osc(c, 'sine', f * 2.01, t, 2, env(c, t, 0.15, 0.01, 1.2)).connect(out); },
  pluck(c, out, t) { const n = Math.floor(r(1, 4)); for (let i = 0; i < n; i++) { const s = t + i * r(0.12, 0.3); const g = env(c, s, 0.4, 0.005, r(0.3, 0.8)); g.connect(out); osc(c, 'triangle', note(Math.random() < 0.5 ? 0 : 1), s, 1, g); } },
  bubble(c, out, t) { const g = env(c, t, 0.35, 0.01, 0.35); g.connect(out); const o = osc(c, 'sine', r(300, 500), t, 0.4, g); o.frequency.exponentialRampToValueAtTime(r(900, 1600), t + 0.3); },
  drop(c, out, t) { const g = env(c, t, 0.35, 0.01, 0.6); g.connect(out); const o = osc(c, 'sine', r(900, 1400), t, 0.7, g); o.frequency.exponentialRampToValueAtTime(r(180, 320), t + 0.5); },
  pad(c, out, t) {
    const dur = r(3, 6); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(r(500, 900), t); lp.frequency.linearRampToValueAtTime(r(1200, 2200), t + dur / 2); lp.connect(out);
    const g = env(c, t, 0.22, dur * 0.4, dur * 0.6); g.connect(lp); const f = note(-1); for (const d of [-9, 0, 8]) osc(c, 'sawtooth', f, t, dur, g, d); osc(c, 'sine', f * 1.5, t, dur, g);
  },
  arp(c, out, t) { const step = r(0.09, 0.16); const n = Math.floor(r(3, 7)); const up = Math.random() < 0.5; for (let i = 0; i < n; i++) { const s = t + i * step; const g = env(c, s, 0.25, 0.005, step * 1.6); g.connect(out); osc(c, 'square', root * Math.pow(2, (scale[(up ? i : n - i) % scale.length] + 12) / 12), s, step * 2, g); } },
  bell(c, out, t) {
    const f = note(1); const car = c.createOscillator(); const mod = c.createOscillator(); const mg = c.createGain();
    mod.frequency.value = f * r(1.4, 3.5); mg.gain.setValueAtTime(f * r(1, 3), t); mg.gain.exponentialRampToValueAtTime(1, t + 1.5);
    mod.connect(mg).connect(car.frequency); car.frequency.value = f; const g = env(c, t, 0.3, 0.005, r(1.5, 2.5)); car.connect(g).connect(out);
    car.start(t); mod.start(t); car.stop(t + 3); mod.stop(t + 3);
  },
  whoosh(c, out, t) {
    const len = r(0.8, 1.6); const b = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = r(4, 10);
    bp.frequency.setValueAtTime(r(300, 600), t); bp.frequency.exponentialRampToValueAtTime(r(2000, 4500), t + len * 0.8);
    const g = env(c, t, 0.18, len * 0.4, len * 0.6); s.connect(bp).connect(g).connect(out); s.start(t); s.stop(t + len);
  },
  glitch(c, out, t) { const n = Math.floor(r(2, 6)); for (let i = 0; i < n; i++) { const s = t + i * r(0.03, 0.07); const g = env(c, s, 0.12, 0.002, 0.04); g.connect(out); osc(c, 'square', r(800, 3200), s, 0.06, g); } },
  hum(c, out, t) { const dur = r(2, 4); const g = env(c, t, 0.25, dur / 2, dur / 2); g.connect(out); const f = note(-2); osc(c, 'sine', f, t, dur, g); osc(c, 'sine', f * 2, t, dur, g, 4); }
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let echo: DelayNode | null = null;
let timer = 0;
let running = false;
let last = '';

function setup(): AudioContext | null {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.28; // medium
      const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
      // a soft echo for space
      echo = ctx.createDelay(1.5); echo.delayTime.value = 0.38; const fb = ctx.createGain(); fb.gain.value = 0.32; const wet = ctx.createGain(); wet.gain.value = 0.35;
      echo.connect(fb).connect(echo); echo.connect(wet).connect(master);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}

function playOne() {
  const c = setup();
  if (!c || !master || !echo || document.hidden) return;
  if (Math.random() < 0.12) { scale = pick(SCALES); root = r(196, 330); } // now and then, a new key
  const names = Object.keys(VOICES).filter((n) => n !== last);
  const name = pick(names); last = name;
  const pan = c.createStereoPanner(); pan.pan.value = r(-0.8, 0.8);
  pan.connect(master); if (Math.random() < 0.7) pan.connect(echo);
  VOICES[name](c, pan, c.currentTime + 0.05);
}

function loop() {
  if (!running) return;
  playOne();
  timer = window.setTimeout(loop, r(2500, 7000));
}

/** Start or stop the background sounds. */
export function setAmbient(on: boolean) {
  if (on === running) return;
  running = on;
  window.clearTimeout(timer);
  if (on) { setup(); timer = window.setTimeout(loop, 600); }
  else if (master && ctx) { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0.0001, t, 0.15); window.setTimeout(() => { if (!running && master) master.gain.value = 0.28; }, 900); }
}

// Phones only let a page play sound after a tap, so a saved "on" waits for the first tap after opening.
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { if (running && ctx?.state === 'suspended') void ctx.resume(); }, { passive: true, capture: true });
}
