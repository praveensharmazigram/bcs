// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: Hindi, Hinglish and English for voice notes.
 * The speech model writes Hindi in Devanagari. Many people speak Hinglish (Hindi and English mixed) and want it
 * written in Roman letters, the way they would type it in a chat, so toRoman() turns Devanagari into casual
 * Hinglish spelling ("कल मीटिंग है" → "kal meeting hai"). detectLanguage() says which of the three a text is.
 */

const VOWELS: Record<string, string> = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e' };
const MATRAS: Record<string, string> = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const CONS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'd', 'ढ़': 'dh', 'फ़': 'f', 'य़': 'y'
};
const SHORT_AT_END: Record<string, string> = { 'ा': 'a', 'ी': 'i', 'ू': 'u' };
const NUKTA = '़', VIRAMA = '्';
const DEVANAGARI = /[\u0900-\u097F]/;

/** Devanagari to Roman letters in everyday Hinglish spelling; other text (English words, numbers) is left alone. */
export function toRoman(text: string): string {
  let out = '';
  const ch = [...text];
  let afterVowel = false; // the sound before this letter was a full vowel (not the short "a" a consonant carries)
  for (let i = 0; i < ch.length; i++) {
    let c = ch[i];
    if (ch[i + 1] === NUKTA && CONS[c + NUKTA]) { c = c + NUKTA; i++; }
    if (CONS[c]) {
      out += CONS[c];
      const next = ch[i + 1];
      if (next === VIRAMA) { i++; afterVowel = false; continue; }
      if (next && MATRAS[next]) {
        // long vowels at the end of a word are written short, as in chat: "kaha", "bhi", "hu"
        const last = !ch[i + 2] || !DEVANAGARI.test(ch[i + 2]) || ch[i + 2] === '।';
        out += last && SHORT_AT_END[next] ? SHORT_AT_END[next] : MATRAS[next];
        i++; afterVowel = true; continue;
      }
      // the short "a" after a consonant is dropped at the end of a word ("kal", not "kala"), and after a full
      // vowel when the next consonant has its own vowel ("aapko", not "aapako")
      const endOfWord = !next || !DEVANAGARI.test(next) || next === '।';
      const nextHasVowel = !!next && !!CONS[next] && !!ch[i + 2] && !!MATRAS[ch[i + 2]];
      if (!endOfWord && !(afterVowel && nextHasVowel)) out += 'a';
      afterVowel = false;
      continue;
    }
    afterVowel = !!VOWELS[c];
    if (VOWELS[c]) { out += VOWELS[c]; continue; }
    if (c === 'ं' || c === 'ँ') { out += 'n'; continue; }
    if (c === 'ः') { out += 'h'; continue; }
    if (c === '।' || c === '॥') { out += '.'; continue; }
    const d = '०१२३४५६७८९'.indexOf(c);
    if (d >= 0) { out += String(d); continue; }
    if (c === NUKTA || c === VIRAMA) continue;
    out += c;
  }
  return out.replace(/ +/g, ' ').trim();
}

// common Hindi words that show up in Roman-letter Hinglish
const HINGLISH_WORDS = new Set(['hai', 'hain', 'tha', 'thi', 'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'main', 'hum', 'aap', 'unka', 'unki', 'kal', 'aaj', 'parso', 'bhi', 'nahi', 'nahin', 'haan', 'acha', 'accha', 'theek', 'thik', 'karna', 'karenge', 'karo', 'bolo', 'bola', 'baat', 'wala', 'wale', 'wali', 'chahiye', 'kya', 'kyun', 'kab', 'kaise', 'jaldi', 'phir', 'abhi', 'sab', 'bahut', 'ek', 'do', 'unko', 'humko', 'mujhe', 'usko', 'raha', 'rahe', 'rahi', 'gaya', 'gayi', 'diya', 'liya', 'lena', 'dena', 'milna', 'milte', 'bhej', 'bhejna', 'bhejo']);

export type VoiceLang = 'en' | 'hi' | 'hinglish';
export const LANG_LABEL: Record<string, string> = { en: 'English', hi: 'Hindi', hinglish: 'Hinglish', auto: 'Detect automatically', translate: 'Any language, in English' };

/** Which of English, Hindi (Devanagari) or Hinglish (Roman letters with Hindi words) a text is written in. */
export function detectLanguage(text: string): VoiceLang {
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (!letters) return 'en';
  const deva = [...letters].filter((c) => DEVANAGARI.test(c)).length;
  if (deva / letters.length > 0.5) return 'hi';
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const hindi = words.filter((w) => HINGLISH_WORDS.has(w)).length;
  return words.length && (hindi >= 2 && hindi / words.length >= 0.12) ? 'hinglish' : 'en';
}
