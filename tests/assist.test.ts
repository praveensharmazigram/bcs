import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead, addVoice, addNote, getLead } from '../src/db/repos/leads';
import { saveTranscript } from '../src/services/transcribeQueue';
import { autoFill } from '../src/services/assist';

beforeAll(async () => { await ensureSetup(); await saveSettings({ defaultCountry: 'IN' }); });

describe('AI assist', () => {
  it('fills empty fields from a voice transcript and writes a summary, without touching typed fields', async () => {
    const r = await saveLead({ ...emptyLead(), fullName: 'Arjun Mehta', company: 'Typed Co', fieldSources: { company: { from: 'manual' } } });
    if (r.status !== 'saved') throw new Error('not saved');
    const v = await addVoice(r.lead.leadId, new Blob(['x'], { type: 'audio/webm' }), 20);
    await saveTranscript(v.id, 'He works at Other Corp Pvt Ltd. Very interested, wants to become a channel partner. Email arjun@othercorp.in. Budget around 3 lakh rupees, follow up next week.');
    const l = (await getLead(r.lead.leadId))!;
    expect(l.company).toBe('Typed Co');
    expect(l.leadQuality).toBe('Hot');
    expect(l.opportunityType).toBe('Partnership');
    expect(l.emails.map((e) => e.value)).toEqual(['arjun@othercorp.in']);
    expect(l.fieldSources.leadQuality?.from).toBe('voice');
    expect(l.summary).toMatch(/^Hot lead · Partnership · Budget 3 lakh rupees · Follow up/);
    expect(l.fieldSources.summary?.from).toBe('note');
  });

  it('keeps a summary the user wrote', async () => {
    const r = await saveLead({ ...emptyLead(), fullName: 'Neha Rao', company: 'Pixel Works', summary: 'My own words', fieldSources: { summary: { from: 'manual' } } });
    if (r.status !== 'saved') throw new Error('not saved');
    await addNote(r.lead.leadId, 'Asked for a quotation for 20 licences.');
    const filled = await autoFill(r.lead.leadId);
    expect(filled).not.toContain('summary');
    expect((await getLead(r.lead.leadId))!.summary).toBe('My own words');
  });

  it('does not add an email that belongs to another lead', async () => {
    const a = await saveLead({ ...emptyLead(), fullName: 'Sam One', company: 'Alpha', emails: [{ value: 'sam@alpha.com' }] });
    const b = await saveLead({ ...emptyLead(), fullName: 'Ravi Two', company: 'Beta' });
    if (a.status !== 'saved' || b.status !== 'saved') throw new Error('not saved');
    await addNote(b.lead.leadId, 'Contact via sam@alpha.com. Interested in a demo.');
    const filled = await autoFill(b.lead.leadId);
    const lb = (await getLead(b.lead.leadId))!;
    expect(filled).not.toContain('emails');
    expect(lb.emails).toEqual([]);
    expect(lb.leadQuality).toBeUndefined(); // "interested" alone is a weak cue, below the auto-fill level
    expect(await db.leads.count()).toBeGreaterThanOrEqual(4);
  });
});
