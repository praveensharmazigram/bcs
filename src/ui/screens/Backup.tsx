// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14 Backup and safety: how safe the data is, backing up (folder, share, download, optional password),
 * restoring, the reminder schedule and a history of backups.
 */
import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { go } from '../router';
import { InstallCard, openSafetySheet } from '../components/Safety';
import { useSafety, makeBackup, restoreBackup, getBackupPrefs, setBackupPrefs, getBackupLog, chooseFolder, forgetFolder, folderSupported, askKeepData, isLocked, type BackupLog, type BackupPrefs } from '../../services/backup';
import { toast } from '../toast';
import ResetPanel from '../components/ResetPanel';
import { useLiveQuery } from 'dexie-react-hooks'; // v0.28
import { db } from '../../db/schema'; // v0.28
// v0.36: import { cleanWorkdriveLink, workdriveFolder, workdriveFile } from '../../services/workdrive'; // v0.28
import { cleanWorkdriveLink, workdriveFolder, workdriveFile, workdriveLinkOf, DEFAULT_WORKDRIVE_LINK } from '../../services/workdrive'; // v0.37

const mb = (n: number) => (n / 1048576 < 1 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
const when = (t: number) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Backup() {
  const [k, setK] = useState(0);
  const refresh = () => setK((x) => x + 1);
  const s = useSafety(k);
  const [prefs, setPrefs] = useState<BackupPrefs | null>(null);
  const [log, setLog] = useState<BackupLog[]>([]);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState('');
  const [restorePw, setRestorePw] = useState<{ file: File } | null>(null);
  const [rpw, setRpw] = useState('');
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void getBackupPrefs().then(setPrefs); void getBackupLog().then((l) => setLog([...l].reverse())); }, [k]);

  // v0.27: async function backup(how: 'folder' | 'share' | 'download') {
  async function backup(how: 'folder' | 'share' | 'download', nameAs?: (ext: string) => string) { // v0.28: nameAs for WorkDrive
    if (prefs?.usePassword && pw.length < 6) { toast({ tone: 'warn', text: 'Use a password of at least 6 characters, or turn the password off.' }); return; }
    setBusy('Making the backup…');
    const id = toast({ id: 'backup', text: 'Backing up…', progress: 0 });
    try {
      // v0.27: const r = await makeBackup(how, prefs?.usePassword ? pw : undefined, (p) => toast({ id, text: 'Backing up…', progress: p }));
      const r = await makeBackup(how, prefs?.usePassword ? pw : undefined, (p) => toast({ id, text: 'Backing up…', progress: p }), nameAs);
      if (r) toast({ id, tone: 'ok', text: `Backup saved: ${r.leads} leads, ${mb(r.size)}${r.where === 'folder' ? ' in your backup folder' : r.where === 'share' ? '' : ' to Downloads'}.` });
      else toast({ id, tone: 'warn', text: 'Backup not saved.' });
    } catch (e) { toast({ id, tone: 'warn', text: 'Backup failed: ' + (e as Error).message }); }
    setBusy(''); refresh();
  }
  async function restore(f: File, password?: string) {
    if (!password && (await isLocked(f))) { setRestorePw({ file: f }); return; }
    setBusy('Restoring…');
    const id = toast({ id: 'restore', text: 'Restoring…', progress: 0 });
    try {
      const r = await restoreBackup(f, password, (p) => toast({ id, text: 'Restoring…', progress: p }));
      const c = r.changed;
      toast({ id, tone: 'ok', ms: 8000, text: `Restored: ${c.leads ?? 0} leads, ${c.cards ?? 0} cards, ${c.notes ?? 0} notes, ${c.voice ?? 0} voice notes, ${c.drafts ?? 0} scans. Nothing on this phone was removed.` });
      setRestorePw(null); setRpw('');
    } catch (e) { toast({ id, tone: 'warn', text: (e as Error).message }); }
    setBusy(''); refresh();
  }
  const setP = async (p: Partial<BackupPrefs>) => { await setBackupPrefs(p); setPrefs(await getBackupPrefs()); };

  const used = s && s.quota ? Math.min(100, Math.round((s.usage / s.quota) * 100)) : 0;
  return (
    <div className="screen">
      <p className="path">bcs://backup</p>
      <h1>Backup and safety</h1>

      <section className="panel">
        <h2>How safe is your data</h2>
        {s?.risks.length ? (
          <ul className="risk-list">{s.risks.map((r) => <li key={r.id}><span aria-hidden="true">⚠</span> {r.text}</li>)}</ul>
        ) : <p className="ok-line"><Icon name="check" size={16} /> All good. Your latest work is in a backup.</p>}
        <dl className="kv-grid">
          <dt>Last backup</dt><dd>{s?.lastAt ? when(s.lastAt) : 'never'}</dd>
          <dt>Not yet backed up</dt><dd>{s ? `${s.unsaved} change${s.unsaved === 1 ? '' : 's'}` : '…'}</dd>
          <dt>Keep my data</dt><dd>{s?.persisted ? 'on' : s?.persisted === false ? <button className="link" onClick={async () => { const ok = await askKeepData(); /* v0.14: toast({ tone: ok ? 'ok' : 'warn', text: ok ? 'The browser will keep BCS data.' : 'Not granted yet. Install BCS and use it often; the browser decides.' }); */ toast({ tone: ok ? 'ok' : 'info', text: ok ? 'The browser will keep BCS data.' : 'The browser decides this by itself. It turns on once BCS is installed or notifications are allowed.' }); refresh(); }}>off · ask again</button> : 'not offered here'}</dd>
          <dt>Storage used</dt><dd>{s?.quota ? `${mb(s.usage)} of ${mb(s.quota)}` : '…'}</dd>
        </dl>
        {s?.quota ? <div className="meter" role="meter" aria-valuenow={used} aria-valuemin={0} aria-valuemax={100} aria-label="Storage used"><span style={{ width: used + '%' }} className={used > 80 ? 'hi' : ''} /></div> : null}
        <button className="link small" onClick={openSafetySheet}>Permissions: keep data, notifications, backup folder ›</button>
      </section>

      <section className="panel">
        <h2>Back up now</h2>
        <p className="small muted">A backup is one file with every lead, card photo, note, voice note and scan waiting in Review. Keep it outside the browser: Files, Google Drive, a computer or a pen drive.</p>
        <label className="check"><input type="checkbox" checked={!!prefs?.usePassword} onChange={(e) => void setP({ usePassword: e.target.checked })} /> Protect the file with a password</label>
        {prefs?.usePassword && (
          <>
            <input type="password" autoComplete="new-password" placeholder="Password (6 or more characters)" value={pw} onChange={(e) => setPw(e.target.value)} />
            <p className="small muted">BCS does not keep this password. Without it the file cannot be restored. Automatic folder backups are saved without a password.</p>
          </>
        )}
        <div className="btn-col">
          {folderSupported() && prefs?.folderName && <button className="btn primary wide" disabled={!!busy} onClick={() => void backup('folder')}><Icon name="check" size={18} /> Save to folder “{prefs.folderName}”</button>}
          <button className={'btn wide ' + (prefs?.folderName ? '' : 'primary')} disabled={!!busy} onClick={() => void backup('share')}><Icon name="export" size={18} /> Save or share the backup file</button>
          <button className="btn wide" disabled={!!busy} onClick={() => void backup('download')}><Icon name="inbox" size={18} /> Download to this phone</button>
        </div>
        {busy && <p className="small mono">{busy}</p>}
      </section>

      {prefs && <WorkdrivePanel prefs={prefs} setP={setP} busy={!!busy} send={(tag) => backup('share', (ext) => workdriveFile(tag, ext))} />}

      <section className="panel">
        <h2>Automatic backups</h2>
        <label className="field-row">Remind me or back up every
          <select value={prefs?.everyDays ?? 1} onChange={(e) => void setP({ everyDays: Number(e.target.value) })}>
            <option value={0.25}>6 hours</option><option value={1}>day</option><option value={3}>3 days</option><option value={7}>week</option>
          </select>
        </label>
        {folderSupported() ? (
          prefs?.folderName
            ? <p className="small">BCS writes a backup into <b>{prefs.folderName}</b> by itself while it is open. <button className="link" onClick={() => void forgetFolder().then(refresh)}>Stop</button></p>
            : <button className="btn wide" onClick={() => void chooseFolder().then(refresh)}>Pick a backup folder</button>
        ) : <p className="small muted">Phone browsers do not let a web app write files by itself, so when a backup is due BCS reminds you (notification or message) and one tap saves it.</p>}
      </section>

      <section className="panel">
        <h2>Restore</h2>
        <p className="small muted">Choose a BCS backup or sync file. It is merged in: newer edits win and nothing on this phone is deleted.</p>
        <input ref={file} type="file" accept=".zip,.bcsbackup,application/zip,application/octet-stream" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f); }} />
        <button className="btn wide" disabled={!!busy} onClick={() => file.current?.click()}>Choose backup file</button>
        {restorePw && (
          <div className="pw-ask">
            <p className="small">This backup is password protected.</p>
            <input type="password" autoComplete="current-password" placeholder="Backup password" value={rpw} onChange={(e) => setRpw(e.target.value)} />
            <button className="btn primary wide" disabled={!rpw} onClick={() => void restore(restorePw.file, rpw)}>Unlock and restore</button>
          </div>
        )}
      </section>

      {/* v0.15: reset settings, clear backups, clear data, clear everything */}
      <section className="panel">
        <h2>Reset and clear</h2>
        <p className="small muted">Each one says what goes and what stays, and asks before anything is removed.</p>
        <ResetPanel />
      </section>

      <section className="panel">
        <h2>What survives what</h2>
        <table className="survive">
          <thead><tr><th>If you…</th><th>Data in BCS</th><th>Backup file</th></tr></thead>
          <tbody>
            <tr><td>Close or restart the phone</td><td className="ok">kept</td><td className="ok">kept</td></tr>
            <tr><td>Update BCS</td><td className="ok">kept</td><td className="ok">kept</td></tr>
            <tr><td>Phone low on space</td><td>{s?.persisted ? <span className="ok">kept</span> : <span className="bad">may be cleared</span>}</td><td className="ok">kept</td></tr>
            <tr><td>Clear the browser's data</td><td className="bad">lost</td><td className="ok">kept</td></tr>
            <tr><td>Uninstall the browser or BCS</td><td className="bad">lost</td><td className="ok">kept</td></tr>
            <tr><td>Lose the phone</td><td className="bad">lost</td><td className="ok">kept if saved elsewhere</td></tr>
          </tbody>
        </table>
        <button className="link small" onClick={() => go('help/data')}>Where your data and photos are stored ›</button>
      </section>

      {/* v0.26: Install has its own place (Setup > App > Install app): <h2>Install</h2> <InstallCard full /> */}
      {/* v0.28: the empty box left around that comment is gone: <section className="panel"> ... </section> */}

      {log.length > 0 && (
        <section className="panel">
          <h2>Backup history</h2>
          <ul className="hist">{log.slice(0, 10).map((l) => <li key={l.at}><span className="grow"><b>{when(l.at)}</b><small className="mono">{l.name}</small></span><small>{l.leads} leads · {mb(l.size)} · {l.where}</small></li>)}</ul>
        </section>
      )}
    </div>
  );
}

