// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { db, LeadDB } from '../schema';
import type { Lead, Note, Card, VoiceNote, Side, DuplicateLog, CustomFieldDef } from '../types';
import { uid } from '../../utils/id';
import { computeKeys } from '../../services/normalize';
import { nextLeadId, cardCode, cardFileName, voiceFileName } from '../../services/leadId';
import { getSettings, actor } from '../../services/settings';
import { findDuplicates, type DupMatch } from '../../services/dup';
import { missingFields } from '../../services/missing';
import { fieldLive } from '../../sync/lists'; // v0.15: removed custom fields are kept only as markers
import { applySourceRule } from '../../services/sourceRules';
import { resequence } from '../../sync/engine'; // v0.20: renumber after a card or voice note is deleted

export function emptyLead(): Lead {
  return {
    id: '', leadId: '', createdAt: 0, updatedAt: 0, createdBy: '', updatedBy: '',
    emails: [], phones: [], websites: [], tags: [], customFields: {}, fieldSources: {}, missingFields: [],
    emailKeys: [], phoneKeys: [], deleted: 0
  };
}

export type SaveResult =
  | { status: 'saved'; lead: Lead; possible: DupMatch[] }
  | { status: 'duplicate'; matches: DupMatch[] };

/**
 * Create or update a lead. New leads run through the duplicate engine:
 * - exact match + mode block/warn -> returns 'duplicate' unless force=true
 * - strong match + mode block/warn -> returns 'duplicate' unless force=true
 * - weak matches are returned as 'possible' with a saved lead
 */
export async function saveLead(draft: Lead, opts: { force?: boolean } = {}, d: LeadDB = db): Promise<SaveResult> {
  const s = await getSettings(d);
  const defs: CustomFieldDef[] = await d.fieldDefs.toArray().then((a) => a.filter(fieldLive));
  const now = Date.now();
  const who = actor(s);
  // v0.14: let lead = computeKeys({ ...draft });
  // v0.15: empty Quality / Lead Status follow the Lead Source table in Settings
  // v0.15: let lead = computeKeys(applySourceRule({ ...draft }, s.sourceRules));
  // v0.17: Lead Source rules are off (owner: not needed); Quality stays what was picked
  void applySourceRule;
  let lead = computeKeys({ ...draft });
  if (!lead.eventName && s.currentEvent && !lead.id) lead.eventName = s.currentEvent;
  lead.missingFields = missingFields(lead, s, defs);

  const matches = await findDuplicates(lead, d);
  const blocking = matches.filter((m) => m.type === 'exact' || m.type === 'strong');
  if (!lead.id && blocking.length && !opts.force) return { status: 'duplicate', matches };
  if (lead.id && matches.some((m) => m.type === 'exact') && !opts.force) return { status: 'duplicate', matches };

  if (!lead.id) {
    lead = { ...lead, id: uid(), leadId: await nextLeadId(d), createdAt: now, createdBy: who };
    if (opts.force) {
      for (const m of blocking) await logDup(lead.leadId, m.lead.leadId, m.type, m.score, 'kept-both', d);
    }
  }
  lead = { ...lead, updatedAt: now, updatedBy: who, deleted: 0 };
  await d.leads.put(lead);
  return { status: 'saved', lead, possible: matches.filter((m) => m.type === 'weak') };
}

/**
 * v0.7: put the changes made between two copies of a lead onto the newest stored copy. Used when work took a while
 * (a summary written by the on-device AI, for example), so a teammate's change saved meanwhile is not undone.
 */
export function applyChanges(before: Lead, after: Lead, onto: Lead): Lead {
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const out = { ...onto } as unknown as Record<string, unknown>;
  const A = after as unknown as Record<string, unknown>, B = before as unknown as Record<string, unknown>;
  const PER_KEY = ['customFields', 'address', 'fieldSources'];
  for (const k of Object.keys({ ...A, ...B })) {
    if (['clocks', 'updatedAt', 'updatedBy'].includes(k)) continue;
    if (PER_KEY.includes(k)) {
      const a = (A[k] ?? {}) as Record<string, unknown>, b = (B[k] ?? {}) as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...((out[k] ?? {}) as Record<string, unknown>) };
      for (const sub of Object.keys({ ...a, ...b })) if (!same(a[sub], b[sub])) { if (a[sub] === undefined) delete merged[sub]; else merged[sub] = a[sub]; }
      out[k] = merged;
    } else if (!same(A[k], B[k])) out[k] = A[k];
  }
  return out as unknown as Lead;
}

export async function logDup(a: string, b: string, type: DuplicateLog['matchType'], score: number, action: DuplicateLog['action'], d: LeadDB = db) {
  const s = await getSettings(d);
  await d.dupLog.put({ id: uid(), leadIdA: a, leadIdB: b, matchType: type, score, action, by: actor(s), at: Date.now() });
}

