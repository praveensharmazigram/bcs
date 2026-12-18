// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: state and country checks, the same rules as Card Scanner v8.0.
 * The reference list (247 countries, ~3,900 states) is in data/geo.json.
 * Nothing is changed silently: every change or doubt becomes a note on the lead ("Checks").
 */
import { getCountries, type CountryCode } from 'libphonenumber-js/max';
import GEO_RAW from '../data/geo.json';
import type { Address } from '../db/types';
import { cityInfo, cityInText } from '../data/cities';

interface GeoEntry { display: string; states: Record<string, string> }

const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'united states', us: 'united states', 'u.s.a.': 'united states', 'u.s.': 'united states',
  america: 'united states', uk: 'united kingdom', 'u.k.': 'united kingdom', england: 'united kingdom',
  scotland: 'united kingdom', wales: 'united kingdom', 'northern ireland': 'united kingdom',
  britain: 'united kingdom', 'great britain': 'united kingdom', uae: 'united arab emirates',
  'u.a.e.': 'united arab emirates'
};

export function normalizeGeo(s?: string): string {
  if (!s) return '';
  return String(s).trim().toLowerCase().replace(/\([^)]*\)/g, '').replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
}

const GEO: Record<string, GeoEntry> = (() => {
  const map: Record<string, GeoEntry> = {};
  for (const [country, list] of Object.entries(GEO_RAW as Record<string, string[]>)) {
    const key = normalizeGeo(country);
    if (!key) continue;
    const states: Record<string, string> = {};
    for (const s of list) { const k = normalizeGeo(s); if (k) states[k] = s; }
    map[key] = { display: country, states };
  }
  return map;
})();

/** Which country a name means. Partial matches only when exactly one country fits. */
export function geoEntryFor(country?: string): { key: string; entry: GeoEntry } | null {
  const n = normalizeGeo(country);
  if (!n) return null;
  const key = COUNTRY_ALIASES[n] || COUNTRY_ALIASES[String(country).trim().toLowerCase()] || n;
  if (GEO[key]) return { key, entry: GEO[key] };
  const hits = Object.keys(GEO).filter((k) => n.includes(k) || k.includes(n));
  return hits.length === 1 ? { key: hits[0], entry: GEO[hits[0]] } : null;
}

/** '' when fine, otherwise a note saying what to check. */
export function verifyStateCountry(country?: string, state?: string): string {
  if (!normalizeGeo(country)) return '';
  const g = geoEntryFor(country);
  if (!g) return `Country '${country}' not found in the reference list, please check the spelling`;
  if (!state) return '';
  // An empty list means no reference data for that country, not that every state is wrong.
  if (!Object.keys(g.entry.states).length) return '';
  const n = normalizeGeo(state);
  if (n in g.entry.states) return '';
  for (const k in g.entry.states) if (n && (n.includes(k) || k.includes(n))) return '';
  return `State '${state}' not recognised for ${g.entry.display}, please check`;
}

