// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: the Home quote card. A new quote slides up every few seconds and the card floats gently.
 * Tap or swipe left for the next quote, swipe right for the one before, press and hold to pause.
 * Quotes come in a shuffled order that does not repeat until all have been shown (kept on this phone).
 * Categories are picked in Settings › Look and feel. The share button makes a PNG of the card.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLook } from '../look';
import { quotePool } from '../../content/quotes';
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

export default function QuoteCard() {
  const look = useLook();
  const pool = useMemo(() => quotePool(look.quoteCats), [(look.quoteCats ?? []).join(',')]);
  const [st, setSt] = useState(loadPos);
  const [dir, setDir] = useState<1 | -1>(1);
  const [held, setHeld] = useState(false);
  const order = useMemo(() => shuffled(pool.length, st.seed), [pool.length, st.seed]);
  const ref = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; t: number } | null>(null);

  const step = (d: 1 | -1) => {
    setDir(d);
    setSt((s) => {
      let pos = s.pos + d, seed = s.seed;
      if (pos >= pool.length) { pos = 0; seed = Math.floor(Math.random() * 1e9); } // all shown: a new order
      if (pos < 0) pos = 0;
      const next = { seed, pos };
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
      return next;
    });
  };

  useEffect(() => {
    if (held) return;
    const t = window.setInterval(() => { if (!document.hidden) step(1); }, EVERY_MS);
    return () => window.clearInterval(t);
  }, [held, pool.length, st.pos]);

  if (!pool.length) return null;
  const q = pool[order[Math.min(st.pos, pool.length - 1)] ?? 0];

  return (
    <div ref={ref} className={'thought qcard' + (held ? ' held' : '')} aria-label="Quote" aria-live="polite"
      onPointerDown={(e) => { press.current = { x: e.clientX, y: e.clientY, t: Date.now() }; setHeld(true); }}
      onPointerUp={(e) => {
        const p = press.current; press.current = null; setHeld(false);
        if (!p || (e.target as Element).closest('.no-capture')) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
        else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - p.t < 350) step(1);
      }}
      onPointerCancel={() => { press.current = null; setHeld(false); }}>
      <span className="thought-leaf" aria-hidden="true">🌿</span>
      <span className="grow qc-body">
        <span className="path">{label(q.cat).toLowerCase()} · {st.pos + 1}/{pool.length}</span>
        <span key={st.seed + ':' + st.pos} className={'qc-slide ' + (dir > 0 ? 'up' : 'down')}>
          <span className="thought-t">{q.text}</span>
          {q.author && <span className="qc-author">— {q.author}</span>}
        </span>
        <span key={'bar' + st.pos + (held ? 'h' : '')} className={'qc-bar no-capture' + (held ? ' paused' : '')} style={{ animationDuration: EVERY_MS + 'ms' }} />
      </span>
      <span className="qc-side">
        <span className="thought-flower" aria-hidden="true">🌸</span>
        <ShareImage target={ref} name={'quote ' + (q.author || 'bcs')} label="Share this quote as a picture" />
      </span>
    </div>
  );
}
