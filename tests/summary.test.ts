// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.23: export summary (Card Scanner's summary) and the contacts file
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { LeadDB } from '../src/db/schema';
import type { Lead } from '../src/db/types';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead, addCard, addVoice, addNote } from '../src/db/repos/leads';
import { buildRows, exportVcf, exportZip, leadsSummary, summaryText } from '../src/services/export';
import { buildSummary, identityKey } from '../src/services/export/summary';

async function setup() {
  const d = new LeadDB('summary-' + Math.random());
  await ensureSetup(d);
  await saveSettings({ deviceCode: 'AAAA', userName: 'Asha' }, d);
  const mk = async (p: Partial<Lead>) => {
    const r = await saveLead({ ...emptyLead(), ...p }, { force: true }, d);
    if (r.status !== 'saved') throw new Error(r.status);
    return r.lead;
  };
  const a = await mk({ fullName: 'Ana Roy', company: 'Acme', leadQuality: 'Hot', eventName: 'Expo', emails: [{ value: 'ana@acme.com', primary: true }], address: { country: 'India', city: 'Pune' } });
  const b = await mk({ fullName: 'Ana R', company: 'Acme Pvt Ltd', leadQuality: 'Warm', eventName: 'Expo', emails: [{ value: 'ANA@acme.com', primary: true }] });
  const c = await mk({ fullName: 'Ben Ko', company: 'Beta', phones: [{ e164: '+6591234567', display: '+65 9123 4567', type: 'mobile' }], address: { country: 'Singapore' } });
  await mk({ company: '' }); // no name, no company: left out of the contacts file
  await addCard(a.leadId, new Blob([new Uint8Array(8)], { type: 'image/jpeg' }), 'F', {}, d);
  await addVoice(c.leadId, new Blob([new Uint8Array(8)], { type: 'audio/wav' }), 2, d);
  await addNote(b.leadId, 'Wants a demo', 'handwritten', d);
  return { d, leads: await d.leads.where('deleted').equals(0).toArray() };
}

describe('export summary and contacts', () => {
  it('counts leads, unique contacts and breakdowns', async () => {
    const { d, leads } = await setup();
    const s = await leadsSummary(leads, 'Test scope', d);
    const get = (sec: string, m: string) => s.sections.find((x) => x.section === sec)?.items.find((i) => i.metric === m)?.value;
    expect(s.total).toBe(4);
    expect(get('Leads', 'With a card photo')).toBe(1);
    expect(get('Leads', 'With a voice note')).toBe(1);
    expect(get('Leads', 'With a handwritten note')).toBe(1);
    expect(get('Contacts', 'Same contact on more than one lead')).toBe(1); // ana@acme.com twice (case ignored)
    expect(get('Contacts', 'Unique emails')).toBe(1);
    expect(get('By quality', 'Hot')).toBe(1);
    expect(get('By event', 'Expo')).toBe(2);
    expect(get('By country', 'Singapore')).toBe(1);
    const text = summaryText(s);
    expect(text).toContain('Test scope');
    expect(text).toContain('Unique contacts: 3');
  });

  it('identity: email first, then phone, then name and company', async () => {
    const { d, leads } = await setup();
    const keys = (await buildRows(leads, d)).map(identityKey);
    expect(keys.filter((k) => k === 'e:ana@acme.com').length).toBe(2);
    expect(keys).toContain('p:6591234567');
    expect(buildSummary([], { scope: 'none' }).total).toBe(0);
  });

  it('contacts file has one vCard per named lead, with event as a category', async () => {
    const { d, leads } = await setup();
    const f = await exportVcf(leads, d);
    expect(f.count).toBe(3);
    const text = await f.blob.text();
    expect(text).toContain('FN:Ana Roy');
    expect(text).toContain('CATEGORIES:');
    expect(text).toContain('Expo');
  });

  it('the ZIP holds summary.txt, contacts.vcf and a Summary sheet', async () => {
    const { d, leads } = await setup();
    const zip = await JSZip.loadAsync(await (await exportZip(leads, {}, d)).blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(['summary.txt', 'contacts.vcf', 'leads.xlsx']));
    const mod: any = await import('exceljs');
    const ExcelJS = mod.default ?? mod;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await zip.file('leads.xlsx')!.async('arraybuffer'));
    expect(wb.worksheets.map((w: { name: string }) => w.name)).toContain('Summary');
  });

  // v0.26
  it('the summary picture shows the main numbers and the breakdowns', async () => {
    const { d, leads } = await setup();
    const { summaryPicture } = await import('../src/services/export/summaryImage');
    const p = summaryPicture(await leadsSummary(leads, 'Expo week', d));
    expect(p.scope).toBe('Expo week');
    expect(p.tiles.map((t) => t.label)).toEqual(['Leads', 'Unique contacts', 'Unique companies', 'Need details']);
    expect(p.tiles[0].value).toBe(4);
    expect(p.sections.map((x) => x.name)).toContain('Quality');
    expect(p.sections.every((x) => x.items.length <= 5)).toBe(true);
  });

  it('card photos ZIP holds every photo and a list of whose it is', async () => {
    const { d, leads } = await setup();
    const { exportCardPhotos } = await import('../src/services/export');
    const f = await exportCardPhotos(leads, d);
    expect(f.count).toBe(1);
    const zip = await JSZip.loadAsync(await f.blob.arrayBuffer());
    const photos = Object.keys(zip.files).filter((n) => n.startsWith('cards/') && !n.endsWith('/'));
    expect(photos).toHaveLength(1);
    const csv = await zip.file('photos.csv')!.async('string');
    expect(csv).toContain('Ana Roy');
    expect(csv).toContain(photos[0].slice(6));
  });
});
