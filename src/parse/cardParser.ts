// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { OcrLine, ParsedCard, ParsedPhone } from './types';
import { TITLE_WORDS, COMPANY_WORDS, ADDRESS_WORDS, DEPARTMENT_WORDS, PHONE_LABELS } from './dictionaries';
// v0.14: import { normalizeEmail, normalizeWebsite, fixDigitSlips, domainOf, PUBLIC_MAIL_DOMAINS } from '../services/normalize';
import { normalizeEmail, normalizeWebsite, fixDigitSlips, domainOf, PUBLIC_MAIL_DOMAINS, companyFromDomain } from '../services/normalize';
import { cityInText } from '../data/cities'; // v0.21

// v0.17: words that show a line is a label or a slogan, never a person's name ("Contact our team", "Visit us at")
const NOT_NAME = new Set(['contact', 'visit', 'us', 'our', 'team', 'www', 'org', 'badge', 'delegate', 'visitor', 'speaker', 'exhibitor',
  'partner', 'system', 'systems', 'mobile', 'email', 'location', 'official', 'add', 'call', 'scan', 'follow', 'welcome', 'thank', 'thanks',
  'simplifying', 'digital', 'powered', 'by', 'the', 'and', 'for', 'with', 'your', 'live', 'more', 'less', 'bank', 'fest', 'expo', 'summit']);
// v0.17: shared mailbox names, so "info@" or "sales@" never becomes a person's name
const GENERIC_MAIL = new Set(['info', 'sales', 'contact', 'contactus', 'hello', 'admin', 'office', 'support', 'enquiry', 'enquiries', 'mail',
  'team', 'hr', 'careers', 'cto', 'ceo', 'founders', 'founder', 'marketing', 'accounts', 'service', 'care', 'help', 'business']);

const EMAIL_RE = /[A-Za-z0-9._%+-]+\s?(?:@|\(at\)|\[at\])\s?[A-Za-z0-9-]+(?:\s?\.\s?[A-Za-z0-9-]+)*\s?[.,]\s?[A-Za-z]{2,}/gi;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/(?:in|company|pub)\/[A-Za-z0-9_%-]+\/?/gi;
const TLDS = 'com|in|net|org|io|co|ai|biz|info|us|uk|ae|sg|de|au|ca|tech|app|dev|me|xyz|online|store|global|asia|eu|fr|jp|nz|za|my|ph|id|lk|bd|np|pk|qa|sa|om|kw|bh|gov|edu|ac|res|firm|ind|world|agency|solutions|consulting|digital|cloud|live|site';
const WEB_RE = new RegExp(`(?:https?:\\/\\/)?(?:www\\s?\\.\\s?)?[a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.(?:${TLDS})(?:\\.[a-z]{2})?(?:\\/[^\\s,;|]*)?(?![a-z0-9@])`, 'gi');
const PHONE_RE = /(?:\+|00)?\(?\d[\d\s().-]{5,}\d(?:\s*(?:ext\.?|x|extn\.?)\s*\d{1,6})?/gi;
const POSTAL_RES = [/\b\d{3}\s?\d{3}\b/, /\b\d{5}(?:-\d{4})?\b/, /\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b/];
const COUNTRIES = ['India', 'United States', 'USA', 'U.S.A', 'United Kingdom', 'UK', 'UAE', 'United Arab Emirates', 'Singapore', 'Germany', 'Australia', 'Canada', 'France', 'Japan', 'Netherlands', 'Switzerland', 'Saudi Arabia', 'Qatar', 'Oman', 'Kuwait', 'Bahrain', 'Malaysia', 'Sri Lanka', 'Bangladesh', 'Nepal', 'South Africa', 'New Zealand', 'Ireland', 'Hong Kong', 'China', 'Indonesia', 'Philippines', 'Thailand', 'Vietnam'];

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9&.\- ]/g, ' ').split(/\s+/).filter(Boolean);
const letters = (s: string) => (s.match(/[A-Za-z]/g) || []).length;
const digits = (s: string) => (s.match(/\d/g) || []).length;
// v0.14: const hasWord = (s: string, dict: string[]) => {
// v0.14:   const w = words(s);
// v0.14:   return w.filter((x) => dict.includes(x) || dict.includes(x.replace(/\.$/, ''))).length + dict.filter((d) => d.includes(' ') && s.toLowerCase().includes(d)).length;
// v0.14: };
// v0.21: words joined by '-' or '&' count too ("Vice President-IT", "Head-Operations", "CPO&CO-FOUNDER")
const inDict = (x: string, dict: string[]) => dict.includes(x) || dict.includes(x.replace(/\.$/, ''));
const hasWord = (s: string, dict: string[]) => {
  const w = words(s);
  return w.filter((x) => inDict(x, dict) || (/[-&]/.test(x) && x.split(/[-&]+/).some((p) => p && inDict(p, dict)))).length
    + dict.filter((d) => d.includes(' ') && s.toLowerCase().includes(d)).length;
};

