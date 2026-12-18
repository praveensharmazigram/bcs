// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useEffect, useState } from 'react';
import { generateCode, type GenType } from '../../services/codes';
import { ImgBlob } from './MediaThumb';
// v0.10: import { shareOrDownload, downloadBlob } from '../../services/export';
import { shareOrDownload, downloadBlob } from '../../services/share';

/** Shows a generated QR code / barcode with Download and Share buttons. */
export default function CodeImage({ type, text, fileName }: { type: GenType; text: string; fileName: string }) {
  const [blob, setBlob] = useState<Blob>();
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    setErr('');
    if (!text.trim()) { setBlob(undefined); return; }
    generateCode(type, text).then((b) => live && setBlob(b)).catch((e) => live && (setBlob(undefined), setErr(friendly(String(e?.message ?? e)))));
    return () => { live = false; };
  }, [type, text]);
  if (err) return <p className="bad small">{err}</p>;
  if (!blob) return null;
  return (
    <div className="codegen">
      <ImgBlob blob={blob} alt={type} />
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button className="btn sm" onClick={() => downloadBlob(fileName, blob)}>Download PNG</button>
        <button className="btn sm" onClick={() => void shareOrDownload(fileName, blob)}>Share</button>
      </div>
    </div>
  );
}

function friendly(m: string) {
  if (/bwipp\.(ean|upc)/i.test(m) || /checksum|digits/i.test(m)) return 'This barcode type needs digits only, of the right length (check the hint).';
  if (/too (big|long)|data too long/i.test(m)) return 'The text is too long for this code. Shorten it or use a QR code.';
  return 'This text cannot be made into that code type: ' + m.replace(/^bwipp\.\w+#?\d*:?\s*/i, '');
}