export async function getLead(leadId: string, d: LeadDB = db) {
  return d.leads.where('leadId').equals(leadId).first();
}

export async function softDelete(leadId: string, d: LeadDB = db) {
  const l = await getLead(leadId, d);
  if (l) await d.leads.put({ ...l, deleted: 1, updatedAt: Date.now() });
}

export async function addNote(leadId: string, text: string, kind: Note['kind'] = 'typed', d: LeadDB = db): Promise<Note> {
  const s = await getSettings(d);
  const now = Date.now();
  const n: Note = { id: uid(), leadId, text: text.trim(), kind, createdAt: now, updatedAt: now, createdBy: actor(s), updatedBy: actor(s) };
  await d.notes.put(n);
  await touch(leadId, d);
  return n;
}

export async function addCard(leadId: string, blob: Blob, side: Side = 'F', extra: Partial<Card> = {}, d: LeadDB = db): Promise<Card> {
  const s = await getSettings(d);
  const lead = await getLead(leadId, d);
  const existing = await d.cards.where('leadId').equals(leadId).toArray();
  const n = existing.length + 1;
  const now = Date.now();
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const c: Card = {
    id: uid(), leadId, cardCode: cardCode(leadId, n, side), side, seq: n, blob,
    fileName: cardFileName(s.fileNamePattern, { leadId, company: lead?.company, name: lead?.fullName, n, side, event: lead?.eventName }, ext),
    createdAt: now, updatedAt: now, createdBy: actor(s), updatedBy: actor(s), ...extra
  };
  await d.cards.put(c);
  await touch(leadId, d);
  return c;
}

/** Re-apply the naming pattern after name/company change so exported files stay in sync. */
export async function renameCards(leadId: string, d: LeadDB = db) {
  const s = await getSettings(d);
  const lead = await getLead(leadId, d);
  const cards = await d.cards.where('leadId').equals(leadId).toArray();
  for (const c of cards) {
    const ext = c.fileName.split('.').pop() || 'jpg';
    const fileName = cardFileName(s.fileNamePattern, { leadId, company: lead?.company, name: lead?.fullName, n: c.seq, side: c.side, event: lead?.eventName }, ext);
    if (fileName !== c.fileName) await d.cards.put({ ...c, fileName });
  }
}

export async function addVoice(leadId: string, blob: Blob, durationSec?: number, d: LeadDB = db): Promise<VoiceNote> {
  const s = await getSettings(d);
  const n = (await d.voice.where('leadId').equals(leadId).count()) + 1;
  const now = Date.now();
  const v: VoiceNote = {
    // v0.9: id: uid(), leadId, seq: n, blob, durationSec, status: 'saved', fileName: voiceFileName(leadId, n, blob.type.includes('mp4') ? 'm4a' : 'webm'),
    id: uid(), leadId, seq: n, blob, durationSec, status: 'saved', fileName: voiceFileName(leadId, n, blob.type.includes('mp4') ? 'm4a' : blob.type.includes('wav') ? 'wav' : 'webm'),
    createdAt: now, updatedAt: now, createdBy: actor(s), updatedBy: actor(s)
  };
  await d.voice.put(v);
  await touch(leadId, d);
  return v;
}

/** v0.20: where a deleted card, voice note or note goes. A plain delete would come back from a teammate's phone
 *  (sync keeps the newest copy), so the record is moved off its lead, marked deleted and its file emptied. */
export const DELETED_PREFIX = '~deleted:';
export const isGone = (r: { deleted?: 0 | 1; leadId?: string }) => r.deleted === 1 || !!r.leadId?.startsWith(DELETED_PREFIX);

export async function deleteCard(id: string, d: LeadDB = db) {
  const c = await d.cards.get(id);
  if (!c || isGone(c)) return;
  const s = await getSettings(d);
  await d.cards.put({ ...c, leadId: DELETED_PREFIX + c.leadId, cardCode: 'del:' + c.id, deleted: 1, blob: new Blob([]), thumb: undefined, dHash: undefined, updatedAt: Date.now(), updatedBy: actor(s) });
  await resequenceLead(c.leadId, d);
  await touch(c.leadId, d);
}

export async function deleteVoice(id: string, d: LeadDB = db) {
  const v = await d.voice.get(id);
  if (!v || isGone(v)) return;
  const s = await getSettings(d);
  const now = Date.now();
  await d.voice.put({ ...v, leadId: DELETED_PREFIX + v.leadId, deleted: 1, blob: new Blob([]), status: 'saved', updatedAt: now, updatedBy: actor(s) });
  // its transcript note goes too
  const n = v.noteId ? await d.notes.get(v.noteId) : undefined;
  if (n && !isGone(n)) await d.notes.put({ ...n, leadId: DELETED_PREFIX + n.leadId, deleted: 1, updatedAt: now, updatedBy: actor(s) });
  await resequenceLead(v.leadId, d);
  await touch(v.leadId, d);
}

