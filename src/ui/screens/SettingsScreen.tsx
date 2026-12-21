// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.1: import { useState } from 'react';
import { useEffect, useState } from 'react';
import { SourceRulesEditor } from '../components/SourceRulesEditor';
void SourceRulesEditor; // v0.17: kept, no longer shown
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import type { CustomFieldDef, CustomFieldType, Settings } from '../../db/types';
import { saveSettings } from '../../services/settings';
import { FIELD_LABELS } from '../../services/missing';
import { formatLeadId, yymmdd, cardFileName } from '../../services/leadId';
import { go } from '../router';
import ModelsPanel from '../components/ModelsPanel';
import { APP_VERSION } from '../../services/export';
// v0.10: import { useLook, setLook, type ThemePref } from '../look';
import { useLook, setLook, THEMES, themeDef, type ThemePref } from '../look';
import { QUOTE_CATEGORIES } from '../../content/famousQuotes';
import { openThemePicker } from '../components/ThemePicker';
// v0.14: notifications and what BCS has learned
import { useNotifyPrefs, setNotifyPrefs, notifyPermission, askNotifyPermission, notify, type NotifyPrefs } from '../../services/notify';
import { useLearned, learnStats, resetLearning } from '../../services/learn';
import { editPicklist, removeField, fieldLive } from '../../sync/lists';
import { soundOn, vibrateOn, tick, buzz } from '../feedback';
import Icon from '../components/Icon';
import ResetPanel from '../components/ResetPanel';

const REQ_OPTIONS = ['fullName', 'company', 'contact', 'title', 'emails', 'phones', 'websites', 'leadQuality', 'opportunityType', 'status', 'source', 'eventName', 'city', 'country'];
const TYPES: CustomFieldType[] = ['text', 'number', 'date', 'picklist', 'multiselect', 'checkbox', 'phone', 'email', 'url'];