/** v0.21: edit distance, for logo text the reader got slightly wrong ("AVDILE" for andile.in) */
function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return row[b.length];
}
/** v0.21: close to the domain name, allowing a reading slip or two */
const nearName = (x: string, sld: string) => {
  if (x.length < 4 || sld.length < 4 || x === sld) return false;
  const d = editDistance(x, sld);
  return d <= (Math.min(x.length, sld.length) >= 5 ? 2 : 1) && d / Math.max(x.length, sld.length) <= 0.35;
};
const SMALL = new Set(['of', 'the', 'and', '&', 'for']);

/** v0.21: one long glued word ("MotilalOswalFinancialservices") split back into words */
function unglue(s: string): string {
  if (/\s/.test(s.trim()) || s.length < 14 || (s.match(/[a-z][A-Z]/g) ?? []).length < 2) return s;
  return s.replace(/([a-z])([A-Z])/g, '$1 $2').split(' ').map((w) => {
    const lw = w.toLowerCase();
    const end = COMPANY_WORDS.find((c) => c.length >= 5 && lw.endsWith(c) && lw.length - c.length >= 4);
    return end ? w.slice(0, w.length - end.length) + ' ' + w.slice(w.length - end.length) : w;
  }).join(' ');
}

function labelFor(prefix: string): ParsedPhone['label'] {
  const tail = prefix.slice(-14);
  for (const [re, label] of PHONE_LABELS) if (re.test(tail)) return label;
  return undefined;
}

function cleanRest(s: string): string {
  return s
    .replace(/\b(e-?mail|email|e|w|web|website|url|tel|ph|phone|mob|mobile|m|t|f|fax|cell|o|off|office|d|direct)\b\s*[:.]/gi, ' ')
    .replace(/[|•·◆●▪■►]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,:;\-–/]+|[\s,:;\-–/]+$/g, '')
    .trim();
}

interface Cand { i: number; text: string; h: number; y: number }

