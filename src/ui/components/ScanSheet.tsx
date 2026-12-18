// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: the big centre Scan button opens this sheet: every way to capture a lead in one place
 * (camera modes, gallery, voice, typing), plus how many scans wait in Review.
 */
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import Sheet from './Sheet';
import Icon from './Icon';
import VoiceRecorder from './VoiceRecorder';
import { go } from '../router';
import { pendingMedia } from '../pending';
import { enqueueScan } from '../../services/scanQueue';

const WAYS = [
  { key: 'camera/single', icon: 'scan', label: 'Scan cards', sub: 'Auto-capture, read in the background' },
  { key: 'camera/front-back', icon: 'flip', label: 'Front + back', sub: 'Two sides, one lead' },
  { key: 'camera/batch', icon: 'layers', label: 'Batch scan', sub: 'Several cards in one photo' },
  { key: 'camera/qr', icon: 'qr', label: 'QR / barcode', sub: 'Read a code instantly' },
  { key: 'gallery', icon: 'image', label: 'From gallery', sub: 'Pick card photos' },
  { key: 'voice', icon: 'mic', label: 'Voice note', sub: 'Speak, I write it down' },
  { key: 'new', icon: 'keyboard', label: 'Type it in', sub: 'Manual entry' }
];

export default function ScanSheet({ open, voice, onClose }: { open: boolean; voice?: boolean; onClose: () => void }) {
  const toReview = useLiveQuery(() => db.drafts.count(), [], 0);
  const gallery = useRef<HTMLInputElement>(null);
  const [rec, setRec] = useState(false);
  const close = () => { setRec(false); onClose(); };
  useEffect(() => { if (open && voice) setRec(true); }, [open, voice]);

  async function fromGallery(files: FileList | null) {
    if (!files?.length) return;
    for (const f of [...files]) await enqueueScan('card', [{ blob: f, side: 'F' }]);
    close(); go('review');
  }
  function pick(k: string) {
    if (k === 'gallery') return gallery.current?.click();
    if (k === 'voice') return setRec(true);
    close(); go(k);
  }

  return (
    <Sheet open={open} onClose={close} title={rec ? 'New lead from a voice note' : 'Capture a lead'}>
      {rec ? (
        <div className="panel"><VoiceRecorder onDone={(blob, d) => { pendingMedia.addVoice(blob, d); close(); go('new'); }} /></div>
      ) : (
        <>
          <div className="ways">
            {WAYS.map((w, i) => (
              <button key={w.key} className={'way' + (i === 0 ? ' main' : '')} onClick={() => pick(w.key)}>
                <span className="way-ic"><Icon name={w.icon} size={i === 0 ? 28 : 22} /></span>
                {/* v0.11 first draft: <span className="way-t">{w.label}</span><small>{w.sub}</small> */}
                <span className="way-txt"><span className="way-t">{w.label}</span><small>{w.sub}</small></span>
              </button>
            ))}
          </div>
          {toReview > 0 && (
            <button className="row review-row" onClick={() => { close(); go('review'); }}>
              <Icon name="inbox" /> <span className="grow"><b>{toReview} scan{toReview > 1 ? 's' : ''} waiting in Review</b><br /><span className="muted small">Check them and save as leads</span></span> <Icon name="chevron" />
            </button>
          )}
        </>
      )}
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={(e) => { void fromGallery(e.target.files); e.target.value = ''; }} />
    </Sheet>
  );
}
