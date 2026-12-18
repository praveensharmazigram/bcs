import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup } from '../src/services/settings';
import { emptyLead, saveLead, getLead } from '../src/db/repos/leads';
import { mergeLead, REMOTE } from '../src/sync/clocks';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('field clocks', () => {
  it('keeps both people\'s edits to different fields of one lead', async () => {
    const A = new LeadDB('clk-a'), B = new LeadDB('clk-b');
    await ensureSetup(A); await ensureSetup(B);
    const r = await saveLead({ ...emptyLead(), fullName: 'Isha Verma', company: 'Nova', customFields: { size: 10 } }, {}, A);
    if (r.status !== 'saved') throw new Error();
    const base = (await getLead(r.lead.leadId, A))!;
    expect(base.clocks?.company).toBeGreaterThan(0);
    await B.leads.put({ ...base, [REMOTE]: true } as never);
    expect((await getLead(r.lead.leadId, B))!.clocks).toEqual(base.clocks);
    await sleep(5);
    await saveLead({ ...base, company: 'Nova Labs' }, {}, A);
    await sleep(5);
    const onB = (await getLead(r.lead.leadId, B))!;
    await saveLead({ ...onB, title: 'CTO', customFields: { ...onB.customFields, region: 'North' } }, {}, B);
    const a = (await getLead(r.lead.leadId, A))!, b = (await getLead(r.lead.leadId, B))!;
    const m1 = mergeLead(a, b), m2 = mergeLead(b, a);
    for (const m of [m1, m2]) {
      expect(m.company).toBe('Nova Labs');
      expect(m.title).toBe('CTO');
      expect(m.customFields).toEqual({ size: 10, region: 'North' });
    }
    expect(JSON.stringify(m1.clocks)).toBe(JSON.stringify(Object.fromEntries(Object.entries(m2.clocks!).sort(([x], [y]) => Object.keys(m1.clocks!).indexOf(x) - Object.keys(m1.clocks!).indexOf(y)))));
  });

  it('settles a same-field conflict the same way on both phones', () => {
    const base = { ...emptyLead(), id: 'x', leadId: 'LD-1', createdAt: 1, updatedAt: 5, clocks: { company: 5 } };
    const a = { ...base, company: 'Alpha', clocks: { company: 9 }, updatedAt: 9 };
    const b = { ...base, company: 'Beta', clocks: { company: 9 }, updatedAt: 9 };
    expect(mergeLead(a, b).company).toBe(mergeLead(b, a).company);
    const c = { ...base, company: 'Gamma', clocks: { company: 12 }, updatedAt: 12 };
    expect(mergeLead(a, c).company).toBe('Gamma');
    expect(mergeLead(c, a).company).toBe('Gamma');
  });
});