/**
 * v0.28: back up to a Zoho WorkDrive folder. Zoho lets only its own pages upload through a shared link, so this
 * is two taps: make the file (named after the event and date) and send it (the WorkDrive app takes it on Android),
 * then open the folder link to upload it there. The folder for each event is made once, in WorkDrive.
 */
function WorkdrivePanel({ prefs, setP, busy, send }: { prefs: BackupPrefs; setP: (p: Partial<BackupPrefs>) => Promise<void>; busy: boolean; send: (tag: string) => Promise<void> }) {
  const event = useLiveQuery(async () => (await db.settings.get('settings'))?.currentEvent ?? '', [], '');
  // v0.36: const [link, setLink] = useState(prefs.workdriveLink ?? '');
  const [link, setLink] = useState(workdriveLinkOf(prefs.workdriveLink)); // v0.37: starts with the team link
  const [sent, setSent] = useState(false);
  const tag = prefs.workdriveTag ?? (event || 'Backup');
  const folder = workdriveFolder(tag);
  // v0.36: const saved = cleanWorkdriveLink(prefs.workdriveLink ?? '');
  const saved = cleanWorkdriveLink(workdriveLinkOf(prefs.workdriveLink));
  const choices = [...new Set([event, 'Sample', 'Test'].filter(Boolean))];
  async function copy() {
    try { await navigator.clipboard.writeText(folder); toast({ tone: 'ok', text: `Copied "${folder}". Paste it as the new folder name in WorkDrive.` }); }
    catch { toast({ tone: 'warn', text: 'Could not copy. The folder name is: ' + folder }); }
  }
  return (
    <section className="panel">
      <h2>Zoho WorkDrive</h2>
      <p className="small muted">Keep backups in a shared WorkDrive folder. Zoho only lets its own pages upload through a shared link, so it is two taps: send the backup, then open the folder.</p>
      <label className="field"><span>WorkDrive folder link <small>· shared with upload access</small></span>
        <input type="url" inputMode="url" placeholder="https://workdrive.zohoexternal…" value={link} onChange={(e) => setLink(e.target.value)}
          // v0.36: onBlur={() => { const c = cleanWorkdriveLink(link); if (link.trim() && !c) toast(...); void setP({ workdriveLink: c || undefined }); if (c) setLink(c); }}
          // v0.37: an empty box turns WorkDrive off on this phone; a wrong link is not saved
          onBlur={() => { const c = cleanWorkdriveLink(link); if (!link.trim()) { void setP({ workdriveLink: '' }); return; } if (!c) { toast({ tone: 'warn', text: 'That is not a Zoho WorkDrive link.' }); setLink(workdriveLinkOf(prefs.workdriveLink)); return; } void setP({ workdriveLink: c }); setLink(c); }} /></label>
      {/* v0.37: the team folder is set for everyone; it asks for its password in WorkDrive */}
      <p className="small muted">{saved === DEFAULT_WORKDRIVE_LINK ? 'This is the team backup folder. WorkDrive asks for the folder password; ask your admin for it.' : <>Your own folder. <button type="button" className="link small" onClick={() => { setLink(DEFAULT_WORKDRIVE_LINK); void setP({ workdriveLink: undefined }); }}>Use the team folder</button></>}</p>
      <p className="small">Folder for this backup</p>
      <div className="chips">
        {choices.map((c) => <button key={c} type="button" className={'chip sm' + (tag === c ? ' on' : '')} aria-pressed={tag === c} onClick={() => void setP({ workdriveTag: c })}>{c}</button>)}
      </div>
      <label className="field"><span>Or type a name</span>
        <input key={tag} defaultValue={choices.includes(tag) ? '' : tag} placeholder="e.g. Client visit" onBlur={(e) => { const v = e.target.value.trim(); if (v) void setP({ workdriveTag: v }); }} /></label>
      <div className="wd-folder"><b className="mono">{folder}</b><button type="button" className="btn sm" onClick={() => void copy()}>Copy</button></div>
      <div className="btn-col">
        <button className="btn primary wide" disabled={busy || !saved} onClick={() => void send(tag).then(() => setSent(true))}><Icon name="export" size={18} /> 1. Make backup and send</button>
        {saved
          ? <a className={'btn wide' + (sent ? ' primary' : '')} href={saved} target="_blank" rel="noopener noreferrer"><Icon name="check" size={18} /> 2. Open the WorkDrive folder</a>
          : <p className="small muted">Add the folder link above to turn this on.</p>}
      </div>
      <p className="small muted">In WorkDrive: the first time for an event, tap New › Folder and paste the name above. Open that folder, then New › Upload and pick the backup file (or choose WorkDrive in the share sheet in step 1).</p>
    </section>
  );
}
