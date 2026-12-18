// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/db/schema';
import { ensureSetup, saveSettings, getSettings } from '../src/services/settings';
import { emptyLead, saveLead, addNote } from '../src/db/repos/leads';
import { resetSettings, clearData, clearBackups, deleteProfile, countData } from '../src/services/reset';

async function fill() {
  await ensureSetup();
  await saveSettings({ userName: 'Asha', userEmail: 'asha@example.com', currentEvent: 'Expo', duplicateMode: 'warn', seq: 7, seqDate: '20261218' });
  const r = await saveLead({ ...emptyLead(), fullName: 'Isha Verma', company: 'Nova', emails: [{ value: 'isha@nova.in' }] });
  if (r.status !== 'saved') throw new Error('not saved');
  await addNote(r.lead.leadId, 'Call back Monday', 'typed');
  await db.kv.bulkPut([{ key: 'backupLog', value: [{ at: 1, name: 'b.zip', leads: 1, size: 10, where: 'download' }] }, { key: 'backupPrefs', value: { everyDays: 1, usePassword: false, folderName: 'Backups' } }]);
}

describe('reset and clear (v0.15)', () => {
  beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); await fill(); });

  it('reset settings keeps the profile, the lead ID counter and the leads', async () => {
    const seq = (await getSettings()).seq;
    await resetSettings();
    const s = await getSettings();
    expect(s.currentEvent).toBe('');
    expect(s.duplicateMode).toBe('block');
    expect(s.userName).toBe('Asha');
    expect(s.userEmail).toBe('asha@example.com');
    expect(s.seq).toBe(seq);
    expect(seq).toBeGreaterThan(0);
    expect((await countData()).leads).toBe(1);
  });

  it('clear data removes leads and notes but keeps settings', async () => {
    await clearData();
    expect(await countData()).toEqual({ leads: 0, cards: 0, notes: 0, voice: 0, drafts: 0 });
    expect((await getSettings()).userName).toBe('Asha');
  });

  it('clear backups forgets the history and the folder', async () => {
    await clearBackups();
    expect(await db.kv.get('backupLog')).toBeUndefined();
    expect(((await db.kv.get('backupPrefs'))?.value as { folderName?: string }).folderName).toBeUndefined();
  });

  it('delete profile clears name and email and keeps the leads', async () => {
    await deleteProfile();
    const s = await getSettings();
    expect(s.userName).toBe('');
    expect(s.userEmail).toBe('');
    expect((await countData()).leads).toBe(1);
  });
});
