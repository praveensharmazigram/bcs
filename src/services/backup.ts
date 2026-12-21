// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14: keeping data safe.
 *
 * Where data lives: every lead, card photo, note and voice note is kept in this browser's own storage on the
 * phone (IndexedDB). It never leaves the phone unless you share, sync or export it. That storage is removed if
 * the browser (or the installed app) is uninstalled, or its site data is cleared. Only a backup file saved
 * outside the browser (Downloads, Files, Google Drive, a folder) survives that, so BCS:
 *  - asks the browser to keep its storage (persistent storage), so the phone does not clear it when space is low;
 *  - makes backup files: one tap saves, shares or (where the browser allows a folder) writes the file by itself;
 *  - reminds you when a backup is due, when many changes are not backed up, or when storage is nearly full;
 *  - can protect a backup with a password (AES-GCM, key made from the password with PBKDF2).
 * A backup file restores by merging: nothing already on the phone is deleted.
 */
import { useEffect, useState } from 'react';
import { db } from '../db/schema';
import { exportSyncFile, importSyncFile } from '../sync/file';
import { downloadBlob } from './share';
import { notify, onceToday } from './notify';
import { toast } from '../ui/toast';

export interface BackupLog { at: number; name: string; leads: number; size: number; where: 'download' | 'share' | 'folder' }
// v0.27: export interface BackupPrefs { everyDays: number; usePassword: boolean; folderName?: string }
// v0.28: the Zoho WorkDrive folder link and the folder tag (event, Sample, Test ...) for WorkDrive backups
export interface BackupPrefs { everyDays: number; usePassword: boolean; folderName?: string; workdriveLink?: string; workdriveTag?: string }
const PREFS_KEY = 'backupPrefs', LOG_KEY = 'backupLog', DIR_KEY = 'backupDir';

async function kvGet<T>(key: string, fallback: T): Promise<T> { try { return ((await db.kv.get(key))?.value as T) ?? fallback; } catch { return fallback; } }
async function kvSet(key: string, value: unknown) { await db.kv.put({ key, value }); }

export const getBackupPrefs = () => kvGet<BackupPrefs>(PREFS_KEY, { everyDays: 1, usePassword: false });
export const setBackupPrefs = async (p: Partial<BackupPrefs>) => kvSet(PREFS_KEY, { ...(await getBackupPrefs()), ...p });
export const getBackupLog = () => kvGet<BackupLog[]>(LOG_KEY, []);

/** Records added or changed since a time (leads, cards, notes, voice notes, plus every scan waiting in Review). */
export async function changesSince(at: number): Promise<number> {
  let n = 0;
  for (const t of ['leads', 'cards', 'notes', 'voice'] as const) {
    const rows = (await db.table(t).toArray()) as { updatedAt?: number; createdAt?: number }[];
    n += rows.filter((r) => (r.updatedAt ?? r.createdAt ?? 0) > at).length;
  }
  return n + (await db.drafts.count());
}

export interface Safety {
  persisted: boolean | null; usage: number; quota: number; lastAt: number; unsaved: number; total: number;
  due: boolean; risks: { id: string; text: string }[];
}
export async function checkSafety(): Promise<Safety> {
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted().catch(() => null) : null;
  const est = navigator.storage?.estimate ? await navigator.storage.estimate().catch(() => ({ usage: 0, quota: 0 })) : { usage: 0, quota: 0 };
  const log = await getBackupLog();
  const prefs = await getBackupPrefs();
  const lastAt = log.length ? log[log.length - 1].at : 0;
  const total = (await db.leads.count()) + (await db.drafts.count());
  const unsaved = total ? await changesSince(lastAt) : 0;
  const due = total > 0 && unsaved > 0 && Date.now() - lastAt > prefs.everyDays * 86400000;
  const risks: Safety['risks'] = [];
  if (persisted === false) risks.push({ id: 'persist', text: 'The browser may clear BCS data when the phone runs low on space. Tap "Keep my data" to ask it not to.' });
  if (total && !lastAt) risks.push({ id: 'never', text: 'No backup yet. If the browser is uninstalled or its data is cleared, everything is lost.' });
  else if (due) risks.push({ id: 'due', text: `${unsaved} change${unsaved === 1 ? '' : 's'} since the last backup.` });
  if (est.quota && (est.usage ?? 0) / est.quota > 0.8) risks.push({ id: 'space', text: 'Storage is nearly full. Back up now, then free some space on the phone.' });
  return { persisted, usage: est.usage ?? 0, quota: est.quota ?? 0, lastAt, unsaved, total, due, risks };
}

export function useSafety(refreshKey = 0): Safety | null {
  const [s, setS] = useState<Safety | null>(null);
  useEffect(() => { let live = true; void checkSafety().then((x) => live && setS(x)); return () => { live = false; }; }, [refreshKey]);
  return s;
}

export async function askKeepData(): Promise<boolean> {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch { return false; }
}

