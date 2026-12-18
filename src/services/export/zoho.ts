// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.7: Zoho CRM Leads preset. Column headers match the standard field labels of the Zoho CRM Leads
// module, so its import wizard maps them by itself. Fields Zoho does not have as standard (Lead ID,
// Lead Quality, Opportunity Type and the app's custom fields) come after them, ready to map to custom
// fields in Zoho or to skip. Picklist values are mapped to Zoho's default values where one clearly fits;
// any other value is exported as typed, so it can be added to the Zoho picklist or mapped during import.
import type { CustomFieldDef } from '../../db/types';
import { BUILTIN_COLS, resolveColumns, type Col, type Row } from './columns';

export const ZOHO_SOURCE: Record<string, string> = { Event: 'Trade Show', Referral: 'External Referral', Website: 'Web Research', Meeting: 'Seminar Partner' };
export const ZOHO_STATUS: Record<string, string> = { New: 'Not Contacted', Contacted: 'Contacted', Qualified: 'Pre-Qualified', Lost: 'Lost Lead' };

const primary = (r: Row) => r.lead.phones.find((p) => p.type === 'work') ?? r.lead.phones.find((p) => p.type !== 'mobile' && p !== mobileOf(r));
const mobileOf = (r: Row) => r.lead.phones.find((p) => p.type === 'mobile') ?? (r.lead.phones[0]?.type === 'other' ? r.lead.phones[0] : undefined);
const tel = (p?: { display: string; ext?: string }) => (p ? p.display + (p.ext ? ` x${p.ext}` : '') : '');

function description(r: Row): string {
  const parts: string[] = [];
  if (r.lead.summary) parts.push('Summary: ' + r.lead.summary);
  const notes = [...r.notes].sort((a, b) => a.createdAt - b.createdAt).map((n) => '- ' + n.text);
  if (notes.length) parts.push('Notes:\n' + notes.join('\n'));
  if (r.lead.eventName) parts.push('Met at: ' + r.lead.eventName);
  return parts.join('\n\n');
}

const Z: Col[] = [
  { key: 'z.salutation', header: 'Salutation', get: (r) => r.lead.prefix ?? '' },
  { key: 'z.first', header: 'First Name', get: (r) => r.lead.firstName ?? '' },
  // Last Name is required by Zoho; fall back to the full name (or the company) so no row is rejected
  { key: 'z.last', header: 'Last Name', get: (r) => r.lead.lastName || r.lead.fullName || r.lead.company || r.lead.leadId },
  { key: 'z.company', header: 'Company', get: (r) => r.lead.company ?? '' },
  { key: 'z.title', header: 'Title', get: (r) => r.lead.title ?? '' },
  { key: 'z.email', header: 'Email', kind: 'mail', get: (r) => r.lead.emails[0]?.value ?? '' },
  { key: 'z.email2', header: 'Secondary Email', kind: 'mail', get: (r) => r.lead.emails[1]?.value ?? '' },
  { key: 'z.phone', header: 'Phone', get: (r) => tel(primary(r)) },
  { key: 'z.mobile', header: 'Mobile', get: (r) => tel(mobileOf(r)) },
  { key: 'z.website', header: 'Website', kind: 'link', get: (r) => r.lead.websites[0] ?? '' },
  { key: 'z.source', header: 'Lead Source', get: (r) => (r.lead.source ? ZOHO_SOURCE[r.lead.source] ?? r.lead.source : '') },
  { key: 'z.status', header: 'Lead Status', get: (r) => (r.lead.status ? ZOHO_STATUS[r.lead.status] ?? r.lead.status : '') },
  { key: 'z.street', header: 'Street', get: (r) => [r.lead.address?.line1, r.lead.address?.line2].filter(Boolean).join(', ') },
  { key: 'z.city', header: 'City', get: (r) => r.lead.address?.city ?? '' },
  { key: 'z.state', header: 'State', get: (r) => r.lead.address?.state ?? '' },
  { key: 'z.zip', header: 'Zip Code', get: (r) => r.lead.address?.postalCode ?? '' },
  { key: 'z.country', header: 'Country', get: (r) => r.lead.address?.country ?? '' },
  { key: 'z.desc', header: 'Description', get: description }
];

/** Columns for a Zoho CRM Leads import file. */
export function zohoColumns(defs: CustomFieldDef[]): Col[] {
  const extra = ['leadId', 'leadQuality', 'opportunityType', 'eventName', 'linkedin', 'tags', 'cardFiles', 'createdAt', 'createdBy'].map((k) => ({ key: k, ...BUILTIN_COLS[k] }));
  return [...Z, ...extra, ...resolveColumns(['*custom'], defs)];
}
