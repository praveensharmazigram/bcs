// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { go } from '../router';
import Buddy, { hello } from '../components/Buddy';
import Icon from '../components/Icon';
import Avatar, { ago } from '../components/Avatar';
import { useDupCount, startOfToday } from '../counts';
import { useLook } from '../look';
// v0.15: import { quoteOfDay } from '../../content/quotes';
import QuoteCard from '../components/QuoteCard';
import { ShareImage } from '../components/ShareImage';
// v0.14: data safety and install
import { BackupCard, InstallCard } from '../components/Safety';
import { useOnline } from '../../services/online';

/**
 * v0.11 Home: a dashboard. Four live stat tiles (today, the top quality, waiting in Review, duplicates),
 * a "needs info" bar, quick actions and recent activity. Every way to capture is also under the Scan button.
 */
interface Act { at: number; leadId: string; icon: string; text: string; who?: string }

export default function Home({ onScan }: { onScan: (mode?: 'voice') => void }) {
  const settings = useLiveQuery(() => db.settings.get('settings'));
  const leads = useLiveQuery(() => db.leads.where('deleted').equals(0).toArray(), [], []);
  const toReview = useLiveQuery(() => db.drafts.count(), [], 0);
  const topQuality = useLiveQuery(async () => (await db.picklists.get('leadQuality'))?.values?.[0] ?? '', [], '');
  const dups = useDupCount();
  const look = useLook();
  const online = useOnline();
  // v0.15: const thought = useMemo(() => quoteOfDay(), []); (the moving quote card picks its own)
  const statsRef = useRef<HTMLDivElement>(null);
  const notes = useLiveQuery(() => db.notes.orderBy('createdAt').reverse().limit(6).toArray(), [], []);
  const voice = useLiveQuery(() => db.voice.orderBy('createdAt').reverse().limit(4).toArray(), [], []);
  const cards = useLiveQuery(() => db.cards.orderBy('createdAt').reverse().limit(4).toArray(), [], []);

  const today = startOfToday();
  const todayN = leads.filter((l) => l.createdAt >= today).length;
  const topN = topQuality ? leads.filter((l) => l.leadQuality === topQuality).length : 0;
  const needsInfo = leads.filter((l) => l.missingFields.length).length;
  const byId = useMemo(() => new Map(leads.map((l) => [l.leadId, l])), [leads]);

  const acts: Act[] = useMemo(() => {
    const a: Act[] = [];
    for (const l of leads) a.push({ at: l.createdAt, leadId: l.leadId, icon: 'plus', text: 'New lead', who: l.createdBy });
    for (const n of notes) a.push({ at: n.createdAt, leadId: n.leadId, icon: n.kind === 'voice-transcript' ? 'mic' : 'note', text: n.text.length > 70 ? n.text.slice(0, 70) + '…' : n.text, who: n.createdBy });
    for (const v of voice) a.push({ at: v.createdAt, leadId: v.leadId, icon: 'mic', text: `Voice note · ${v.durationSec ?? 0}s`, who: v.createdBy });
    for (const c of cards) a.push({ at: c.createdAt, leadId: c.leadId, icon: 'cards', text: 'Card photo added', who: c.createdBy });
    return a.filter((x) => byId.has(x.leadId)).sort((x, y) => y.at - x.at).slice(0, 6);
  }, [leads, notes, voice, cards, byId]);

  const tile = (to: string, icon: string, n: number, label: string, tone = '') => (
    <button className={'stat ' + tone} onClick={() => go(to)}>
      <span className="stat-top"><Icon name={icon} size={18} /><Icon name="chevron" size={16} className="muted" /></span>
      <b className="stat-n">{n}</b>
      <span className="stat-l">{label}</span>
    </button>
  );
  const quick = (icon: string, label: string, on: () => void) => (
    <button className="qa" onClick={on}><span className="qa-ic"><Icon name={icon} /></span><span>{label}</span></button>
  );

  return (
    <div className="screen">
      {/* v0.15: install panel first, at the very top, until BCS is installed or "Not now" is tapped */}
      <InstallCard />
      <header className="dash-head">
        <div className="grow">
          <p className="path">bcs://home</p>
          <h1 className="hello">{hello(settings?.userName)}</h1>
          <p className="muted small">
            {leads.length} lead{leads.length === 1 ? '' : 's'} on this phone{settings?.currentEvent ? <> · <span className="pill">{settings.currentEvent}</span></> : null}
          </p>
        </div>
        {/* v0.13: <span className="pill ok" title="Everything works without internet">● offline</span> */}
        <span className="pill ok" title="Everything works without internet">{online ? '● works offline' : '● offline ready'}</span>
      </header>

      {/* v0.10 Bit message, now shown by the floating Bit button */}
      <Buddy id="home" mood={toReview || needsInfo ? 'happy' : 'party'} msg={
        hello(settings?.userName) + '! ' + (toReview ? `${toReview} scan${toReview > 1 ? 's are' : ' is'} read and waiting in Review.`
          : needsInfo ? `${needsInfo} lead${needsInfo > 1 ? 's need' : ' needs'} a detail or two.`
          : leads.length ? `All ${leads.length} leads are in shape. Scan the next card when you are ready.` : 'Scan your first card and I will read it for you, no internet needed.')} />

      {/* v0.15: today's numbers can be shared as one picture (WhatsApp status, mail…) */}
      <div ref={statsRef} className="stats-share">
      <div className="share-head"><span className="path">{settings?.userName ? settings.userName + ' · ' : ''}{new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}{settings?.currentEvent ? ' · ' + settings.currentEvent : ''}</span><ShareImage target={statsRef} name="today numbers" label="Share today's numbers as a picture" /></div>
      <div className="stats">
        {tile('leads/today', 'clock', todayN, 'Added today')}
        {tile(topQuality ? 'leads/q:' + encodeURIComponent(topQuality) : 'leads', 'fire', topN, (topQuality || 'Top') + ' leads', 'hot')}
        {tile('review', 'inbox', toReview, 'Waiting in Review', toReview ? 'cyan' : '')}
        {tile('duplicates', 'dup', dups, 'Possible duplicates', dups ? 'warn' : '')}
      </div>
      </div>

      {/* v0.14: is the data safe, and is the app installed */}
      <BackupCard />
      {/* v0.14: <InstallCard /> (v0.15: moved to the top) */}

      {needsInfo > 0 && (
        <button className="alertbar" onClick={() => go('leads/needs-info')}>
          <Icon name="bolt" size={18} /> <span className="grow"><b>{needsInfo} lead{needsInfo > 1 ? 's' : ''} need info</b> · fill the gaps before you export</span> <Icon name="chevron" size={16} />
        </button>
      )}

      {/* v0.11: thought for today, with a little leaf touch (Settings > Look turns it off) */}
      {/* v0.14: {look.fun && ( */}
      {/* v0.14: <div className="thought" aria-label="Thought for today"> */}
      {/* v0.14: <span className="thought-leaf" aria-hidden="true">🌿</span> */}
      {/* v0.14: <span className="grow"><span className="path">thought for today</span><span className="thought-t">{thought}</span></span> */}
      {/* v0.14: <span className="thought-flower" aria-hidden="true">🌸</span> */}
      {/* v0.14: </div> */}
      {/* v0.14: )} */}
      {/* v0.15: a moving card with a new quote every few seconds, swipe, pause and share as a picture */}
      {look.fun && <QuoteCard />}

      <h2>Quick actions</h2>
      <div className="quick">
        {quick('scan', 'Scan', () => go('camera/single'))}
        {quick('layers', 'Batch', () => go('camera/batch'))}
        {quick('qr', 'QR code', () => go('camera/qr'))}
        {quick('mic', 'Voice', () => onScan('voice'))}
        {quick('keyboard', 'Type', () => go('new'))}
        {quick('export', 'Export', () => go('export'))}
        {quick('history', 'Reports', () => go('reports'))}
      </div>

      <div className="sec-head"><h2>Recent activity</h2><button className="link small" onClick={() => go('leads')}>All leads ›</button></div>
      <div className="feed">
        {acts.map((x, i) => {
          const l = byId.get(x.leadId)!;
          return (
            <button key={i} className="feed-row" onClick={() => go('lead/' + encodeURIComponent(x.leadId))}>
              <Avatar id={l.leadId} name={l.fullName} company={l.company} size={38} />
              <span className="grow">
                <b>{l.fullName || l.company || l.leadId}</b>
                <span className="feed-t"><Icon name={x.icon} size={14} /> {x.text}</span>
              </span>
              <span className="feed-when mono">{ago(x.at)}</span>
            </button>
          );
        })}
        {!acts.length && (
          <div className="empty">
            <p>No leads yet. {look.fun ? '🌱' : ''}</p>
            <button className="btn primary" onClick={() => onScan()}>Capture your first lead</button>
            {/* v0.11: a first-timer can try everything on sample data first */}
            <button className="btn" onClick={() => go('help/demo')}>Try the guided demo</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---- v0.10 Home.tsx, replaced in v0.11 by the dashboard above (kept for reference) ----
// v0.10: import { useRef, useState } from 'react';
// v0.10: import { useLiveQuery } from 'dexie-react-hooks';
// v0.10: import { db } from '../../db/schema';
// v0.10: import { go } from '../router';
// v0.10: import { pendingMedia } from '../pending';
// v0.10: import VoiceRecorder from '../components/VoiceRecorder';
// v0.10: import { enqueueScan } from '../../services/scanQueue';
// v0.10: import Buddy, { hello } from '../components/Buddy';
//
// v0.10: export default function Home() {
// v0.10:   const settings = useLiveQuery(() => db.settings.get('settings'));
// v0.10:   const total = useLiveQuery(() => db.leads.where('deleted').equals(0).count(), [], 0);
// v0.10:   const needsInfo = useLiveQuery(async () => (await db.leads.where('deleted').equals(0).toArray()).filter((l) => l.missingFields.length).length, [], 0);
// v0.10:   const fileRef = useRef<HTMLInputElement>(null);
// v0.10:   const backRef = useRef<HTMLInputElement>(null);
// v0.10:   const [showRec, setShowRec] = useState(false);
// v0.10:   const toReview = useLiveQuery(() => db.drafts.count(), [], 0);
// v0.10:   const galleryRef = useRef<HTMLInputElement>(null);
//
// v0.10:   // v0.1 (replaced in v0.2: photos now go to the background reading queue):
// v0.10:   // function onCard(files: FileList | null, side: 'F' | 'B') {
// v0.10:   //   if (!files?.length) return;
// v0.10:   //   [...files].forEach((f) => pendingMedia.addCard(f, side));
// v0.10:   //   go('new');
// v0.10:   // }
// v0.10:   async function onCard(files: FileList | null, side: 'F' | 'B') {
// v0.10:     if (!files?.length) return;
// v0.10:     for (const f of [...files]) await enqueueScan('card', [{ blob: f, side }]);
// v0.10:     go('review');
// v0.10:   }
//
// v0.10:   return (
// v0.10:     <div className="screen">
// v0.10:       <header className="hero">
// v0.10:         {/* v0.4: <h1>Capture a lead</h1> */}
// v0.10:         <p className="brand">BCS · Business Card Scanner</p>
// v0.10:         <h1>Capture a lead</h1>
// v0.10:         <p className="muted">
// v0.10:           {settings?.currentEvent ? <>Event: <b>{settings.currentEvent}</b> · </> : null}
// v0.10:           {total} leads{needsInfo ? <> · <a href="#/leads/needs-info">{needsInfo} need info</a></> : null}
// v0.10:         </p>
// v0.10:       </header>
//
// v0.10:       {/* v0.10: Bit greets you and points at what needs you first */}
// v0.10:       <Buddy id="home" mood={toReview || needsInfo ? 'happy' : 'party'} msg={
// v0.10:         hello(settings?.userName) + '! ' + (toReview ? `${toReview} scan${toReview > 1 ? 's are' : ' is'} read and waiting in Review.`
// v0.10:           : needsInfo ? `${needsInfo} lead${needsInfo > 1 ? 's need' : ' needs'} a detail or two.`
// v0.10:           : total ? `All ${total} leads are in shape. Scan the next card when you are ready.` : 'Scan your first card and I will read it for you, no internet needed.')} />
//
// v0.10:       {toReview > 0 && (
// v0.10:         <button className="row" onClick={() => go('review')}><b>{toReview} scan{toReview > 1 ? 's' : ''} to review</b> <span className="muted">· open to check and save as leads</span></button>
// v0.10:       )}
//
// v0.10:       <div className="grid2">
// v0.10:         {/* v0.1:
// v0.10:         <button className="tile" onClick={() => fileRef.current?.click()}>
// v0.10:           <span className="big">▭</span>Card photo<small>Front side</small>
// v0.10:         </button>
// v0.10:         <button className="tile" onClick={() => backRef.current?.click()}>
// v0.10:           <span className="big">▭▭</span>Front + back<small>Pick both images</small>
// v0.10:         </button>
// v0.10:         */}
// v0.10:         <button className="tile" onClick={() => go('camera/single')}>
// v0.10:           <span className="big">▭</span>Scan cards<small>Camera, auto-capture</small>
// v0.10:         </button>
// v0.10:         <button className="tile" onClick={() => go('camera/front-back')}>
// v0.10:           <span className="big">▭▭</span>Front + back<small>Two sides, one lead</small>
// v0.10:         </button>
// v0.10:         <button className="tile" onClick={() => setShowRec((v) => !v)}>
// v0.10:           <span className="big">🎙</span>Voice note<small>New lead from voice</small>
// v0.10:         </button>
// v0.10:         <button className="tile" onClick={() => go('new')}>
// v0.10:           <span className="big">✎</span>Manual entry<small>Type details</small>
// v0.10:         </button>
// v0.10:         {/* v0.1:
// v0.10:         <button className="tile soon" disabled title="Coming in build phase 2">
// v0.10:           <span className="big">▦</span>Batch scan<small>Phase 2</small>
// v0.10:         </button>
// v0.10:         */}
// v0.10:         <button className="tile" onClick={() => go('camera/batch')}>
// v0.10:           <span className="big">▦</span>Batch scan<small>Several cards, one photo</small>
// v0.10:         </button>
// v0.10:         <button className="tile" onClick={() => galleryRef.current?.click()}>
// v0.10:           <span className="big">🖼</span>From gallery<small>Pick card photos</small>
// v0.10:         </button>
// v0.10:         {/* v0.2:
// v0.10:         <button className="tile soon" disabled title="Coming in build phase 3">
// v0.10:           <span className="big">⌗</span>QR / Barcode<small>Phase 3</small>
// v0.10:         </button>
// v0.10:         */}
// v0.10:         <button className="tile" onClick={() => go('camera/qr')}>
// v0.10:           <span className="big">⌗</span>QR / Barcode<small>Scan a code</small>
// v0.10:         </button>
// v0.10:       </div>
//
// v0.10:       {showRec && (
// v0.10:         <div className="panel">
// v0.10:           <VoiceRecorder onDone={(blob, d) => { pendingMedia.addVoice(blob, d); go('new'); }} />
// v0.10:         </div>
// v0.10:       )}
//
// v0.10:       {/* v0.1: <p className="muted small">Automatic card reading arrives in build phase 2. For now, photos are saved and linked to the lead with their final file names.</p> */}
// v0.10:       <p className="muted small">Cards are read on this device in the background. You can keep scanning and check them later under Review.</p>
//
// v0.10:       <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void onCard(e.target.files, 'F'); e.target.value = ''; }} />
// v0.10:       <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onCard(e.target.files, 'F')} />
// v0.10:       <input ref={backRef} type="file" accept="image/*" multiple hidden onChange={(e) => {
// v0.10:         const fs = e.target.files; if (!fs?.length) return;
// v0.10:         [...fs].forEach((f, i) => pendingMedia.addCard(f, i === 1 ? 'B' : i === 0 ? 'F' : 'O'));
// v0.10:         go('new');
// v0.10:       }} />
// v0.10:     </div>
// v0.10:   );
// v0.10: }