// number the remaining cards and voice notes again (1, 2, 3…), the same way sync does
async function resequenceLead(leadId: string, d: LeadDB) {
  await resequence(d, leadId);
}

async function touch(leadId: string, d: LeadDB) {
  const l = await getLead(leadId, d);
  if (l) await d.leads.put({ ...l, updatedAt: Date.now() });
}

/**
 * Merge `loser` into `winner`. `picks` chooses scalar fields from the loser; multi-value fields are unioned.
 * Loser stays as a tombstone with duplicateOf = winner.leadId (never hard-deleted).
 */
export async function mergeLeads(winnerLeadId: string, loserLeadId: string, picks: string[] = [], d: LeadDB = db): Promise<Lead> {
  const final = await mergeLeadsTx(winnerLeadId, loserLeadId, picks, d);
  // v0.7: number the cards and voice notes the same way every linked phone does (by when each was taken)
  const { resequence } = await import('../../sync/engine');
  await resequence(d, final.leadId);
  return final;
}

async function mergeLeadsTx(winnerLeadId: string, loserLeadId: string, picks: string[], d: LeadDB): Promise<Lead> {
  return d.transaction('rw', [d.leads, d.cards, d.notes, d.voice, d.dupLog, d.settings], async () => {
    const w = await getLead(winnerLeadId, d);
    const l = await getLead(loserLeadId, d);
    if (!w || !l) throw new Error('Lead not found');
    const merged: Lead = { ...w };
    const rec = merged as unknown as Record<string, unknown>;
    for (const k of picks) rec[k] = (l as unknown as Record<string, unknown>)[k];
    // fill blanks from the loser
    for (const [k, v] of Object.entries(l)) {
      if (['id', 'leadId', 'createdAt', 'createdBy', 'deleted', 'duplicateOf'].includes(k)) continue;
      if ((rec[k] === undefined || rec[k] === '') && v !== undefined && v !== '') rec[k] = v;
    }
    const uniqBy = <T,>(arr: T[], key: (x: T) => string) => { const seen = new Set<string>(); return arr.filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); };
    merged.emails = uniqBy([...w.emails, ...l.emails], (e) => e.value);
    merged.phones = uniqBy([...w.phones, ...l.phones], (p) => p.e164);
    merged.websites = [...new Set([...w.websites, ...l.websites])];
    merged.tags = [...new Set([...w.tags, ...l.tags])];
    merged.customFields = { ...l.customFields, ...w.customFields, ...Object.fromEntries(picks.filter((p) => p.startsWith('cf.')).map((p) => [p.slice(3), l.customFields[p.slice(3)]])) };
    const final = computeKeys({ ...merged, updatedAt: Date.now() });
    await d.leads.put(final);
    await d.leads.put({ ...l, duplicateOf: w.leadId, deleted: 1, updatedAt: Date.now() });
    // move child records; renumber cards after the winner's
    const wCards = await d.cards.where('leadId').equals(w.leadId).count();
    const lCards = await d.cards.where('leadId').equals(l.leadId).sortBy('seq');
    const s = await getSettings(d);
    let n = wCards;
    for (const c of lCards) {
      n += 1;
      const ext = c.fileName.split('.').pop() || 'jpg';
      // v0.7: updatedAt changes too, so linked phones hear that the card moved
      await d.cards.put({ ...c, leadId: w.leadId, updatedAt: Date.now(), seq: n, cardCode: cardCode(w.leadId, n, c.side), fileName: cardFileName(s.fileNamePattern, { leadId: w.leadId, company: final.company, name: final.fullName, n, side: c.side, event: final.eventName }, ext) });
    }
    // v0.6: await d.notes.where('leadId').equals(l.leadId).modify({ leadId: w.leadId });
    await d.notes.where('leadId').equals(l.leadId).modify({ leadId: w.leadId, updatedAt: Date.now() });
    let vn = await d.voice.where('leadId').equals(w.leadId).count();
    for (const v of await d.voice.where('leadId').equals(l.leadId).sortBy('seq')) {
      vn += 1;
      await d.voice.put({ ...v, leadId: w.leadId, updatedAt: Date.now(), seq: vn, fileName: voiceFileName(w.leadId, vn, v.fileName.split('.').pop()) });
    }
    await logDup(w.leadId, l.leadId, 'strong', 1, 'merged', d);
    return final;
  });
}
