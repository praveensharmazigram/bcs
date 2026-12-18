// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: the Home quote card. A new quote slides up every few seconds and the card floats gently.
 * Tap or swipe left for the next quote, swipe right for the one before, press and hold to pause.
 * Quotes come in a shuffled order that does not repeat until all have been shown (kept on this phone).
 * Categories are picked in Settings › Look and feel. The share button makes a PNG of the card.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLook } from '../look';
import { quotePool, DECOR } from '../../content/quotes';
import { QUOTE_CATEGORIES } from '../../content/famousQuotes';
import { ShareImage } from './ShareImage';

const EVERY_MS = 9000;
const KEY = 'bcs.quotePos';

/** A fixed shuffle for a seed, so the order survives a reload. */
function shuffled(n: number, seed: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  let t = seed >>> 0;
  const rnd = () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function loadPos(): { seed: number; pos: number } {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if (typeof v.seed === 'number' && typeof v.pos === 'number') return v; } catch { /* first time */ }
  return { seed: Math.floor(Math.random() * 1e9), pos: 0 };
}
const label = (cat: string) => QUOTE_CATEGORIES.find(([k]) => k === cat)?.[1] ?? cat;

// v0.16: just for looks: a random quote each time, no count, no progress line, no share button.
const randomIndex = (n: number, not: number) => {
  if (n < 2) return 0;
  let i = not;
  while (i === not) i = Math.floor(Math.random() * n);
  return i;
};
void shuffled; void loadPos; void KEY; void ShareImage; // v0.16: kept for the old order-based card below

/** v0.17: the quote without the emoji some quotes end with (🌿, 🌸 ...) */
const plainText = (s: string) => s.replace(/[\s\p{Extended_Pictographic}\u200d\ufe0f]+$/u, '').trim();
// v0.19: every quote gets its own emoji (the one it ends with, or one picked from its text), shown big and popping in;
// it changes with each quote, so nothing is fixed on the card
const endEmoji = (s: string) => s.match(/[\p{Extended_Pictographic}][\u200d\ufe0f\p{Extended_Pictographic}]*\s*$/u)?.[0].trim();
const emojiFor = (s: string) => {
  const own = endEmoji(s);
  if (own) return own;
  let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return DECOR[h % DECOR.length];
};
// v0.19: famous quotes (with an author) come up more often than the app's own lines; those are signed by Nova
const FAMOUS_SHARE = 0.6;
const pickNext = (pool: { author?: string }[], not: number) => {
  const authored = pool.map((q, i) => (q.author ? i : -1)).filter((i) => i >= 0 && i !== not);
  if (authored.length && Math.random() < FAMOUS_SHARE) return authored[Math.floor(Math.random() * authored.length)];
  return randomIndex(pool.length, not);
};

