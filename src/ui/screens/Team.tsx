// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.6: work together without internet. One phone hosts; others join by scanning QR codes on the same
// Wi-Fi or phone hotspot (no internet needed on the hotspot). A sync file covers phones that cannot connect.
import { useCallback, useEffect, useState } from 'react';
// v0.10: import { hub } from '../../sync/hub';
import { hub, lastTeammates } from '../../sync/hub';
import { inDemoMode } from '../../demo/mode';
import { go } from '../router';
import { createInvite, answerInvite, SIGNAL_PREFIX } from '../../sync/rtc';
import { exportSyncFile, importSyncFile } from '../../sync/file';
import { getSettings, saveSettings } from '../../services/settings';
import { shareOrDownload } from '../../services/export';
import { ImgBlob } from '../components/MediaThumb';
import QrScanner from '../components/QrScanner';
import type { Settings } from '../../db/types';
import { DEMO } from '../../demo/flag';

type Step =
  | { k: 'idle' }
  | { k: 'host-show'; code: string; accept: (reply: string) => Promise<unknown>; cancel: () => void }
  | { k: 'host-scan'; accept: (reply: string) => Promise<unknown>; cancel: () => void }
  | { k: 'join-scan' }
  | { k: 'join-show'; code: string; host: string; cancel: () => void }
  | { k: 'working'; text: string };

const isTeamCode = (t: string) => t.trim().startsWith(SIGNAL_PREFIX);

async function qrPng(text: string): Promise<Blob> {
  const QR = await import('qrcode');
  const c = document.createElement('canvas');
  await QR.toCanvas(c, text, { errorCorrectionLevel: 'L', margin: 2, scale: 6 });
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw the code'))), 'image/png'));
}

function TeamQr({ text }: { text: string }) {
  const [b, setB] = useState<Blob>();
  useEffect(() => { qrPng(text).then(setB).catch(() => setB(undefined)); }, [text]);
  return (
    <>
      {b ? <div className="team-qr"><ImgBlob blob={b} alt="Team code" /></div> : <p className="muted small">Drawing the code…</p>}
      <details className="small"><summary>Can't scan? Copy the code as text</summary>
        <textarea className="code" readOnly value={text} onFocus={(e) => e.currentTarget.select()} />
        <button className="btn sm" onClick={() => void navigator.clipboard?.writeText(text)}>Copy</button>
      </details>
    </>
  );
}

function PasteBox({ onCode, label }: { onCode: (t: string) => void; label: string }) {
  const [t, setT] = useState('');
  return (
    <details className="small"><summary>{label}</summary>
      <textarea className="code" value={t} onChange={(e) => setT(e.target.value)} placeholder="BCS1.…" />
      <button className="btn sm" disabled={!isTeamCode(t)} onClick={() => onCode(t.trim())}>Use this code</button>
    </details>
  );
}

// v0.11: lets the phones open direct links to each other by themselves, through the phones already linked
if (!DEMO) hub.linker = { createInvite, answerInvite };

