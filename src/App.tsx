// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.11 base: import { useState, type ReactElement } from 'react';
import { useState, useEffect, lazy, Suspense, type ReactElement } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRoute, go } from './ui/router';
import Home from './ui/screens/Home';
import LeadsList from './ui/screens/LeadsList';
import LeadEdit from './ui/screens/LeadEdit';
import LeadDetail from './ui/screens/LeadDetail';
import Duplicates from './ui/screens/Duplicates';
// v0.11 base: import ExportScreen from './ui/screens/ExportScreen';
// v0.11 base: import SettingsScreen from './ui/screens/SettingsScreen';
import CardsGallery from './ui/screens/CardsGallery';
import Camera from './ui/screens/Camera';
import Review from './ui/screens/Review';
import Welcome from './ui/screens/Welcome';
// v0.11 base: import CodeMaker from './ui/screens/CodeMaker';
// v0.11 base: import Team from './ui/screens/Team';
// v0.11: screens you open now and then load when first opened, so the app starts faster
const ExportScreen = lazy(() => import('./ui/screens/ExportScreen'));
const SettingsScreen = lazy(() => import('./ui/screens/SettingsScreen'));
const CodeMaker = lazy(() => import('./ui/screens/CodeMaker'));
const Team = lazy(() => import('./ui/screens/Team'));
const Profile = lazy(() => import('./ui/screens/Profile'));
const Help = lazy(() => import('./ui/screens/Help'));
// v0.14: reports and backup
const Reports = lazy(() => import('./ui/screens/Reports'));
const Backup = lazy(() => import('./ui/screens/Backup'));
import Icon from './ui/components/Icon';
import CodeRain from './ui/components/CodeRain';
import ScanSheet from './ui/components/ScanSheet';
import BitFab from './ui/components/BitFab';
import { db } from './db/schema';
// v0.10: import { APP_VERSION } from './services/export';
import { APP_VERSION, APP_COPYRIGHT } from './version';
import { useDupCount } from './ui/counts';
import Tour from './ui/components/Tour';
import Avatar from './ui/components/Avatar';
import { startTour, useTourStep } from './ui/tour';
import { takeTourRequest, inDemoMode, onSampleData, exitDemo } from './demo/mode';
// v0.13: theme switch in the top bar of every screen
import { ThemeButton, ThemePickerHost, openThemePicker, Swatch } from './ui/components/ThemePicker';
import { useLook, themeDef, shownTheme, setLook } from './ui/look';
// v0.14: online state, toasts, install and the keep-your-data-safe sheet
import Toasts from './ui/components/Toasts';
import { OnlinePill, InstallCard, SafetySheetHost } from './ui/components/Safety';
// v0.15: soft sound and short vibration on taps
import { startTapFeedback } from './ui/feedback';
if (typeof document !== 'undefined') startTapFeedback();

/**
 * v0.11 app structure: a bottom tab bar (Home, Leads, a big centre Scan button, Cards, Menu). Scan opens a sheet
 * with every way to capture a lead. Bit floats above the tab bar. On a wide screen the tab bar becomes a side rail.
 */
const TABS = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'leads', label: 'Leads', icon: 'leads' },
  { key: 'scan', label: 'Scan', icon: 'scan' },
  { key: 'cards', label: 'Cards', icon: 'cards' },
  // v0.14: { key: 'more', label: 'Menu', icon: 'menu' }
  // v0.15: the last tab is Setup, with a gear
  { key: 'more', label: 'Setup', icon: 'settings' }
];

