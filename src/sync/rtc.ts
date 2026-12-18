// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.6: direct phone-to-phone link with WebRTC. No internet and no server: the two phones swap
// their connection details by scanning each other's QR codes (or by pasting the text form).
import type { Transport } from './engine';

export const SIGNAL_PREFIX = 'BCS1.';

export interface Signal { kind: 'offer' | 'answer'; sdp: string; device: string; name: string }

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Lines of the session description that a local link does not need; dropping them keeps the QR code small. */
const DROP = /^a=(?:extmap|rtcp-fb|ssrc|msid|ice-options:trickle|extmap-allow-mixed)|^a=candidate:.* tcp /;

export function slimSdp(sdp: string): string {
  return sdp.split(/\r?\n/).filter((l) => l && !DROP.test(l)).join('\r\n') + '\r\n';
}

export async function encodeSignal(s: Signal): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ k: s.kind === 'offer' ? 'o' : 'a', s: slimSdp(s.sdp), d: s.device, n: s.name }));
  const packed = typeof CompressionStream !== 'undefined' ? await pipe(json, new CompressionStream('deflate-raw')) : json;
  return SIGNAL_PREFIX + (typeof CompressionStream !== 'undefined' ? 'z' : 'p') + b64url(packed);
}

export async function decodeSignal(text: string): Promise<Signal> {
  const t = text.trim();
  if (!t.startsWith(SIGNAL_PREFIX)) throw new Error('This is not a BCS team code.');
  const mode = t[SIGNAL_PREFIX.length];
  const raw = unb64url(t.slice(SIGNAL_PREFIX.length + 1));
  const bytes = mode === 'z' ? await pipe(raw, new DecompressionStream('deflate-raw')) : raw;
  const o = JSON.parse(new TextDecoder().decode(bytes));
  if (!o || (o.k !== 'o' && o.k !== 'a') || typeof o.s !== 'string') throw new Error('This team code is damaged. Show a fresh one.');
  return { kind: o.k === 'o' ? 'offer' : 'answer', sdp: o.s, device: String(o.d ?? ''), name: String(o.n ?? '') };
}

/** Wait until the phone has listed all its local network addresses (or give up after a few seconds). */
function gathered(pc: RTCPeerConnection, ms = 4000): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}

/** Wraps one data channel so the sync engine can use it. */
export class ChannelTransport implements Transport {
  private closeCbs: (() => void)[] = [];
  // v0.7: messages that arrive before the sync engine is listening are kept, not lost
  private early: (string | ArrayBuffer)[] = [];
  private msgCb: ((m: string | ArrayBuffer) => void) | null = null;
  constructor(private ch: RTCDataChannel, private pc: RTCPeerConnection) {
    ch.binaryType = 'arraybuffer';
    ch.addEventListener('message', (e) => { if (this.msgCb) this.msgCb(e.data); else this.early.push(e.data); });
    ch.addEventListener('close', () => this.closeCbs.forEach((f) => f()));
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.closeCbs.forEach((f) => f());
    });
  }
  send(m: string | ArrayBuffer) { if (this.ch.readyState === 'open') this.ch.send(m as never); }
  buffered() { return this.ch.bufferedAmount; }
  // v0.6: onMessage(cb: (m: string | ArrayBuffer) => void) { this.ch.addEventListener('message', (e) => cb(e.data)); }
  onMessage(cb: (m: string | ArrayBuffer) => void) {
    this.msgCb = cb;
    const held = this.early; this.early = [];
    for (const m of held) cb(m);
  }
  onClose(cb: () => void) { this.closeCbs.push(cb); }
  close() { try { this.ch.close(); } catch { /* ignore */ } try { this.pc.close(); } catch { /* ignore */ } }
}

// no STUN or TURN servers: the phones only look for each other on the local Wi-Fi or hotspot
const RTC_CONFIG: RTCConfiguration = { iceServers: [] };

function opened(ch: RTCDataChannel, pc: RTCPeerConnection, ms = 30000): Promise<ChannelTransport> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => { try { pc.close(); } catch { /* ignore */ } rej(new Error('The phones could not reach each other. Check that both are on the same Wi-Fi or hotspot.')); }, ms);
    const ok = () => { clearTimeout(t); res(new ChannelTransport(ch, pc)); };
    if (ch.readyState === 'open') ok(); else ch.addEventListener('open', ok, { once: true });
  });
}

/** Host side: make an invitation code, then finish once the other phone's reply code is scanned. */
export async function createInvite(me: { device: string; name: string }) {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const ch = pc.createDataChannel('bcs', { ordered: true });
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const code = await encodeSignal({ kind: 'offer', sdp: pc.localDescription!.sdp, ...me });
  return {
    code,
    async accept(reply: string) {
      const s = await decodeSignal(reply);
      if (s.kind !== 'answer') throw new Error('That is an invitation code. Scan the reply code from the other phone.');
      try { await pc.setRemoteDescription({ type: 'answer', sdp: s.sdp }); } catch (e) { pc.close(); throw e; }
      return { transport: await opened(ch, pc), peer: { device: s.device, name: s.name } };
    },
    cancel() { pc.close(); }
  };
}

/** Joining side: read the invitation code and make a reply code for the host to scan. */
export async function answerInvite(invite: string, me: { device: string; name: string }) {
  const s = await decodeSignal(invite);
  if (s.kind !== 'offer') throw new Error('That is a reply code. Scan the invitation shown on the host phone.');
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const chP = new Promise<RTCDataChannel>((res) => pc.addEventListener('datachannel', (e) => res(e.channel), { once: true }));
  await pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  const code = await encodeSignal({ kind: 'answer', sdp: pc.localDescription!.sdp, ...me });
  return {
    code,
    host: { device: s.device, name: s.name },
    async connected() { return { transport: await opened(await chP, pc), peer: { device: s.device, name: s.name } }; },
    cancel() { pc.close(); }
  };
}
