// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.17: scores a card reading against a hand-checked answer key, field by field, so reader changes can be measured.
 * Used by the dev-only bench page (bench/index.html). Emails and phones count as sets; text fields are compared
 * loosely (case, spaces and punctuation ignored). A photo with two people is scored against the closest person.
 */
import type { Lead } from '../db/types';

export interface TruthContact {
  first_name?: string; last_name?: string; job_title?: string; company?: string;
  phones?: string[]; emails?: string[]; website?: string; city?: string; state?: string; country?: string; event_name?: string;
}
export const BENCH_FIELDS = ['name', 'job_title', 'company', 'emails', 'phones', 'website', 'city', 'state', 'country'] as const;
export type BenchField = (typeof BENCH_FIELDS)[number];
export type FieldScores = Partial<Record<BenchField, number>>;

const plain = (s?: string) => (s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const site = (s?: string) => plain((s ?? '').replace(/^(https?:\/\/)?(www\.)?/i, '').replace(/\/.*$/, ''));
const digits = (s: string) => s.replace(/\D/g, '').slice(-9); // last 9 digits: ignores country code and leading 0
// common short forms on Indian cards
const PLACE: Record<string, string> = { bangalore: 'bengaluru', bombay: 'mumbai', cochin: 'kochi', tn: 'tamilnadu', mh: 'maharashtra', ka: 'karnataka' };
const place = (s?: string) => { const p = plain(s); return PLACE[p] ?? p; };

/** 1 when the same, 0.5 when one holds the other (e.g. "Red Hat" vs "Red Hat India Pvt. Ltd."), else 0 */
function textScore(want: string, got: string): number {
  if (!want) return 0;
  if (want === got) return 1;
  if (got && (want.includes(got) || got.includes(want)) && Math.min(want.length, got.length) >= 3) return 0.5;
  return 0;
}
/** share of the expected items that were found */
function setScore(want: string[], got: string[]): number {
  const w = [...new Set(want.filter(Boolean))];
  if (!w.length) return 0;
  const g = new Set(got.filter(Boolean));
  return w.filter((x) => g.has(x)).length / w.length;
}

export function scoreContact(t: TruthContact, f: Partial<Lead>): FieldScores {
  const s: FieldScores = {};
  const wantName = plain([t.first_name, t.last_name].filter(Boolean).join(' '));
  if (wantName) s.name = textScore(wantName, plain(f.fullName || [f.firstName, f.lastName].filter(Boolean).join(' ')));
  if (t.job_title) s.job_title = textScore(plain(t.job_title), plain(f.title));
  if (t.company) s.company = textScore(plain(t.company), plain(f.company));
  if (t.emails?.length) s.emails = setScore(t.emails.map((e) => e.toLowerCase()), (f.emails ?? []).map((e) => e.value.toLowerCase()));
  if (t.phones?.length) s.phones = setScore(t.phones.map(digits), (f.phones ?? []).map((p) => digits(p.e164 || p.display)));
  if (t.website) s.website = textScore(site(t.website), site(f.websites?.[0]));
  if (t.city) s.city = textScore(place(t.city), place(f.address?.city));
  if (t.state) s.state = textScore(place(t.state), place(f.address?.state));
  if (t.country) s.country = textScore(place(t.country), place(f.address?.country));
  return s;
}

const total = (s: FieldScores) => Object.values(s).reduce((a, b) => a + (b ?? 0), 0);

/** scores against every person on the card and keeps the best match */
export function scoreCard(truth: TruthContact[], f: Partial<Lead>): FieldScores {
  let best: FieldScores = {};
  let bestSum = -1;
  for (const t of truth) { const s = scoreContact(t, f); const n = total(s); if (n > bestSum) { best = s; bestSum = n; } }
  return best;
}

/**
 * v0.24: several leads from one photo: each person in the answer key is scored against the lead that fits them best,
 * and the field scores are averaged over the people. Whether the number of leads is right is scored apart.
 */
export function scoreCardMulti(truth: TruthContact[], leads: Partial<Lead>[]): FieldScores {
  if (!leads.length) return scoreCard(truth, {});
  const per = truth.map((t) => leads.map((f) => scoreContact(t, f)).sort((a, b) => total(b) - total(a))[0]);
  const out: FieldScores = {};
  for (const k of BENCH_FIELDS) {
    const vals = per.map((s) => s[k]).filter((v): v is number => v !== undefined);
    if (vals.length) out[k] = vals.reduce((a, b) => a + b, 0) / vals.length;
  }
  return out;
}

/** percentage per field and overall, over all cards */
export function summarize(all: FieldScores[]): { overall: number; byField: Record<string, { pct: number; n: number }> } {
  const byField: Record<string, { pct: number; n: number }> = {};
  let sum = 0, n = 0;
  for (const k of BENCH_FIELDS) {
    const vals = all.map((s) => s[k]).filter((v): v is number => v !== undefined);
    if (!vals.length) continue;
    const t = vals.reduce((a, b) => a + b, 0);
    byField[k] = { pct: Math.round((t / vals.length) * 100), n: vals.length };
    sum += t; n += vals.length;
  }
  return { overall: n ? Math.round((sum / n) * 100) : 0, byField };
}
