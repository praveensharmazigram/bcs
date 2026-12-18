// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: Bit as a floating helper. The round button sits above the tab bar; a dot means Bit has something new to
 * say on this screen. Only important nudges (something missing, a scan, a celebration) peek out in a bubble, so
 * Bit never gets in the way. Tapping Bit opens a small chat with the screen's message, tips, quotes and quick
 * answers, and Bit reads his answers out loud with the phone's own offline voice (speaker button mutes him).
 */
import { useEffect, useRef, useState } from 'react';
import { useBitMsg } from '../bit';
import { useLook, setLook } from '../look';
import { Face, TIPS } from './Buddy';
import { openThemePicker } from './ThemePicker';
import { go } from '../router';
import { speak, hush, canSpeak } from '../speech';
import { randomQuote, MOOD_EMOJI } from '../../content/quotes';

/**
 * v0.15: Bit starts at the top right and can be dragged anywhere; the spot is kept on this phone.
 * His bubble and chat open on whichever side of him has room.
 */
const SIZE = 58, EDGE = 8, POS_KEY = 'bcs.bitPos';
type Pos = { x: number; y: number };
const clamp = (p: Pos): Pos => ({
  x: Math.min(Math.max(EDGE, p.x), window.innerWidth - SIZE - EDGE),
  y: Math.min(Math.max(EDGE, p.y), window.innerHeight - SIZE - EDGE)
});
const startPos = (): Pos => {
  try { const p = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null'); if (p && typeof p.x === 'number') return clamp(p); } catch { /* storage blocked */ }
  return clamp({ x: window.innerWidth - SIZE - 14, y: 112 });
};

/** places the bubble or chat next to Bit: below him when he is in the top half, above him otherwise */
function beside(p: Pos, gap: number): React.CSSProperties {
  const right = p.x + SIZE / 2 > window.innerWidth / 2;
  const top = p.y + SIZE / 2 < window.innerHeight / 2;
  return {
    left: right ? 'auto' : Math.max(EDGE, p.x), right: right ? Math.max(EDGE, window.innerWidth - p.x - SIZE) : 'auto',
    top: top ? p.y + SIZE + gap : 'auto', bottom: top ? 'auto' : window.innerHeight - p.y + gap
  };
}

interface Line { from: 'bit' | 'you'; text: string }

const HELP = 'I can read cards, QR codes and notes for you, all on this phone. Tap the Scan button to start, open a lead to see what is missing, or ask me for a tip.';
const PEEK_MOODS = new Set(['alert', 'scan', 'party']);

export default function BitFab() {
  const look = useLook();
  const msg = useBitMsg();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState('');
  const [peek, setPeek] = useState(false);
  const [log, setLog] = useState<Line[]>([]);
  const tipN = useRef(Math.floor(Math.random() * TIPS.length));
  const end = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Pos>(startPos);
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);

  // v0.15: while you scroll, type or tap around, Bit shrinks and waits in his corner (top right) so he never
  // covers what you are doing; a moment after you stop (and no box is being typed in) he goes back to his spot
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let t = 0;
    const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a as HTMLElement).isContentEditable); };
    const calm = () => { window.clearTimeout(t); t = window.setTimeout(() => { if (typing()) calm(); else setBusy(false); }, 2500); };
    const act = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('.bit-fab, .bit-panel, .bit-peek')) return;
      setBusy(true); setPeek(false); calm();
    };
    const evs = ['scroll', 'keydown', 'focusin', 'pointerdown', 'wheel', 'touchmove'];
    evs.forEach((n) => window.addEventListener(n, act, { capture: true, passive: true }));
    return () => { window.clearTimeout(t); evs.forEach((n) => window.removeEventListener(n, act, { capture: true })); };
  }, []);
  const home = clamp({ x: window.innerWidth - SIZE - 14, y: 112 });
  void home; // v0.16: no longer used: the small Nova stays in its own spot

  // keep Bit on screen when the phone turns or the window changes size
  useEffect(() => {
    const fit = () => setPos((p) => clamp(p));
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, sx: e.clientX, sy: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return; // a tap, not a drag yet
    d.moved = true;
    setPeek(false);
    setPos(clamp({ x: e.clientX - d.dx, y: e.clientY - d.dy }));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) { try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch { /* storage blocked */ } return; }
    setOpen((o) => !o);
  };
  const key = msg ? msg.id + '|' + msg.text : '';
  const fresh = !!msg && key !== seen;
  const deco = (t: string, mood = 'happy') => (look.fun ? (MOOD_EMOJI[mood] ?? '') + ' ' + t : t);

  // only important nudges peek out next to Bit for a moment
  // (waits a moment first, so a message that changes while a screen loads does not flash up)
  useEffect(() => {
    setPeek(false);
    if (!fresh || open || !msg || !PEEK_MOODS.has(msg.mood)) return;
    const t1 = window.setTimeout(() => setPeek(true), 700);
    const t2 = window.setTimeout(() => setPeek(false), 5200);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [key, fresh, open]); // eslint-disable-line react-hooks/exhaustive-deps

  // opening the panel starts a short chat with the screen's message; Bit says it out loud
  useEffect(() => {
    if (!open) { hush(); return; }
    setSeen(key); setPeek(false);
    const first = msg?.text ?? HELP;
    setLog((l) => (l.length && l[l.length - 1].text === first ? l : [...l.slice(-8), { from: 'bit', text: first }]));
    speak(first);
  }, [open, key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [log.length, open]);

  if (!look.buddy) return null;

  const ask = (q: string, a: string) => { setLog((l) => [...l.slice(-10), { from: 'you', text: q }, { from: 'bit', text: a }]); speak(a); };
  const tip = () => { tipN.current = (tipN.current + 1) % TIPS.length; return TIPS[tipN.current]; };

  return (
    <>
      {peek && msg && !open && (
        <button className={'bit-peek mood-' + msg.mood} style={beside(pos, 8)} onClick={() => setOpen(true)}>
          {/* v0.15: <span className="buddy-name">bit</span>{deco(msg.text, msg.mood)} */}
          <span className="buddy-name">Nova</span>{deco(msg.text, msg.mood)}
        </button>
      )}
      {/* v0.14: <button className={'bit-fab' + (fresh ? ' fresh' : '') + (open ? ' open' : '')} aria-label="Bit, the buddy bot: open tips" onClick={() => setOpen((o) => !o)}> */}
      {/* v0.15a: <button className={'bit-fab' + (fresh ? ' fresh' : '') + (open ? ' open' : '')} aria-label="Bit, the buddy bot: tap for tips, drag to move" */}
      <button className={'bit-fab' + (fresh ? ' fresh' : '') + (open ? ' open' : '')} aria-label="Nova, the buddy bot: tap for tips, drag to move"
        // v0.15: style={busy && !open && !drag.current ? { left: home.x, top: home.y } : { left: pos.x, top: pos.y }}
        // v0.16: the small Nova stays exactly where the normal one sits; it only shrinks in place
        style={{ left: pos.x, top: pos.y }} data-busy={busy && !open ? '' : undefined} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o); } }}>
        <Face mood={open ? 'happy' : msg?.mood ?? 'happy'} />
        {fresh && <span className="bit-dot" />}
      </button>
      {/* v0.15a: <div className="bit-panel" role="dialog" aria-label="Bit, the buddy bot" style={beside(pos, 10)}> */}
      {open && (
        <div className="bit-panel" role="dialog" aria-label="Nova, the buddy bot" style={beside(pos, 10)}>
          <div className="bit-head">
            {/* v0.14: <span className="mono">bit@bcs:~$ <span className="bit-on">● offline helper</span></span> */}
            {/* v0.15: the terminal-style name only in Neon Grid; Light and Dark just say Bit */}
            {/* v0.15a: <span className="mono bit-title"><span className="neon-only">bit@bcs:~$ </span><span className="plain-only">Bit </span><span className="bit-on">● offline helper</span></span> */}
            <span className="mono bit-title"><span className="neon-only">nova@bcs:~$ </span><span className="plain-only">Nova </span><span className="bit-on">● offline helper</span></span>
            {/* v0.15a: <button className="bs-x" aria-label={look.voice ? 'Mute Bit' : 'Let Bit speak'} title={look.voice ? 'Mute Bit' : 'Let Bit speak'} */}
            {canSpeak() && (
              <button className="bs-x" aria-label={look.voice ? 'Mute Nova' : 'Let Nova speak'} title={look.voice ? 'Mute Nova' : 'Let Nova speak'}
                onClick={() => { if (look.voice) hush(); setLook({ voice: !look.voice }); }}>{look.voice ? '🔊' : '🔇'}</button>
            )}
            <button className="bs-x" aria-label="Close" onClick={() => setOpen(false)}>×</button>
          </div>
          <div className="bit-log">
            {log.map((l, i) => <div key={i} className={'bit-line ' + l.from}>{l.from === 'bit' ? deco(l.text) : l.text}</div>)}
            <div ref={end} />
          </div>
          <div className="bit-quick">
            <button className="chip" onClick={() => ask('Another tip', tip())}>Another tip</button>
            {look.fun && <button className="chip" onClick={() => ask('A quote, please', randomQuote())}>A quote 🌿</button>}
            <button className="chip" onClick={() => ask('What can you do?', HELP)}>What can you do?</button>
            {msg && <button className="chip" onClick={() => ask('What needs me here?', msg.text)}>What needs me?</button>}
            {/* v0.13: the theme picker is one tap away from Bit too */}
            <button className="chip" onClick={() => { setOpen(false); openThemePicker(); }}>Change the look 🎨</button>
            <button className="chip" onClick={() => { setOpen(false); go('help'); }}>Help guide</button>
            <button className="chip" onClick={() => { setOpen(false); go('more'); }}>Open menu</button>
            {/* v0.15a: <button className="chip" onClick={() => { setOpen(false); setLook({ buddy: false }); }}>Hide Bit</button> */}
            <button className="chip" onClick={() => { setOpen(false); setLook({ buddy: false }); }}>Hide Nova</button>
          </div>
        </div>
      )}
    </>
  );
}

