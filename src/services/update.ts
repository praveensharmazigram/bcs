// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.19: "Check for update" in Setup. The app already looks for a new version when it comes back on screen and
 * every 30 minutes; this lets the owner ask right away after a release. A new version reloads the app by itself.
 */
import { APP_VERSION } from '../version'; // v0.35

let reg: ServiceWorkerRegistration | undefined;

export function rememberRegistration(r: ServiceWorkerRegistration | undefined) { reg = r; }

/** 'reloading' when a new version was found (the app restarts), 'latest' when this is already the newest, 'offline' or 'none' otherwise */
export async function checkForUpdate(): Promise<'reloading' | 'latest' | 'offline' | 'none'> {
  if (!navigator.onLine) return 'offline';
  if (!reg) return 'none';
  await reg.update().catch(() => undefined);
  if (reg.installing || reg.waiting) {
    // the new version takes over and the page reloads; reload here too in case the browser waits
    window.setTimeout(() => location.reload(), 2500);
    return 'reloading';
  }
  // v0.35: the saved copy may be old even when no new worker shows up: compare with the live version
  const live = await liveVersion();
  if (live && live !== APP_VERSION) { try { sessionStorage.removeItem('bcs.updateTried'); } catch { /* blocked */ } void autoUpdate(); return 'reloading'; }
  return 'latest';
}

/*
 * v0.35: the app looks at the live version every time it opens or comes back on screen. A saved (offline) copy
 * used to keep showing an old version until every tab was closed; now a newer live version is fetched and the
 * app restarts into it by itself, with a small "Updating" bar meanwhile.
 */

type UpdateState = { updating: false } | { updating: true; to: string };
let state: UpdateState = { updating: false };
const listeners = new Set<(s: UpdateState) => void>();
const setState = (s: UpdateState) => { state = s; listeners.forEach((f) => f(s)); };
export const updateState = () => state;
export function onUpdateState(f: (s: UpdateState) => void) { listeners.add(f); return () => { listeners.delete(f); }; }

/** the version on the live site (version.json is never saved for offline, and ?t= skips any browser copy) */
export async function liveVersion(): Promise<string | null> {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const v = (await r.json())?.version;
    return typeof v === 'string' ? v : null;
  } catch { return null; }
}

let busy = false;
let reloading = false;
const reloadOnce = () => { if (!reloading) { reloading = true; location.reload(); } };

/** checks the live version and, when it differs from this copy, fetches it and restarts the app */
export async function autoUpdate(): Promise<void> {
  if (busy || !navigator.onLine) return;
  busy = true;
  try {
    const live = await liveVersion();
    if (!live || live === APP_VERSION) return;
    // tried once already for this version and still on the old copy: do not loop, try again next time the app opens
    const key = 'bcs.updateTried';
    try { if (sessionStorage.getItem(key) === live) return; sessionStorage.setItem(key, live); } catch { /* blocked */ }
    setState({ updating: true, to: live });
    if (!reg) { reloadOnce(); return; }
    // the new copy takes over (it skips waiting), then the page restarts into it
    navigator.serviceWorker?.addEventListener('controllerchange', reloadOnce, { once: true });
    await reg.update().catch(() => undefined);
    const sw = reg.installing ?? reg.waiting;
    if (!sw) { reloadOnce(); return; } // nothing new to install: a plain restart picks up the new page
    sw.addEventListener('statechange', () => { if (sw.state === 'activated') reloadOnce(); if (sw.state === 'redundant') setState({ updating: false }); });
    // safety net: a slow phone may take a while to download; restart anyway after 60 s
    window.setTimeout(reloadOnce, 60_000);
  } finally { busy = false; }
}
