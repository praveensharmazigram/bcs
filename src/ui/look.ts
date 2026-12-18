// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.10: look preferences kept on this phone only: the theme (follow the phone, dark or light) and whether
 * the buddy bot shows. They are read before the first screen is drawn, so the app never flashes the wrong theme.
 * Stored in localStorage; where a page blocks it (some embedded previews), they last until the page reloads.
 */
import { useSyncExternalStore } from 'react';

// v0.10: export type ThemePref = 'system' | 'dark' | 'light';
/**
 * v0.11: themes are a list, so a new one is one entry here plus one CSS block of colours
 * (:root[data-bcs-theme=<id>] { --bg: …; --accent: … } in theme.css). `mode` says whether it is a dark or a
 * light theme, so shared light/dark rules (data-bcs-mode) apply to it without extra CSS.
 */
// v0.11: export interface ThemeDef { id: string; label: string; mode: 'dark' | 'light'; bar: string }
// v0.11: export const THEMES: ThemeDef[] = [
// v0.11:   { id: 'dark', label: 'Dark', mode: 'dark', bar: '#05080a' },
// v0.11:   { id: 'light', label: 'Light', mode: 'light', bar: '#eef5f1' }
// v0.11: ];
/**
 * v0.12: three themes. Light and Dark are clean, standard looks (plain.css); Neon Grid is the hacker look
 * (theme.css). `style` picks the family of extra touches (grid, scan lines, terminal type) that goes with it.
 * "Phone setting" follows the phone between Light and Dark.
 */
// v0.12: export interface ThemeDef { id: string; label: string; mode: 'dark' | 'light'; style: 'plain' | 'neon'; bar: string }
// v0.12: export const THEMES: ThemeDef[] = [
// v0.12:   { id: 'light', label: 'Light', mode: 'light', style: 'plain', bar: '#f4f6f9' },
// v0.12:   { id: 'dark', label: 'Dark', mode: 'dark', style: 'plain', bar: '#101318' },
// v0.12:   { id: 'neon', label: 'Neon Grid', mode: 'dark', style: 'neon', bar: '#05080a' }
// v0.12: ];
/**
 * v0.13: each theme also carries a short description and swatch colours, so the theme picker can show a small
 * preview of it (background, card, accent, text). Neon Grid is listed first because it is the default look.
 */
export interface ThemeDef {
  id: string; label: string; mode: 'dark' | 'light'; style: 'plain' | 'neon'; bar: string;
  desc: string; sw: { bg: string; card: string; accent: string; text: string };
}
export const THEMES: ThemeDef[] = [
  // v0.14: { id: 'neon', label: 'Neon Grid', mode: 'dark', style: 'neon', bar: '#05080a', desc: 'Hacker look: green glow, grid and terminal type',
  // v0.15: renamed Cipher (the id stays 'neon', so a saved choice still works); falling code and optional sounds
  { id: 'neon', label: 'Cipher', mode: 'dark', style: 'neon', bar: '#05080a', desc: 'A different world: falling code, green glow, terminal type and soft sounds',
    sw: { bg: '#05080a', card: '#0d171b', accent: '#00ff9c', text: '#e2f3ee' } },
  // v0.14: { id: 'dark', label: 'Dark', mode: 'dark', style: 'plain', bar: '#101318', desc: 'Clean, standard dark',
  // v0.14: sw: { bg: '#101318', card: '#181c23', accent: '#60a5fa', text: '#e5e7eb' } },
  // v0.14: { id: 'light', label: 'Light', mode: 'light', style: 'plain', bar: '#f4f6f9', desc: 'Clean, standard light',
  // v0.14: sw: { bg: '#f4f6f9', card: '#ffffff', accent: '#2563eb', text: '#1f2937' } }
  // v0.15: Dark and Light in the zigram.tech colours (navy, ZIGRAM blue, Inter)
  // v0.15: { id: 'dark', label: 'Dark', mode: 'dark', style: 'plain', bar: '#0b1a33', desc: 'Navy and ZIGRAM blue, like zigram.tech at night',
  // v0.15:   sw: { bg: '#0a1737', card: '#0e204e', accent: '#4d8dff', text: '#e9ecef' } },
  // v0.17: Dark is neutral charcoal; the navy look stays as its own theme, Navy (four themes in all)
  { id: 'dark', label: 'Dark', mode: 'dark', style: 'plain', bar: '#0f1012', desc: 'Neutral charcoal with ZIGRAM blue',
    sw: { bg: '#0f1012', card: '#18191c', accent: '#4d8dff', text: '#e8e9eb' } },
  { id: 'navy', label: 'Navy', mode: 'dark', style: 'plain', bar: '#0b1a33', desc: 'Navy and ZIGRAM blue, like zigram.tech at night',
    sw: { bg: '#0a1737', card: '#0e204e', accent: '#4d8dff', text: '#e9ecef' } },
  { id: 'light', label: 'Light', mode: 'light', style: 'plain', bar: '#f4f7f9', desc: 'Clean white and ZIGRAM blue, like zigram.tech',
    sw: { bg: '#f4f7f9', card: '#ffffff', accent: '#1e6fff', text: '#0d1b44' } }
];
/** v0.13: the look the app opens in until someone picks another */
// v0.13: export const DEFAULT_THEME = 'neon';
/** v0.15: Light is the default look; Neon Grid and Dark stay one tap away in the theme picker */
export const DEFAULT_THEME = 'light';
export type ThemePref = 'system' | string;
// v0.10: export interface Look { theme: ThemePref; buddy: boolean }
/** v0.11: voice = Bit reads his messages out loud; fun = quotes, emoji and flower touches */
// v0.12: export interface Look { theme: ThemePref; buddy: boolean; voice: boolean; fun: boolean }
/** v0.13: picked = a theme was chosen by hand (so the one-time switch to Neon Grid never overrides a choice) */
// v0.13: export interface Look { theme: ThemePref; buddy: boolean; voice: boolean; fun: boolean; picked?: boolean }
/** v0.15: sound = tap sound (unset: on in Neon Grid only), vibrate = short buzz on taps (on unless switched off) */
// v0.15a: export interface Look { theme: ThemePref; buddy: boolean; voice: boolean; fun: boolean; picked?: boolean; sound?: boolean; vibrate?: boolean }
/** v0.15: quoteCats = quote categories for the Home card (none = all) */
export interface Look { theme: ThemePref; buddy: boolean; voice: boolean; fun: boolean; picked?: boolean; sound?: boolean; vibrate?: boolean; quoteCats?: string[] }

