// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14: installing BCS as an app on the phone.
 * - Android (Chrome, Edge, Samsung Internet) and desktop Chrome/Edge: the browser offers a one-tap install
 *   (beforeinstallprompt). We keep that offer and show our own Install button, then a toast until the
 *   browser reports the app installed (appinstalled).
 * - iPhone and iPad (Safari): browsers there have no install API, so a short guide shows the three taps
 *   (Share, Add to Home Screen, Add).
 * - When running as the installed app, nothing is shown.
 * The capture must start before the first screen, so main.tsx imports this file early.
 */
import { useSyncExternalStore } from 'react';
import { toast } from '../ui/toast';

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
export type Platform = 'ios' | 'android' | 'desktop';
export interface InstallState { standalone: boolean; canPrompt: boolean; installed: boolean; platform: Platform; iosBrowser: 'safari' | 'other' | null }

const KEY = 'bcs.installed';
let deferred: BIPEvent | null = null;
let installedFlag = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
const subs = new Set<() => void>();
let snap: InstallState = compute();
function emit() { snap = compute(); subs.forEach((f) => f()); }

function platform(): Platform {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  // iPadOS reports itself as a Mac; a touch screen tells them apart
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.matchMedia?.('(display-mode: window-controls-overlay)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
function compute(): InstallState {
  const p = platform();
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  return {
    // v0.29: standalone: isStandalone(), canPrompt: !!deferred, installed: installedFlag || isStandalone(), platform: p,
    // v0.30: an install offer from the browser means BCS is not installed now, whatever was remembered
    standalone: isStandalone(), canPrompt: !!deferred, installed: isStandalone() || (installedFlag && !deferred), platform: p,
    iosBrowser: p === 'ios' ? (/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'other' : 'safari') : null
  };
}
function remember() { installedFlag = true; try { localStorage.setItem(KEY, '1'); } catch { /* storage blocked */ } }
/** v0.30: the browser keeps this page's storage when the app is uninstalled, so the old "installed" note is dropped */
function forget() { installedFlag = false; try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } }

if (typeof window !== 'undefined') {
  // v0.29: window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as BIPEvent; emit(); });
  // v0.30: the browser offers to install only when BCS is not installed: forget an old "installed" note (it was uninstalled)
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as BIPEvent; if (!isStandalone()) forget(); emit(); });
  window.addEventListener('appinstalled', () => {
    deferred = null; remember(); emit();
    toast({ id: 'install', tone: 'ok', text: 'BCS is installed. Open it from your home screen; links to BCS open the app where your phone allows.', ms: 9000 });
  });
  if (isStandalone()) remember();
}

/** Show the browser's install dialog, with a toast while the app is being added. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferred) return 'unavailable';
  const e = deferred;
  await e.prompt();
  const { outcome } = await e.userChoice;
  deferred = null; emit();
  if (outcome === 'accepted') toast({ id: 'install', text: 'Installing BCS on this phone…', progress: 'busy' });
  else toast({ id: 'install', tone: 'warn', text: 'Not installed. Install BCS so it opens like an app and keeps your data safer.', ms: 6000 });
  return outcome;
}

export function useInstall(): InstallState {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap, () => snap);
}
