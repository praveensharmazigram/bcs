// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../src/db/schema';
import { ensureSetup, DEFAULT_PICKLISTS } from '../src/services/settings';
import { autoSaveReady, readable } from '../src/services/autoLead';
import { followOpen } from '../src/services/followUp';
import type { Draft } from '../src/db/types';

const draft = (id: string, fields: Draft['fields'], extra: Partial<Draft> = {}): Draft => ({
  id, createdAt: Date.now(), updatedAt: Date.now(), kind: 'card', status: 'ready', sources: [],
  cards: [{ blob: new Blob(['x'], { type: 'image/jpeg' }), side: 'F' }], fields, ...extra
});

describe('v0.15: scans become leads by themselves', () => {
  it('saves a readable scan as a lead with its note, source and quality, and removes the draft', async () => {
    await ensureSetup();
    await db.drafts.add(draft('d1', { fullName: 'Asha Rao', company: 'Kite Labs', emails: [{ value: 'asha@kite.in' }] }, { followUp: { note: 'Wants pricing', type: 'Partnership', doneAt: 1 } }));
    expect(await autoSaveReady()).toBe(1);
    expect(await db.drafts.get('d1')).toBeUndefined();
    const lead = (await db.leads.toArray()).find((l) => l.fullName === 'Asha Rao')!;
    expect(lead.source).toBe('Event');
    // v0.15: expect(lead.leadQuality).toBe('Warm'); // from the Lead Source table
    expect(lead.leadQuality).toBeUndefined(); // v0.17: no Lead Source rules: Quality stays empty until picked
    expect(lead.opportunityType).toBe('Partnership');
    expect(await db.notes.where('leadId').equals(lead.leadId).count()).toBe(1);
    expect(await db.cards.where('leadId').equals(lead.leadId).count()).toBe(1);
  });

  it('keeps unreadable scans and duplicates in Review with a reason', async () => {
    await db.drafts.add(draft('d2', {}));
    await db.drafts.add(draft('d3', { fullName: 'Asha Rao', company: 'Kite Labs', emails: [{ value: 'asha@kite.in' }] }));
    await autoSaveReady();
    expect((await db.drafts.get('d2'))?.hold).toMatch(/Could not read/);
    expect((await db.drafts.get('d3'))?.hold).toMatch(/Matches Asha Rao/);
    expect(readable({ phones: [{ e164: '+1', display: '+1', type: 'mobile' }] })).toBe(true);
  });

  it('waits while the quick step after the scan is open', async () => {
    await db.drafts.add(draft('d4', { company: 'Open Step Ltd' }));
    followOpen('d4', true);
    await autoSaveReady();
    expect(await db.drafts.get('d4')).toBeDefined();
    followOpen('d4', false);
    await autoSaveReady();
    expect(await db.drafts.get('d4')).toBeUndefined();
  });

  it('starts with the Card Scanner dropdown values', () => {
    expect(DEFAULT_PICKLISTS.find((p) => p.key === 'leadQuality')?.values).toEqual(['Hot', 'Warm', 'Cool', 'Dead']);
    expect(DEFAULT_PICKLISTS.find((p) => p.key === 'opportunityType')?.values).toEqual(['Partnership', 'Direct Client']);
    expect(DEFAULT_PICKLISTS.find((p) => p.key === 'source')?.values[0]).toBe('Book A Demo');
  });
});