const KEY = 'bcs.look';
// v0.10: let mem: Look = { theme: 'system', buddy: true };
// v0.12: let mem: Look = { theme: 'system', buddy: true, voice: true, fun: true };
let mem: Look = { theme: DEFAULT_THEME, buddy: true, voice: true, fun: true };
try {
  const raw = localStorage.getItem(KEY);
  if (raw) mem = { ...mem, ...JSON.parse(raw) };
  // v0.13: before v0.13 there was no visible theme switch, so a stored theme was not a real choice:
  // open in Neon Grid once, then remember whatever is picked from now on
  // v0.15: the same rule now opens in Light (DEFAULT_THEME) until a theme is picked by hand
  if (!mem.picked) mem = { ...mem, theme: DEFAULT_THEME };
} catch { /* storage blocked: keep the defaults */ }

const subs = new Set<() => void>();
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;

/** The theme actually shown now. */
// v0.10: export function shownTheme(l: Look = mem): 'dark' | 'light' {
// v0.10:   return l.theme === 'system' ? (mq?.matches ? 'light' : 'dark') : l.theme;
// v0.10: }
export function shownTheme(l: Look = mem): string {
  if (l.theme === 'system' || !THEMES.some((t) => t.id === l.theme)) return mq?.matches ? 'light' : 'dark';
  return l.theme;
}
export function themeDef(id = shownTheme()): ThemeDef { return THEMES.find((t) => t.id === id) ?? THEMES[0]; }

function apply() {
  // data-bcs-theme, not data-theme: some hosts set data-theme on the page themselves
  document.documentElement.setAttribute('data-bcs-theme', shownTheme());
  // v0.11: dark or light family of the theme shown, for rules shared by every light (or dark) theme
  document.documentElement.setAttribute('data-bcs-mode', themeDef().mode);
  // v0.12: plain (Light, Dark) or neon (Neon Grid) extras
  document.documentElement.setAttribute('data-bcs-style', themeDef().style);
  const meta = document.querySelector('meta[name="theme-color"]');
  // v0.10: meta?.setAttribute('content', shownTheme() === 'light' ? '#eef5f1' : '#05080a');
  meta?.setAttribute('content', themeDef().bar);
}

export function getLook(): Look { return mem; }
export function setLook(p: Partial<Look>) {
  // v0.12: mem = { ...mem, ...p };
  // v0.13: any theme set from here on is a choice, so it is kept
  mem = { ...mem, ...p, ...(p.theme ? { picked: true } : {}) };
  try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* storage blocked */ }
  apply();
  subs.forEach((f) => f());
}
export function useLook(): Look {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getLook, getLook);
}

if (typeof document !== 'undefined') {
  apply();
  mq?.addEventListener?.('change', () => { if (mem.theme === 'system') { apply(); subs.forEach((f) => f()); } });
}
