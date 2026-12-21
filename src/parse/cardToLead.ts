// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { ParsedCard } from './types';
import type { Lead, FieldSource } from '../db/types';
import { normalizePhone, splitName, normalizeCompany, smartCase } from '../services/normalize';
// v0.15: import { countryIso, tidyAddress } from '../services/geo';
import { countryIso, tidyAddress, countryDisplay } from '../services/geo'; // v0.21
import { parsePhoneNumberFromString } from 'libphonenumber-js/max'; // v0.21

/** Map a parsed card onto lead fields (only fields that were found) with source + confidence. */
export function cardToLead(p: ParsedCard, defaultCountry: string, from: FieldSource = 'ocr'): Partial<Lead> {
  const lead: Partial<Lead> = { fieldSources: {} };
  const src = (k: string, c?: number) => { lead.fieldSources![k] = { from, confidence: c }; };
  if (p.fullName) { Object.assign(lead, splitName(p.fullName)); src('fullName', p.confidence.fullName); }
  if (p.title) { lead.title = smartCase(p.title); src('title', p.confidence.title); }
  if (p.department) lead.department = p.department;
  if (p.company) { lead.company = normalizeCompany(smartCase(p.company)); src('company', p.confidence.company); }
  if (p.emails.length) { lead.emails = p.emails.map((value, i) => ({ value, primary: i === 0 })); src('emails', p.confidence.emails); }
  // v0.15: Card Scanner rules: the country printed on the card decides the dialling code; Settings only when the card has none.
  // Every code added, or not added, is written into the checks so nothing changes silently.
  const checks: string[] = [];
  const cardIso = countryIso(p.country);
  const phoneCountry = cardIso || defaultCountry;
  const added: string[] = [], blocked: string[] = [];
  // v0.14: const phones = p.phones
  // v0.14:   .map((ph) => { const n = normalizePhone(ph.raw, defaultCountry); if (!n) return null; if (ph.label === 'fax' || ph.label === 'work') n.type = ph.label; if (ph.label === 'mobile') n.type = 'mobile'; return n; })
  const phones = p.phones
    .map((ph) => {
      const n = normalizePhone(ph.raw, phoneCountry);
      if (!n) return null;
      if (ph.label === 'fax' || ph.label === 'work') n.type = ph.label; if (ph.label === 'mobile') n.type = 'mobile';
      const hadCode = /^\s*(\+|00)/.test(ph.raw.replace(/^[^\d+]*/, ''));
      if (!hadCode) (n.e164.startsWith('+') && n.display.startsWith('+') ? added : blocked).push(n.display);
      return n;
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .filter((x, i, a) => a.findIndex((y) => y.e164 === x.e164) === i);
  if (phones.length < p.phones.length && phones.length) checks.push('the same phone number was written twice in different ways - kept once');
  if (added.length) checks.push(`country code added to ${added.join(', ')} from ${cardIso ? 'the card country' : 'the Settings country'}`);
  if (blocked.length) checks.push(`country code not added to ${blocked.join(', ')}: not a normal length for that country`);
  if (phones.length) { lead.phones = phones.map((ph, i) => ({ ...ph, primary: i === 0 })); src('phones', p.confidence.phones); }
  if (p.websites.length) { lead.websites = p.websites; src('websites', p.confidence.websites); }
  if (p.linkedin) lead.linkedin = p.linkedin;
  if (p.addressLine || p.city || p.country) {
    // v0.14: lead.address = { line1: p.addressLine, city: p.city, state: p.state, postalCode: p.postalCode, country: p.country };
    // v0.15: state and country checked against the reference list (Card Scanner rules)
    const t = tidyAddress({ line1: p.addressLine, city: p.city, state: p.state, postalCode: p.postalCode, country: p.country });
    lead.address = t.address;
    checks.push(...t.notes);
    src('address', p.confidence.address);
  }
  // v0.21: still no country: the country of a phone number printed with its code (+65 -> Singapore), marked for checking
  if (!lead.address?.country) {
    const raw = p.phones.find((ph) => /^\s*(\+|00)/.test(ph.raw.replace(/^[^\d+]*/, '')))?.raw;
    const iso = raw ? parsePhoneNumberFromString(raw.replace(/^[^\d+]*/, '').replace(/^00/, '+'))?.country : undefined;
    const name = iso ? countryDisplay(iso) : '';
    if (name) {
      lead.address = { ...lead.address, country: name };
      checks.push(`country '${name}' worked out from the phone code - please check it`);
    }
  }
  if (checks.length) lead.checks = checks;
  return lead;
}
