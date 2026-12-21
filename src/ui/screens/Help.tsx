// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: the in-app help guide. Short sections you can search, open and close, plus the guided demo.
 * Everything is part of the app, so it works offline.
 */
import { useEffect, useMemo, useState } from 'react';
import { go } from '../router';
import { APP_VERSION, APP_COPYRIGHT } from '../../version';
import Icon from '../components/Icon';
import { startTour } from '../tour';
import { startDemo, inDemoMode, onSampleData, exitDemo } from '../../demo/mode';

interface Sec { id: string; icon: string; title: string; body: string[] }

const SECTIONS: Sec[] = [
  { id: 'start', icon: 'home', title: 'Getting started', body: [
    'Open the Menu, tap your name and fill in your profile. Your name goes on every lead you add or change.',
    'Home shows today\'s numbers, what needs you and your recent activity. Tap any tile to open that list.',
    'Everything is saved on this phone and works without internet. Card reading, voice notes and summaries run on the phone too, once their files are downloaded under Settings > AI models.'] },
  { id: 'scan', icon: 'scan', title: 'Scanning cards and codes', body: [
    'Tap the big Scan button. Pick Card photo for one card, Front and back for a two-sided card, Batch for up to 6 cards in one photo, QR or barcode, From gallery, Voice note, or Type it in.',
    'Hold the card flat in good light and fill the frame. Scans are read in the background, so you can keep scanning.',
    // v0.13: 'Handwritten cards and notes are read too. Check them in Review, as handwriting is harder to read.'] },
    'Handwritten cards and notes are read too. Check them in Review, as handwriting is harder to read.',
    'Right after each scan, a quick step asks for lead quality, opportunity type, a note and a voice note. Everything is saved the moment you enter it, even if you close the app. Skip anything; it stays as a reminder on the lead. Turn the step off in Settings.'] },
  { id: 'review', icon: 'inbox', title: 'Review', body: [
    'Every scan waits in Review until you save it. The Scan button shows how many are waiting.',
    'Each field shows where it came from. Fix anything, pick quality, type and status, then save.',
    'If a lead with the same email, phone or company already exists, Review warns you before saving.'] },
  { id: 'leads', icon: 'leads', title: 'Leads list', body: [
    'Search by name, company, email, phone or lead ID. Chips filter by quality, missing details or today.',
    'Swipe a lead left to call, email or add a note. Hold a lead to select several, then export them.'] },
  { id: 'lead', icon: 'edit', title: 'A lead\'s page', body: [
    'The top card shows the person, tags and quick actions: call, email, website, note and voice.',
    'Tap "+ quality, type, status" to set them in one sheet. The pen at the top edits every field.',
    'Tabs: Info (details and your custom fields), Notes, Voice, Cards (photos), QR (share the contact) and History (who did what).'] },
  { id: 'notes', icon: 'mic', title: 'Notes and voice notes', body: [
    'Type a note, or record a voice note. Voice notes are turned into text and a short summary on the phone.',
    'Write things like "hot lead, budget 10 lakh, call next Monday" and the app suggests quality, budget and follow-up.'] },
  { id: 'dups', icon: 'dup', title: 'Duplicates', body: [
    // v0.14: 'Leads that share an email, phone, website or a very similar name and company are listed under Menu > Duplicates.',
    'Leads that share an email, phone, website or a very similar name and company are listed under Setup > Duplicates.',
    'Merge keeps one lead with everything from both. Keep both marks the pair as checked.'] },
  { id: 'export', icon: 'export', title: 'Export', body: [
    'Export to CSV, Excel, or a ZIP with the spreadsheet, every card photo and every voice note.',
    'Files are named after their lead ID, so photos and rows always match. Zoho CRM column names are ready for import.'] },
  { id: 'team', icon: 'team', title: 'Teamwork, offline', body: [
    'Phones at the same place join the same Wi-Fi or one phone\'s hotspot. On Team, one phone shows a QR code and the other scans it, then the answer code goes back the same way.',
    'Linked phones share new and changed leads as they happen, and catch up on their own when a phone comes back.',
    'Each phone keeps its own lead ID prefix, so IDs never clash. Who added or changed what shows in each lead\'s History.'] },
  { id: 'profile', icon: 'settings', title: 'Profile and settings', body: [
    'Profile: your name, email, phone, role and team. Only your name is shared with linked phones.',
    // v0.13: 'Settings: themes, Bit and his voice, quotes and emoji, custom fields, dropdown values, lead ID format, required fields and AI models.'] },
    // v0.14: 'Theme: tap the theme button at the top right of any screen to pick Neon Grid, Dark, Light or Phone setting. It is also in the Menu and Settings.',
    'Theme: tap the theme button at the top right of any screen to pick Cipher, Dark, Light or Phone setting. Cipher has falling code and soft sounds (off until you tap the speaker). It is also in Setup and Settings.',
    // v0.15a: 'Settings: themes, Bit and his voice, quotes and emoji, custom fields, dropdown values, lead ID format, required fields and AI models.'] },
    'Settings: themes, Nova and its voice, quotes and emoji, custom fields, dropdown values, lead ID format, required fields and AI models.'] },
  // v0.15a: { id: 'bit', icon: 'bolt', title: 'Bit, the buddy bot', body: [
  { id: 'bit', icon: 'bolt', title: 'Nova, the buddy bot', body: [
    // v0.15a: 'Bit floats above the tab bar. A dot means he has something to tell you about this screen. Tap him for tips, a quote or help.',
    'Nova floats above the tab bar. A dot means it has something to tell you about this screen. Tap it for tips, a quote or help.',
    // v0.15a: 'Bit can speak with your phone\'s own voice. Tap the speaker in his panel, or use Settings > Look, to mute him or hide him.'] },
    'Nova can speak with your phone\'s own voice. Tap the speaker in its panel, or use Settings > Look, to mute or hide it.'] },
  // v0.14: data, backups, install, reports, notifications, learning, online and offline
  { id: 'data', icon: 'layers', title: 'Where your data and photos are stored', body: [
    'Everything you capture is saved inside this browser on this phone, in its own app storage (IndexedDB): leads, card photos, notes, voice recordings, transcripts, scans waiting in Review, your profile and settings.',
    'Card photos and voice notes are not in your phone\'s Gallery or Files. They are kept with their lead, named after its lead ID, and come out with Export (ZIP) or a backup file.',
    'Nothing is uploaded. Data leaves the phone only when you export, back up, share, or link phones on the same Wi-Fi.',
    'Installed BCS and the BCS page in the browser use the same storage, so it does not matter which one you open.',
    'This storage is erased if you clear the browser\'s data or site data, uninstall the browser or the BCS app, or reset the phone. It can also be cleared by the browser when the phone is very low on space, unless "Keep my data" is on.',
    'So keep backup files outside the browser. A backup file survives all of the above. When BCS later becomes an Android APK, it will also save copies into the phone\'s own storage.'] },
  { id: 'backup', icon: 'check', title: 'Backups and restore', body: [
    // v0.14: 'Menu > Backup and safety. One tap makes a single file with every lead, card photo, note, voice note and pending scan. Save it to Files, Google Drive, WhatsApp to yourself, a computer or a pen drive.',
    'Setup > Backup and safety. One tap makes a single file with every lead, card photo, note, voice note and pending scan. Save it to Files, Google Drive, WhatsApp to yourself, a computer or a pen drive.',
    'Protect the file with a password if you like. BCS does not keep the password; without it the file cannot be opened.',
    'Automatic: on a computer (Chrome or Edge) pick a backup folder and BCS writes a backup there by itself while it is open. Phone browsers do not let a web app write files by itself, so BCS reminds you when a backup is due, when many changes are not backed up and when storage is nearly full, and one tap saves it.',
    'Restore: choose the file on any phone. It is merged in: newer edits win and nothing already there is deleted. A teammate\'s sync file restores the same way.',
    'Home shows a warning card whenever your data is at risk. Tap it to back up.'] },
  { id: 'install', icon: 'plus', title: 'Installing BCS', body: [
    // v0.14: 'Android (Chrome, Edge, Samsung Internet): tap Install BCS on Home or Menu > Install app, then Install. A message shows while it is added and when it is done. On a computer it works the same way.',
    'Android (Chrome, Edge, Samsung Internet): tap Install BCS on Home or Setup > Install app, then Install. A message shows while it is added and when it is done. On a computer it works the same way.',
    'iPhone and iPad: open BCS in Safari, tap Share, then Add to Home Screen, then Add. Other iPhone browsers cannot install apps.',
    'Once installed, BCS opens full screen from its icon, works offline and gets notifications. On Android, links to BCS open the app; on iPhone, links open Safari, so use the home screen icon.',
    'Installed or not, your data is the same, because both use this browser\'s storage.'] },
  { id: 'reports', icon: 'history', title: 'Reports and dashboard', body: [
    // v0.14: 'Menu > Reports (or Reports on Home). Pick the last 7, 30 or 90 days or all time, and filter by event or teammate.',
    'Setup > Reports (or Reports on Home). Pick the last 7, 30 or 90 days or all time, and filter by event or teammate.',
    'Key numbers: leads (and the change from the previous period), top quality leads, how many are complete, duplicates and scans waiting.',
    'Charts: leads per day, and leads by quality, opportunity type, teammate, event, source, status and missing details. Hover or long-press a bar for its exact number, tap a quality bar to open those leads, or use Table view.',
    'Follow-ups found in your notes are listed by date. Save the report as CSV, or the leads in the current view as Excel or CSV.'] },
  { id: 'alerts', icon: 'bolt', title: 'Notifications', body: [
    'BCS can tell you when a backup is due, when scans finished reading in the background, when a teammate\'s changes arrive and when a follow-up in your notes is due today.',
    'Allow them once (first start, or Settings > Notifications) and turn each kind on or off. On iPhone they work after BCS is added to the home screen.',
    'They are made on the phone, with no server, so they come while BCS is open or in the background. If notifications are off, the same message shows inside the app.'] },
  { id: 'learn', icon: 'pen', title: 'How BCS learns your way of working', body: [
    'When you correct a field that a scan read, BCS fixes the same reading on later cards.',
    'Companies, titles and events you use are suggested as you type, and the opportunity types you pick most come first.',
    'Phrases you write often in notes ("send brochure", "call next week") appear as one-tap chips under the note box.',
    'Words you correct in voice transcripts are corrected in later transcripts.',
    'This is personal tuning kept on this phone only. It is not shared, synced or uploaded. See or reset it in Settings > Scanning and duplicates (What BCS has learned).'] },
  { id: 'online', icon: 'globe', title: 'Online and offline', body: [
    'The pill at the top shows online or offline. BCS never waits for the internet: scanning, notes, voice, search, export and teamwork on the same Wi-Fi all work offline.',
    'When the phone is online, BCS quietly updates itself and finishes downloading the AI model files you chose in Settings. Nothing stops when the connection drops.'] }
];

