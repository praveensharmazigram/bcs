// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * Voice-note transcription queue. New voice notes are transcribed automatically when "Auto-transcribe" is on and the
 * speech model is downloaded; otherwise they wait (status 'saved') until the user taps Transcribe.
 * The transcript is mirrored into a Note (kind 'voice-transcript') so it appears in exports.
 */
import { db } from '../db/schema';
import { getSettings, actor } from './settings';
import { speechModelFor, isSpeechReady, transcribe } from './speech';
import { uid } from '../utils/id';
import { autoFill } from './assist';
import { applyTranscript } from './learn';
import { detectLanguage, LANG_LABEL } from '../utils/hinglish';
import { extractiveSummary } from '../parse/summary';

let running = false;

// v0.14: export async function queueVoice(id: string) {
// v0.14:   await db.voice.update(id, { status: 'queued', error: undefined, updatedAt: Date.now() });
/** v0.15: optionally in a chosen language (Hindi, Hinglish, English...), for example to redo one recording */
export async function queueVoice(id: string, langWanted?: string) {
  await db.voice.update(id, { status: 'queued', error: undefined, updatedAt: Date.now(), ...(langWanted ? { langWanted } : {}) });
  void runTranscribe();
}

/** Start-up and after new voice notes: pick up queued work (and, with auto-transcribe on, untouched notes). */
export async function runTranscribe() {
  if (running) return;
  running = true;
  try {
    const s = await getSettings();
    const model = speechModelFor(s.modelProfile);
    if (!(await isSpeechReady(model.id))) return;
    await db.voice.where('status').equals('transcribing').modify({ status: 'queued' });
    for (;;) {
      const states = s.autoTranscribe ? ['queued', 'saved'] : ['queued'];
      const next = (await db.voice.where('status').anyOf(states).sortBy('createdAt'))[0];
      if (!next) break;
      await db.voice.update(next.id, { status: 'transcribing', updatedAt: Date.now() });
      try {
        // v0.14: const r = await transcribe(next.blob, model.id, s.voiceLanguage ?? 'auto');
        const r = await transcribe(next.blob, model.id, next.langWanted ?? s.voiceLanguage ?? 'auto');
        // v0.13: await saveTranscript(next.id, r.text, r.language);
        await saveTranscript(next.id, await applyTranscript(r.text), r.language); // v0.14: your word fixes
        await db.voice.update(next.id, { status: 'done', error: undefined });
      } catch (e) {
        await db.voice.update(next.id, { status: 'failed', error: String((e as Error)?.message ?? e), updatedAt: Date.now() });
      }
    }
  } finally {
    running = false;
  }
}

/** Save (or edit) a transcript and keep its mirror note in step. */
export async function saveTranscript(voiceId: string, text: string, language?: string) {
  const v = await db.voice.get(voiceId);
  if (!v) return;
  const s = await getSettings();
  const now = Date.now();
  // v0.14: const label = `[${v.fileName}] `;
  // v0.15: the note says which recording and language it came from, and ends with a short summary
  const lang = language ?? v.language ?? (text.trim() ? detectLanguage(text) : undefined);
  const label = `[${v.fileName}${lang && LANG_LABEL[lang] ? ' · ' + LANG_LABEL[lang] : ''}] `;
  const summary = text.trim() ? extractiveSummary([text], [], 220) : '';
  const body = label + text + (summary && summary !== text.trim() ? '\nSummary: ' + summary : '');
  let noteId = v.noteId;
  const existing = noteId ? await db.notes.get(noteId) : undefined;
  // v0.14: if (existing) await db.notes.update(existing.id, { text: label + text, updatedAt: now, updatedBy: actor(s) });
  if (existing) await db.notes.update(existing.id, { text: body, updatedAt: now, updatedBy: actor(s) });
  else if (text.trim()) {
    noteId = uid();
    // v0.14: ...text: label + text...
    await db.notes.put({ id: noteId, leadId: v.leadId, kind: 'voice-transcript', text: body, createdAt: now, updatedAt: now, createdBy: actor(s), updatedBy: actor(s) });
  }
  // v0.14: await db.voice.update(voiceId, { transcript: text, language: language ?? v.language, noteId, updatedAt: now });
  await db.voice.update(voiceId, { transcript: text, language: lang, summary: summary || undefined, noteId, updatedAt: now });
  // v0.5: fill empty lead fields and refresh the summary from what was said
  if (text.trim()) await autoFill(v.leadId, 'voice').catch(() => undefined);
}

// new voice notes trigger the queue (after the write commits)
db.voice.hook('creating', () => { setTimeout(() => void runTranscribe(), 50); });
