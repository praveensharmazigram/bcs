// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14: pieces that keep the app installed, online-aware and its data safe:
 *  - OnlinePill: online or offline, in the top bar (nothing in BCS waits for the internet).
 *  - InstallCard: one tap to install on Android and computers, a three-step guide on iPhone and iPad.
 *  - BackupCard: on Home, says how safe the data is and what to do next.
 *  - SafetySheetHost: asked once, on first use: keep my data, notifications and the backup folder, each explained.
 */
import { useEffect, useState } from 'react';
import Sheet from './Sheet';
import Icon from './Icon';
import { go } from '../router';
import { useOnline } from '../../services/online';
import { useInstall, promptInstall } from '../../services/install';
import { useSafety, askKeepData, chooseFolder, folderSupported, getBackupPrefs } from '../../services/backup';
import { askNotifyPermission, notifyPermission } from '../../services/notify';
import { db } from '../../db/schema';
import { onSampleData } from '../../demo/mode';
import { toast } from '../toast';

export function OnlinePill() {
  const on = useOnline();
  return (
    <span className={'net-pill ' + (on ? 'on' : 'off')} role="status" title={on ? 'Online: updates and model downloads run in the background' : 'Offline: everything still works; extras wait for the internet'}>
      <span className="net-dot" aria-hidden="true" />{on ? 'online' : 'offline'}
    </span>
  );
}

const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();

export function InstallCard({ full }: { full?: boolean }) {
  const st = useInstall();
  // v0.32: const [later, setLater] = useState(() => { try { return sessionStorage.getItem('bcs.installLater') === '1'; } catch { return false; } });
  // v0.33: × hides the panel only until the page is opened or refreshed again, so the install offer comes back
  const [later, setLater] = useState(false);
  if (st.standalone) return full ? <p className="ok-line"><Icon name="check" size={16} /> BCS is running as an installed app on this device.</p> : null;
  if (!full && later) return null;
  // v0.32: const hide = () => { setLater(true); try { sessionStorage.setItem('bcs.installLater', '1'); } catch { /* blocked */ } };
  const hide = () => setLater(true);
  let body;
  // v0.29: if (st.installed) body = <p className="small">BCS is already installed on this device. Open it from your home screen or app list; ...</p>;
  // v0.30: only "looks" installed (remembered from before): it may have been removed, so say how to install again
  if (st.installed) body = <p className="small">BCS looks installed on this device. Open it from your home screen or app list{st.platform === 'ios' ? ' (on iPhone, links open in Safari, so tap the BCS icon).' : '.'} Removed it? {st.platform === 'ios' ? 'Tap Share, then Add to Home Screen.' : <>In the browser menu ⋮ choose <b>Install app</b>.</>}</p>;
  else if (st.platform === 'ios') body = (
    <>
      <p className="small">{st.iosBrowser === 'other' ? 'On iPhone, apps are added from Safari. Open this page in Safari, then:' : 'Three taps add BCS to your home screen:'}</p>
      <ol className="steps-ios">
        <li><span className="ios-ic" aria-hidden="true">⬆︎</span> Tap <b>Share</b> at the bottom of Safari</li>
        <li><span className="ios-ic" aria-hidden="true">＋</span> Choose <b>Add to Home Screen</b></li>
        <li><span className="ios-ic" aria-hidden="true">✓</span> Tap <b>Add</b>, then open BCS from the new icon</li>
      </ol>
    </>
  );
  else if (st.canPrompt) body = <p className="small">One tap adds BCS to your {st.platform === 'android' ? 'home screen' : 'computer'}. It opens like an app, full screen, works offline and keeps your data safer.</p>;
  else body = <p className="small">{inFrame || onSampleData() ? 'Install works from the real BCS link (this is a preview). ' : ''}In Chrome, open the ⋮ menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>;
  return (
    <section className={'install-card' + (full ? ' full' : '')} aria-label="Install BCS">
      <div className="install-head">
        <span className="install-logo" aria-hidden="true">B</span>
        <div className="grow"><b>{st.installed ? 'Open BCS as an app' : 'Install BCS on this ' + (st.platform === 'desktop' ? 'computer' : 'phone')}</b><small className="muted">{st.platform === 'ios' ? 'iPhone and iPad' : st.platform === 'android' ? 'Android' : 'Computer'}</small></div>
        {!full && <button className="bs-x" aria-label="Not now" onClick={hide}>×</button>}
      </div>
      {body}
      {st.canPrompt && !st.installed && <button className="btn primary wide" onClick={() => void promptInstall()}><Icon name="plus" size={18} /> Install BCS</button>}
    </section>
  );
}

