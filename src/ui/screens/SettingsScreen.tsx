// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.1: import { useState } from 'react';
import { useEffect, useState } from 'react';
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
import { useLook, setLook, THEMES, type ThemePref } from '../look';
import { openThemePicker } from '../components/ThemePicker';
// v0.14: notifications and what BCS has learned
import { useNotifyPrefs, setNotifyPrefs, notifyPermission, askNotifyPermission, notify, type NotifyPrefs } from '../../services/notify';
import { useLearned, learnStats, resetLearning } from '../../services/learn';
import { editPicklist, removeField, fieldLive } from '../../sync/lists';
import { soundOn, vibrateOn, tick, buzz } from '../feedback';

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
  // v0.2: #/settings/models jumps to the AI models section
  useEffect(() => { if (s && location.hash.endsWith('/models')) document.getElementById('models')?.scrollIntoView(); }, [!!s]);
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

  return (
    <div className="screen form">
      {/* v0.10: <button className="link" onClick={() => go('more')}>‹ More</button> */}
      <button className="link back" onClick={() => go('more')}>‹ Menu</button>
      <h1>Settings</h1>

      {/* v0.10: look of the app, kept on this phone */}
      <h2>Look</h2>
      <div className="seg look-seg" role="group" aria-label="Theme">
        {/* v0.10: {([['system', 'Phone setting'], ['dark', 'Dark'], ['light', 'Light']] as [ThemePref, string][]).map(([k, l]) => ( */}
        {/* v0.11: the theme list comes from THEMES, so new themes show here by themselves */}
        {([['system', 'Phone setting'], ...THEMES.map((t) => [t.id, t.label])] as [ThemePref, string][]).map(([k, l]) => (
          <button key={k} className={look.theme === k ? 'on' : ''} onClick={() => setLook({ theme: k })}>{l}</button>
        ))}
      </div>
      {/* v0.13: the same picker as the top bar, with a preview of each theme */}
      <button className="btn wide" onClick={openThemePicker}>Open the theme picker (with previews)</button>
      <label className="check"><input type="checkbox" checked={look.buddy} onChange={(e) => setLook({ buddy: e.target.checked })} /> Show Bit, the buddy bot (greetings, scan updates, missing-detail nudges and tips)</label>
      {/* v0.11: Bit's voice and the fun touches */}
      <label className="check"><input type="checkbox" checked={look.voice} disabled={!look.buddy} onChange={(e) => setLook({ voice: e.target.checked })} /> Let Bit speak out loud (uses the phone's own offline voice)</label>
      <label className="check"><input type="checkbox" checked={look.fun} onChange={(e) => setLook({ fun: e.target.checked })} /> Quotes, emoji and flower touches (thought for the day, Bit's moods)</label>
      {/* v0.15: tap feedback */}
      <label className="check"><input type="checkbox" checked={soundOn()} onChange={(e) => { setLook({ sound: e.target.checked }); if (e.target.checked) tick(); }} /> Soft sound on taps (on by default in Neon Grid)</label>
      <label className="check"><input type="checkbox" checked={vibrateOn()} onChange={(e) => { setLook({ vibrate: e.target.checked }); if (e.target.checked) buzz(20); }} /> Short vibration on taps (Android; iPhone does not allow it for web apps)</label>

      {/* v0.13 */}
      <h2>After each scan</h2>
      <label className="check"><input type="checkbox" checked={s?.askAfterScan !== false} onChange={(e) => void db.settings.update('settings', { askAfterScan: e.target.checked })} /> Ask for a note, voice note, lead quality and opportunity type right after each scan (saved as you go)</label>

      {/* v0.14 */}
      <NotifySettings />
      <LearnSettings />
      <h2>Backup</h2>
      <button className="btn wide" onClick={() => go('backup')}>Backup and safety: back up, restore, reminders</button>

      <h2>Organisation &amp; device</h2>
      {txt('orgName', 'Organisation name', 'used in export file names')}
      {txt('userName', 'Your name', 'shown on edits')}
      {txt('deviceName', 'Device name')}
      {txt('currentEvent', 'Current event', 'auto-added to new leads')}
      {txt('defaultCountry', 'Default phone country', 'ISO code, e.g. IN, US, AE')}

      <h2>Lead IDs &amp; file names</h2>
      {txt('leadIdPrefix', 'Lead ID prefix')}
      {txt('deviceCode', 'Device code', '4 characters, unique per phone')}
      <p className="muted small mono">Next ID looks like {formatLeadId(s.leadIdPrefix, yymmdd(), s.deviceCode, (s.seqDate === yymmdd() ? s.seq : 0) + 1)}</p>
      {txt('fileNamePattern', 'Card file name pattern', 'tokens {leadId} {company} {name} {n} {side} {event} {date}')}
      <p className="muted small mono">{cardFileName(s.fileNamePattern, { leadId: formatLeadId(s.leadIdPrefix, yymmdd(), s.deviceCode, 1), company: 'Acme Corp', name: 'Ravi Kumar', n: 1, side: 'F', event: s.currentEvent })}</p>

      <h2>Duplicates</h2>
      <label className="field"><span>When an exact duplicate is found</span>
        <select value={s.duplicateMode} onChange={(e) => up({ duplicateMode: e.target.value as Settings['duplicateMode'] })}>
          <option value="block">Block (open or merge only)</option>
          <option value="warn">Warn (allow saving separately)</option>
          <option value="auto-merge">Warn now; auto-merge comes with sync (phase 6)</option>
        </select></label>

      <h2>Required fields</h2>
      <div className="chips">
        {REQ_OPTIONS.map((k) => (
          <button key={k} className={'chip ' + (s.requiredFields.includes(k) ? 'on' : '')}
            onClick={() => up({ requiredFields: s.requiredFields.includes(k) ? s.requiredFields.filter((x) => x !== k) : [...s.requiredFields, k] })}>
            {FIELD_LABELS[k] ?? k}
          </button>
        ))}
      </div>

      <h2>Dropdown values</h2>
      {picklists.map((p) => (
        <label key={p.key} className="field"><span>{FIELD_LABELS[p.key] ?? p.key} <small>· comma separated</small></span>
          {/* v0.14: <input defaultValue={p.values.join(', ')} onBlur={(e) => db.picklists.put({ key: p.key, values: e.target.value.split(',').map((v) => v.trim()).filter(Boolean) })} /></label> */}
          {/* v0.15: notes which values were removed, so linked phones remove them too */}
          <input key={p.values.join('|')} defaultValue={p.values.join(', ')} onBlur={(e) => db.picklists.put(editPicklist(p, e.target.value.split(',').map((v) => v.trim()).filter(Boolean)))} /></label>
      ))}

      <h2>Custom fields</h2>
      <div className="list">
        {defs.map((d) => (
          <div key={d.key} className="colrow">
            <span><b>{d.label}</b> <small className="muted">{d.type}{d.options?.length ? ': ' + d.options.join(', ') : ''}</small></span>
            <label className="check small"><input type="checkbox" checked={!!d.required} onChange={(e) => db.fieldDefs.put({ ...d, required: e.target.checked })} /> Required</label>
            <button className="btn sm" onClick={() => { if (confirm(`Remove field "${d.label}"? Values already saved stay in each lead.`)) db.fieldDefs.put(removeField(d)); }}>✕</button>{/* v0.14: db.fieldDefs.delete(d.key) */}
          </div>
        ))}
      </div>
      <div className="panel">
        <label className="field"><span>Field name</span><input value={nf.label} onChange={(e) => setNf({ ...nf, label: e.target.value })} placeholder="e.g. Budget" /></label>
        <label className="field"><span>Type</span><select value={nf.type} onChange={(e) => setNf({ ...nf, type: e.target.value as CustomFieldType })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        {['picklist', 'multiselect'].includes(nf.type) && <label className="field"><span>Options <small>· comma separated</small></span><input value={opts} onChange={(e) => setOpts(e.target.value)} /></label>}
        {/* v0.4: <label className="field"><span>Detection keywords <small>· used later to auto-fill from notes and voice</small></span> */}
        <label className="field"><span>Detection keywords <small>· words that point to this field in notes and voice</small></span><input value={hints} onChange={(e) => setHints(e.target.value)} placeholder="budget, lakh, crore" /></label>
        <label className="check"><input type="checkbox" checked={!!nf.required} onChange={(e) => setNf({ ...nf, required: e.target.checked })} /> Required</label>
        <button className="btn primary" onClick={addField}>Add field</button>
      </div>

      <h2 id="models">AI models (download once, then offline)</h2>
      <ModelsPanel />

      {/* v0.1: <h2>AI features (later phases)</h2> */}
      <h2>AI features</h2>
      <label className="check"><input type="checkbox" checked={s.autoTranscribe} onChange={(e) => up({ autoTranscribe: e.target.checked })} /> Auto-transcribe voice notes</label>
      <label className="check"><input type="checkbox" checked={s.autoSummary} onChange={(e) => up({ autoSummary: e.target.checked })} /> Auto-generate summary</label>
      <label className="check"><input type="checkbox" checked={s.autoFillFromNotes !== false} onChange={(e) => up({ autoFillFromNotes: e.target.checked })} /> Fill empty fields from notes and voice</label>
      <label className="field"><span>Smart scan <small>· needs the optional smart scan model</small></span>
        <select value={s.smartScan ?? 'auto'} onChange={(e) => up({ smartScan: e.target.value as NonNullable<Settings['smartScan']> })}>
          <option value="auto">When the card reader is unsure (handwriting, glare)</option>
          <option value="always">For every card (slower)</option>
          <option value="off">Off</option>
        </select></label>
      <label className="field"><span>Voice note language</span>
        <select value={s.voiceLanguage ?? 'auto'} onChange={(e) => up({ voiceLanguage: e.target.value })}>
          <option value="auto">Detect automatically</option>
          <option value="en">English</option>
          <option value="hi">Hindi</option>
          {/* v0.15 */}
          <option value="hinglish">Hinglish (Hindi and English, in Roman letters)</option>
          <option value="translate">Any language, written in English</option>
        </select></label>
      <label className="field"><span>Model profile</span>
        <select value={s.modelProfile} onChange={(e) => up({ modelProfile: e.target.value as Settings['modelProfile'] })}>
          {/* v0.3: <option value="lite">Lite (~120 MB)</option><option value="standard">Standard (~450 MB)</option><option value="max">Max (~1–1.5 GB)</option> */}
          <option value="lite">Lite (fastest, smallest downloads)</option><option value="standard">Standard (better accuracy)</option><option value="max">Max (best accuracy, large downloads)</option>
        </select></label>
      {/* v0.1: <p className="muted small">App version 0.1 · all data stays on this device.</p> */}
      <p className="muted small">App version {APP_VERSION} · all data stays on this device.</p>
    </div>
  );
}

/** v0.14: which events notify, and the permission. */
function NotifySettings() {
  const p = useNotifyPrefs();
  const [perm, setPerm] = useState(notifyPermission());
  const row = (k: keyof NotifyPrefs, label: string) => <label className="check"><input type="checkbox" checked={p[k]} onChange={(e) => setNotifyPrefs({ [k]: e.target.checked })} /> {label}</label>;
  return (
    <>
      <h2>Notifications</h2>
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
      <h2>What BCS has learned</h2>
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
