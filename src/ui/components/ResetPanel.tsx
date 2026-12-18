// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: "Reset and clear" in Setup › Backup and safety. Every action opens a sheet that says exactly what goes
 * and what stays, offers a backup first, and needs a tick before the red button works.
 */
import { useEffect, useState } from 'react';
import Sheet from './Sheet';
import Icon from './Icon';
import { toast } from '../toast';
import { makeBackup } from '../../services/backup';
import { resetSettings, clearData, clearBackups, deleteProfile, clearEverything, countData } from '../../services/reset';

export type ResetKind = 'settings' | 'data' | 'backups' | 'profile' | 'everything';

const INFO: Record<ResetKind, { title: string; button: string; goes: string; stays: string; backup: boolean; done: string }> = {
  settings: { title: 'Reset settings', button: 'Reset settings', backup: false, done: 'Settings are back to the defaults.',
    goes: 'Every choice in Settings and the look (theme, sound, vibration) go back to the defaults.',
    stays: 'Your profile, leads, notes, cards, custom fields, dropdown lists and the lead ID counter stay.' },
  data: { title: 'Clear all leads and data', button: 'Clear all data', backup: true, done: 'All leads and data were cleared from this phone.',
    goes: 'Every lead, card photo, note, voice note and scan waiting in Review is removed from this phone.',
    stays: 'Your profile and settings stay. Linked phones keep their own copy, so leads can come back on the next sync.' },
  backups: { title: 'Clear backup history', button: 'Clear backups', backup: false, done: 'Backup history and the backup folder link were cleared.',
    goes: 'The backup history, the backup folder link and the "last backup" date are removed, so reminders start again.',
    stays: 'Backup files you already saved stay where they are (a web app cannot delete files outside the browser). Your leads stay.' },
  profile: { title: 'Delete profile', button: 'Delete profile', backup: false, done: 'Profile deleted.',
    goes: 'Your name, email, phone, role and team are removed. BCS shows the Welcome screen to set up a new profile.',
    stays: 'Leads stay, and keep the name of whoever added or changed them.' },
  everything: { title: 'Clear everything', button: 'Clear everything', backup: true, done: '',
    goes: 'The whole of BCS on this phone: profile, settings, leads, cards, notes, voice notes, scans and backup history.',
    stays: 'Nothing on this phone. Backup files saved outside the browser stay, and you can restore one afterwards.' }
};

export function ResetSheet({ kind, onClose }: { kind: ResetKind | null; onClose: () => void }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Awaited<ReturnType<typeof countData>> | null>(null);
  const info = kind ? INFO[kind] : null;
  useEffect(() => { if (kind && INFO[kind].backup) void countData().then(setCounts); }, [kind]);
  const close = () => { setSure(false); setCounts(null); onClose(); };

  async function backupFirst() {
    const id = toast({ id: 'backup', text: 'Backing up…', progress: 0 });
    try {
      const r = await makeBackup('share', undefined, (p) => toast({ id, text: 'Backing up…', progress: p }));
      toast({ id, tone: r ? 'ok' : 'warn', text: r ? `Backup saved: ${r.leads} leads.` : 'Backup not saved.' });
    } catch (e) { toast({ id, tone: 'warn', text: 'Backup failed: ' + (e as Error).message }); }
  }

  async function run() {
    if (!kind || !info) return;
    setBusy(true);
    try {
      if (kind === 'settings') await resetSettings();
      if (kind === 'data') await clearData();
      if (kind === 'backups') await clearBackups();
      if (kind === 'profile') await deleteProfile();
      if (kind === 'everything') { await clearEverything(); return; }
      toast({ tone: 'ok', text: info.done });
      close();
    } catch (e) { toast({ tone: 'warn', text: 'Could not finish: ' + (e as Error).message }); }
    setBusy(false);
  }

  return (
    <Sheet open={!!kind} title={info?.title} onClose={close}>
      {info && (
        <div className="reset-sheet">
          <p className="reset-line bad"><Icon name="trash" size={16} /> <span><b>Removed:</b> {info.goes}</span></p>
          <p className="reset-line ok"><Icon name="check" size={16} /> <span><b>Kept:</b> {info.stays}</span></p>
          {counts && <p className="small muted">On this phone now: {counts.leads} leads, {counts.cards} card photos, {counts.notes} notes, {counts.voice} voice notes, {counts.drafts} scans in Review.</p>}
          {info.backup && <button className="btn wide" onClick={() => void backupFirst()}><Icon name="export" size={18} /> Back up first</button>}
          <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I understand this cannot be undone</label>
          <button className="btn wide danger" disabled={!sure || busy} onClick={() => void run()}>{busy ? 'Working…' : info.button}</button>
        </div>
      )}
    </Sheet>
  );
}

/** The list of reset and clear actions, shown as one panel. */
export default function ResetPanel() {
  const [kind, setKind] = useState<ResetKind | null>(null);
  const row = (k: ResetKind, icon: string, label: string, sub: string) => (
    <button className="mrow" onClick={() => setKind(k)}>
      <span className={'mrow-ic' + (k === 'everything' || k === 'data' ? ' danger' : '')}><Icon name={icon} /></span>
      <span className="grow"><b>{label}</b><small>{sub}</small></span>
      <Icon name="chevron" size={18} className="muted" />
    </button>
  );
  return (
    <>
      <div className="mgroup">
        {row('settings', 'sliders', 'Reset settings', 'Back to the defaults; leads and profile stay')}
        {row('backups', 'history', 'Clear backup history', 'Forget past backups and the backup folder')}
        {row('data', 'trash', 'Clear all leads and data', 'Remove leads, cards, notes and scans from this phone')}
        {row('everything', 'x', 'Clear everything', 'Start BCS fresh on this phone')}
      </div>
      <ResetSheet kind={kind} onClose={() => setKind(null)} />
    </>
  );
}
