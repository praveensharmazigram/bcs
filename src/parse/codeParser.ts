// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { Lead, PhoneVal } from '../db/types';
import { normalizeEmail, normalizePhone, normalizeWebsite, splitName, normalizeCompany, smartCase } from '../services/normalize';

export type CodeKind = 'vcard' | 'mecard' | 'bizcard' | 'url' | 'linkedin' | 'email' | 'tel' | 'sms' | 'wifi' | 'geo' | 'product' | 'text';

export interface ParsedCode {
  kind: CodeKind;
  /** lead fields found in the code (empty for codes that hold no contact) */
  fields: Partial<Lead>;
  /** readable text to keep as a note (product codes, plain text, Wi-Fi name, ...) */
  note?: string;
  /** true when the code holds contact details worth turning into a lead */
  isContact: boolean;
}

const PRODUCT_FORMATS = /^(EAN|UPC|ITF|Codabar|DataBar)/i;

/** Turn the text inside a QR code or barcode into lead fields. Pure function (unit-tested). */
export function parseCodePayload(raw: string, format = 'QRCode', defaultCountry?: string): ParsedCode {
  const text = (raw || '').replace(/\r\n?/g, '\n').trim();
  if (PRODUCT_FORMATS.test(format) || (/^\d{8,14}$/.test(text) && format !== 'QRCode')) {
    return { kind: 'product', fields: {}, note: `${format} barcode: ${text}`, isContact: false };
  }
  if (/^BEGIN:VCARD/i.test(text)) return vcard(text, defaultCountry);
  if (/^MECARD:/i.test(text)) return mecard(text, defaultCountry);
  if (/^BIZCARD:/i.test(text)) return bizcard(text, defaultCountry);
  if (/^MATMSG:/i.test(text)) {
    const to = /TO:([^;]+)/i.exec(text)?.[1];
    return contact('email', { emails: to ? [to] : [] }, defaultCountry, text);
  }
  if (/^mailto:/i.test(text)) return contact('email', { emails: [decodeURIComponent(text.slice(7).split('?')[0])] }, defaultCountry);
  if (/^tel:/i.test(text)) return contact('tel', { phones: [{ raw: text.slice(4) }] }, defaultCountry);
  if (/^(sms|smsto):/i.test(text)) return contact('sms', { phones: [{ raw: text.replace(/^(sms|smsto):/i, '').split(/[:?]/)[0] }] }, defaultCountry);
  if (/^WIFI:/i.test(text)) {
    const ssid = /S:((?:\\.|[^;])*)/i.exec(text)?.[1]?.replace(/\\(.)/g, '$1');
    return { kind: 'wifi', fields: {}, note: `Wi-Fi network: ${ssid ?? '(unnamed)'}`, isContact: false }; // password never copied
  }
  if (/^geo:/i.test(text)) return { kind: 'geo', fields: {}, note: `Location: ${text.slice(4)}`, isContact: false };
  const url = /^(https?:\/\/|www\.)\S+$/i.test(text) ? text : null;
  if (url) {
    if (/linkedin\.com\/(in|company)\//i.test(url)) {
      const li = normalizeWebsite(url) ?? url;
      return { kind: 'linkedin', fields: { linkedin: li, fieldSources: { linkedin: { from: 'qr' } } }, isContact: true };
    }
    const w = normalizeWebsite(url);
    return { kind: 'url', fields: w ? { websites: [w], fieldSources: { websites: { from: 'qr' } } } : {}, note: url, isContact: !!w };
  }
  const email = normalizeEmail(text);
  if (email && !/\s/.test(text)) return contact('email', { emails: [email] }, defaultCountry);
  return { kind: 'text', fields: {}, note: text, isContact: false };
}

interface Bag { name?: string; first?: string; last?: string; org?: string; title?: string; emails?: string[]; phones?: { raw: string; type?: PhoneVal['type'] }[]; urls?: string[]; adr?: { line1?: string; city?: string; state?: string; postalCode?: string; country?: string }; note?: string }

function contact(kind: CodeKind, b: Bag, defaultCountry?: string, note?: string): ParsedCode {
  const f: Partial<Lead> = { fieldSources: {} };
  const src = (k: string) => { f.fieldSources![k] = { from: 'qr', confidence: 0.98 }; };
  const full = b.name || [b.first, b.last].filter(Boolean).join(' ');
  if (full) {
    Object.assign(f, splitName(smartCase(full)));
    if (b.first || b.last) { f.firstName = b.first ? smartCase(b.first) : f.firstName; f.lastName = b.last ? smartCase(b.last) : f.lastName; }
    src('fullName');
  }
  if (b.org) { f.company = normalizeCompany(b.org); src('company'); }
  if (b.title) { f.title = b.title; src('title'); }
  const emails = [...new Set((b.emails ?? []).map(normalizeEmail).filter((e): e is string => !!e))];
  if (emails.length) { f.emails = emails.map((value, i) => ({ value, primary: i === 0 })); src('emails'); }
  const phones = (b.phones ?? [])
    .map((p) => { const n = normalizePhone(p.raw, defaultCountry); if (n && p.type) n.type = p.type; return n; })
    .filter((p): p is PhoneVal => !!p)
    .filter((p, i, a) => a.findIndex((x) => x.e164 === p.e164) === i);
  if (phones.length) { f.phones = phones.map((p, i) => ({ ...p, primary: i === 0 })); src('phones'); }
  for (const u of b.urls ?? []) {
    if (/linkedin\.com/i.test(u)) { f.linkedin = normalizeWebsite(u) ?? u; continue; }
    const w = normalizeWebsite(u);
    if (w) (f.websites ??= []).push(w);
  }
  if (f.websites?.length) src('websites');
  if (b.adr && Object.values(b.adr).some(Boolean)) { f.address = b.adr; src('address'); }
  const isContact = !!(full || emails.length || phones.length || b.org);
  return { kind, fields: f, note: b.note ?? note, isContact };
}

