// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { ScanChecks } from '../components/ScanChecks';
import { applySourceRule } from '../../services/sourceRules';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import VoiceList from '../components/VoiceList';
import { db } from '../../db/schema';
import type { Lead, CustomFieldDef, Settings, Draft } from '../../db/types';
// v0.19: import { emptyLead, saveLead, getLead, addNote, addCard, addVoice, mergeLeads, renameCards, logDup } from '../../db/repos/leads';
import { emptyLead, saveLead, getLead, addNote, addCard, addVoice, mergeLeads, renameCards, logDup, softDelete } from '../../db/repos/leads';
import { normalizeEmail, normalizePhone, normalizeWebsite, splitName, properCase, normalizeCompany, computeKeys } from '../../services/normalize';
import { missingFields, suggestionsFor, FIELD_LABELS } from '../../services/missing';
import type { DupMatch } from '../../services/dup';
import { pendingMedia } from '../pending';
import { go } from '../router';
// v0.15: import { ImgBlob } from '../components/MediaThumb';
import { ImgBlob, AudioBlob } from '../components/MediaThumb';
import LeadCards, { BigImage, ConfirmDelete } from '../components/LeadMedia'; // v0.20
// v0.5: AI assist
import { detectFromText, showValue, type Detection, type DetectContext } from '../../parse/noteDetector';
import { detectContext, leadNotesText, newSuggestions, applyDetection, autoFill } from '../../services/assist';
import NoteSuggestions from '../components/NoteSuggestions';
import { SourceBadge } from '../components/Badge';
import PresenceBanner from '../components/PresenceBanner';
// v0.13: answers from the quick step after the scan
import { draftVoice, followOpen } from '../../services/followUp';
import { learnFromLead, useLearned, topValues, topPhrases } from '../../services/learn';
import { fieldLive } from '../../sync/lists'; // v0.15: removed custom fields are kept only as markers
import { scanCardNow } from '../../services/scanQueue';
import type { DraftCard } from '../../db/types';
import Combo, { QuickPick } from '../components/Combo';
import { countryNames, statesOf, countryDisplay } from '../../services/geo';
import { getCountryCallingCode, isValidPhoneNumber, type CountryCode } from 'libphonenumber-js/max';

// v0.16: plain-words phone hint, e.g. "+91 is added if you leave out the country code".
function phoneHint(iso?: string): string {
  try { return iso ? `+${getCountryCallingCode(iso.toUpperCase() as CountryCode)} is added if you leave out the country code` : 'Start with + and the country code'; }
  catch { return 'Start with + and the country code'; }
}
import { DEFAULT_SOURCE, saveSettings } from '../../services/settings';

// v0.15: what is typed in the form is kept here (IndexedDB) as you type, so leaving the screen loses nothing
const autoKey = (leadId?: string, draftId?: string) => 'form.autosave.' + (leadId ?? (draftId ? 'draft:' + draftId : 'new'));
type AutoSaved = { lead: Lead; emails: string[]; phones: string[]; webText: string; note: string; cards: (DraftCard & { engine: string })[]; at: number };
/** v0.15: one value per box: "a, b" from a scan or a suggestion becomes two boxes */
const toList = (t: string, re: RegExp) => { const a = t.split(re).map((x) => x.trim()).filter(Boolean); return a.length ? a : ['']; };
const EMAIL_SPLIT = /[\s,;]+/, PHONE_SPLIT = /[,;\n]+/;

type Texts = { emailsText: string; phonesText: string; webText: string };

