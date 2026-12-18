// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { go } from '../router';
import { ImgBlob } from '../components/MediaThumb';
import { retryDraft, retryFailed } from '../../services/scanQueue';
import { isPackReady } from '../../services/models';
import Buddy from '../components/Buddy';

/** Inbox of scanned cards waiting to be checked and saved as leads. */
export default function Review() {
  const drafts = useLiveQuery(() => db.drafts.orderBy('createdAt').reverse().toArray(), [], []);
  const ocrReady = useLiveQuery(() => isPackReady('ocr'), [], true);
  const failed = drafts.filter((d) => d.status === 'failed').length;

  async function remove(id: string) {
    if (confirm('Delete this scan? The photo will be removed.')) await db.drafts.delete(id);
  }

  return (
    <div className="screen">
      {/* v0.11: back to Home, where the review count shows */}
      <button className="link back" onClick={() => go('home')}>‹ Home</button>
      <h1>Scans to review</h1>
      {/* v0.10 */}
      <Buddy id="review" mood={drafts.some((d) => d.status === 'queued' || d.status === 'processing') ? 'scan' : drafts.length ? 'think' : 'party'} msg={
        drafts.some((d) => d.status === 'queued' || d.status === 'processing') ? 'Still reading some cards. The rest are ready to check.'
          // v0.15a: : drafts.length ? 'Open each scan, fix anything I misread, then save it as a lead.' : 'Inbox zero! Every scan is saved as a lead.'} />
          // v0.15: read cards become leads by themselves; only the ones that need you wait here
          : drafts.length ? 'These scans need you: open each one, check it, then save it as a lead.' : 'Inbox zero! Every card I could read is already saved as a lead.'} />
      {!ocrReady && (
        <div className="panel warn">
          The card reader is not downloaded yet, so photos are kept but not read.{' '}
          <button className="link" onClick={() => go('settings/models')}>Download it in Settings</button>
        </div>
      )}
      {failed > 0 && ocrReady && <button className="btn" onClick={() => void retryFailed()}>Retry {failed} failed</button>}
      {/* v0.15a: <p className="muted">Nothing waiting. Scanned cards appear here until you save them as leads.</p> */}
      {!drafts.length && <p className="muted">Nothing waiting. Cards that are read are saved as leads by themselves; a scan waits here only if it could not be read or matches a saved lead.</p>}
      <div className="list">
        {drafts.map((d) => {
          const f = d.fields ?? {};
          const title = f.fullName || f.company || (d.status === 'ready' ? 'No name found' : '');
          const thumb = d.cards[0]?.thumb ?? d.cards[0]?.blob ?? d.sources[0]?.blob;
          const same = d.cards.find((c) => c.sameAsLeadId)?.sameAsLeadId;
          return (
            <div key={d.id} className="row draft">
              <ImgBlob blob={thumb} alt="Card" className="thumb" />
              <div className="grow">
                <b>{title || (d.status === 'failed' ? 'Could not read' : 'Reading…')}</b>
                <div className="muted small">
                  {[f.title, f.company !== title ? f.company : '', f.emails?.[0]?.value, f.phones?.[0]?.display].filter(Boolean).join(' · ')}
                </div>
                <div className="small">
                  {d.status === 'queued' && 'Waiting in queue'}
                  {d.status === 'processing' && (d.progress ?? 'Working…')}
                  {d.status === 'failed' && <span className="bad">{d.error}</span>}
                  {d.status === 'ready' && d.hold && <span className="warn-text">{d.hold} </span>}
                  {same && <span className="warn-text"> Looks like a card already saved{same.startsWith('draft:') ? ' in another scan' : ` on ${same}`}.</span>}
                </div>
                {/* v0.13: what was given right after the scan, so it is clear nothing was lost */}
                {(d.followUp || d.voice?.length || d.voicePartial) && (
                  <div className="fu-tags">
                    {d.followUp?.quality && <span className="tag">{d.followUp.quality}</span>}
                    {d.followUp?.type && <span className="tag">{d.followUp.type}</span>}
                    {d.followUp?.note?.trim() && <span className="tag dim">note</span>}
                    {(d.voice?.length || d.voicePartial) && <span className="tag dim">voice ×{(d.voice?.length ?? 0) + (d.voicePartial ? 1 : 0)}</span>}
                  </div>
                )}
              </div>
              <div className="col">
                {(d.status === 'ready' || d.status === 'failed') && <button className="btn primary" onClick={() => go('new/draft/' + d.id)}>Open</button>}
                {d.status === 'failed' && <button className="btn" onClick={() => void retryDraft(d.id)}>Retry</button>}
                <button className="btn ghost" onClick={() => void remove(d.id)}>Delete</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
