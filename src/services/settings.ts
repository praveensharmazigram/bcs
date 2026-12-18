// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { db, LeadDB } from '../db/schema';
import type { Settings, Picklist } from '../db/types';
import { randomCode } from '../utils/id';

/** Region from the device locale, e.g. "en-IN" -> "IN". Nothing org-specific is hard-coded. */
export function localeCountry(): string {
  const langs = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
  for (const l of langs) {
    const m = /[-_]([A-Za-z]{2})\b/.exec(l || '');
    if (m) return m[1].toUpperCase();
  }
  return '';
}

export const DEFAULT_EXPORT_COLUMNS = [
  'leadId', 'fullName', 'firstName', 'lastName', 'title', 'company', 'email1', 'email2', 'mobile', 'workPhone',
  'otherPhones', 'website', 'linkedin', 'city', 'state', 'country', 'leadQuality', 'opportunityType', 'status',
  'source', 'eventName', 'tags', 'summary', 'latestNote', '*custom', 'cardFiles', 'createdAt', 'createdBy',
  // v0.10: 'updatedAt', 'duplicateOf'
  'updatedAt', 'updatedBy', 'duplicateOf'
];

export function defaultSettings(): Settings {
  return {
    id: 'settings',
    orgName: '',
    leadIdPrefix: 'LD',
    defaultCountry: localeCountry(),
    deviceCode: randomCode(4),
    deviceName: '',
    userName: '',
    currentEvent: '',
    autoSummary: true,
    autoTranscribe: true,
    modelProfile: 'lite',
    autoFillFromNotes: true, // v0.5
    smartScan: 'auto', // v0.5
    duplicateMode: 'block',
    requiredFields: ['fullName', 'company', 'contact'],
    fileNamePattern: '{leadId}_{company}_{name}_C{n}{side}',
    exportColumns: DEFAULT_EXPORT_COLUMNS,
    seqDate: '',
    seq: 0
  };
}

/** Starter dropdown values; every list is editable in Settings. */
export const DEFAULT_PICKLISTS: Picklist[] = [
  { key: 'leadQuality', values: ['Hot', 'Warm', 'Cold'] },
  { key: 'opportunityType', values: ['New Business', 'Partnership', 'Upsell', 'Renewal', 'Vendor', 'Other'] },
  { key: 'status', values: ['New', 'Contacted', 'Qualified', 'Proposal', 'Won', 'Lost'] },
  { key: 'source', values: ['Event', 'Meeting', 'Referral', 'Walk-in', 'Website', 'Other'] }
];

export async function ensureSetup(d: LeadDB = db): Promise<Settings> {
  let s = await d.settings.get('settings');
  if (!s) {
    s = defaultSettings();
    await d.settings.put(s);
  }
  if ((await d.picklists.count()) === 0) await d.picklists.bulkPut(DEFAULT_PICKLISTS);
  return s;
}

export async function getSettings(d: LeadDB = db): Promise<Settings> {
  return (await d.settings.get('settings')) ?? ensureSetup(d);
}

export async function saveSettings(patch: Partial<Settings>, d: LeadDB = db): Promise<Settings> {
  const s = { ...(await getSettings(d)), ...patch, id: 'settings' as const };
  await d.settings.put(s);
  return s;
}

export function actor(s: Settings): string {
  return s.userName || s.deviceName || s.deviceCode;
}
