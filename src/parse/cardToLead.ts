// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { ParsedCard } from './types';
import type { Lead, FieldSource } from '../db/types';
import { normalizePhone, splitName, normalizeCompany, smartCase } from '../services/normalize';

/** Map a parsed card onto lead fields (only fields that were found) with source + confidence. */
export function cardToLead(p: ParsedCard, defaultCountry: string, from: FieldSource = 'ocr'): Partial<Lead> {
  const lead: Partial<Lead> = { fieldSources: {} };
  const src = (k: string, c?: number) => { lead.fieldSources![k] = { from, confidence: c }; };
  if (p.fullName) { Object.assign(lead, splitName(p.fullName)); src('fullName', p.confidence.fullName); }
  if (p.title) { lead.title = smartCase(p.title); src('title', p.confidence.title); }
  if (p.department) lead.department = p.department;
  if (p.company) { lead.company = normalizeCompany(smartCase(p.company)); src('company', p.confidence.company); }
  if (p.emails.length) { lead.emails = p.emails.map((value, i) => ({ value, primary: i === 0 })); src('emails', p.confidence.emails); }
  const phones = p.phones
    .map((ph) => { const n = normalizePhone(ph.raw, defaultCountry); if (!n) return null; if (ph.label === 'fax' || ph.label === 'work') n.type = ph.label; if (ph.label === 'mobile') n.type = 'mobile'; return n; })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .filter((x, i, a) => a.findIndex((y) => y.e164 === x.e164) === i);
  if (phones.length) { lead.phones = phones.map((ph, i) => ({ ...ph, primary: i === 0 })); src('phones', p.confidence.phones); }
  if (p.websites.length) { lead.websites = p.websites; src('websites', p.confidence.websites); }
  if (p.linkedin) lead.linkedin = p.linkedin;
  if (p.addressLine || p.city || p.country) {
    lead.address = { line1: p.addressLine, city: p.city, state: p.state, postalCode: p.postalCode, country: p.country };
    src('address', p.confidence.address);
  }
  return lead;
}
