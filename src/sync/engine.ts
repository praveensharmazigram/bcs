// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.6: offline sync between phones. Works over any two-way message pipe (a WebRTC data channel on the same Wi-Fi
 * or hotspot, or an in-memory pipe in tests). No server and no internet.
 *
 * Protocol (one ordered, reliable channel):
 *   {t:'hello', device, name, proto}            who is on the other end
 *   {t:'have', items:[[table,id,version]], done} what I hold (sent in pages; also sent live after each change)
 *   {t:'want', items:[[table,id]]}              please send these records
 *   {t:'rec', table, rec, blobs:[{f,size,type}]} one record; its files follow as binary chunks, in order
 *   {t:'presence', origin, name, leadId, seq}   which lead someone has open
 * Leads merge field by field (see clocks.ts); other records keep the newest copy; picklists and custom field
 * definitions are combined. Card and voice numbers are re-worked out the same way on every phone.
 */
import type { LeadDB } from '../db/schema';
import type { Lead, Card, VoiceNote, Picklist, CustomFieldDef, BaseRec } from '../db/types';
import { mergePicklist, picklistVersion, mergeFieldDef, fieldDefVersion, fieldLive } from './lists';
import { mergeLead, REMOTE } from './clocks';
import { computeKeys } from '../services/normalize';
import { missingFields } from '../services/missing';
import { getSettings } from '../services/settings';
import { cardCode, cardFileName, voiceFileName } from '../services/leadId';

export const PROTO = 1;
export const SYNC_TABLES = ['leads', 'cards', 'notes', 'voice', 'fieldDefs', 'picklists', 'dupLog'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];
const PAGE = 500;
const CHUNK = 16 * 1024;

export interface Transport {
  send(m: string | ArrayBuffer): void;
  /** bytes waiting to go out, for back-pressure */
  buffered?(): number;
  onMessage(cb: (m: string | ArrayBuffer) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

type Rec = Record<string, unknown>;

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
const sortedJson = (o: Record<string, number> = {}) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));

/** A short string that changes whenever the record changes in a way the other phone needs to hear about. */
export function versionOf(table: SyncTable, r: Rec): string {
  if (table === 'leads') return `${r.updatedAt}:${hash(sortedJson(r.clocks as Record<string, number>))}`;
  // v0.6: if (table === 'picklists') return hash(JSON.stringify((r as unknown as Picklist).values));
  // v0.6: if (table === 'fieldDefs') return hash(JSON.stringify(r));
  // v0.7: only what the merge actually combines, in sorted order, so two phones with the same set agree
  // (otherwise they would keep telling each other about a difference that merging never removes)
  // v0.14: if (table === 'picklists') return hash(JSON.stringify([...(r as unknown as Picklist).values].sort()));
  // v0.14: if (table === 'fieldDefs') { const f = r as unknown as CustomFieldDef; return hash(JSON.stringify([[...(f.options ?? [])].sort(), [...(f.autoDetectHints ?? [])].sort()])); }
  // v0.15: removals are part of the version, so a phone hears about them
  if (table === 'picklists') return hash(picklistVersion(r as unknown as Picklist));
  if (table === 'fieldDefs') return hash(fieldDefVersion(r as unknown as CustomFieldDef));
  if (table === 'dupLog') return '1';
  return String((r as unknown as BaseRec).updatedAt ?? 0);
}

function pk(table: SyncTable, r: Rec): string {
  return String(table === 'fieldDefs' || table === 'picklists' ? r.key : r.id);
}