export default function SettingsScreen() {
  // v0.10: look of the app (theme, buddy bot); read before any early return, as React needs
  const look = useLook();
  const s = useLiveQuery(() => db.settings.get('settings'));
  const picklists = useLiveQuery(() => db.picklists.toArray(), [], []);
  // v0.14: const defs = useLiveQuery(() => db.fieldDefs.toArray(), [], []);
  const defs = useLiveQuery(async () => (await db.fieldDefs.toArray()).filter(fieldLive), [], []);
  const [nf, setNf] = useState<CustomFieldDef>({ key: '', label: '', type: 'text' });
  const [opts, setOpts] = useState('');
  const [hints, setHints] = useState('');
  // v0.15: search and folding
  const [q, setQ] = useState('');
  // v0.15a: const [all, setAll] = useState(false);
  // v0.15a: const [openId, setOpenId] = useState(() => (location.hash.endsWith('/models') ? 'ai' : ''));
  // v0.2: #/settings/models jumps to the AI models section
  useEffect(() => { if (s && location.hash.endsWith('/models')) window.setTimeout(() => document.getElementById('models')?.scrollIntoView(), 50); }, [!!s]);
  if (!s) return null;
  const up = (p: Partial<Settings>) => saveSettings(p);
  const txt = (k: keyof Settings, label: string, hint?: string) => (
    <label className="field"><span>{label}{hint && <small> · {hint}</small>}</span>
      <input value={String(s[k] ?? '')} onChange={(e) => up({ [k]: e.target.value } as Partial<Settings>)} /></label>
  );

  async function addField() {
    const key = (nf.key || nf.label).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (!key || !nf.label.trim()) return;
    await db.fieldDefs.put({
      ...nf, key, label: nf.label.trim(),
      options: ['picklist', 'multiselect'].includes(nf.type) ? opts.split(',').map((o) => o.trim()).filter(Boolean) : undefined,
      autoDetectHints: hints.split(',').map((h) => h.trim()).filter(Boolean),
      exportOrder: defs.length + 1,
      addedAt: Date.now() // v0.15: brings a removed field with the same name back on every phone
    });
    setNf({ key: '', label: '', type: 'text' }); setOpts(''); setHints('');
  }

  // v0.15 (second pass): one page, every section always open, ordered by how often each is used.
  // The search still hides sections that do not match; the chips at the top jump to a section.
  // v0.26: const SECS: [string, string][] = [['org', 'Organisation'], ['scan', 'Scanning'], ['form', 'Lead form'], ['voice', 'Voice'], ['ai', 'AI models'], ['ids', 'IDs and phone'], ['notify', 'Notifications'], ['look', 'Look'], ['data', 'Backup and data']];
  // v0.26: each setting in one place only: backup, restore and reset live on the Backup screen, your name and phone name in Profile
  const SECS: [string, string][] = [['org', 'Organisation'], ['scan', 'Scanning'], ['form', 'Lead form'], ['voice', 'Voice'], ['ai', 'AI models'], ['ids', 'Lead IDs'], ['notify', 'Notifications'], ['look', 'Look']];
  const S = (id: string, icon: string, title: string, sub: string, words: string, body: React.ReactNode) => {
    const hit = !q || (title + ' ' + sub + ' ' + words).toLowerCase().includes(q.toLowerCase());
    if (!hit) return null;
    return (
      <section key={id} id={'set-' + id} className="set-sec open">
        <header className="set-head">
          <span className="set-ic"><Icon name={icon} /></span>
          <span className="grow"><b>{title}</b><small>{sub}</small></span>
        </header>
        <div className="set-body">{body}</div>
      </section>
    );
  };
  return (
    <div className="screen form settings2">
      {/* v0.10: <button className="link" onClick={() => go('more')}>‹ More</button> */}
      {/* v0.14: <button className="link back" onClick={() => go('more')}>‹ Menu</button> */}
      <button className="link back" onClick={() => go('more')}>‹ Setup</button>
      <h1>Settings</h1>
      <div className="set-tools">
        <input type="search" placeholder="Search settings" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search settings" />
      </div>
      {!q && <nav className="set-jump" aria-label="Go to a section">{SECS.map(([id, l]) => <button key={id} className="chip" onClick={() => document.getElementById('set-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{l}</button>)}</nav>}

      {/* v0.26: {S('org', 'team', 'Organisation and event', 'Company, current event and phone country', 'organisation company event country name profile', <> */}
      {S('org', 'team', 'Organisation and event', 'Company, current event and phone country', 'organisation company event country', <>

        {txt('orgName', 'Organisation name', 'used in export file names')}
        {txt('currentEvent', 'Current event', 'auto-added to new leads')}
        {txt('defaultCountry', 'Default phone country', 'ISO code, e.g. IN, US, AE')}
        {/* v0.26: Profile has its own place (the card at the top of Setup): <button className="btn wide" onClick={() => go('profile')}><Icon name="pen" size={18} /> Your name and email: Profile</button> */}
            </>)}

      {/* v0.26: {S('scan', 'scan', 'Scanning and duplicates', 'After each scan, smart scan and duplicates', 'scan card camera smart duplicate block warn merge after', <> */}
      {S('scan', 'scan', 'Scanning and duplicates', 'After each scan, smart scan, duplicates and what BCS has learned', 'scan card camera smart duplicate block warn merge after learned corrections', <>

        <label className="check"><input type="checkbox" checked={s?.askAfterScan !== false} onChange={(e) => void db.settings.update('settings', { askAfterScan: e.target.checked })} /> Ask for a note, voice note, lead quality and opportunity type right after each scan (saved as you go)</label>
        {/* v0.15: no Review step for cards that read well */}
        <label className="check"><input type="checkbox" checked={s?.autoSaveScans !== false} onChange={(e) => void db.settings.update('settings', { autoSaveScans: e.target.checked })} /> Save read cards as leads by themselves, in the background (a scan waits in Review only if it cannot be read or matches a saved lead)</label>
        <label className="field"><span>Smart scan <small>· needs the optional smart scan model</small></span>
          <select value={s.smartScan ?? 'auto'} onChange={(e) => up({ smartScan: e.target.value as NonNullable<Settings['smartScan']> })}>
            <option value="auto">When the card reader is unsure (handwriting, glare)</option>
            <option value="always">For every card (slower)</option>
            <option value="off">Off</option>
          </select></label>
        <label className="field"><span>When an exact duplicate is found</span>
          <select value={s.duplicateMode} onChange={(e) => up({ duplicateMode: e.target.value as Settings['duplicateMode'] })}>
            <option value="block">Block (open or merge only)</option>
            <option value="warn">Warn (allow saving separately)</option>
            <option value="auto-merge">Warn now; auto-merge comes with sync (phase 6)</option>
          </select></label>
        {/* v0.26: the corrections BCS learned are about scanning, so they sit here (were under Backup and data) */}
        <LearnSettings />
            </>)}

      {S('form', 'edit', 'Lead form', 'Required fields, dropdown values and custom fields', 'required fields dropdown picklist custom field quality status source rules lead source', <>

        <h3 className="gh">Required fields</h3>
        <div className="chips">
          {REQ_OPTIONS.filter((k) => k !== 'status').map((k) => ( /* v0.17: Status is not used any more */
            <button key={k} className={'chip ' + (s.requiredFields.includes(k) ? 'on' : '')}
              onClick={() => up({ requiredFields: s.requiredFields.includes(k) ? s.requiredFields.filter((x) => x !== k) : [...s.requiredFields, k] })}>
              {FIELD_LABELS[k] ?? k}
            </button>
          ))}
        </div>
        <h3 className="gh">Dropdown values</h3>
        {picklists.filter((p) => p.key !== 'status').map((p) => ( /* v0.17: no Status list */
          <label key={p.key} className="field"><span>{FIELD_LABELS[p.key] ?? p.key} <small>· comma separated</small></span>
            <input key={p.values.join('|')} defaultValue={p.values.join(', ')} onBlur={(e) => db.picklists.put(editPicklist(p, e.target.value.split(',').map((v) => v.trim()).filter(Boolean)))} /></label>
        ))}
        {/* v0.15: Lead Source decides Quality and Lead Status (Card Scanner rule table) */}
        {/* v0.17: Lead Source rules removed (owner: not needed). Was: <h3 className="gh">Lead Source rules</h3> <SourceRulesEditor rules={s.sourceRules ?? []} /> */}
        <h3 className="gh">Custom fields</h3>
        <div className="list">
          {defs.map((d) => (
            <div key={d.key} className="colrow">
              <span><b>{d.label}</b> <small className="muted">{d.type}{d.options?.length ? ': ' + d.options.join(', ') : ''}</small></span>
              <label className="check small"><input type="checkbox" checked={!!d.required} onChange={(e) => db.fieldDefs.put({ ...d, required: e.target.checked })} /> Required</label>
              <button className="btn sm" onClick={() => { if (confirm(`Remove field "${d.label}"? Values already saved stay in each lead.`)) db.fieldDefs.put(removeField(d)); }}>✕</button>
            </div>
          ))}
        </div>
        <div className="panel">
          <label className="field"><span>Field name</span><input value={nf.label} onChange={(e) => setNf({ ...nf, label: e.target.value })} placeholder="e.g. Budget" /></label>
          <label className="field"><span>Type</span><select value={nf.type} onChange={(e) => setNf({ ...nf, type: e.target.value as CustomFieldType })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          {['picklist', 'multiselect'].includes(nf.type) && <label className="field"><span>Options <small>· comma separated</small></span><input value={opts} onChange={(e) => setOpts(e.target.value)} /></label>}
          <label className="field"><span>Detection keywords <small>· words that point to this field in notes and voice</small></span><input value={hints} onChange={(e) => setHints(e.target.value)} placeholder="budget, lakh, crore" /></label>
          <label className="check"><input type="checkbox" checked={!!nf.required} onChange={(e) => setNf({ ...nf, required: e.target.checked })} /> Required</label>
          <button className="btn primary" onClick={addField}>Add field</button>
        </div>
            </>)}

      {S('voice', 'mic', 'Voice notes', 'Language, transcripts, summaries and filling fields', 'voice language hindi hinglish english transcribe summary fill notes', <>

        <label className="field"><span>Voice note language</span>
          <select value={s.voiceLanguage ?? 'auto'} onChange={(e) => up({ voiceLanguage: e.target.value })}>
            <option value="auto">Detect automatically</option>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="hinglish">Hinglish (Hindi and English, in Roman letters)</option>
            <option value="translate">Any language, written in English</option>
          </select></label>
        <label className="check"><input type="checkbox" checked={s.autoTranscribe} onChange={(e) => up({ autoTranscribe: e.target.checked })} /> Auto-transcribe voice notes</label>
        <label className="check"><input type="checkbox" checked={s.autoSummary} onChange={(e) => up({ autoSummary: e.target.checked })} /> Auto-generate summary</label>
        <label className="check"><input type="checkbox" checked={s.autoFillFromNotes !== false} onChange={(e) => up({ autoFillFromNotes: e.target.checked })} /> Fill empty fields from notes and voice</label>
      </>)}

      {S('ai', 'bolt', 'AI models', 'Model size and downloads (once, then offline)', 'ai model whisper download profile lite standard max smart scan florence qwen', <>
        <label className="field"><span>Model profile</span>
          <select value={s.modelProfile} onChange={(e) => up({ modelProfile: e.target.value as Settings['modelProfile'] })}>
            <option value="lite">Lite (fastest, smallest downloads)</option><option value="standard">Standard (better accuracy)</option><option value="max">Max (best accuracy, large downloads)</option>
          </select></label>
        <h3 id="models" className="gh">AI models (download once, then offline)</h3>
        <ModelsPanel />
            </>)}

      {/* v0.26: {S('ids', 'qr', 'Lead IDs and this phone', 'ID prefix, device code and name, card photo names', 'lead id prefix device code name file name pattern phone', <> */}
      {S('ids', 'qr', 'Lead IDs and file names', 'ID prefix, device code and card photo names', 'lead id prefix device code file name pattern phone', <>

        {txt('leadIdPrefix', 'Lead ID prefix')}
        {txt('deviceCode', 'Device code', '4 characters, unique per phone')}
        {/* v0.26: the phone's name is set in Profile only: {txt('deviceName', 'Device name')} */}
        <p className="muted small mono">Next ID looks like {formatLeadId(s.leadIdPrefix, yymmdd(), s.deviceCode, (s.seqDate === yymmdd() ? s.seq : 0) + 1)}</p>
        {txt('fileNamePattern', 'Card file name pattern', 'tokens {leadId} {company} {name} {n} {side} {event} {date}')}
        <p className="muted small mono">{cardFileName(s.fileNamePattern, { leadId: formatLeadId(s.leadIdPrefix, yymmdd(), s.deviceCode, 1), company: 'Acme Corp', name: 'Ravi Kumar', n: 1, side: 'F', event: s.currentEvent })}</p>
            </>)}

      {S('notify', 'bolt', 'Notifications', 'Backup, scans, teammates and follow-ups', 'notification alert reminder backup scans team follow', <NotifySettings />)}

      {/* v0.15a: {S('look', 'sliders', 'Look and feel', 'Theme, Bit the buddy, sounds and vibration', 'theme dark light neon buddy bit voice quotes sound vibration', <> */}
      {S('look', 'sliders', 'Look and feel', 'Theme, Nova the buddy, sounds and vibration', 'theme dark light neon buddy bit voice quotes sound vibration', <>

        <div className="seg look-seg" role="group" aria-label="Theme">
          {([['system', 'Phone setting'], ...THEMES.map((t) => [t.id, t.label])] as [ThemePref, string][]).map(([k, l]) => (
            <button key={k} className={look.theme === k ? 'on' : ''} onClick={() => setLook({ theme: k })}>{l}</button>
          ))}
        </div>
        <button className="btn wide" onClick={openThemePicker}>Open the theme picker (with previews)</button>
        {/* v0.15a: <label className="check"><input type="checkbox" checked={look.buddy} onChange={(e) => setLook({ buddy: e.target.checked })} /> Show Bit, the buddy bot (greetings, scan updates, missing-detail nudges and tips)</label> */}
        <label className="check"><input type="checkbox" checked={look.buddy} onChange={(e) => setLook({ buddy: e.target.checked })} /> Show Nova, the buddy bot (greetings, scan updates, missing-detail nudges and tips)</label>
        {/* v0.15a: <label className="check"><input type="checkbox" checked={look.voice} disabled={!look.buddy} onChange={(e) => setLook({ voice: e.target.checked })} /> Let Bit speak out loud (uses the phone's own offline voice)</label> */}
        <label className="check"><input type="checkbox" checked={look.voice} disabled={!look.buddy} onChange={(e) => setLook({ voice: e.target.checked })} /> Let Nova speak out loud (uses the phone's own offline voice)</label>
        {/* v0.15a: <label className="check"><input type="checkbox" checked={look.fun} onChange={(e) => setLook({ fun: e.target.checked })} /> Quotes, emoji and flower touches (thought for the day, Bit's moods)</label> */}
        <label className="check"><input type="checkbox" checked={look.fun} onChange={(e) => setLook({ fun: e.target.checked })} /> Quotes, emoji and flower touches (thought for the day, Nova's moods)</label>
        {/* v0.15: which kinds of quotes the moving Home card shows (none picked = all) */}
        {look.fun && <div className="quote-cats"><p className="small muted">Quote categories on Home{look.quoteCats?.length ? '' : ' (all)'}</p><div className="chips">{QUOTE_CATEGORIES.map(([k, l]) => {
          const sel = look.quoteCats ?? [];
          return <button key={k} className={'chip sm' + (sel.includes(k) ? ' on' : '')} aria-pressed={sel.includes(k)} onClick={() => setLook({ quoteCats: sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k] })}>{l}</button>;
        })}</div></div>}
        {/* v0.14: <label className="check"><input type="checkbox" checked={soundOn()} onChange={(e) => { setLook({ sound: e.target.checked }); if (e.target.checked) tick(); }} /> Soft sound on taps (on by default in Neon Grid)</label> */}
        {/* v0.15: sound is part of the Cipher theme only: soft background sounds and tap sounds, off until switched on */}
        {themeDef().style === 'neon' && <label className="check"><input type="checkbox" checked={look.sound === true} onChange={(e) => { setLook({ sound: e.target.checked }); if (e.target.checked) tick(); }} /> Sound in Cipher: soft background sounds and taps (off by default; also the speaker button at the top)</label>}
        <label className="check"><input type="checkbox" checked={vibrateOn()} onChange={(e) => { setLook({ vibrate: e.target.checked }); if (e.target.checked) buzz(20); }} /> Short vibration on taps (Android; iPhone does not allow it for web apps)</label>
            </>)}

      {/* v0.26: Backup and data section removed: backup, restore and reset are on the Backup screen (Setup > Data), learned corrections under Scanning.
      {S('data', 'check', 'Backup and data', 'Backup, restore, reset and what BCS has learned', 'backup restore reset clear data learned delete', <>
        <button className="btn wide" onClick={() => go('backup')}><Icon name="check" size={18} /> Backup and safety: back up, restore, reminders</button>
        <ResetPanel />
        <LearnSettings />
            </>)} */}

      {/* v0.26: the version is shown once, in Setup > About and help: <p className="muted small center">App version {APP_VERSION} · all data stays on this device.</p> */}
    </div>
  );
}

// ---- v0.15 folding-card layout, replaced by the always-open sections above (kept for reference) ----
// v0.15a:   // v0.15: the same settings, regrouped into folding cards with a search; "Open all" unfolds everything
// v0.15a:   const S = (id: string, icon: string, title: string, sub: string, words: string, body: React.ReactNode) => {
// v0.15a:     const hit = !q || (title + ' ' + sub + ' ' + words).toLowerCase().includes(q.toLowerCase());
// v0.15a:     if (!hit) return null;
// v0.15a:     return (
// v0.15a:       <details key={id} id={'set-' + id} className="set-sec" open={all || !!q || openId === id} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) setOpenId(id); }}>
// v0.15a:         <summary>
// v0.15a:           <span className="set-ic"><Icon name={icon} /></span>
// v0.15a:           <span className="grow"><b>{title}</b><small>{sub}</small></span>
// v0.15a:           <Icon name="chevron" size={18} className="set-chev" />
// v0.15a:         </summary>
// v0.15a:         <div className="set-body">{body}</div>
// v0.15a:       </details>
// v0.15a:     );
// v0.15a:   };
// v0.15a:   return (
// v0.15a:     <div className="screen form settings2">
// v0.15a:       {/* v0.10: <button className="link" onClick={() => go('more')}>‹ More</button> */}
// v0.15a:       {/* v0.14: <button className="link back" onClick={() => go('more')}>‹ Menu</button> */}
// v0.15a:       <button className="link back" onClick={() => go('more')}>‹ Setup</button>
// v0.15a:       <h1>Settings</h1>
// v0.15a:       <div className="set-tools">
// v0.15a:         <input type="search" placeholder="Search settings" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search settings" />
// v0.15a:         <button className="btn sm" onClick={() => { setAll(!all); setOpenId(''); }}>{all ? 'Close all' : 'Open all'}</button>
// v0.15a:       </div>
// v0.15a: 
// v0.15a:       {S('look', 'sliders', 'Look and feel', 'Theme, Bit the buddy, sounds and vibration', 'theme dark light neon buddy bit voice quotes sound vibration', <>
// v0.15a:         <div className="seg look-seg" role="group" aria-label="Theme">
// v0.15a:           {([['system', 'Phone setting'], ...THEMES.map((t) => [t.id, t.label])] as [ThemePref, string][]).map(([k, l]) => (
// v0.15a:             <button key={k} className={look.theme === k ? 'on' : ''} onClick={() => setLook({ theme: k })}>{l}</button>
// v0.15a:           ))}
// v0.15a:         </div>
// v0.15a:         <button className="btn wide" onClick={openThemePicker}>Open the theme picker (with previews)</button>
// v0.15a:         <label className="check"><input type="checkbox" checked={look.buddy} onChange={(e) => setLook({ buddy: e.target.checked })} /> Show Bit, the buddy bot (greetings, scan updates, missing-detail nudges and tips)</label>
// v0.15a:         <label className="check"><input type="checkbox" checked={look.voice} disabled={!look.buddy} onChange={(e) => setLook({ voice: e.target.checked })} /> Let Bit speak out loud (uses the phone's own offline voice)</label>
// v0.15a:         <label className="check"><input type="checkbox" checked={look.fun} onChange={(e) => setLook({ fun: e.target.checked })} /> Quotes, emoji and flower touches (thought for the day, Bit's moods)</label>
// v0.15a:         <label className="check"><input type="checkbox" checked={soundOn()} onChange={(e) => { setLook({ sound: e.target.checked }); if (e.target.checked) tick(); }} /> Soft sound on taps (on by default in Neon Grid)</label>
// v0.15a:         <label className="check"><input type="checkbox" checked={vibrateOn()} onChange={(e) => { setLook({ vibrate: e.target.checked }); if (e.target.checked) buzz(20); }} /> Short vibration on taps (Android; iPhone does not allow it for web apps)</label>
// v0.15a:       </>)}
// v0.15a: 
// v0.15a:       {S('scan', 'scan', 'Scanning', 'After each scan, smart scan and duplicates', 'scan card camera smart duplicate block warn merge after', <>
// v0.15a:         <label className="check"><input type="checkbox" checked={s?.askAfterScan !== false} onChange={(e) => void db.settings.update('settings', { askAfterScan: e.target.checked })} /> Ask for a note, voice note, lead quality and opportunity type right after each scan (saved as you go)</label>
// v0.15a:         <label className="field"><span>Smart scan <small>· needs the optional smart scan model</small></span>
// v0.15a:           <select value={s.smartScan ?? 'auto'} onChange={(e) => up({ smartScan: e.target.value as NonNullable<Settings['smartScan']> })}>
// v0.15a:             <option value="auto">When the card reader is unsure (handwriting, glare)</option>
// v0.15a:             <option value="always">For every card (slower)</option>
// v0.15a:             <option value="off">Off</option>
// v0.15a:           </select></label>
// v0.15a:         <label className="field"><span>When an exact duplicate is found</span>
// v0.15a:           <select value={s.duplicateMode} onChange={(e) => up({ duplicateMode: e.target.value as Settings['duplicateMode'] })}>
// v0.15a:             <option value="block">Block (open or merge only)</option>
// v0.15a:             <option value="warn">Warn (allow saving separately)</option>
// v0.15a:             <option value="auto-merge">Warn now; auto-merge comes with sync (phase 6)</option>
// v0.15a:           </select></label>
// v0.15a:       </>)}
// v0.15a: 
// v0.15a:       {S('ai', 'mic', 'Voice and AI', 'Voice language, transcripts, summaries and AI models', 'voice language hindi hinglish english transcribe summary ai model whisper download', <>
// v0.15a:         <label className="field"><span>Voice note language</span>
// v0.15a:           <select value={s.voiceLanguage ?? 'auto'} onChange={(e) => up({ voiceLanguage: e.target.value })}>
// v0.15a:             <option value="auto">Detect automatically</option>
// v0.15a:             <option value="en">English</option>
// v0.15a:             <option value="hi">Hindi</option>
// v0.15a:             <option value="hinglish">Hinglish (Hindi and English, in Roman letters)</option>
// v0.15a:             <option value="translate">Any language, written in English</option>
// v0.15a:           </select></label>
// v0.15a:         <label className="check"><input type="checkbox" checked={s.autoTranscribe} onChange={(e) => up({ autoTranscribe: e.target.checked })} /> Auto-transcribe voice notes</label>
// v0.15a:         <label className="check"><input type="checkbox" checked={s.autoSummary} onChange={(e) => up({ autoSummary: e.target.checked })} /> Auto-generate summary</label>
// v0.15a:         <label className="check"><input type="checkbox" checked={s.autoFillFromNotes !== false} onChange={(e) => up({ autoFillFromNotes: e.target.checked })} /> Fill empty fields from notes and voice</label>
// v0.15a:         <label className="field"><span>Model profile</span>
// v0.15a:           <select value={s.modelProfile} onChange={(e) => up({ modelProfile: e.target.value as Settings['modelProfile'] })}>
// v0.15a:             <option value="lite">Lite (fastest, smallest downloads)</option><option value="standard">Standard (better accuracy)</option><option value="max">Max (best accuracy, large downloads)</option>
// v0.15a:           </select></label>
// v0.15a:         <h3 id="models" className="gh">AI models (download once, then offline)</h3>
// v0.15a:         <ModelsPanel />
// v0.15a:       </>)}
// v0.15a: 
// v0.15a:       {S('form', 'edit', 'Lead form', 'Required fields, dropdown values and custom fields', 'required fields dropdown picklist custom field quality status source rules lead source', <>
// v0.15a:         <h3 className="gh">Required fields</h3>
// v0.15a:         <div className="chips">
// v0.15a:           {REQ_OPTIONS.map((k) => (
// v0.15a:             <button key={k} className={'chip ' + (s.requiredFields.includes(k) ? 'on' : '')}
// v0.15a:               onClick={() => up({ requiredFields: s.requiredFields.includes(k) ? s.requiredFields.filter((x) => x !== k) : [...s.requiredFields, k] })}>
// v0.15a:               {FIELD_LABELS[k] ?? k}
// v0.15a:             </button>
// v0.15a:           ))}
// v0.15a:         </div>
// v0.15a:         <h3 className="gh">Dropdown values</h3>
// v0.15a:         {picklists.map((p) => (
// v0.15a:           <label key={p.key} className="field"><span>{FIELD_LABELS[p.key] ?? p.key} <small>· comma separated</small></span>
// v0.15a:             <input key={p.values.join('|')} defaultValue={p.values.join(', ')} onBlur={(e) => db.picklists.put(editPicklist(p, e.target.value.split(',').map((v) => v.trim()).filter(Boolean)))} /></label>
// v0.15a:         ))}
// v0.15a:         {/* v0.15: Lead Source decides Quality and Lead Status (Card Scanner rule table) */}
// v0.15a:         <h3 className="gh">Lead Source rules</h3>
// v0.15a:         <SourceRulesEditor rules={s.sourceRules ?? []} />
// v0.15a:         <h3 className="gh">Custom fields</h3>
// v0.15a:         <div className="list">
// v0.15a:           {defs.map((d) => (
// v0.15a:             <div key={d.key} className="colrow">
// v0.15a:               <span><b>{d.label}</b> <small className="muted">{d.type}{d.options?.length ? ': ' + d.options.join(', ') : ''}</small></span>
// v0.15a:               <label className="check small"><input type="checkbox" checked={!!d.required} onChange={(e) => db.fieldDefs.put({ ...d, required: e.target.checked })} /> Required</label>
// v0.15a:               <button className="btn sm" onClick={() => { if (confirm(`Remove field "${d.label}"? Values already saved stay in each lead.`)) db.fieldDefs.put(removeField(d)); }}>✕</button>
// v0.15a:             </div>
// v0.15a:           ))}
// v0.15a:         </div>
// v0.15a:         <div className="panel">
// v0.15a:           <label className="field"><span>Field name</span><input value={nf.label} onChange={(e) => setNf({ ...nf, label: e.target.value })} placeholder="e.g. Budget" /></label>
// v0.15a:           <label className="field"><span>Type</span><select value={nf.type} onChange={(e) => setNf({ ...nf, type: e.target.value as CustomFieldType })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
// v0.15a:           {['picklist', 'multiselect'].includes(nf.type) && <label className="field"><span>Options <small>· comma separated</small></span><input value={opts} onChange={(e) => setOpts(e.target.value)} /></label>}
// v0.15a:           <label className="field"><span>Detection keywords <small>· words that point to this field in notes and voice</small></span><input value={hints} onChange={(e) => setHints(e.target.value)} placeholder="budget, lakh, crore" /></label>
// v0.15a:           <label className="check"><input type="checkbox" checked={!!nf.required} onChange={(e) => setNf({ ...nf, required: e.target.checked })} /> Required</label>
// v0.15a:           <button className="btn primary" onClick={addField}>Add field</button>
// v0.15a:         </div>
// v0.15a:       </>)}
// v0.15a: 
// v0.15a:       {S('ids', 'qr', 'Lead IDs and file names', 'ID prefix, device code and card photo names', 'lead id prefix device code file name pattern', <>
// v0.15a:         {txt('leadIdPrefix', 'Lead ID prefix')}
// v0.15a:         {txt('deviceCode', 'Device code', '4 characters, unique per phone')}
// v0.15a:         <p className="muted small mono">Next ID looks like {formatLeadId(s.leadIdPrefix, yymmdd(), s.deviceCode, (s.seqDate === yymmdd() ? s.seq : 0) + 1)}</p>
// v0.15a:         {txt('fileNamePattern', 'Card file name pattern', 'tokens {leadId} {company} {name} {n} {side} {event} {date}')}
// v0.15a:         <p className="muted small mono">{cardFileName(s.fileNamePattern, { leadId: formatLeadId(s.leadIdPrefix, yymmdd(), s.deviceCode, 1), company: 'Acme Corp', name: 'Ravi Kumar', n: 1, side: 'F', event: s.currentEvent })}</p>
// v0.15a:       </>)}
// v0.15a: 
// v0.15a:       {S('org', 'team', 'Organisation and event', 'Company, current event, this phone and its country', 'organisation company event device phone country name', <>
// v0.15a:         {txt('orgName', 'Organisation name', 'used in export file names')}
// v0.15a:         {txt('currentEvent', 'Current event', 'auto-added to new leads')}
// v0.15a:         {txt('deviceName', 'Device name')}
// v0.15a:         {txt('defaultCountry', 'Default phone country', 'ISO code, e.g. IN, US, AE')}
// v0.15a:         <button className="btn wide" onClick={() => go('profile')}><Icon name="pen" size={18} /> Your name and email: Profile</button>
// v0.15a:       </>)}
// v0.15a: 
// v0.15a:       {S('notify', 'bolt', 'Notifications', 'Backup, scans, teammates and follow-ups', 'notification alert reminder backup scans team follow', <NotifySettings />)}
// v0.15a: 
// v0.15a:       {S('data', 'check', 'Backup and data', 'Backup, restore, reset and what BCS has learned', 'backup restore reset clear data learned delete', <>
// v0.15a:         <button className="btn wide" onClick={() => go('backup')}><Icon name="check" size={18} /> Backup and safety: back up, restore, reminders</button>
// v0.15a:         <ResetPanel />
// v0.15a:         <LearnSettings />
// v0.15a:       </>)}
// v0.15a: 
// v0.15a:       {/* v0.14 layout, one long page (kept for reference): Look · After each scan · Notifications · What BCS has learned ·
// v0.15a:           Backup · Organisation & device (with "Your name") · Lead IDs & file names · Duplicates · Required fields ·
// v0.15a:           Dropdown values · Custom fields · AI models · AI features (auto-transcribe, summary, fill, smart scan,
// v0.15a:           voice language, model profile) */}
// v0.15a:       <p className="muted small center">App version {APP_VERSION} · all data stays on this device.</p>
// v0.15a:     </div>
// v0.15a:   );
// v0.15a: }

/** v0.14: which events notify, and the permission. */
function NotifySettings() {
  const p = useNotifyPrefs();
  const [perm, setPerm] = useState(notifyPermission());
  const row = (k: keyof NotifyPrefs, label: string) => <label className="check"><input type="checkbox" checked={p[k]} onChange={(e) => setNotifyPrefs({ [k]: e.target.checked })} /> {label}</label>;
  return (
    <>
      {/* v0.14: <h2>Notifications</h2> (v0.15: the card title says it) */}
      {perm === 'granted' ? <p className="small muted">Allowed. They show while BCS is open or running in the background; when they are off or blocked, a message shows inside the app instead.</p>
        : perm === 'unsupported' ? <p className="small muted">This browser has no notifications{/iPhone|iPad/.test(navigator.userAgent) ? ' until BCS is added to the home screen' : ''}. Messages show inside the app instead.</p>
        : perm === 'denied' ? <p className="small muted">Blocked in the browser. Allow them in the site settings; until then messages show inside the app.</p>
        : <button className="btn wide" onClick={async () => setPerm(await askNotifyPermission())}>Allow notifications</button>}
      {row('backup', 'Backup due, or storage nearly full')}
      {row('scans', 'Scans finished reading in the background')}
      {row('team', 'Changes arrived from a teammate')}
      {row('followup', 'Follow-ups due today, found in your notes')}
      <button className="link small" onClick={() => void notify('backup', 'Test notification', 'Notifications from BCS work on this device.', { tag: 'test', force: true })}>Send a test</button>
    </>
  );
}

/** v0.14: personalisation kept on this phone, with a reset. */
function LearnSettings() {
  const L = useLearned();
  const st = learnStats(L);
  return (
    <>
      {/* v0.14: <h2>What BCS has learned</h2> */}
      <h3 className="gh">What BCS has learned</h3>
      <p className="small muted">BCS adapts to how you work, on this phone only. It is not sent anywhere or shared with teammates.</p>
      <ul className="learn-stats">
        <li><b>{st.fixes}</b> card readings you corrected, fixed for you next time{st.used.fixes ? ` (used ${st.used.fixes}×)` : ''}</li>
        <li><b>{st.values}</b> companies, titles, events and choices, suggested as you type</li>
        <li><b>{st.phrases}</b> phrases you write often, offered as one-tap chips under notes</li>
        <li><b>{st.words}</b> words you corrected in transcripts{st.used.words ? ` (used ${st.used.words}×)` : ''}</li>
      </ul>
      <button className="btn wide" onClick={() => { if (confirm('Forget everything BCS has learned on this phone? Your leads are not touched.')) void resetLearning(); }}>Reset what BCS has learned</button>
    </>
  );
}

// ---- v0.14 SettingsScreen layout, one long page, replaced in v0.15 by the folding cards above (kept for reference) ----
// v0.14:   return (
// v0.14:     <div className="screen form">
// v0.14:       {/* v0.10: <button className="link" onClick={() => go('more')}>â€¹ More</button> */}
// v0.14:       <button className="link back" onClick={() => go('more')}>â€¹ Menu</button>
// v0.14:       <h1>Settings</h1>
// v0.14: 
// v0.14:       {/* v0.10: look of the app, kept on this phone */}
// v0.14:       <h2>Look</h2>
// v0.14:       <div className="seg look-seg" role="group" aria-label="Theme">
// v0.14:         {/* v0.10: {([['system', 'Phone setting'], ['dark', 'Dark'], ['light', 'Light']] as [ThemePref, string][]).map(([k, l]) => ( */}
// v0.14:         {/* v0.11: the theme list comes from THEMES, so new themes show here by themselves */}
// v0.14:         {([['system', 'Phone setting'], ...THEMES.map((t) => [t.id, t.label])] as [ThemePref, string][]).map(([k, l]) => (
// v0.14:           <button key={k} className={look.theme === k ? 'on' : ''} onClick={() => setLook({ theme: k })}>{l}</button>
// v0.14:         ))}
// v0.14:       </div>
// v0.14:       {/* v0.13: the same picker as the top bar, with a preview of each theme */}
// v0.14:       <button className="btn wide" onClick={openThemePicker}>Open the theme picker (with previews)</button>
// v0.14:       <label className="check"><input type="checkbox" checked={look.buddy} onChange={(e) => setLook({ buddy: e.target.checked })} /> Show Bit, the buddy bot (greetings, scan updates, missing-detail nudges and tips)</label>
// v0.14:       {/* v0.11: Bit's voice and the fun touches */}
// v0.14:       <label className="check"><input type="checkbox" checked={look.voice} disabled={!look.buddy} onChange={(e) => setLook({ voice: e.target.checked })} /> Let Bit speak out loud (uses the phone's own offline voice)</label>
// v0.14:       <label className="check"><input type="checkbox" checked={look.fun} onChange={(e) => setLook({ fun: e.target.checked })} /> Quotes, emoji and flower touches (thought for the day, Bit's moods)</label>
// v0.14:       {/* v0.15: tap feedback */}
// v0.14:       <label className="check"><input type="checkbox" checked={soundOn()} onChange={(e) => { setLook({ sound: e.target.checked }); if (e.target.checked) tick(); }} /> Soft sound on taps (on by default in Neon Grid)</label>
// v0.14:       <label className="check"><input type="checkbox" checked={vibrateOn()} onChange={(e) => { setLook({ vibrate: e.target.checked }); if (e.target.checked) buzz(20); }} /> Short vibration on taps (Android; iPhone does not allow it for web apps)</label>
// v0.14: 
// v0.14:       {/* v0.13 */}
// v0.14:       <h2>After each scan</h2>
// v0.14:       <label className="check"><input type="checkbox" checked={s?.askAfterScan !== false} onChange={(e) => void db.settings.update('settings', { askAfterScan: e.target.checked })} /> Ask for a note, voice note, lead quality and opportunity type right after each scan (saved as you go)</label>
// v0.14: 
// v0.14:       {/* v0.14 */}
// v0.14:       <NotifySettings />
// v0.14:       <LearnSettings />
// v0.14:       <h2>Backup</h2>
// v0.14:       <button className="btn wide" onClick={() => go('backup')}>Backup and safety: back up, restore, reminders</button>
// v0.14: 
// v0.14:       <h2>Organisation &amp; device</h2>
// v0.14:       {txt('orgName', 'Organisation name', 'used in export file names')}
// v0.14:       {txt('userName', 'Your name', 'shown on edits')}
// v0.14:       {txt('deviceName', 'Device name')}
// v0.14:       {txt('currentEvent', 'Current event', 'auto-added to new leads')}
// v0.14:       {txt('defaultCountry', 'Default phone country', 'ISO code, e.g. IN, US, AE')}
// v0.14: 
// v0.14:       <h2>Lead IDs &amp; file names</h2>
// v0.14:       {txt('leadIdPrefix', 'Lead ID prefix')}
// v0.14:       {txt('deviceCode', 'Device code', '4 characters, unique per phone')}
// v0.14:       <p className="muted small mono">Next ID looks like {formatLeadId(s.leadIdPrefix, yymmdd(), s.deviceCode, (s.seqDate === yymmdd() ? s.seq : 0) + 1)}</p>
// v0.14:       {txt('fileNamePattern', 'Card file name pattern', 'tokens {leadId} {company} {name} {n} {side} {event} {date}')}
// v0.14:       <p className="muted small mono">{cardFileName(s.fileNamePattern, { leadId: formatLeadId(s.leadIdPrefix, yymmdd(), s.deviceCode, 1), company: 'Acme Corp', name: 'Ravi Kumar', n: 1, side: 'F', event: s.currentEvent })}</p>
// v0.14: 
// v0.14:       <h2>Duplicates</h2>
// v0.14:       <label className="field"><span>When an exact duplicate is found</span>
// v0.14:         <select value={s.duplicateMode} onChange={(e) => up({ duplicateMode: e.target.value as Settings['duplicateMode'] })}>
// v0.14:           <option value="block">Block (open or merge only)</option>
// v0.14:           <option value="warn">Warn (allow saving separately)</option>
// v0.14:           <option value="auto-merge">Warn now; auto-merge comes with sync (phase 6)</option>
// v0.14:         </select></label>
// v0.14: 
// v0.14:       <h2>Required fields</h2>
// v0.14:       <div className="chips">
// v0.14:         {REQ_OPTIONS.map((k) => (
// v0.14:           <button key={k} className={'chip ' + (s.requiredFields.includes(k) ? 'on' : '')}
// v0.14:             onClick={() => up({ requiredFields: s.requiredFields.includes(k) ? s.requiredFields.filter((x) => x !== k) : [...s.requiredFields, k] })}>
// v0.14:             {FIELD_LABELS[k] ?? k}
// v0.14:           </button>
// v0.14:         ))}
// v0.14:       </div>
// v0.14: 
// v0.14:       <h2>Dropdown values</h2>
// v0.14:       {picklists.map((p) => (
// v0.14:         <label key={p.key} className="field"><span>{FIELD_LABELS[p.key] ?? p.key} <small>Â· comma separated</small></span>
// v0.14:           {/* v0.14: <input defaultValue={p.values.join(', ')} onBlur={(e) => db.picklists.put({ key: p.key, values: e.target.value.split(',').map((v) => v.trim()).filter(Boolean) })} /></label> */}
// v0.14:           {/* v0.15: notes which values were removed, so linked phones remove them too */}
// v0.14:           <input key={p.values.join('|')} defaultValue={p.values.join(', ')} onBlur={(e) => db.picklists.put(editPicklist(p, e.target.value.split(',').map((v) => v.trim()).filter(Boolean)))} /></label>
// v0.14:       ))}
// v0.14: 
// v0.14:       <h2>Custom fields</h2>
// v0.14:       <div className="list">
// v0.14:         {defs.map((d) => (
// v0.14:           <div key={d.key} className="colrow">
// v0.14:             <span><b>{d.label}</b> <small className="muted">{d.type}{d.options?.length ? ': ' + d.options.join(', ') : ''}</small></span>
// v0.14:             <label className="check small"><input type="checkbox" checked={!!d.required} onChange={(e) => db.fieldDefs.put({ ...d, required: e.target.checked })} /> Required</label>
// v0.14:             <button className="btn sm" onClick={() => { if (confirm(`Remove field "${d.label}"? Values already saved stay in each lead.`)) db.fieldDefs.put(removeField(d)); }}>âœ•</button>{/* v0.14: db.fieldDefs.delete(d.key) */}
// v0.14:           </div>
// v0.14:         ))}
// v0.14:       </div>
// v0.14:       <div className="panel">
// v0.14:         <label className="field"><span>Field name</span><input value={nf.label} onChange={(e) => setNf({ ...nf, label: e.target.value })} placeholder="e.g. Budget" /></label>
// v0.14:         <label className="field"><span>Type</span><select value={nf.type} onChange={(e) => setNf({ ...nf, type: e.target.value as CustomFieldType })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
// v0.14:         {['picklist', 'multiselect'].includes(nf.type) && <label className="field"><span>Options <small>Â· comma separated</small></span><input value={opts} onChange={(e) => setOpts(e.target.value)} /></label>}
// v0.14:         {/* v0.4: <label className="field"><span>Detection keywords <small>Â· used later to auto-fill from notes and voice</small></span> */}
// v0.14:         <label className="field"><span>Detection keywords <small>Â· words that point to this field in notes and voice</small></span><input value={hints} onChange={(e) => setHints(e.target.value)} placeholder="budget, lakh, crore" /></label>
// v0.14:         <label className="check"><input type="checkbox" checked={!!nf.required} onChange={(e) => setNf({ ...nf, required: e.target.checked })} /> Required</label>
// v0.14:         <button className="btn primary" onClick={addField}>Add field</button>
// v0.14:       </div>
// v0.14: 
// v0.14:       <h2 id="models">AI models (download once, then offline)</h2>
// v0.14:       <ModelsPanel />
// v0.14: 
// v0.14:       {/* v0.1: <h2>AI features (later phases)</h2> */}
// v0.14:       <h2>AI features</h2>
// v0.14:       <label className="check"><input type="checkbox" checked={s.autoTranscribe} onChange={(e) => up({ autoTranscribe: e.target.checked })} /> Auto-transcribe voice notes</label>
// v0.14:       <label className="check"><input type="checkbox" checked={s.autoSummary} onChange={(e) => up({ autoSummary: e.target.checked })} /> Auto-generate summary</label>
// v0.14:       <label className="check"><input type="checkbox" checked={s.autoFillFromNotes !== false} onChange={(e) => up({ autoFillFromNotes: e.target.checked })} /> Fill empty fields from notes and voice</label>
// v0.14:       <label className="field"><span>Smart scan <small>Â· needs the optional smart scan model</small></span>
// v0.14:         <select value={s.smartScan ?? 'auto'} onChange={(e) => up({ smartScan: e.target.value as NonNullable<Settings['smartScan']> })}>
// v0.14:           <option value="auto">When the card reader is unsure (handwriting, glare)</option>
// v0.14:           <option value="always">For every card (slower)</option>
// v0.14:           <option value="off">Off</option>
// v0.14:         </select></label>
// v0.14:       <label className="field"><span>Voice note language</span>
// v0.14:         <select value={s.voiceLanguage ?? 'auto'} onChange={(e) => up({ voiceLanguage: e.target.value })}>
// v0.14:           <option value="auto">Detect automatically</option>
// v0.14:           <option value="en">English</option>
// v0.14:           <option value="hi">Hindi</option>
// v0.14:           {/* v0.15 */}
// v0.14:           <option value="hinglish">Hinglish (Hindi and English, in Roman letters)</option>
// v0.14:           <option value="translate">Any language, written in English</option>
// v0.14:         </select></label>
// v0.14:       <label className="field"><span>Model profile</span>
// v0.14:         <select value={s.modelProfile} onChange={(e) => up({ modelProfile: e.target.value as Settings['modelProfile'] })}>
// v0.14:           {/* v0.3: <option value="lite">Lite (~120 MB)</option><option value="standard">Standard (~450 MB)</option><option value="max">Max (~1â€“1.5 GB)</option> */}
// v0.14:           <option value="lite">Lite (fastest, smallest downloads)</option><option value="standard">Standard (better accuracy)</option><option value="max">Max (best accuracy, large downloads)</option>
// v0.14:         </select></label>
// v0.14:       {/* v0.1: <p className="muted small">App version 0.1 Â· all data stays on this device.</p> */}
// v0.14:       <p className="muted small">App version {APP_VERSION} Â· all data stays on this device.</p>
// v0.14:     </div>
// v0.14:   );
// v0.14: }