// ---------- password protection ----------
const MAGIC = new TextEncoder().encode('BCSENC1');
async function keyFrom(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function lockBlob(blob: Blob, password: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(password, salt), await blob.arrayBuffer());
  return new Blob([MAGIC, salt, iv, enc], { type: 'application/octet-stream' });
}
export async function isLocked(blob: Blob): Promise<boolean> {
  const head = new Uint8Array(await blob.slice(0, MAGIC.length).arrayBuffer());
  return head.every((b, i) => b === MAGIC[i]);
}
export async function unlockBlob(blob: Blob, password: string): Promise<Blob> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const salt = buf.slice(MAGIC.length, MAGIC.length + 16), iv = buf.slice(MAGIC.length + 16, MAGIC.length + 28);
  try {
    const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await keyFrom(password, salt), buf.slice(MAGIC.length + 28));
    return new Blob([dec], { type: 'application/zip' });
  } catch { throw new Error('Wrong password, or the file is damaged.'); }
}

// ---------- backup folder (where the browser allows it: Chrome and Edge on a computer) ----------
type DirHandle = FileSystemDirectoryHandle & { queryPermission?: (o: object) => Promise<PermissionState>; requestPermission?: (o: object) => Promise<PermissionState> };
export const folderSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
export async function chooseFolder(): Promise<string | null> {
  if (!folderSupported()) return null;
  try {
    const h = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker({ id: 'bcs-backup', mode: 'readwrite', startIn: 'documents' });
    await kvSet(DIR_KEY, h);
    await setBackupPrefs({ folderName: h.name });
    return h.name;
  } catch { return null; }
}
async function folder(ask: boolean): Promise<DirHandle | null> {
  const h = await kvGet<DirHandle | null>(DIR_KEY, null);
  if (!h) return null;
  const mode = { mode: 'readwrite' };
  let p = (await h.queryPermission?.(mode)) ?? 'granted';
  if (p === 'prompt' && ask) p = (await h.requestPermission?.(mode)) ?? 'denied';
  return p === 'granted' ? h : null;
}
export async function forgetFolder() { await db.kv.delete(DIR_KEY); await setBackupPrefs({ folderName: undefined }); }

// ---------- making and restoring backups ----------
// v0.27: export async function makeBackup(how: 'auto' | 'download' | 'share' | 'folder', password?: string, onProgress?: (p: number) => void): Promise<BackupLog | null> {
// v0.28: nameAs gives the file its own name (WorkDrive backups: event and date), keeping .zip or .bcsbackup
export async function makeBackup(how: 'auto' | 'download' | 'share' | 'folder', password?: string, onProgress?: (p: number) => void, nameAs?: (ext: string) => string): Promise<BackupLog | null> {
  const f = await exportSyncFile(db, (d, t) => onProgress?.(t ? d / t : 0), { backup: true });
  let blob = f.blob, name = f.name;
  if (password) { blob = await lockBlob(blob, password); name = name.replace(/\.zip$/, '.bcsbackup'); }
  if (nameAs) name = nameAs(name.endsWith('.bcsbackup') ? '.bcsbackup' : '.zip'); // v0.28
  let where: BackupLog['where'] = 'download';
  const dir = how === 'auto' || how === 'folder' ? await folder(how === 'folder') : null;
  if (dir) {
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable(); await w.write(blob); await w.close();
    where = 'folder';
  } else if (how === 'auto') {
    return null; // no folder the app may write to by itself: the reminder asks instead
  } else if (how === 'share' && navigator.canShare?.({ files: [new File([blob], name)] })) {
    try { await navigator.share({ files: [new File([blob], name, { type: blob.type || 'application/zip' })], title: 'BCS backup' }); where = 'share'; }
    catch (e) { if ((e as Error).name === 'AbortError') return null; downloadBlob(name, blob); }
  } else downloadBlob(name, blob);
  const entry: BackupLog = { at: Date.now(), name, leads: f.summary.leads, size: blob.size, where };
  await kvSet(LOG_KEY, [...(await getBackupLog()), entry].slice(-30));
  return entry;
}

export async function restoreBackup(file: Blob, password?: string, onProgress?: (p: number) => void) {
  let blob = file;
  if (await isLocked(file)) {
    if (!password) throw new Error('PASSWORD_NEEDED');
    blob = await unlockBlob(file, password);
  }
  return importSyncFile(blob, db, (d, t) => onProgress?.(t ? d / t : 0));
}

/** Runs while BCS is open: writes a backup by itself where it can, otherwise reminds once a day. */
export function startBackupWatch() {
  const tick = async () => {
    const s = await checkSafety().catch(() => null);
    if (!s) return;
    if (s.due) {
      const done = await makeBackup('auto').catch(() => null);
      if (done) { toast({ id: 'backup', tone: 'ok', text: `Backed up ${done.leads} leads to your backup folder.` }); return; }
      if (onceToday('backup-due')) void notify('backup', 'Time to back up BCS', `${s.unsaved} change${s.unsaved === 1 ? '' : 's'} are only in this browser. Tap to save a backup file.`, { tag: 'backup', url: '#/backup' });
    }
    if (s.risks.some((r) => r.id === 'space') && onceToday('space')) void notify('backup', 'Phone storage nearly full', 'Back up BCS now so nothing is lost if the browser clears space.', { tag: 'space', url: '#/backup' });
  };
  window.setTimeout(() => void tick(), 8000);
  window.setInterval(() => void tick(), 15 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void tick(); });
}
