// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14: BCS gets to know how you work, on this phone only.
 *
 * This is personalisation, not model training: BCS keeps simple counts of what you do and uses them next time.
 *  - Card fixes: when you change a field that a scan filled (say "Acme Pvt" to "Acme Private Limited"), the same
 *    reading on a later card is corrected for you.
 *  - Your common values: companies, titles, events, lead quality and opportunity types you use most come first.
 *  - Your phrases: short phrases you write often in notes are offered as one-tap chips.
 *  - Voice words: words you correct in transcripts ("bee see ess" to "BCS") are corrected in later transcripts.
 * Everything is kept in this browser (table kv, key 'learn'); it is not synced or exported, and Settings can reset it.
 */
import { useEffect, useState } from 'react';
import { db } from '../db/schema';
import type { Lead } from '../db/types';

interface Fix { to: string; n: number }
export interface Learned {
  fixes: Record<string, Record<string, Fix>>;
  values: Record<string, Record<string, number>>;
  phrases: Record<string, number>;
  words: Record<string, Fix>;
  used: { fixes: number; words: number };
}
const KEY = 'learn';
const FIX_FIELDS = ['fullName', 'firstName', 'lastName', 'title', 'company', 'department'] as const;
const VALUE_FIELDS = ['company', 'title', 'eventName', 'leadQuality', 'opportunityType'] as const;
const blank = (): Learned => ({ fixes: {}, values: {}, phrases: {}, words: {}, used: { fixes: 0, words: 0 } });