/** vCard 2.1 / 3.0 / 4.0 (folded lines, TYPE params, quoted-printable not needed for QR in practice). */
function vcard(text: string, defaultCountry?: string): ParsedCode {
  const lines = text.replace(/\n[ \t]/g, '').split('\n');
  const b: Bag = { emails: [], phones: [], urls: [] };
  for (const line of lines) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i), rawValue = line.slice(i + 1), value = unesc(rawValue);
    const parts = rawValue.split(/(?<!\\);/).map(unesc); // structured values: split before unescaping
    const [prop, ...params] = head.split(';');
    const name = prop.replace(/^item\d+\./i, '').toUpperCase();
    const ptxt = params.join(';').toLowerCase();
    switch (name) {
      case 'FN': b.name = value; break;
      case 'N': { const [last, first] = parts; b.last = last || b.last; b.first = first || b.first; break; }
      case 'ORG': b.org = parts.filter(Boolean).join(', '); break;
      case 'TITLE': b.title = value; break;
      case 'EMAIL': b.emails!.push(value); break;
      case 'TEL': b.phones!.push({ raw: value.replace(/^tel:/i, ''), type: /fax/.test(ptxt) ? 'fax' : /cell|mobile/.test(ptxt) ? 'mobile' : /work/.test(ptxt) ? 'work' : undefined }); break;
      case 'URL': case 'X-SOCIALPROFILE': b.urls!.push(value); break;
      case 'ADR': { const p = parts; b.adr = { line1: [p[1], p[2]].filter(Boolean).join(', ') || undefined, city: p[3] || undefined, state: p[4] || undefined, postalCode: p[5] || undefined, country: p[6] || undefined }; break; }
      case 'NOTE': b.note = value; break;
    }
  }
  return contact('vcard', b, defaultCountry);
}

/** MECARD:N:Doe,John;TEL:...;EMAIL:...;ORG:...;; */
function mecard(text: string, defaultCountry?: string): ParsedCode {
  const b: Bag = { emails: [], phones: [], urls: [] };
  for (const [k, v] of fields(text.slice(7))) {
    if (k === 'N') { const [last, first] = v.split(','); if (first) { b.first = first; b.last = last; } else b.name = last; }
    else if (k === 'TEL') b.phones!.push({ raw: v });
    else if (k === 'EMAIL') b.emails!.push(v);
    else if (k === 'URL') b.urls!.push(v);
    else if (k === 'ORG') b.org = v;
    else if (k === 'TITLE') b.title = v;
    else if (k === 'ADR') b.adr = { line1: v };
    else if (k === 'NOTE') b.note = v;
  }
  return contact('mecard', b, defaultCountry);
}

/** BIZCARD:N:John;X:Doe;T:Title;C:Company;A:Address;B:phone;E:email;; */
function bizcard(text: string, defaultCountry?: string): ParsedCode {
  const b: Bag = { emails: [], phones: [], urls: [] };
  for (const [k, v] of fields(text.slice(8))) {
    if (k === 'N') b.first = v; else if (k === 'X') b.last = v; else if (k === 'T') b.title = v; else if (k === 'C') b.org = v;
    else if (k === 'A') b.adr = { line1: v }; else if (k === 'B' || k === 'M') b.phones!.push({ raw: v, type: k === 'M' ? 'mobile' : undefined }); else if (k === 'E') b.emails!.push(v);
  }
  return contact('bizcard', b, defaultCountry);
}

function fields(body: string): [string, string][] {
  const out: [string, string][] = [];
  for (const part of body.split(/(?<!\\);/)) {
    const i = part.indexOf(':');
    if (i > 0) out.push([part.slice(0, i).toUpperCase(), unesc(part.slice(i + 1))]);
  }
  return out;
}

function unesc(s: string) { return s.replace(/\\n/gi, ' ').replace(/\\([,;:\\])/g, '$1').trim(); }

/** Build a vCard 3.0 for a lead (used to generate a shareable QR code). */
export function leadToVCard(l: Partial<Lead>): string {
  const e = (s?: string) => (s ?? '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const out = ['BEGIN:VCARD', 'VERSION:3.0'];
  out.push(`N:${e(l.lastName)};${e(l.firstName)};;${e(l.prefix)};`);
  out.push(`FN:${e(l.fullName || [l.firstName, l.lastName].filter(Boolean).join(' ') || l.company)}`);
  if (l.company) out.push(`ORG:${e(l.company)}`);
  if (l.title) out.push(`TITLE:${e(l.title)}`);
  for (const p of l.phones ?? []) out.push(`TEL;TYPE=${p.type === 'mobile' ? 'CELL' : p.type === 'fax' ? 'FAX' : 'WORK'}:${p.e164}`);
  for (const m of l.emails ?? []) out.push(`EMAIL;TYPE=INTERNET:${m.value}`);
  for (const w of l.websites ?? []) out.push(`URL:${w}`);
  if (l.linkedin) out.push(`URL:${l.linkedin}`);
  const a = l.address;
  if (a && Object.values(a).some(Boolean)) out.push(`ADR;TYPE=WORK:;;${e([a.line1, a.line2].filter(Boolean).join(', '))};${e(a.city)};${e(a.state)};${e(a.postalCode)};${e(a.country)}`);
  if (l.leadId) out.push(`NOTE:${e('Lead ' + l.leadId)}`);
  out.push('END:VCARD');
  return out.join('\r\n');
}