/** Work out card and voice numbers again from creation order, the same way on every phone. */
export async function resequence(d: LeadDB, leadId: string) {
  const s = await getSettings(d);
  const lead = await d.leads.where('leadId').equals(leadId).first();
  await d.transaction('rw', [d.cards, d.voice, d.notes], async () => {
    const cards = (await d.cards.where('leadId').equals(leadId).toArray()).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    const want = cards.map((c, i) => {
      const n = i + 1;
      const ext = c.fileName?.split('.').pop() || 'jpg';
      return { ...c, seq: n, cardCode: cardCode(leadId, n, c.side), fileName: cardFileName(s.fileNamePattern, { leadId, company: lead?.company, name: lead?.fullName, n, side: c.side, event: lead?.eventName }, ext) };
    });
    if (want.some((c, i) => c.cardCode !== cards[i].cardCode || c.fileName !== cards[i].fileName)) {
      for (const c of cards) await d.cards.update(c.id, { cardCode: 'tmp:' + c.id }); // free the unique codes first
      for (const c of want) await d.cards.put(c);
    }
    const voice = (await d.voice.where('leadId').equals(leadId).toArray()).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    for (const [i, v] of voice.entries()) {
      const n = i + 1;
      const fileName = voiceFileName(leadId, n, v.fileName?.split('.').pop());
      if (v.seq === n && v.fileName === fileName) continue;
      await d.voice.update(v.id, { seq: n, fileName });
      if (v.noteId) {
        const note = await d.notes.get(v.noteId);
        if (note && note.text.startsWith(`[${v.fileName}]`)) await d.notes.update(note.id, { text: `[${fileName}]` + note.text.slice(v.fileName.length + 2) });
      }
    }
  });
}

/** Put a record that came from another phone into the local database. Returns true when anything changed. */
/** v0.14: listeners told each time a teammate's change is saved on this phone. */
export const remoteApplied = new Set<(table: SyncTable, rec: Rec, from?: string) => void>();

export async function applyRemote(d: LeadDB, table: SyncTable, remote: Rec): Promise<boolean> {
  const id = pk(table, remote);
  if (table === 'leads') {
    const local = await d.leads.get(id);
    let merged = local ? mergeLead(local, remote as unknown as Lead) : (remote as unknown as Lead);
    if (local && versionOf('leads', local as unknown as Rec) === versionOf('leads', merged as unknown as Rec) && JSON.stringify(local.clocks) === JSON.stringify(merged.clocks)) return false;
    const s = await getSettings(d);
    merged = computeKeys(merged);
    // v0.14: merged.missingFields = missingFields(merged, s, await d.fieldDefs.toArray());
    merged.missingFields = missingFields(merged, s, (await d.fieldDefs.toArray()).filter(fieldLive));
    const before = local ? `${local.company}|${local.fullName}|${local.eventName}` : '';
    await d.leads.put({ ...merged, [REMOTE]: true } as unknown as Lead);
    if (local && before !== `${merged.company}|${merged.fullName}|${merged.eventName}`) await resequence(d, merged.leadId);
    return true;
  }
  if (table === 'picklists') {
    const r = remote as unknown as Picklist;
    const local = await d.picklists.get(r.key);
    // v0.14: const values = local ? [...local.values, ...r.values.filter((v) => !local.values.includes(v))] : r.values;
    // v0.14: if (local && values.length === local.values.length) return false;
    // v0.14: await d.picklists.put({ key: r.key, values });
    // v0.15: removed values are removed here too (see sync/lists.ts)
    const merged = mergePicklist(local, r);
    if (local && picklistVersion(merged) === picklistVersion(local) && merged.values.join('|') === local.values.join('|')) return false;
    await d.picklists.put(merged);
    return true;
  }
  if (table === 'fieldDefs') {
    const r = remote as unknown as CustomFieldDef;
    const local = await d.fieldDefs.get(r.key);
    // v0.14: if (!local) { await d.fieldDefs.put(r); return true; }
    // v0.14: const options = ...; const hints = ...; (options and hints combined, nothing ever removed)
    // v0.15: a field removed on one phone is removed on the others (see sync/lists.ts)
    const merged = mergeFieldDef(local, r);
    if (local && fieldDefVersion(merged) === fieldDefVersion(local)) return false;
    await d.fieldDefs.put(merged);
    return true;
  }
  if (table === 'dupLog') {
    if (await d.dupLog.get(id)) return false;
    await d.dupLog.put(remote as never);
    return true;
  }
  // cards, notes, voice: the newest copy wins
  const t = d.table(table);
  const local = (await t.get(id)) as BaseRec | undefined;
  const r = remote as unknown as BaseRec;
  if (local && (local.updatedAt > r.updatedAt || (local.updatedAt === r.updatedAt && JSON.stringify(stripBlobs(local as unknown as Rec)) >= JSON.stringify(stripBlobs(remote))))) return false;
  if (table === 'voice') {
    const v = remote as unknown as VoiceNote;
    if (v.status === 'transcribing' || v.status === 'queued') v.status = 'saved';
  }
  if (table === 'cards') {
    const c = remote as unknown as Card;
    await d.transaction('rw', d.cards, async () => {
      const clash = await d.cards.where('cardCode').equals(c.cardCode).first();
      await d.cards.put(clash && clash.id !== c.id ? { ...c, cardCode: 'tmp:' + c.id } : c);
    });
  } else await t.put(remote);
  // v0.14: if (table === 'cards' || table === 'voice') await resequence(d, String(remote.leadId));
  // v0.20: a deleted card or voice note sits under '~deleted:<leadId>'; renumber the lead it came from
  if (table === 'cards' || table === 'voice') { const lid = String(remote.leadId); await resequence(d, lid.startsWith('~deleted:') ? lid.slice(9) : lid); }
  return true;
}

