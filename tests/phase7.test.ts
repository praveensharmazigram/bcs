import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead, addNote } from '../src/db/repos/leads';
import { exportZohoCsv } from '../src/services/export';
import { scorePair, findAllPairs } from '../src/services/dup';
import { computeKeys } from '../src/services/normalize';
import type { Lead } from '../src/db/types';

describe('Zoho CRM export', () => {
  it('uses Zoho Leads column names and maps picklists', async () => {
    const d = new LeadDB('zoho-1');
    await ensureSetup(d);
    await saveSettings({ deviceCode: 'ZZZZ', orgName: 'Acme' }, d);
    const r = await saveLead({ ...emptyLead(), fullName: 'Dr. Isha Verma', company: 'Nova', title: 'CTO', source: 'Event', status: 'New', leadQuality: 'Hot', emails: [{ value: 'isha@nova.in' }], phones: [{ e164: '+919812345678', display: '+91 98123 45678', type: 'mobile' }] }, {}, d);
    if (r.status !== 'saved') throw new Error();
    await addNote(r.lead.leadId, 'Wants a demo, budget 5 lakh', 'typed', d);
    const nobody = await saveLead({ ...emptyLead(), company: 'Only Company Ltd' }, { force: true }, d);
    if (nobody.status !== 'saved') throw new Error();
    const f = await exportZohoCsv([r.lead, nobody.lead], d);
    // v0.7: expect(f.name).toMatch(/^ZohoCRM_Leads_Acme_\d{6}_v0\.7\.csv$/);
    expect(f.name).toMatch(/^ZohoCRM_Leads_Acme_\d{6}_v\d+\.\d+\.csv$/);
    const text = (await f.blob.text()).replace(/^\uFEFF/, '');
    const [head, row1, ...rest] = text.split('\r\n');
    const h = head.split(',');
    expect(h.slice(0, 6)).toEqual(['Salutation', 'First Name', 'Last Name', 'Company', 'Title', 'Email']);
    expect(h).toContain('Lead Source');
    expect(h).toContain('Lead ID');
    expect(row1).toContain('Trade Show');
    expect(row1).toContain('Not Contacted');
    expect(row1).toContain('+91 98123 45678');
    expect(text).toContain('Wants a demo, budget 5 lakh');
    // a lead with no person name still gets the Last Name Zoho requires
    const row2 = rest[0].split(',');
    expect(row2[h.indexOf('Last Name')]).toBe('Only Company Ltd');
  });
});

describe('duplicate scan', () => {
  it('finds the same pairs as comparing every lead with every other', () => {
    const names = ['Isha Verma', 'Isha Varma', 'Om Prakash', 'Om Parkash', 'Ravi Kumar', 'Ravi Kumarr', 'Anita Rao', 'Zoya Khan'];
    const leads: Lead[] = [];
    let n = 0;
    for (let k = 0; k < 4; k++) for (const nm of names) {
      n++;
      leads.push(computeKeys({ ...emptyLead(), id: 'id' + n, leadId: 'L' + n, fullName: nm, company: k % 2 ? 'Nova' : 'Delta', emails: n % 7 === 0 ? [{ value: 'same@x.com' }] : [], phones: [] }));
    }
    const brute = new Set<string>();
    for (let i = 0; i < leads.length; i++) for (let j = i + 1; j < leads.length; j++) if (scorePair(leads[i], leads[j])) brute.add(leads[i].id + '|' + leads[j].id);
    const fast = new Set(findAllPairs(leads).map((p) => p.a.id + '|' + p.m.lead.id));
    expect(brute.size).toBeGreaterThan(5);
    expect(fast).toEqual(brute);
  });
});
