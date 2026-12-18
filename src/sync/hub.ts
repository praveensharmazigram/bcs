// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.6: keeps every open link to other phones, tells them about local changes as they happen,
// and passes on "who is looking at which lead" so people working together see each other.
import { db, type LeadDB } from '../db/schema';
import { getSettings, actor } from '../services/settings';
// v0.10: import { SyncPeer, SYNC_TABLES, type SyncTable, type Transport, type PeerInfo } from './engine';
import { SyncPeer, SYNC_TABLES, type SyncTable, type Transport, type PeerInfo, type RelayMsg } from './engine';

/**
 * v0.11: phones at one place form a mesh. Every phone passes on what it hears, so a phone linked to any
 * teammate reaches all of them. On top of that, each pair of phones that can reach each other through the
 * mesh opens its own direct link by itself (the invitation codes travel through the other phones, no QR
 * needed), so when one phone leaves, the rest stay linked. A heartbeat every 5 seconds notices a link that
 * went quiet and closes it; the phones then relink on their own through whoever is still around.
 */
export interface Linker {
  createInvite(me: PeerInfo): Promise<{ code: string; accept(reply: string): Promise<{ transport: Transport }>; cancel(): void }>;
  answerInvite(invite: string, me: PeerInfo): Promise<{ code: string; connected(): Promise<{ transport: Transport }>; cancel(): void }>;
}
const BEAT_MS = 5000;
const QUIET_MS = 20000;
const RETRY_MS = 30000;
const TTL = 5;

export interface Presence { origin: string; name: string; leadId: string | null; seq: number; sid?: string; at: number }

type Listener = () => void;

export class SyncHub {
  peers: SyncPeer[] = [];
  presence = new Map<string, Presence>();
  private listeners = new Set<Listener>();
  private pending = new Map<string, [SyncTable, string]>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;
  private viewing: string | null = null;
  private beat: ReturnType<typeof setInterval> | null = null;
  private hooked = false;
  // v0.7: changes each time the app starts, so a phone that reopened is not ignored for counting from 1 again
  private sid = Math.random().toString(36).slice(2, 10);
  private myDevice = '';
  // v0.11: mesh state
  linker: Linker | null = null;
  private seenRelay = new Set<string>();
  private inviting = new Map<string, { at: number; cancel(): void; accept(reply: string): Promise<{ transport: Transport }> }>();
  private tick = 0;

  constructor(private d: LeadDB = db) {}

  subscribe(f: Listener) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private emit() { this.listeners.forEach((f) => f()); }

  private hook() {
    if (this.hooked) return;
    this.hooked = true;
    for (const table of SYNC_TABLES) {
      const t = this.d.table(table);
      const key = (pk: unknown, obj?: Record<string, unknown>) => String(pk ?? obj?.id ?? obj?.key);
      const mark = (id: string) => this.changed(table, id);
      t.hook('creating', function (pk, obj) { this.onsuccess = (k) => mark(key(k ?? pk, obj as Record<string, unknown>)); });
      t.hook('updating', function (_m, pk) { this.onsuccess = () => mark(key(pk)); });
    }
  }