function stripBlobs(r: Rec): Rec {
  const o: Rec = {};
  for (const [k, v] of Object.entries(r)) if (!(v instanceof Blob)) o[k] = v;
  return o;
}

export interface PeerInfo { device: string; name: string }
/** v0.11: a message for one phone (`to`), passed on by the phones in between. `ttl` limits the hops. */
export interface RelayMsg { id: string; from: string; to: string; ttl: number; body: { k: 'offer' | 'answer'; code: string } }
export interface SyncStats { sent: number; received: number; pending: number; status: 'connecting' | 'syncing' | 'idle' | 'closed'; error?: string }

/** One connection to one other phone. */
export class SyncPeer {
  remote?: PeerInfo;
  stats: SyncStats = { sent: 0, received: 0, pending: 0, status: 'connecting' };
  onChange?: () => void;
  onPresence?: (p: { origin: string; name: string; leadId: string | null; seq: number; sid?: string }) => void;
  onApplied?: (table: SyncTable, rec: Rec) => void;
  /** v0.11: a message for another phone (or for this one) passed along the mesh; see SyncHub. */
  onRelay?: (m: RelayMsg) => void;
  /** v0.11: when the other phone was last heard from (any message, including the heartbeat). */
  lastSeen = Date.now();
  private queue: Promise<void> = Promise.resolve();
  private incoming: { table: SyncTable; rec: Rec; blobs: { f: string; size: number; type: string }[]; parts: ArrayBuffer[]; got: number } | null = null;
  private applyChain: Promise<void> = Promise.resolve();
  private wanted = 0;

  constructor(private d: LeadDB, private t: Transport, private me: PeerInfo) {
    t.onMessage((m) => this.receive(m));
    t.onClose(() => { this.stats.status = 'closed'; this.onChange?.(); });
  }

  /** Say hello and offer everything this phone holds. */
  async start() {
    this.post({ t: 'hello', device: this.me.device, name: this.me.name, proto: PROTO });
    await this.announceAll();
  }

  close() { this.t.close(); }

  private post(o: unknown) { this.t.send(JSON.stringify(o)); }

  private async drain() {
    // back-pressure: let the channel empty before sending more
    while (this.t.buffered && this.t.buffered() > 1_000_000) await new Promise((r) => setTimeout(r, 30));
  }

