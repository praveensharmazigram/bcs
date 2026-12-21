// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.20: a lead's card photos, used in the lead view (Cards tab) and in lead edit.
 * Tap a photo to see it full size; the bin button deletes it after a check.
 * Also a small "are you sure" button used for deleting a lead, a card or a voice note.
 */
import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { deleteCard } from '../../db/repos/leads';
import { ImgBlob } from './MediaThumb';
import Sheet from './Sheet';
import Icon from './Icon';
import { ago } from './Avatar';

/** A button that asks first (in the app, not a browser pop-up) and then runs `onYes`. */
export function ConfirmDelete({ title, text, yes = 'Delete', className = 'iconbtn danger', label, children, onYes }:
  { title: string; text: string; yes?: string; className?: string; label: string; children?: ReactNode; onYes: () => Promise<void> | void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className={className} aria-label={label} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        {children ?? <Icon name="trash" size={16} />}
      </button>
      <Sheet open={open} title={title} onClose={() => setOpen(false)}>
        <p>{text}</p>
        <div className="row-btns">
          <button type="button" className="btn wide" onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" className="btn danger wide" disabled={busy} onClick={async () => { setBusy(true); try { await onYes(); setOpen(false); } finally { setBusy(false); } }}>{busy ? 'Deleting…' : yes}</button>
        </div>
      </Sheet>
    </>
  );
}

/** Full-size view of one photo; tap anywhere to close. */
export function BigImage({ blob, onClose }: { blob?: Blob; onClose: () => void }) {
  if (!blob) return null;
  return <div className="sheet-bg big-img" onClick={onClose}><ImgBlob blob={blob} alt="Card" className="fullimg" /></div>;
}

export default function LeadCards({ leadId, empty }: { leadId: string; empty?: string }) {
  const cards = useLiveQuery(() => db.cards.where('leadId').equals(leadId).sortBy('seq'), [leadId], []);
  const [big, setBig] = useState<Blob>();
  if (!cards.length) return empty ? <p className="muted small center">{empty}</p> : null;
  return (
    <>
      <div className="cardgrid">
        {cards.map((c) => (
          <figure key={c.id} className="card-fig">
            <ImgBlob blob={c.blob} alt={c.fileName} className="cardimg" onClick={() => setBig(c.blob)} />
            <ConfirmDelete className="iconbtn danger card-del" label={'Delete ' + c.fileName} title="Delete this card photo?"
              text={`${c.fileName} is removed from this lead on every linked phone. This cannot be undone.`} onYes={() => deleteCard(c.id)} />
            <figcaption className="mono small">{c.fileName}<br /><span className="muted">{c.createdBy} · {ago(c.createdAt)}</span></figcaption>
          </figure>
        ))}
      </div>
      <BigImage blob={big} onClose={() => setBig(undefined)} />
    </>
  );
}
