import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead, addNote } from '../src/db/repos/leads';
// v0.14: import { exportZohoCsv } from '../src/services/export';
import { exportZohoCsv, exportZohoAttachments } from '../src/services/export';
import { addCard } from '../src/db/repos/leads';
import JSZip from 'jszip';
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
    // v0.15: expect(f.name).toMatch(/^ZohoCRM_Leads_Acme_\d{6}_v\d+\.\d+\.csv$/);
    expect(f.name).toMatch(/^ZohoCRM_Leads_Acme_\d{6}_v\d+\.\d+(\.\d+)?\.csv$/); // v0.15.1: patch versions
    const text = (await f.blob.text()).replace(/^\uFEFF/, '');
    const [head, row1, ...rest] = text.split('\r\n');
    const h = head.split(',');
    // v0.14: expect(h.slice(0, 6)).toEqual(['Salutation', 'First Name', 'Last Name', 'Company', 'Title', 'Email']);
    // v0.15: Card Scanner template order
    expect(h.slice(0, 6)).toEqual(['Record Id', 'Salutation', 'First Name', 'Last Name', 'Lead Name', 'Created Time']);
    expect(h).toContain('Quality');
    expect(h).toContain('Note');
    expect(h).toContain('Lead Source');
    // v0.14: expect(h).toContain('Lead ID');
    expect(row1).toContain(r.lead.leadId);
    // v0.14: expect(row1).toContain('Trade Show');
    // v0.14: expect(row1).toContain('Not Contacted');
    // v0.15: values go out as typed (the Settings dropdowns hold the Zoho values)
    expect(row1).toContain('Event');
    expect(row1).toContain('Hot');
    expect(row1).toContain('+91 98123 45678');
    expect(text).toContain('Wants a demo, budget 5 lakh');
    // a lead with no person name still gets the Last Name Zoho requires
    const row2 = rest[0].split(',');
    expect(row2[h.indexOf('Last Name')]).toBe('Only Company Ltd');
  });
});

describe('Zoho attachments ZIP', () => {
  it('links each card photo to its lead by Record Id', async () => {
    const d = new LeadDB('zoho-att');
    await ensureSetup(d);
    const r = await saveLead({ ...emptyLead(), fullName: 'Om Rao', company: 'Delta' }, {}, d);
    if (r.status !== 'saved') throw new Error();
    const c = await addCard(r.lead.leadId, new Blob(['jpg']), 'F', {}, d);
    const f = await exportZohoAttachments([r.lead], d);
    const z = await JSZip.loadAsync(await f.blob.arrayBuffer());
    const csv = (await z.file('Data/attachmentfile_attachmentfile.csv')!.async('string')).replace(/^\uFEFF/, '');
    expect(csv.split('\r\n')).toEqual(['Attachment ID,Parent ID,File Name', c.fileName + ',' + r.lead.leadId + ',' + c.fileName]);
    expect(z.file('Attachments/' + c.fileName)).toBeTruthy();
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
