import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../src/db/schema';
import { saveFollowUp, savePartialVoice, addFollowVoice, draftVoice, skippedItems } from '../src/services/followUp';
import type { Draft } from '../src/db/types';

/** v0.13: answers after a scan are saved at once, reach cards cut from a group photo, and a cut-short recording is kept */
const mk = (id: string, parentId?: string): Draft => ({ id, createdAt: 1, updatedAt: 1, kind: parentId ? 'card' : 'batch-source', status: 'processing', sources: [], cards: [], parentId });

describe('follow-up after a scan', () => {
  it('saves each answer to the scan and to the cards cut from it', async () => {
    await db.drafts.bulkPut([mk('p'), mk('c1', 'p'), mk('c2', 'p')]);
    await saveFollowUp('p', { quality: 'Hot' });
    await saveFollowUp('p', { note: 'budget 10 lakh' });
    for (const id of ['p', 'c1', 'c2']) expect((await db.drafts.get(id))?.followUp).toMatchObject({ quality: 'Hot', note: 'budget 10 lakh' });
    // the group photo is removed once split: later answers still reach the cards
    await db.drafts.delete('p');
    await saveFollowUp('p', { type: 'Upsell' });
    expect((await db.drafts.get('c1'))?.followUp?.type).toBe('Upsell');
  });

  it('keeps a recording that was cut short, and swaps it for the finished one', async () => {
    await db.drafts.put(mk('v'));
    await savePartialVoice('v', new Blob(['ab']), 2);
    let d = (await db.drafts.get('v'))!;
    expect(draftVoice(d)).toHaveLength(1);
    await addFollowVoice('v', new Blob(['abcd']), 4);
    d = (await db.drafts.get('v'))!;
    expect(d.voicePartial).toBeUndefined();
    expect(draftVoice(d).map((x) => x.durationSec)).toEqual([4]);
  });

  it('lists what was skipped', () => {
    expect(skippedItems({ quality: 'Warm' }, 0)).toEqual(['note', 'voice', 'type']);
    expect(skippedItems({ quality: 'Warm', type: 'Other', note: 'x' }, 1)).toEqual([]);
  });
});
