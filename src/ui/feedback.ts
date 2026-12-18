// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: a soft click sound and a short buzz when a button is tapped. Both are switched in Settings > Look.
 * Vibration is on by default. The sound is on by default only in Neon Grid, and off in Light and Dark,
 * until it is switched by hand; after that the choice is kept whatever the theme.
 * The sound is made on the phone (Web Audio), so there is no file to download. iPhones do not vibrate for
 * web apps, so there the switch does nothing.
 */
import { getLook, themeDef } from './look';

// v0.14: export function soundOn(): boolean {
// v0.14:   const l = getLook();
// v0.14:   return l.sound ?? themeDef().style === 'neon';
// v0.14: }
/** v0.15: sound belongs to the Cipher theme only, and is off until switched on there */
export function soundOn(): boolean {
  return themeDef().style === 'neon' && getLook().sound === true;
}
export function vibrateOn(): boolean { return getLook().vibrate !== false; }

let ctx: AudioContext | null = null;

/** A short, quiet, rounded tick: a sine wave sliding down, with a fast fade so it never clicks harshly. */
export function tick() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.06);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.05, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  } catch { /* no sound on this browser */ }
}

export function buzz(ms = 10) {
  try { navigator.vibrate?.(ms); } catch { /* not supported */ }
}

const TAPPABLE = 'button, a[href], [role="button"], [role="tab"], input[type="checkbox"], input[type="radio"], select, summary, .chip, .tile';

/** Listens once for every tap in the app; disabled buttons stay silent. */
export function startTapFeedback() {
  document.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element | null)?.closest?.(TAPPABLE);
    if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return;
    if (vibrateOn()) buzz();
    if (soundOn()) tick();
  }, { passive: true, capture: true });
}