export default function Help({ section }: { section?: string }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string>(section ?? 'start');
  const ql = q.trim().toLowerCase();
  const shown = useMemo(() => (ql ? SECTIONS.filter((s) => (s.title + ' ' + s.body.join(' ')).toLowerCase().includes(ql)) : SECTIONS), [ql]);
  useEffect(() => { if (section) document.getElementById('help-' + section)?.scrollIntoView({ block: 'start' }); }, [section]);

  const tour = () => { if (onSampleData()) { startTour(); } else { startDemo(); } };

  return (
    <div className="screen">
      <button className="link back" onClick={() => go('more')}>‹ Menu</button>
      <p className="path">bcs://help</p>
      <h1>Help guide</h1>

      <div className="demo-card" id="help-demo">
        <div className="grow">
          <b>Guided demo</b>
          <p className="muted small">
            {onSampleData()
              // v0.15a: ? 'You are on sample data. Bit walks you through every screen in about two minutes.'
              ? 'You are on sample data. Nova walks you through every screen in about two minutes.'
              : 'Try the whole app on sample data. Your own leads stay safe and untouched, and you can exit any time.'}
          </p>
        </div>
        <button className="btn primary" onClick={tour}>Start the tour</button>
        {inDemoMode() && <button className="btn" onClick={() => void exitDemo()}>Exit demo</button>}
      </div>

      <label className="searchbox"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help" aria-label="Search help" /></label>

      <div className="help-list">
        {shown.map((s) => (
          <section key={s.id} id={'help-' + s.id} className={'help-sec' + (open === s.id || ql ? ' open' : '')}>
            <button className="help-h" aria-expanded={open === s.id || !!ql} onClick={() => setOpen(open === s.id ? '' : s.id)}>
              <span className="mrow-ic"><Icon name={s.icon} size={18} /></span>
              <b className="grow">{s.title}</b>
              <Icon name="chevron" size={16} className="muted help-chev" />
            </button>
            {(open === s.id || !!ql) && <div className="help-b">{s.body.map((p, i) => <p key={i}>{p}</p>)}</div>}
          </section>
        ))}
        {/* v0.15a: {!shown.length && <p className="muted">Nothing matches "{q}". Try another word, or ask Bit.</p>} */}
        {!shown.length && <p className="muted">Nothing matches "{q}". Try another word, or ask Nova.</p>}
      </div>
      {/* v0.14 */}
      <p className="muted small mono center">Business Card Scanner (BCS) v{APP_VERSION} · {APP_COPYRIGHT}. All rights reserved.</p>
    </div>
  );
}
