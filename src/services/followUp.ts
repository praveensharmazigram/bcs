// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.13: the quick step right after a scan. Everything is written to the scan's draft the moment it is typed,
 * tapped or recorded, so nothing is lost if the sheet is closed, the app is switched away or the phone kills it.
 * A group photo is split into one draft per card while the step may still be open, so every write also goes to
 * the drafts cut from it (parentId), and they copy what was already saved when they are made.
 */
import { db } from '../db/schema';
import type { Draft, FollowUp, FollowItem } from '../db/types';

/** The draft and the drafts cut from it (a batch photo). */
async function targets(draftId: string): Promise<Draft[]> {
  const self = await db.drafts.get(draftId);
  const kids = await db.drafts.where('parentId').equals(draftId).toArray();
  return self ? [self, ...kids] : kids;
}

export async function saveFollowUp(draftId: string, patch: Partial<FollowUp>): Promise<boolean> {
  const all = await targets(draftId);
  await db.transaction('rw', db.drafts, async () => {
    for (const d of all) await db.drafts.update(d.id, { followUp: { ...(d.followUp ?? {}), ...patch } });
  });
  return all.length > 0;
}

/** A voice note still being recorded: replaces the last saved part. */
export async function savePartialVoice(draftId: string, blob: Blob, durationSec: number) {
  const all = await targets(draftId);
  for (const d of all) await db.drafts.update(d.id, { voicePartial: { blob, durationSec } });
}

/** A finished voice note: added to the draft's voice notes, and the partial copy is dropped. */
export async function addFollowVoice(draftId: string, blob: Blob, durationSec: number) {
  const all = await targets(draftId);
  await db.transaction('rw', db.drafts, async () => {
    for (const d of all) await db.drafts.update(d.id, { voice: [...(d.voice ?? []), { blob, durationSec }], voicePartial: undefined });
  });
}

/** What a draft carries into a new lead: the finished voice notes plus any recording cut short. */
export function draftVoice(d: Draft): { blob: Blob; durationSec: number }[] {
  return [...(d.voice ?? []), ...(d.voicePartial?.blob?.size ? [d.voicePartial] : [])];
}

/** Which of the four details were left out. */
export function skippedItems(f: FollowUp | undefined, voices: number): FollowItem[] {
  const out: FollowItem[] = [];
  if (!f?.note?.trim()) out.push('note');
  if (!voices) out.push('voice');
  if (!f?.quality) out.push('quality');
  if (!f?.type) out.push('type');
  return out;
}

export const FOLLOW_LABELS: Record<string, string> = { note: 'a note', voice: 'a voice note', quality: 'lead quality', type: 'opportunity type' };

/** v0.15: scans whose quick step is open right now. They are not turned into leads until it closes, so every
 *  answer, typed or recorded, lands in the draft first and goes into the lead with it. */
const openSteps = new Set<string>();
export function followOpen(draftId: string, open: boolean) { if (open) openSteps.add(draftId); else openSteps.delete(draftId); }
export function isFollowOpen(d: Draft): boolean { return openSteps.has(d.id) || (!!d.parentId && openSteps.has(d.parentId)); }
