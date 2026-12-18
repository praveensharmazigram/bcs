// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { Lead } from '../db/types';
import { jaroWinkler } from '../utils/jaroWinkler';
import { db, LeadDB } from '../db/schema';

export interface DupMatch { lead: Lead; type: 'exact' | 'strong' | 'weak'; score: number; reason: string }

/** Score one candidate against one existing lead. Pure function (unit-tested). */
export function scorePair(a: Lead, b: Lead): DupMatch | null {
  const sharedEmail = a.emailKeys.find((e) => b.emailKeys.includes(e));
  if (sharedEmail) return { lead: b, type: 'exact', score: 1, reason: `Same email ${sharedEmail}` };
  const sharedPhone = a.phoneKeys.find((p) => b.phoneKeys.includes(p));
  if (sharedPhone) return { lead: b, type: 'exact', score: 1, reason: `Same phone ${sharedPhone}` };

  const nameSim = a.nameKey && b.nameKey ? jaroWinkler(a.nameKey, b.nameKey) : 0;
  const sameCompany = !!a.companyKey && !!b.companyKey && jaroWinkler(a.companyKey, b.companyKey) >= 0.93;
  const sameDomain = !!a.domainKey && a.domainKey === b.domainKey;
  if (nameSim >= 0.92 && (sameCompany || sameDomain)) {
    return { lead: b, type: 'strong', score: nameSim, reason: `Similar name + same ${sameDomain ? 'website' : 'company'}` };
  }
  if (nameSim >= 0.95) return { lead: b, type: 'weak', score: nameSim, reason: 'Similar name' };
  return null;
}

/** Find duplicates of a candidate lead among saved leads (uses indexes first, then a fuzzy pass). */
export async function findDuplicates(c: Lead, d: LeadDB = db): Promise<DupMatch[]> {
  const ids = new Set<string>();
  const pool: Lead[] = [];
  const add = (ls: Lead[]) => ls.forEach((l) => { if (!ids.has(l.id) && l.id !== c.id && !l.deleted && !l.duplicateOf) { ids.add(l.id); pool.push(l); } });
  if (c.emailKeys.length) add(await d.leads.where('emailKeys').anyOf(c.emailKeys).toArray());
  if (c.phoneKeys.length) add(await d.leads.where('phoneKeys').anyOf(c.phoneKeys).toArray());
  if (c.domainKey) add(await d.leads.where('domainKey').equals(c.domainKey).toArray());
  if (c.companyKey) add(await d.leads.where('companyKey').equals(c.companyKey).toArray());
  if (c.nameKey) {
    // fuzzy name pass: same first letter keeps it cheap for thousands of leads
    add(await d.leads.where('nameKey').startsWith(c.nameKey.charAt(0)).toArray());
  }
  const out: DupMatch[] = [];
  for (const l of pool) {
    const m = scorePair(c, l);
    if (m) out.push(m);
  }
  const rank = { exact: 0, strong: 1, weak: 2 };
  return out.sort((x, y) => rank[x.type] - rank[y.type] || y.score - x.score);
}

/**
 * v0.7: every suspected duplicate pair among many leads. Only leads that share an email, a phone or the first
 * letter of the name are compared (the same narrowing findDuplicates uses), so thousands of leads stay fast.
 */
export function findAllPairs(leads: Lead[]): { a: Lead; m: DupMatch }[] {
  const buckets = new Map<string, number[]>();
  const put = (k: string, i: number) => { const b = buckets.get(k); if (b) b.push(i); else buckets.set(k, [i]); };
  leads.forEach((l, i) => {
    for (const e of l.emailKeys) put('e:' + e, i);
    for (const p of l.phoneKeys) put('p:' + p, i);
    if (l.nameKey) put('n:' + l.nameKey.charAt(0), i);
  });
  const seen = new Set<number>();
  const out: { a: Lead; m: DupMatch }[] = [];
  const n = leads.length;
  for (const idx of buckets.values()) {
    for (let x = 0; x < idx.length; x++) {
      for (let y = x + 1; y < idx.length; y++) {
        const i = Math.min(idx[x], idx[y]), j = Math.max(idx[x], idx[y]);
        if (i === j) continue;
        const key = i * n + j;
        if (seen.has(key)) continue;
        seen.add(key);
        const m = scorePair(leads[i], leads[j]);
        if (m) out.push({ a: leads[i], m });
      }
    }
  }
  return out;
}