let cache: Learned | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export async function learned(): Promise<Learned> {
  if (cache) return cache;
  try { cache = { ...blank(), ...((await db.kv.get(KEY))?.value as Learned | undefined) }; } catch { cache = blank(); }
  return cache;
}
function persist() {
  clearTimeout(timer);
  timer = setTimeout(() => { if (cache) void db.kv.put({ key: KEY, value: cache }).catch(() => undefined); listeners.forEach((f) => f()); }, 300);
}
export function onLearn(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
/** Cap each list so the store stays small: keep the most used. */
function trim<T>(o: Record<string, T>, n: number, score: (v: T) => number) {
  const keys = Object.keys(o);
  if (keys.length <= n) return;
  keys.sort((a, b) => score(o[a]) - score(o[b])).slice(0, keys.length - n).forEach((k) => delete o[k]);
}

/** Split a note into short phrases worth offering again (3 to 40 characters, not just a number). */
export function phrasesOf(text: string): string[] {
  return text.split(/[\n.;!?]+|,\s+/).map((p) => p.trim().replace(/\s+/g, ' ')).filter((p) => p.length >= 3 && p.length <= 40 && /[a-z]/i.test(p) && p.split(' ').length <= 6);
}

/** Called when a lead is saved. scanned = the fields the scan filled in, if the lead came from a scan. */
export async function learnFromLead(saved: Partial<Lead>, scanned?: Partial<Lead>, note?: string) {
  const L = await learned();
  if (scanned) {
    for (const f of FIX_FIELDS) {
      const a = str(scanned[f]), b = str(saved[f]);
      if (!a || !b || a === b) continue;
      const m = (L.fixes[f] ??= {});
      const k = a.toLowerCase();
      m[k] = m[k]?.to === b ? { to: b, n: m[k].n + 1 } : { to: b, n: 1 };
      trim(m, 200, (x) => x.n);
    }
  }
  for (const f of VALUE_FIELDS) {
    const v = str(saved[f]);
    if (!v) continue;
    const m = (L.values[f] ??= {});
    m[v] = (m[v] ?? 0) + 1;
    trim(m, 150, (x) => x);
  }
  if (note) learnPhrases(note, L);
  persist();
}
function learnPhrases(note: string, L: Learned) {
  // v0.14: "Send brochure" and "send brochure" count as one phrase (kept as first written)
  const keyOf = new Map(Object.keys(L.phrases).map((k) => [k.toLowerCase(), k]));
  for (const p of new Set(phrasesOf(note).map((x) => keyOf.get(x.toLowerCase()) ?? x))) { L.phrases[p] = (L.phrases[p] ?? 0) + 1; keyOf.set(p.toLowerCase(), p); }
  trim(L.phrases, 300, (x) => x);
}
export async function learnFromNote(note: string) { learnPhrases(note, await learned()); persist(); }

/** Corrects scanned fields the way you corrected the same reading before. Returns the names of fields changed. */
export async function applyFixes(fields: Partial<Lead>): Promise<{ fields: Partial<Lead>; changed: string[] }> {
  const L = await learned();
  const out: Partial<Lead> = { ...fields };
  const changed: string[] = [];
  for (const f of FIX_FIELDS) {
    const v = str(out[f]);
    const fix = v ? L.fixes[f]?.[v.toLowerCase()] : undefined;
    if (fix && fix.to !== v) { (out as Record<string, unknown>)[f] = fix.to; changed.push(f); }
  }
  if (changed.length) { L.used.fixes += changed.length; persist(); }
  return { fields: out, changed };
}

/** Your most used values for a field, most used first. */
export function topValues(L: Learned | null, field: string, n = 8): string[] {
  const m = L?.values[field] ?? {};
  return Object.keys(m).sort((a, b) => m[b] - m[a]).slice(0, n);
}
/** Phrases you write often (used at least twice), leaving out any already in the text. */
export function topPhrases(L: Learned | null, current = '', n = 6): string[] {
  const m = L?.phrases ?? {};
  const have = current.toLowerCase();
  return Object.keys(m).filter((p) => m[p] >= 2 && !have.includes(p.toLowerCase())).sort((a, b) => m[b] - m[a]).slice(0, n);
}
/** Orders a fixed list (such as quality chips) by how often you pick each, keeping unused ones in place after. */
export function byUse(L: Learned | null, field: string, list: string[]): string[] {
  const m = L?.values[field] ?? {};
  return [...list].sort((a, b) => (m[b] ?? 0) - (m[a] ?? 0));
}

const words = (t: string) => t.split(/\s+/).filter(Boolean);
const bare = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
/** Learns word fixes from an edited transcript (where the word count stayed the same, so words line up). */
export async function learnTranscript(before: string, after: string) {
  const a = words(before), b = words(after);
  if (!before.trim() || a.length !== b.length || a.length > 400) return;
  const L = await learned();
  let any = false;
  a.forEach((w, i) => {
    const x = bare(w), y = b[i].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (x.length < 2 || !y || x === y.toLowerCase()) return;
    L.words[x] = L.words[x]?.to === y ? { to: y, n: L.words[x].n + 1 } : { to: y, n: 1 };
    any = true;
  });
  if (any) { trim(L.words, 300, (x) => x.n); persist(); }
}
/** Applies your word fixes to a new transcript. */
export async function applyTranscript(text: string): Promise<string> {
  const L = await learned();
  if (!Object.keys(L.words).length) return text;
  let n = 0;
  const out = text.replace(/[\p{L}\p{N}']+/gu, (w) => { const f = L.words[w.toLowerCase()]; if (f) { n++; return f.to; } return w; });
  if (n) { L.used.words += n; persist(); }
  return out;
}

export function learnStats(L: Learned | null) {
  const count = (o: Record<string, unknown>) => Object.keys(o).length;
  return {
    fixes: Object.values(L?.fixes ?? {}).reduce((a, m) => a + count(m), 0),
    values: Object.values(L?.values ?? {}).reduce((a, m) => a + count(m), 0),
    phrases: Object.values(L?.phrases ?? {}).filter((n) => n >= 2).length,
    words: count(L?.words ?? {}),
    used: L?.used ?? { fixes: 0, words: 0 },
  };
}
export async function resetLearning() { cache = blank(); await db.kv.delete(KEY); listeners.forEach((f) => f()); }

/** The learned store for screens; updates when something new is learned or it is reset. */
export function useLearned(): Learned | null {
  const [L, setL] = useState<Learned | null>(cache);
  useEffect(() => {
    let live = true;
    const load = () => void learned().then((x) => live && setL({ ...x }));
    load();
    const off = onLearn(load);
    return () => { live = false; off(); };
  }, []);
  return L;
}
