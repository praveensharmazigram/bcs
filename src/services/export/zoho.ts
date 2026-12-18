// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.7: Zoho CRM Leads preset. Column headers match the standard field labels of the Zoho CRM Leads
// module, so its import wizard maps them by itself. Fields Zoho does not have as standard (Lead ID,
// Lead Quality, Opportunity Type and the app's custom fields) come after them, ready to map to custom
// fields in Zoho or to skip. Picklist values are mapped to Zoho's default values where one clearly fits;
// any other value is exported as typed, so it can be added to the Zoho picklist or mapped during import.
// v0.14: import type { CustomFieldDef } from '../../db/types';
import type { CustomFieldDef, SourceRule } from '../../db/types';
import { applySourceRule } from '../sourceRules';
import { BUILTIN_COLS, resolveColumns, type Col, type Row } from './columns';

export const ZOHO_SOURCE: Record<string, string> = { Event: 'Trade Show', Referral: 'External Referral', Website: 'Web Research', Meeting: 'Seminar Partner' };
export const ZOHO_STATUS: Record<string, string> = { New: 'Not Contacted', Contacted: 'Contacted', Qualified: 'Pre-Qualified', Lost: 'Lost Lead' };

const primary = (r: Row) => r.lead.phones.find((p) => p.type === 'work') ?? r.lead.phones.find((p) => p.type !== 'mobile' && p !== mobileOf(r));
const mobileOf = (r: Row) => r.lead.phones.find((p) => p.type === 'mobile') ?? (r.lead.phones[0]?.type === 'other' ? r.lead.phones[0] : undefined);
const tel = (p?: { display: string; ext?: string }) => (p ? p.display + (p.ext ? ` x${p.ext}` : '') : '');

// v0.15: description() is no longer used by the Zoho file (notes go to Note, the rest to Description via details())
export function description(r: Row): string {
  const parts: string[] = [];
  if (r.lead.summary) parts.push('Summary: ' + r.lead.summary);
  const notes = [...r.notes].sort((a, b) => a.createdAt - b.createdAt).map((n) => '- ' + n.text);
  if (notes.length) parts.push('Notes:\n' + notes.join('\n'));
  if (r.lead.eventName) parts.push('Met at: ' + r.lead.eventName);
  return parts.join('\n\n');
}

// v0.14: const Z: Col[] = [
// v0.14:   { key: 'z.salutation', header: 'Salutation', get: (r) => r.lead.prefix ?? '' },
// v0.14:   { key: 'z.first', header: 'First Name', get: (r) => r.lead.firstName ?? '' },
// v0.14:   // Last Name is required by Zoho; fall back to the full name (or the company) so no row is rejected
// v0.14:   { key: 'z.last', header: 'Last Name', get: (r) => r.lead.lastName || r.lead.fullName || r.lead.company || r.lead.leadId },
// v0.14:   { key: 'z.company', header: 'Company', get: (r) => r.lead.company ?? '' },
// v0.14:   { key: 'z.title', header: 'Title', get: (r) => r.lead.title ?? '' },
// v0.14:   { key: 'z.email', header: 'Email', kind: 'mail', get: (r) => r.lead.emails[0]?.value ?? '' },
// v0.14:   { key: 'z.email2', header: 'Secondary Email', kind: 'mail', get: (r) => r.lead.emails[1]?.value ?? '' },
// v0.14:   { key: 'z.phone', header: 'Phone', get: (r) => tel(primary(r)) },
// v0.14:   { key: 'z.mobile', header: 'Mobile', get: (r) => tel(mobileOf(r)) },
// v0.14:   { key: 'z.website', header: 'Website', kind: 'link', get: (r) => r.lead.websites[0] ?? '' },
// v0.14:   { key: 'z.source', header: 'Lead Source', get: (r) => (r.lead.source ? ZOHO_SOURCE[r.lead.source] ?? r.lead.source : '') },
// v0.14:   { key: 'z.status', header: 'Lead Status', get: (r) => (r.lead.status ? ZOHO_STATUS[r.lead.status] ?? r.lead.status : '') },
// v0.14:   { key: 'z.street', header: 'Street', get: (r) => [r.lead.address?.line1, r.lead.address?.line2].filter(Boolean).join(', ') },
// v0.14:   { key: 'z.city', header: 'City', get: (r) => r.lead.address?.city ?? '' },
// v0.14:   { key: 'z.state', header: 'State', get: (r) => r.lead.address?.state ?? '' },
// v0.14:   { key: 'z.zip', header: 'Zip Code', get: (r) => r.lead.address?.postalCode ?? '' },
// v0.14:   { key: 'z.country', header: 'Country', get: (r) => r.lead.address?.country ?? '' },
// v0.14:   { key: 'z.desc', header: 'Description', get: description }
// v0.14: ];