export default function App() {
  const [screen, a, b, c] = useRoute();
  const [scan, setScan] = useState<false | 'all' | 'voice'>(false);
  const toReview = useLiveQuery(() => db.drafts.count(), [], 0);
  // v0.15: no access until this phone has a profile with a name and an email (sample data is exempt)
  const me = useLiveQuery(async () => (await db.settings.get('settings')) ?? null, [], 'loading' as const);
  if (me === 'loading') return null;
  if (!onSampleData() && (!me?.userName?.trim() || !me?.userEmail?.trim())) return <Welcome s={me} />;
  let view: ReactElement;
  switch (screen) {
    case 'leads': view = <LeadsList preset={a} />; break;
    case 'new': view = <LeadEdit draftId={a === 'draft' ? b : undefined} />; break;
    case 'camera': view = <Camera initialMode={a} />; break;
    case 'review': view = <Review />; break;
    case 'codes': view = <CodeMaker />; break;
    case 'edit': view = <LeadEdit leadId={a} />; break;
    // v0.10: case 'lead': view = <LeadDetail leadId={a} tab={b} />; break;
    case 'lead': view = <LeadDetail leadId={a} tab={b} action={c} />; break;
    case 'cards': view = <CardsGallery />; break;
    case 'duplicates': view = <Duplicates />; break;
    case 'export': view = <ExportScreen />; break;
    case 'settings': view = <SettingsScreen />; break;
    case 'team': view = <Team />; break;
    case 'more': view = <More toReview={toReview} />; break;
    // v0.11: profile and help guide
    case 'profile': view = <Profile />; break;
    case 'help': view = <Help section={a} />; break;
    case 'reports': view = <Reports />; break;
    case 'backup': view = <Backup />; break;
    case 'install': view = <div className="screen"><p className="path">bcs://install</p><h1>Install BCS</h1><InstallCard full /></div>; break;
    default: view = <Home onScan={(m) => setScan(m ?? 'all')} />;
  }
  if (screen === 'camera') return <div className="app">{view}</div>;
  return <Shell screen={screen} a={a} view={view} toReview={toReview} scan={scan} setScan={setScan} />;
}

/** v0.11: the frame around every screen but the camera (tab bar, Scan sheet, Bit, demo bar and tour). */
function Shell({ screen, a, view, toReview, scan, setScan }: { screen: string; a?: string; view: ReactElement; toReview: number; scan: false | 'all' | 'voice'; setScan: (s: false | 'all' | 'voice') => void }) {
  const touring = useTourStep() >= 0;
  useEffect(() => { if (takeTourRequest()) window.setTimeout(startTour, 700); }, []);
  // v0.11 base: const active = ['leads', 'lead', 'edit', 'new'].includes(screen) ? 'leads' : ['duplicates', 'export', 'settings', 'more', 'codes', 'review', 'team'].includes(screen) ? 'more' : screen === 'cards' ? 'cards' : 'home';
  // v0.13: const active = ['leads', 'lead', 'edit', 'new'].includes(screen) ? 'leads' : ['duplicates', 'export', 'settings', 'more', 'codes', 'review', 'team', 'profile', 'help'].includes(screen) ? 'more' : screen === 'cards' ? 'cards' : 'home';
  const active = ['leads', 'lead', 'edit', 'new'].includes(screen) ? 'leads' : ['duplicates', 'export', 'settings', 'more', 'codes', 'review', 'team', 'profile', 'help', 'reports', 'backup', 'install'].includes(screen) ? 'more' : screen === 'cards' ? 'cards' : 'home';
  return (
    <div className="app shell">
      {/* v0.11: sample data is always marked, with the tour and (in demo mode) the way back to real data */}
      {/* v0.12: {onSampleData() && !touring && (
        <div className="sample-bar">
          <span className="grow mono">{inDemoMode() ? 'demo mode · sample data' : 'preview · sample data'}</span>
          <button className="link" onClick={startTour}>Tour</button>
          {inDemoMode() && <button className="link" onClick={() => void exitDemo()}>Exit demo</button>}
        </div>
      )} */}
      {/* v0.13: one top bar on every screen: the app name, the sample-data note (with Tour and Exit demo) and the theme switch */}
      <header className="appbar">
        <span className="appbar-brand mono">BCS</span>
        {onSampleData() && !touring && (
          <span className="appbar-sample">
            <span className="mono">{inDemoMode() ? 'demo · sample data' : 'sample data'}</span>
            <button className="link" onClick={startTour}>Tour</button>
            {/* v0.14: {inDemoMode() && <button className="link" onClick={() => void exitDemo()}>Exit</button>} */}
          </span>
        )}
        <span className="grow" />
        <OnlinePill />
        {/* v0.15: sound on/off, only in the Cipher theme */}
        <SoundButton />
        <ThemeButton />
      </header>
      {/* v0.15: falling code behind the screens in the Cipher theme (also runs its background sounds) */}
      <CodeRain />
      {/* v0.15: a bar that stays on every screen (also during the tour) while the demo runs, so nobody forgets to leave it */}
      {inDemoMode() && (
        <div className="demo-exit" role="status">
          <Icon name="bolt" size={16} />
          {/* v0.15a: <span className="grow"><b>Demo mode</b> · sample data. Your own leads are safe and come back when you exit.</span> */}
          {/* v0.15a: <button className="btn sm" onClick={() => void exitDemo()}>Exit demo</button> */}
          {/* v0.15: one slim line */}
          <span className="grow" title="Sample data. Your own leads are safe and come back when you exit."><b>Demo</b> · sample data</span>
          <button className="btn sm" onClick={() => void exitDemo()}>Exit demo</button>
        </div>
      )}
      {/* v0.11 base: <main className="content" key={screen + '/' + (a ?? '')}>{view}</main> */}
      <main className="content" key={screen + '/' + (a ?? '')}>
        <Suspense fallback={<div className="screen"><p className="muted mono">&gt; loading_</p></div>}>{view}</Suspense>
      </main>
      <nav className="tabbar2" aria-label="Main">
        {TABS.map((t) => t.key === 'scan' ? (
          <button key={t.key} className="scan-btn" aria-label="Scan or add a lead" onClick={() => setScan('all')}>
            <span className="scan-ring"><Icon name="scan" size={28} /></span>
            <span className="tl">Scan</span>
            {toReview > 0 && <span className="nav-badge">{toReview}</span>}
          </button>
        ) : (
          <button key={t.key} className={active === t.key ? 'on' : ''} aria-current={active === t.key ? 'page' : undefined} onClick={() => go(t.key)}>
            <Icon name={t.icon} />
            <span className="tl">{t.label}</span>
          </button>
        ))}
      </nav>
      <ScanSheet open={!!scan} voice={scan === 'voice'} onClose={() => setScan(false)} />
      {/* v0.11 base: <BitFab /> */}
      {touring ? <Tour /> : <BitFab />}
      <ThemePickerHost />
      {/* v0.14 */}
      <Toasts />
      <SafetySheetHost />
    </div>
  );
}

