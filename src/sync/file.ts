// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.6: a sync file carries every lead, card, note and voice note from one phone to another without
// any network (share it by cable, Bluetooth file share, SD card or any app). The same file is the backup:
// importing it merges with what is already on the phone, so nothing is lost on either side.
import JSZip from 'jszip';
import { db, type LeadDB } from '../db/schema';
import type { Settings } from '../db/types';
import { getSettings, saveSettings, actor } from '../services/settings';
import { applyRemote, SYNC_TABLES, type SyncTable } from './engine';
import { yymmdd } from '../services/leadId';

type Rec = Record<string, unknown>;
export const SYNC_FILE_FORMAT = 'bcs-sync';
export const SYNC_FILE_VERSION = 1;

/** Settings that belong to one phone and must never be copied to another. */
const DEVICE_ONLY: (keyof Settings)[] = ['id', 'deviceCode', 'deviceName', 'userName'];

export interface SyncFileSummary { leads: number; cards: number; notes: number; voice: number; from: string; at: number }

/** v0.14: drafts keep their photos and recordings inside lists, so they are packed with a deep walk. */
function packDeep(v: unknown, path: string, zip: JSZip): unknown {
  if (v instanceof Blob) { zip.file(path, v); return { $blob: path, type: v.type }; }
  if (Array.isArray(v)) return v.map((x, i) => packDeep(x, path + '.' + i, zip));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Rec).map(([k, x]) => [k, packDeep(x, path + '.' + k, zip)]));
  return v;
}
async function unpackDeep(v: unknown, zip: JSZip): Promise<unknown> {
  const ref = v as { $blob?: string; type?: string } | null;
  if (ref && typeof ref === 'object' && typeof ref.$blob === 'string') {
    const f = zip.file(ref.$blob);
    return f ? new Blob([await f.async('arraybuffer')], { type: ref.type || '' }) : undefined;
  }
  if (Array.isArray(v)) return Promise.all(v.map((x) => unpackDeep(x, zip)));
  if (v && typeof v === 'object') return Object.fromEntries(await Promise.all(Object.entries(v as Rec).map(async ([k, x]) => [k, await unpackDeep(x, zip)])));
  return v;
}

// v0.13: export async function exportSyncFile(d: LeadDB = db, onProgress?: (done: number, total: number) => void) {
/** v0.14: opts.backup also packs the scans still waiting in Review, so a backup holds everything on the phone. */
export async function exportSyncFile(d: LeadDB = db, onProgress?: (done: number, total: number) => void, opts: { backup?: boolean } = {}) {
  const s = await getSettings(d);
  const zip = new JSZip();
  const data: Record<string, Rec[]> = {};
  let n = 0;
  let total = 0;
  for (const t of SYNC_TABLES) total += await d.table(t).count();
  for (const t of SYNC_TABLES) {
    const rows = (await d.table(t).toArray()) as Rec[];
    data[t] = rows.map((r) => {
      const o: Rec = {};
      for (const [k, v] of Object.entries(r)) {
        if (v instanceof Blob) {
          const path = `files/${t}/${r.id}.${k}`;
          zip.file(path, v);
          o[k] = { $blob: path, type: v.type };
        } else o[k] = v;
      }
      onProgress?.(++n, total);
      return o;
    });
  }
  // v0.14: scans waiting in Review (backup files only)
  if (opts.backup) data.drafts = ((await d.drafts.toArray()) as unknown as Rec[]).map((r) => packDeep(r, `files/drafts/${r.id}`, zip) as Rec);
  const prefs: Rec = { ...s };
  for (const k of DEVICE_ONLY) delete prefs[k];
  const meta = { format: SYNC_FILE_FORMAT, version: SYNC_FILE_VERSION, from: actor(s), device: s.deviceCode, at: Date.now() };
  zip.file('bcs-sync.json', JSON.stringify({ ...meta, data, settings: prefs }));
  zip.file('README.txt', [
    'Business Card Scanner (BCS) sync and backup file.',
    // v0.26: 'Open BCS on the other phone, go to More > Team and backup, and choose "Import sync or backup file".',
    'Open BCS on the other phone, go to Setup > Team, and choose "Import sync file".',
    'Importing merges with the leads already on that phone; nothing there is deleted.'
  ].join('\r\n'));
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  // v0.13: const name = `BCS_sync_${s.deviceCode}_${yymmdd(new Date())}_${new Date().toTimeString().slice(0, 5).replace(':', '')}.zip`;
  const name = `BCS_${opts.backup ? 'backup' : 'sync'}_${s.deviceCode}_${yymmdd(new Date())}_${new Date().toTimeString().slice(0, 5).replace(':', '')}.zip`;
  return { name, blob, summary: { leads: data.leads.length, cards: data.cards.length, notes: data.notes.length, voice: data.voice.length, from: meta.from, at: meta.at } as SyncFileSummary };
}

