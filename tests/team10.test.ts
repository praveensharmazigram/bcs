// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.22: ten phones offline, each paired only with the next one (a line, the hardest shape: data hops up to 9 times).
// Everything made on any phone must reach every phone, edits to one lead from both ends must merge,
// and the team report on any phone must show all ten people.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead, addCard, getLead, applyChanges } from '../src/db/repos/leads';
import type { Transport } from '../src/sync/engine';
import { SyncHub } from '../src/sync/hub';
import { teamStats } from '../src/services/teamReport';

function pipe(): [Transport, Transport] {
  const mk = () => { const o = { held: [] as (string | ArrayBuffer)[], cb: (m: string | ArrayBuffer) => { o.held.push(m); }, close: () => {}, open: true }; return o; };
  const a = mk(), b = mk();
  const end = (me: typeof a, other: typeof a): Transport => ({
    send: (m) => { if (!me.open) return; const copy = typeof m === 'string' ? m : m.slice(0); queueMicrotask(() => other.cb(copy)); },
    onMessage: (cb) => { me.cb = cb; const h = me.held; me.held = []; h.forEach(cb); },
    onClose: (cb) => { me.close = cb; },
    close: () => { if (!me.open) return; me.open = false; other.open = false; me.close(); other.close(); }
  });
  return [end(a, b), end(b, a)];
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NAMES = ['Asha', 'Bilal', 'Chen', 'Divya', 'Eshan', 'Farah', 'Gopal', 'Hina', 'Ivan', 'Jaya'];
const N = NAMES.length, PER = 3;

async function waitFor(ok: () => Promise<boolean>, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await ok()) return true; await sleep(50); }
  return false;
}

describe('team of ten phones', () => {
  it('shares every lead and card across a line of 10 phones, merges edits, and reports all ten people', async () => {
    const phones = await Promise.all(NAMES.map(async (name, i) => {
      const d = new LeadDB('team10-' + i);
      await ensureSetup(d);
      await saveSettings({ deviceCode: 'P' + String(i).padStart(3, '0'), userName: name }, d);
      return { d, h: new SyncHub(d), name };
    }));
    // each phone captures 3 leads and one card photo before anyone is linked
    for (const [i, p] of phones.entries()) {
      for (let k = 0; k < PER; k++) {
        const r = await saveLead({ ...emptyLead(), fullName: `${p.name} Lead ${k}`, company: `Co ${i}-${k}`, emails: [{ value: `l${i}x${k}@co${i}.com`, primary: true }] }, { force: true }, p.d);
        if (r.status !== 'saved') throw new Error('not saved: ' + r.status);
        if (k === 0) await addCard(r.lead.leadId, new Blob([new Uint8Array(32)], { type: 'image/jpeg' }), 'F', {}, p.d);
      }
    }
    // pair them in a line: 0-1, 1-2, ... 8-9
    const t0 = Date.now();
    for (let i = 0; i < N - 1; i++) { const [a, b] = pipe(); await Promise.all([phones[i].h.add(a), phones[i + 1].h.add(b)]); }
    const all = await waitFor(async () => {
      for (const p of phones) if ((await p.d.leads.count()) !== N * PER || (await p.d.cards.count()) !== N) return false;
      return true;
    });
    expect(all).toBe(true);
    const spreadMs = Date.now() - t0;

    // the two ends edit the same lead at the same time, different fields: both changes survive everywhere
    const first = (await phones[0].d.leads.toArray()).find((l) => l.fullName === 'Asha Lead 0')!;
    const at0 = (await getLead(first.leadId, phones[0].d))!, at9 = (await getLead(first.leadId, phones[9].d))!;
    await saveLead(applyChanges(at0, { ...at0, leadQuality: 'Hot' }, at0), { force: true }, phones[0].d);
    await saveLead(applyChanges(at9, { ...at9, title: 'Head of Sales' }, at9), { force: true }, phones[9].d);
    const merged = await waitFor(async () => {
      for (const p of phones) { const l = await getLead(first.leadId, p.d); if (l?.leadQuality !== 'Hot' || l?.title !== 'Head of Sales') return false; }
      return true;
    });
    expect(merged).toBe(true);

    // the team report on a middle phone shows everyone with their 3 leads and 1 card
    const mid = phones[5].d;
    const rows = teamStats(await mid.leads.where('deleted').equals(0).toArray(), { cards: await mid.cards.toArray(), voice: [], notes: [] }, { from: 0, today: 0, topQuality: 'Hot' });
    expect(rows.map((r) => r.person).sort()).toEqual([...NAMES].sort());
    for (const r of rows) { expect(r.leads).toBe(PER); expect(r.cards).toBe(1); }
    expect(rows.find((r) => r.person === 'Asha')!.top).toBe(1);

    for (const p of phones) p.h.disconnectAll();
    expect(spreadMs).toBeLessThan(15000);
  }, 40000);
});