  /** v0.7: one failed step must not stop every later message from being handled. */
  private chain(job: () => Promise<void>) {
    this.applyChain = this.applyChain.then(job).catch((e) => { this.stats.error = String((e as Error)?.message ?? e); this.onChange?.(); });
  }

  private enqueue(job: () => Promise<void>) {
    this.queue = this.queue.then(job).catch((e) => { this.stats.error = String((e as Error)?.message ?? e); this.onChange?.(); });
    return this.queue;
  }

  async announceAll() {
    for (const table of SYNC_TABLES) {
      const all = (await this.d.table(table).toArray()) as Rec[];
      for (let i = 0; i < all.length; i += PAGE) {
        await this.drain();
        this.post({ t: 'have', items: all.slice(i, i + PAGE).map((r) => [table, pk(table, r), versionOf(table, r)]) });
      }
    }
    this.post({ t: 'have', items: [], done: true });
  }

  /** Tell the other phone about records that just changed here. */
  async announce(items: [SyncTable, string][]) {
    const out: [string, string, string][] = [];
    for (const [table, id] of items) {
      const r = (await this.d.table(table).get(id)) as Rec | undefined;
      if (r) out.push([table, id, versionOf(table, r)]);
    }
    if (out.length) this.post({ t: 'have', items: out });
  }

  sendPresence(p: { origin: string; name: string; leadId: string | null; seq: number; sid?: string }) { this.post({ t: 'presence', ...p }); }

  /** v0.11: heartbeat, so a link that went quiet (phone locked, out of range) is noticed and closed. */
  ping() { this.post({ t: 'ping' }); }
  /** v0.11: pass a message for another phone along this link. */
  sendRelay(m: RelayMsg) { this.post({ ...m, t: 'relay' }); }

  private receive(m: string | ArrayBuffer) {
    if (typeof m !== 'string') {
      this.lastSeen = Date.now(); // v0.11
      const inc = this.incoming;
      if (!inc) return;
      inc.parts.push(m);
      inc.got += m.byteLength;
      this.tryFinishRecord();
      return;
    }
    // v0.10: const msg = JSON.parse(m);
    this.lastSeen = Date.now();
    let msg;
    try { msg = JSON.parse(m); } catch { return; } // v0.11: a damaged message must not break the link
    switch (msg.t) {
      case 'hello':
        this.remote = { device: msg.device, name: msg.name };
        if (msg.proto !== PROTO) this.stats.error = 'The other phone has a different app version. Update both phones.';
        this.onChange?.();
        break;
      case 'have':
        // v0.6: this.applyChain = this.applyChain.then(() => this.onHave(msg.items));
        this.chain(() => this.onHave(msg.items));
        break;
      case 'want':
        this.wanted += msg.items.length;
        this.stats.status = 'syncing'; this.onChange?.();
        for (const [table, id] of msg.items as [SyncTable, string][]) void this.enqueue(() => this.sendRecord(table, id));
        void this.enqueue(async () => { this.wanted = 0; this.settle(); });
        break;
      case 'rec':
        this.incoming = { table: msg.table, rec: msg.rec, blobs: msg.blobs ?? [], parts: [], got: 0 };
        this.tryFinishRecord();
        break;
      case 'gone':
        // v0.7: the record asked for no longer exists on the other phone
        this.stats.pending = Math.max(0, this.stats.pending - 1);
        this.settle();
        break;
      case 'presence':
        this.onPresence?.(msg);
        break;
      // v0.11: heartbeat and mesh messages
      case 'ping':
        this.post({ t: 'pong' });
        break;
      case 'pong':
        break;
      case 'relay':
        this.onRelay?.(msg as RelayMsg);
        break;
    }
  }

