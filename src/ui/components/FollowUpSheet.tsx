// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.13: opens right after a card is scanned or captured. Asks for lead quality and opportunity type (one tap
 * each), a note and a voice note. Every answer is saved to the scan the moment it is given (typing is saved
 * after a short pause, and at once when the app is hidden or closed), and a small "Saved" line shows it.
 * Anything left out is kept as a reminder on the lead. The card itself was saved before this sheet opened.
 */
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Sheet from './Sheet';
import VoiceRecorder from './VoiceRecorder';
import { db } from '../../db/schema';
import type { FollowUp } from '../../db/types';
import { useLearned, topPhrases, byUse } from '../../services/learn';
import { saveFollowUp, savePartialVoice, addFollowVoice, draftVoice, skippedItems, followOpen } from '../../services/followUp';
import { autoSaveReady } from '../../services/autoLead';

export default function FollowUpSheet({ draftId, batch, onClose }: { draftId: string; batch?: boolean; onClose: () => void }) {
  // v0.15: while this step is open the scan is not turned into a lead; leaving the screen also lets it go
  useEffect(() => { followOpen(draftId, true); return () => { followOpen(draftId, false); void autoSaveReady(); }; }, [draftId]);
  const draft = useLiveQuery(async () => (await db.drafts.get(draftId)) ?? (await db.drafts.where('parentId').equals(draftId).first()), [draftId]);
  const quality = useLiveQuery(async () => (await db.picklists.get('leadQuality'))?.values ?? [], [], [] as string[]);
  const types = useLiveQuery(async () => (await db.picklists.get('opportunityType'))?.values ?? [], [], [] as string[]);
  const learnedData = useLearned(); // v0.14: your common phrases and most used types
  const [f, setF] = useState<FollowUp>({});
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved'>('idle');
  const loaded = useRef(false);
  const noteRef = useRef('');
  const timer = useRef<number | undefined>(undefined);

  // start from anything already saved on this scan (for example after the app was reopened)
  useEffect(() => {
    if (loaded.current || !draft) return;
    loaded.current = true;
    setF(draft.followUp ?? {});
    setNote(draft.followUp?.note ?? ''); noteRef.current = draft.followUp?.note ?? '';
  }, [draft]);

  const write = async (patch: Partial<FollowUp>) => {
    setSaved('saving');
    await saveFollowUp(draftId, patch);
    setSaved('saved');
  };
  const flushNote = () => { window.clearTimeout(timer.current); timer.current = undefined; return write({ note: noteRef.current }); };
  const typeNote = (v: string) => {
    setNote(v); noteRef.current = v; setSaved('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { timer.current = undefined; void write({ note: noteRef.current }); }, 400);
  };

  // save the note at once if the app is hidden, switched away from or closed
  useEffect(() => {
    const now = () => { if (timer.current !== undefined) void flushNote(); };
    const vis = () => { if (document.visibilityState === 'hidden') now(); };
    window.addEventListener('pagehide', now);
    document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('pagehide', now); document.removeEventListener('visibilitychange', vis); now(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (k: 'quality' | 'type', v: string) => { const nv = f[k] === v ? undefined : v; setF((x) => ({ ...x, [k]: nv })); void write({ [k]: nv }); };

  // v0.35: async function finish() { await flushNote(); ...saveFollowUp(...); followOpen(...); onClose(); }
  // v0.36: Done always closes. The card and each answer were saved already; a failed last save only loses the
  // "left out" reminder list, so it must never keep the sheet stuck open.
  const closing = useRef(false);
  async function finish() {
    if (closing.current) return;
    closing.current = true;
    try {
      await flushNote();
      const d = (await db.drafts.get(draftId)) ?? (await db.drafts.where('parentId').equals(draftId).first());
      const latest = { ...(d?.followUp ?? {}), note: noteRef.current };
      await saveFollowUp(draftId, { skipped: skippedItems(latest, d ? draftVoice(d).length : 0), doneAt: Date.now() });
    } catch { /* kept: everything else was saved as it was given */ }
    finally {
      followOpen(draftId, false); void autoSaveReady(); // v0.15: now the scan can become a lead
      onClose();
    }
  }

  const voices = draft ? (draft.voice ?? []).length : 0;
  const fields = draft?.fields ?? {};
  const who = fields.fullName || fields.company;
  const reading = !draft ? 'Saved' : draft.status === 'ready' ? (who ? 'Read: ' + [fields.fullName, fields.company].filter(Boolean).join(' · ') : 'Read, ready to review')
    : draft.status === 'failed' ? 'Photo kept; it could not be read' : (draft.progress ?? 'Reading in the background');

  return (
    <Sheet open title="Card saved. A few quick details?" onClose={() => void finish()}>
      <p className="fu-status small"><span className="fu-ok">✓</span> <span className="grow">{reading}</span>
        <span className={'fu-saved mono' + (saved === 'saving' ? ' busy' : '')} aria-live="polite">{saved === 'saving' ? 'saving…' : saved === 'saved' ? 'saved ✓' : 'auto-save on'}</span></p>
      {batch && <p className="muted small">These details go on every card found in this photo.</p>}

      <p className="fu-label">Lead quality</p>
      <div className="chips fu-chips">{quality.map((v) => <button key={v} className={'chip q' + (f.quality === v ? ' on' : '')} aria-pressed={f.quality === v} onClick={() => pick('quality', v)}>{v}</button>)}</div>

      <p className="fu-label">Opportunity type</p>
      {/* v0.13: <div className="chips fu-chips">{types.map((v) => */}
      <div className="chips fu-chips">{byUse(learnedData, 'opportunityType', types).map((v) => <button key={v} className={'chip' + (f.type === v ? ' on' : '')} aria-pressed={f.type === v} onClick={() => pick('type', v)}>{v}</button>)}</div>

      <p className="fu-label">Note</p>
      <textarea className="fu-note" rows={3} value={note} placeholder="What did you talk about? Budget, timing, next step…" onChange={(e) => typeNote(e.target.value)} onBlur={() => void flushNote()} />
      {/* v0.14: phrases you often write, one tap to add */}
      {topPhrases(learnedData, note).length > 0 && (
        <div className="chips learn-chips" aria-label="Your common phrases">
          {topPhrases(learnedData, note).map((p) => <button key={p} className="chip sm" onClick={() => typeNote((note.trim() ? note.trim() + (/[.!?]$/.test(note.trim()) ? ' ' : '. ') : '') + p)}>+ {p}</button>)}
        </div>
      )}

      <p className="fu-label">Voice note {voices > 0 && <span className="pill ok">{voices} saved</span>}</p>
      <VoiceRecorder
        onProgress={(b, s) => { setSaved('saving'); void savePartialVoice(draftId, b, s).then(() => setSaved('saved')); }}
        onDone={(b, s) => { setSaved('saving'); void addFollowVoice(draftId, b, s).then(() => setSaved('saved')); }} />

      <div className="fu-actions">
        <button className="btn primary grow" onClick={() => void finish()}>Done, next card</button>
      </div>
      <p className="muted small center">Skip anything you like. What you leave out stays as a reminder on the lead.</p>
    </Sheet>
  );
}
