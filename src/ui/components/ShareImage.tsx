// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: share any card, number or chart as a PNG that looks exactly like it does on screen
 * (same theme, colours and numbers). Drawn on the phone, nothing is uploaded; then the phone's
 * share sheet opens (WhatsApp status, mail…), or the file downloads where sharing is not possible.
 */
import { useState, type RefObject } from 'react';
import { toBlob } from 'html-to-image';
import { shareOrDownload } from '../../services/share';
import { slugify } from '../../utils/slug';
import { toast } from '../toast';
import Icon from './Icon';

/** Everything marked no-capture (share buttons, hints) is left out of the picture. */
const keep = (n: HTMLElement) => !(n.classList?.contains('no-capture'));

export async function shareNodeAsPng(node: HTMLElement, name: string) {
  const bg = getComputedStyle(document.body).backgroundColor || '#ffffff';
  const blob = await toBlob(node, { pixelRatio: Math.min(3, Math.max(2, window.devicePixelRatio || 2)), backgroundColor: bg, filter: keep, cacheBust: false,
    style: { margin: '0', transform: 'none', animation: 'none' } });
  if (!blob) throw new Error('could not draw the picture');
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  await shareOrDownload(`BCS_${slugify(name, 30) || 'share'}_${stamp}.png`, blob);
}

export function ShareImage({ target, name, label = 'Share as picture', className = '' }: { target: RefObject<HTMLElement | null>; name: string; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className={'share-img no-capture ' + className} aria-label={label} title={label} disabled={busy}
      onClick={async (e) => {
        e.stopPropagation();
        if (!target.current) return;
        setBusy(true);
        try { await shareNodeAsPng(target.current, name); } catch (err) { toast({ text: 'Could not make the picture: ' + (err as Error).message, tone: 'warn' }); } finally { setBusy(false); }
      }}>
      <Icon name="share" size={16} />
    </button>
  );
}