/** Rule-based business card parser: patterns + dictionaries + layout (line height, order). */
export function parseCard(input: OcrLine[]): ParsedCard {
  const lines = [...input].filter((l) => l.text.trim()).sort((a, b) => (Math.abs(a.y - b.y) < Math.min(a.h, b.h) * 0.5 ? a.x - b.x : a.y - b.y));
  const out: ParsedCard = { emails: [], phones: [], websites: [], confidence: {}, unused: [], rawText: lines.map((l) => l.text).join('\n') };
  const rest: string[] = [];

  for (const l of lines) {
    let t = l.text;
    // LinkedIn
    t = t.replace(LINKEDIN_RE, (m) => { if (!out.linkedin) out.linkedin = normalizeWebsite(m) ?? m; return ' '; });
    // Emails
    t = t.replace(EMAIL_RE, (m) => { const e = normalizeEmail(m); if (e && !out.emails.includes(e)) out.emails.push(e); return e ? ' ' : m; });
    // Websites (skip things that are part of an email already removed)
    t = t.replace(WEB_RE, (m) => {
      if (/^\d/.test(m) || /\.\d/.test(m.replace(/^www\./i, ''))) return m;
      const w = normalizeWebsite(m.replace(/\s/g, ''));
      if (!w) return m;
      if (!/^(https?:\/\/|www)/i.test(m) && m.split('.').length < 2) return m;
      if (!out.websites.includes(w)) out.websites.push(w);
      return ' ';
    });
    // Phones
    const fixed = fixDigitSlips(t);
    let consumed = '';
    let last = 0;
    for (const m of fixed.matchAll(PHONE_RE)) {
      const raw = m[0].trim();
      const d = digits(raw);
      const plus = /^(\+|00)/.test(raw);
      const prefix = fixed.slice(0, m.index);
      const label = labelFor(prefix.slice(last));
      const isPostal = !plus && !label && d <= 6;
      if (d < 7 || d > 16 || isPostal) continue;
      if (!plus && !label && d < 8 && /[a-z]{3,}/i.test(prefix)) continue; // likely a house/plot number
      out.phones.push({ raw, label });
      consumed += fixed.slice(last, m.index);
      last = (m.index ?? 0) + m[0].length;
    }
    if (last) t = consumed + ' ' + fixed.slice(last);
    // v0.14: const r = cleanRest(t);
    const r = unglue(cleanRest(t)); // v0.21
    if (letters(r) >= 2) rest.push(r);
  }

  // v0.30: an email whose @ was not read ("ravi.kumaracme.com", common on soft photos) was taken as a website.
  // When it ends with the card's own domain (from another web address or email) it is the email: ravi.kumar@acme.com
  const ownDomains = [...out.websites.map(domainOf), ...out.emails.map(domainOf)].filter((d) => d && !PUBLIC_MAIL_DOMAINS.has(d));
  for (const w of [...out.websites]) {
    const host = domainOf(w);
    const d = ownDomains.find((k) => k !== host && host.endsWith(k) && host.length - k.length >= 2);
    if (!d) continue;
    const local = host.slice(0, host.length - d.length);
    // only a name glued straight onto the domain: a dot before it (careers.acme.com) is a real sub-site
    if (!/^[a-z][a-z0-9._-]{1,40}[a-z0-9]$/.test(local)) continue;
    const e = `${local}@${d}`;
    if (!out.emails.includes(e)) out.emails.push(e);
    out.websites = out.websites.filter((x) => x !== w);
  }

  // ---- classify remaining lines ----
  const byText = new Map<string, OcrLine>();
  lines.forEach((l) => byText.set(cleanRest(l.text), l));
  // v0.14: const cands: Cand[] = rest.map((text, i) => { const src = [...byText.entries()].find(([k]) => k.includes(text) || text.includes(k))?.[1]; return { i, text, h: src?.h ?? 0, y: src?.y ?? i }; });
  // v0.21: byText keys are unglued the same way, so a split glued line still finds its height
  lines.forEach((l) => { const k = unglue(cleanRest(l.text)); if (!byText.has(k)) byText.set(k, l); });
  const cands: Cand[] = rest.map((text, i) => { const src = [...byText.entries()].find(([k]) => k.includes(text) || text.includes(k))?.[1]; return { i, text, h: src?.h ?? 0, y: src?.y ?? i }; });
  // v0.21: "YES BANK Limited, House, 3rd Floor, ..." - the company name at the front of an address line is its own line
  for (const c of [...cands]) {
    const k = c.text.indexOf(',');
    if (k < 3) continue;
    const head = c.text.slice(0, k).trim(), tail = c.text.slice(k + 1).trim();
    if (!digits(head) && hasWord(head, COMPANY_WORDS) && digits(tail) && hasWord(head, ADDRESS_WORDS) === 0) {
      c.text = tail;
      cands.push({ i: cands.length, text: head, h: c.h, y: c.y - 0.01 });
    }
  }
  const hs = cands.map((c) => c.h).filter(Boolean).sort((a, b) => a - b);
  const medH = hs.length ? hs[Math.floor(hs.length / 2)] : 1;
  const used = new Set<number>();

  const domain = [...out.websites.map(domainOf), ...out.emails.map(domainOf)].find((d) => d && !PUBLIC_MAIL_DOMAINS.has(d));
  // v0.14: const sld = domain ? domain.split('.')[0].replace(/[^a-z0-9]/g, '') : '';
  let sld = domain ? domain.split('.')[0].replace(/[^a-z0-9]/g, '') : ''; // v0.21: cleared on event badges
  // v0.14: const localTokens = (out.emails[0]?.split('@')[0] ?? '').split(/[._-]+/).filter((x) => x.length > 1 && !/\d/.test(x));
  // v0.17: the first personal mailbox (not info@, sales@ ...) gives name hints
  const personal = out.emails.map((e) => e.split('@')[0]).find((l) => !GENERIC_MAIL.has(l.toLowerCase())) ?? '';
  const localTokens = personal.split(/[._-]+/).filter((x) => x.length > 1 && !/\d/.test(x)).map((x) => x.toLowerCase());

  // v0.14: const addrScore = (s: string) =>
  // v0.14:   (POSTAL_RES.some((re) => re.test(s)) ? 2 : 0) + Math.min(2, hasWord(s, ADDRESS_WORDS)) + ...
  // v0.17: a line with company or job words and no numbers ("DBS Bank India Limited", "Risk Management Group, India")
  // is not an address just because it says "India"
  const addrScore = (s: string) =>
    (POSTAL_RES.some((re) => re.test(s)) ? 2 : 0) + Math.min(2, hasWord(s, ADDRESS_WORDS)) + (digits(s) && s.split(',').length >= 3 ? 1 : 0) + (COUNTRIES.some((c) => new RegExp(`\\b${c.replace('.', '\\.')}\\b`, 'i').test(s)) ? 1 : 0)
    - (!digits(s) && (hasWord(s, COMPANY_WORDS) || hasWord(s, TITLE_WORDS)) ? 2 : 0)
    + (s.includes(',') && cityInText(s) ? 1 : 0) // v0.21: "Thapathali, Kathmandu, Nepal" has no postcode but names a known city
    - (!digits(s) && !s.includes(',') ? 1 : 0); // v0.21: one plain line with no numbers or commas ("STATE BANKOF INDIA") is rarely an address
  const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

  // address lines
  const addr: Cand[] = [];
  // v0.14: for (const c of cands) if (addrScore(c.text) >= 2 && letters(c.text) > 2) { addr.push(c); used.add(c.i); }
  // v0.21: a line whose initials are the domain ("STATE BANKOF INDIA" for sbi.co.in) is the company, not an address
  const initials = (t: string) => words(t).filter((w) => !SMALL.has(w)).map((w) => w[0]).join('');
  for (const c of cands) if (addrScore(c.text) >= 2 && letters(c.text) > 2 && !(sld.length >= 2 && !digits(c.text) && initials(c.text) === sld)) { addr.push(c); used.add(c.i); }
  // v0.21: a line naming a known city ("Indiranagar, Bengaluru", "Kadubeesanahalli Bengaluru") belongs to the address, not the name
  for (const c of cands) if (!used.has(c.i) && cityInText(c.text) && !hasWord(c.text, COMPANY_WORDS) && !hasWord(c.text, TITLE_WORDS)) { addr.push(c); used.add(c.i); }
  // v0.21: an event badge (Delegate, Visitor ...): its website is the event's, so it says nothing about the person's company
  const badge = cands.some((c) => /^(delegate|visitor|speaker|exhibitor|badge\b.*|media|vip)$/i.test(c.text.trim()));
  if (badge) sld = '';
  if (badge) out.badge = true; // v0.25: shown as the Source Type

  // company
  // v0.21: fix = the word that is the domain name with a reading slip ("Induslnd" -> "Indusind"), put right when chosen
  let best: { c: Cand; s: number; fix?: [string, string] } | null = null;
  for (const c of cands) {
    if (used.has(c.i)) continue;
    let s = hasWord(c.text, COMPANY_WORDS) * 2;
    const cc = compact(c.text);
    let fix: [string, string] | undefined;
    if (sld && sld.length >= 3 && (cc.includes(sld) || (cc.length >= 4 && sld.includes(cc)))) s += 3;
    // v0.21: close to the domain name ("AVDILE" for andile.in, "TRUEO" for trueid.in)
    else if (sld) {
      const tok = c.text.split(/\s+/).find((w) => nearName(compact(w), sld));
      if (tok) { s += 3; fix = [tok, sld[0].toUpperCase() + sld.slice(1)]; }
      // v0.21: the domain is the initials ("STATE BANKOF INDIA" for sbi.co.in)
      const ws = words(c.text).filter((w) => !SMALL.has(w));
      if (!tok && ws.length >= 2 && sld.length >= 2 && sld.length <= 5 && ws.map((w) => w[0]).join('') === sld) s += 4;
    }
    if (hasWord(c.text, TITLE_WORDS) && !hasWord(c.text, COMPANY_WORDS)) s -= 2;
    // v0.31: a word that is exactly the domain name beats a near copy ("Northwind ..." over a logo line read as "NorthwindTm ...")
    if (sld.length >= 3 && c.text.split(/\s+/).some((w) => compact(w) === sld)) s += 1;
    if (s > 0 && (!best || s > best.s || (s === best.s && c.h > best.c.h))) best = { c, s, fix };
  }
  // v0.14: if (best) { out.company = best.c.text; ... }
  if (best) { out.company = best.fix ? best.c.text.replace(best.fix[0], best.fix[1]) : best.c.text; out.confidence.company = Math.min(1, 0.5 + best.s * 0.1); used.add(best.c.i); }

  // name
  // v0.14: let nb: { c: Cand; s: number } | null = null;
  let nb: { c: Cand; s: number; hit: number } | null = null; // v0.17: hit = words shared with the email
  for (const c of cands) {
    if (used.has(c.i)) continue;
    const ws = c.text.split(/\s+/).filter(Boolean);
    if (ws.length < 1 || ws.length > 5 || digits(c.text) || c.text.length > 40) continue;
    if (!/^[A-Za-z][A-Za-z.'\s-]+$/.test(c.text)) continue;
    let s = 1;
    if (ws.length >= 2 && ws.length <= 4) s += 1;
    if (ws.every((w) => /^[A-Z]/.test(w))) s += 1;
    if (hasWord(c.text, TITLE_WORDS)) s -= 3;
    if (hasWord(c.text, COMPANY_WORDS)) s -= 3;
    const lw = words(c.text);
    const hit = localTokens.filter((t) => lw.some((w) => w.replace(/\./g, '') === t || (t.length >= 3 && w.startsWith(t)))).length;
    s += hit * 2;
    if (c.h && c.h > medH * 1.15) s += 1;
    if (ws.length === 1 && !hit) s -= 1;
    if (lw.some((w) => NOT_NAME.has(w))) s -= 3; // v0.17
    if (sld && sld.length >= 4 && compact(c.text).includes(sld)) s -= 2; // v0.17: the brand name, not a person
    if (out.company && compact(c.text).length >= 4 && compact(out.company).includes(compact(c.text))) s -= 3; // v0.21: part of the company name ("FundVizer")
    // v0.37: a line built on the website/email name ("Northwind", "NORTHWIND TRADERS" for northwind.com) or the same as the
    // company is the brand, never the person, unless the person's own mailbox backs it
    const brandish = !hit && ((sld.length >= 4 && (compact(c.text).includes(sld) || lw.some((w) => w.length >= 4 && sld.includes(w.replace(/[^a-z0-9]/g, '')))))
      || (!!out.company && compact(c.text).length >= 3 && (compact(out.company).includes(compact(c.text)) || compact(c.text).includes(compact(out.company)))));
    if (brandish) continue;
    if (s >= 2 && (!nb || s > nb.s || (s === nb.s && c.h > nb.c.h))) nb = { c, s, hit };
  }
  // v0.17: a personal email like sumeet.rathi@ beats a weak guess that shares nothing with it
  const fromMail = localTokens.length >= 2 && localTokens.slice(0, 2).every((t) => t.length >= 3) && (!nb || (!nb.hit && nb.s < 4));
  // v0.14: if (nb) { out.fullName = nb.c.text; ... }
  if (nb && !fromMail) { out.fullName = nb.c.text; out.confidence.fullName = Math.min(1, 0.4 + nb.s * 0.1); used.add(nb.c.i); }
  else if (localTokens.length >= 2) {
    out.fullName = localTokens.slice(0, 3).map((t) => t[0].toUpperCase() + t.slice(1)).join(' ');
    out.confidence.fullName = 0.35;
  }
  // v0.31: the surname on its own line, proved by the email: "ASHA VERMA" + "NAIK" (avnaik@ or asha.n@)
  if (nb && !fromMail && personal) {
    const mail = personal.toLowerCase();
    const parts = mail.split(/[._-]+/).filter(Boolean);
    const nameWs = words(nb.c.text);
    const surname = cands.find((c) => {
      if (used.has(c.i) || digits(c.text) || !/^[A-Za-z][A-Za-z.'\s-]*$/.test(c.text)) return false;
      const ws = words(c.text);
      if (!ws.length || ws.length > 3 || ws.some((w) => nameWs.includes(w) || NOT_NAME.has(w))) return false;
      if (hasWord(c.text, TITLE_WORDS) || hasWord(c.text, COMPANY_WORDS) || (sld.length >= 3 && compact(c.text).includes(sld))) return false;
      const brand = compact((out.company ?? '') + ' ' + out.emails.map(domainOf).join(' ') + ' ' + out.websites.map(domainOf).join(' '));
      if (ws.some((w) => w.length >= 4 && brand.includes(compact(w)))) return false; // the brand name, not a surname
      if (ws.some((w) => w.length >= 4 && mail.includes(w))) return true; // the surname is spelled in the mailbox
      // first.initial: the first name is in the mailbox and the other part is this word's first letter
      return ws.length === 1 && ws[0].length >= 3 && parts.length === 2 && nameWs.includes(parts[0]) && parts[1] === ws[0][0];
    });
    if (surname) { out.fullName += ' ' + surname.text.trim(); used.add(surname.i); }
  }

  // v0.37: last check: a name that is just the company again is dropped (the lead keeps the company)
  if (out.fullName && out.company && compact(out.fullName) === compact(out.company)) { delete out.fullName; delete out.confidence.fullName; }

  // title (+ department)
  const titleC = cands.filter((c) => !used.has(c.i) && hasWord(c.text, TITLE_WORDS) > 0 && digits(c.text) === 0);
  if (titleC.length) {
    // prefer lines right after the name
    titleC.sort((a, b) => Math.abs(a.i - (nb?.c.i ?? 0)) - Math.abs(b.i - (nb?.c.i ?? 0)));
    // v0.17: out.title = titleC[0].text; used.add(titleC[0].i);
    out.title = titleC[0].text.replace(/^\((.*)\)$/, '$1').trim(); used.add(titleC[0].i); // v0.21: without wrapping brackets
    // v0.21: the next line in brackets belongs to the title ("General Manager" + "(IT-Special Projects)")
    const more = cands.find((c) => c.i === titleC[0].i + 1 && !used.has(c.i) && /^\(.*\)$/.test(c.text.trim()) && !digits(c.text));
    if (more) { out.title += ' ' + more.text.trim(); used.add(more.i); }
    out.confidence.title = 0.75;
    const dep = cands.find((c) => !used.has(c.i) && hasWord(c.text, DEPARTMENT_WORDS) > 0);
    if (dep) { out.department = dep.text; used.add(dep.i); }
  }

  // company fallback: the tallest unused line near the top, else domain
  if (!out.company) {
    const tall = cands.filter((c) => !used.has(c.i) && !digits(c.text) && c.h > medH * 1.3).sort((a, b) => b.h - a.h)[0];
    // v0.14: if (tall) { out.company = tall.text; out.confidence.company = 0.45; used.add(tall.i); }
    // v0.17: not a slogan or label line
    if (tall && !words(tall.text).some((w) => NOT_NAME.has(w))) { out.company = tall.text; out.confidence.company = 0.45; used.add(tall.i); }
  }
  // v0.17: still none: the company from the email or website domain (endiya.com -> Endiya), marked as a guess
  // v0.21: not on an event badge (the domain is the event's)
  if (!out.company && domain && !badge) {
    const guess = companyFromDomain(domain);
    if (guess) { out.company = guess; out.confidence.company = 0.35; }
  }

  // address breakdown
  if (addr.length) {
    addr.sort((a, b) => a.y - b.y);
    const full = addr.map((a) => a.text).join(', ').replace(/\s*,\s*/g, ', ').replace(/,\s*,/g, ',');
    out.addressLine = full;
    out.confidence.address = 0.7;
    for (const c of COUNTRIES) if (new RegExp(`\\b${c.replace('.', '\\.')}\\b`, 'i').test(full)) { out.country = c; break; }
    const parts = full.split(',').map((p) => p.trim()).filter(Boolean);
    const pi = parts.findIndex((p) => POSTAL_RES.some((re) => re.test(p)));
    if (pi >= 0) {
      const m = POSTAL_RES.map((re) => parts[pi].match(re)).find(Boolean)!;
      out.postalCode = m[0].replace(/\s/g, m[0].match(/[A-Z]/) ? ' ' : '');
      const before = parts[pi].replace(m[0], '').replace(/[-–:]/g, ' ').replace(/\b(pin|pincode|zip)\b/gi, '').trim();
      const isCountry = (s?: string) => !!s && COUNTRIES.some((c) => c.toLowerCase() === s.toLowerCase());
      if (before && !isCountry(before)) {
        if (pi > 0 && !isCountry(parts[pi - 1]) && !/\d/.test(parts[pi - 1])) { out.state = before; out.city = parts[pi - 1]; }
        else out.city = before;
      } else if (pi > 0 && !/\d/.test(parts[pi - 1])) out.city = parts[pi - 1];
    }
  }

  out.unused = cands.filter((c) => !used.has(c.i)).map((c) => c.text);
  out.confidence.emails = out.emails.length ? 0.95 : 0;
  out.confidence.phones = out.phones.length ? 0.9 : 0;
  out.confidence.websites = out.websites.length ? 0.9 : 0;
  return out;
}
