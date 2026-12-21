// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { ScanChecks } from '../components/ScanChecks';
import { SOURCE_LABEL, CONFIDENCE_LABEL } from '../../parse/readKind'; // v0.25
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { learnFromNote } from '../../services/learn';
import { addCard, addNote, addVoice, softDelete } from '../../db/repos/leads';
import { autoFill, applyDetection, newSuggestions, detectContext, leadNotesText, writeSummary } from '../../services/assist';
import { saveLead, getLead, applyChanges } from '../../db/repos/leads';
import { detectFromText, type Detection } from '../../parse/noteDetector';
import NoteSuggestions from '../components/NoteSuggestions';
import { go } from '../router';
// v0.14: import { ImgBlob, AudioBlob } from '../components/MediaThumb';
import { ImgBlob } from '../components/MediaThumb';
import { QualityBadge, SourceBadge } from '../components/Badge';
import VoiceRecorder from '../components/VoiceRecorder';
import { FIELD_LABELS } from '../../services/missing';
import Buddy from '../components/Buddy';
import CodeImage from '../components/CodeImage';
// v0.14: import VoiceTranscript from '../components/VoiceTranscript';
import VoiceList from '../components/VoiceList';
import LeadCards, { ConfirmDelete } from '../components/LeadMedia'; // v0.20
import { leadToVCard } from '../../parse/codeParser';
import PresenceBanner from '../components/PresenceBanner';
import Avatar, { ago } from '../components/Avatar';
import Icon from '../components/Icon';
import Sheet from '../components/Sheet';
import type { Lead } from '../../db/types';

/**
 * v0.11 lead page: a header card with the person, their tags and one-tap Call / Email / Website / Quick edit,
 * then tabs (Info, Notes, Voice, Cards, QR, History). Adding a note, a voice note or a card photo, and quick
 * edits of quality, type and status, open in bottom sheets so you never leave the lead.
 * `action` "add" (from the address, such as lead/ID/notes/add) opens the add sheet of that tab straight away.
 */
// v0.13: reminders for what was skipped after the scan
import { FOLLOW_LABELS } from '../../services/followUp';
import { fieldLive } from '../../sync/lists'; // v0.15: removed custom fields are kept only as markers

const TABS = ['info', 'notes', 'voice', 'cards', 'qr', 'history'] as const;
type Sh = '' | 'note' | 'voice' | 'card' | 'quick' | 'more';

