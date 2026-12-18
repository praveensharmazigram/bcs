// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14: is the phone online? Nothing in BCS waits for the internet; when it is there, extras run in the
 * background (app updates, finishing model downloads). This only reports the state for the top bar.
 */
import { useSyncExternalStore } from 'react';

const sub = (f: () => void) => { window.addEventListener('online', f); window.addEventListener('offline', f); return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); }; };
const get = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);
export function useOnline(): boolean { return useSyncExternalStore(sub, get, get); }
export function isOnline(): boolean { return get(); }