/** v0.13: Menu row that opens the theme picker and shows the current look */
function ThemeRow() {
  useLook();
  const t = themeDef(shownTheme());
  return (
    <button className="mrow" onClick={openThemePicker}>
      <span className="mrow-ic"><Swatch t={t} size="dot" /></span>
      {/* v0.14: <span className="grow"><b>Theme</b><small>Now: {t.label} · Neon Grid, Dark or Light</small></span> */}
      {/* v0.18: <span className="grow"><b>Theme</b><small>Now: {t.label} · Cipher, Dark or Light</small></span> */}
      <span className="grow"><b>Theme</b><small>Now: {t.label} · Cipher, Dark, Navy or Light</small></span>
      <Icon name="chevron" size={18} className="muted" />
    </button>
  );
}

const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${Math.max(1, m)}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };

/** v0.11: the Menu tab, grouped by what you do. */
function More({ toReview }: { toReview: number }) {
  const s = useLiveQuery(() => db.settings.get('settings'));
  const dups = useDupCount();
  // v0.15: counts for the tiles at the top
  const leadCount = useLiveQuery(() => db.leads.where('deleted').equals(0).count(), [], 0);
  const lastBackup = useLiveQuery(async () => { const l = (await db.kv.get('backupLog'))?.value as { at: number }[] | undefined; return l?.length ? l[l.length - 1].at : 0; }, [], 0);
  const item = (to: string, icon: string, label: string, sub: string, badge?: number) => (
    <button className="mrow" onClick={() => go(to)}>
      <span className="mrow-ic"><Icon name={icon} /></span>
      <span className="grow"><b>{label}</b><small>{sub}</small></span>
      {badge ? <span className="count">{badge}</span> : null}
      <Icon name="chevron" size={18} className="muted" />
    </button>
  );
  // v0.15: a group that folds open and shut
  // v0.15: <details className="msec" open={open}><summary><h2>{title}</h2><Icon name="chevron" size={18} className="msec-chev" /></summary><div className="mgroup">{items}</div></details>
  // v0.20: every group is always visible, no folding
  const section = (title: string, open: boolean, items: ReactElement) => {
    void open;
    return (
      <section className="msec msec-open">
        <h2>{title}</h2>
        <div className="mgroup">{items}</div>
      </section>
    );
  };
  return (
    <div className="screen">
      <p className="path">bcs://menu</p>
      {/* v0.14: <h1>Menu</h1> */}
      <h1>Setup</h1>
      {/* v0.11 base: <div className="me"><span className="me-dot" /> */}
      <button className="me" onClick={() => go('profile')} aria-label="Your profile">
        {/* v0.16: <Avatar id={s?.deviceCode ?? 'me'} name={s?.userName || 'You'} size={44} /> */}
        <Avatar id={s?.deviceCode ?? 'me'} name={s?.userName || 'You'} size={44} photo={s?.userPhoto} />
        <div className="grow">
          <b>{s?.userName || 'Set up your profile'}</b>
          <small className="mono">{[s?.deviceName, s?.deviceCode].filter(Boolean).join(' · ') || 'this phone'}{s?.currentEvent ? ' · ' + s.currentEvent : ''}</small>
        </div>
        <Icon name="chevron" size={18} className="muted" />
      </button>
      {/* v0.26: each place once (owner: no duplicates). The tiles, the shortcut grid and the repeated rows are gone;
          their counts sit on the rows. Theme lives in Settings > Look, your profile in the card above. Old layout kept below the function. */}
      {section('Leads', true,
        <>
          {item('review', 'inbox', 'Scans to review', 'Check scanned cards and save them as leads', toReview)}
          {item('duplicates', 'dup', 'Duplicates', 'Merge or keep leads that look the same', dups)}
          {item('cards', 'cards', 'Card gallery', 'Every card photo, named after its lead')}
          {item('reports', 'history', 'Reports', `Dashboard, charts and team numbers · ${leadCount} leads`)}
        </>)}
      {section('Export and share', true,
        <>
          {item('export', 'export', 'Export', 'Excel, CSV, ZIP, summary, contacts, card photos, Zoho')}
          {item('codes', 'qr', 'QR and barcode maker', 'Make a code for any text or contact')}
        </>)}
      {/* v0.26: Team and Data, one row each, share a section */}
      {section('Team and data', true,
        <>
          {item('team', 'team', 'Team', 'Link phones and share leads offline')}
          {item('backup', 'check', 'Backup and safety', `Back up, restore, reset · last backup ${lastBackup ? ago(lastBackup) + ' ago' : 'never'}`)}
        </>)}
      {section('App', true,
        <>
          {item('settings', 'settings', 'Settings', 'Organisation, scanning, lead form, voice, AI models, look')}
          {item('install', 'plus', 'Install app', 'Add BCS to your home screen')}
        </>)}
      {/* v0.20: one section for About and Help together */}
      {section('About and help', true,
        <>
          {item('help', 'note', 'Help guide', 'How every part of the app works')}
          {item('help/demo', 'bolt', 'Guided demo', 'Try the whole app on sample data')}
          <div className="mrow about-row">
            <span className="mrow-ic"><Icon name="check" /></span>
            <span className="grow"><b>BCS v{APP_VERSION}</b><small>Everything stays on this phone · {APP_COPYRIGHT}</small></span>
          </div>
          <div className="about-update"><UpdateButton /></div>
        </>)}
      {/* v0.13: <p className="muted small mono center">BCS v{APP_VERSION} · everything stays on this phone</p> */}
      {/* v0.19: <p className="muted small mono center">BCS v{APP_VERSION} · everything stays on this phone<br />{APP_COPYRIGHT}</p> <UpdateButton /> (v0.20: moved into About and help) */}
    </div>
  );
}

