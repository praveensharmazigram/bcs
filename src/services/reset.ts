// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: resetting and clearing, from Setup › Backup and safety and Setup › Profile.
 * Each step removes only what its name says. The screens ask first and offer a backup before anything is cleared.
 *  - resetSettings: Settings back to the defaults. Profile, lead ID counter, leads, fields and dropdowns stay.
 *  - clearData: every lead, card photo, note, voice note and scan in Review on this phone. Settings and profile stay.
 *  - clearBackups: the backup history, the backup folder link and backup reminders. Files already saved stay
 *    where they are (a web app cannot delete files outside the browser).
 *  - deleteProfile: name, email, phone, role and team. Leads stay, and keep who added or changed them.
 *  - clearEverything: the whole BCS database and its saved choices on this phone; the app starts fresh.
 */
import { db } from '../db/schema';
import { defaultSettings, getSettings, saveSettings } from './settings';
import type { Settings } from '../db/types';

const KEEP_ON_RESET: (keyof Settings)[] = ['id', 'deviceCode', 'deviceName', 'userName', 'userEmail', 'userPhone', 'userRole', 'userTeam', 'seqDate', 'seq', 'orgName', 'leadIdPrefix'];

export async function resetSettings(): Promise<void> {
  const now = await getSettings();
  const fresh = defaultSettings() as unknown as Record<string, unknown>;
  for (const k of KEEP_ON_RESET) fresh[k] = now[k];
  await db.settings.put(fresh as unknown as Settings);
  // the look (theme, sound, vibration) is part of Settings too
  try { localStorage.removeItem('bcs.look'); } catch { /* storage blocked */ }
}

export async function countData() {
  return { leads: await db.leads.count(), cards: await db.cards.count(), notes: await db.notes.count(), voice: await db.voice.count(), drafts: await db.drafts.count() };
}

export async function clearData(): Promise<void> {
  await db.transaction('rw', [db.leads, db.cards, db.notes, db.voice, db.drafts, db.dupLog], async () => {
    await Promise.all([db.leads.clear(), db.cards.clear(), db.notes.clear(), db.voice.clear(), db.drafts.clear(), db.dupLog.clear()]);
  });
}

export async function clearBackups(): Promise<void> {
  await db.kv.bulkDelete(['backupLog', 'backupDir']);
  const p = (await db.kv.get('backupPrefs'))?.value as Record<string, unknown> | undefined;
  if (p) await db.kv.put({ key: 'backupPrefs', value: { ...p, folderName: undefined } });
}

export async function deleteProfile(): Promise<void> {
  await saveSettings({ userName: '', userEmail: '', userPhone: '', userRole: '', userTeam: '' });
}

export async function clearEverything(): Promise<void> {
  db.close();
  await db.delete();
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('bcs.')) localStorage.removeItem(k);
    sessionStorage.clear();
  } catch { /* storage blocked */ }
  location.hash = '';
  location.reload();
}
