// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.24: several people in one photo (two cards side by side or one under the other, or one card naming two people),
 * from Card Scanner's "Contacts On Image". Each person has an email of their own, so the photo is cut between them:
 * along the direction the emails are spread, at the widest empty gap between one person's email and the next.
 * Lines that name no one (logo, address, website) stay where they fall; shared details are filled in afterwards.
 */
import type { OcrLine } from './types';
import type { Lead } from '../db/types';

const MAIL = /[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
// shared mailboxes are not a person (same list idea as the card parser)
const SHARED = new Set(['info', 'sales', 'contact', 'contactus', 'hello', 'admin', 'office', 'support', 'enquiry', 'enquiries', 'mail', 'team',
  'hr', 'careers', 'founders', 'marketing', 'accounts', 'service', 'care', 'help', 'business', 'cto', 'ceo']);
const MAX_PEOPLE = 6;

const cx = (l: OcrLine) => l.x + l.w / 2;
const cy = (l: OcrLine) => l.y + l.h / 2;

/** the personal emails on a line ("ana@acme.com"), lower case */
function personalMails(t: string): string[] {
  return (t.replace(/\s?@\s?/g, '@').match(MAIL) ?? []).map((m) => m.toLowerCase()).filter((m) => !SHARED.has(m.split('@')[0]));
}

/**
 * The lines of each person in the photo, in reading order. One group (all lines) when there is one person
 * or the photo cannot be cut cleanly.
 */
export function splitPeople(lines: OcrLine[]): OcrLine[][] {
  // one seed line per distinct personal email; two emails of one person on one line count once
  const seeds: { mail: string; line: OcrLine }[] = [];
  const seen = new Set<string>();
  for (const l of lines) {
    const ms = personalMails(l.text);
    if (!ms.length || ms.some((m) => seen.has(m))) { ms.forEach((m) => seen.add(m)); continue; }
    ms.forEach((m) => seen.add(m));
    seeds.push({ mail: ms[0], line: l });
  }
  if (seeds.length < 2 || seeds.length > MAX_PEOPLE) return [lines];
  // one person with two addresses (name@a.com, name@b.com) is still one person
  const locals = new Set(seeds.map((s) => s.mail.split('@')[0]));
  if (locals.size < 2) return [lines];

  const spreadX = Math.max(...seeds.map((s) => cx(s.line))) - Math.min(...seeds.map((s) => cx(s.line)));
  const spreadY = Math.max(...seeds.map((s) => cy(s.line))) - Math.min(...seeds.map((s) => cy(s.line)));
  const ax: 'x' | 'y' = spreadX > spreadY ? 'x' : 'y';
  const lo = (l: OcrLine) => (ax === 'x' ? l.x : l.y), hi = (l: OcrLine) => (ax === 'x' ? l.x + l.w : l.y + l.h), mid = (l: OcrLine) => (ax === 'x' ? cx(l) : cy(l));
  const order = [...seeds].sort((a, b) => mid(a.line) - mid(b.line));

  // a cut between each pair of neighbouring seeds, in the widest gap no line covers
  const cuts: number[] = [];
  for (let i = 0; i + 1 < order.length; i++) {
    const a = mid(order[i].line), b = mid(order[i + 1].line);
    if (b - a < 1) return [lines]; // two emails at the same place: not two people side by side
    const spans = lines.filter((l) => hi(l) > a && lo(l) < b).map((l) => [Math.max(a, lo(l)), Math.min(b, hi(l))] as const).sort((p, q) => p[0] - q[0]);
    let best = { at: (a + b) / 2, gap: -1 }, edge = a;
    for (const [s, e] of spans) { if (s - edge > best.gap) best = { at: (edge + s) / 2, gap: s - edge }; edge = Math.max(edge, e); }
    if (b - edge > best.gap) best = { at: (edge + b) / 2, gap: b - edge };
    cuts.push(best.at);
  }
  const parts: OcrLine[][] = order.map(() => []);
  for (const l of lines) { let k = 0; while (k < cuts.length && mid(l) > cuts[k]) k++; parts[k].push(l); }
  // each part must look like a person: their email plus at least one other line with letters
  if (parts.some((p) => p.length < 2 || !p.some((l) => /[A-Za-z]{3}/.test(l.text) && !personalMails(l.text).length))) return [lines];
  return parts;
}

/** v0.24: details the people on one card share (company, website, address), filled where a person has none */
export function fillShared(person: Partial<Lead>, whole: Partial<Lead>): Partial<Lead> {
  // only for people of the same company: their email domain is among the whole card's
  const d = person.emails?.[0]?.value.split('@')[1];
  if (!d || !whole.emails?.some((e) => e.value.split('@')[1] === d)) return person;
  const out = { ...person };
  if (!out.company && whole.company) out.company = whole.company;
  if (!out.websites?.length && whole.websites?.length) out.websites = whole.websites;
  if (!out.address?.city && !out.address?.line1 && whole.address) out.address = whole.address;
  return out;
}