  private tryFinishRecord() {
    const inc = this.incoming;
    if (!inc) return;
    const need = inc.blobs.reduce((a, b) => a + b.size, 0);
    if (inc.got < need) return;
    this.incoming = null;
    const all = new Uint8Array(need);
    let off = 0;
    for (const p of inc.parts) { all.set(new Uint8Array(p), off); off += p.byteLength; }
    off = 0;
    for (const b of inc.blobs) { inc.rec[b.f] = new Blob([all.slice(off, off + b.size)], { type: b.type }); off += b.size; }
    const { table, rec } = inc;
    // v0.6: this.applyChain = this.applyChain.then(async () => {
    this.chain(async () => {
      const changed = await applyRemote(this.d, table, rec).catch((e) => { this.stats.error = String((e as Error)?.message ?? e); return false; });
      this.stats.received++;
      this.stats.pending = Math.max(0, this.stats.pending - 1);
      if (changed) this.onApplied?.(table, rec);
      if (changed) remoteApplied.forEach((f) => f(table, rec, this.remote?.name)); // v0.14: for the teammate notification
      // v0.7: when this phone's copy is newer than the one that came in, tell the sender so it catches up now
      else {
        const id = pk(table, rec);
        const local = (await this.d.table(table).get(id)) as Rec | undefined;
        if (local && versionOf(table, local) !== versionOf(table, rec)) await this.announce([[table, id]]);
      }
      this.settle();
    });
  }

  private async onHave(items: [SyncTable, string, string][]) {
    const want: [SyncTable, string][] = [];
    const byTable = new Map<SyncTable, [string, string][]>();
    for (const [table, id, v] of items) {
      if (!SYNC_TABLES.includes(table)) continue;
      if (!byTable.has(table)) byTable.set(table, []);
      byTable.get(table)!.push([id, v]);
    }
    for (const [table, list] of byTable) {
      const locals = (await this.d.table(table).bulkGet(list.map(([id]) => id))) as (Rec | undefined)[];
      list.forEach(([id, v], i) => {
        const l = locals[i];
        if (!l || versionOf(table, l) !== v) want.push([table, id]);
      });
    }
    if (want.length) {
      this.stats.pending += want.length;
      this.stats.status = 'syncing';
      this.onChange?.();
      for (let i = 0; i < want.length; i += PAGE) this.post({ t: 'want', items: want.slice(i, i + PAGE) });
    } else this.settle();
  }

  private async sendRecord(table: SyncTable, id: string) {
    const r = (await this.d.table(table).get(id)) as Rec | undefined;
    // v0.6: if (!r) return;
    if (!r) { this.post({ t: 'gone', table, id }); return; }
    const rec: Rec = {};
    const blobs: { f: string; size: number; type: string; b: Blob }[] = [];
    for (const [k, v] of Object.entries(r)) {
      if (v instanceof Blob) blobs.push({ f: k, size: v.size, type: v.type, b: v });
      else rec[k] = v;
    }
    await this.drain();
    this.post({ t: 'rec', table, rec, blobs: blobs.map(({ f, size, type }) => ({ f, size, type })) });
    for (const b of blobs) {
      const buf = await b.b.arrayBuffer();
      for (let o = 0; o < buf.byteLength; o += CHUNK) {
        await this.drain();
        this.t.send(buf.slice(o, o + CHUNK));
      }
    }
    this.stats.sent++;
    this.onChange?.();
  }

  private settle() {
    const busy = this.stats.pending > 0 || this.wanted > 0 || this.incoming !== null;
    const status = busy ? 'syncing' : 'idle';
    if (this.stats.status !== 'closed' && this.stats.status !== status) { this.stats.status = status; }
    this.onChange?.();
  }

  /** Resolves once nothing is waiting in either direction (used by tests and the "Sync now" button). */
  async idle(timeoutMs = 10000) {
    const t0 = Date.now();
    for (;;) {
      await this.queue;
      await this.applyChain;
      if (this.stats.pending === 0 && !this.incoming && this.wanted === 0) return;
      if (Date.now() - t0 > timeoutMs) throw new Error('Sync timed out');
      await new Promise((r) => setTimeout(r, 20));
    }
  }
}