// ---- v0.26: the Setup layout before each place was listed once (kept for reference) ----
// v0.26:       {/* v0.15: what needs attention at a glance, then one-tap shortcuts */}
// v0.26:       <div className="setup-tiles">
// v0.26:         <button className={'setup-tile' + (toReview ? ' hot' : '')} onClick={() => go('review')}><b>{toReview}</b><span>To review</span></button>
// v0.26:         <button className={'setup-tile' + (dups ? ' warn' : '')} onClick={() => go('duplicates')}><b>{dups}</b><span>Duplicates</span></button>
// v0.26:         <button className="setup-tile" onClick={() => go('leads')}><b>{leadCount}</b><span>Leads</span></button>
// v0.26:         <button className={'setup-tile' + (lastBackup ? '' : ' warn')} onClick={() => go('backup')}><b>{lastBackup ? ago(lastBackup) : 'never'}</b><span>Last backup</span></button>
// v0.26:       </div>
// v0.26:       <div className="setup-grid">
// v0.26:         {([['reports', 'history', 'Reports'], ['export', 'export', 'Export'], ['backup', 'check', 'Backup'], ['settings', 'settings', 'Settings'], ['team', 'team', 'Team'], ['codes', 'qr', 'QR maker'], ['profile', 'pen', 'Profile'], ['help', 'note', 'Help']] as const).map(([to, ic, l]) => (
// v0.26:           <button key={to} className="setup-q" onClick={() => go(to)}><span className="setup-q-ic"><Icon name={ic} /></span>{l}</button>
// v0.26:         ))}
// v0.26:       </div>
// v0.26:       {/* v0.14: four open groups (Work, Safety, Tools, App), each an <h2> over a <div className="mgroup">.
// v0.26:           v0.15: the same items in groups that fold; only Work, the one used most, starts open. */}
// v0.26:       {section('Work', true,
// v0.26:         <>
// v0.26:           {item('review', 'inbox', 'Scans to review', 'Check scanned cards and save them as leads', toReview)}
// v0.26:           {item('duplicates', 'dup', 'Duplicates', 'Merge or keep leads that look the same', dups)}
// v0.26:           {item('team', 'team', 'Team and backup', 'Work together offline, back up and restore')}
// v0.26:           {item('reports', 'history', 'Reports', 'Dashboard, charts and stats, with export')}
// v0.26:         </>)}
// v0.26:       {section('Safety', false,
// v0.26:         <>
// v0.26:           {item('backup', 'check', 'Backup and safety', 'Back up, restore, storage and what survives what')}
// v0.26:           {/* v0.15: restore and reset are easy to find */}
// v0.26:           {item('backup', 'history', 'Restore from a backup', 'Bring leads back from a backup file')}
// v0.26:           {item('backup', 'trash', 'Reset and clear', 'Reset settings, clear data or backups, start fresh')}
// v0.26:           {item('install', 'plus', 'Install app', 'Add BCS to your home screen')}
// v0.26:         </>)}
// v0.26:       {section('Tools', false,
// v0.26:         <>
// v0.26:           {item('export', 'export', 'Export', 'CSV, Excel and ZIP with card photos')}
// v0.26:           {item('codes', 'qr', 'QR and barcode maker', 'Make a code for any text or contact')}
// v0.26:           {item('cards', 'cards', 'Card gallery', 'Every card photo, named after its lead')}
// v0.26:         </>)}
// v0.26:       {section('App', false,
// v0.26:         <>
// v0.26:           <ThemeRow />
// v0.26:           {item('settings', 'settings', 'Settings', 'Look, fields, lead IDs, AI models, duplicates')}
// v0.26:           {item('profile', 'pen', 'Profile', 'Your name on every lead and card you add or change')}
// v0.26:           {/* v0.19: help and demo sat here; v0.20 moved them to About and help below */}
// v0.26:         </>)}