export default function LeadDetail({ leadId, tab = 'info', action }: { leadId: string; tab?: string; action?: string }) {
  const lead = useLiveQuery(() => db.leads.where('leadId').equals(leadId).first(), [leadId]);
  const cards = useLiveQuery(() => db.cards.where('leadId').equals(leadId).sortBy('seq'), [leadId], []);
  const notes = useLiveQuery(() => db.notes.where('leadId').equals(leadId).reverse().sortBy('createdAt'), [leadId], []);
  const voice = useLiveQuery(() => db.voice.where('leadId').equals(leadId).sortBy('seq'), [leadId], []);
  const defs = useLiveQuery(() => db.fieldDefs.toArray().then((a) => a.filter(fieldLive)), [], []);
  const picklists = useLiveQuery(() => db.picklists.toArray(), [], []);
  const dupLog = useLiveQuery(async () => (await db.dupLog.toArray()).filter((d) => d.leadIdA === leadId || d.leadIdB === leadId), [leadId], []);
  const [note, setNote] = useState('');
  const [big, setBig] = useState<Blob>();
  const fileRef = useRef<HTMLInputElement>(null);
  const [side, setSide] = useState<'F' | 'B' | 'O'>('F');
  const [sheet, setSheet] = useState<Sh>(action === 'add' ? (tab === 'voice' ? 'voice' : tab === 'cards' ? 'card' : 'note') : '');
  // v0.5: details found in the notes that the lead does not have yet
  const [sugs, setSugs] = useState<Detection[]>([]);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    if (!lead) return;
    let live = true;
    (async () => {
      const texts = await leadNotesText(leadId);
      const dets = texts.length ? detectFromText(texts.join('\n'), await detectContext()) : [];
      if (live) setSugs([...newSuggestions(lead, dets), ...dets.filter((d) => d.field.startsWith('fact.'))]);
    })();
    return () => { live = false; };
  }, [lead, notes.length, leadId]);

  if (lead === undefined) return <div className="screen"><p className="muted mono">&gt; loading lead…</p></div>;
  if (!lead) return <div className="screen"><button className="link back" onClick={() => go('leads')}>‹ Leads</button><p>Lead not found.</p></div>;
  const t = (x: string) => go(`lead/${encodeURIComponent(leadId)}/${x}`);
  const close = () => setSheet('');

  async function applySugs(ds: Detection[]) {
    if (!lead) return;
    const s = await db.settings.get('settings');
    let l = lead;
    for (const d of ds) l = applyDetection(l, d, 'suggestion', s?.defaultCountry ?? '');
    const latest = await getLead(leadId);
    if (!latest) return;
    const r = await saveLead(applyChanges(lead, l, latest));
    if (r.status === 'duplicate') alert('That detail matches another lead (' + r.matches.map((m) => m.lead.leadId).join(', ') + '). Open Edit to merge them.');
  }

  /** v0.11: quick edit of one dropdown field (quality, type, status) from the sheet */
  async function quickSet(field: 'leadQuality' | 'opportunityType' | 'status', v: string) {
    if (!lead) return;
    const latest = await getLead(leadId);
    if (!latest) return;
    const after: Lead = { ...lead, [field]: v || undefined, fieldSources: { ...lead.fieldSources, [field]: { from: 'manual' } } };
    await saveLead(applyChanges(lead, after, latest), { force: true });
  }

  async function refreshSummary() {
    if (!lead) return;
    setBusy('Writing summary…');
    try {
      const texts = await leadNotesText(leadId);
      const dets = texts.length ? detectFromText(texts.join('\n'), await detectContext()) : [];
      const sum = await writeSummary(texts, dets);
      const latest = sum.text ? await getLead(leadId) : undefined;
      if (latest) await saveLead({ ...latest, summary: sum.text, fieldSources: { ...latest.fieldSources, summary: { from: sum.from } } }, { force: true });
    } finally { setBusy(''); }
  }

  const row = (label: string, value?: string | null, src?: string, href?: string) =>
    value ? <div className="kv"><span>{label}</span><span>{href ? <a href={href}>{value}</a> : value} <SourceBadge from={src} /></span></div> : null;
  const pl = (k: string) => picklists.find((p) => p.key === k)?.values ?? [];
  const phone = lead.phones[0], email = lead.emails[0]?.value, web = lead.websites[0];
  const first = (lead.fullName || '').split(' ')[0] || 'this lead';
  const custom = defs.map((d) => { const v = lead.customFields[d.key]; return [d, v === undefined || v === '' ? null : Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)] as const; }).filter(([, v]) => v);

  const history = [
    { at: lead.createdAt, icon: 'plus', text: `Lead created by ${lead.createdBy}` },
    ...(lead.updatedAt !== lead.createdAt ? [{ at: lead.updatedAt, icon: 'edit', text: `Last change by ${lead.updatedBy}` }] : []),
    ...notes.map((n) => ({ at: n.createdAt, icon: n.kind === 'voice-transcript' ? 'mic' : 'note', text: `${n.kind === 'voice-transcript' ? 'Transcript' : n.kind === 'handwritten' ? 'Handwritten note' : 'Note'} by ${n.createdBy}` })),
    ...voice.map((v) => ({ at: v.createdAt, icon: 'mic', text: `Voice note (${v.durationSec ?? 0}s) by ${v.createdBy}` })),
    // v0.11 base: ...cards.map((c) => ({ at: c.createdAt, icon: 'cards', text: `Card photo ${c.fileName}` })),
    ...cards.map((c) => ({ at: c.createdAt, icon: 'cards', text: `Card photo ${c.fileName} by ${c.createdBy}` })),
    ...dupLog.map((d) => ({ at: d.at, icon: 'dup', text: `Duplicate check with ${d.leadIdA === leadId ? d.leadIdB : d.leadIdA}: ${d.action} by ${d.by}` }))
  ].sort((a, b) => b.at - a.at);

  return (
    <div className="screen lead-screen">
      <div className="topbar2">
        <button className="iconbtn" aria-label="Back to leads" onClick={() => go('leads')}><Icon name="back" /></button>
        <p className="path grow">lead://{lead.leadId}</p>
        <button className="iconbtn" aria-label="Edit all fields" onClick={() => go('edit/' + encodeURIComponent(leadId))}><Icon name="edit" /></button>
        {/* v0.20: delete in plain sight, not only under More */}
        <ConfirmDelete className="iconbtn" label="Delete lead" title={'Delete ' + (lead.fullName || lead.leadId) + '?'}
          text="The lead, its card photos, notes and voice notes leave every list and export, on every linked phone."
          onYes={async () => { await softDelete(leadId); go('leads'); }}><Icon name="trash" /></ConfirmDelete>
        <button className="iconbtn" aria-label="More" onClick={() => setSheet('more')}><Icon name="more" /></button>
      </div>

      <section className="hero-card">
        <div className="hc-top">
          <Avatar id={lead.leadId} name={lead.fullName} company={lead.company} size={60} />
          <div className="grow">
            <h1 className="hc-name">{lead.fullName || '(no name)'}</h1>
            <p className="hc-sub">{[lead.title, lead.company].filter(Boolean).join(' · ') || 'No company yet'}</p>
            {/* v0.11: who added and who last changed this lead (names come from each person's profile) */}
            <p className="hc-by mono">added by {lead.createdBy || 'unknown'} · {ago(lead.createdAt)}{lead.updatedAt !== lead.createdAt ? <> · updated by {lead.updatedBy || 'unknown'} · {ago(lead.updatedAt)}</> : null}</p>
          </div>
        </div>
        <div className="hc-tags">
          <QualityBadge v={lead.leadQuality} />
          {lead.opportunityType && <span className="tag">{lead.opportunityType}</span>}
          {lead.status && <span className="tag dim">{lead.status}</span>}
          {lead.eventName && <span className="tag dim">{lead.eventName}</span>}
          {/* v0.25: what was scanned, and a low or medium reading flagged to look at */}
          {lead.sourceType && lead.sourceType !== 'card' && <span className="tag dim">{SOURCE_LABEL[lead.sourceType]}</span>}
          {lead.scanConfidence && lead.scanConfidence !== 'high' && <span className="tag warn">{CONFIDENCE_LABEL[lead.scanConfidence]} confidence</span>}
          {lead.duplicateOf && <span className="tag warn">merged into {lead.duplicateOf}</span>}
          <button className="tag add" onClick={() => setSheet('quick')}>＋ quality, type</button>
        </div>
        <div className="hc-actions">
          {phone ? <a className="hca" href={'tel:' + phone.e164}><Icon name="phone" /><span>Call</span></a> : <span className="hca off"><Icon name="phone" /><span>Call</span></span>}
          {email ? <a className="hca" href={'mailto:' + email}><Icon name="mail" /><span>Email</span></a> : <span className="hca off"><Icon name="mail" /><span>Email</span></span>}
          {web ? <a className="hca" href={web} target="_blank" rel="noreferrer"><Icon name="globe" /><span>Website</span></a> : <span className="hca off"><Icon name="globe" /><span>Website</span></span>}
          <button className="hca" onClick={() => setSheet('note')}><Icon name="note" /><span>Note</span></button>
          <button className="hca" onClick={() => setSheet('voice')}><Icon name="mic" /><span>Voice</span></button>
        </div>
      </section>

      <PresenceBanner leadId={leadId} />
      {/* v0.13: details skipped in the quick step after the scan, until they are added (or dismissed) */}
      {(() => {
        const left = (lead.followSkip ?? []).filter((k) => (k === 'note' ? !notes.length : k === 'voice' ? !voice.length : k === 'quality' ? !lead.leadQuality : k === 'type' ? !lead.opportunityType : false));
        if (!left.length) return null;
        const open = (k: string) => setSheet(k === 'note' ? 'note' : k === 'voice' ? 'voice' : 'quick');
        return (
          <div className="remind">
            <p className="remind-t"><Icon name="bolt" size={16} /> <span className="grow">Skipped after the scan, still to add:</span>
              <button className="link small" onClick={() => void db.leads.update(lead.id, { followSkip: [] })}>Dismiss</button></p>
            <div className="chips">{left.map((k) => <button key={k} className="chip" onClick={() => open(k)}>＋ {FOLLOW_LABELS[k] ?? k}</button>)}</div>
          </div>
        );
      })()}
      <ScanChecks checks={lead.checks} onDismiss={() => void db.leads.update(lead.id, { checks: [] })} />
      {lead.missingFields.length > 0 && (
        <button className="alertbar" onClick={() => go('edit/' + encodeURIComponent(leadId))}>
          <Icon name="bolt" size={18} /> <span className="grow">Missing: <b>{lead.missingFields.map((f) => FIELD_LABELS[f] ?? f).join(', ')}</b></span> <span className="small">Fill now ›</span>
        </button>
      )}

      {/* v0.10: Bit points out the first gap worth filling, or cheers a complete lead (now via the floating Bit) */}
      {(() => {
        const gap = lead.missingFields.length ? `${first} is missing ${lead.missingFields.map((f) => FIELD_LABELS[f] ?? f).join(', ')}. Tap Fill now and I will suggest values from the card and notes.`
          : !lead.phones.length ? `No phone number for ${first} yet. Add one so the team can call back.`
          : !lead.emails.length ? `No email for ${first} yet. Add one before you export.`
          : !lead.leadQuality ? `How hot is ${first}? Set the lead quality so exports sort the best leads first.`
          : !notes.length ? `Add a quick note about what ${first} needs while it is fresh.`
          : '';
        return <Buddy id={'lead-' + leadId} mood={gap ? 'alert' : 'happy'} msg={gap || `${first} looks complete. Nice work.`} />;
      })()}

      <div className="segtabs" role="tablist">
        {TABS.map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} className={tab === x ? 'on' : ''} onClick={() => t(x)}>
            {x === 'qr' ? 'QR' : x[0].toUpperCase() + x.slice(1)}
            {x === 'cards' && cards.length ? <i>{cards.length}</i> : x === 'notes' && notes.length ? <i>{notes.length}</i> : x === 'voice' && voice.length ? <i>{voice.length}</i> : null}
          </button>
        ))}
      </div>

      {tab === 'info' && <NoteSuggestions dets={sugs} defs={defs} onApply={applySugs} />}
      {tab === 'info' && (
        <>
          {/* v0.37: every detail of the lead is shown here, not only contact and deal */}
          <div className="group">
            <h3 className="gh">Person and company <button className="link small" onClick={() => go('edit/' + encodeURIComponent(leadId))}>Edit</button></h3>
            {row('Full name', lead.fullName, lead.fieldSources.fullName?.from)}
            {row('Prefix', lead.prefix)}
            {row('First name', lead.firstName, lead.fieldSources.firstName?.from)}
            {row('Last name', lead.lastName, lead.fieldSources.lastName?.from)}
            {row('Title / designation', lead.title, lead.fieldSources.title?.from)}
            {row('Department', lead.department, lead.fieldSources.department?.from)}
            {row('Company', lead.company, lead.fieldSources.company?.from)}
            {!lead.fullName && !lead.company && !lead.title && <p className="muted small">No name or company yet.</p>}
          </div>
          <div className="group">
            <h3 className="gh">Contact</h3>
            {lead.emails.map((e, i) => <div key={e.value}>{row(i ? 'Email ' + (i + 1) : 'Email', e.value, lead.fieldSources.emails?.from, 'mailto:' + e.value)}</div>)}
            {lead.phones.map((p, i) => <div key={p.e164}>{row(`${p.type[0].toUpperCase() + p.type.slice(1)}${i ? ' ' + (i + 1) : ''}`, p.display + (p.ext ? ` x${p.ext}` : ''), lead.fieldSources.phones?.from, 'tel:' + p.e164)}</div>)}
            {lead.websites.map((w) => <div key={w}>{row('Website', w, undefined, w)}</div>)}
            {row('LinkedIn', lead.linkedin, undefined, lead.linkedin)}
            {/* v0.36: {row('Location', [lead.address?.city, lead.address?.state, lead.address?.country].filter(Boolean).join(', '))} */}
            {/* v0.37: the whole address, each part on its own row */}
            {row('Address', [lead.address?.line1, lead.address?.line2].filter(Boolean).join(', '), lead.fieldSources.address?.from)}
            {row('City', lead.address?.city)}
            {row('State', lead.address?.state)}
            {row('Postal code', lead.address?.postalCode)}
            {row('Country', lead.address?.country)}
            {!lead.emails.length && !lead.phones.length && <p className="muted small">No contact details yet.</p>}
          </div>
          <div className="group">
            <h3 className="gh">Deal <button className="link small" onClick={() => setSheet('quick')}>Change</button></h3>
            {row('Quality', lead.leadQuality, lead.fieldSources.leadQuality?.from)}
            {row('Opportunity', lead.opportunityType, lead.fieldSources.opportunityType?.from)}
            {row('Status', lead.status)}
            {row('Source', lead.source)}
            {row('Event', lead.eventName)}
            {row('Scanned from', lead.sourceType && SOURCE_LABEL[lead.sourceType])}{/* v0.25 */}
            {row('Reading confidence', lead.scanConfidence && CONFIDENCE_LABEL[lead.scanConfidence])}{/* v0.25 */}
            {row('Tags', lead.tags.join(', '))}
          </div>
          {custom.length > 0 && (
            <div className="group">
              <h3 className="gh">Your fields</h3>
              {custom.map(([d, v]) => <div key={d.key}>{row(d.label, v)}</div>)}
            </div>
          )}
          <div className="group">
            <h3 className="gh">Summary <button className="link small" disabled={!!busy || !notes.length} onClick={refreshSummary}>{busy || (lead.summary ? 'Rewrite' : 'Write from notes')}</button></h3>
            {lead.summary ? <p className="summary">{lead.summary} <SourceBadge from={lead.fieldSources.summary?.from} /></p> : <p className="muted small">{notes.length ? 'No summary yet. Tap Write from notes.' : 'Add a note or a voice note, and a summary can be written from it.'}</p>}
          </div>
          {/* v0.37: who added and changed the lead, and when */}
          <div className="group">
            <h3 className="gh">Record</h3>
            {row('Lead ID', lead.leadId)}
            {row('Added', `${new Date(lead.createdAt).toLocaleString()}${lead.createdBy ? ' by ' + lead.createdBy : ''}`)}
            {row('Last changed', `${new Date(lead.updatedAt).toLocaleString()}${lead.updatedBy ? ' by ' + lead.updatedBy : ''}`)}
            {row('Cards', cards.length ? String(cards.length) : '')}
            {row('Notes', notes.length ? String(notes.length) : '')}
            {row('Voice notes', voice.length ? String(voice.length) : '')}
          </div>
        </>
      )}

      {tab === 'notes' && (
        <div>
          <button className="addbar" onClick={() => setSheet('note')}><Icon name="plus" /> Add a note</button>
          <div className="timeline">
            {notes.map((n) => (
              <div key={n.id} className="note">
                <div>{n.text}</div>
                {/* v0.14: <div className="muted small mono">{ago(n.createdAt)} · {n.createdBy} · {n.kind}</div> */}
                <div className="muted small when">{ago(n.createdAt)} · {n.createdBy} · {n.kind}</div>
              </div>
            ))}
            {!notes.length && <p className="muted small center">No notes yet.</p>}
          </div>
        </div>
      )}

      {tab === 'voice' && (
        <div>
          <button className="addbar" onClick={() => setSheet('voice')}><Icon name="mic" /> Record a voice note</button>
          {/* v0.14: a timeline of <div className="note"> with the file name, <AudioBlob> and <VoiceTranscript> for each voice note */}
          <VoiceList leadId={leadId} empty="No voice notes yet." />
        </div>
      )}

      {tab === 'cards' && (
        <div>
          <button className="addbar" onClick={() => setSheet('card')}><Icon name="plus" /> Add a card image</button>
          {/* v0.11: a <div className="cardgrid"> of <figure> with <ImgBlob onClick={() => setBig(c.blob)}> and a caption, then "No card photos yet."
              v0.20: the shared list, with tap to enlarge and delete */}
          <LeadCards leadId={leadId} empty="No card photos yet." />
        </div>
      )}

      {tab === 'qr' && (
        <div className="group">
          <h3 className="gh">Contact QR code</h3>
          <p className="muted small">Scanning this with any phone camera offers to save the contact. It also brings the lead into this app on another phone (QR / barcode scan).</p>
          <CodeImage type="qrcode" text={leadToVCard(lead)} fileName={`${lead.leadId}_contact_qr.png`} />
          <h3 className="gh">Lead ID barcode</h3>
          <p className="muted small">Useful for printed labels or badges.</p>
          <CodeImage type="code128" text={lead.leadId} fileName={`${lead.leadId}_barcode.png`} />
        </div>
      )}

      {tab === 'history' && (
        <div className="htl">
          {history.map((h, i) => (
            <div key={i} className="htl-row">
              <span className="htl-dot"><Icon name={h.icon} size={14} /></span>
              <span className="grow">{h.text}</span>
              <span className="mono small muted" title={new Date(h.at).toLocaleString()}>{ago(h.at)}</span>
            </div>
          ))}
        </div>
      )}

      {/* v0.11 sheets */}
      <Sheet open={sheet === 'note'} title={'Note for ' + first} onClose={close}>
        <textarea rows={5} autoFocus placeholder="What did they need? Budget, timeline, next step…" value={note} onChange={(e) => setNote(e.target.value)} />
        <p className="muted small">Details in the note, such as a budget or a follow-up date, are picked up and offered as field values.</p>
        <button className="btn primary wide" disabled={!note.trim()} onClick={async () => { await addNote(leadId, note); void learnFromNote(note); setNote(''); void autoFill(leadId, 'note'); close(); if (tab !== 'notes') t('notes'); }}>Save note</button>
      </Sheet>

      <Sheet open={sheet === 'voice'} title={'Voice note for ' + first} onClose={close}>
        <VoiceRecorder onDone={async (b, d) => { await addVoice(leadId, b, d); close(); if (tab !== 'voice') t('voice'); }} />
        <p className="muted small">It is written down on this phone, and a summary is made if that is on in Settings.</p>
      </Sheet>

      <Sheet open={sheet === 'card'} title="Add a card image" onClose={close}>
        <div className="seg" role="group" aria-label="Side">
          {([['F', 'Front'], ['B', 'Back'], ['O', 'Other']] as const).map(([k, l]) => <button key={k} className={side === k ? 'on' : ''} onClick={() => setSide(k)}>{l}</button>)}
        </div>
        <button className="btn primary wide" onClick={() => fileRef.current?.click()}>Take or choose a photo</button>
        <p className="muted small">The photo is renamed after this lead so it stays linked in exports.</p>
      </Sheet>

      <Sheet open={sheet === 'quick'} title="Quality and type" onClose={close}>
        {([['leadQuality', 'Lead quality'], ['opportunityType', 'Opportunity type']] as const) /* v0.17: Status left out */.map(([f, label]) => (
          <div key={f} className="qe">
            <span className="qe-l">{label}</span>
            <div className="chiprow wrap">
              {pl(f).map((v) => <button key={v} className={'chip' + (lead[f] === v ? ' on' : '')} onClick={() => quickSet(f, lead[f] === v ? '' : v)}>{v}</button>)}
            </div>
          </div>
        ))}
        <button className="btn wide" onClick={close}>Done</button>
      </Sheet>

      <Sheet open={sheet === 'more'} title={lead.fullName || lead.leadId} onClose={close}>
        <div className="optlist">
          <button className="opt" onClick={() => go('edit/' + encodeURIComponent(leadId))}><Icon name="edit" size={18} /> Edit all fields</button>
          <button className="opt" onClick={() => { close(); t('qr'); }}><Icon name="qr" size={18} /> Contact QR and barcode</button>
          <button className="opt" onClick={() => { close(); t('history'); }}><Icon name="history" size={18} /> History</button>
          {/* v0.11: <button className="opt danger" onClick={async () => { if (confirm('Move this lead to the bin? It is kept as a soft delete.')) { await softDelete(leadId); go('leads'); } }}><Icon name="trash" size={18} /> Delete lead</button> */}
          {/* v0.20: asks inside the app (browser pop-ups can be blocked in an installed app) */}
          <ConfirmDelete className="opt danger" label="Delete lead" title={'Delete ' + (lead.fullName || lead.leadId) + '?'}
            text="The lead, its card photos, notes and voice notes leave every list and export, on every linked phone."
            onYes={async () => { await softDelete(leadId); close(); go('leads'); }}><Icon name="trash" size={18} /> Delete lead</ConfirmDelete>
        </div>
      </Sheet>

      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { await addCard(leadId, f, side); close(); if (tab !== 'cards') t('cards'); } e.target.value = ''; }} />
      {big && <div className="sheet-bg" onClick={() => setBig(undefined)}><ImgBlob blob={big} alt="Card" className="fullimg" /></div>}
    </div>
  );
}

