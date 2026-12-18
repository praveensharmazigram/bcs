import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { normalizeEmail, normalizePhone, normalizeWebsite, splitName, companyFromDomain, computeKeys } from '../src/services/normalize';
import { slugify } from '../src/utils/slug';
import { nextLeadId, cardFileName, formatLeadId } from '../src/services/leadId';
import { emptyLead, saveLead, addNote, addCard, mergeLeads } from '../src/db/repos/leads';
import { scorePair } from '../src/services/dup';
import { resolveColumns } from '../src/services/export/columns';
import { toCsv } from '../src/services/export/csv';
import { toXlsx } from '../src/services/export/xlsx';
import { buildRows } from '../src/services/export';

let d: LeadDB;
beforeEach(async () => {
  d = new LeadDB('test-' + Math.random());
  await ensureSetup(d);
  await saveSettings({ deviceCode: 'K7QX', defaultCountry: 'IN', leadIdPrefix: 'LD' }, d);
});

describe('normalize', () => {
  it('fixes scanned emails', () => {
    expect(normalizeEmail('Ravi (at) Acme,com')).toBe('ravi@acme.com');
    expect(normalizeEmail('not an email')).toBeNull();
  });
  it('formats phones with default country and fixes O/0 slips', () => {
    const p = normalizePhone('98765 4321O', 'IN')!;
    expect(p.e164).toBe('+919876543210');
    expect(p.type).toBe('mobile');
    expect(normalizePhone('+1 (415) 555-2671 ext 12', 'IN')!.ext).toBe('12');
  });
  it('normalizes websites', () => {
    expect(normalizeWebsite('WWW.Acme.com/')).toBe('https://www.acme.com');
    expect(normalizeWebsite('hello')).toBeNull();
  });
  it('splits names and honorifics', () => {
    expect(splitName('dr. RAVI kumar sharma')).toMatchObject({ prefix: 'Dr', firstName: 'Ravi', lastName: 'Kumar Sharma' });
  });
  it('suggests company from domain but not from public mail', () => {
    expect(companyFromDomain('acme-labs.co.in')).toBe('Acme Labs');
    expect(companyFromDomain('gmail.com')).toBeNull();
  });
  it('slugifies file parts', () => {
    expect(slugify('Ãcme / Corp: Pvt. Ltd.')).toBe('Acme-Corp-Pvt.-Ltd');
    expect(slugify('')).toBe('NA');
  });
});

describe('ids and names', () => {
  it('issues sequential per-device ids', async () => {
    const now = new Date(2026, 11, 17);
    expect(await nextLeadId(d, now)).toBe('LD-261217-K7QX-0001');
    expect(await nextLeadId(d, now)).toBe('LD-261217-K7QX-0002');
    expect(await nextLeadId(d, new Date(2026, 11, 18))).toBe('LD-261218-K7QX-0001');
  });
  it('builds card file names', () => {
    const id = formatLeadId('LD', '261217', 'K7QX', 42);
    expect(cardFileName('{leadId}_{company}_{name}_C{n}{side}', { leadId: id, company: 'Acme Corp', name: 'Ravi Kumar', n: 1, side: 'F' }))
      .toBe('LD-261217-K7QX-0042_Acme-Corp_Ravi-Kumar_C1F.jpg');
  });
});

function lead(p: Partial<ReturnType<typeof emptyLead>>) {
  return computeKeys({ ...emptyLead(), ...p });
}

describe('duplicates', () => {
  it('scores exact, strong and weak', () => {
    const a = lead({ fullName: 'Ravi Kumar', company: 'Acme Corp', emails: [{ value: 'ravi@acme.com' }] });
    expect(scorePair(a, lead({ fullName: 'X', emails: [{ value: 'ravi@acme.com' }] }))?.type).toBe('exact');
    expect(scorePair(a, lead({ fullName: 'Ravi Kumaar', company: 'ACME Corporation Pvt Ltd' }))?.type).toBe('strong');
    expect(scorePair(a, lead({ fullName: 'Ravi Kumar', company: 'Other' }))?.type).toBe('weak');
    expect(scorePair(a, lead({ fullName: 'Priya Shah', company: 'Other' }))).toBeNull();
  });
  it('blocks a new exact duplicate unless forced, then merges', async () => {
    const r1 = await saveLead(lead({ fullName: 'Ravi Kumar', company: 'Acme', emails: [{ value: 'ravi@acme.com' }] }), {}, d);
    expect(r1.status).toBe('saved');
    const r2 = await saveLead(lead({ fullName: 'R Kumar', phones: [], emails: [{ value: 'ravi@acme.com' }] }), {}, d);
    expect(r2.status).toBe('duplicate');
    const r3 = await saveLead(lead({ fullName: 'R Kumar', emails: [{ value: 'ravi@acme.com' }, { value: 'r.kumar@acme.com' }] }), { force: true }, d);
    expect(r3.status).toBe('saved');
    if (r1.status !== 'saved' || r3.status !== 'saved') return;
    await addNote(r3.lead.leadId, 'met at booth', 'typed', d);
    await addCard(r3.lead.leadId, new Blob(['x'], { type: 'image/jpeg' }), 'F', {}, d);
    const m = await mergeLeads(r1.lead.leadId, r3.lead.leadId, [], d);
    expect(m.emails.map((e) => e.value)).toEqual(['ravi@acme.com', 'r.kumar@acme.com']);
    expect(await d.notes.where('leadId').equals(r1.lead.leadId).count()).toBe(1);
    const card = (await d.cards.where('leadId').equals(r1.lead.leadId).first())!;
    expect(card.fileName.startsWith(r1.lead.leadId + '_Acme_Ravi-Kumar_C1F')).toBe(true);
    expect((await d.leads.where('leadId').equals(r3.lead.leadId).first())!.duplicateOf).toBe(r1.lead.leadId);
  });
});

describe('export', () => {
  it('writes CSV with BOM, header order and formula guard', async () => {
    const r = await saveLead(lead({ fullName: '=cmd', company: 'Acme, Inc', phones: [normalizePhone('9876543210', 'IN')!] }), {}, d);
    if (r.status !== 'saved') throw new Error();
    const s = (await d.settings.get('settings'))!;
    const cols = resolveColumns(s.exportColumns, []);
    const csv = toCsv(cols, await buildRows([r.lead], d));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.split('\r\n')[0].startsWith('\uFEFFLead ID,Full Name')).toBe(true);
    expect(csv).toContain(`"'=cmd"`);
    expect(csv).toContain('"Acme, Inc"');
    expect(csv).toContain('+91 98765 43210');
  });
  it('builds an xlsx workbook', async () => {
    const r = await saveLead(lead({ fullName: 'Ravi', leadQuality: 'Hot', websites: ['https://acme.com'] }), {}, d);
    if (r.status !== 'saved') throw new Error();
    const s = (await d.settings.get('settings'))!;
    const buf = await toXlsx(resolveColumns(s.exportColumns, []), await buildRows([r.lead], d), { picklists: await d.picklists.toArray(), dupLog: [] });
    expect(buf.byteLength).toBeGreaterThan(4000);
  });
});