// v0.15: the Card Scanner Zoho template, matched to the fields this app has. Same header names as the org's
// Leads import (Record Id, Lead Name, Created Time, Quality, Type of Association, Event Name, Personal LinkedIn, Note).
// Lead Source and Lead Status go out as typed, like Card Scanner: the dropdown values in Settings are the Zoho values.
const iso = (t?: number) => (t ? new Date(t).toISOString().replace('T', ' ').slice(0, 19) : '');
const noteText = (r: Row) => [...r.notes].sort((a, b) => a.createdAt - b.createdAt).map((n) => n.text).join('\n');
function details(r: Row): string {
  const parts: string[] = [];
  if (r.lead.summary) parts.push('Summary: ' + r.lead.summary);
  if (r.lead.department) parts.push('Department: ' + r.lead.department);
  if (r.lead.tags.length) parts.push('Tags: ' + r.lead.tags.join(', '));
  if (r.lead.checks?.length) parts.push('Checks: ' + r.lead.checks.join('; '));
  return parts.join(' | ');
}

const Z: Col[] = [
  { key: 'z.recordId', header: 'Record Id', get: (r) => r.lead.leadId },
  { key: 'z.salutation', header: 'Salutation', get: (r) => r.lead.prefix ?? '' },
  { key: 'z.first', header: 'First Name', get: (r) => r.lead.firstName ?? '' },
  // Last Name is required by Zoho; fall back to the full name (or the company) so no row is rejected
  { key: 'z.last', header: 'Last Name', get: (r) => r.lead.lastName || r.lead.fullName || r.lead.company || r.lead.leadId },
  { key: 'z.leadName', header: 'Lead Name', get: (r) => r.lead.fullName || [r.lead.firstName, r.lead.lastName].filter(Boolean).join(' ') },
  { key: 'z.created', header: 'Created Time', kind: 'date', get: (r) => iso(r.lead.createdAt) },
  { key: 'z.title', header: 'Title', get: (r) => r.lead.title ?? '' },
  { key: 'z.email', header: 'Email', kind: 'mail', get: (r) => r.lead.emails[0]?.value ?? '' },
  { key: 'z.email2', header: 'Secondary Email', kind: 'mail', get: (r) => r.lead.emails[1]?.value ?? '' },
  { key: 'z.mobile', header: 'Mobile', get: (r) => tel(mobileOf(r)) },
  { key: 'z.phone', header: 'Phone', get: (r) => tel(primary(r)) },
  { key: 'z.company', header: 'Company', get: (r) => r.lead.company ?? '' },
  { key: 'z.website', header: 'Website', kind: 'link', get: (r) => r.lead.websites[0] ?? '' },
  { key: 'z.source', header: 'Lead Source', get: (r) => r.lead.source ?? '' },
  { key: 'z.status', header: 'Lead Status', get: (r) => r.lead.status ?? '' },
  { key: 'z.quality', header: 'Quality', get: (r) => r.lead.leadQuality ?? '' },
  // (Lead Status and Quality above are swapped for the Lead Source rule in zohoColumns when the lead left them empty)
  { key: 'z.assoc', header: 'Type of Association', get: (r) => r.lead.opportunityType ?? '' },
  { key: 'z.event', header: 'Event Name', get: (r) => r.lead.eventName ?? '' },
  { key: 'z.linkedin', header: 'Personal LinkedIn', kind: 'link', get: (r) => r.lead.linkedin ?? '' },
  { key: 'z.street', header: 'Street', get: (r) => [r.lead.address?.line1, r.lead.address?.line2].filter(Boolean).join(', ') },
  { key: 'z.city', header: 'City', get: (r) => r.lead.address?.city ?? '' },
  { key: 'z.state', header: 'State', get: (r) => r.lead.address?.state ?? '' },
  { key: 'z.zip', header: 'Zip Code', get: (r) => r.lead.address?.postalCode ?? '' },
  { key: 'z.country', header: 'Country', get: (r) => r.lead.address?.country ?? '' },
  { key: 'z.note', header: 'Note', get: noteText },
  { key: 'z.desc', header: 'Description', get: details },
  { key: 'z.more', header: 'Additional Phone', get: (r) => r.lead.phones.filter((p) => p !== mobileOf(r) && p !== primary(r)).map(tel).join(' / ') }
];

/** Columns for a Zoho CRM Leads import file. */
// v0.14: export function zohoColumns(defs: CustomFieldDef[]): Col[] {
export function zohoColumns(defs: CustomFieldDef[], rules?: SourceRule[]): Col[] {
  // v0.14: const extra = ['leadId', 'leadQuality', 'opportunityType', 'eventName', 'linkedin', 'tags', 'cardFiles', 'createdAt', 'createdBy'].map((k) => ({ key: k, ...BUILTIN_COLS[k] }));
  // v0.15: lead ID, quality, type, event, LinkedIn and created time are now Zoho columns above
  const extra = ['cardFiles', 'createdBy'].map((k) => ({ key: k, ...BUILTIN_COLS[k] }));
  // v0.14: return [...Z, ...extra, ...resolveColumns(['*custom'], defs)];
  // v0.15: const z = Z.map((c) => (c.key === 'z.status' || c.key === 'z.quality' ? { ...c, get: (r: Row) => c.get({ ...r, lead: applySourceRule(r.lead, rules) }) } : c));
  // v0.15: return [...z, ...extra, ...resolveColumns(['*custom'], defs)];
  // v0.17: Lead Source rules are off everywhere (owner): the file has what was picked on the lead
  void applySourceRule; void rules; void ({} as Row);
  return [...Z, ...extra, ...resolveColumns(['*custom'], defs)];
}
