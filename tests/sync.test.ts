import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead, getLead, addCard, addNote, addVoice } from '../src/db/repos/leads';
import { SyncPeer, type Transport } from '../src/sync/engine';

/** Two ends of an in-memory pipe that behaves like an ordered data channel. */
function pipe(): [Transport, Transport] {
  const mk = () => ({ cb: (_: string | ArrayBuffer) => {}, close: () => {} });
  const a = mk(), b = mk();
  const end = (me: typeof a, other: typeof a): Transport => ({
    send: (m) => { const copy = typeof m === 'string' ? m : m.slice(0); queueMicrotask(() => other.cb(copy)); },
    onMessage: (cb) => { me.cb = cb; },
    onClose: (cb) => { me.close = cb; },
    close: () => { me.close(); other.close(); }
  });
  return [end(a, b), end(b, a)];
}
async function settle(...peers: SyncPeer[]) {
  for (let i = 0; i < 6; i++) { for (const p of peers) await p.idle(); await new Promise((r) => setTimeout(r, 15)); }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('offline sync between two phones', () => {
  it('copies leads, cards, notes and voice both ways and merges edits to one lead', async () => {
    const A = new LeadDB('sync-a'), B = new LeadDB('sync-b');
    await ensureSetup(A); await ensureSetup(B);
    await saveSettings({ deviceCode: 'AAAA', userName: 'Asha' }, A);
    await saveSettings({ deviceCode: 'BBBB', userName: 'Bilal' }, B);
    await A.picklists.put({ key: 'source', values: ['Event', 'Meeting', 'Referral', 'Walk-in', 'Website', 'Other', 'Expo 2026'] });
    await B.fieldDefs.put({ key: 'region', label: 'Region', type: 'picklist', options: ['North', 'South'] });

    const r1 = await saveLead({ ...emptyLead(), fullName: 'Isha Verma', company: 'Nova', emails: [{ value: 'isha@nova.in' }] }, {}, A);
    if (r1.status !== 'saved') throw new Error();
    await addCard(r1.lead.leadId, new Blob([new Uint8Array(40000).fill(7)], { type: 'image/jpeg' }), 'F', {}, A);
    await addNote(r1.lead.leadId, 'Wants a demo next week', 'typed', A);
    await addVoice(r1.lead.leadId, new Blob([new Uint8Array(5000).fill(3)], { type: 'audio/webm' }), 9, A);
    const r2 = await saveLead({ ...emptyLead(), fullName: 'Om Prakash', company: 'Delta' }, {}, B);
    if (r2.status !== 'saved') throw new Error();

    let [ta, tb] = pipe();
    let pa = new SyncPeer(A, ta, { device: 'AAAA', name: 'Asha' }), pb = new SyncPeer(B, tb, { device: 'BBBB', name: 'Bilal' });
    await Promise.all([pa.start(), pb.start()]);
    await settle(pa, pb);
    expect(pb.remote?.name).toBe('Asha');
    for (const d of [A, B]) {
      expect(await d.leads.count()).toBe(2);
      expect(await d.notes.count()).toBe(1);
      expect(await d.voice.count()).toBe(1);
      expect((await d.picklists.get('source'))!.values).toContain('Expo 2026');
      expect(await d.fieldDefs.get('region')).toBeTruthy();
    }
    const cardOnB = (await B.cards.toArray())[0];
    expect(cardOnB.blob.size).toBe(40000);
    expect(new Uint8Array(await cardOnB.blob.arrayBuffer())[39999]).toBe(7);
    expect(cardOnB.fileName).toBe((await A.cards.toArray())[0].fileName);
    pa.close();

    // both phones edit the same lead while apart, and both add a card to it
    await sleep(5);
    const la = (await getLead(r1.lead.leadId, A))!;
    await saveLead({ ...la, title: 'CTO' }, {}, A);
    await addCard(r1.lead.leadId, new Blob([new Uint8Array(10).fill(1)], { type: 'image/jpeg' }), 'B', {}, A);
    await sleep(5);
    const lb = (await getLead(r1.lead.leadId, B))!;
    await saveLead({ ...lb, leadQuality: 'Hot' }, {}, B);
    await addCard(r1.lead.leadId, new Blob([new Uint8Array(10).fill(2)], { type: 'image/jpeg' }), 'O', {}, B);

    [ta, tb] = pipe();
    pa = new SyncPeer(A, ta, { device: 'AAAA', name: 'Asha' }); pb = new SyncPeer(B, tb, { device: 'BBBB', name: 'Bilal' });
    await Promise.all([pa.start(), pb.start()]);
    await settle(pa, pb);
    for (const d of [A, B]) {
      const l = (await getLead(r1.lead.leadId, d))!;
      expect(l.title).toBe('CTO');
      expect(l.leadQuality).toBe('Hot');
      const cards = (await d.cards.where('leadId').equals(r1.lead.leadId).sortBy('seq'));
      expect(cards.map((c) => c.seq)).toEqual([1, 2, 3]);
      expect(new Set(cards.map((c) => c.cardCode)).size).toBe(3);
    }
    const codes = async (d: LeadDB) => (await d.cards.where('leadId').equals(r1.lead.leadId).sortBy('seq')).map((c) => c.id + c.cardCode).join();
    expect(await codes(A)).toBe(await codes(B));
    const la2 = (await getLead(r1.lead.leadId, A))!, lb2 = (await getLead(r1.lead.leadId, B))!;
    expect(la2.updatedBy).toBe(lb2.updatedBy);
    // v0.6: key order can differ between phones, so compare sorted
    const norm = (l: object) => JSON.stringify(Object.fromEntries(Object.entries(l).filter(([k]) => k !== 'clocks').sort(([a], [b]) => a.localeCompare(b))));
    expect(norm(la2)).toBe(norm(lb2));
  });
});
