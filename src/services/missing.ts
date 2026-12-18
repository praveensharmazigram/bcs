// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { Lead, CustomFieldDef, Settings } from '../db/types';
import { companyFromDomain, domainOf } from './normalize';

export const FIELD_LABELS: Record<string, string> = {
  // v0.15a: title: 'Title' (shown as Title / Designation from v0.15)
  fullName: 'Name', company: 'Company', contact: 'Email or phone', title: 'Title / Designation', emails: 'Email', phones: 'Phone',
  websites: 'Website', leadQuality: 'Lead quality', opportunityType: 'Opportunity type', status: 'Status',
  source: 'Source', eventName: 'Event', city: 'City', country: 'Country'
};

function isEmpty(l: Lead, key: string): boolean {
  switch (key) {
    case 'contact': return !l.emails.length && !l.phones.length;
    case 'emails': return !l.emails.length;
    case 'phones': return !l.phones.length;
    case 'websites': return !l.websites.length;
    case 'city': case 'country': return !l.address?.[key];
    default:
      if (key.startsWith('cf.')) {
        const v = l.customFields[key.slice(3)];
        return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
      }
      return !(l as unknown as Record<string, unknown>)[key];
  }
}

export function missingFields(l: Lead, s: Settings, defs: CustomFieldDef[]): string[] {
  const req = [...s.requiredFields, ...defs.filter((d) => d.required).map((d) => 'cf.' + d.key)];
  return [...new Set(req)].filter((k) => isEmpty(l, k));
}

/** Up to 3 tap-to-fill suggestions for a missing field. */
export function suggestionsFor(field: string, l: Lead, s: Settings, recent: Record<string, string[]> = {}): string[] {
  const out: string[] = [];
  const push = (v?: string | null) => { if (v && !out.includes(v) && out.length < 3) out.push(v); };
  if (field === 'company') {
    for (const e of l.emails) push(companyFromDomain(domainOf(e.value)));
    for (const w of l.websites) push(companyFromDomain(domainOf(w)));
  }
  if (field === 'websites') {
    for (const e of l.emails) { const d = domainOf(e.value); if (companyFromDomain(d)) push('https://' + d); }
  }
  if (field === 'eventName') push(s.currentEvent);
  if (field === 'country') push(s.defaultCountry);
  for (const v of recent[field] ?? []) push(v);
  return out;
}
