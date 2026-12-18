// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.10: "Bit", the BCS buddy bot. A small terminal-screen robot (an original design for this app) that greets
 * you, reacts while you scan, points out missing details and shares tips. Tap Bit for another tip; × hides it on
 * this screen; Settings > Look can hide it everywhere. Drawn in SVG, so it works offline.
 */
import { useEffect, useState } from 'react';
import { useLook } from '../look';
import { sayBit, clearBit } from '../bit';

export type Mood = 'happy' | 'scan' | 'alert' | 'think' | 'party';

export const TIPS = [
  // v0.13
  // v0.14: 'Tip: tap the theme button at the top right of any screen to switch between Neon Grid, Dark and Light.',
  'Tip: tap the theme button at the top right of any screen to switch between Cipher, Dark and Light.',
  'Tip: write "hot lead, budget 10 lakh, call next Monday" in a note and I fill in quality, budget and follow-up for you.',
  'Tip: Batch scan reads up to 6 cards from one photo. Lay them flat with a little gap.',
  'Tip: a card with a QR code? Switch the camera to QR / barcode and it is read instantly.',
  'Tip: Export > ZIP with cards gives you the spreadsheet plus every card photo, named after its lead.',
  'Tip: the same email or phone twice? I flag it as a duplicate before it is saved.',
  'Tip: no signal at the event? Everything works offline, and teammates can pair phones over a hotspot.',
  'Tip: add your own fields under Settings > Custom fields, like budget or product interest.',
  'Tip: Zoho CRM export uses the Leads module column names, ready for Import.'
];

const hidden = new Set<string>();

// v0.10: function Face({ mood }: { mood: Mood }) {
export function Face({ mood }: { mood: Mood }) {
  const eye = mood === 'alert' ? 'var(--warn)' : mood === 'scan' ? 'var(--cyan)' : 'var(--accent)';
  const mouth = mood === 'alert' ? 'M27 41 h10' : mood === 'think' ? 'M28 41 q4 -2 8 0' : mood === 'party' ? 'M25 39 q7 8 14 0 z' : 'M26 39 q6 5 12 0';
  return (
    <svg className={'buddy-bot mood-' + mood} viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
      <line x1="32" y1="10" x2="32" y2="4" className="bb-line" />
      <circle cx="32" cy="4" r="3" className="bb-led" />
      <rect x="8" y="10" width="48" height="40" rx="12" className="bb-head" />
      <rect x="14" y="16" width="36" height="28" rx="7" className="bb-screen" />
      <g className="bb-eyes" fill={eye}>
        {mood === 'think'
          ? <><rect x="21" y="23" width="6" height="5" rx="2" /><rect x="37" y="23" width="6" height="5" rx="2" /></>
          : <><rect x="21" y="25" width="6" height="8" rx="2" /><rect x="37" y="25" width="6" height="8" rx="2" /></>}
      </g>
      <path d={mouth} className="bb-mouth" stroke={eye} fill={mood === 'party' ? eye : 'none'} />
      {mood === 'scan' && <rect x="14" y="16" width="36" height="2" className="bb-scan" fill="var(--cyan)" />}
      {mood === 'alert' && <text x="50" y="14" className="bb-mark" fill="var(--warn)">!</text>}
      {mood === 'think' && <text x="47" y="13" className="bb-mark" fill="var(--muted)">…</text>}
      <rect x="2" y="26" width="6" height="12" rx="3" className="bb-ear" />
      <rect x="56" y="26" width="6" height="12" rx="3" className="bb-ear" />
      <rect x="22" y="52" width="20" height="8" rx="4" className="bb-head" />
    </svg>
  );
}

/** One buddy message. `id` names the place it shows, so × hides it there until the page reloads. */
// v0.10: export default function Buddy({ id, msg, mood = 'happy', compact }: { id: string; msg: string; mood?: Mood; compact?: boolean }) {
/**
 * v0.11: on normal screens Bit lives in the floating button (see BitFab), so <Buddy> only hands it the message.
 * `compact` keeps the old inline bubble for the full-screen camera, where there is no floating button.
 */
export default function Buddy(p: { id: string; msg: string; mood?: Mood; compact?: boolean }) {
  useEffect(() => {
    if (p.compact) return;
    sayBit({ id: p.id, text: p.msg, mood: p.mood ?? 'happy' });
  }, [p.id, p.msg, p.mood, p.compact]);
  useEffect(() => () => clearBit(p.id), [p.id]);
  return p.compact ? <InlineBuddy {...p} /> : null;
}

function InlineBuddy({ id, msg, mood = 'happy', compact }: { id: string; msg: string; mood?: Mood; compact?: boolean }) {
  const look = useLook();
  const [tip, setTip] = useState<number | null>(null);
  const [, force] = useState(0);
  const [pop, setPop] = useState(0);
  useEffect(() => { setTip(null); setPop((p) => p + 1); }, [msg]);
  if (!look.buddy || hidden.has(id)) return null;
  const text = tip === null ? msg : TIPS[tip % TIPS.length];
  return (
    <div className={'buddy' + (compact ? ' compact' : '')} key={pop}>
      {/* v0.15a: <button className="buddy-face" onClick={() => setTip((t) => (t === null ? Math.floor(Math.random() * TIPS.length) : t + 1))} aria-label="Bit, the buddy bot: tap for a tip"> */}
      <button className="buddy-face" onClick={() => setTip((t) => (t === null ? Math.floor(Math.random() * TIPS.length) : t + 1))} aria-label="Nova, the buddy bot: tap for a tip">
        <Face mood={tip === null ? mood : 'think'} />
      </button>
      <div className="buddy-say" role="status">
        {/* v0.14: <span className="buddy-name">bit@bcs:~$</span> {text} */}
        {/* v0.15a: <span className="buddy-name"><span className="neon-only">bit@bcs:~$</span><span className="plain-only">Bit</span></span> {text} */}
        <span className="buddy-name"><span className="neon-only">nova@bcs:~$</span><span className="plain-only">Nova</span></span> {text}
      </div>
      {/* v0.15a: <button className="buddy-x" aria-label="Hide Bit here" onClick={() => { hidden.add(id); force((n) => n + 1); }}>×</button> */}
      <button className="buddy-x" aria-label="Hide Nova here" onClick={() => { hidden.add(id); force((n) => n + 1); }}>×</button>
    </div>
  );
}

/** A greeting for the time of day. */
export function hello(name?: string) {
  const h = new Date().getHours();
  const part = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return part + (name && name !== 'You' ? ', ' + name.split(' ')[0] : '');
}
