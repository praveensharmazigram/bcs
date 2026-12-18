// v0.7: regression tests for the issues found in the full review
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead, getLead, addCard, addNote, mergeLeads, applyChanges } from '../src/db/repos/leads';
import { SyncPeer, versionOf, type Transport } from '../src/sync/engine';
import { findAllPairs } from '../src/services/dup';
import { computeKeys } from '../src/services/normalize';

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
  return { pa, pb };
}
async function two(prefix: string) {
  const A = new LeadDB(prefix + '-a'), B = new LeadDB(prefix + '-b');
  await ensureSetup(A); await ensureSetup(B);
  await saveSettings({ deviceCode: 'AAAA', userName: 'Asha' }, A);
  await saveSettings({ deviceCode: 'BBBB', userName: 'Bilal' }, B);
  return [A, B] as const;
}

describe('fixes from the full review', () => {
  it('a later save of untouched phone numbers does not undo a teammate\'s phone edit', async () => {
    const [A, B] = await two('fx1');
    const r = await saveLead({ ...emptyLead(), fullName: 'Isha Verma', company: 'Nova', phones: [{ e164: '+919800000001', display: '+91 98000 00001', type: 'mobile' }] }, {}, A);
    if (r.status !== 'saved') throw new Error();
    let l = await link(A, B); l.pa.close();
    await sleep(5);
    const a = (await getLead(r.lead.leadId, A))!;
    await saveLead({ ...a, phones: [{ e164: '+919800000002', display: '+91 98000 00002', type: 'mobile' }] }, {}, A);
    await sleep(5);
    // B only adds a card later (this saves the whole lead again, phones untouched)
    await addCard(r.lead.leadId, new Blob([new Uint8Array(5)], { type: 'image/jpeg' }), 'F', {}, B);
    const b = (await getLead(r.lead.leadId, B))!;
    await saveLead({ ...b, leadQuality: 'Warm' }, {}, B);
    l = await link(A, B);
    for (const d of [A, B]) {
      const x = (await getLead(r.lead.leadId, d))!;
      expect(x.phones[0].e164).toBe('+919800000002');
      expect(x.leadQuality).toBe('Warm');
    }
    l.pa.close();
  });

  it('two phones with the same picklist in a different order settle and stop talking', async () => {
    const [A, B] = await two('fx2');
    await A.picklists.put({ key: 'source', values: ['Event', 'Other', 'Walk-in'] });
    await B.picklists.put({ key: 'source', values: ['Walk-in', 'Event', 'Other'] });
    await A.fieldDefs.put({ key: 'region', label: 'Region', type: 'text' });
    await B.fieldDefs.put({ key: 'region', label: 'Area', type: 'text' });
    const { pa } = await link(A, B);
    expect(versionOf('picklists', (await A.picklists.get('source')) as never)).toBe(versionOf('picklists', (await B.picklists.get('source')) as never));
    const sent = pa.stats.sent;
    await sleep(200);
    expect(pa.stats.sent).toBe(sent);
    expect(pa.stats.status).toBe('idle');
    pa.close();
  });

  it('merging two leads moves their cards and notes on the other phone too', async () => {
    const [A, B] = await two('fx3');
    const r1 = await saveLead({ ...emptyLead(), fullName: 'Om Prakash', company: 'Delta' }, {}, A);
    const r2 = await saveLead({ ...emptyLead(), fullName: 'Om Parkash', company: 'Delta Ltd' }, { force: true }, A);
    if (r1.status !== 'saved' || r2.status !== 'saved') throw new Error();
    await addCard(r2.lead.leadId, new Blob([new Uint8Array(7)], { type: 'image/jpeg' }), 'F', {}, A);
    await addNote(r2.lead.leadId, 'Second visit', 'typed', A);
    let l = await link(A, B); l.pa.close();
    await sleep(5);
    await mergeLeads(r1.lead.leadId, r2.lead.leadId, [], A);
    l = await link(A, B);
    for (const d of [A, B]) {
      expect(await d.cards.where('leadId').equals(r1.lead.leadId).count()).toBe(1);
      expect(await d.notes.where('leadId').equals(r1.lead.leadId).count()).toBe(1);
      expect((await getLead(r2.lead.leadId, d))!.duplicateOf).toBe(r1.lead.leadId);
    }
    const fn = async (d: LeadDB) => (await d.cards.where('leadId').equals(r1.lead.leadId).first())!.fileName;
    expect(await fn(A)).toBe(await fn(B));
    l.pa.close();
  });

  it('a slow save keeps a change made meanwhile', () => {
    const base = computeKeys({ ...emptyLead(), id: '1', leadId: 'L1', fullName: 'A', company: 'C', address: { city: 'Pune' } });
    const mine = { ...base, summary: 'New summary' };
    const latest = { ...base, title: 'CEO', address: { city: 'Pune', country: 'India' } };
    const out = applyChanges(base, mine, latest);
    expect(out.summary).toBe('New summary');
    expect(out.title).toBe('CEO');
    expect(out.address).toEqual({ city: 'Pune', country: 'India' });
  });

  it('a lead with the same email twice is not its own duplicate', () => {
    const l = computeKeys({ ...emptyLead(), id: '1', leadId: 'L1', fullName: 'Zed', emails: [{ value: 'z@x.com' }, { value: 'Z@x.com' }] });
    expect(l.emailKeys).toEqual(['z@x.com']);
    expect(findAllPairs([{ ...l, emailKeys: ['z@x.com', 'z@x.com'] }])).toEqual([]);
  });
});
