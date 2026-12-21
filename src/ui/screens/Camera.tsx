// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Buddy from '../components/Buddy';
import { db } from '../../db/schema';
import { go } from '../router';
import { enqueueScan, addCodeDraft } from '../../services/scanQueue';
import { readCodes } from '../../services/codes';
import { grayFrame, meanAbsDiff, sharpness, photoProblems } from '../../utils/image';
import { DEMO } from '../../demo/flag';
// v0.13: quick follow-up after each scan
import FollowUpSheet from '../components/FollowUpSheet';
import { followOpen } from '../../services/followUp';

// v0.9: preview build only; which sample card or code the next sample shot uses
let demoN = 0;

// v0.2: type Mode = 'single' | 'front-back' | 'batch';
type Mode = 'single' | 'front-back' | 'batch' | 'qr';
const MODES: { key: Mode; label: string; hint: string }[] = [
  // v0.14: { key: 'single', label: 'Single', hint: 'One card per photo. Keep shooting; cards are read in the background.' },
  // v0.15: the box is only a guide; the card can be anywhere in the picture, at any angle
  { key: 'single', label: 'Single', hint: 'One card per photo, anywhere in the picture and at any angle. The box is just a guide.' },
  { key: 'front-back', label: 'Front + back', hint: 'Shoot the front, then the back of the same card.' },
  { key: 'batch', label: 'Batch', hint: 'Lay up to 6 cards flat with a little space between them.' },
  { key: 'qr', label: 'QR / barcode', hint: 'Point at a QR code or barcode. It is read as soon as it is in view.' }
];

