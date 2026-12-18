// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: a card that has been read becomes a lead by itself, in the background (no Review step).
 * It waits only while its quick step (note, voice, quality, type) is still open, so nothing typed or recorded is lost.
 * A scan stays in Review, with the reason, when it cannot be trusted alone:
 * nothing readable was found, it matches a saved lead, or the same card photo was saved before.
 * The draft is removed only after the lead, its card photos, voice notes and note are all saved.
 */
import { db } from '../db/schema';
import type { Draft, Lead } from '../db/types';
import { emptyLead, saveLead, addCard, addVoice, addNote, logDup } from '../db/repos/leads';
import { getSettings, DEFAULT_SOURCE } from './settings';
import { draftVoice, isFollowOpen } from './followUp';
import { autoFill } from './assist';

let running = false;
let again = false;

/** Did the reading find anything a person could follow up? */
export function readable(f: Partial<Lead> | undefined): boolean {
  return !!(f && (f.fullName?.trim() || f.company?.trim() || f.emails?.length || f.phones?.length));
}

/** The lead a draft makes, the same way the form makes it from a scan. */
export function leadFromDraft(d: Draft): Lead {
  const f = d.fields ?? {};
  const fu = d.followUp;
  const picked: Partial<Lead> = {};
  if (fu?.quality) picked.leadQuality = fu.quality;
  if (fu?.type) picked.opportunityType = fu.type;
  const l = emptyLead();
  return {
    ...l, ...f, ...picked,
    source: f.source || DEFAULT_SOURCE,
    ...(fu ? { followSkip: fu.skipped ?? ['note', 'voice', 'quality', 'type'] } : {}),
    fieldSources: { ...l.fieldSources, ...(f.fieldSources ?? {}), ...Object.fromEntries(Object.keys(picked).map((k) => [k, { from: 'manual' as const }])) }
  } as Lead;
}

async function hold(d: Draft, why: string) {
  if (d.hold !== why) await db.drafts.update(d.id, { hold: why, updatedAt: Date.now() });
}

/** Save one ready draft as a lead. Returns the new lead id, or '' when it stays in Review. */
export async function saveDraftAsLead(d: Draft): Promise<string> {
  if (!readable(d.fields)) { await hold(d, d.kind === 'qr' ? 'This code holds no contact details.' : 'Could not read a name, company, email or phone. Retake the photo or type the details.'); return ''; }
  const same = d.cards.find((c) => c.sameAsLeadId && !c.sameAsLeadId.startsWith('draft:'))?.sameAsLeadId;
  if (same) { await hold(d, `This card photo looks already saved on ${same}.`); return ''; }
  const res = await saveLead(leadFromDraft(d));
  if (res.status === 'duplicate') {
    const m = res.matches[0];
    await hold(d, `Matches ${m.lead.fullName || m.lead.company || 'a saved lead'} (${m.lead.leadId}). Open it to merge or keep both.`);
    return '';
  }
  const id = res.lead.leadId;
  for (const c of d.cards) await addCard(id, c.blob, c.side, { thumb: c.thumb, ocrText: c.ocrText, dHash: c.dHash, scanEngine: d.engine });
  const fresh = (await db.drafts.get(d.id)) ?? d; // a voice note finished a moment ago is kept too
  for (const v of draftVoice(fresh)) await addVoice(id, v.blob, v.durationSec);
  const note = fresh.followUp?.note?.trim();
  if (note) await addNote(id, note);
  for (const m of res.possible) await logDup(id, m.lead.leadId, 'weak', m.score, 'kept-both');
  await db.drafts.delete(d.id);
  await autoFill(id, 'note').catch(() => undefined);
  return id;
}

/** Turn every ready scan into a lead (when Settings allow it). Safe to call often. */
export async function autoSaveReady(): Promise<number> {
  if (running) { again = true; return 0; }
  running = true;
  let n = 0;
  try {
    do {
      again = false;
      const s = await getSettings();
      if (s.autoSaveScans === false) break;
      const ready = await db.drafts.where('status').equals('ready').sortBy('createdAt');
      for (const d of ready) {
        if (isFollowOpen(d) || d.kind === 'batch-source') continue;
        try { if (await saveDraftAsLead(d)) n++; } catch (e) { await hold(d, 'Could not save by itself: ' + String((e as Error)?.message ?? e)); }
      }
    } while (again);
  } finally { running = false; }
  return n;
}