export default function Team() {
  const [, tick] = useState(0);
  const [s, setS] = useState<Settings>();
  const [step, setStep] = useState<Step>({ k: 'idle' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [fileBusy, setFileBusy] = useState('');

  useEffect(() => hub.subscribe(() => tick((n) => n + 1)), []);
  useEffect(() => { void getSettings().then(setS); }, []);

  const me = s ? { device: s.deviceCode, name: s.userName || s.deviceName || s.deviceCode } : null;
  const fail = (e: unknown) => { setErr(String((e as Error)?.message ?? e)); setStep({ k: 'idle' }); };

  const host = async () => {
    if (!me) return;
    setErr(''); setMsg('');
    if (!me.name || me.name === me.device) { setErr('Enter your name first, so teammates can see who made each change.'); return; }
    setStep({ k: 'working', text: 'Preparing the invitation…' });
    try {
      const inv = await createInvite(me);
      setStep({ k: 'host-show', code: inv.code, accept: async (reply) => { const r = await inv.accept(reply); await hub.add(r.transport); setMsg(`${r.peer.name} joined.`); }, cancel: inv.cancel });
    } catch (e) { fail(e); }
  };

  const onHostScan = useCallback(async (reply: string) => {
    if (step.k !== 'host-scan' && step.k !== 'host-show') return;
    const accept = step.accept;
    setStep({ k: 'working', text: 'Connecting…' });
    try { await accept(reply); setStep({ k: 'idle' }); } catch (e) { fail(e); }
  }, [step]);

  const onJoinScan = useCallback(async (invite: string) => {
    if (!me) return;
    setStep({ k: 'working', text: 'Reading the invitation…' });
    try {
      const a = await answerInvite(invite, me);
      setStep({ k: 'join-show', code: a.code, host: a.host.name, cancel: a.cancel });
      const r = await a.connected();
      await hub.add(r.transport);
      setMsg(`Connected to ${r.peer.name}.`);
      setStep({ k: 'idle' });
    } catch (e) { fail(e); }
  }, [me?.device, me?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = () => { if ('cancel' in step) step.cancel(); setStep({ k: 'idle' }); };

  const exportFile = async () => {
    setFileBusy('Packing…'); setErr('');
    try {
      const f = await exportSyncFile(undefined, (d, t) => setFileBusy(`Packing ${d} of ${t}…`));
      await shareOrDownload(f.name, f.blob);
      setMsg(`Sync file made: ${f.summary.leads} leads, ${f.summary.cards} cards, ${f.summary.voice} voice notes.`);
    } catch (e) { setErr(String((e as Error)?.message ?? e)); } finally { setFileBusy(''); }
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    setFileBusy('Reading…'); setErr('');
    try {
      const r = await importSyncFile(f, undefined, (d, t) => setFileBusy(`Merging ${d} of ${t}…`));
      const c = r.changed;
      setMsg(`Merged the file from ${r.from || 'another phone'}: ${c.leads} leads, ${c.cards} cards, ${c.notes} notes and ${c.voice} voice notes were new or newer.`);
    } catch (e) { setErr(String((e as Error)?.message ?? e)); } finally { setFileBusy(''); }
  };

  const peers = hub.peers;
  const busy = step.k !== 'idle';

  return (
    <div className="screen">
      {/* v0.11: back to the Menu tab */}
      <button className="link back" onClick={() => { location.hash = '#/more'; }}>‹ Menu</button>
      {/* v0.26: <h1>Team and backup</h1> (backup has its own place: Setup > Data) */}
      <h1>Team</h1>
      {/* v0.11: no pairing while the app runs on sample data */}
      {inDemoMode() && <p className="note">Pairing is off in the demo, so sample leads never reach a teammate's phone. Exit the demo from the Menu to pair phones.</p>}
      {/* v0.9: preview build only */}
      {DEMO && <p className="note">In this preview, phones cannot link: the page that hosts it blocks direct phone-to-phone connections. The banner "Ravi (sample teammate)" on the first lead shows what teamwork looks like. In the installed app, Host and Join work on the same Wi-Fi or hotspot.</p>}
      <p className="muted small">Work on the same leads with people near you, with no internet. Turn on a phone hotspot (mobile data can stay off) or use the same Wi-Fi, then pair each phone once.</p>

      <div className="panel">
        <label className="field"><span>Your name (shown to teammates)</span>
          <input value={s?.userName ?? ''} onChange={(e) => s && setS({ ...s, userName: e.target.value })} onBlur={() => s && void saveSettings({ userName: s.userName.trim() })} placeholder="For example Asha" />
        </label>
        <button className="link small" onClick={() => go('profile')}>Edit your full profile ›</button>
        <p className="muted small">This phone's code: <b className="mono">{s?.deviceCode}</b> (part of every lead ID made here)</p>
      </div>

      {err && <div className="panel warn small">{err}</div>}
      {msg && <div className="presence">{msg}</div>}

      <div className="panel">
        <div className="row-between"><b>Connected phones</b>{peers.length > 0 && <button className="btn sm" onClick={() => hub.disconnectAll()}>Disconnect all</button>}</div>
        {peers.length === 0 && <p className="muted small">None yet.</p>}
        {peers.map((p, i) => {
          const st = p.stats;
          const looking = p.remote ? hub.presence.get(p.remote.device) : undefined;
          return (
            <div className="peer" key={i}>
              <div>
                <span className={'dot ' + (st.status === 'syncing' ? 'busy' : st.status === 'closed' ? '' : 'on')} />
                <b>{p.remote?.name ?? 'Connecting…'}</b>
                <div className="muted small">{st.status === 'syncing' ? `Syncing, ${st.pending} left` : st.status === 'idle' ? 'Up to date' : st.status}{` · sent ${st.sent}, received ${st.received}`}{looking?.leadId ? ' · has a lead open' : ''}</div>
                {st.error && <div className="bad small">{st.error}</div>}
              </div>
              <button className="btn sm" onClick={() => p.close()}>Disconnect</button>
            </div>
          );
        })}
      </div>

      {/* v0.11: everyone this phone reaches, directly or through another phone */}
      {hub.links().length > 0 && (
        <div className="panel">
          <b>Your team right now</b>
          <p className="muted small">Pair with any one teammate and you reach the whole team. Phones then link directly by themselves, so if one leaves, the rest stay linked.</p>
          {hub.links().map((l) => (
            <div className="peer" key={l.device}>
              <div><span className={'dot ' + (l.direct ? 'on' : 'busy')} /><b>{l.name}</b> <span className="mono muted small">{l.device}</span>
                <div className="muted small">{l.direct ? 'Linked directly' : 'Reached through another phone, linking directly…'}</div></div>
            </div>
          ))}
        </div>
      )}
      {!peers.length && lastTeammates().length > 0 && !inDemoMode() && (
        <p className="muted small">Linked before: {lastTeammates().slice(0, 5).map((t) => t.name).join(', ')}. Pair with any one of them again and the rest join through them.</p>
      )}

      {step.k === 'idle' && !inDemoMode() && (
        <div className="panel">
          <b>Pair a phone</b>
          <p className="muted small">One phone hosts and the others join it. Changes then flow both ways on their own, and the host passes them on between everyone who joined it.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn primary" onClick={host} disabled={!s}>Host: show invitation</button>
            <button className="btn" onClick={() => { setErr(''); setMsg(''); setStep({ k: 'join-scan' }); }} disabled={!s}>Join: scan invitation</button>
          </div>
        </div>
      )}

      {step.k === 'working' && <div className="panel"><p>{step.text}</p></div>}

      {step.k === 'host-show' && (
        <div className="panel">
          <b>Step 1 of 2: let the other phone scan this</b>
          {/* v0.26: <p className="muted small">On the other phone open More, then Team and backup, then Join.</p> */}
          <p className="muted small">On the other phone open Setup, then Team, then Join.</p>
          <TeamQr text={step.code} />
          <button className="btn primary wide" onClick={() => setStep({ k: 'host-scan', accept: step.accept, cancel: step.cancel })}>Next: scan their reply</button>
          <PasteBox label="Paste their reply code instead" onCode={(t) => void onHostScan(t)} />
          <button className="btn ghost wide" onClick={cancel}>Cancel</button>
        </div>
      )}

      {step.k === 'host-scan' && (
        <div className="panel">
          <b>Step 2 of 2: scan the reply code on the other phone</b>
          <QrScanner onCode={(t) => void onHostScan(t)} accept={isTeamCode} />
          <PasteBox label="Paste their reply code instead" onCode={(t) => void onHostScan(t)} />
          <button className="btn ghost wide" onClick={cancel}>Cancel</button>
        </div>
      )}

      {step.k === 'join-scan' && (
        <div className="panel">
          <b>Step 1 of 2: scan the invitation on the host phone</b>
          <QrScanner onCode={(t) => void onJoinScan(t)} accept={isTeamCode} />
          <PasteBox label="Paste the invitation code instead" onCode={(t) => void onJoinScan(t)} />
          <button className="btn ghost wide" onClick={cancel}>Cancel</button>
        </div>
      )}

      {step.k === 'join-show' && (
        <div className="panel">
          <b>Step 2 of 2: let {step.host || 'the host'} scan this reply</b>
          <TeamQr text={step.code} />
          <p className="muted small">This screen connects by itself once the host has scanned it.</p>
          <button className="btn ghost wide" onClick={cancel}>Cancel</button>
        </div>
      )}

      <div className="panel">
        {/* v0.26: <b>Sync file and backup</b> ... "For phones that cannot connect, or to keep a backup: make a file ..." */}
        <b>Sync file</b>
        <p className="muted small">For phones that cannot connect: make a file with every lead, card photo and voice note, and send it by any means (cable, Bluetooth share, memory card). Importing merges with what the phone already has, so nothing is deleted.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={exportFile} disabled={!!fileBusy}>Make sync file</button>{/* v0.26: was "Make sync or backup file" */}
          <label className="btn">Import sync file{/* v0.26: was "Import sync or backup file" */}<input type="file" accept=".zip,application/zip" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.currentTarget.value = ''; }} /></label>
        </div>
        {fileBusy && <p className="muted small">{fileBusy}</p>}
      </div>
      {busy && <p className="muted small center">Keep both phones on this screen until they connect.</p>}
    </div>
  );
}