/** Live camera with a card guide, auto-capture and three capture modes. */
export default function Camera({ initialMode }: { initialMode?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>((MODES.find((m) => m.key === initialMode)?.key) ?? 'single');
  const [front, setFront] = useState<Blob | null>(null);
  const [auto, setAuto] = useState(true);
  const [torch, setTorch] = useState(false);
  const [torchOk, setTorchOk] = useState(false);
  const [err, setErr] = useState('');
  const [flash, setFlash] = useState(false);
  const [camMsg, setCamMsg] = useState(''); // v0.36: a short message instead of a silent tap (camera paused, photo not saved)
  const [camKey, setCamKey] = useState(0); // v0.36: bump to start the camera again
  const [shots, setShots] = useState(0);
  const [lastCode, setLastCode] = useState<{ text: string; format: string; contact: boolean } | null>(null);
  const waiting = useLiveQuery(() => db.drafts.where('status').anyOf('queued', 'processing').count(), [], 0);
  const ready = useLiveQuery(() => db.drafts.where('status').anyOf('ready', 'failed').count(), [], 0);
  // v0.13: the scan the quick follow-up step is open for (note, voice note, quality, type)
  const [follow, setFollow] = useState<{ id: string; batch?: boolean } | null>(null);
  const askAfter = useLiveQuery(async () => (await db.settings.get('settings'))?.askAfterScan !== false, [], true);
  // v0.15a: const ask = (id: string | undefined, batch?: boolean) => { if (id && askAfter) setFollow({ id, batch }); };
  // v0.15: marked open at once, so a fast reading never turns the scan into a lead before the step shows
  const ask = (id: string | undefined, batch?: boolean) => { if (id && askAfter) { followOpen(id, true); setFollow({ id, batch }); } };

  // start / stop the camera
  useEffect(() => {
    let stopped = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = s;
        if (videoRef.current) { videoRef.current.srcObject = s; await videoRef.current.play().catch(() => undefined); }
        const caps = (s.getVideoTracks()[0].getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
        setTorchOk(!!caps.torch);
      } catch (e) {
        setErr('Camera is not available (' + ((e as Error).name || 'error') + '). You can pick photos from the gallery instead.');
      }
    })();
    return () => { stopped = true; streamRef.current?.getTracks().forEach((t) => t.stop()); };
  // v0.29: }, []);
  }, [camKey]); // v0.36: also restarts when the camera feed was lost

  // v0.36: phones pause or end the camera feed after a pop-up, the voice recorder or switching apps; start it again on return
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      const tr = streamRef.current?.getVideoTracks()[0];
      if (!tr || tr.readyState === 'ended') setCamKey((k) => k + 1);
      else void videoRef.current?.play().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);

  useEffect(() => {
    const t = streamRef.current?.getVideoTracks()[0];
    if (t && torchOk) t.applyConstraints({ advanced: [{ torch } as MediaTrackConstraintSet] }).catch(() => undefined);
  }, [torch, torchOk]);

  async function grab(): Promise<Blob | null> {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    return new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', 0.92));
  }

  // v0.15: every shot is shown first with a quick check (blur, dark, glare): Use photo or Retake.
  // A good auto-captured shot is used by itself after a moment; one with a problem waits for you.
  const [preview, setPreview] = useState<{ blob: Blob; url: string; warn: string[]; auto: boolean } | null>(null);
  const openedAt = useRef(Date.now());
  const unread = useLiveQuery(() => db.drafts.filter((d) => !!d.hold && d.updatedAt >= openedAt.current).count(), [], 0);
  async function handle(blob: Blob, auto = false) {
    setFlash(true); setTimeout(() => setFlash(false), 150);
    navigator.vibrate?.(30);
    // v0.35: const warn = await photoProblems(blob);
    const warn = await photoProblems(blob).catch(() => [] as string[]); // v0.36: a failed check never blocks the photo
    setPreview({ blob, url: URL.createObjectURL(blob), warn, auto });
  }
  function closePreview() { setPreview((p) => { if (p) URL.revokeObjectURL(p.url); return null; }); }
  // v0.35: async function usePhoto() { const p = preview; closePreview(); if (p) await accept(p.blob); }
  // v0.36: say so when the photo could not be saved, instead of nothing happening
  async function usePhoto() {
    const p = preview; closePreview();
    if (!p) return;
    try { await accept(p.blob); setCamMsg(''); }
    catch (e) { setCamMsg('The photo could not be saved (' + ((e as Error).message || 'error') + '). Try again, or pick it from Gallery.'); }
  }
  useEffect(() => {
    if (!preview?.auto || preview.warn.length) return;
    const id = window.setTimeout(() => void usePhoto(), 1400);
    return () => window.clearTimeout(id);
  }, [preview]); // eslint-disable-line react-hooks/exhaustive-deps

  // v0.15a: handle(blob) put the photo in the queue straight away; it is now accept(), called from the preview
  async function accept(blob: Blob) {
    // v0.12: if (mode === 'single') { await enqueueScan('card', [{ blob, side: 'F' }]); setShots((n) => n + 1); }
    // v0.12: else if (mode === 'batch') { await enqueueScan('batch-source', [{ blob, side: 'O' }]); setShots((n) => n + 1); }
    // v0.12: else if (!front) setFront(blob);
    // v0.12: else { await enqueueScan('front-back', [{ blob: front, side: 'F' }, { blob, side: 'B' }]); setFront(null); setShots((n) => n + 1); }
    // v0.13: the photo is saved first, then the quick follow-up step opens for it
    if (mode === 'single') { ask(await enqueueScan('card', [{ blob, side: 'F' }])); setShots((n) => n + 1); }
    else if (mode === 'batch') { ask(await enqueueScan('batch-source', [{ blob, side: 'O' }]), true); setShots((n) => n + 1); }
    else if (!front) setFront(blob);
    else { ask(await enqueueScan('front-back', [{ blob: front, side: 'F' }, { blob, side: 'B' }])); setFront(null); setShots((n) => n + 1); }
  }

  // v0.15a: async function shoot() { const b = await grab(); if (b) await handle(b); }
  // v0.35: async function shoot(auto = false) { const b = await grab(); if (b) await handle(b, auto); }
  // v0.36: no picture means the camera feed stopped: start it again and say so, instead of ignoring the tap
  async function shoot(auto = false) {
    let b = await grab();
    if (!b) { await videoRef.current?.play().catch(() => undefined); b = await grab(); }
    if (b) { setCamMsg(''); await handle(b, auto); return; }
    if (auto) return;
    setCamKey((k) => k + 1);
    setCamMsg('The camera was paused. It is starting again; tap the button once more.');
  }

  /** v0.9 preview: the page cannot open the camera, so a sample card or code stands in for the photo. */
  async function demoShot() {
    const s = await import('../../demo/samples');
    const f = await import('../../demo/fake');
    if (mode === 'qr') {
      const { generateCode } = await import('../../services/codes');
      // v0.9: const code = demoN++ % 2 === 0 ? { type: 'qrcode' as const, text: s.SAMPLE_VCARD.replace('Neha', 'Kavya').replace('Gupta', 'Rao').replace(/neha\.gupta/, 'kavya.rao') } : { type: 'code128' as const, text: 'SKU-48213' };
      // v0.9 fix: replace every mention, so the sample contact is Kavya Rao throughout
      const code = demoN++ % 2 === 0 ? { type: 'qrcode' as const, text: s.SAMPLE_VCARD.replace(/Neha/g, 'Kavya').replace(/Gupta/g, 'Rao').replace(/neha\.gupta/g, 'kavya.rao') } : { type: 'code128' as const, text: 'SKU-48213' };
      const img = await generateCode(code.type, code.text, 6);
      const found = await readCodes(img).catch(() => []);
      for (const c of found) {
        const r = await addCodeDraft(c);
        setLastCode({ text: c.text, format: c.format, contact: r.isContact });
        if (r.isContact) ask(r.id); // v0.13
      }
      if (!found.length) setLastCode({ text: 'No QR code or barcode found in that photo.', format: '', contact: false });
      return;
    }
    if (mode === 'batch') {
      const p = await s.batchPhoto(['james', 'lisa', 'arjun']);
      f.expectLines(p.lines);
      await handle(p.blob);
      return;
    }
    if (mode === 'front-back') {
      const p = await s.cardPhoto('karan', front ? 'B' : 'F');
      f.expectLines(p.lines);
      await handle(p.blob);
      return;
    }
    const keys = ['sneha', 'james', 'rohit', 'lisa', 'arjun'];
    const p = await s.cardPhoto(keys[demoN++ % keys.length]);
    f.expectLines(p.lines);
    await handle(p.blob);
  }

  // auto-capture: shoot when the picture has been still and sharp for a moment, then wait for movement
  useEffect(() => {
    // v0.2: if (!auto || err) return;
    // v0.12: if (!auto || err || mode === 'qr') return;
    // v0.13: no auto-capture while the follow-up step is open
    // v0.15a: if (!auto || err || mode === 'qr' || follow) return;
    if (!auto || err || mode === 'qr' || follow || preview) return;
    const W = 96, H = 60;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    let prev: Float32Array | null = null, still = 0, armed = true, busy = false;
    const id = window.setInterval(async () => {
      const v = videoRef.current;
      if (!v || !v.videoWidth || busy) return;
      const g = grayFrame(v, W, H, ctx);
      const diff = prev ? meanAbsDiff(prev, g) : 99;
      prev = g;
      if (diff > 12) { armed = true; still = 0; return; }   // camera moved: ready for the next card
      if (diff < 3) still++; else still = 0;
      if (armed && still >= 6 && sharpness(g, W, H) > 60) {
        armed = false; still = 0; busy = true;
        await shoot(true);
        busy = false;
      }
    }, 150);
    return () => window.clearInterval(id);
  // v0.12: }, [auto, err, mode, front]);
  // v0.15a: }, [auto, err, mode, front, follow]);
  }, [auto, err, mode, front, follow, preview]);

  // v0.3: QR / barcode mode reads live frames a few times a second
  useEffect(() => {
    // v0.12: if (mode !== 'qr' || err) return;
    if (mode !== 'qr' || err || follow) return;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    let busy = false;
    const seen = new Map<string, number>();
    const id = window.setInterval(async () => {
      const v = videoRef.current;
      if (!v || !v.videoWidth || busy) return;
      busy = true;
      try {
        const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const found = await readCodes(ctx.getImageData(0, 0, c.width, c.height));
        for (const f of found) {
          const at = seen.get(f.text);
          if (at && Date.now() - at < 8000) continue; // same code still in view
          seen.set(f.text, Date.now());
          const r = await addCodeDraft(f);
          navigator.vibrate?.(40);
          setFlash(true); setTimeout(() => setFlash(false), 150);
          setLastCode({ text: f.text, format: f.format, contact: r.isContact });
          setShots((n) => n + 1);
          if (r.isContact) { ask(r.id); break; } // v0.13
        }
      } catch { /* keep scanning */ } finally { busy = false; }
    }, 350);
    return () => window.clearInterval(id);
  // v0.12: }, [mode, err]);
  }, [mode, err, follow, askAfter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pickFiles(files: FileList | null) {
    if (!files?.length) return;
    const fs = [...files];
    if (mode === 'qr') {
      for (const f of fs) {
        const found = await readCodes(f).catch(() => []);
        // v0.12: for (const c of found) await addCodeDraft(c);
        for (const c of found) { const r = await addCodeDraft(c); if (r.isContact && fs.length === 1 && found.length === 1) ask(r.id); }
        if (!found.length) setLastCode({ text: 'No QR code or barcode found in that photo.', format: '', contact: false });
      }
    } else if (mode === 'front-back') {
      // v0.12: for (let i = 0; i < fs.length; i += 2) await enqueueScan(fs[i + 1] ? 'front-back' : 'card', fs[i + 1] ? [{ blob: fs[i], side: 'F' }, { blob: fs[i + 1], side: 'B' }] : [{ blob: fs[i], side: 'F' }]);
      // v0.13: one card (front, or front and back) picked from the gallery gets the follow-up step too
      let last = '';
      for (let i = 0; i < fs.length; i += 2) last = await enqueueScan(fs[i + 1] ? 'front-back' : 'card', fs[i + 1] ? [{ blob: fs[i], side: 'F' }, { blob: fs[i + 1], side: 'B' }] : [{ blob: fs[i], side: 'F' }]);
      if (fs.length <= 2) ask(last);
    } else {
      // v0.12: for (const f of fs) await enqueueScan(mode === 'batch' ? 'batch-source' : 'card', [{ blob: f, side: mode === 'batch' ? 'O' : 'F' }]);
      let last = '';
      for (const f of fs) last = await enqueueScan(mode === 'batch' ? 'batch-source' : 'card', [{ blob: f, side: mode === 'batch' ? 'O' : 'F' }]);
      if (fs.length === 1) ask(last, mode === 'batch');
    }
    setShots((n) => n + fs.length);
  }

  const hint = mode === 'front-back' ? (front ? 'Now turn the card over and shoot the back.' : 'Shoot the front of the card.') : MODES.find((m) => m.key === mode)!.hint;

  return (
    <div className="camera">
      <div className="cam-view">
        {err ? <p className="cam-err">{err}</p> : <video ref={videoRef} playsInline muted />}
        {/* v0.2: {!err && <div className={'cam-guide ' + (mode === 'batch' ? 'wide' : '')} />} */}
        {!err && <div className={'cam-guide ' + (mode === 'batch' ? 'wide' : mode === 'qr' ? 'square' : '')} />}
        {flash && <div className="cam-flash" />}
        <button className="cam-close" onClick={() => go('home')} aria-label="Close camera">✕</button>
        {torchOk && <button className={'cam-torch ' + (torch ? 'on' : '')} onClick={() => setTorch((t) => !t)} aria-label="Torch">⚡</button>}
      </div>
      <div className="cam-bar">
        <div className="seg">
          {MODES.map((m) => <button key={m.key} className={mode === m.key ? 'on' : ''} onClick={() => { setMode(m.key); setFront(null); }}>{m.label}</button>)}
        </div>
        {/* v0.9: <p className="muted small center">{hint}</p> */}
        {/* v0.10: Bit gives the hint and cheers each shot */}
        <Buddy id="camera" compact mood={waiting ? 'scan' : shots ? 'party' : 'happy'} msg={waiting ? `Reading ${waiting} card${waiting > 1 ? 's' : ''}… keep shooting, I will catch up.` : shots ? `Got ${shots}! ${hint}` : hint} />
        {mode === 'qr' && lastCode && (
          <p className="small center"><b>{lastCode.format ? lastCode.format + ': ' : ''}</b>{lastCode.text.length > 80 ? lastCode.text.slice(0, 80) + '…' : lastCode.text}{lastCode.format ? (lastCode.contact ? ' · contact found, waiting in Review' : ' · saved to Review as a note') : ''}</p>
        )}
        <div className="cam-actions">
          <button className="btn" onClick={() => fileRef.current?.click()}>Gallery</button>
          {/* v0.2: <button className="shutter" onClick={shoot} disabled={!!err} aria-label="Take photo" /> */}
          <button className="shutter" onClick={() => void shoot()} disabled={!!err || mode === 'qr'} aria-label="Take photo" />
          <button className="btn" onClick={() => go('review')}>Review{ready ? ` (${ready})` : ''}</button>
        </div>
        {/* v0.2: the auto-capture checkbox was always shown; v0.3 hides it in QR mode */}
        {DEMO && <button className="btn primary" onClick={() => void demoShot()}>{mode === 'qr' ? 'Scan a sample code' : mode === 'front-back' ? (front ? 'Shoot sample back' : 'Shoot sample front') : mode === 'batch' ? 'Shoot sample photo of 3 cards' : 'Shoot a sample card'}</button>}
        {mode !== 'qr' && <label className="small center"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Auto-capture when the card is steady</label>}
        <p className="muted small center">{shots ? `${shots} taken this session · ` : ''}{waiting ? `${waiting} being read…` : 'Queue is clear'}</p>
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void pickFiles(e.target.files); e.target.value = ''; }} />
      {/* v0.15: a card that could not be read after the shot */}
      {/* v0.36 */}
      {camMsg && <p className="cam-hint" role="alert" onClick={() => setCamMsg('')}>{camMsg}</p>}
      {unread > 0 && <button className="cam-unread" onClick={() => go('review')}>⚠ {unread} card{unread > 1 ? 's' : ''} could not be read or need{unread > 1 ? '' : 's'} a check · open Review</button>}
      {preview && (
        <div className="cam-preview">
          <img src={preview.url} alt="Photo just taken" />
          {preview.warn.length > 0
            ? <div className="cam-pv-warn"><b>This photo may not be readable</b>{preview.warn.map((w) => <p key={w}>{w}</p>)}</div>
            : <div className="cam-pv-ok">{preview.auto ? 'Looks good · using it…' : 'Looks good'}</div>}
          <div className="cam-pv-actions">
            <button className="btn" onClick={closePreview}>Retake</button>
            <button className="btn primary" onClick={() => void usePhoto()}>{preview.warn.length ? 'Use anyway' : 'Use photo'}</button>
          </div>
        </div>
      )}
      {follow && <FollowUpSheet key={follow.id} draftId={follow.id} batch={follow.batch} onClose={() => setFollow(null)} />}
    </div>
  );
}
