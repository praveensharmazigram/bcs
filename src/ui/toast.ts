// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14: small messages that slide in at the top of the screen and go away by themselves, for progress
 * (installing, backing up) and results. A toast with progress stays until it is replaced or closed.
 */
import { useSyncExternalStore } from 'react';

export interface Toast { id: string; text: string; tone?: 'ok' | 'warn' | 'info'; progress?: number | 'busy'; action?: { label: string; run: () => void }; ms?: number }
let list: Toast[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const timers = new Map<string, number>();

/** Show (or replace, by id) a toast. Returns its id. */
export function toast(t: Omit<Toast, 'id'> & { id?: string }): string {
  const id = t.id ?? Math.random().toString(36).slice(2);
  list = [...list.filter((x) => x.id !== id), { ...t, id }].slice(-3);
  emit();
  window.clearTimeout(timers.get(id));
  const ms = t.ms ?? (t.progress !== undefined ? 0 : 4200);
  if (ms > 0) timers.set(id, window.setTimeout(() => closeToast(id), ms));
  return id;
}
export function closeToast(id: string) { list = list.filter((x) => x.id !== id); emit(); }
export function useToasts(): Toast[] {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => list, () => list);
}