// ---- v0.10 LeadDetail.tsx, replaced in v0.11 by the layout above (kept for reference) ----
// v0.10: import { useEffect, useRef, useState } from 'react';
// v0.10: import { useLiveQuery } from 'dexie-react-hooks';
// v0.10: import { db } from '../../db/schema';
// v0.10: import { addCard, addNote, addVoice, softDelete } from '../../db/repos/leads';
// v0.10: import { autoFill, applyDetection, newSuggestions, detectContext, leadNotesText, writeSummary } from '../../services/assist';
// v0.10: import { saveLead, getLead, applyChanges } from '../../db/repos/leads';
// v0.10: import { detectFromText, type Detection } from '../../parse/noteDetector';
// v0.10: import NoteSuggestions from '../components/NoteSuggestions';
// v0.10: import { go } from '../router';
// v0.10: import { ImgBlob, AudioBlob } from '../components/MediaThumb';
// v0.10: import { QualityBadge, SourceBadge } from '../components/Badge';
// v0.10: import VoiceRecorder from '../components/VoiceRecorder';
// v0.10: import { FIELD_LABELS } from '../../services/missing';
// v0.10: import Buddy from '../components/Buddy';
// v0.10: import CodeImage from '../components/CodeImage';
// v0.10: import VoiceTranscript from '../components/VoiceTranscript';
// v0.10: import { leadToVCard } from '../../parse/codeParser';
// v0.10: import PresenceBanner from '../components/PresenceBanner';
//
// v0.10: export default function LeadDetail({ leadId, tab = 'info' }: { leadId: string; tab?: string }) {
// v0.10:   const lead = useLiveQuery(() => db.leads.where('leadId').equals(leadId).first(), [leadId]);
// v0.10:   const cards = useLiveQuery(() => db.cards.where('leadId').equals(leadId).sortBy('seq'), [leadId], []);
// v0.10:   const notes = useLiveQuery(() => db.notes.where('leadId').equals(leadId).reverse().sortBy('createdAt'), [leadId], []);
// v0.10:   const voice = useLiveQuery(() => db.voice.where('leadId').equals(leadId).sortBy('seq'), [leadId], []);
// v0.10:   const defs = useLiveQuery(() => db.fieldDefs.toArray(), [], []);
// v0.10:   const [note, setNote] = useState('');
// v0.10:   const [rec, setRec] = useState(false);
// v0.10:   const [big, setBig] = useState<Blob>();
// v0.10:   const fileRef = useRef<HTMLInputElement>(null);
// v0.10:   const [side, setSide] = useState<'F' | 'B' | 'O'>('F');
// v0.10:   // v0.5: details found in the notes that the lead does not have yet
// v0.10:   const [sugs, setSugs] = useState<Detection[]>([]);
// v0.10:   const [busy, setBusy] = useState('');
// v0.10:   useEffect(() => {
// v0.10:     if (!lead) return;
// v0.10:     let live = true;
// v0.10:     (async () => {
// v0.10:       const texts = await leadNotesText(leadId);
// v0.10:       const dets = texts.length ? detectFromText(texts.join('\n'), await detectContext()) : [];
// v0.10:       if (live) setSugs([...newSuggestions(lead, dets), ...dets.filter((d) => d.field.startsWith('fact.'))]);
// v0.10:     })();
// v0.10:     return () => { live = false; };
// v0.10:   }, [lead, notes.length, leadId]);
//
// v0.10:   if (lead === undefined) return <div className="screen"><p className="muted">Loading…</p></div>;
// v0.10:   if (!lead) return <div className="screen"><p>Lead not found.</p></div>;
// v0.10:   const t = (x: string) => go(`lead/${encodeURIComponent(leadId)}/${x}`);
//
// v0.10:   async function applySugs(ds: Detection[]) {
// v0.10:     if (!lead) return;
// v0.10:     const s = await db.settings.get('settings');
// v0.10:     let l = lead;
// v0.10:     for (const d of ds) l = applyDetection(l, d, 'suggestion', s?.defaultCountry ?? '');
// v0.10:     // v0.6: const r = await saveLead(l);
// v0.10:     const latest = await getLead(leadId);
// v0.10:     if (!latest) return;
// v0.10:     const r = await saveLead(applyChanges(lead, l, latest));
// v0.10:     if (r.status === 'duplicate') alert('That detail matches another lead (' + r.matches.map((m) => m.lead.leadId).join(', ') + '). Open Edit to merge them.');
// v0.10:   }
//
// v0.10:   async function refreshSummary() {
// v0.10:     if (!lead) return;
// v0.10:     setBusy('Writing summary…');
// v0.10:     try {
// v0.10:       const texts = await leadNotesText(leadId);
// v0.10:       const dets = texts.length ? detectFromText(texts.join('\n'), await detectContext()) : [];
// v0.10:       const sum = await writeSummary(texts, dets);
// v0.10:       // v0.6: if (sum.text) await saveLead({ ...lead, summary: sum.text, fieldSources: { ...lead.fieldSources, summary: { from: sum.from } } }, { force: true });
// v0.10:       const latest = sum.text ? await getLead(leadId) : undefined;
// v0.10:       if (latest) await saveLead({ ...latest, summary: sum.text, fieldSources: { ...latest.fieldSources, summary: { from: sum.from } } }, { force: true });
// v0.10:     } finally { setBusy(''); }
// v0.10:   }
//
// v0.10:   const row = (label: string, value?: string | null, src?: string, href?: string) =>
// v0.10:     value ? <div className="kv"><span>{label}</span><span>{href ? <a href={href}>{value}</a> : value} <SourceBadge from={src} /></span></div> : null;
//
// v0.10:   return (
// v0.10:     <div className="screen">
// v0.10:       <div className="topbar">
// v0.10:         <button className="link" onClick={() => go('leads')}>‹ Leads</button>
// v0.10:         <button className="btn" onClick={() => go('edit/' + encodeURIComponent(leadId))}>Edit</button>
// v0.10:       </div>
// v0.10:       <h1>{lead.fullName || '(no name)'} <QualityBadge v={lead.leadQuality} /></h1>
// v0.10:       <p className="muted">{[lead.title, lead.company].filter(Boolean).join(' · ')}</p>
// v0.10:       <p className="mono small muted">{lead.leadId}{lead.duplicateOf ? ` · merged into ${lead.duplicateOf}` : ''}</p>
// v0.10:       <PresenceBanner leadId={leadId} />
// v0.10:       {lead.missingFields.length > 0 && (
// v0.10:         <div className="panel warn">Missing: {lead.missingFields.map((f) => FIELD_LABELS[f] ?? f).join(', ')} <button className="link" onClick={() => go('edit/' + encodeURIComponent(leadId))}>Fill now</button></div>
// v0.10:       )}
//
// v0.10:       {/* v0.10: Bit points out the first gap worth filling, or cheers a complete lead */}
// v0.10:       {(() => {
// v0.10:         const first = (lead.fullName || '').split(' ')[0] || 'this lead';
// v0.10:         const gap = lead.missingFields.length ? `${first} is missing ${lead.missingFields.map((f) => FIELD_LABELS[f] ?? f).join(', ')}. Tap Edit and I will suggest values from the card and notes.`
// v0.10:           : !lead.phones.length ? `No phone number for ${first} yet. Add one so the team can call back.`
// v0.10:           : !lead.emails.length ? `No email for ${first} yet. Add one before you export.`
// v0.10:           : !lead.leadQuality ? `How hot is ${first}? Set the lead quality so exports sort the best leads first.`
// v0.10:           : !notes.length ? `Add a quick note about what ${first} needs while it is fresh.`
// v0.10:           : '';
// v0.10:         return <Buddy id={'lead-' + leadId} mood={gap ? 'alert' : 'happy'} msg={gap || `${first} looks complete. Nice work.`} />;
// v0.10:       })()}
//
// v0.10:       <div className="tabs">
// v0.10:         {/* v0.2: {['info', 'cards', 'notes', 'voice'].map((x) => ( */}
// v0.10:         {['info', 'cards', 'notes', 'voice', 'qr'].map((x) => (
// v0.10:           <button key={x} className={tab === x ? 'on' : ''} onClick={() => t(x)}>
// v0.10:             {x === 'qr' ? 'QR' : x[0].toUpperCase() + x.slice(1)}{x === 'cards' ? ` (${cards.length})` : x === 'notes' ? ` (${notes.length})` : x === 'voice' ? ` (${voice.length})` : ''}
// v0.10:           </button>
// v0.10:         ))}
// v0.10:       </div>
//
// v0.10:       {tab === 'info' && <NoteSuggestions dets={sugs} defs={defs} onApply={applySugs} />}
// v0.10:       {tab === 'info' && (
// v0.10:         <div className="panel">
// v0.10:           {lead.emails.map((e, i) => <div key={e.value}>{row(i ? 'Email ' + (i + 1) : 'Email', e.value, lead.fieldSources.emails?.from, 'mailto:' + e.value)}</div>)}
// v0.10:           {lead.phones.map((p, i) => <div key={p.e164}>{row(`${p.type[0].toUpperCase() + p.type.slice(1)}${i ? ' ' + (i + 1) : ''}`, p.display + (p.ext ? ` x${p.ext}` : ''), lead.fieldSources.phones?.from, 'tel:' + p.e164)}</div>)}
// v0.10:           {lead.websites.map((w) => <div key={w}>{row('Website', w, undefined, w)}</div>)}
// v0.10:           {row('LinkedIn', lead.linkedin, undefined, lead.linkedin)}
// v0.10:           {row('Location', [lead.address?.city, lead.address?.state, lead.address?.country].filter(Boolean).join(', '))}
// v0.10:           {row('Opportunity', lead.opportunityType, lead.fieldSources.opportunityType?.from)}
// v0.10:           {row('Status', lead.status)}
// v0.10:           {row('Source', lead.source)}
// v0.10:           {row('Event', lead.eventName)}
// v0.10:           {row('Tags', lead.tags.join(', '))}
// v0.10:           {defs.map((d) => { const v = lead.customFields[d.key]; return <div key={d.key}>{row(d.label, v === undefined || v === '' ? null : Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v))}</div>; })}
// v0.10:           {row('Summary', lead.summary)}
// v0.10:           <div className="actions small">
// v0.10:             <button className="link" disabled={!!busy || !notes.length} onClick={refreshSummary}>{busy || (lead.summary ? 'Rewrite summary from notes' : 'Write summary from notes')}</button>
// v0.10:           </div>
// v0.10:           {row('Created', `${new Date(lead.createdAt).toLocaleString()} by ${lead.createdBy}`)}
// v0.10:           {row('Updated', `${new Date(lead.updatedAt).toLocaleString()} by ${lead.updatedBy}`)}
// v0.10:         </div>
// v0.10:       )}
//
// v0.10:       {tab === 'cards' && (
// v0.10:         <div>
// v0.10:           <div className="actions">
// v0.10:             <select value={side} onChange={(e) => setSide(e.target.value as 'F' | 'B' | 'O')}><option value="F">Front</option><option value="B">Back</option><option value="O">Other</option></select>
// v0.10:             <button className="btn primary" onClick={() => fileRef.current?.click()}>＋ Add card image</button>
// v0.10:           </div>
// v0.10:           <div className="cardgrid">
// v0.10:             {cards.map((c) => (
// v0.10:               <figure key={c.id}>
// v0.10:                 <ImgBlob blob={c.blob} alt={c.fileName} className="cardimg" onClick={() => setBig(c.blob)} />
// v0.10:                 <figcaption className="mono small">{c.fileName}</figcaption>
// v0.10:               </figure>
// v0.10:             ))}
// v0.10:           </div>
// v0.10:           <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) await addCard(leadId, f, side); e.target.value = ''; }} />
// v0.10:         </div>
// v0.10:       )}
//
// v0.10:       {tab === 'notes' && (
// v0.10:         <div>
// v0.10:           <textarea rows={3} placeholder="Add a note…" value={note} onChange={(e) => setNote(e.target.value)} />
// v0.10:           {/* v0.4: <button className="btn primary" disabled={!note.trim()} onClick={async () => { await addNote(leadId, note); setNote(''); }}>Add note</button> */}
// v0.10:           <button className="btn primary" disabled={!note.trim()} onClick={async () => { await addNote(leadId, note); setNote(''); void autoFill(leadId, 'note'); }}>Add note</button>
// v0.10:           <div className="list">
// v0.10:             {notes.map((n) => (
// v0.10:               <div key={n.id} className="note">
// v0.10:                 <div>{n.text}</div>
// v0.10:                 <div className="muted small">{new Date(n.createdAt).toLocaleString()} · {n.createdBy} · {n.kind}</div>
// v0.10:               </div>
// v0.10:             ))}
// v0.10:           </div>
// v0.10:         </div>
// v0.10:       )}
//
// v0.10:       {tab === 'voice' && (
// v0.10:         <div>
// v0.10:           {rec ? <VoiceRecorder onDone={async (b, d) => { await addVoice(leadId, b, d); setRec(false); }} /> : <button className="btn primary" onClick={() => setRec(true)}>＋ Add voice note</button>}
// v0.10:           <div className="list">
// v0.10:             {voice.map((v) => (
// v0.10:               <div key={v.id} className="note">
// v0.10:                 <div className="mono small">{v.fileName} · {v.durationSec ?? 0}s</div>
// v0.10:                 <AudioBlob blob={v.blob} />
// v0.10:                 {/* v0.3: {v.transcript ? <p>{v.transcript}</p> : <p className="muted small">Offline transcription arrives in build phase 4.</p>} */}
// v0.10:                 <VoiceTranscript v={v} />
// v0.10:               </div>
// v0.10:             ))}
// v0.10:           </div>
// v0.10:         </div>
// v0.10:       )}
//
// v0.10:       {tab === 'qr' && (
// v0.10:         <div>
// v0.10:           <h3>Contact QR code</h3>
// v0.10:           <p className="muted small">Scanning this with any phone camera offers to save the contact. It also brings the lead into this app on another phone (QR / barcode scan).</p>
// v0.10:           <CodeImage type="qrcode" text={leadToVCard(lead)} fileName={`${lead.leadId}_contact_qr.png`} />
// v0.10:           <h3>Lead ID barcode</h3>
// v0.10:           <p className="muted small">Useful for printed labels or badges.</p>
// v0.10:           <CodeImage type="code128" text={lead.leadId} fileName={`${lead.leadId}_barcode.png`} />
// v0.10:         </div>
// v0.10:       )}
//
// v0.10:       <button className="link danger" onClick={async () => { if (confirm('Move this lead to the bin? It is kept as a soft delete.')) { await softDelete(leadId); go('leads'); } }}>Delete lead</button>
//
// v0.10:       {big && <div className="sheet-bg" onClick={() => setBig(undefined)}><ImgBlob blob={big} alt="Card" className="fullimg" /></div>}
// v0.10:     </div>
// v0.10:   );
// v0.10: }
