// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14: notifications on this phone, for: a backup that is due, scans that finished reading while BCS was in
 * the background, a teammate's changes arriving, and follow-up dates found in notes.
 * They are local notifications: BCS shows them itself, with no server. So they appear while BCS is open or
 * running in the background; a phone that has closed the app gets them the next time it opens.
 * When notifications are not allowed, the same message shows as a toast inside the app.
 */
import { useSyncExternalStore } from 'react';
import { toast } from '../ui/toast';

export type NotifyKind = 'backup' | 'scans' | 'team' | 'followup';
export interface NotifyPrefs { backup: boolean; scans: boolean; team: boolean; followup: boolean }
const KEY = 'bcs.notify';
let prefs: NotifyPrefs = { backup: true, scans: true, team: true, followup: true };
try { const r = localStorage.getItem(KEY); if (r) prefs = { ...prefs, ...JSON.parse(r) }; } catch { /* storage blocked */ }
const subs = new Set<() => void>();
export function getNotifyPrefs() { return prefs; }
export function setNotifyPrefs(p: Partial<NotifyPrefs>) {
  prefs = { ...prefs, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage blocked */ }
  subs.forEach((f) => f());
}
export function useNotifyPrefs(): NotifyPrefs { return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getNotifyPrefs, getNotifyPrefs); }

export function notifySupported(): boolean { return typeof window !== 'undefined' && 'Notification' in window; }
export function notifyPermission(): NotificationPermission | 'unsupported' { return notifySupported() ? Notification.permission : 'unsupported'; }

export async function askNotifyPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notifySupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try { return await Notification.requestPermission(); } catch { return Notification.permission; }
}

/** Show a notification (or, if not allowed or BCS is on screen, a toast). tag stops the same one repeating. */
export async function notify(kind: NotifyKind, title: string, body: string, opts: { tag?: string; url?: string; force?: boolean } = {}) {
  if (!prefs[kind]) return;
  const visible = typeof document !== 'undefined' && document.visibilityState === 'visible';
  if ((!visible || opts.force) && notifyPermission() === 'granted') {
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      const o: NotificationOptions = { body, tag: opts.tag ?? kind, icon: './icon-192.png', badge: './icon-192.png', data: { url: opts.url ?? './' } };
      if (reg) await reg.showNotification(title, o); else new Notification(title, o);
      return;
    } catch { /* fall back to a toast */ }
  }
  toast({ id: opts.tag ?? kind, text: title + '. ' + body, tone: kind === 'backup' ? 'warn' : 'info', ms: 7000,
    action: opts.url ? { label: 'Open', run: () => { location.hash = opts.url!.replace(/^\.?\/?#?/, '#'); } } : undefined });
}

/** Remember what was already announced, so one follow-up or backup reminder is not repeated all day. */
const told = new Map<string, string>();
export function onceToday(key: string): boolean {
  const k = 'bcs.told.' + key, today = new Date().toDateString();
  if (told.get(k) === today) return false;
  told.set(k, today);
  try { if (localStorage.getItem(k) === today) return false; localStorage.setItem(k, today); } catch { /* storage blocked: the in-memory note above still stops repeats */ }
  return true;
}
