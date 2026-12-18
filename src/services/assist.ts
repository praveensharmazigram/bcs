// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.5: AI assist. Finds lead details in notes and voice transcripts, fills empty fields when it is confident,
 * offers the rest as suggestions, and writes the lead summary (local language model when downloaded, otherwise
 * the rule-based summary). Everything runs on the device.
 */
import { db } from '../db/schema';
import type { Lead, CustomFieldDef, Settings, FieldSource } from '../db/types';
import { detectFromText, type Detection, type DetectContext } from '../parse/noteDetector';
import { extractiveSummary, keyLine, stripNoteLabel } from '../parse/summary';
import { getSettings } from './settings';
import { normalizePhone, splitName, normalizeEmail } from './normalize';
import { saveLead, getLead, applyChanges } from '../db/repos/leads';
import { isAiReady, llmSummary } from './localAi';
import { fieldLive } from '../sync/lists'; // v0.15: removed custom fields are kept only as markers

/** Confidence needed before a detection fills an empty field by itself. */
export const AUTO_FILL_MIN = 0.75;

export async function detectContext(s?: Settings, defs?: CustomFieldDef[]): Promise<DetectContext> {
  const settings = s ?? (await getSettings());
  const picklists = Object.fromEntries((await db.picklists.toArray()).map((p) => [p.key, p.values]));
  return { picklists, defs: defs ?? (await db.fieldDefs.toArray().then((a) => a.filter(fieldLive))), defaultCountry: settings.defaultCountry };
}

/** All note text of a lead, oldest first, with voice-file labels removed. */
export async function leadNotesText(leadId: string): Promise<string[]> {
  const notes = (await db.notes.where('leadId').equals(leadId).toArray()).filter((n) => !n.deleted).sort((a, b) => a.createdAt - b.createdAt);
  return notes.map((n) => stripNoteLabel(n.text)).filter((t) => t.trim());
}

export function isFieldEmpty(l: Lead, field: string): boolean {
  if (field === 'emails') return !l.emails.length;
  if (field === 'phones') return !l.phones.length;
  if (field === 'websites') return !l.websites.length;
  if (field.startsWith('cf.')) {
    const v = l.customFields[field.slice(3)];
    return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
  }
  if (field.startsWith('fact.')) return true;
  return !(l as unknown as Record<string, unknown>)[field];
}

/** True when the lead already holds this detected value, so there is nothing to suggest. */
export function alreadyHas(l: Lead, d: Detection): boolean {
  const vals = Array.isArray(d.value) ? d.value.map(String) : [String(d.value)];
  if (d.field === 'emails') return vals.every((v) => l.emails.some((e) => e.value === v));
  if (d.field === 'phones') return vals.every((v) => l.phones.some((p) => p.display === v));
  if (d.field === 'websites') return vals.every((v) => l.websites.includes(v));
  if (d.field.startsWith('fact.')) return false;
  const cur = d.field.startsWith('cf.') ? l.customFields[d.field.slice(3)] : (l as unknown as Record<string, unknown>)[d.field];
  if (Array.isArray(cur)) return vals.every((v) => (cur as unknown[]).map(String).includes(v));
  return cur !== undefined && cur !== null && String(cur).toLowerCase() === vals.join(', ').toLowerCase();
}

