// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.19: "Check for update" in Setup. The app already looks for a new version when it comes back on screen and
 * every 30 minutes; this lets the owner ask right away after a release. A new version reloads the app by itself.
 */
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
  return 'latest';
}
