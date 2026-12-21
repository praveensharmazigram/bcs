// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.23: the summary of an export (from Card Scanner's summary): counts of what was captured, how many unique
 * people, companies, emails and phones, and breakdowns by quality, type, event, source, person and country.
 * Used for the Summary sheet in the Excel file, the summary Excel file of its own and "Copy summary".
 */
import type { Row } from './columns';
import { APP_VERSION } from '../../version';
import { SOURCE_LABEL, CONFIDENCE_LABEL } from '../../parse/readKind'; // v0.25

export interface SumItem { metric: string; value: number; share?: number }
export interface SumSection { section: string; items: SumItem[] }
export interface Summary { scope: string; at: number; total: number; sections: SumSection[] }

const person = (s?: string) => (s || 'unknown').replace(/\s*\(.*\)$/, '').trim() || 'unknown';
const lastDigits = (e164: string) => e164.replace(/\D/g, '').slice(-10);

/** the same contact on two cards: email first, then phone (last 10 digits), then name + company (Card Scanner's rule) */
export function identityKey(r: Row): string {
  const l = r.lead;
  const mail = l.emails[0]?.value?.toLowerCase();
  if (mail) return 'e:' + mail;
  const ph = l.phones[0]?.e164;
  if (ph) return 'p:' + lastDigits(ph);
  const nm = (l.fullName ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  return nm || l.company ? 'n:' + nm + '|' + (l.company ?? '').toLowerCase().trim() : 'id:' + l.leadId;
}

function breakdown(rows: Row[], key: (r: Row) => string | undefined, empty: string, top = 0): SumItem[] {
  const m = new Map<string, number>();
  for (const r of rows) { const k = key(r)?.trim() || empty; m.set(k, (m.get(k) ?? 0) + 1); }
  let items = [...m].map(([metric, value]) => ({ metric, value })).sort((a, b) => b.value - a.value);
  if (top && items.length > top) {
    const rest = items.slice(top).reduce((a, x) => a + x.value, 0);
    items = [...items.slice(0, top), { metric: `Other (${items.length - top})`, value: rest }];
  }
  return items;
}

export function buildSummary(rows: Row[], opts: { scope: string; voiceByLead?: Map<string, number>; qualityOrder?: string[] }): Summary {
  const total = rows.length;
  const share = (n: number) => (total ? n / total : 0);
  const withShare = (items: SumItem[]) => items.map((x) => ({ ...x, share: share(x.value) }));
  const count = (f: (r: Row) => boolean) => rows.filter(f).length;
  const uniq = (f: (r: Row) => string[]) => new Set(rows.flatMap(f).filter(Boolean)).size;

  const leads: SumItem[] = [
    { metric: 'Leads', value: total },
    { metric: 'Complete (nothing missing)', value: count((r) => !r.lead.missingFields.length) },
    { metric: 'Need details', value: count((r) => r.lead.missingFields.length > 0) },
    { metric: 'Scan checks to look at', value: count((r) => !!r.lead.checks?.length) },
    { metric: 'With a card photo', value: count((r) => r.cards.length > 0) },
    { metric: 'With a voice note', value: count((r) => (opts.voiceByLead?.get(r.lead.leadId) ?? 0) > 0) },
    { metric: 'With a note', value: count((r) => r.notes.some((n) => n.kind === 'typed')) },
    { metric: 'With a handwritten note', value: count((r) => r.notes.some((n) => n.kind === 'handwritten')) },
    { metric: 'Details from a QR code', value: count((r) => Object.values(r.lead.fieldSources ?? {}).some((s) => s?.from === 'qr')) },
    { metric: 'Merged into another lead', value: count((r) => !!r.lead.duplicateOf) }
  ];
  const ids = rows.map(identityKey);
  const contacts: SumItem[] = [
    { metric: 'Unique contacts', value: new Set(ids).size },
    { metric: 'Same contact on more than one lead', value: ids.length - new Set(ids).size },
    { metric: 'Unique companies', value: uniq((r) => [(r.lead.company ?? '').toLowerCase().trim()]) },
    { metric: 'Unique emails', value: uniq((r) => r.lead.emails.map((e) => e.value.toLowerCase())) },
    { metric: 'Unique phones', value: uniq((r) => r.lead.phones.map((p) => lastDigits(p.e164))) },
    { metric: 'Card photos', value: rows.reduce((a, r) => a + r.cards.length, 0) },
    { metric: 'Voice notes', value: rows.reduce((a, r) => a + (opts.voiceByLead?.get(r.lead.leadId) ?? 0), 0) }
  ];
  const order = new Map((opts.qualityOrder ?? []).map((q, i) => [q, i]));
  const quality = breakdown(rows, (r) => r.lead.leadQuality, 'Not set').sort((a, b) => (order.get(a.metric) ?? 99) - (order.get(b.metric) ?? 99));

  return {
    scope: opts.scope, at: Date.now(), total,
    sections: [
      { section: 'Leads', items: withShare(leads) },
      { section: 'Contacts', items: contacts },
      { section: 'By quality', items: withShare(quality) },
      // v0.25: what was scanned and how sure the reading is (Card Scanner); leads typed by hand have neither
      { section: 'By source type', items: withShare(breakdown(rows.filter((r) => r.lead.sourceType), (r) => SOURCE_LABEL[r.lead.sourceType!], '')) },
      { section: 'By confidence', items: withShare(breakdown(rows.filter((r) => r.lead.scanConfidence), (r) => CONFIDENCE_LABEL[r.lead.scanConfidence!], '')) },
      { section: 'By opportunity type', items: withShare(breakdown(rows, (r) => r.lead.opportunityType, 'Not set')) },
      { section: 'By event', items: withShare(breakdown(rows, (r) => r.lead.eventName, 'No event', 15)) },
      { section: 'By lead source', items: withShare(breakdown(rows, (r) => r.lead.source, 'Not set', 15)) },
      { section: 'By person', items: withShare(breakdown(rows, (r) => person(r.lead.createdBy), 'unknown')) },
      { section: 'By country', items: withShare(breakdown(rows, (r) => r.lead.address?.country, 'Not set', 15)) },
      { section: 'By city', items: withShare(breakdown(rows, (r) => r.lead.address?.city, 'Not set', 15)) }
    ].filter((s) => s.items.length)
  };
}

const pct = (x?: number) => (x === undefined ? '' : Math.round(x * 100) + '%');

/** plain text for the clipboard (Copy summary) */
export function summaryText(s: Summary): string {
  const lines = [`BCS SUMMARY (v${APP_VERSION}) - ${s.scope}`, new Date(s.at).toLocaleString(), ''];
  for (const sec of s.sections) {
    lines.push(sec.section.toUpperCase());
    for (const it of sec.items) lines.push(`  ${it.metric}: ${it.value}${it.share !== undefined ? ` (${pct(it.share)})` : ''}`);
    lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}

/** rows for a sheet: Section | Metric | Value | Share, a blank row between sections */
export function summaryRows(s: Summary): (string | number)[][] {
  const out: (string | number)[][] = [];
  for (const sec of s.sections) {
    sec.items.forEach((it, i) => out.push([i ? '' : sec.section, it.metric, it.value, pct(it.share)]));
    out.push([]);
  }
  return out;
}
