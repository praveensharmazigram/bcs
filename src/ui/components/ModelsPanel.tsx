// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useEffect, useState } from 'react';
import { MODEL_PACKS, packSizeMB, isPackReady, downloadPack, deletePack, storageEstimate } from '../../services/models';
import { retryFailed } from '../../services/scanQueue';
import { getOcr } from '../../services/ocr';
import { SPEECH_MODELS, isSpeechReady, loadSpeech, removeSpeechModel } from '../../services/speech';
import { runTranscribe } from '../../services/transcribeQueue';
import { AI_MODELS, isAiReady, loadAi, removeAiModel, hasWebGpu, type AiJob } from '../../services/localAi';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';

/** Download / remove on-device AI models. Each model is downloaded once and then works offline. */
export default function ModelsPanel() {
  const [ready, setReady] = useState<Record<string, boolean>>({});
  const [prog, setProg] = useState<Record<string, number>>({});
  const [err, setErr] = useState<Record<string, string>>({});
  const [store, setStore] = useState<{ usedMB: number; quotaMB: number } | null>(null);

  const profile = useLiveQuery(() => db.settings.get('settings'))?.modelProfile ?? 'lite';
  async function refresh() {
    const r: Record<string, boolean> = {};
    for (const p of MODEL_PACKS) r[p.id] = await isPackReady(p.id);
    for (const m of SPEECH_MODELS) r[m.id] = await isSpeechReady(m.id);
    for (const m of AI_MODELS) r[m.id] = await isAiReady(m.job); // v0.5
    setReady(r);
    setStore(await storageEstimate());
  }
  useEffect(() => { void refresh(); }, []);

  async function get(id: string) {
    setErr((e) => ({ ...e, [id]: '' }));
    setProg((p) => ({ ...p, [id]: 0 }));
    try {
      await downloadPack(id, (done, total) => setProg((p) => ({ ...p, [id]: Math.min(100, Math.round((done / total) * 100)) })));
      if (id === 'ocr') {
        setProg((p) => ({ ...p, [id]: 100 }));
        await getOcr(); // start the reader once so its program is also stored for offline use
        await retryFailed(); // read the photos that were waiting for the model
      }
    } catch (e) {
      setErr((x) => ({ ...x, [id]: String((e as Error).message ?? e) }));
    } finally {
      setProg((p) => { const n = { ...p }; delete n[id]; return n; });
      await refresh();
    }
  }

  async function getSpeech(id: string) {
    setErr((e) => ({ ...e, [id]: '' }));
    setProg((p) => ({ ...p, [id]: 0 }));
    try {
      await loadSpeech(id, (done, total) => setProg((p) => ({ ...p, [id]: total ? Math.min(100, Math.round((done / total) * 100)) : 0 })));
      void runTranscribe(); // transcribe the voice notes that were waiting
    } catch (e) {
      setErr((x) => ({ ...x, [id]: 'Download failed. Check the connection and try again. (' + String((e as Error).message ?? e) + ')' }));
    } finally {
      setProg((p) => { const n = { ...p }; delete n[id]; return n; });
      await refresh();
    }
  }

  // v0.5: optional summary writer and smart scan
  async function getAi(job: AiJob, id: string) {
    setErr((e) => ({ ...e, [id]: '' }));
    setProg((p) => ({ ...p, [id]: 0 }));
    try {
      await loadAi(job, (done, total) => setProg((p) => ({ ...p, [id]: total ? Math.min(100, Math.round((done / total) * 100)) : 0 })));
      if (job === 'vision') await retryFailed();
    } catch (e) {
      setErr((x) => ({ ...x, [id]: 'Download failed. Check the connection and try again. (' + String((e as Error).message ?? e) + ')' }));
    } finally {
      setProg((p) => { const n = { ...p }; delete n[id]; return n; });
      await refresh();
    }
  }
  const gpu = hasWebGpu();

  return (
    <div className="list">
      {MODEL_PACKS.map((p) => (
        <div key={p.id} className="row" style={{ cursor: 'default' }}>
          <b>{p.label}</b>
          <div className="muted small">{p.purpose} · about {packSizeMB(p)} MB · {ready[p.id] ? 'downloaded, works offline' : 'not downloaded'}</div>
          {prog[p.id] !== undefined && <div className="progress"><div style={{ width: prog[p.id] + '%' }} /></div>}
          {err[p.id] && <div className="bad small">{err[p.id]}</div>}
          <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
            {!ready[p.id] && <button className="btn primary sm" disabled={prog[p.id] !== undefined} onClick={() => void get(p.id)}>Download</button>}
            {ready[p.id] && <button className="btn sm" onClick={async () => { if (confirm('Remove this model? You can download it again later.')) { await deletePack(p.id); await refresh(); } }}>Remove</button>}
          </div>
        </div>
      ))}
      {SPEECH_MODELS.map((m) => (
        <div key={m.id} className="row" style={{ cursor: 'default' }}>
          <b>{m.label}</b>{m.profile === profile && <span className="badge src">in use</span>}
          <div className="muted small">English, Hindi and mixed speech · about {m.approxMB} MB · {ready[m.id] ? 'downloaded, works offline' : 'not downloaded'}{m.profile !== profile ? ` · used when Model profile is ${m.profile}` : ''}</div>
          {prog[m.id] !== undefined && <div className="progress"><div style={{ width: prog[m.id] + '%' }} /></div>}
          {err[m.id] && <div className="bad small">{err[m.id]}</div>}
          <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
            {!ready[m.id] && <button className="btn primary sm" disabled={prog[m.id] !== undefined} onClick={() => void getSpeech(m.id)}>Download</button>}
            {ready[m.id] && <button className="btn sm" onClick={async () => { if (confirm('Remove this model? You can download it again later.')) { await removeSpeechModel(m.id); await refresh(); } }}>Remove</button>}
          </div>
        </div>
      ))}
      {AI_MODELS.map((m) => (
        <div key={m.id} className="row" style={{ cursor: 'default' }}>
          <b>{m.label}</b> <span className="badge src">optional</span>
          <div className="muted small">
            {m.job === 'summary' ? 'Writes the lead summary from notes and voice' : 'Reads handwriting and hard cards when the card reader is unsure'} · about {m.approxMB} MB · {ready[m.id] ? 'downloaded, works offline' : 'not downloaded'}
            {!gpu && ' · this browser has no WebGPU, so it runs slowly on the processor'}
          </div>
          {prog[m.id] !== undefined && <div className="progress"><div style={{ width: prog[m.id] + '%' }} /></div>}
          {err[m.id] && <div className="bad small">{err[m.id]}</div>}
          <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
            {!ready[m.id] && <button className="btn primary sm" disabled={prog[m.id] !== undefined} onClick={() => void getAi(m.job, m.id)}>Download</button>}
            {ready[m.id] && <button className="btn sm" onClick={async () => { if (confirm('Remove this model? You can download it again later.')) { await removeAiModel(m.job); await refresh(); } }}>Remove</button>}
          </div>
        </div>
      ))}
      {store && <p className="muted small">Storage used on this device: {store.usedMB} MB of about {store.quotaMB} MB available to the app.</p>}
    </div>
  );
}
