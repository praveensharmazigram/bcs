// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.20: deleting a card photo or voice note stays deleted after the phones sync
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead, addCard, addVoice, deleteCard, deleteVoice } from '../src/db/repos/leads';
import { SyncPeer, type Transport } from '../src/sync/engine';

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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function link(A: LeadDB, B: LeadDB) {
  const [ta, tb] = pipe();
  const pa = new SyncPeer(A, ta, { device: 'AAAA', name: 'Asha' }), pb = new SyncPeer(B, tb, { device: 'BBBB', name: 'Bilal' });
  await Promise.all([pa.start(), pb.start()]);
  for (let i = 0; i < 8; i++) { await pa.idle(); await pb.idle(); await sleep(15); }
  return pa;
}

describe('delete card and voice', () => {
  it('removes the item from its lead, renumbers the rest and stays gone on a linked phone', async () => {
    const A = new LeadDB('del-a'), B = new LeadDB('del-b');
    await ensureSetup(A); await ensureSetup(B);
    await saveSettings({ deviceCode: 'AAAA', userName: 'Asha' }, A);
    await saveSettings({ deviceCode: 'BBBB', userName: 'Bilal' }, B);
    const r = await saveLead({ ...emptyLead(), fullName: 'Isha Verma', company: 'Nova' }, {}, A);
    if (r.status !== 'saved') throw new Error();
    const id = r.lead.leadId;
    const img = () => new Blob([new Uint8Array(9)], { type: 'image/jpeg' });
    const c1 = await addCard(id, img(), 'F', {}, A);
    await addCard(id, img(), 'B', {}, A);
    const v1 = await addVoice(id, new Blob([new Uint8Array(9)], { type: 'audio/wav' }), 2, A);
    let p = await link(A, B); p.close();
    expect(await B.cards.where('leadId').equals(id).count()).toBe(2);

    await deleteCard(c1.id, A);
    await deleteVoice(v1.id, A);
    const left = await A.cards.where('leadId').equals(id).toArray();
    expect(left.length).toBe(1);
    expect(left[0].seq).toBe(1); // the back side is card 1 now
    expect(await A.voice.where('leadId').equals(id).count()).toBe(0);

    p = await link(A, B); p.close();
    expect(await B.cards.where('leadId').equals(id).count()).toBe(1);
    expect(await B.voice.where('leadId').equals(id).count()).toBe(0);
  });
});
