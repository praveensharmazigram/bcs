// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.25: what was scanned (printed card, event badge or handwritten paper) and how sure the reading is,
 * from Card Scanner's Source Type and Confidence columns.
 */
import type { OcrLine } from './types';
import type { Lead, SourceType, ScanConfidence } from '../db/types';

export const SOURCE_LABEL: Record<SourceType, string> = { card: 'Card', badge: 'Event Badge', handwritten: 'Handwritten' };
export const CONFIDENCE_LABEL: Record<ScanConfidence, string> = { high: 'High', medium: 'Medium', low: 'Low' };

/** a badge names the wearer's role (Delegate, Visitor ...); handwriting needed the handwriting reader; else a card */
export function sourceTypeOf(o: { badge?: boolean; handwritten?: boolean }): SourceType {
  return o.badge ? 'badge' : o.handwritten ? 'handwritten' : 'card';
}

/**
 * High: the core details (a name or company, and an email, phone or website) were found and read clearly.
 * Low: the text itself read poorly (blurry, dark, cut off) or nothing a person could follow up was found.
 * A field left blank because it is not on the card does not lower it (Card Scanner rule).
 */
export function confidenceOf(lines: OcrLine[], f: Partial<Lead>): ScanConfidence {
  const who = !!(f.fullName?.trim() || f.company?.trim());
  const reach = !!(f.emails?.length || f.phones?.length || f.websites?.length);
  const words = lines.filter((l) => /[A-Za-z0-9]{3}/.test(l.text));
  const clear = words.length ? words.reduce((s, l) => s + (l.score ?? 1), 0) / words.length : 0;
  if (!who && !reach) return 'low';
  if (clear < 0.6) return 'low';
  // a clear-looking reading of a blurry card can still be wrong, so count the doubts a person would notice
  const doubts = readingDoubts(f) + (clear < 0.85 ? 1 : 0) + (who && reach ? 0 : 1);
  return doubts < 1 ? 'high' : doubts <= 2 ? 'medium' : 'low';
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/** small edit distance, to spot one address read two ways ("acme" and "acrne") */
function near(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 3) return false;
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length] <= 3;
}

/**
 * signs the reading does not hang together: no name and no company, one address read two ways (1 each),
 * a name the email does not match (half: many people use a short or role address)
 */
export function readingDoubts(f: Partial<Lead>): number {
  let n = 0;
  const name = f.fullName?.trim() ?? '';
  if (!name && !f.company?.trim()) n++; // a company card with no person printed is fine (Card Scanner rule)
  const mails = (f.emails ?? []).map((e) => e.value.toLowerCase());
  const local = mails[0] ? letters(mails[0].split('@')[0]) : '';
  if (name && local.length >= 3) {
    const parts = name.split(/\s+/).map(letters).filter((p) => p.length >= 2);
    const initials = parts.map((p) => p[0]).join('');
    const fits = parts.some((p) => local.includes(p.slice(0, 3)) || p.includes(local.slice(0, 4))) || local.startsWith(initials) || local.endsWith(initials);
    // a personal-looking address that matches nothing in the name (shared mailboxes like info@ are left alone)
    if (!fits && !/^(info|sales|contact|hello|admin|office|support|enquir|mail|team|hr|care|help)/.test(local)) n += 0.5;
  }
  const doms = [...new Set([...mails.map((m) => m.split('@')[1]), ...(f.websites ?? []).map((w) => String(w).toLowerCase().replace(/^https?:\/\/|^www\.|\/.*$/g, ''))].filter(Boolean))].map((d) => d.split('.')[0]);
  if (doms.some((a, i) => doms.some((b, j) => j > i && near(a, b)))) n++;
  return n;
}
