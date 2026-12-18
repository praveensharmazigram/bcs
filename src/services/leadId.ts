// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { db, LeadDB } from '../db/schema';
import { slugify } from '../utils/slug';
import type { Settings, Side } from '../db/types';

export function yymmdd(d = new Date()): string {
  return `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export function formatLeadId(prefix: string, date: string, device: string, seq: number): string {
  const p = slugify(prefix || 'LD', 8).toUpperCase();
  return `${p}-${date}-${device.toUpperCase()}-${String(seq).padStart(4, '0')}`;
}

/** Issue the next lead id: PREFIX-YYMMDD-DEVICE-SEQ. Unique across devices thanks to the device code. */
export async function nextLeadId(d: LeadDB = db, now = new Date()): Promise<string> {
  return d.transaction('rw', d.settings, d.leads, async () => {
    const s = (await d.settings.get('settings')) as Settings;
    const today = yymmdd(now);
    let seq = s.seqDate === today ? s.seq : 0;
    let id: string;
    // loop guards against a restored backup that already holds the next number
    do {
      seq += 1;
      id = formatLeadId(s.leadIdPrefix, today, s.deviceCode, seq);
    } while (await d.leads.where('leadId').equals(id).count());
    await d.settings.put({ ...s, seqDate: today, seq });
    return id;
  });
}

export function cardCode(leadId: string, n: number, side: Side): string {
  return `${leadId}-C${n}${side}`;
}

/** Build a card / media file name from the pattern in Settings. */
export function cardFileName(
  pattern: string,
  v: { leadId: string; company?: string; name?: string; n: number; side: Side; event?: string; date?: string },
  ext = 'jpg'
): string {
  const base = (pattern || '{leadId}_{company}_{name}_C{n}{side}')
    .replace(/\{leadId\}/g, v.leadId)
    .replace(/\{company\}/g, slugify(v.company))
    .replace(/\{name\}/g, slugify(v.name))
    .replace(/\{n\}/g, String(v.n))
    .replace(/\{side\}/g, v.side)
    .replace(/\{event\}/g, slugify(v.event))
    .replace(/\{date\}/g, v.date ?? yymmdd());
  return `${base}.${ext}`;
}

export function voiceFileName(leadId: string, n: number, ext = 'webm'): string {
  return `${leadId}_V${n}.${ext}`;
}
