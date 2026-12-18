// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useEffect, useRef, useState } from 'react';
import { DEMO } from '../../demo/flag';

/** Records a voice note with MediaRecorder (opus/webm, or mp4 on iOS Safari). */
// v0.12: export default function VoiceRecorder({ onDone }: { onDone: (blob: Blob, durationSec: number) => void }) {
/**
 * v0.13: onProgress gets the recording so far every second, so it can be saved while it is still running.
 * Closing the screen mid-recording now stops and keeps the recording (onDone) instead of dropping it.
 */
export default function VoiceRecorder({ onDone, onProgress }: { onDone: (blob: Blob, durationSec: number) => void; onProgress?: (blob: Blob, durationSec: number) => void }) {
  const [state, setState] = useState<'idle' | 'rec' | 'paused'>('idle');
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const secsRef = useRef(0);

  // v0.12: useEffect(() => () => { window.clearInterval(timer.current); rec.current?.stream.getTracks().forEach((t) => t.stop()); }, []);
  useEffect(() => () => {
    window.clearInterval(timer.current);
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop(); // onstop saves it and releases the mic
    else rec.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  async function start() {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      // v0.12: r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.ondataavailable = (e) => {
        if (!e.data.size) return;
        chunks.current.push(e.data);
        if (r.state !== 'inactive') onProgress?.(new Blob(chunks.current, { type: r.mimeType || 'audio/webm' }), secsRef.current);
      };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' });
        onDone(blob, secsRef.current);
      };
      r.start(1000);
      rec.current = r;
      setSecs(0); secsRef.current = 0;
      setState('rec');
      timer.current = window.setInterval(() => { if (rec.current?.state === 'recording') { secsRef.current += 1; setSecs(secsRef.current); } }, 1000);
    } catch (e) {
      setErr('Microphone not available. Allow mic access in the browser settings.');
    }
  }
  function stop() { window.clearInterval(timer.current); rec.current?.stop(); setState('idle'); }
  function pause() { if (rec.current?.state === 'recording') { rec.current.pause(); setState('paused'); } else { rec.current?.resume(); setState('rec'); } }

  const mmss = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  return (
    <div className="recorder">
      {state === 'idle' ? (
        <button className="btn primary" onClick={start}>● Record voice note</button>
      ) : (
        <div className="recbar">
          <span className={state === 'rec' ? 'dot live' : 'dot'} /> {mmss}
          <button className="btn" onClick={pause}>{state === 'rec' ? 'Pause' : 'Resume'}</button>
          <button className="btn primary" onClick={stop}>Stop &amp; save</button>
        </div>
      )}
      {/* v0.9: the preview page cannot use the microphone, so a short sample recording stands in */}
      {DEMO && state === 'idle' && <button className="btn" onClick={async () => onDone((await import('../../demo/samples')).sampleWav(3), 3)}>Add a sample voice note</button>}
      {err && <p className="err">{err}{DEMO ? ' In this preview, use "Add a sample voice note".' : ''}</p>}
    </div>
  );
}
