// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: a dropdown you can type into: typing narrows the list, tap or Enter picks.
 * Looks the same on every phone (the phone's own picker differs by device and cannot be searched).
 * A typed value that matches a choice (any case) becomes that choice; with allowNew a new value is kept as typed.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

// Colour dots for the CRM's usual values (shown only when a value matches; other values get no dot)
const DOTS: Record<string, string> = {
  hot: '#e5484d', warm: '#f08c1a', cool: '#1e88e5', cold: '#1e88e5', dead: '#6b6f76',
  partnership: '#64b5f6', 'direct client': '#5cb85c', 'partner client': '#1b7a8c'
};
export const dotFor = (v?: string) => (v ? DOTS[v.trim().toLowerCase()] : undefined);

const norm = (s: string) => s.trim().toLowerCase();

export default function Combo({ value, options, onChange, allowNew = false, placeholder, id, disabled }: {
  value?: string; options: string[]; onChange: (v: string) => void; allowNew?: boolean; placeholder?: string; id?: string; disabled?: boolean;
}) {
  const [text, setText] = useState(value ?? '');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const justPicked = useRef(false); // a pick is followed by a blur that must not undo it
  const [up, setUp] = useState(false); // open upward when there is no room below
  useEffect(() => { if (!open) setText(value ?? ''); }, [value, open]);

  const shown = useMemo(() => {
    const all = value && !options.some((o) => norm(o) === norm(value)) ? [...options, value] : options;
    const q = norm(text);
    if (!q || norm(text) === norm(value ?? '')) return all;
    const starts = all.filter((o) => norm(o).startsWith(q));
    return [...starts, ...all.filter((o) => !starts.includes(o) && norm(o).includes(q))];
  }, [options, text, value]);

  useEffect(() => { listRef.current?.querySelectorAll('[role=option]')[hi]?.scrollIntoView({ block: 'nearest' }); }, [hi]);

  function pick(v: string) { justPicked.current = true; setText(v); setOpen(false); if (v !== (value ?? '')) onChange(v); }
  function commit() {
    if (justPicked.current) { justPicked.current = false; return; }
    const t = text.trim();
    if (!t) { pick(''); return; }
    const hit = options.find((o) => norm(o) === norm(t));
    if (hit) pick(hit);
    else if (allowNew) pick(t);
    else { setText(value ?? ''); setOpen(false); }
  }

  const exact = options.some((o) => norm(o) === norm(text));
  const dot = dotFor(open ? undefined : value);
  return (
    <div className={'combo' + (open ? ' open' : '') + (up ? ' up' : '')}>
      {dot && <i className="combo-dot" style={{ background: dot }} />}
      <input
        id={id} value={text} placeholder={placeholder ?? 'Type or pick'} disabled={disabled} autoComplete="off"
        role="combobox" aria-expanded={open} aria-autocomplete="list" className={dot ? 'has-dot' : ''}
        onFocus={(e) => { justPicked.current = false; const b = e.target.getBoundingClientRect(); setUp(innerHeight - b.bottom < 300 && b.top > innerHeight - b.bottom); setOpen(true); setHi(0); e.target.select(); }}
        onChange={(e) => { justPicked.current = false; setText(e.target.value); setOpen(true); setHi(0); }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, shown.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (exact || !shown[hi] || norm(text) === norm(value ?? '')) commit(); else pick(shown[hi]); (e.target as HTMLInputElement).blur(); }
          else if (e.key === 'Escape') { setText(value ?? ''); setOpen(false); }
        }}
      />
      <button type="button" className="combo-arrow" tabIndex={-1} aria-label="Show choices" disabled={disabled}
        onMouseDown={(e) => { e.preventDefault(); const inp = (e.currentTarget.previousSibling as HTMLInputElement); if (open) { inp.blur(); } else inp.focus(); }}>▾</button>
      {open && (
        <ul className="combo-list" role="listbox" ref={listRef} onClick={(e) => e.preventDefault()}>
          {value && <li className="combo-clear" onMouseDown={(e) => { e.preventDefault(); pick(''); }}>— clear —</li>}
          {shown.map((o, i) => (
            <li key={o} role="option" aria-selected={o === value} className={(i === hi ? 'hi ' : '') + (o === value ? 'on' : '')}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setHi(i)}>
              {dotFor(o) && <i className="combo-dot in" style={{ background: dotFor(o) }} />}{o}
            </li>
          ))}
          {allowNew && text.trim() && !exact && norm(text) !== norm(value ?? '') && <li className="combo-new" onMouseDown={(e) => { e.preventDefault(); pick(text.trim()); }}>+ Use "{text.trim()}"</li>}
          {!shown.length && !allowNew && <li className="combo-none">No match</li>}
        </ul>
      )}
    </div>
  );
}

/**
 * v0.15: lists of 2–4 values show as tap buttons (one choice, like radio buttons) for a quick pick;
 * longer lists use the searchable dropdown. Tapping the chosen one again clears it.
 */
export function QuickPick({ value, options, onChange, allowNew, placeholder, label }: {
  value?: string; options: string[]; onChange: (v: string) => void; allowNew?: boolean; placeholder?: string; label: string;
}) {
  const all = value && !options.some((o) => norm(o) === norm(value)) ? [...options, value] : options;
  if (all.length < 2 || all.length > 4) return <Combo value={value} options={options} onChange={onChange} allowNew={allowNew} placeholder={placeholder} />;
  return (
    <div className="quick-pick" role="radiogroup" aria-label={label}>
      {all.map((o) => {
        const on = norm(o) === norm(value ?? '');
        return (
          <button key={o} type="button" role="radio" aria-checked={on} className={'qp' + (on ? ' on' : '')}
            onClick={(e) => { e.preventDefault(); onChange(on ? '' : o); }}>
            {dotFor(o) && <i className="combo-dot" style={{ background: dotFor(o) }} />}{o}
          </button>
        );
      })}
    </div>
  );
}
