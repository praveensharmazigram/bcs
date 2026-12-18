// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max';
import type { PhoneVal, Lead } from '../db/types';

// ---------- Email ----------
export function normalizeEmail(raw: string): string | null {
  let s = (raw || '').trim().toLowerCase();
  s = s
    .replace(/\s*[([]\s*at\s*[)\]]\s*/g, '@')
    .replace(/\s*[([]\s*dot\s*[)\]]\s*/g, '.')
    .replace(/\s+/g, '')
    .replace(/,(com|in|net|org|co|io)\b/g, '.$1')
    .replace(/^mailto:/, '')
    .replace(/[;,.]+$/, '');
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s) ? s : null;
}

export function splitEmails(raw: string): string[] {
  const out: string[] = [];
  for (const part of (raw || '').split(/[\s;|/]+|,(?!\s*(com|in|net|org)\b)/i)) {
    if (!part) continue;
    const e = normalizeEmail(part);
    if (e && !out.includes(e)) out.push(e);
  }
  return out;
}

// ---------- Phone ----------
/** Fix common scan slips inside digit runs: O->0, l/I->1, S->5, B->8. */
export function fixDigitSlips(raw: string): string {
  // v0.1 (replaced in v0.2: the run could start on letters such as the "l" in "Tel" and turn it into "1"):
  // return (raw || '').replace(/[0-9OoIlSB()+\-.\s]{6,}/g, (run) =>
  // v0.2: a run must start with a digit, "+" or "(" followed by a digit, and end on a digit or a look-alike letter.
  return (raw || '').replace(/(?:\+|\(?)\d[0-9OoIlSB()\-.\s]{4,}[\dOoIl]/g, (run) =>
    run.replace(/[Oo]/g, '0').replace(/[Il]/g, '1').replace(/S/g, '5').replace(/B/g, '8')
  );
}

export function normalizePhone(raw: string, defaultCountry?: string): PhoneVal | null {
  if (!raw) return null;
  let s = fixDigitSlips(raw).trim();
  let ext: string | undefined;
  const em = /(?:ext\.?|x|extn\.?)\s*(\d{1,6})\s*$/i.exec(s);
  if (em) { ext = em[1]; s = s.slice(0, em.index); }
  s = s.replace(/^00/, '+');
  const country = (defaultCountry || '').toUpperCase() as CountryCode;
  const p = parsePhoneNumberFromString(s, country || undefined);
  if (!p || !p.isPossible()) {
    const digits = s.replace(/\D/g, '');
    if (digits.length < 7) return null;
    return { e164: (s.trim().startsWith('+') ? '+' : '') + digits, display: s.trim(), type: 'other', ext };
  }
  const t = p.getType();
  const type: PhoneVal['type'] = t === 'MOBILE' ? 'mobile' : t === 'FIXED_LINE' ? 'work' : t === 'FIXED_LINE_OR_MOBILE' ? 'mobile' : 'other';
  return { e164: p.number, display: p.formatInternational(), type, ext };
}

// ---------- Website ----------
export function normalizeWebsite(raw: string): string | null {
  let s = (raw || '').trim().toLowerCase().replace(/\s+/g, '').replace(/,(com|in|net|org|co|io)\b/g, '.$1');
  if (!s) return null;
  if (!/^https?:\/\//.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (!/\.[a-z]{2,}$/.test(u.hostname)) return null;
    const path = u.pathname.replace(/\/+$/, '');
    return `https://${u.hostname}${path}${u.search}`;
  } catch {
    return null;
  }
}

export function domainOf(urlOrEmail: string): string {
  const s = urlOrEmail.includes('@') ? urlOrEmail.split('@')[1] : urlOrEmail.replace(/^https?:\/\//, '').split('/')[0];
  return (s || '').toLowerCase().replace(/^www\./, '');
}

// Personal mail providers: a domain from these never suggests a company.
export const PUBLIC_MAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'ymail.com', 'outlook.com', 'hotmail.com', 'live.com',
  'msn.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'rediffmail.com', 'zoho.com',
  'zohomail.com', 'gmx.com', 'mail.com', 'yandex.com'
]);