export default function QuoteCard() {
  const look = useLook();
  const pool = useMemo(() => quotePool(look.quoteCats), [(look.quoteCats ?? []).join(',')]);
  // v0.15: const [st, setSt] = useState(loadPos);
  // v0.16: the quotes shown so far, so a swipe right can go back one
  // v0.16: const [st, setSt] = useState(() => ({ seen: [randomIndex(Math.max(pool.length, 1), -1)], pos: 0 }));
  const [st, setSt] = useState(() => ({ seen: [pickNext(pool, -1)], pos: 0 }));
  // v0.19: how far the finger has dragged the card sideways (the card follows it)
  const [drag, setDrag] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [held, setHeld] = useState(false);
  // v0.15: const order = useMemo(() => shuffled(pool.length, st.seed), [pool.length, st.seed]);
  const ref = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; t: number } | null>(null);

  // v0.15: const step = (d: 1 | -1) => {
  // v0.15:   setDir(d);
  // v0.15:   setSt((s) => {
  // v0.15:     let pos = s.pos + d, seed = s.seed;
  // v0.15:     if (pos >= pool.length) { pos = 0; seed = Math.floor(Math.random() * 1e9); } // all shown: a new order
  // v0.15:     if (pos < 0) pos = 0;
  // v0.15:     const next = { seed, pos };
  // v0.15:     try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  // v0.15:     return next;
  // v0.15:   });
  // v0.15: };
  const step = (d: 1 | -1) => {
    setDir(d);
    setSt((s) => {
      if (d < 0) return s.pos > 0 ? { ...s, pos: s.pos - 1 } : s;
      if (s.pos < s.seen.length - 1) return { ...s, pos: s.pos + 1 };
      // v0.16: const seen = [...s.seen, randomIndex(pool.length, s.seen[s.pos])].slice(-20);
      const seen = [...s.seen, pickNext(pool, s.seen[s.pos])].slice(-20); // a short history is enough
      return { seen, pos: seen.length - 1 };
    });
  };

  useEffect(() => {
    if (held) return;
    const t = window.setInterval(() => { if (!document.hidden) step(1); }, EVERY_MS);
    return () => window.clearInterval(t);
  }, [held, pool.length, st.pos, st.seen.length]);

  if (!pool.length) return null;
  // v0.15: const q = pool[order[Math.min(st.pos, pool.length - 1)] ?? 0];
  const q = pool[Math.min(st.seen[st.pos] ?? 0, pool.length - 1)];

  return (
    <div ref={ref} className={'thought qcard' + (held ? ' held' : '')} aria-label="Quote" aria-live="polite"
      // v0.19: the card follows the finger sideways and tilts a little; let go past 50 px for the next or last quote
      style={drag ? { transform: `translateX(${drag}px) rotate(${drag * 0.03}deg)`, transition: 'none' } : undefined}
      onPointerDown={(e) => { press.current = { x: e.clientX, y: e.clientY, t: Date.now() }; setHeld(true); }}
      onPointerMove={(e) => { const p = press.current; if (p && Math.abs(e.clientX - p.x) > Math.abs(e.clientY - p.y)) setDrag((e.clientX - p.x) * 0.6); }}
      onPointerUp={(e) => {
        const p = press.current; press.current = null; setHeld(false); setDrag(0);
        if (!p || (e.target as Element).closest('.no-capture')) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
        else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - p.t < 350) step(1);
      }}
      onPointerCancel={() => { press.current = null; setHeld(false); setDrag(0); }}>
      {/* v0.16: <span className="thought-leaf" aria-hidden="true">🌿</span> — v0.17: no fixed leaf or flower, only the quote */}
      <span key={'e' + st.seen.length + ':' + st.pos} className="qc-emoji" aria-hidden="true">{emojiFor(q.text)}</span>
      <span className="grow qc-body">
        <span className="qc-mark" aria-hidden="true">“</span>
        {/* v0.15: <span className="path">{label(q.cat).toLowerCase()} · {st.pos + 1}/{pool.length}</span> */}
        {/* v0.16: <span className="path">{label(q.cat).toLowerCase()}</span> */}
        {/* v0.17: no category line above the quote, only the quote */}
        {/* v0.15: <span key={st.seed + ':' + st.pos} className={'qc-slide ' + (dir > 0 ? 'up' : 'down')}> */}
        {/* v0.17: <span key={st.seen.length + ':' + st.pos} className={'qc-slide ' + (dir > 0 ? 'up' : 'down')}> */}
        <span key={st.seen.length + ':' + st.pos} className={'qc-slide ' + (dir > 0 ? 'next' : 'prev')}>
          {/* v0.16: <span className="thought-t">{q.text}</span> */}
          <span className="thought-t">{plainText(q.text)}</span>
          {/* v0.17: {q.author && <span className="qc-author">— {q.author}</span>} */}
          <span className="qc-author">— {q.author || 'Nova'}</span>
        </span>
        {/* v0.15: <span key={'bar' + st.pos + (held ? 'h' : '')} className={'qc-bar no-capture' + (held ? ' paused' : '')} style={{ animationDuration: EVERY_MS + 'ms' }} /> */}
      </span>
      {/* v0.16: <span className="qc-side"><span className="thought-flower" aria-hidden="true">🌸</span></span> */}
      <span className="qc-hint" aria-hidden="true">tap · swipe</span>
      {/* v0.15: <ShareImage target={ref} name={'quote ' + (q.author || 'bcs')} label="Share this quote as a picture" /> */}
    </div>
  );
}