const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export function BackupCard() {
  const s = useSafety();
  if (!s || (!s.total && !s.risks.length)) return null;
  const risky = s.risks.length > 0;
  return (
    <button className={'safe-card ' + (risky ? 'risk' : 'good')} onClick={() => go('backup')}>
      <span className="safe-ic" aria-hidden="true">{risky ? '⚠' : '🛡'}</span>
      <span className="grow">
        <b>{risky ? (s.lastAt ? 'Back up your latest work' : 'Make your first backup') : 'Your data is backed up'}</b>
        <small>{risky ? s.risks[0].text : `Last backup ${ago(s.lastAt)}${s.persisted ? ' · storage kept' : ''}`}</small>
      </span>
      <Icon name="chevron" size={16} className="muted" />
    </button>
  );
}

/** Asked once on this phone (and again from Backup and safety). */
export function SafetySheetHost() {
  const [open, setOpen] = useState(false);
  const [keep, setKeep] = useState<boolean | null>(null);
  const [notes, setNotes] = useState(notifyPermission());
  const [folder, setFolder] = useState<string | undefined>();
  useEffect(() => {
    const t = window.setTimeout(async () => {
      const asked = await db.kv.get('safetyAsked').catch(() => undefined);
      if (!asked) setOpen(true);
    }, 2200);
    const ask = () => setOpen(true);
    window.addEventListener('bcs:safety', ask);
    void navigator.storage?.persisted?.().then(setKeep).catch(() => undefined);
    void getBackupPrefs().then((p) => setFolder(p.folderName));
    return () => { window.clearTimeout(t); window.removeEventListener('bcs:safety', ask); };
  }, []);
  // v0.15: no pop-up exists for this; ask again quietly once something that earns it has been granted
  const [keepTried, setKeepTried] = useState(false);
  const retryKeep = async () => { if (await askKeepData()) setKeep(true); };
  const close = () => { setOpen(false); void db.kv.put({ key: 'safetyAsked', value: Date.now() }); };
  const row = (done: boolean, title: string, why: string, btn: string, run: () => void, na?: string) => (
    <div className={'perm-row' + (done ? ' done' : '')}>
      <span className="perm-ic" aria-hidden="true">{done ? '✓' : '•'}</span>
      <div className="grow"><b>{title}</b><small>{why}</small>{na && <small className="muted">{na}</small>}</div>
      {!done && !na && <button className="btn sm" onClick={run}>{btn}</button>}
    </div>
  );
  return (
    <Sheet open={open} title="Keep your data safe" onClose={close}>
      <p className="small">Everything you capture stays in this browser on this phone. Three quick permissions protect it:</p>
      {/* v0.14: Keep my data was first and showed a warning toast when the browser said no.
      {row(!!keep, 'Keep my data', 'Asks the browser not to clear BCS data when the phone runs low on space.', 'Allow',
        async () => { const ok = await askKeepData(); setKeep(ok); toast({ text: ok ? 'The browser will keep BCS data.' : 'The browser did not agree yet. Installing BCS and using it often usually changes that.', tone: ok ? 'ok' : 'warn' }); },
        keep === null && !navigator.storage?.persist ? 'This browser does not offer it.' : undefined)} */}
      {/* v0.15: notifications first, because Chrome keeps data for sites allowed to notify; Keep my data is retried quietly after each step */}
      {row(notes === 'granted', 'Notifications', 'For backup reminders, finished scans, teammates and follow-ups due today.', 'Allow',
        async () => { const p = await askNotifyPermission(); setNotes(p); if (p === 'granted') void retryKeep(); },
        notes === 'unsupported' ? (/iPhone|iPad/.test(navigator.userAgent) ? 'On iPhone, notifications work once BCS is added to the home screen.' : 'This browser does not offer them.') : notes === 'denied' ? 'Blocked. Allow them in the browser\'s site settings.' : undefined)}
      {row(!!folder, 'Backup folder', 'Lets BCS write backup files by itself into a folder you pick, outside the browser.', 'Pick folder',
        async () => { const n = await chooseFolder(); if (n) { setFolder(n); void retryKeep(); } },
        folderSupported() ? undefined : 'Phones do not let a web app write files by itself, so BCS reminds you and saves with one tap.')}
      {row(!!keep, 'Keep my data', 'Asks the browser not to clear BCS data when the phone runs low on space.', 'Allow',
        async () => { const ok = await askKeepData(); setKeep(ok); setKeepTried(true); if (ok) toast({ text: 'The browser will keep BCS data.', tone: 'ok' }); },
        keep === null && !navigator.storage?.persist ? 'This browser does not offer it.' : undefined)}
      {keepTried && !keep && <p className="small muted">The browser decides this by itself, without a pop-up. It turns on once BCS is installed or notifications are allowed; BCS checks again each time it opens.</p>}
      {/* v0.14: <p className="small muted">If the browser is uninstalled or its data is cleared, only backup files survive. Back up from Menu › Backup and safety.</p> */}
      <p className="small muted">If the browser is uninstalled or its data is cleared, only backup files survive. Back up from Setup › Backup and safety.</p>
      <button className="btn primary wide" onClick={close}>Done</button>
    </Sheet>
  );
}
export const openSafetySheet = () => window.dispatchEvent(new Event('bcs:safety'));
