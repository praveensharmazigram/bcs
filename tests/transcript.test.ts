import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '../src/db/schema';
import { ensureSetup } from '../src/services/settings';
import { emptyLead, saveLead, addVoice } from '../src/db/repos/leads';
import { saveTranscript } from '../src/services/transcribeQueue';
import { buildRows } from '../src/services/export';

beforeAll(async () => { await ensureSetup(); });

describe('voice transcripts', () => {
  it('mirrors a transcript into a note that exports include, and edits keep one note', async () => {
    const r = await saveLead({ ...emptyLead(), fullName: 'Kavya Nair', company: 'Orbit Labs', emails: [{ value: 'kavya@orbitlabs.in' }] });
    if (r.status !== 'saved') throw new Error('not saved');
    const v = await addVoice(r.lead.leadId, new Blob(['x'], { type: 'audio/webm' }), 12);
    await saveTranscript(v.id, 'Interested in the enterprise plan, call back next Tuesday', 'en');
    await saveTranscript(v.id, 'Interested in the enterprise plan, call back next Wednesday');
    const notes = await db.notes.where('leadId').equals(r.lead.leadId).toArray();
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ kind: 'voice-transcript' });
    expect(notes[0].text).toContain(v.fileName);
    expect(notes[0].text).toContain('Wednesday');
    const saved = await db.voice.get(v.id);
    expect(saved).toMatchObject({ transcript: 'Interested in the enterprise plan, call back next Wednesday', language: 'en' });
    const [row] = await buildRows([(await db.leads.where('leadId').equals(r.lead.leadId).first())!]);
    expect(row.notes[0].text).toContain('Wednesday');
  });
});
