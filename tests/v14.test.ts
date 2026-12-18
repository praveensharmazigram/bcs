import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../src/db/schema';
import { exportSyncFile, importSyncFile } from '../src/sync/file';
import { lockBlob, unlockBlob, isLocked, changesSince } from '../src/services/backup';
import { learnFromLead, applyFixes, topValues, learned, learnTranscript, applyTranscript, phrasesOf, topPhrases, resetLearning } from '../src/services/learn';
import type { Draft } from '../src/db/types';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('v0.14 backups', () => {
  it('locks a backup with a password and opens it only with that password', async () => {
    const plain = new Blob(['PK hello backup']);
    const locked = await lockBlob(plain, 'secret123');
    expect(await isLocked(locked)).toBe(true);
    expect(await isLocked(plain)).toBe(false);
    expect(await (await unlockBlob(locked, 'secret123')).text()).toBe('PK hello backup');
    await expect(unlockBlob(locked, 'wrong-pass')).rejects.toThrow(/Wrong password/);
  });

  it('keeps scans waiting in Review, with their photos, in a backup file', async () => {
    const d: Draft = { id: 'bk1', createdAt: 1, updatedAt: 1, kind: 'card', status: 'ready', sources: [], cards: [{ blob: new Blob(['img'], { type: 'image/jpeg' }), side: 'F' }], fields: { company: 'Acme' } as never, followUp: { note: 'call Friday' } };
    await db.drafts.put(d);
    expect(await changesSince(Date.now())).toBeGreaterThanOrEqual(1);
    const f = await exportSyncFile(db, undefined, { backup: true });
    expect(f.name).toMatch(/^BCS_backup_/);
    await db.drafts.clear();
    const r = await importSyncFile(f.blob);
    expect(r.changed.drafts).toBe(1);
    const back = await db.drafts.get('bk1');
    expect(back?.followUp?.note).toBe('call Friday');
    expect(back?.cards[0].blob).toBeInstanceOf(Blob);
    expect(await back!.cards[0].blob.text()).toBe('img');
    // a plain sync file leaves drafts out
    const s = await exportSyncFile(db);
    expect(s.name).toMatch(/^BCS_sync_/);
  });
});

describe('v0.14 learning', () => {
  it('fixes the same scanned reading the way it was corrected', async () => {
    await resetLearning();
    await learnFromLead({ company: 'Acme Private Limited', title: 'Sales Head' }, { company: 'Acme Pvt', title: 'Sales Head' });
    const r = await applyFixes({ company: 'ACME PVT', title: 'Sales Head' });
    expect(r.fields.company).toBe('Acme Private Limited');
    expect(r.changed).toEqual(['company']);
    expect(topValues(await learned(), 'company')).toContain('Acme Private Limited');
  });

  it('learns phrases and transcript words', async () => {
    expect(phrasesOf('Hot lead. send brochure, call next week')).toEqual(['Hot lead', 'send brochure', 'call next week']);
    await learnFromLead({}, undefined, 'send brochure. budget ok');
    await learnFromLead({}, undefined, 'Send brochure');
    expect(topPhrases(await learned(), '')).toContain('send brochure');
    expect(topPhrases(await learned(), 'please send brochure')).not.toContain('send brochure');
    await learnTranscript('meet the bee see team tomorrow', 'meet the BCS see team tomorrow');
    expect(await applyTranscript('the bee is here')).toBe('the BCS is here');
    await wait(350); // the store is written shortly after
    expect((await db.kv.get('learn'))?.value).toBeTruthy();
  });
});
