// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useEffect, useState } from 'react';
import type { VoiceNote } from '../../db/types';
import { queueVoice, saveTranscript } from '../../services/transcribeQueue';
import { learnTranscript } from '../../services/learn';
import { go } from '../router';
import { LANG_LABEL } from '../../utils/hinglish';

/** Transcript of one voice note: status, Transcribe button, and in-place editing. */
export default function VoiceTranscript({ v }: { v: VoiceNote }) {
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState(v.transcript ?? '');
  useEffect(() => { if (!edit) setText(v.transcript ?? ''); }, [v.transcript, edit]);

  if (v.status === 'queued') return <p className="muted small">Waiting to be transcribed. If the voice model is not downloaded yet, get it in <button className="link" onClick={() => go('settings/models')}>Settings &gt; AI models</button>.</p>;
  if (v.status === 'transcribing') return <p className="muted small">Transcribing on this device…</p>;
  if (edit) {
    return (
      <div>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} style={{ width: '100%' }} />
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn primary sm" onClick={async () => { await learnTranscript(v.transcript ?? '', text.trim()); await saveTranscript(v.id, text.trim()); setEdit(false); }}>Save</button>
          <button className="btn sm" onClick={() => setEdit(false)}>Cancel</button>
        </div>
      </div>
    );
  }
  // v0.15: language shown on every transcript, a short summary, and a way to redo it in another language
  const redo = (
    <label className="voice-lang">
      <span className="small muted">{v.transcript ? 'Redo as' : 'Language'}</span>
      <select value="" onChange={(e) => { if (e.target.value) void queueVoice(v.id, e.target.value); }}>
        <option value="">choose…</option>
        {['auto', 'en', 'hi', 'hinglish', 'translate'].map((k) => <option key={k} value={k}>{LANG_LABEL[k]}</option>)}
      </select>
    </label>
  );
  if (v.transcript) {
    return (
      <div>
        {/* v0.14: <p>{v.transcript}</p> */}
        {v.language && LANG_LABEL[v.language] && <span className="pill lang-pill">{LANG_LABEL[v.language]}</span>}
        <p>{v.transcript}</p>
        {v.summary && v.summary !== v.transcript.trim() && <p className="small voice-sum"><b>Summary:</b> {v.summary}</p>}
        <div className="voice-acts">
          <button className="link" onClick={() => setEdit(true)}>Edit transcript</button>
          {redo}
        </div>
      </div>
    );
  }
  return (
    <div>
      {v.status === 'failed' && <p className="bad small">Transcription failed: {v.error}</p>}
      {redo}
      <button className="btn sm" onClick={() => void queueVoice(v.id)}>Transcribe</button>{' '}
      <button className="link" onClick={() => setEdit(true)}>Type it instead</button>
      <p className="muted small">Needs the voice model once: <button className="link" onClick={() => go('settings/models')}>Settings &gt; AI models</button></p>
    </div>
  );
}
