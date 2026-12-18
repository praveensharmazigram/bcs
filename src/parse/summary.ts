// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.5: offline extractive summary. Used on its own, and as the fallback when the optional local language model
 * is not downloaded or the device has no WebGPU. It never invents words: every sentence comes from the notes.
 */
import type { Detection } from './noteDetector';
import { showValue } from './noteDetector';

const CUES = [
  'need', 'needs', 'require', 'requirement', 'looking for', 'interested', 'want', 'wants', 'budget', 'price', 'pricing',
  'quote', 'quotation', 'demo', 'proposal', 'timeline', 'decision', 'decide', 'problem', 'pain', 'issue', 'challenge',
  'currently use', 'using', 'competitor', 'pilot', 'trial', 'order', 'purchase', 'buy', 'follow', 'call', 'meeting',
  'send', 'contract', 'renew', 'upgrade', 'partner', 'users', 'licen', 'deadline', 'urgent', 'asap', 'chahiye', 'zaroorat'
];

/** Strip the "[file name] " label that voice transcripts carry in their mirror note. */
export function stripNoteLabel(t: string): string {
  return t.replace(/^\[[^\]\n]{1,120}\]\s*/, '');
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 2);
}

function scoreSentence(s: string): number {
  const l = s.toLowerCase();
  let sc = 0;
  for (const c of CUES) if (l.includes(c)) sc += 2;
  if (/\d/.test(s)) sc += 1;
  const words = s.split(/\s+/).length;
  if (words < 4) sc -= 2;
  if (words > 40) sc -= 1;
  return sc;
}

/** The detected facts as one short line, e.g. "Hot lead · New Business · Budget ₹5 lakh · Follow up 20 Dec 2026". */
export function keyLine(dets: Detection[]): string {
  const get = (f: string) => dets.find((d) => d.field === f || d.fact === f);
  const parts: string[] = [];
  const q = get('leadQuality');
  if (q) parts.push(`${showValue(q.value)} lead`);
  const o = get('opportunityType');
  if (o) parts.push(showValue(o.value));
  const b = get('fact.budget');
  if (b) parts.push(`Budget ${showValue(b.value)}`);
  const t = get('fact.timeline');
  if (t) parts.push(`Timeline ${showValue(t.value)}`);
  const f = get('fact.followUp');
  if (f) parts.push(`Follow up ${showValue(f.value)}`);
  return parts.join(' · ');
}

/**
 * Build a short summary: the key facts line, then up to three of the most informative sentences in their original
 * order. maxChars caps the sentence part.
 */
export function extractiveSummary(notes: string[], dets: Detection[] = [], maxChars = 320): string {
  const sentences: string[] = [];
  for (const n of notes) for (const s of splitSentences(stripNoteLabel(n))) {
    const key = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (key && !sentences.some((x) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === key)) sentences.push(s);
  }
  const ranked = sentences.map((s, i) => ({ s, i, sc: scoreSentence(s) })).sort((a, b) => b.sc - a.sc || a.i - b.i);
  const picked: typeof ranked = [];
  let len = 0;
  for (const r of ranked) {
    if (picked.length >= 3) break;
    if (r.sc < 0 && picked.length) break;
    const s = r.s.length > maxChars ? r.s.slice(0, maxChars - 1) + '…' : r.s;
    if (len + s.length > maxChars && picked.length) continue;
    picked.push({ ...r, s });
    len += s.length + 1;
  }
  picked.sort((a, b) => a.i - b.i);
  const body = picked.map((p) => (/[.!?…]$/.test(p.s) ? p.s : p.s + '.')).join(' ');
  const head = keyLine(dets);
  return [head && head + '.', body].filter(Boolean).join('\n');
}