export async function readSyncFile(file: Blob) {
  const zip = await JSZip.loadAsync(file);
  const main = zip.file('bcs-sync.json');
  if (!main) throw new Error('This is not a BCS sync or backup file.');
  const o = JSON.parse(await main.async('string'));
  // v0.6: if (o.format !== SYNC_FILE_FORMAT) throw
  if (!o || o.format !== SYNC_FILE_FORMAT || typeof o.data !== 'object' || !o.data) throw new Error('This is not a BCS sync or backup file.');
  if (o.version > SYNC_FILE_VERSION) throw new Error('This file came from a newer version of BCS. Update the app first.');
  return { zip, o };
}

/** Merge a sync or backup file into this phone. Returns how many records were added or changed. */
export async function importSyncFile(file: Blob, d: LeadDB = db, onProgress?: (done: number, total: number) => void) {
  const { zip, o } = await readSyncFile(file);
  const wasEmpty = (await d.leads.count()) === 0;
  const changed: Record<string, number> = {};
  let n = 0;
  const total = SYNC_TABLES.reduce((a, t) => a + (o.data[t]?.length ?? 0), 0);
  // definitions and lists first so the leads that use them check out cleanly
  const order: SyncTable[] = ['fieldDefs', 'picklists', 'leads', 'cards', 'voice', 'notes', 'dupLog'];
  for (const t of order) {
    changed[t] = 0;
    rows: for (const raw of (o.data[t] ?? []) as Rec[]) {
      const rec: Rec = {};
      for (const [k, v] of Object.entries(raw)) {
        const ref = v as { $blob?: string; type?: string } | null;
        if (ref && typeof ref === 'object' && typeof ref.$blob === 'string') {
          const f = zip.file(ref.$blob);
          // v0.6: if (f) rec[k] = new Blob([await f.async('arraybuffer')], { type: ref.type || '' });
          // v0.7: a record whose photo or recording is missing from the file is skipped, so it cannot replace a good copy
          if (!f) { onProgress?.(++n, total); continue rows; }
          rec[k] = new Blob([await f.async('arraybuffer')], { type: ref.type || '' });
        } else rec[k] = v;
      }
      if (await applyRemote(d, t, rec)) changed[t]++;
      onProgress?.(++n, total);
    }
  }
  // v0.14: scans that were waiting in Review when the backup was made (kept if this phone does not have them)
  changed.drafts = 0;
  for (const raw of (o.data.drafts ?? []) as Rec[]) {
    const rec = (await unpackDeep(raw, zip)) as Rec;
    if (typeof rec.id === 'string' && !(await d.drafts.get(rec.id))) {
      await d.drafts.put({ ...(rec as object), status: rec.status === 'processing' ? 'queued' : rec.status } as never);
      changed.drafts++;
    }
  }
  // a fresh phone also takes the other phone's preferences (but never its device code or user name)
  if (wasEmpty && o.settings) {
    const prefs = { ...o.settings } as Partial<Settings>;
    for (const k of DEVICE_ONLY) delete (prefs as Rec)[k];
    await saveSettings(prefs, d);
  }
  return { changed, from: String(o.from ?? ''), at: Number(o.at ?? 0) };
}
