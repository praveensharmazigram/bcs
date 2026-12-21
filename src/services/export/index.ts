// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import JSZip from 'jszip';
import { db, LeadDB } from '../../db/schema';
import type { Lead } from '../../db/types';
import { getSettings } from '../settings';
import { resolveColumns, type Row } from './columns';
import { toCsv } from './csv';
// v0.22: import { toXlsx } from './xlsx';
import { toXlsx, toSummaryXlsx } from './xlsx';
import { buildSummary, summaryText } from './summary'; // v0.23
import { leadToVCard } from '../../parse/codeParser'; // v0.23
import { zohoColumns } from './zoho';
import { slugify } from '../../utils/slug';
import { yymmdd } from '../leadId';
// v0.11: import { DEMO } from '../../demo/flag'; (only the moved share code used it)

// v0.1: export const APP_VERSION = '0.1';
// v0.2: export const APP_VERSION = '0.2';
// v0.3: export const APP_VERSION = '0.3';
// v0.4: export const APP_VERSION = '0.4';
// v0.5: export const APP_VERSION = '0.5';
// v0.6: export const APP_VERSION = '0.6';
// v0.7: export const APP_VERSION = '0.7';
// v0.8: export const APP_VERSION = '0.8';
// v0.9: export const APP_VERSION = '0.9';
// v0.10: export const APP_VERSION = '0.10';
import { APP_VERSION, APP_COPYRIGHT } from '../../version';
import { fieldLive } from '../../sync/lists'; // v0.15: removed custom fields are kept only as markers
export { APP_VERSION };

export async function buildRows(leads: Lead[], d: LeadDB = db): Promise<Row[]> {
  const ids = leads.map((l) => l.leadId);
  const notes = await d.notes.where('leadId').anyOf(ids).toArray();
  const cards = await d.cards.where('leadId').anyOf(ids).toArray();
  return leads.map((lead) => ({ lead, notes: notes.filter((n) => n.leadId === lead.leadId), cards: cards.filter((c) => c.leadId === lead.leadId) }));
}

async function prepare(leads: Lead[], d: LeadDB) {
  const s = await getSettings(d);
  const defs = await d.fieldDefs.toArray().then((a) => a.filter(fieldLive));
  const cols = resolveColumns(s.exportColumns, defs);
  const rows = await buildRows(leads, d);
  const base = `Leads_${slugify(s.orgName || 'Export', 20)}_${yymmdd()}_v${APP_VERSION}`;
  return { s, cols, rows, base };
}

export async function exportCsv(leads: Lead[], d: LeadDB = db) {
  const { cols, rows, base } = await prepare(leads, d);
  return { name: `${base}.csv`, blob: new Blob([toCsv(cols, rows)], { type: 'text/csv;charset=utf-8' }) };
}

/** v0.7: CSV laid out for the Zoho CRM Leads import wizard. */
export async function exportZohoCsv(leads: Lead[], d: LeadDB = db) {
  const { rows, base } = await prepare(leads, d);
  // v0.14: const cols = zohoColumns(await d.fieldDefs.toArray().then((a) => a.filter(fieldLive)));
  // v0.15: leads saved before the Lead Source table still get its Quality / Lead Status in the file
  const cols = zohoColumns(await d.fieldDefs.toArray().then((a) => a.filter(fieldLive)), (await getSettings(d)).sourceRules);
  return { name: `${base.replace(/^Leads_/, 'ZohoCRM_Leads_')}.csv`, blob: new Blob([toCsv(cols, rows)], { type: 'text/csv;charset=utf-8' }) };
}

/**
 * v0.15: Zoho attachments ZIP (Card Scanner layout), the second half of a CRM migration:
 *   Data/attachmentfile_attachmentfile.csv  Attachment ID, Parent ID, File Name
 *   Attachments/<card photos>
 * Parent ID is the lead ID, the same value as Record Id in the Zoho Leads CSV, so the two files line up.
 */