// ---- v0.10 App.tsx, replaced in v0.11 by the structure above (kept for reference) ----
// v0.10: import type { ReactElement } from 'react';
// v0.10: import { useRoute, go } from './ui/router';
// v0.10: import Home from './ui/screens/Home';
// v0.10: import LeadsList from './ui/screens/LeadsList';
// v0.10: import LeadEdit from './ui/screens/LeadEdit';
// v0.10: import LeadDetail from './ui/screens/LeadDetail';
// v0.10: import Duplicates from './ui/screens/Duplicates';
// v0.10: import ExportScreen from './ui/screens/ExportScreen';
// v0.10: import SettingsScreen from './ui/screens/SettingsScreen';
// v0.10: import CardsGallery from './ui/screens/CardsGallery';
// v0.10: import Camera from './ui/screens/Camera';
// v0.10: import Review from './ui/screens/Review';
// v0.10: import CodeMaker from './ui/screens/CodeMaker';
// v0.10: import Team from './ui/screens/Team';
//
// v0.10: const TABS = [
// v0.10:   { key: 'home', label: 'Capture', icon: '＋' },
// v0.10:   { key: 'leads', label: 'Leads', icon: '☰' },
// v0.10:   { key: 'cards', label: 'Cards', icon: '▭' },
// v0.10:   { key: 'more', label: 'More', icon: '⋯' }
// v0.10: ];
//
// v0.10: export default function App() {
// v0.10:   const [screen, a, b] = useRoute();
// v0.10:   let view: ReactElement;
// v0.10:   switch (screen) {
// v0.10:     case 'leads': view = <LeadsList />; break;
// v0.10:     // v0.1: case 'new': view = <LeadEdit />; break;
// v0.10:     case 'new': view = <LeadEdit draftId={a === 'draft' ? b : undefined} />; break;
// v0.10:     case 'camera': view = <Camera initialMode={a} />; break;
// v0.10:     case 'review': view = <Review />; break;
// v0.10:     case 'codes': view = <CodeMaker />; break;
// v0.10:     case 'edit': view = <LeadEdit leadId={a} />; break;
// v0.10:     case 'lead': view = <LeadDetail leadId={a} tab={b} />; break;
// v0.10:     case 'cards': view = <CardsGallery />; break;
// v0.10:     case 'duplicates': view = <Duplicates />; break;
// v0.10:     case 'export': view = <ExportScreen />; break;
// v0.10:     case 'settings': view = <SettingsScreen />; break;
// v0.10:     case 'team': view = <Team />; break;
// v0.10:     case 'more': view = <More />; break;
// v0.10:     default: view = <Home />;
// v0.10:   }
// v0.10:   // v0.1: const active = ['leads', 'lead', 'edit', 'new'].includes(screen) ? 'leads' : ['duplicates', 'export', 'settings', 'more'].includes(screen) ? 'more' : screen === 'cards' ? 'cards' : 'home';
// v0.10:   if (screen === 'camera') return <div className="app">{view}</div>;
// v0.10:   // v0.2: const active = ['leads', 'lead', 'edit', 'new'].includes(screen) ? 'leads' : ['duplicates', 'export', 'settings', 'more'].includes(screen) ? 'more' : screen === 'cards' ? 'cards' : 'home';
// v0.10:   // v0.5: const active = ['leads', 'lead', 'edit', 'new'].includes(screen) ? 'leads' : ['duplicates', 'export', 'settings', 'more', 'codes', 'review'].includes(screen) ? 'more' : screen === 'cards' ? 'cards' : 'home';
// v0.10:   const active = ['leads', 'lead', 'edit', 'new'].includes(screen) ? 'leads' : ['duplicates', 'export', 'settings', 'more', 'codes', 'review', 'team'].includes(screen) ? 'more' : screen === 'cards' ? 'cards' : 'home';
// v0.10:   return (
// v0.10:     <div className="app">
// v0.10:       <main className="content">{view}</main>
// v0.10:       <nav className="tabbar">
// v0.10:         {TABS.map((t) => (
// v0.10:           <button key={t.key} className={active === t.key ? 'on' : ''} onClick={() => go(t.key)}>
// v0.10:             <span className="ti">{t.icon}</span>
// v0.10:             <span>{t.label}</span>
// v0.10:           </button>
// v0.10:         ))}
// v0.10:       </nav>
// v0.10:     </div>
// v0.10:   );
// v0.10: }
//
// v0.10: function More() {
// v0.10:   return (
// v0.10:     <div className="screen">
// v0.10:       <h1>More</h1>
// v0.10:       <div className="list">
// v0.10:         <button className="row" onClick={() => go('export')}>Export (CSV, Excel, ZIP)</button>
// v0.10:         <button className="row" onClick={() => go('duplicates')}>Duplicates</button>
// v0.10:         <button className="row" onClick={() => go('codes')}>QR &amp; barcode maker</button>
// v0.10:         <button className="row" onClick={() => go('review')}>Scans to review</button>
// v0.10:         <button className="row" onClick={() => go('team')}>Team and backup (work together offline)</button>
// v0.10:         <button className="row" onClick={() => go('settings')}>Settings</button>
// v0.10:       </div>
// v0.10:     </div>
// v0.10:   );
// v0.10: }

