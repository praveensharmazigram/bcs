// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useState } from 'react';
import { GEN_TYPES, type GenType } from '../../services/codes';
import CodeImage from '../components/CodeImage';
import { slugify } from '../../utils/slug';
import { go } from '../router';

/** Make a QR code or barcode from any text (works offline). */
export default function CodeMaker() {
  const [type, setType] = useState<GenType>('qrcode');
  const [text, setText] = useState('');
  const info = GEN_TYPES.find((g) => g.key === type)!;
  return (
    <div className="screen">
      <div className="topbar">{/* v0.10: <button className="link" onClick={() => history.back()}>‹ Back</button> */}<button className="link back" onClick={() => history.back()}>‹ Back</button></div>
      <h1>QR &amp; barcode maker</h1>
      <label className="field"><span>Type</span>
        <select value={type} onChange={(e) => setType(e.target.value as GenType)}>
          {GEN_TYPES.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
        </select>
      </label>
      <label className="field"><span>Content <small>· {info.hint}</small></span>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={type === 'qrcode' ? 'https://… or any text' : ''} />
      </label>
      <CodeImage type={type} text={text} fileName={`${type}_${slugify(text, 24) || 'code'}.png`} />
      <p className="muted small">To scan a code, use <button className="link" onClick={() => go('camera/qr')}>QR / barcode scan</button>. A lead's own contact QR is on the lead's QR tab.</p>
    </div>
  );
}
