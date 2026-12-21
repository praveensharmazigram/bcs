// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { Lead, Note, Card, CustomFieldDef } from '../../db/types';
import { SOURCE_LABEL, CONFIDENCE_LABEL } from '../../parse/readKind'; // v0.25

export interface Col { key: string; header: string; width?: number; kind?: 'text' | 'link' | 'mail' | 'date' | 'picklist'; get: (r: Row) => string }
export interface Row { lead: Lead; notes: Note[]; cards: Card[] }

const iso = (t?: number) => (t ? new Date(t).toISOString().replace('T', ' ').slice(0, 19) : '');
const phoneOf = (l: Lead, type: string) => l.phones.find((p) => p.type === type);

export const BUILTIN_COLS: Record<string, Omit<Col, 'key'>> = {
  leadId: { header: 'Lead ID', width: 24, get: (r) => r.lead.leadId },
  fullName: { header: 'Full Name', width: 22, get: (r) => r.lead.fullName ?? '' },
  firstName: { header: 'First Name', get: (r) => r.lead.firstName ?? '' },
  lastName: { header: 'Last Name', get: (r) => r.lead.lastName ?? '' },
  title: { header: 'Title', width: 22, get: (r) => r.lead.title ?? '' },
  company: { header: 'Company', width: 24, get: (r) => r.lead.company ?? '' },
  email1: { header: 'Email 1', width: 28, kind: 'mail', get: (r) => r.lead.emails[0]?.value ?? '' },
  email2: { header: 'Email 2', width: 28, kind: 'mail', get: (r) => r.lead.emails[1]?.value ?? '' },
  mobile: { header: 'Mobile', width: 18, get: (r) => (phoneOf(r.lead, 'mobile') ?? (r.lead.phones[0]?.type === 'other' ? r.lead.phones[0] : undefined))?.display ?? '' },
  workPhone: { header: 'Work Phone', width: 18, get: (r) => phoneOf(r.lead, 'work')?.display ?? '' },
  otherPhones: { header: 'Other Phones', width: 22, get: (r) => {
    const used = new Set([phoneOf(r.lead, 'mobile') ?? (r.lead.phones[0]?.type === 'other' ? r.lead.phones[0] : undefined), phoneOf(r.lead, 'work')].filter(Boolean).map((p) => p!.e164));
    return r.lead.phones.filter((p) => !used.has(p.e164)).map((p) => p.display + (p.ext ? ` x${p.ext}` : '')).join('; ');
  } },
  phonesE164: { header: 'Phones (E.164)', width: 22, get: (r) => r.lead.phones.map((p) => p.e164).join('; ') },
  website: { header: 'Website', width: 26, kind: 'link', get: (r) => r.lead.websites[0] ?? '' },
  linkedin: { header: 'LinkedIn', width: 26, kind: 'link', get: (r) => r.lead.linkedin ?? '' },
  city: { header: 'City', get: (r) => r.lead.address?.city ?? '' },
  state: { header: 'State', get: (r) => r.lead.address?.state ?? '' },
  country: { header: 'Country', get: (r) => r.lead.address?.country ?? '' },
  leadQuality: { header: 'Lead Quality', kind: 'picklist', get: (r) => r.lead.leadQuality ?? '' },
  opportunityType: { header: 'Opportunity Type', width: 18, kind: 'picklist', get: (r) => r.lead.opportunityType ?? '' },
  status: { header: 'Status', kind: 'picklist', get: (r) => r.lead.status ?? '' },
  source: { header: 'Source', kind: 'picklist', get: (r) => r.lead.source ?? '' },
  eventName: { header: 'Event', width: 20, get: (r) => r.lead.eventName ?? '' },
  tags: { header: 'Tags', get: (r) => r.lead.tags.join('; ') },
  summary: { header: 'Summary', width: 40, get: (r) => r.lead.summary ?? '' },
  latestNote: { header: 'Latest Note', width: 40, get: (r) => [...r.notes].sort((a, b) => b.createdAt - a.createdAt)[0]?.text ?? '' },
  allNotes: { header: 'All Notes', width: 50, get: (r) => [...r.notes].sort((a, b) => a.createdAt - b.createdAt).map((n) => n.text).join(' | ') },
  cardFiles: { header: 'Card Files', width: 40, get: (r) => [...r.cards].sort((a, b) => a.seq - b.seq).map((c) => c.fileName).join('; ') },
  missing: { header: 'Missing Fields', get: (r) => r.lead.missingFields.join('; ') },
  createdAt: { header: 'Created At', width: 20, kind: 'date', get: (r) => iso(r.lead.createdAt) },
  createdBy: { header: 'Created By', get: (r) => r.lead.createdBy },
  updatedAt: { header: 'Updated At', width: 20, kind: 'date', get: (r) => iso(r.lead.updatedAt) },
  // v0.11: who changed the lead last (from the Profile name of that phone)
  updatedBy: { header: 'Updated By', get: (r) => r.lead.updatedBy },
  duplicateOf: { header: 'Duplicate Of', width: 24, get: (r) => r.lead.duplicateOf ?? '' },
  // v0.23: Card Scanner master-file columns this app has the data for (pick them in Export › Columns)
  department: { header: 'Department', get: (r) => r.lead.department ?? '' },
  address: { header: 'Address', width: 40, get: (r) => [r.lead.address?.line1, r.lead.address?.line2].filter(Boolean).join(', ') },
  postalCode: { header: 'Postal Code', get: (r) => r.lead.address?.postalCode ?? '' },
  checks: { header: 'Checks', width: 40, get: (r) => (r.lead.checks ?? []).join('; ') },
  needsReview: { header: 'Need Review', get: (r) => (r.lead.checks?.length || r.lead.missingFields.length ? 'Yes' : 'No') },
  handwritten: { header: 'Handwritten Note', width: 40, get: (r) => r.notes.filter((n) => n.kind === 'handwritten').map((n) => n.text).join(' | ') },
  // v0.25: Card Scanner's Source Type and Confidence
  sourceType: { header: 'Source Type', get: (r) => (r.lead.sourceType ? SOURCE_LABEL[r.lead.sourceType] : '') },
  scanConfidence: { header: 'Confidence', get: (r) => (r.lead.scanConfidence ? CONFIDENCE_LABEL[r.lead.scanConfidence] : '') }
};

/** Resolve the configured column list. '*custom' expands to all custom fields in exportOrder. */
export function resolveColumns(keys: string[], defs: CustomFieldDef[]): Col[] {
  const cols: Col[] = [];
  for (const k of keys) {
    if (k === '*custom') {
      for (const d of [...defs].sort((a, b) => (a.exportOrder ?? 999) - (b.exportOrder ?? 999))) {
        cols.push({
          key: 'cf.' + d.key, header: d.label, width: 18,
          kind: d.type === 'url' ? 'link' : d.type === 'email' ? 'mail' : d.type === 'picklist' ? 'picklist' : 'text',
          get: (r) => { const v = r.lead.customFields[d.key]; return Array.isArray(v) ? v.join('; ') : v === undefined || v === null ? '' : String(v); }
        });
      }
      continue;
    }
    const b = BUILTIN_COLS[k];
    if (b) cols.push({ key: k, ...b });
  }
  return cols;
}
