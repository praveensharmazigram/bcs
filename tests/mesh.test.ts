import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead } from '../src/db/repos/leads';
import type { Transport } from '../src/sync/engine';
import { SyncHub, type Linker } from '../src/sync/hub';

/** v0.11: three phones, A-B and B-C paired by hand; A and C must link directly through B by themselves. */
function pipe(): [Transport, Transport] {
  // like the real data channel, messages that arrive before anyone listens are kept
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
const links = new Map<string, [Transport, Transport]>();
const linker: Linker = {
  async createInvite() {
    const code = 'inv-' + Math.random().toString(36).slice(2);
    links.set(code, pipe());
    return { code, async accept(reply: string) { return { transport: links.get(reply.slice(4))![0] }; }, cancel() {} };
  },
  async answerInvite(invite: string) {
    return { code: 'ans-' + invite, async connected() { return { transport: links.get(invite)![1] }; }, cancel() {} };
  }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function phone(code: string, name: string) {
  const d = new LeadDB('mesh-' + code);
  await ensureSetup(d);
  await saveSettings({ deviceCode: code, userName: name }, d);
  const h = new SyncHub(d);
  h.linker = linker;
  return { d, h };
}

describe('offline team mesh', () => {
  it('links every phone directly, shares leads across, and closes a quiet link', async () => {
    const A = await phone('AAAA', 'Asha'), B = await phone('BBBB', 'Bilal'), C = await phone('CCCC', 'Chen');
    const r = await saveLead({ ...emptyLead(), fullName: 'Mesh Lead', company: 'Ring' }, {}, A.d);
    expect(r.status).toBe('saved');
    const [ab1, ab2] = pipe(), [bc1, bc2] = pipe();
    await Promise.all([A.h.add(ab1), B.h.add(ab2), B.h.add(bc1), C.h.add(bc2)]);
    for (let i = 0; i < 40 && !(await C.d.leads.count()); i++) await sleep(50);
    // the lead made on A reaches C through B
    expect(await C.d.leads.count()).toBe(1);

    // three heartbeats: presence spreads, then A (the lower code) invites C through B
    for (let i = 0; i < 3; i++) for (const p of [A, B, C]) p.h.heartbeat();
    await sleep(100);
    for (let i = 0; i < 3; i++) for (const p of [A, B, C]) p.h.heartbeat();
    await sleep(200);
    expect(A.h.links().find((l) => l.device === 'CCCC')?.direct).toBe(true);
    expect(C.h.links().find((l) => l.device === 'AAAA')?.direct).toBe(true);

    // B goes quiet: A and C close their links to B and stay linked to each other
    const quiet = Date.now() + 1000;
    for (const p of A.h.peers) if (p.remote?.device === 'BBBB') p.lastSeen = 0;
    A.h.heartbeat(quiet);
    expect(A.h.peers.some((p) => p.remote?.device === 'BBBB')).toBe(false);
    expect(A.h.peers.some((p) => p.remote?.device === 'CCCC')).toBe(true);
    for (const p of [A, B, C]) p.h.disconnectAll();
  });
});
