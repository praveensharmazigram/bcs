// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: demo mode inside the real app. Starting the demo switches the app to a separate sample database
 * ('bcs-demo'), so the user's own leads are never touched; exiting deletes the sample database and goes back
 * to the real one. The preview build (DEMO) is always sample data, so there the tour simply starts.
 */
import { DEMO } from './flag';

const FLAG = 'bcs.demo';
const TOUR = 'bcs.tour';
export const DEMO_DB = 'bcs-demo';

function read(k: string) { try { return localStorage.getItem(k); } catch { return null; } }
function write(k: string, v: string | null) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage blocked */ } }

/** True while the real app runs on the sample database. */
export function inDemoMode(): boolean { return !DEMO && read(FLAG) === '1'; }
/** True for the preview build and for demo mode: sample data is on screen. */
export function onSampleData(): boolean { return DEMO || inDemoMode(); }

/** Database name to open: the sample one in demo mode, else the user's own. */
export function dbName(normal: string): string { return inDemoMode() ? DEMO_DB : normal; }

export function startDemo() {
  write(TOUR, '1');
  if (DEMO) return; // the preview already has sample data; the tour starts on the next check
  write(FLAG, '1');
  location.hash = '#/';
  location.reload();
}

export async function exitDemo() {
  write(TOUR, null);
  if (DEMO) return;
  write(FLAG, null);
  try {
    const { db } = await import('../db/schema');
    db.close();
    indexedDB.deleteDatabase(DEMO_DB);
  } catch { /* the sample database is removed on the next start instead */ }
  location.hash = '#/';
  location.reload();
}

/** The guided tour was asked for (start of the demo). Reading it clears it. */
export function takeTourRequest(): boolean {
  const r = read(TOUR) === '1';
  if (r) write(TOUR, null);
  return r;
}
