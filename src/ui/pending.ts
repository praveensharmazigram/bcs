// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// In-memory hand-off of captured media from the Capture hub to the lead form.
// (Phase 2 replaces this with the persistent job queue.)
import type { Side } from '../db/types';

export interface PendingMedia { cards: { blob: Blob; side: Side }[]; voice: { blob: Blob; durationSec: number }[] }
let pending: PendingMedia = { cards: [], voice: [] };

export const pendingMedia = {
  get: () => pending,
  addCard: (blob: Blob, side: Side = 'F') => { pending.cards.push({ blob, side }); },
  addVoice: (blob: Blob, durationSec: number) => { pending.voice.push({ blob, durationSec }); },
  take: () => { const p = pending; pending = { cards: [], voice: [] }; return p; },
  clear: () => { pending = { cards: [], voice: [] }; }
};
