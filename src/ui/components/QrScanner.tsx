// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.6: small live camera view that reads one QR code (used to pair phones for teamwork).
import { useEffect, useRef, useState } from 'react';
// v0.7: the camera starts once per scanner; the callbacks are read from refs so a screen refresh does not restart it
import { readCodes } from '../../services/codes';

export default function QrScanner({ onCode, accept = () => true }: { onCode: (text: string) => void; accept?: (text: string) => boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const done = useRef(false);
  const onCodeRef = useRef(onCode), acceptRef = useRef(accept);
  onCodeRef.current = onCode; acceptRef.current = accept;
  useEffect(() => {
    let off = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    let busy = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (off) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play().catch(() => undefined);
        const c = document.createElement('canvas');
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        if (off) return;
        timer = window.setInterval(async () => {
          if (busy || done.current || !v.videoWidth) return;
          busy = true;
          try {
            c.width = v.videoWidth; c.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            const found = await readCodes(ctx.getImageData(0, 0, c.width, c.height));
            const hit = found.find((f) => acceptRef.current(f.text));
            if (hit && !done.current) { done.current = true; navigator.vibrate?.(60); onCodeRef.current(hit.text); }
          } catch { /* try the next frame */ } finally { busy = false; }
        }, 350);
      } catch (e) {
        if (off) return;
        setErr((e as Error)?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow the camera, or paste the code below.' : 'The camera could not start. Paste the code below instead.');
      }
    })();
    return () => { off = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return err ? <p className="bad small">{err}</p> : <div className="qr-scan"><video ref={videoRef} playsInline muted /><div className="qr-frame" /></div>;
}