  /** A record changed here (typed by this user or copied from another phone): tell everyone. */
  private changed(table: SyncTable, id: string) {
    if (!this.peers.length) return;
    this.pending.set(table + '\u0000' + id, [table, id]);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const items = [...this.pending.values()];
      this.pending.clear();
      for (const p of this.peers) if (p.stats.status !== 'closed') void p.announce(items);
    }, 250);
  }

  async me(): Promise<PeerInfo> {
    const s = await getSettings(this.d);
    this.myDevice = s.deviceCode;
    return { device: s.deviceCode, name: actor(s) };
  }

  /** Start syncing over a new link. */
  async add(t: Transport): Promise<SyncPeer> {
    this.hook();
    const p = new SyncPeer(this.d, t, await this.me());
    p.onChange = () => {
      if (p.stats.status === 'closed') this.drop(p);
      if (p.remote) rememberTeammate(p.remote); // v0.11
      this.emit();
    };
    p.onPresence = (m) => this.gotPresence(m, p);
    p.onRelay = (m) => this.gotRelay(m, p);
    this.peers.push(p);
    this.startBeat();
    this.emit();
    await p.start();
    void this.sendPresence();
    return p;
  }

  private drop(p: SyncPeer) {
    this.peers = this.peers.filter((x) => x !== p);
    if (p.remote) this.presence.delete(p.remote.device);
    if (!this.peers.length) this.stopBeat();
  }

  disconnectAll() {
    for (const p of [...this.peers]) p.close();
    this.peers = [];
    this.presence.clear();
    this.stopBeat();
    this.emit();
  }

  /** Which lead this user has open (null when none). */
  setViewing(leadId: string | null) {
    if (this.viewing === leadId) return;
    this.viewing = leadId;
    void this.sendPresence();
  }

  private async sendPresence() {
    if (!this.peers.length) return;
    const me = await this.me();
    const msg = { origin: me.device, name: me.name, leadId: this.viewing, seq: ++this.seq, sid: this.sid };
    for (const p of this.peers) if (p.stats.status !== 'closed') p.sendPresence(msg);
  }

  private gotPresence(m: { origin: string; name: string; leadId: string | null; seq: number; sid?: string }, from: SyncPeer) {
    // v0.7: this phone's own note, passed back round a ring of phones
    if (m.origin === this.myDevice) return;
    const old = this.presence.get(m.origin);
    // v0.6: if (old && old.seq >= m.seq && Date.now() - old.at < 60000) return;
    if (old && old.sid === m.sid && old.seq >= m.seq) return;
    this.presence.set(m.origin, { ...m, at: Date.now() });
    // pass it on so phones that only reach each other through this one still see it
    for (const p of this.peers) if (p !== from && p.stats.status !== 'closed') p.sendPresence(m);
    this.emit();
  }

  /** Other people who have this lead open right now. */
  othersOn(leadId: string): Presence[] {
    const now = Date.now();
    return [...this.presence.values()].filter((p) => p.leadId === leadId && now - p.at < 45000);
  }

  // v0.10: private startBeat() {
  // v0.10:   if (this.beat) return;
  // v0.10:   this.beat = setInterval(() => { void this.sendPresence(); this.emit(); }, 15000);
  // v0.10: }
  private startBeat() {
    if (this.beat) return;
    this.beat = setInterval(() => this.heartbeat(), BEAT_MS);
  }

  /** v0.11: every 5 s: ping each link and close quiet ones; every 15 s: presence and new direct links. */
  heartbeat(now = Date.now()) {
    for (const p of [...this.peers]) {
      if (p.stats.status === 'closed') continue;
      if (now - p.lastSeen > QUIET_MS) { p.close(); this.drop(p); continue; }
      p.ping();
    }
    if (++this.tick % 3 === 0) { void this.sendPresence(); void this.meshLinks(now); }
    this.emit();
  }

  /** v0.11: phones this one can reach, directly or through others, with how. */
  links(): { device: string; name: string; direct: boolean; at: number }[] {
    const direct = new Set(this.peers.filter((p) => p.stats.status !== 'closed' && p.remote).map((p) => p.remote!.device));
    const now = Date.now();
    return [...this.presence.values()].filter((p) => now - p.at < 45000).map((p) => ({ device: p.origin, name: p.name, direct: direct.has(p.origin), at: p.at }));
  }

  private directTo(device: string) { return this.peers.find((p) => p.stats.status !== 'closed' && p.remote?.device === device); }

  /** v0.11: send a message to one phone, directly when linked, otherwise through every link. */
  relay(to: string, body: RelayMsg['body']) {
    const m: RelayMsg = { id: Math.random().toString(36).slice(2) + Date.now().toString(36), from: this.myDevice, to, ttl: TTL, body };
    this.seenRelay.add(m.id);
    const d = this.directTo(to);
    for (const p of d ? [d] : this.peers) if (p.stats.status !== 'closed') p.sendRelay(m);
  }

  private gotRelay(m: RelayMsg, from: SyncPeer) {
    if (this.seenRelay.has(m.id)) return;
    this.seenRelay.add(m.id);
    if (this.seenRelay.size > 500) this.seenRelay = new Set([...this.seenRelay].slice(-250));
    if (m.to === this.myDevice) { void this.handleRelay(m); return; }
    if (m.ttl <= 1) return;
    const next = { ...m, ttl: m.ttl - 1 };
    const d = this.directTo(m.to);
    for (const p of d ? [d] : this.peers) if (p !== from && p.stats.status !== 'closed') p.sendRelay(next);
  }

  /** v0.11: open a direct link to each phone that is only reachable through others. The lower device code invites. */
  async meshLinks(now = Date.now()) {
    if (!this.linker || !this.myDevice) return;
    for (const [device, x] of this.inviting) if (now - x.at > RETRY_MS) { x.cancel(); this.inviting.delete(device); }
    for (const l of this.links()) {
      if (l.direct || this.myDevice >= l.device || this.inviting.has(l.device)) continue;
      try {
        const inv = await this.linker.createInvite(await this.me());
        this.inviting.set(l.device, { at: now, cancel: inv.cancel, accept: inv.accept });
        this.relay(l.device, { k: 'offer', code: inv.code });
      } catch { /* this phone cannot open links (no WebRTC): stay on relays */ }
    }
  }

  private async handleRelay(m: RelayMsg) {
    if (!this.linker) return;
    try {
      if (m.body.k === 'offer') {
        if (this.directTo(m.from)) return;
        const ans = await this.linker.answerInvite(m.body.code, await this.me());
        this.relay(m.from, { k: 'answer', code: ans.code });
        const { transport } = await ans.connected();
        await this.add(transport);
      } else {
        const inv = this.inviting.get(m.from);
        if (!inv) return;
        this.inviting.delete(m.from);
        const { transport } = await inv.accept(m.body.code);
        await this.add(transport);
      }
    } catch { /* the link did not open; the next heartbeat tries again */ }
  }
  private stopBeat() { if (this.beat) clearInterval(this.beat); this.beat = null; }
}

export const hub = new SyncHub();

/** v0.11: the phones linked before, newest first, so the Team screen can show who to pair with again. */
export function lastTeammates(): (PeerInfo & { at: number })[] {
  try { return JSON.parse(localStorage.getItem('bcs.teammates') ?? '[]'); } catch { return []; }
}
function rememberTeammate(p: PeerInfo) {
  try {
    const list = lastTeammates().filter((x) => x.device !== p.device);
    localStorage.setItem('bcs.teammates', JSON.stringify([{ ...p, at: Date.now() }, ...list].slice(0, 12)));
  } catch { /* storage blocked */ }
}
