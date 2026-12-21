// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.13: the theme switch. A button in the top bar of every screen shows the current look; tapping it opens a
 * picker with Neon Grid, Dark, Light and "Phone setting", each with a small preview. The first time the app
 * opens, Bit points at the button once so it is easy to find. The choice is kept on this phone.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import Sheet from './Sheet';
import { Face } from './Buddy';
import { THEMES, useLook, setLook, shownTheme, themeDef, type ThemeDef } from '../look';

/* open/close state shared by every place that can open the picker (top bar, menu, settings, Bit) */
let isOpen = false;
const subs = new Set<() => void>();
const setOpen = (v: boolean) => { isOpen = v; subs.forEach((f) => f()); };
export const openThemePicker = () => setOpen(true);
const useOpen = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => isOpen, () => isOpen);

const HINT_KEY = 'bcs.themeHint';
function hintSeen(): boolean { try { return localStorage.getItem(HINT_KEY) === '1'; } catch { return false; } }
function markHint() { try { localStorage.setItem(HINT_KEY, '1'); } catch { /* storage blocked */ } }

/** A tiny picture of a theme: its background, a card, an accent bar and lines of text. */
export function Swatch({ t, size = 'big' }: { t: ThemeDef; size?: 'big' | 'dot' }) {
  if (size === 'dot') {
    return <span className="tp-dot" style={{ background: t.sw.bg, borderColor: t.sw.accent, boxShadow: `inset 0 0 0 3px ${t.sw.bg}, inset 0 0 0 9px ${t.sw.accent}` }} aria-hidden="true" />;
  }
  return (
    <span className={'tp-sw' + (t.style === 'neon' ? ' neon' : '')} style={{ background: t.sw.bg }} aria-hidden="true">
      <span className="tp-sw-card" style={{ background: t.sw.card, borderColor: t.style === 'neon' ? t.sw.accent + '66' : 'transparent' }}>
        <span className="tp-sw-line" style={{ background: t.sw.text, width: '70%' }} />
        <span className="tp-sw-line" style={{ background: t.sw.text, width: '45%', opacity: 0.55 }} />
        <span className="tp-sw-btn" style={{ background: t.sw.accent }} />
      </span>
    </span>
  );
}

/** The button in the top bar: shows the current theme and opens the picker. */
export function ThemeButton() {
  useLook();
  const t = themeDef(shownTheme());
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (hintSeen()) return;
    const a = window.setTimeout(() => setHint(true), 900);
    const b = window.setTimeout(() => { setHint(false); markHint(); }, 9000);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
  }, []);
  const open = () => { setHint(false); markHint(); openThemePicker(); };
  return (
    <span className="tp-wrap">
      <button className="tp-btn" onClick={open} aria-label={'Theme: ' + t.label + '. Change the look'} title="Change the look">
        <Swatch t={t} size="dot" />
        <span className="tp-name">{t.label}</span>
        <span className="tp-caret" aria-hidden="true">▾</span>
      </button>
      {hint && (
        <button className="tp-hint" onClick={open}>
          <Face mood="happy" />
          {/* v0.14: <span>Pick your look here: Neon Grid, Dark or Light.</span> */}
          {/* v0.18: <span>Pick your look here: Cipher, Dark or Light.</span> */}
          <span>Pick your look here: Cipher, Dark, Navy or Light.</span>
        </button>
      )}
    </span>
  );
}

/** The picker itself; rendered once by the app shell. */
export function ThemePickerHost() {
  const open = useOpen();
  const look = useLook();
  const shown = shownTheme();
  const close = () => setOpen(false);
  const pick = (id: string) => { setLook({ theme: id }); };
  return (
    <Sheet open={open} title="Theme" onClose={close}>
      <div className="tp-list" role="radiogroup" aria-label="Theme">
        {THEMES.map((t) => (
          <button key={t.id} role="radio" aria-checked={look.theme === t.id} className={'tp-opt' + (look.theme === t.id ? ' on' : '')} onClick={() => pick(t.id)}>
            <Swatch t={t} />
            <span className="grow"><b>{t.label}</b><small>{t.desc}</small></span>
            <span className="tp-tick" aria-hidden="true">{look.theme === t.id ? '✓' : ''}</span>
          </button>
        ))}
        <button role="radio" aria-checked={look.theme === 'system'} className={'tp-opt' + (look.theme === 'system' ? ' on' : '')} onClick={() => pick('system')}>
          <span className="tp-sw tp-split" aria-hidden="true">
            <Swatch t={THEMES.find((x) => x.id === 'light')!} />
            <Swatch t={THEMES.find((x) => x.id === 'dark')!} />
          </span>
          <span className="grow"><b>Phone setting</b><small>Light or Dark, following your phone{look.theme === 'system' ? ' (now ' + themeDef(shown).label + ')' : ''}</small></span>
          <span className="tp-tick" aria-hidden="true">{look.theme === 'system' ? '✓' : ''}</span>
        </button>
      </div>
      <button className="btn primary wide" onClick={close}>Done</button>
    </Sheet>
  );
}