/** Put one detection into a lead (returns a new object). Facts with no field are left out. */
export function applyDetection(l: Lead, d: Detection, from: FieldSource, defaultCountry: string): Lead {
  const src = { ...l.fieldSources, [d.field.startsWith('cf.') ? d.field : d.field]: { from, confidence: d.confidence } };
  const list = (Array.isArray(d.value) ? d.value : [d.value]).map(String);
  switch (d.field) {
    case 'emails': {
      const add = list.map(normalizeEmail).filter((e): e is string => !!e && !l.emails.some((x) => x.value === e));
      return { ...l, emails: [...l.emails, ...add.map((value, i) => ({ value, primary: !l.emails.length && i === 0 }))], fieldSources: src };
    }
    case 'phones': {
      const add = list.map((p) => normalizePhone(p, defaultCountry)).filter((p): p is NonNullable<typeof p> => !!p && !l.phones.some((x) => x.e164 === p.e164));
      return { ...l, phones: [...l.phones, ...add.map((p, i) => ({ ...p, primary: !l.phones.length && i === 0 }))], fieldSources: src };
    }
    case 'websites':
      return { ...l, websites: [...new Set([...l.websites, ...list])], fieldSources: src };
    case 'fullName':
      return { ...l, ...splitName(list[0]), fieldSources: src };
    default:
      if (d.field.startsWith('fact.')) return l;
      if (d.field.startsWith('cf.')) return { ...l, customFields: { ...l.customFields, [d.field.slice(3)]: d.value }, fieldSources: src };
      return { ...l, [d.field]: list.join(', '), fieldSources: src };
  }
}

/** Detections that would add something new to the lead, best first. */
export function newSuggestions(l: Lead, dets: Detection[]): Detection[] {
  return dets.filter((d) => !d.field.startsWith('fact.') && !alreadyHas(l, d)).sort((a, b) => b.confidence - a.confidence);
}

/** Write a summary: the local language model when it is downloaded, otherwise the rule-based one. */
export async function writeSummary(notes: string[], dets: Detection[]): Promise<{ text: string; from: FieldSource }> {
  if (!notes.length) return { text: '', from: 'note' };
  if (await isAiReady('summary').catch(() => false)) {
    try {
      const head = keyLine(dets);
      const body = await llmSummary(notes.join('\n'), head);
      if (body.length > 20) return { text: [head && head + '.', body].filter(Boolean).join('\n'), from: 'ai' };
    } catch { /* fall back below */ }
  }
  return { text: extractiveSummary(notes, dets), from: 'note' };
}

/**
 * After a note or transcript is added: fill empty fields from what was said and refresh the automatic summary.
 * A field the user typed is never changed, and a summary the user wrote is kept.
 * Returns the fields that were filled.
 */
export async function autoFill(leadId: string, from: FieldSource = 'note'): Promise<string[]> {
  const s = await getSettings();
  const lead = await getLead(leadId);
  if (!lead || lead.deleted) return [];
  const notes = await leadNotesText(leadId);
  if (!notes.length) return [];
  const ctx = await detectContext(s);
  const dets = detectFromText(notes.join('\n'), ctx);
  let l = lead;
  const filled: string[] = [];
  if (s.autoFillFromNotes !== false) {
    for (const d of dets) {
      if (d.field.startsWith('fact.') || d.confidence < AUTO_FILL_MIN || !isFieldEmpty(l, d.field)) continue;
      l = applyDetection(l, d, from, s.defaultCountry);
      filled.push(d.field);
    }
  }
  const sumSrc = l.fieldSources.summary?.from;
  if (s.autoSummary && (!l.summary || (sumSrc && sumSrc !== 'manual'))) {
    const sum = await writeSummary(notes, dets);
    if (sum.text && sum.text !== l.summary) {
      l = { ...l, summary: sum.text, fieldSources: { ...l.fieldSources, summary: { from: sum.from } } };
      filled.push('summary');
    }
  }
  if (!filled.length) return [];
  // v0.7: writing the summary can take a while; put only these changes on the newest copy of the lead
  const latest = await getLead(leadId);
  if (!latest || latest.deleted) return [];
  l = applyChanges(lead, l, latest);
  // the new details may match another lead; keep the lead as it is and let the duplicate check flag it later
  const res = await saveLead(l);
  if (res.status === 'duplicate') {
    // v0.6: const contactFree = { ...l, emails: lead.emails, phones: lead.phones };
    const contactFree = { ...l, emails: latest.emails, phones: latest.phones };
    await saveLead(contactFree, { force: true });
    return filled.filter((f) => f !== 'emails' && f !== 'phones');
  }
  return filled;
}
