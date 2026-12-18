// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: Bit's voice. Uses the phone's own text-to-speech (works offline on Android and iPhone with the
 * built-in voices), picks the most natural-sounding local voice it can find, and strips emoji so they are
 * not read out. Settings > Look and the speaker button in Bit's panel turn it off.
 */
import { getLook } from './look';

let chosen: SpeechSynthesisVoice | null | undefined;

function pickVoice(): SpeechSynthesisVoice | null {
  const vs = typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices() : [];
  if (!vs.length) return null;
  const lang = (navigator.language || 'en').toLowerCase();
  const score = (v: SpeechSynthesisVoice) => {
    const n = v.name.toLowerCase(), l = v.lang.toLowerCase();
    let s = 0;
    if (l === lang) s += 6; else if (l.split('-')[0] === lang.split('-')[0]) s += 4; else if (l.startsWith('en')) s += 2;
    if (v.localService) s += 5; // offline
    if (/natural|neural|enhanced|premium|wavenet/.test(n)) s += 4;
    if (/google|samsung|siri|daniel|karen|samantha|rishi|veena/.test(n)) s += 1;
    if (/compact|espeak/.test(n)) s -= 3;
    return s;
  };
  return [...vs].sort((a, b) => score(b) - score(a))[0];
}

if (typeof speechSynthesis !== 'undefined') {
  try { speechSynthesis.addEventListener('voiceschanged', () => { chosen = undefined; }); } catch { /* old browsers */ }
}

export function canSpeak() { return typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'; }

/** Say a line out loud if Bit's voice is on. Cuts off anything Bit was still saying. */
export function speak(text: string, force = false) {
  if (!canSpeak() || (!force && (!getLook().voice || !getLook().buddy))) return;
  try {
    if (chosen === undefined) chosen = pickVoice();
    const clean = text.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/bit@bcs:~\$/g, '').trim();
    if (!clean) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
    u.rate = 1.02; u.pitch = 1.08;
    speechSynthesis.speak(u);
  } catch { /* speech blocked by the page: stay quiet */ }
}

export function hush() { try { if (canSpeak()) speechSynthesis.cancel(); } catch { /* ignore */ } }