export async function exportZohoAttachments(leads: Lead[], d: LeadDB = db) {
  const { rows, base } = await prepare(leads, d);
  const zip = new JSZip();
  const q = (v: string) => (/[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
  const taken = new Set<string>();
  const lines = [['Attachment ID', 'Parent ID', 'File Name']];
  for (const r of rows) for (const c of [...r.cards].sort((a, b) => a.seq - b.seq)) {
    // Attachments/ is flat: a repeated name gets a number rather than overwriting
    let name = c.fileName;
    if (taken.has(name.toLowerCase())) {
      const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, tail = dot > 0 ? name.slice(dot) : '';
      let n = 2; while (taken.has((stem + '_' + n + tail).toLowerCase())) n++;
      name = stem + '_' + n + tail;
    }
    taken.add(name.toLowerCase());
    zip.file('Attachments/' + name, c.blob);
    lines.push([name, r.lead.leadId, name]);
  }
  // BOM so Excel and Zoho read the names as UTF-8
  zip.file('Data/attachmentfile_attachmentfile.csv', '\ufeff' + lines.map((l) => l.map(q).join(',')).join('\r\n'));
  const blob = await zip.generateAsync({ type: 'blob' });
  return { name: `${base.replace(/^Leads_/, 'ZohoCRM_Attachments_')}.zip`, blob, count: lines.length - 1 };
}

export async function exportXlsx(leads: Lead[], d: LeadDB = db) {
  const { s, cols, rows, base } = await prepare(leads, d);
  // v0.22: const buf = await toXlsx(cols, rows, { picklists: await d.picklists.toArray(), dupLog: await d.dupLog.toArray(), orgName: s.orgName });
  const buf = await toXlsx(cols, rows, { picklists: await d.picklists.toArray(), dupLog: await d.dupLog.toArray(), orgName: s.orgName, summary: await summaryOf(rows, d) }); // v0.23: with a Summary sheet
  return { name: `${base}.xlsx`, blob: new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
}

export async function exportZip(leads: Lead[], opts: { includeVoice?: boolean } = {}, d: LeadDB = db) {
  const { s, cols, rows, base } = await prepare(leads, d);
  const zip = new JSZip();
  zip.file('leads.csv', toCsv(cols, rows));
  // v0.22: zip.file('leads.xlsx', await toXlsx(cols, rows, { picklists: await d.picklists.toArray(), dupLog: await d.dupLog.toArray(), orgName: s.orgName }));
  const sum = await summaryOf(rows, d); // v0.23
  zip.file('leads.xlsx', await toXlsx(cols, rows, { picklists: await d.picklists.toArray(), dupLog: await d.dupLog.toArray(), orgName: s.orgName, summary: sum }));
  zip.file('summary.txt', summaryText(sum)); // v0.23
  zip.file('contacts.vcf', vcardsOf(leads)); // v0.23
  const cardDir = zip.folder('cards')!;
  for (const r of rows) for (const c of r.cards) cardDir.file(c.fileName, c.blob);
  if (opts.includeVoice) {
    const vDir = zip.folder('voice')!;
    const ids = leads.map((l) => l.leadId);
    for (const v of await d.voice.where('leadId').anyOf(ids).toArray()) vDir.file(v.fileName, v.blob);
  }
  zip.file('README.txt', [
    `Exported ${new Date().toISOString()} by app v${APP_VERSION}`,
    `Leads: ${rows.length}`,
    '',
    'Each card image name starts with its Lead ID, so it links to the row with the same "Lead ID" in leads.xlsx / leads.csv.',
    `Card naming pattern: ${s.fileNamePattern}  (C<n> = card number, F = front, B = back, O = other)`,
    'Voice files: <LeadID>_V<n>',
    'Phones are in international format; "Phones (E.164)" column, if exported, holds the raw dialable form.',
    // v0.23
    'summary.txt: counts and breakdowns (also the Summary sheet in leads.xlsx).',
    'contacts.vcf: every lead as a contact card, to import into a phone, Outlook or Gmail.'
  ].join('\r\n'));
  // v0.13: const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', comment: `Business Card Scanner (BCS) v${APP_VERSION} · ${APP_COPYRIGHT}` }); // v0.14
  return { name: `${base}.zip`, blob };
}

/** v0.23: the summary of these leads (voice counts and the Lead quality order read from this phone) */
async function summaryOf(rows: Row[], d: LeadDB, scope?: string) {
  const ids = rows.map((r) => r.lead.leadId);
  const voiceByLead = new Map<string, number>();
  for (const v of await d.voice.where('leadId').anyOf(ids).toArray()) voiceByLead.set(v.leadId, (voiceByLead.get(v.leadId) ?? 0) + 1);
  const qualityOrder = (await d.picklists.get('leadQuality'))?.values ?? [];
  return buildSummary(rows, { scope: scope ?? `${rows.length} lead${rows.length === 1 ? '' : 's'}`, voiceByLead, qualityOrder });
}

/** v0.23: the summary on its own, for "Copy summary" */
export async function leadsSummary(leads: Lead[], scope?: string, d: LeadDB = db) {
  return summaryOf(await buildRows(leads, d), d, scope);
}

/** v0.23: the summary as an Excel file of its own */
export async function exportSummaryXlsx(leads: Lead[], scope?: string, d: LeadDB = db) {
  const { s, rows, base } = await prepare(leads, d);
  const buf = await toSummaryXlsx(await summaryOf(rows, d, scope), s.orgName);
  return { name: `${base.replace(/^Leads_/, 'Summary_')}.xlsx`, blob: new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
}

/** v0.23: one vCard 3.0 per lead (leads with neither name nor company are left out); source and event as categories */
function vcardsOf(leads: Lead[]): string {
  const esc = (x: string) => x.replace(/([,;\\])/g, '\\$1');
  return leads.filter((l) => l.fullName || l.firstName || l.company).map((l) => {
    const cats = [l.source, l.eventName].filter((x): x is string => !!x).map(esc).join(',');
    const card = leadToVCard(l);
    return cats ? card.replace('\r\nEND:VCARD', `\r\nCATEGORIES:${cats}\r\nEND:VCARD`) : card;
  }).join('\r\n') + '\r\n';
}

/** v0.23: every lead in one contacts file (opens in the phone's Contacts, Outlook or Gmail) */
export async function exportVcf(leads: Lead[], d: LeadDB = db) {
  const { base } = await prepare(leads, d);
  const text = vcardsOf(leads);
  return { name: `${base.replace(/^Leads_/, 'Contacts_')}.vcf`, blob: new Blob([text], { type: 'text/vcard;charset=utf-8' }), count: (text.match(/BEGIN:VCARD/g) ?? []).length };
}
export { summaryText } from './summary'; // v0.23

/** v0.26: the summary as a picture to share (Card Scanner's summary image) */
export async function exportSummaryPng(leads: Lead[], scope?: string, d: LeadDB = db) {
  const { rows, base } = await prepare(leads, d);
  const { summaryPng } = await import('./summaryImage');
  return { name: `${base.replace(/^Leads_/, 'Summary_')}.png`, blob: await summaryPng(await summaryOf(rows, d, scope)) };
}

/**
 * v0.26: every card photo of these leads in one ZIP, to keep or hand over (Card Scanner's photo backup).
 * photos.csv inside lists each file with its lead, so the photos still make sense without the app.
 */
export async function exportCardPhotos(leads: Lead[], d: LeadDB = db) {
  const { s, rows, base } = await prepare(leads, d);
  const zip = new JSZip();
  const q = (x: string) => (/[",\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
  const lines = [['File', 'Lead ID', 'Full Name', 'Company', 'Card', 'Side', 'Scanned']];
  let count = 0;
  for (const r of rows) for (const c of r.cards) {
    zip.file('cards/' + c.fileName, c.blob);
    lines.push([c.fileName, r.lead.leadId, r.lead.fullName ?? '', r.lead.company ?? '', c.cardCode, c.side, new Date(c.createdAt).toISOString().replace('T', ' ').slice(0, 19)]);
    count++;
  }
  zip.file('photos.csv', '\ufeff' + lines.map((l) => l.map(q).join(',')).join('\r\n'));
  zip.file('README.txt', [
    `Card photos exported ${new Date().toISOString()} by app v${APP_VERSION}`,
    `Photos: ${count} from ${rows.filter((r) => r.cards.length).length} leads`,
    '',
    'Each photo name starts with its Lead ID; photos.csv lists every photo with the lead it belongs to.',
    `Card naming pattern: ${s.fileNamePattern}  (C<n> = card number, F = front, B = back, O = other)`,
    'The photos are the ones the app keeps (cut to the card, up to 1800 px), not the camera originals.'
  ].join('\r\n'));
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', comment: `Business Card Scanner (BCS) v${APP_VERSION} · ${APP_COPYRIGHT}` });
  return { name: `${base.replace(/^Leads_/, 'CardPhotos_')}.zip`, blob, count };
}

// v0.11: sharing and the version moved to small modules of their own, so screens that only share a file
// do not load the spreadsheet and ZIP code when the app starts
export { downloadBlob, shareOrDownload } from '../share';
// v0.10: export function downloadBlob(name: string, blob: Blob) {
// v0.10:   // v0.9: the preview page cannot download files, so it shows what the file holds
// v0.10:   if (DEMO) { void import('../../demo/ui').then((u) => u.showFile(name, blob)); return; }
// v0.10:   const url = URL.createObjectURL(blob);
// v0.10:   const a = document.createElement('a');
// v0.10:   a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
// v0.10:   setTimeout(() => URL.revokeObjectURL(url), 2000);
// v0.10: }
// v0.10: 
// v0.10: /** Use the phone's share sheet when available (good for WhatsApp/email from mobile). */
// v0.10: export async function shareOrDownload(name: string, blob: Blob) {
// v0.10:   if (DEMO) return downloadBlob(name, blob); // v0.9: preview build
// v0.10:   const file = new File([blob], name, { type: blob.type });
// v0.10:   const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
// v0.10:   if (nav.canShare?.({ files: [file] })) {
// v0.10:     try { await nav.share({ files: [file], title: name }); return; } catch { /* user cancelled -> fall back */ }
// v0.10:   }
// v0.10:   downloadBlob(name, blob);
// v0.10: }