// v0.10: /**
// v0.10:  * v0.11: Bit as a floating helper. The round button sits above the tab bar; a dot means Bit has something new to
// v0.10:  * say on this screen, and new nudges peek out in a small bubble for a few seconds. Tapping Bit opens a small
// v0.10:  * chat-style panel with the screen's message, tips and quick answers. Everything is local and works offline.
// v0.10:  */
// v0.10: import { useEffect, useRef, useState } from 'react';
// v0.10: import { useBitMsg } from '../bit';
// v0.10: import { useLook, setLook } from '../look';
// v0.10: import { Face, TIPS } from './Buddy';
// v0.10: import { go } from '../router';
// v0.10: 
// v0.10: interface Line { from: 'bit' | 'you'; text: string }
// v0.10: 
// v0.10: const HELP = 'I can read cards, QR codes and notes for you, all on this phone. Tap the Scan button to start, open a lead to see what is missing, or ask me for a tip.';
// v0.10: 
// v0.10: export default function BitFab() {
// v0.10:   const look = useLook();
// v0.10:   const msg = useBitMsg();
// v0.10:   const [open, setOpen] = useState(false);
// v0.10:   const [seen, setSeen] = useState('');
// v0.10:   const [peek, setPeek] = useState(false);
// v0.10:   const [log, setLog] = useState<Line[]>([]);
// v0.10:   const tipN = useRef(Math.floor(Math.random() * TIPS.length));
// v0.10:   const end = useRef<HTMLDivElement>(null);
// v0.10:   const key = msg ? msg.id + '|' + msg.text : '';
// v0.10:   const fresh = !!msg && key !== seen;
// v0.10: 
// v0.10:   // a new nudge peeks out next to Bit for a moment
// v0.10:   useEffect(() => {
// v0.10:     if (!fresh || open) return;
// v0.10:     setPeek(true);
// v0.10:     const t = window.setTimeout(() => setPeek(false), 4500);
// v0.10:     return () => window.clearTimeout(t);
// v0.10:   }, [key, fresh, open]);
// v0.10: 
// v0.10:   // opening the panel starts a short chat with the screen's message
// v0.10:   useEffect(() => {
// v0.10:     if (!open) return;
// v0.10:     setSeen(key); setPeek(false);
// v0.10:     setLog((l) => {
// v0.10:       const first = msg?.text ?? HELP;
// v0.10:       return l.length && l[l.length - 1].text === first ? l : [...l.slice(-8), { from: 'bit', text: first }];
// v0.10:     });
// v0.10:   }, [open, key]); // eslint-disable-line react-hooks/exhaustive-deps
// v0.10: 
// v0.10:   useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [log.length, open]);
// v0.10: 
// v0.10:   if (!look.buddy) return null;
// v0.10: 
// v0.10:   const ask = (q: string, a: string) => setLog((l) => [...l.slice(-10), { from: 'you', text: q }, { from: 'bit', text: a }]);
// v0.10:   const tip = () => { tipN.current = (tipN.current + 1) % TIPS.length; return TIPS[tipN.current]; };
// v0.10: 
// v0.10:   return (
// v0.10:     <>
// v0.10:       {peek && msg && !open && (
// v0.10:         <button className={'bit-peek mood-' + msg.mood} onClick={() => setOpen(true)}>
// v0.10:           <span className="buddy-name">bit</span>{msg.text}
// v0.10:         </button>
// v0.10:       )}
// v0.10:       <button className={'bit-fab' + (fresh ? ' fresh' : '') + (open ? ' open' : '')} aria-label="Bit, the buddy bot: open tips" onClick={() => setOpen((o) => !o)}>
// v0.10:         <Face mood={open ? 'happy' : msg?.mood ?? 'happy'} />
// v0.10:         {fresh && <span className="bit-dot" />}
// v0.10:       </button>
// v0.10:       {open && (
// v0.10:         <div className="bit-panel" role="dialog" aria-label="Bit, the buddy bot">
// v0.10:           <div className="bit-head">
// v0.10:             <span className="mono">bit@bcs:~$ <span className="bit-on">● offline helper</span></span>
// v0.10:             <button className="bs-x" aria-label="Close" onClick={() => setOpen(false)}>×</button>
// v0.10:           </div>
// v0.10:           <div className="bit-log">
// v0.10:             {log.map((l, i) => <div key={i} className={'bit-line ' + l.from}>{l.text}</div>)}
// v0.10:             <div ref={end} />
// v0.10:           </div>
// v0.10:           <div className="bit-quick">
// v0.10:             <button className="chip" onClick={() => ask('Another tip', tip())}>Another tip</button>
// v0.10:             <button className="chip" onClick={() => ask('What can you do?', HELP)}>What can you do?</button>
// v0.10:             {msg && <button className="chip" onClick={() => ask('What needs me here?', msg.text)}>What needs me?</button>}
// v0.10:             <button className="chip" onClick={() => { setOpen(false); go('more'); }}>Open menu</button>
// v0.10:             <button className="chip" onClick={() => { setOpen(false); setLook({ buddy: false }); }}>Hide Bit</button>
// v0.10:           </div>
// v0.10:         </div>
// v0.10:       )}
// v0.10:     </>
// v0.10:   );
// v0.10: }