export function companyFromDomain(domain: string): string | null {
  if (!domain || PUBLIC_MAIL_DOMAINS.has(domain)) return null;
  const parts = domain.split('.');
  // take the label before the public suffix (handles co.in / co.uk style)
  const sld = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts[parts.length - 3] : parts[parts.length - 2];
  if (!sld) return null;
  return sld.split(/[-_]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// ---------- Names ----------
const HONORIFICS = /^(mr|mrs|ms|miss|dr|prof|er|ca|adv|sh|shri|smt)\.?$/i;

const KEEP_UPPER = new Set(['CEO', 'CTO', 'CFO', 'COO', 'CMO', 'CIO', 'CISO', 'VP', 'SVP', 'EVP', 'AVP', 'MD', 'GM', 'AGM', 'DGM', 'HR', 'IT', 'QA', 'LLP', 'LLC', 'PLC', 'USA', 'UK', 'UAE', 'AI', 'BD', 'R&D', 'PR', 'B2B', 'B2C', 'SaaS', 'ERP', 'CRM']);

/** Case for text that may arrive ALL CAPS from a card: proper-case it but keep known acronyms. */
export function smartCase(s: string): string {
  if (!s || s !== s.toUpperCase() || !/[A-Z]{3,}/.test(s)) return s.trim();
  return properCase(s, false).split(' ').map((w) => (KEEP_UPPER.has(w.toUpperCase().replace(/[.,]/g, '')) ? w.toUpperCase() : w)).join(' ');
}

/** Proper case. keepAcronyms keeps short all-caps words (CEO, IT, HR) — on for titles/companies, off for names. */
export function properCase(s: string, keepAcronyms = true): string {
  return (s || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (keepAcronyms && w.length <= 4 && w === w.toUpperCase() && /[A-Z]{2,}/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

export function splitName(full: string): { prefix?: string; firstName?: string; lastName?: string; fullName?: string } {
  const words = (full || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (!words.length) return {};
  let prefix: string | undefined;
  if (HONORIFICS.test(words[0]) && words.length > 1) prefix = properCase(words.shift()!.replace(/\.$/, ''), false);
  const fullName = properCase(words.join(' '), false);
  const parts = fullName.split(' ');
  return { prefix, fullName, firstName: parts[0], lastName: parts.length > 1 ? parts.slice(1).join(' ') : undefined };
}

export function normalizeCompany(s: string): string {
  return (s || '').trim().replace(/\s+/g, ' ');
}

/** Matching key: lowercase, no punctuation, no legal suffixes. */
export function companyKey(s?: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(pvt|private|ltd|limited|llc|inc|corp|corporation|co|company|llp|plc|gmbh|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function nameKey(s?: string): string {
  return (s || '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
}

/** Recompute duplicate / search keys for a lead. */
export function computeKeys(l: Lead): Lead {
  // v0.6: const emailKeys = l.emails.map((e) => e.value).filter(Boolean);
  // v0.6: const phoneKeys = l.phones.map((p) => p.e164.replace(/[^\d+]/g, '')).filter((p) => p.replace(/\D/g, '').length >= 7);
  // v0.7: each key once (a lead with the same email twice must not look like its own duplicate)
  const emailKeys = [...new Set(l.emails.map((e) => e.value.toLowerCase()).filter(Boolean))];
  const phoneKeys = [...new Set(l.phones.map((p) => p.e164.replace(/[^\d+]/g, '')).filter((p) => p.replace(/\D/g, '').length >= 7))];
  const domains = [...l.websites.map(domainOf), ...emailKeys.map(domainOf)].filter((d) => d && !PUBLIC_MAIL_DOMAINS.has(d));
  return {
    ...l,
    emailKeys,
    phoneKeys,
    domainKey: domains[0],
    nameKey: nameKey(l.fullName || [l.firstName, l.lastName].filter(Boolean).join(' ')),
    companyKey: companyKey(l.company)
  };
}