const POSTCODE_SHAPES = [
  /^\d{4,10}$/, // 560001, 400001
  /^\d{2,4}[\s-]\d{2,4}$/, // 560 001, 12345-678
  /^\d{5}-\d{4}$/, // US ZIP+4
  /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i, // UK
  /^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/i, // Canada
  /^\d{4}\s?[A-Z]{2}$/i // Netherlands
];
export function looksLikePostcode(s?: string): boolean {
  const t = String(s ?? '').trim();
  return !!t && POSTCODE_SHAPES.some((re) => re.test(t));
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A state named in the address. Only answers when exactly one state of that country appears. */
export function stateFromAddress(address: string | undefined, entry: GeoEntry | undefined): string {
  const hay = normalizeGeo(address);
  if (!hay || !entry) return '';
  const hits = new Set<string>();
  for (const k in entry.states) {
    if (k.length < 3) continue;
    if (new RegExp('(^|[^a-z])' + esc(k) + '([^a-z]|$)').test(hay)) hits.add(entry.states[k]);
  }
  return hits.size === 1 ? [...hits][0] : '';
}

const STREET_WORDS = /\b(road|rd|street|st|lane|ln|marg|nagar|colony|sector|phase|block|floor|flr|plot|building|bldg|tower|complex|park|avenue|ave|highway|hwy|opp|near|behind|no|suite|unit|po box|pobox)\b/i;

/** A guess at the city: drop postcode, state, country, numbered and street parts, take the last one left. */
export function cityFromAddress(address: string | undefined, entry: GeoEntry | undefined): string {
  const parts = String(address ?? '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return '';
  const states = entry?.states ?? {};
  const countryName = entry ? normalizeGeo(entry.display) : '';
  const keep = parts.filter((p) => {
    const n = normalizeGeo(p);
    if (!n || looksLikePostcode(p) || n in states) return false;
    if (countryName && n === countryName) return false;
    if (/\d/.test(p) || STREET_WORDS.test(p)) return false;
    return true;
  });
  if (!keep.length || keep.length === parts.length) return '';
  const last = keep[keep.length - 1];
  return last.length > 1 && last.length <= 40 ? last : '';
}

/** A state name that belongs to exactly one country (e.g. "Maharashtra" means India). */
function countryFromState(state?: string): string {
  const n = normalizeGeo(state);
  if (n.length < 4) return '';
  const hits = Object.values(GEO).filter((e) => n in e.states);
  return hits.length === 1 ? hits[0].display : '';
}

// Country name <-> ISO code, so the phone reader can use the country printed on the card.
let isoByName: Map<string, CountryCode> | null = null;
export function countryIso(country?: string): CountryCode | undefined {
  const g = geoEntryFor(country);
  if (!g) return undefined;
  if (!isoByName) {
    isoByName = new Map();
    let names: Intl.DisplayNames | null = null;
    try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* old browser: no lookup */ }
    for (const iso of getCountries()) {
      const nm = names?.of(iso);
      const h = nm ? geoEntryFor(nm) : null;
      if (h && !isoByName.has(h.key)) isoByName.set(h.key, iso);
    }
  }
  return isoByName.get(g.key);
}

/**
 * Tidy an address the Card Scanner way. Returns the new address and the notes to show.
 * Changes: country written the standard way, postcode out of State, state/city from the address line.
 */
export function tidyAddress(a: Address | undefined): { address: Address | undefined; notes: string[] } {
  if (!a) return { address: a, notes: [] };
  const out: Address = { ...a };
  const notes: string[] = [];
  // v0.17: a known city named on the card decides the city (not an area such as 'Bandra (East)') and fills the state
  const known = cityInfo(out.city) || cityInfo(out.state) || cityInText([out.line1, out.city, out.state].filter(Boolean).join(', '));
  if (known) {
    const ge = geoEntryFor(out.country || known.country);
    const sameCountry = !out.country || ge?.entry.display === geoEntryFor(known.country)?.entry.display;
    if (sameCountry) {
      if (out.city !== known.city) {
        if (out.city && !cityInfo(out.city)) notes.push(`city '${known.city}' found in the address ('${out.city}' looks like an area)`);
        out.city = known.city;
      }
      const st = String(out.state ?? '').trim();
      const valid = !!st && !!ge && normalizeGeo(st) in ge.entry.states;
      // a postcode in State is moved to Postal code by the step below, so it is left alone here
      if (known.state && !valid && !looksLikePostcode(st)) {
        if (st) notes.push(`state '${known.state}' worked out from the city ('${st}' is not a state)`);
        out.state = known.state;
      }
      if (!out.country) { out.country = known.country; notes.push(`country '${known.country}' worked out from the city - please check it`); }
    }
  }
  if (!out.country && out.state) {
    const c = countryFromState(out.state);
    if (c) { out.country = c; notes.push(`country '${c}' worked out from the state - please check it`); }
  }
  const g = geoEntryFor(out.country);
  if (g && out.country !== g.entry.display) out.country = g.entry.display;
  const state = String(out.state ?? '').trim();
  if (state && g && Object.keys(g.entry.states).length && !(normalizeGeo(state) in g.entry.states) && looksLikePostcode(state)) {
    if (!out.postalCode) out.postalCode = state;
    const found = stateFromAddress(out.line1, g.entry);
    out.state = found || undefined;
    notes.push(found
      ? `state '${state}' looked like a postal code - replaced with '${found}' found in the address`
      : `state '${state}' looked like a postal code and was moved to Postal code - no state found in the address`);
  } else if (!state && g) {
    const found = stateFromAddress(out.line1, g.entry);
    if (found) { out.state = found; notes.push(`state '${found}' taken from the address`); }
  } else if (state && g) {
    // the standard spelling from the list ("maharashtra" -> "Maharashtra")
    const std = g.entry.states[normalizeGeo(state)];
    if (std) out.state = std;
  }
  if (!String(out.city ?? '').trim()) {
    const guess = cityFromAddress(out.line1, g?.entry);
    if (guess) { out.city = guess; notes.push(`city '${guess}' taken from the address - please check it`); }
  }
  const v = verifyStateCountry(out.country, out.state);
  if (v) notes.push(v);
  return { address: out, notes };
}

/** v0.15: country names for the Country dropdown, as Card Scanner spells them */
export function countryNames(): string[] {
  return Object.values(GEO).map((g) => g.display).sort((a, b) => a.localeCompare(b));
}

/** v0.15: the states of a country for the State dropdown (a two-letter code such as "IN" works too) */
export function statesOf(country?: string): string[] {
  let hit = geoEntryFor(country);
  if (!hit && country && /^[A-Za-z]{2}$/.test(country.trim())) {
    try { hit = geoEntryFor(new Intl.DisplayNames(['en'], { type: 'region' }).of(country.trim().toUpperCase())); } catch { /* old browser */ }
  }
  return hit ? Object.values(hit.entry.states).sort((a, b) => a.localeCompare(b)) : [];
}

/** v0.15: the country's name as the dropdown shows it ("IN" -> "India"); unknown values are kept as they are */
export function countryDisplay(country?: string): string {
  if (!country) return '';
  const hit = geoEntryFor(country);
  if (hit) return hit.entry.display;
  if (/^[A-Za-z]{2}$/.test(country.trim())) {
    try { const n = new Intl.DisplayNames(['en'], { type: 'region' }).of(country.trim().toUpperCase()); const h = geoEntryFor(n); if (h) return h.entry.display; } catch { /* old browser */ }
  }
  return country;
}