/** v0.15: speaker button in the top bar, shown only in the Cipher theme; sound is off until tapped */
function SoundButton() {
  const look = useLook();
  if (themeDef().style !== 'neon') return null;
  const on = look.sound === true;
  return (
    <button className="iconbtn sound-btn" aria-pressed={on} aria-label={on ? 'Sound on. Tap to turn it off' : 'Sound off. Tap to turn it on'} title={on ? 'Sound on' : 'Sound off'}
      onClick={() => setLook({ sound: !on })}>
      <Icon name={on ? 'sound' : 'mute'} size={18} />
    </button>
  );
}

/** v0.19: "Check for update": a new version reloads the app; otherwise it says this is the latest */
function UpdateButton() {
  const [msg, setMsg] = useState('');
  return (
    <p className="center">
      <button className="link small" onClick={async () => {
        setMsg('Checking…');
        const { checkForUpdate } = await import('./services/update');
        const r = await checkForUpdate();
        setMsg(r === 'reloading' ? 'New version found, restarting…' : r === 'latest' ? `You have the latest version (v${APP_VERSION}).` : r === 'offline' ? 'No internet right now. Try again when online.' : 'Updates are checked automatically in the installed app.');
      }}>Check for update</button>
      {msg && <><br /><small className="muted">{msg}</small></>}
    </p>
  );
}