// v0.1: export default function LeadEdit({ leadId }: { leadId?: string }) {
export default function LeadEdit({ leadId, draftId }: { leadId?: string; draftId?: string }) {
  const settings = useLiveQuery(() => db.settings.get('settings'));
  const picklists = useLiveQuery(() => db.picklists.toArray(), [], []);
  const defs = useLiveQuery(() => db.fieldDefs.toArray().then((a) => a.filter(fieldLive)), [], []);
  const [lead, setLead] = useState<Lead>(emptyLead());
  const [big, setBig] = useState<Blob>(); // v0.20: card photo shown full size
  // v0.14: const [emailsText, setEmailsText] = useState('');
  // v0.14: const [phonesText, setPhonesText] = useState('');
  // v0.15: one email / phone per box, + adds another box; the joined text still feeds the same parsing as before
  const [emailList, setEmailList] = useState<string[]>(['']);
  const [phoneList, setPhoneList] = useState<string[]>(['']);
  const emailsText = emailList.map((x) => x.trim()).filter(Boolean).join(', ');
  const phonesText = phoneList.map((x) => x.trim()).filter(Boolean).join(', ');
  const setEmailsText = (v: string | ((t: string) => string)) => setEmailList((cur) => toList(typeof v === 'function' ? v(cur.map((x) => x.trim()).filter(Boolean).join(', ')) : v, EMAIL_SPLIT));
  const setPhonesText = (v: string | ((t: string) => string)) => setPhoneList((cur) => toList(typeof v === 'function' ? v(cur.map((x) => x.trim()).filter(Boolean).join(', ')) : v, PHONE_SPLIT));
  const [webText, setWebText] = useState('');
  // v0.15: touched = something was typed or picked here; saved = it went into a lead (no "save or discard?" then)
  const [touched, setTouched] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const [restored, setRestored] = useState(false);
  const [autoSavedAt, setAutoSavedAt] = useState(0);
  const [note, setNote] = useState('');
  const learnedData = useLearned(); // v0.14: suggestions from how you fill leads
  const [dups, setDups] = useState<DupMatch[] | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useMemo(() => pendingMedia.get(), []);
  // v0.15: cards scanned from inside the form; attached when the lead is saved
  const [formCards, setFormCards] = useState<(DraftCard & { engine: string })[]>([]);
  const [scanning, setScanning] = useState('');
  const [scanLeft, setScanLeft] = useState<string[]>([]);
  // v0.2: a scanned card from the Review inbox pre-fills the form
  const [draft, setDraft] = useState<Draft | null>(null);
  // v0.5: details found in the note, the scan's leftover text and the lead's saved notes
  const [ctx, setCtx] = useState<DetectContext | null>(null);
  const [savedNotes, setSavedNotes] = useState<string[]>([]);
  const [base, setBase] = useState<{ lead: Lead; texts: Texts } | null>(null);
  const [askMissing, setAskMissing] = useState(false);
  const [askedMissing, setAskedMissing] = useState(false);
  useEffect(() => { void detectContext().then(setCtx); }, [settings, defs, picklists]);
  useEffect(() => { if (leadId) void leadNotesText(leadId).then(setSavedNotes); }, [leadId]);

  // v0.15: a scan open here is not turned into a lead in the background meanwhile
  useEffect(() => { if (!draftId) return; followOpen(draftId, true); return () => followOpen(draftId, false); }, [draftId]);
  useEffect(() => {
    if (!draftId) return;
    db.drafts.get(draftId).then((d) => {
      if (!d) return;
      setDraft(d);
      const f = d.fields ?? {};
      // v0.12: setLead((l) => ({ ...l, ...f, fieldSources: { ...l.fieldSources, ...(f.fieldSources ?? {}) } }));
      // v0.13: quality, type and the note given right after the scan fill the form; what was skipped becomes a reminder
      const fu = d.followUp;
      const picked: Partial<Lead> = {};
      if (fu?.quality) picked.leadQuality = fu.quality;
      if (fu?.type) picked.opportunityType = fu.type;
      setLead((l) => ({
        ...l, ...f, ...picked,
        ...(fu ? { followSkip: fu.skipped ?? ['note', 'voice', 'quality', 'type'] } : {}),
        fieldSources: { ...l.fieldSources, ...(f.fieldSources ?? {}), ...Object.fromEntries(Object.keys(picked).map((k) => [k, { from: 'manual' as const }])) }
      }));
      if (fu?.note) setNote((n) => n || fu.note || '');
      setEmailsText((f.emails ?? []).map((e) => e.value).join(', '));
      setPhonesText((f.phones ?? []).map((p) => p.display + (p.ext ? ` x${p.ext}` : '')).join(', '));
      setWebText((f.websites ?? []).join(', '));
    });
  }, [draftId]);

  useEffect(() => {
    if (!leadId) return;
    getLead(leadId).then((l) => {
      if (!l) return;
      setLead(l);
      // v0.6: remember what was loaded, so saving only writes the fields this user changed
      setBase({ lead: l, texts: { emailsText: l.emails.map((e) => e.value).join(', '), phonesText: l.phones.map((p) => p.display + (p.ext ? ` x${p.ext}` : '')).join(', '), webText: l.websites.join(', ') } });
      setEmailsText(l.emails.map((e) => e.value).join(', '));
      setPhonesText(l.phones.map((p) => p.display + (p.ext ? ` x${p.ext}` : '')).join(', '));
      setWebText(l.websites.join(', '));
    });
  }, [leadId]);

  // v0.15: a new lead starts with Source = Event (as in Card Scanner), the current event from Settings,
  // and Quality / Lead Status from the Lead Source table
  const [startSet, setStartSet] = useState(false);
  useEffect(() => {
    if (startSet || !settings || leadId) return;
    if (draftId && !draft) return;
    setStartSet(true);
    setLead((l) => {
      const source = l.source || DEFAULT_SOURCE;
      const eventName = l.eventName || settings.currentEvent || undefined;
      // v0.15: return applySourceRule({ ...l, source, eventName }, settings.sourceRules);
      return { ...l, source, eventName }; // v0.17: no Lead Source rules
    });
  }, [settings, leadId, draftId, draft, startSet]);

  // v0.15: bring back what was typed earlier and not saved
  useEffect(() => {
    let off = false;
    void db.kv.get(autoKey(leadId, draftId)).then(async (row) => {
      const a = row?.value as AutoSaved | undefined;
      if (off || !a?.lead) return;
      if (draftId) await db.drafts.get(draftId); // after the scan's own values are in, so these win
      if (leadId) { const cur = await getLead(leadId); if (cur && cur.updatedAt > a.at) { void db.kv.delete(autoKey(leadId, draftId)); return; } }
      setLead(a.lead); setEmailList(a.emails?.length ? a.emails : ['']); setPhoneList(a.phones?.length ? a.phones : ['']);
      setWebText(a.webText ?? ''); setNote(a.note ?? ''); setFormCards(a.cards ?? []);
      setStartSet(true); setTouched(true); setRestored(true);
    }).catch(() => undefined);
    return () => { off = true; };
  }, [leadId, draftId]);

  // v0.15: auto-save while typing (half a second after the last change)
  useEffect(() => {
    if (!touched) return;
    const t = window.setTimeout(() => {
      const a: AutoSaved = { lead, emails: emailList, phones: phoneList, webText, note, cards: formCards, at: Date.now() };
      void db.kv.put({ key: autoKey(leadId, draftId), value: a }).then(() => setAutoSavedAt(a.at)).catch(() => undefined);
    }, 500);
    return () => window.clearTimeout(t);
  }, [touched, lead, emailList, phoneList, webText, note, formCards, leadId, draftId]);
  const dropAutoSave = () => db.kv.delete(autoKey(leadId, draftId)).catch(() => undefined);

  // v0.7: typing in a contact box marks that field as typed by the user
  // v0.14: const markManual = (k: string) => setLead((l) => (l.fieldSources[k]?.from === 'manual' ? l : { ...l, fieldSources: { ...l.fieldSources, [k]: { from: 'manual' as const } } }));
  // v0.14: const set = (patch: Partial<Lead>) => setLead((l) => ({ ...l, ...patch, fieldSources: { ...l.fieldSources, ...Object.fromEntries(Object.keys(patch).map((k) => [k, { from: 'manual' as const }])) } }));
  const markManual = (k: string) => { setTouched(true); setLead((l) => (l.fieldSources[k]?.from === 'manual' ? l : { ...l, fieldSources: { ...l.fieldSources, [k]: { from: 'manual' as const } } })); };
  const set = (patch: Partial<Lead>) => { setTouched(true); setLead((l) => ({ ...l, ...patch, fieldSources: { ...l.fieldSources, ...Object.fromEntries(Object.keys(patch).map((k) => [k, { from: 'manual' as const }])) } })); };

  /** v0.15: Back with unsaved changes asks: save, discard or keep editing */
  function back() {
    if (touched) { setAskLeave(true); return; }
    history.back();
  }
  async function discard() {
    await dropAutoSave();
    setTouched(false); setAskLeave(false);
    history.back();
  }

  /** Parse the free-text contact boxes into normalized values. */
  // v0.5: function collect(base: Lead, s: Settings): Lead {
  function collect(base: Lead, s: Settings, texts: Texts = { emailsText, phonesText, webText }): Lead {
    const { emailsText, phonesText, webText } = texts;
    const emails = emailsText.split(/[\s,;]+/).map(normalizeEmail).filter((e): e is string => !!e);
    const phones = phonesText.split(/[,;\n]+/).map((p) => normalizePhone(p, s.defaultCountry)).filter((p): p is NonNullable<typeof p> => !!p);
    const websites = webText.split(/[\s,;]+/).map(normalizeWebsite).filter((w): w is string => !!w);
    const nm = splitName(base.fullName ?? '');
    return {
      ...base,
      ...nm,
      prefix: nm.prefix ?? base.prefix,
      title: base.title ? properCase(base.title) : base.title,
      company: base.company ? normalizeCompany(base.company) : base.company,
      emails: [...new Set(emails)].map((value, i) => ({ value, primary: i === 0 })),
      phones: phones.filter((p, i, a) => a.findIndex((x) => x.e164 === p.e164) === i).map((p, i) => ({ ...p, primary: i === 0 })),
      websites: [...new Set(websites)],
      linkedin: base.linkedin ? normalizeWebsite(base.linkedin) ?? base.linkedin : base.linkedin
    };
  }

  const live = useMemo(() => (settings ? computeKeys(collect(lead, settings)) : lead), [lead, emailsText, phonesText, webText, settings]);
  const missing = settings ? missingFields(live, settings, defs) : [];
  const dets = useMemo<Detection[]>(
    () => (ctx ? detectFromText([note, ...(draft?.unused ?? []), ...savedNotes].filter(Boolean).join('\n'), ctx) : []),
    [ctx, note, draft, savedNotes]
  );
  const sugs = useMemo(() => [...newSuggestions(live, dets), ...dets.filter((d) => d.field.startsWith('fact.'))], [live, dets]);

  /** Put suggestions into the form. Contact details go into their text boxes so they can still be edited. */
  function applyToForm(ds: Detection[]) {
    const country = settings?.defaultCountry ?? '';
    const add = (cur: string, vals: string[]) => [cur.trim(), ...vals.filter((v) => !cur.includes(v))].filter(Boolean).join(', ');
    let l = lead;
    for (const d of ds) {
      const vals = (Array.isArray(d.value) ? d.value : [d.value]).map(String);
      if (d.field === 'emails') setEmailsText((t) => add(t, vals));
      else if (d.field === 'phones') setPhonesText((t) => add(t, vals));
      else if (d.field === 'websites') setWebText((t) => add(t, vals));
      else l = applyDetection(l, d, 'suggestion', country);
    }
    setLead(l);
  }
  /** v0.15: Scan card in the form: read the photo, fill only empty fields (typed values stay), keep the photo for saving. */
  async function scanInForm(file?: File) {
    if (!file) return;
    setScanning('Reading the card…');
    setTouched(true);
    try {
      const r = await scanCardNow(file);
      const f = r.fields;
      const empty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
      setLead((l) => {
        const out: Lead = { ...l, fieldSources: { ...l.fieldSources } };
        const o = out as unknown as Record<string, unknown>;
        for (const k of ['prefix', 'firstName', 'lastName', 'fullName', 'title', 'department', 'company', 'linkedin'] as const) {
          if (empty(o[k]) && !empty(f[k])) { o[k] = f[k]; if (f.fieldSources?.[k]) out.fieldSources[k] = f.fieldSources[k]; }
        }
        const a = { ...(l.address ?? {}) } as Record<string, string | undefined>;
        for (const [k, v] of Object.entries(f.address ?? {})) if (!a[k] && v) a[k] = v;
        out.address = a;
        out.checks = [...(l.checks ?? []), ...(f.checks ?? [])];
        return out;
      });
      const add = (cur: string, vals: string[]) => [cur.trim(), ...vals.filter((v) => v && !cur.toLowerCase().includes(v.toLowerCase()))].filter(Boolean).join(', ');
      setEmailsText((t) => add(t, (f.emails ?? []).map((e) => e.value)));
      setPhonesText((t) => add(t, (f.phones ?? []).map((p) => p.display + (p.ext ? ` x${p.ext}` : ''))));
      setWebText((t) => add(t, f.websites ?? []));
      setFormCards((c) => [...c, { ...r.card, side: c.length ? 'B' : 'F', engine: r.engine }]);
      setScanLeft(r.unused);
      setScanning('');
    } catch (e) {
      const m = String((e as Error)?.message ?? e);
      setScanning(m === 'OCR_NOT_DOWNLOADED' ? 'The card reader is not downloaded yet. Open Settings › AI models.' : 'Could not read the card: ' + m);
    }
  }

  const sugFor = (field: string) => dets.filter((d) => d.field === field || (field === 'contact' && (d.field === 'emails' || d.field === 'phones')));

  async function attachPending(id: string) {
    const p = pendingMedia.take();
    for (const c of p.cards) await addCard(id, c.blob, c.side);
    for (const v of p.voice) await addVoice(id, v.blob, v.durationSec);
    // v0.2: cards and voice from a scan draft; the draft is removed once it is saved
    if (draft) {
      for (const c of draft.cards) await addCard(id, c.blob, c.side, { thumb: c.thumb, ocrText: c.ocrText, dHash: c.dHash, scanEngine: draft.engine });
      // v0.12: for (const v of draft.voice ?? []) await addVoice(id, v.blob, v.durationSec);
      // v0.13: read the draft again, so a voice note finished (or cut short) after the form opened is kept too
      const fresh = (await db.drafts.get(draft.id)) ?? draft;
      for (const v of draftVoice(fresh)) await addVoice(id, v.blob, v.durationSec);
      await db.drafts.delete(draft.id);
      setDraft(null);
    }
  }

  /** v0.6: a teammate may have changed this lead while it was open. Put only this user's changes on top of the newest copy. */
  async function changesOnLatest(s: Settings): Promise<Lead> {
    const mine = collect(lead, s);
    if (!leadId || !base) return mine;
    const latest = await getLead(leadId);
    if (!latest) return mine;
    const before = collect(base.lead, s, base.texts);
    const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const out: Lead = { ...latest };
    const o = out as unknown as Record<string, unknown>, m = mine as unknown as Record<string, unknown>, b = before as unknown as Record<string, unknown>;
    for (const k of Object.keys({ ...m, ...b })) {
      // v0.6: if (k === 'customFields' || k === 'fieldSources' || k === 'clocks' || k === 'updatedAt' || k === 'updatedBy') continue;
      if (k === 'customFields' || k === 'address' || k === 'fieldSources' || k === 'clocks' || k === 'updatedAt' || k === 'updatedBy') continue;
      if (!same(m[k], b[k])) o[k] = m[k];
    }
    const cf = { ...latest.customFields };
    for (const k of Object.keys({ ...mine.customFields, ...before.customFields })) if (!same(mine.customFields[k], before.customFields[k])) cf[k] = mine.customFields[k];
    out.customFields = cf;
    // v0.7: the address part by part, so a teammate's change to another part is kept
    const ad: Record<string, unknown> = { ...(latest.address ?? {}) };
    const ma = (mine.address ?? {}) as Record<string, unknown>, ba = (before.address ?? {}) as Record<string, unknown>;
    for (const k of Object.keys({ ...ma, ...ba })) if (!same(ma[k], ba[k])) ad[k] = ma[k];
    out.address = ad as Lead['address'];
    const fs = { ...latest.fieldSources };
    for (const k of Object.keys(mine.fieldSources)) if (!same(mine.fieldSources[k], before.fieldSources[k])) fs[k] = mine.fieldSources[k];
    out.fieldSources = fs;
    return out;
  }

  async function save(force = false) {
    if (!settings) return;
    // v0.5: ask once about missing details, with suggestions, before saving
    if (!force && missing.length && !askedMissing) { setAskMissing(true); setAskedMissing(true); return; }
    setAskMissing(false);
    setBusy(true); setMsg('');
    const scanned = draft?.fields; // v0.14: what the scan read, to learn from your fixes
    try {
      // v0.5: const draft = collect(lead, settings);
      const draft = await changesOnLatest(settings);
      const res = await saveLead(draft, { force });
      if (res.status === 'duplicate') {
        setDups(res.matches);
        return;
      }
      const id = res.lead.leadId;
      if (!leadId) await attachPending(id);
      else await renameCards(id);
      // v0.15: cards scanned inside the form
      for (const c of formCards) await addCard(id, c.blob, c.side, { thumb: c.thumb, ocrText: c.ocrText, dHash: c.dHash, scanEngine: c.engine });
      if (note.trim()) await addNote(id, note);
      await dropAutoSave(); setTouched(false); // v0.15: saved, so the typed copy is no longer needed
      void learnFromLead(res.lead, scanned, note).catch(() => undefined); // v0.14: personalisation on this phone
      for (const m of res.possible) await logDup(id, m.lead.leadId, 'weak', m.score, 'kept-both');
      await autoFill(id, 'note').catch(() => undefined); // v0.5: summary and any confident details from the notes
      go('lead/' + encodeURIComponent(id));
    } catch (e) {
      setMsg(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function mergeInto(existing: DupMatch) {
    if (!settings) return;
    setBusy(true);
    try {
      if (leadId) {
        await mergeLeads(existing.lead.leadId, leadId);
      } else {
        const res = await saveLead(collect(lead, settings), { force: true });
        if (res.status !== 'saved') return;
        await attachPending(res.lead.leadId);
        if (note.trim()) await addNote(res.lead.leadId, note);
        await mergeLeads(existing.lead.leadId, res.lead.leadId);
      }
      await dropAutoSave(); setTouched(false); // v0.15
      go('lead/' + encodeURIComponent(existing.lead.leadId));
    } finally { setBusy(false); }
  }

  async function openExisting(m: DupMatch) {
    await logDup(m.lead.leadId, '(new capture)', m.type, m.score, 'blocked');
    // keep captured media: attach to the existing lead so nothing is lost
    await attachPending(m.lead.leadId);
    if (note.trim()) await addNote(m.lead.leadId, note);
    await dropAutoSave(); setTouched(false); // v0.15
    go('lead/' + encodeURIComponent(m.lead.leadId));
  }

  const pl = (key: string) => picklists.find((p) => p.key === key)?.values ?? [];
  const recent: Record<string, string[]> = {};

  function fillSuggestion(field: string, v: string) {
    if (field === 'websites') setWebText((t) => (t ? t + ', ' : '') + v);
    else if (field === 'country' || field === 'city') set({ address: { ...lead.address, [field]: v } });
    else if (field.startsWith('cf.')) set({ customFields: { ...lead.customFields, [field.slice(3)]: v } });
    else set({ [field]: v } as Partial<Lead>);
  }

  return (
    <div className="screen form">
      <div className="topbar">
        {/* v0.10: <button className="link" onClick={() => history.back()}>‹ Back</button> */}
        {/* v0.15a: <button className="link back" onClick={() => history.back()}>‹ Back</button> */}
        <button className="link back" onClick={back}>‹ Back</button>
        <h1>{leadId ? 'Edit lead' : 'New lead'}</h1>
        <button className="btn primary" disabled={busy} onClick={() => save(false)}>Save</button>
      </div>
      {leadId && <p className="muted mono">{leadId}</p>}
      {leadId && <PresenceBanner leadId={leadId} editing />}
      {/* v0.15: hear the lead's voice notes (with transcript and summary) while editing */}
      {/* v0.15: {leadId && <details className="panel voice-edit"><summary><b>Voice notes</b> <span className="muted small">· play, read or redo a transcript</span></summary><VoiceList leadId={leadId} empty="No voice notes for this lead yet." /></details>} */}
      {/* v0.20: card photos and voice notes, open, so they can be seen, played or deleted while editing */}
      {leadId && (
        <div className="panel lead-media">
          <b>Card photos</b>
          <LeadCards leadId={leadId} empty="No card photos for this lead yet." />
          <b className="lm-voice">Voice notes</b>
          <VoiceList leadId={leadId} empty="No voice notes for this lead yet." />
        </div>
      )}

      {!leadId && (pending.cards.length > 0 || pending.voice.length > 0) && (
        <div className="panel">
          <b>Captured</b>
          <div className="thumbs">
            {pending.cards.map((c, i) => <ImgBlob key={i} blob={c.blob} alt={`Card ${c.side}`} className="thumb" onClick={() => setBig(c.blob)} />) /* v0.20: tap to enlarge */}
          </div>
          {/* v0.16: {pending.voice.length > 0 && <p className="muted">{pending.voice.length} voice note(s) will be attached.</p>} */}
          {pending.voice.length > 0 && <p className="muted small">{pending.voice.length} voice note(s) will be attached. Play them below.</p>}
        </div>
      )}
      {/* v0.17: voice notes recorded for this new lead (here or after the scan) can be played before saving */}
      {!leadId && (() => {
        const vs = [...pending.voice, ...(draft ? draftVoice(draft) : [])];
        if (!vs.length) return null;
        return (
          <details className="panel voice-edit" open><summary><b>Voice notes</b> <span className="muted small">· {vs.length} · saved with the lead</span></summary>
            <div className="timeline">
              {vs.map((v, i) => (
                <div key={i} className="note voice-card">
                  <div className="mono small">Voice {i + 1}{v.durationSec ? ' · ' + Math.floor(v.durationSec / 60) + ':' + String(Math.round(v.durationSec % 60)).padStart(2, '0') : ''}</div>
                  <AudioBlob blob={v.blob} />
                </div>
              ))}
            </div>
            <p className="muted small">The transcript and summary are made after you save.</p>
          </details>
        );
      })()}

      {/* v0.15: scan a card from inside the form; it fills only what is still empty */}
      {!draft && (
        <div className="panel form-scan">
          <div className="form-scan-row">
            <span className="grow"><b>Scan a card</b><small className="muted"> · fills only empty fields; what you typed stays</small></span>
            <label className={'btn' + (scanning === 'Reading the card…' ? ' disabled' : '')}>
              {formCards.length ? 'Scan another side' : 'Scan card'}
              <input type="file" accept="image/*" capture="environment" hidden disabled={scanning === 'Reading the card…'} onChange={(e) => { void scanInForm(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
          {scanning && <p className={'small ' + (scanning.endsWith('…') ? 'muted' : 'bad')}>{scanning}</p>}
          {formCards.length > 0 && <div className="thumbs">{formCards.map((c, i) => <ImgBlob key={i} blob={c.thumb ?? c.blob} alt={`Card ${c.side}`} className="thumb" onClick={() => setBig(c.blob)} />) /* v0.20: tap to enlarge */}</div>}
          {scanLeft.length > 0 && <div className="chips">{scanLeft.map((u, i) => <button key={i} className="chip" onClick={() => setNote((n) => (n ? n + '\n' : '') + u)}>{u}</button>)}</div>}
        </div>
      )}
      {!draft && <ScanChecks checks={lead.checks} />}
      {draft && <ScanChecks checks={lead.checks} />}
      {draft && (
        <div className="panel">
          {/* v0.2: <b>Scanned card</b> <span className="muted small">· the fields below were filled from the photo; please check them</span> */}
          <b>{draft.kind === 'qr' ? 'Scanned code' : 'Scanned card'}</b> <span className="muted small">· the fields below were filled from the {draft.kind === 'qr' ? 'code' : 'photo'}; please check them</span>
          <div className="thumbs">
            {draft.cards.map((c, i) => <ImgBlob key={i} blob={c.thumb ?? c.blob} alt={`Card ${c.side}`} className="thumb" onClick={() => setBig(c.blob)} />) /* v0.20: tap to enlarge */}
          </div>
          {draft.error && <p className="bad small">{draft.error}</p>}
          {draft.cards.some((c) => c.sameAsLeadId && !c.sameAsLeadId.startsWith('draft:')) && (
            <p className="warn-text small">This photo looks like a card already saved on{' '}
              {[...new Set(draft.cards.map((c) => c.sameAsLeadId).filter((x): x is string => !!x && !x.startsWith('draft:')))].map((x) => (
                <a key={x} href={'#/lead/' + encodeURIComponent(x)}>{x} </a>
              ))}
            </p>
          )}
          {!!draft.unused?.length && (
            <>
              {/* v0.2: <p className="muted small">Other text on the card (tap to add to the note):</p> */}
              <p className="muted small">Other text {draft.kind === 'qr' ? 'in the code' : 'on the card'} (tap to add to the note):</p>
              <div className="chips">
                {draft.unused.map((u, i) => <button key={i} className="chip" onClick={() => setNote((n) => (n ? n + '\n' : '') + u)}>{u}</button>)}
              </div>
            </>
          )}
        </div>
      )}

      <NoteSuggestions dets={sugs} defs={defs} onApply={applyToForm} title="Found in your notes" />

      {missing.length > 0 && settings && (
        <div className="panel warn">
          <b>{missing.length} detail{missing.length > 1 ? 's' : ''} missing</b>
          {missing.map((f) => {
            const sug = suggestionsFor(f, live, settings, recent);
            return (
              <div key={f} className="missrow">
                <span>{FIELD_LABELS[f] ?? defs.find((d) => 'cf.' + d.key === f)?.label ?? f}</span>
                {sug.map((s) => <button key={s} className="chip" onClick={() => fillSuggestion(f, s)}>{s}</button>)}
              </div>
            );
          })}
          <small className="muted">You can still save; the lead gets a "Needs info" tag.</small>
        </div>
      )}

      {/* v0.14: the long one-column form (Full name … Note), one box per field; kept below as it was:
      <Field label="Full name" …><input value={lead.fullName ?? ''} … /></Field>
      <Field label="Title" …><input list="learn-title" … /></Field>
      <Field label="Company" …><input list="learn-company" … /></Field>
      <Field label="Email(s)" … hint="Separate with commas"><input inputMode="email" value={emailsText} … /></Field>
      <Field label="Phone(s)" … hint="Separate with commas · default country …"><input inputMode="tel" value={phonesText} … /></Field>
      <Field label="Website" …><input inputMode="url" value={webText} … /></Field>
      <Field label="LinkedIn" …><input inputMode="url" … /></Field>
      <div className="grid3"> City / State / Country as free text </div>
      <div className="grid2"> Lead quality, Opportunity type, Status, Source as the phone's own pickers (Pick) </div>
      <Field label="Event"><input list="learn-event" value={lead.eventName ?? (leadId ? '' : settings?.currentEvent ?? '')} … /></Field>
      <Field label="Tags" hint="Comma separated">…</Field>
      custom fields, Summary, Note
      */}
      {/* v0.15: grouped and shorter: two columns where the screen is wide enough, searchable dropdowns,
          one value per email / phone box with + for more, State follows Country, City and Status are filled
          from the card and the Lead Source table instead of typed */}
      {restored && <p className="muted small autosave-note">Brought back what you typed earlier and did not save. <button type="button" className="link" onClick={() => { void discard(); }}>Discard it</button></p>}

      <section className="form-sec">
        <h3>Contact</h3>
        <div className="form-grid">
          <Field label="Full name" src={lead.fieldSources.fullName?.from}><input value={lead.fullName ?? ''} onChange={(e) => set({ fullName: e.target.value })} autoComplete="off" /></Field>
          {/* v0.15a: label "Title" */}
          <Field label="Title / Designation" src={lead.fieldSources.title?.from}><input list="learn-title" value={lead.title ?? ''} onChange={(e) => set({ title: e.target.value })} /></Field>
          <Field label="Company" src={lead.fieldSources.company?.from}><input list="learn-company" value={lead.company ?? ''} onChange={(e) => set({ company: e.target.value })} /></Field>
        </div>
        <div className="form-grid">
          <MultiBox label="Email" src={lead.fieldSources.emails?.from} list={emailList} inputMode="email" type="text"
            onChange={(a) => { setEmailList(a); markManual('emails'); }} />
          <MultiBox label="Phone" src={lead.fieldSources.phones?.from} list={phoneList} inputMode="tel" type="tel" hint={phoneHint(settings?.defaultCountry)} country={settings?.defaultCountry}
            // v0.15: hint={`country ${settings?.defaultCountry || 'not set'} unless + is typed`}
            onChange={(a) => { setPhoneList(a); markManual('phones'); }} />
        </div>
        <Preview items={live.phones.map((p) => `${p.display} (${p.type})`)} />
      </section>

      <section className="form-sec">
        <h3>Lead</h3>
        {/* v0.15a: Quality and Opportunity type as dropdowns (Combo) in the two-column grid */}
        {/* v0.15: 2–4 values show as tap buttons; a longer list (edited in Settings) turns back into a dropdown */}
        <div className="field"><span>Lead quality <SourceBadge from={lead.fieldSources.leadQuality?.from} /></span><QuickPick label="Lead quality" value={lead.leadQuality} options={pl('leadQuality')} onChange={(v) => set({ leadQuality: v })} /></div>
        <div className="field"><span>Opportunity type <SourceBadge from={lead.fieldSources.opportunityType?.from} /></span><QuickPick label="Opportunity type" value={lead.opportunityType} options={pl('opportunityType')} onChange={(v) => set({ opportunityType: v })} /></div>
        <div className="form-grid two">
          {/* v0.15: Status is not asked here: it follows Lead Source (table in Settings) and still goes to the export */}
          {/* v0.15a: <Pick label="Status" value={lead.status} options={pl('status')} onChange={(v) => set({ status: v })} /> */}
          {/* v0.15a: <Pick label="Source" value={lead.source} options={pl('source')} onChange={(v) => { … }} /> */}
          <Field label="Lead source"><Combo value={lead.source} options={pl('source')} allowNew onChange={(v) => {
            // a new source sets Quality / Status from its rule, unless Quality was picked by hand
            // v0.15: const keepQ = lead.fieldSources.leadQuality?.from === 'manual' ? lead.leadQuality : undefined;
            // v0.15: const r = applySourceRule({ source: v, leadQuality: keepQ, status: undefined }, settings?.sourceRules);
            // v0.15: set({ source: v, leadQuality: r.leadQuality ?? lead.leadQuality, status: r.status ?? lead.status });
            set({ source: v }); // v0.17: no Lead Source rules
          }} /></Field>
          <Field label="Event name"><Combo value={lead.eventName} allowNew placeholder={settings?.currentEvent ? undefined : 'Type the event'}
            options={[...new Set([settings?.currentEvent, ...topValues(learnedData, 'eventName', 8)].filter((x): x is string => !!x))]}
            // v0.15: onChange={(v) => set({ eventName: v })} /></Field>
            // v0.17: the event typed here becomes the current event, so every next lead gets it without asking
            onChange={(v) => { set({ eventName: v }); if (v && v !== settings?.currentEvent) { void saveSettings({ currentEvent: v }); } }} /></Field>
        </div>
        {/* v0.15: a link "Use <event> for every new lead" sat here; v0.17 remembers the event by itself */}
        {!lead.eventName && !settings?.currentEvent && <p className="muted small">Going to an event? Type its name once here and every next lead gets it.</p>}
        {lead.eventName && lead.eventName === settings?.currentEvent && <p className="muted small">Every new lead gets this event until you type another one.</p>}
      </section>

      <section className="form-sec">
        <h3>Address</h3>
        <div className="form-grid two">
          <Field label="Country" src={lead.fieldSources.address?.from}><Combo value={countryDisplay(lead.address?.country)} options={countryNames()} allowNew
            onChange={(v) => { const keep = statesOf(v).includes(lead.address?.state ?? '') ? lead.address?.state : (statesOf(v).length ? '' : lead.address?.state); set({ address: { ...lead.address, country: v, state: keep } }); }} /></Field>
          <Field label="State"><Combo value={lead.address?.state} options={statesOf(lead.address?.country)} allowNew
            placeholder={lead.address?.country ? 'Type or pick' : 'Pick the country first, or type'}
            onChange={(v) => set({ address: { ...lead.address, state: v } })} /></Field>
        </div>
        {lead.address?.city && <p className="muted small">City from the card: {lead.address.city}</p>}
      </section>

      {/* v0.15: the rest folds away so the form stays short; it opens by itself when something there is filled */}
      <details className="panel form-more" open={!!(leadId || webText || lead.linkedin || lead.tags.length || lead.summary || defs.some((d) => lead.customFields[d.key] !== undefined && lead.customFields[d.key] !== ''))}>
        <summary><b>More details</b> <span className="muted small">· website, LinkedIn, tags{defs.length ? ', your fields' : ''}, summary</span></summary>
        <div className="form-grid">
          <Field label="Website" src={lead.fieldSources.websites?.from}><input inputMode="url" value={webText} onChange={(e) => { setWebText(e.target.value); markManual('websites'); }} /></Field>
          <Field label="LinkedIn" src={lead.fieldSources.linkedin?.from}><input inputMode="url" value={lead.linkedin ?? ''} onChange={(e) => set({ linkedin: e.target.value })} /></Field>
        </div>
        <Preview items={live.websites} />
        <Field label="Tags" hint="Comma separated"><input value={lead.tags.join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} /></Field>
        {defs.map((d) => <CustomInput key={d.key} def={d} value={lead.customFields[d.key]} onChange={(v) => set({ customFields: { ...lead.customFields, [d.key]: v } })} />)}
        <Field label="Summary"><textarea rows={3} value={lead.summary ?? ''} onChange={(e) => set({ summary: e.target.value })} /></Field>
      </details>

      <Field label={leadId ? 'Add a note' : 'Note'}><textarea rows={3} value={note} onChange={(e) => { setNote(e.target.value); setTouched(true); }} /></Field>
      {touched && autoSavedAt > 0 && <p className="muted small autosave-note">Kept on this phone as you type · tap Save to add it to your leads</p>}
      {/* v0.14: your common phrases and values, learned on this phone */}
      {topPhrases(learnedData, note).length > 0 && (
        <div className="chips learn-chips">{topPhrases(learnedData, note).map((p) => <button key={p} type="button" className="chip sm" onClick={() => setNote((n) => (n.trim() ? n.trim() + (/[.!?]$/.test(n.trim()) ? ' ' : '. ') : '') + p)}>+ {p}</button>)}</div>
      )}
      <datalist id="learn-title">{topValues(learnedData, 'title', 12).map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id="learn-company">{topValues(learnedData, 'company', 12).map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id="learn-event">{topValues(learnedData, 'eventName', 8).map((v) => <option key={v} value={v} />)}</datalist>
      {msg && <p className="err">{msg}</p>}
      <button className="btn primary wide" disabled={busy} onClick={() => save(false)}>Save lead</button>
      {/* v0.20: delete a saved lead from its edit page too */}
      {leadId && (
        <ConfirmDelete className="btn danger wide edit-del" label="Delete lead" title="Delete this lead?"
          text="The lead, its card photos, notes and voice notes leave every list and export, on every linked phone."
          onYes={async () => { await softDelete(leadId); await dropAutoSave(); setTouched(false); go('leads'); }}>Delete lead</ConfirmDelete>
      )}
      <BigImage blob={big} onClose={() => setBig(undefined)} />

      {askMissing && settings && (
        <div className="sheet-bg" onClick={() => setAskMissing(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>A few details are missing</h2>
            {missing.map((f) => {
              const sug = [...sugFor(f).map((d) => ({ label: showValue(d.value), apply: () => applyToForm([d]) })),
                ...suggestionsFor(f, live, settings, recent).map((v) => ({ label: v, apply: () => fillSuggestion(f, v) }))];
              return (
                <div key={f} className="missrow">
                  <span>{FIELD_LABELS[f] ?? defs.find((d) => 'cf.' + d.key === f)?.label ?? f}</span>
                  {sug.length ? sug.slice(0, 4).map((x) => <button key={x.label} className="chip" onClick={x.apply}>{x.label}</button>) : <span className="muted small">no suggestion</span>}
                </div>
              );
            })}
            <div className="actions">
              <button className="btn" onClick={() => setAskMissing(false)}>Fill them in</button>
              <button className="btn primary" disabled={busy} onClick={() => save(false)}>Save anyway</button>
            </div>
          </div>
        </div>
      )}

      {/* v0.15: leaving with changes that are not in a lead yet */}
      {askLeave && (
        <div className="sheet-bg" onClick={() => setAskLeave(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>Save this lead?</h2>
            <p className="muted">What you typed is not saved as a lead yet.</p>
            <div className="actions">
              <button className="btn" onClick={() => { void discard(); }}>Discard</button>
              <button className="btn primary" disabled={busy} onClick={() => { setAskLeave(false); void save(false); }}>Save lead</button>
            </div>
            <button className="link" onClick={() => setAskLeave(false)}>Keep editing</button>
          </div>
        </div>
      )}

      {dups && (
        <div className="sheet-bg" onClick={() => setDups(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>Possible duplicate</h2>
            {dups.map((m) => (
              <div key={m.lead.id} className="dupcard">
                <div><b>{m.lead.fullName || '(no name)'}</b> · {m.lead.company}</div>
                <div className="muted small">{m.lead.leadId} · {m.reason} · {m.type}</div>
                <div className="actions">
                  <button className="btn" onClick={() => openExisting(m)}>Open existing</button>
                  <button className="btn primary" onClick={() => mergeInto(m)}>Merge into it</button>
                </div>
              </div>
            ))}
            {(settings?.duplicateMode !== 'block' || !dups.some((d) => d.type === 'exact')) && (
              <button className="btn wide" onClick={() => { setDups(null); save(true); }}>Save as separate lead</button>
            )}
            {settings?.duplicateMode === 'block' && dups.some((d) => d.type === 'exact') && (
              <p className="muted small">Exact duplicates are blocked (Settings → Duplicate mode).</p>
            )}
            <button className="link" onClick={() => setDups(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

// v0.6: function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
// v0.7: src shows where a value came from (Scan, QR, Voice, AI…) until the user types over it
function Field({ label, hint, src, children }: { label: string; hint?: string; src?: string; children: ReactNode }) {
  return (
    <label className="field">
      {/* v0.6: <span>{label}{hint && <small> · {hint}</small>}</span> */}
      <span>{label}{hint && <small> · {hint}</small>} <SourceBadge from={src} /></span>
      {children}
    </label>
  );
}

/** v0.15: one value per box; + adds "Email 2", "Email 3"… next to it, × removes a box */
// v0.15: function MultiBox({ label, list, onChange, src, hint, inputMode, type }: {
// v0.15:   label: string; list: string[]; onChange: (a: string[]) => void; src?: string; hint?: string; inputMode: 'email' | 'tel'; type: string;
// v0.15: }) {
function MultiBox({ label, list, onChange, src, hint, inputMode, type, country }: {
  label: string; list: string[]; onChange: (a: string[]) => void; src?: string; hint?: string; inputMode: 'email' | 'tel'; type: string; country?: string;
}) {
  const rows = list.length ? list : [''];
  return (
    <div className="field multibox">
      <span>{label}{hint && <small> · {hint}</small>} <SourceBadge from={src} /></span>
      {rows.map((v, i) => (
        <div key={i} className="mb-row">
          {/* v0.17: phones are not limited, but the digit count shows, green with a tick when the number looks complete */}
          {type === 'tel' && v.replace(/\D/g, '') && <DigitCount value={v} country={country} />}
          <input type={type} inputMode={inputMode} value={v} placeholder={i ? `${label} ${i + 1}` : undefined} aria-label={i ? `${label} ${i + 1}` : label}
            onChange={(e) => onChange(rows.map((x, j) => (j === i ? e.target.value.replace(/[,;]/g, ' ').replace(/^ +/, '') : x)))} />
          {i === rows.length - 1
            ? <button type="button" className="iconbtn mb-add" aria-label={`Add another ${label.toLowerCase()}`} disabled={!v.trim()} onClick={() => onChange([...rows, ''])}>+</button>
            : <button type="button" className="iconbtn mb-del" aria-label={`Remove ${label} ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>×</button>}
        </div>
      ))}
    </div>
  );
}

/** v0.17: how many digits a phone box holds; green with a tick when it is a valid number for the country */
function DigitCount({ value, country }: { value: string; country?: string }) {
  const n = value.replace(/\D/g, '').length;
  let ok = false;
  try { ok = isValidPhoneNumber(value, (country || undefined) as CountryCode | undefined); } catch { /* not a number yet */ }
  return <span className={'digit-count' + (ok ? ' ok' : '')} aria-live="polite" title={ok ? 'Looks like a complete number' : 'Digits typed'}>{ok ? '✓ ' : ''}{n} digit{n === 1 ? '' : 's'}</span>;
}

function Preview({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <div className="preview">{items.map((i) => <span key={i} className="chip ok">{i}</span>)}</div>;
}

function Pick({ label, value, options, onChange }: { label: string; value?: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {options.map((o) => <option key={o}>{o}</option>)}
        {value && !options.includes(value) && <option>{value}</option>}
      </select>
    </Field>
  );
}

function CustomInput({ def, value, onChange }: { def: CustomFieldDef; value: unknown; onChange: (v: unknown) => void }) {
  const v = value as string | undefined;
  switch (def.type) {
    case 'picklist':
      // v0.15a: return <Pick label={def.label} value={v} options={def.options ?? []} onChange={onChange} />;
      // v0.15: tap buttons for 2–4 values, a searchable dropdown for more
      return <div className="field"><span>{def.label}</span><QuickPick label={def.label} value={v} options={def.options ?? []} onChange={onChange} /></div>;
    case 'multiselect': {
      const arr = Array.isArray(value) ? (value as string[]) : [];
      return (
        <Field label={def.label}>
          <div className="chips">
            {(def.options ?? []).map((o) => (
              <button type="button" key={o} className={'chip ' + (arr.includes(o) ? 'on' : '')} onClick={() => onChange(arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])}>{o}</button>
            ))}
          </div>
        </Field>
      );
    }
    case 'checkbox':
      return <label className="check"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> {def.label}</label>;
    case 'number':
      return <Field label={def.label}><input type="number" value={v ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} /></Field>;
    case 'date':
      return <Field label={def.label}><input type="date" value={v ?? ''} onChange={(e) => onChange(e.target.value)} /></Field>;
    default:
      return <Field label={def.label}><input type={def.type === 'email' ? 'email' : def.type === 'url' ? 'url' : def.type === 'phone' ? 'tel' : 'text'} value={v ?? ''} onChange={(e) => onChange(e.target.value)} /></Field>;
  }
}
