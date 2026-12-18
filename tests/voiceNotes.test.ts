// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../src/db/schema';
import { ensureSetup } from '../src/services/settings';
import { emptyLead, saveLead, addVoice } from '../src/db/repos/leads';
import { saveTranscript } from '../src/services/transcribeQueue';

describe('voice note transcripts under Notes (v0.15)', () => {
  it('saves the language and a summary with the note', async () => {
    await ensureSetup();
    const r = await saveLead({ ...emptyLead(), fullName: 'Ravi Kumar', company: 'Acme', emails: [{ value: 'ravi@acme.in' }] });
    if (r.status !== 'saved') throw new Error('not saved');
    const v = await addVoice(r.lead.leadId, new Blob(['x'], { type: 'audio/webm' }), 20);
    const text = 'Kal meeting hai unke saath. Unko proposal bhejna hai, budget 5 lakh ka hai. Follow up Friday ko karna hai.';
    await saveTranscript(v.id, text);
    const saved = await db.voice.get(v.id);
    expect(saved?.language).toBe('hinglish');
    expect(saved?.summary).toBeTruthy();
    const note = await db.notes.get(saved!.noteId!);
    expect(note?.text.startsWith(`[${v.fileName} · Hinglish] `)).toBe(true);
    expect(note?.text).toContain(text);
  });
});
