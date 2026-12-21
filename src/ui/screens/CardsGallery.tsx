// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { ImgBlob } from '../components/MediaThumb';
import { go } from '../router';
import Icon from '../components/Icon';
import { ago } from '../components/Avatar';

/** v0.11 Cards tab: every card photo, newest first, with who added it and when. Tap one to open its lead. */
export default function CardsGallery() {
  // v0.11: const cards = useLiveQuery(() => db.cards.reverse().sortBy('createdAt'), [], []);
  // v0.20: leave out deleted cards and the cards of deleted leads
  const cards = useLiveQuery(async () => {
    const liveIds = new Set((await db.leads.where('deleted').equals(0).toArray()).map((l) => l.leadId));
    return (await db.cards.reverse().sortBy('createdAt')).filter((c) => !c.deleted && liveIds.has(c.leadId));
  }, [], []);
  const [q, setQ] = useState('');
  const ql = q.trim().toLowerCase();
  const shown = cards.filter((c) => !ql || c.fileName.toLowerCase().includes(ql) || (c.createdBy ?? '').toLowerCase().includes(ql));
  return (
    <div className="screen">
      <p className="path">bcs://cards</p>
      <h1>Cards <small className="muted">{shown.length}</small></h1>
      <label className="searchbox"><Icon name="search" size={18} /><input placeholder="Search by lead ID, company, name or who added it" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search card photos" /></label>
      <div className="cardgrid">
        {shown.map((c) => (
          <figure key={c.id} onClick={() => go(`lead/${encodeURIComponent(c.leadId)}/cards`)}>
            <ImgBlob blob={c.blob} alt={c.fileName} className="cardimg" />
            <figcaption className="mono small">{c.fileName}<br /><span className="muted">{c.createdBy} · {ago(c.createdAt)}</span></figcaption>
          </figure>
        ))}
      </div>
      {!shown.length && <div className="empty"><p className="muted">No card photos yet.</p><button className="btn primary" onClick={() => go('camera/single')}>Scan a card</button></div>}
    </div>
  );
}

// ---- v0.10 CardsGallery.tsx, replaced in v0.11 (kept for reference) ----
// v0.10: import { useState } from 'react';
// v0.10: import { useLiveQuery } from 'dexie-react-hooks';
// v0.10: import { db } from '../../db/schema';
// v0.10: import { ImgBlob } from '../components/MediaThumb';
// v0.10: import { go } from '../router';
// v0.10: 
// v0.10: export default function CardsGallery() {
// v0.10:   const cards = useLiveQuery(() => db.cards.reverse().sortBy('createdAt'), [], []);
// v0.10:   const [q, setQ] = useState('');
// v0.10:   const shown = cards.filter((c) => !q || c.fileName.toLowerCase().includes(q.toLowerCase()));
// v0.10:   return (
// v0.10:     <div className="screen">
// v0.10:       <h1>Cards <small className="muted">{shown.length}</small></h1>
// v0.10:       <input className="search" placeholder="Search by lead ID, company or name" value={q} onChange={(e) => setQ(e.target.value)} />
// v0.10:       <div className="cardgrid">
// v0.10:         {shown.map((c) => (
// v0.10:           <figure key={c.id} onClick={() => go(`lead/${encodeURIComponent(c.leadId)}/cards`)}>
// v0.10:             <ImgBlob blob={c.blob} alt={c.fileName} className="cardimg" />
// v0.10:             <figcaption className="mono small">{c.fileName}</figcaption>
// v0.10:           </figure>
// v0.10:         ))}
// v0.10:       </div>
// v0.10:       {!shown.length && <p className="muted center">No card images yet.</p>}
// v0.10:     </div>
// v0.10:   );
// v0.10: }
