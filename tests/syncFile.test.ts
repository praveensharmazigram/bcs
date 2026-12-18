import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings, getSettings } from '../src/services/settings';
import { emptyLead, saveLead, addCard, addNote, getLead } from '../src/db/repos/leads';
import { exportSyncFile, importSyncFile } from '../src/sync/file';
import { encodeSignal, decodeSignal, slimSdp } from '../src/sync/rtc';
import { hub } from '../src/sync/hub';

describe('sync and backup file', () => {
  it('moves everything to a fresh phone and merges without losing local work', async () => {
    const A = new LeadDB('file-a'), B = new LeadDB('file-b');
    await ensureSetup(A); await ensureSetup(B);
    await saveSettings({ deviceCode: 'AAAA', userName: 'Asha', leadIdPrefix: 'EXP' }, A);
    await saveSettings({ deviceCode: 'BBBB', userName: 'Bilal' }, B);
    const r = await saveLead({ ...emptyLead(), fullName: 'Isha Verma', company: 'Nova', emails: [{ value: 'isha@nova.in' }] }, {}, A);
    if (r.status !== 'saved') throw new Error();
    await addCard(r.lead.leadId, new Blob([new Uint8Array(3000).fill(9)], { type: 'image/jpeg' }), 'F', {}, A);
    await addNote(r.lead.leadId, 'Hot lead', 'typed', A);

    const out = await exportSyncFile(A);
    expect(out.name).toMatch(/^BCS_sync_AAAA_\d{6}_\d{4}\.zip$/);
    expect(out.summary).toMatchObject({ leads: 1, cards: 1, notes: 1 });

    const res = await importSyncFile(out.blob, B);
    expect(res.changed.leads).toBe(1);
    const got = await getLead(r.lead.leadId, B);
    expect(got?.fullName).toBe('Isha Verma');
    const card = await B.cards.where('leadId').equals(r.lead.leadId).first();
    expect(card?.blob.size).toBe(3000);
    // B already had no leads, so it took A's preferences but kept its own device code and name
    const sb = await getSettings(B);
    expect(sb.leadIdPrefix).toBe('EXP');
    expect(sb.deviceCode).toBe('BBBB');
    expect(sb.userName).toBe('Bilal');

    // importing the same file again changes nothing
    const again = await importSyncFile(out.blob, B);
    expect(Object.values(again.changed).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('refuses files that are not BCS sync files', async () => {
    const B = new LeadDB('file-c');
    await ensureSetup(B);
    await expect(importSyncFile(new Blob(['hello']), B)).rejects.toThrow();
  });
});

describe('team codes', () => {
  it('packs a connection offer and reads it back', async () => {
    const sdp = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\na=extmap:1 urn:x\r\na=candidate:1 1 udp 2122260223 abcd.local 50000 typ host\r\na=candidate:2 1 tcp 1518280447 abcd.local 9 typ host tcptype active\r\na=ice-ufrag:abcd\r\n';
    expect(slimSdp(sdp)).not.toContain('extmap');
    expect(slimSdp(sdp)).not.toContain(' tcp ');
    const code = await encodeSignal({ kind: 'offer', sdp, device: 'AAAA', name: 'Asha' });
    expect(code.startsWith('BCS1.')).toBe(true);
    const back = await decodeSignal(code);
    expect(back).toMatchObject({ kind: 'offer', device: 'AAAA', name: 'Asha' });
    expect(back.sdp).toContain('a=ice-ufrag:abcd');
    await expect(decodeSignal('hello')).rejects.toThrow();
  });
});

describe('presence', () => {
  it('lists nobody when no other phone is linked', () => {
    expect(hub.othersOn('X')).toEqual([]);
  });
});
