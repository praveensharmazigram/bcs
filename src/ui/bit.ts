// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: what Bit, the buddy bot, wants to say on the screen you are on. Screens publish one message here
 * (through <Buddy>), and the floating Bit button shows it, so Bit no longer takes space inside each screen.
 */
import { useSyncExternalStore } from 'react';
import type { Mood } from './components/Buddy';

export interface BitMsg { id: string; text: string; mood: Mood }
let cur: BitMsg | null = null;
const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());

export function sayBit(m: BitMsg) {
  if (cur && cur.id === m.id && cur.text === m.text && cur.mood === m.mood) return;
  cur = m; ping();
}
export function clearBit(id: string) {
  if (cur?.id === id) { cur = null; ping(); }
}
export function useBitMsg(): BitMsg | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => cur, () => cur);
}
