// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.5: rule-based detection of lead details from free text (typed notes, voice transcripts, unused card text).
 * Pure and offline: no model, no network. Works on English and common Hinglish phrasing.
 *
 * Every detection carries a confidence (0..1) and the words it came from, so the UI can show the evidence.
 * Callers decide what to do: auto-fill only empty fields above a threshold, and offer the rest as suggestions.
 */
import type { CustomFieldDef } from '../db/types';
import { normalizeEmail, normalizePhone, normalizeWebsite, normalizeCompany, properCase } from '../services/normalize';
import { TITLE_WORDS } from './dictionaries';

export type DetectedValue = string | string[] | number | boolean;
export interface Detection {
  /** lead field ('leadQuality', 'emails', ...), 'cf.<key>' for a custom field, or 'fact.<name>' for a detail with no field */
  field: string;
  value: DetectedValue;
  confidence: number;
  /** the words in the text that produced it */
  evidence: string;
  /** for a budget, timeline or follow-up that was routed into a custom field: which fact it was */
  fact?: string;
}
export interface DetectContext {
  /** picklist key -> allowed values (leadQuality, opportunityType, status, source) */
  picklists: Record<string, string[]>;
  defs: CustomFieldDef[];
  defaultCountry: string;
  /** "today" for relative dates; defaults to now */
  today?: Date;
}

export const FACT_LABELS: Record<string, string> = { 'fact.budget': 'Budget', 'fact.timeline': 'Timeline', 'fact.followUp': 'Follow-up' };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAY = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)';
const ORD = '(?:st|nd|rd|th)?';

/** Matches one date expression; used inside larger patterns. */
export const DATE_EXPR = new RegExp(
  [
    '\\d{4}-\\d{2}-\\d{2}',
    `\\d{1,2}${ORD}\\s+(?:of\\s+)?${MON}\\.?(?:,?\\s+\\d{4})?`,
    `${MON}\\.?\\s+\\d{1,2}${ORD}(?:,?\\s+\\d{4})?`,
    '\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?',
    'day after tomorrow', 'tomorrow', 'today', 'tonight', 'parso', 'kal',
    `(?:this|next|coming|on)\\s+${DAY}`, DAY,
    'next\\s+(?:week|month)', 'end of (?:the\\s+)?(?:week|month)', 'agle\\s+(?:hafte|mahine)',
    'in\\s+(?:\\d+|a|one|two|three|four|a couple of)\\s+(?:days?|weeks?|months?)'
  ].join('|'),
  'i'
);

const WORD_NUM: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, 'a couple of': 2 };

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}
function validDate(y: number, m: number, d: number): Date | null {
  const x = new Date(y, m, d);
  return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? x : null;
}
/** A date with no year means the next time that day comes round. */
function nextOccurrence(today: Date, m: number, d: number, y?: number): Date | null {
  if (y !== undefined) return validDate(y < 100 ? 2000 + y : y, m, d);
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const thisYear = validDate(today.getFullYear(), m, d);
  if (thisYear && thisYear >= base) return thisYear;
  return validDate(today.getFullYear() + 1, m, d);
}

/**
 * Turn one date expression into YYYY-MM-DD. dayFirst decides 05/06: 5 June (most countries) or May 6 (US style).
 * Returns null when the words are not a date.
 */
export function parseDateExpr(raw: string, today = new Date(), dayFirst = true): string | null {
  const s = raw.toLowerCase().trim().replace(/\s+/g, ' ');
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) { const d = validDate(+m[1], +m[2] - 1, +m[3]); return d ? iso(d) : null; }
  if (s === 'today' || s === 'tonight') return iso(today);
  if (s === 'tomorrow' || s === 'kal') return iso(addDays(today, 1));
  if (s === 'day after tomorrow' || s === 'parso') return iso(addDays(today, 2));
  if (s === 'next week' || s === 'agle hafte') return iso(addDays(today, 7));
  if (s === 'next month' || s === 'agle mahine') { const d = new Date(today.getFullYear(), today.getMonth() + 1, 1); return iso(d); }
  if ((m = s.match(/^end of (?:the )?(week|month)$/))) {
    if (m[1] === 'week') return iso(addDays(today, (5 - today.getDay() + 7) % 7 || 7));
    return iso(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  }
  if ((m = s.match(/^in (\d+|a|one|two|three|four|a couple of) (day|week|month)s?$/))) {
    const n = /^\d+$/.test(m[1]) ? +m[1] : WORD_NUM[m[1]];
    if (m[2] === 'day') return iso(addDays(today, n));
    if (m[2] === 'week') return iso(addDays(today, 7 * n));
    return iso(new Date(today.getFullYear(), today.getMonth() + n, today.getDate()));
  }
  if ((m = s.match(new RegExp(`^(?:(this|next|coming|on) )?(${DAY})$`)))) {
    const target = DAYS.indexOf(m[2].slice(0, 3));
    let diff = (target - today.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    // "next Friday" is read as the coming Friday, which is what most people mean when they say it in a note
    return iso(addDays(today, diff));
  }
  if ((m = s.match(new RegExp(`^(\\d{1,2})${ORD} (?:of )?(${MON})\\.?(?:,? (\\d{4}))?$`)))) {
    const d = nextOccurrence(today, MONTHS.indexOf(m[2].slice(0, 3)), +m[1], m[3] ? +m[3] : undefined);
    return d ? iso(d) : null;
  }
  if ((m = s.match(new RegExp(`^(${MON})\\.? (\\d{1,2})${ORD}(?:,? (\\d{4}))?$`)))) {
    const d = nextOccurrence(today, MONTHS.indexOf(m[1].slice(0, 3)), +m[2], m[3] ? +m[3] : undefined);
    return d ? iso(d) : null;
  }
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/))) {
    const a = +m[1], b = +m[2];
    const [day, mon] = dayFirst ? [a, b] : [b, a];
    if (mon < 1 || mon > 12) return null;
    const d = nextOccurrence(today, mon - 1, day, m[3] ? +m[3] : undefined);
    return d ? iso(d) : null;
  }
  return null;
}

// ---------- helpers ----------
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (w: string, flags = 'i') => new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, flags + 'u');
function findCI(list: string[], want: string): string | undefined {
  return list.find((v) => v.toLowerCase() === want.toLowerCase());
}
function camelWords(k: string): string {
  return k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
}
function clip(s: string, n = 80): string {
  s = s.replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

// ---------- lead quality ----------
const QUALITY_CUES: { level: 'hot' | 'warm' | 'cold'; re: RegExp; w: number }[] = [
  { level: 'cold', re: /\b(not|no longer|isn'?t|wasn'?t|nahi|nahin)\s+(really\s+)?(interested|keen|a fit|relevant)\b/i, w: 3 },
  { level: 'cold', re: /\b(no budget|no need|no requirement|just browsing|just looking|time ?pass|not now|abhi nahi|maybe (next|later) (year|quarter)|not a fit|unlikely|cold)\b/i, w: 2 },
  { level: 'hot', re: /\b(very|really|highly|extremely|super|bahut)\s+(interested|keen|excited)\b/i, w: 3 },
  { level: 'hot', re: /\b(ready to (buy|sign|order|start|go)|wants? to (buy|order|sign|start) (now|asap|immediately|this (week|month))|urgent(ly)?|asap|immediate(ly)?|budget (is )?(approved|sanctioned|allocated)|decision[- ]maker|place (an |the )?order|send (the |a )?(po|purchase order)|jaldi|hot)\b/i, w: 2 },
  { level: 'warm', re: /\b(interested|keen|wants? (a |the )?(demo|quote|quotation|proposal|pricing|price list|brochure|deck)|asked for (a |the )?(demo|quote|quotation|proposal|pricing|catalog(ue)?)|follow[- ]?up|evaluating|exploring|considering|shortlist(ed)?|warm)\b/i, w: 1 }
];
/** Explicit statements such as "hot lead" or "quality: warm" win over cues. */
const QUALITY_EXPLICIT = /\b(?:lead\s+quality|quality|rating|priority)\s*(?:is|:|-|=)?\s*(hot|warm|cold|high|medium|low|a|b|c)\b|\b(hot|warm|cold)\s+(?:lead|prospect|contact)\b/i;

function detectQuality(text: string, values: string[]): Detection | null {
  if (!values.length) return null;
  const map = (level: string): string | undefined => {
    const lvl = level.toLowerCase();
    const canon = lvl === 'high' || lvl === 'a' ? 'hot' : lvl === 'medium' || lvl === 'b' ? 'warm' : lvl === 'low' || lvl === 'c' ? 'cold' : lvl;
    return findCI(values, level) ?? findCI(values, canon) ??
      // a renamed picklist (e.g. A/B/C) still maps by position: first = best
      (values.length >= 3 && !findCI(values, 'hot') ? values[canon === 'hot' ? 0 : canon === 'warm' ? 1 : values.length - 1] : undefined);
  };
  const ex = text.match(QUALITY_EXPLICIT);
  if (ex) {
    const v = map(ex[1] ?? ex[2]);
    if (v) return { field: 'leadQuality', value: v, confidence: 0.95, evidence: ex[0] };
  }
  let rest = text;
  const score: Record<string, number> = { hot: 0, warm: 0, cold: 0 };
  const ev: Record<string, string> = {};
  for (const c of QUALITY_CUES) {
    const re = new RegExp(c.re.source, 'gi');
    rest = rest.replace(re, (m0) => {
      score[c.level] += c.w;
      ev[c.level] ??= m0;
      return ' '; // a phrase counts once ("not interested" is not also "interested")
    });
  }
  const best = (['hot', 'cold', 'warm'] as const).reduce((a, b) => (score[b] > score[a] ? b : a));
  if (!score[best]) return null;
  const v = map(best);
  if (!v) return null;
  const confidence = Math.min(0.9, 0.55 + 0.1 * score[best] - 0.05 * (score.hot + score.warm + score.cold - score[best]));
  return { field: 'leadQuality', value: v, confidence: Math.max(0.4, confidence), evidence: ev[best] };
}

// ---------- opportunity type ----------
const OPP_CUES: [string, RegExp][] = [
  ['Renewal', /\b(renew(al|ing)?|contract (ends|expires|expiring)|re-?subscribe|extend (the )?(contract|licen[cs]e|subscription))\b/i],
  ['Upsell', /\b(upsell|upgrade|add(ing)? more (users|licen[cs]es|seats|modules)|expand(ing)? (the )?(account|usage|licen[cs]es)|existing (client|customer) wants)\b/i],
  ['Partnership', /\b(partner(ship)?|reseller|distributor|channel partner|collaborat(e|ion)|tie[- ]up|alliance|joint venture|referral partner|white[- ]label)\b/i],
  ['Vendor', /\b(vendor|supplier|they (sell|supply|provide)|we (could )?(buy|source) from|service provider for us|offered us)\b/i],
  ['New Business', /\b(new (client|customer|business|account|lead)|first[- ]time|never used|interested in (our|buying)|looking for (a |an )?(solution|vendor|tool|product|service|software))\b/i]
];
function detectOpportunity(text: string, values: string[]): Detection | null {
  const explicit = text.match(/\b(?:opportunity(?:\s+type)?|opp(?:ortunity)?\s+type|deal type)\s*(?:is|:|-|=)\s*([\w -]{3,30})/i);
  if (explicit) {
    const v = values.find((x) => explicit[1].toLowerCase().startsWith(x.toLowerCase()));
    if (v) return { field: 'opportunityType', value: v, confidence: 0.95, evidence: explicit[0] };
  }
  for (const [canon, re] of OPP_CUES) {
    const m = text.match(re);
    const v = m && findCI(values, canon);
    if (m && v) return { field: 'opportunityType', value: v, confidence: canon === 'New Business' ? 0.6 : 0.75, evidence: m[0] };
  }
  return null;
}

// ---------- picklist values said out loud ("status: qualified", "source referral") ----------
function detectMentionedValue(field: string, text: string, values: string[], label: string): Detection | null {
  const labelled = new RegExp(`\\b${esc(label)}\\s*(?:is|:|-|=)\\s*([\\w -]{2,30})`, 'i').exec(text);
  if (labelled) {
    const v = values.find((x) => labelled[1].toLowerCase().startsWith(x.toLowerCase()));
    if (v) return { field, value: v, confidence: 0.9, evidence: labelled[0] };
  }
  return null;
}
const SOURCE_CUES: [string, RegExp][] = [
  ['Referral', /\b(referred by|referral from|reference from|introduced by|intro from)\b/i],
  ['Walk-in', /\b(walk[- ]?in|walked (in|up to (our|the) (stall|booth|stand)))\b/i],
  ['Event', /\b(?:at|during)\s+(?:the|an?|our|their)\s+(?:[\w-]+\s+)?(?:expo|event|conference|summit|exhibition|stall|booth|stand|fair|meetup|trade ?show|roadshow)\b/i],
  ['Website', /\b(via|from|through) (our|the) website\b|\bwebsite (enquiry|inquiry|form)\b/i]
];

// ---------- money ----------
const CUR = '(?:₹|rs\\.?|inr|\\$|usd|us\\$|€|eur|£|gbp|aed|sgd)';
const UNIT = '(?:k|lakhs?|lacs?|lac|l|cr|crores?|mn|m|million|bn|billion|thousand)';
const AMOUNT_RE = new RegExp(
  `(?:${CUR}\\s?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?${UNIT})?(?![\\p{L}])|\\d[\\d,]*(?:\\.\\d+)?\\s?${UNIT}(?:\\s?(?:rupees|rs|inr|usd|dollars|euros?|pounds))?(?![\\p{L}])|\\d[\\d,]*(?:\\.\\d+)?\\s?(?:rupees|dollars|euros|pounds|inr|usd)\\b)`,
  'giu'
);
function detectBudget(text: string): Detection | null {
  let best: Detection | null = null;
  for (const m of text.matchAll(AMOUNT_RE)) {
    const before = text.slice(Math.max(0, m.index! - 40), m.index!).toLowerCase();
    const near = /\b(budget|spend|deal (size|value)|worth|value|ticket size|order (size|value)|po|around|approx(imately)?|upto|up to|range|kharcha)\b/.test(before);
    // a bare number with a unit and no money word nearby is too vague (e.g. "5k users")
    if (!near && !new RegExp(CUR, 'i').test(m[0]) && !/rupees|dollars|euros|pounds|inr|usd/i.test(m[0])) continue;
    const c = near ? 0.85 : 0.6;
    if (!best || c > best.confidence) best = { field: 'fact.budget', value: m[0].replace(/\s+/g, ' ').trim(), confidence: c, evidence: clip(text.slice(Math.max(0, m.index! - 25), m.index! + m[0].length)) };
  }
  return best;
}

// ---------- timeline ----------
const TIMELINE_RE = new RegExp(
  `\\b(?:timeline|time ?frame|planning|plans? to (?:buy|start|purchase|implement|go live|roll out|decide)|go[- ]live|decision|decide|deciding|closing|close|purchase|buying|implementation|rollout|start(?:ing)?)\\b[^.\\n]{0,30}?\\b((?:in|by|within|before|after|next|this|from|around)\\s+(?:q[1-4](?:\\s+\\d{4})?|(?:the\\s+)?(?:next|this)\\s+(?:quarter|year|month|financial year)|quarter|\\d+\\s+(?:days?|weeks?|months?)|a\\s+(?:week|month|year)|${MON}(?:\\s+\\d{4})?|fy\\s?\\d{2,4}|(?:the\\s+)?(?:week|month|year))|q[1-4](?:\\s+\\d{4})?)`,
  'i'
);
function detectTimeline(text: string): Detection | null {
  const m = text.match(TIMELINE_RE);
  if (!m) return null;
  return { field: 'fact.timeline', value: m[1].replace(/\s+/g, ' ').trim(), confidence: 0.75, evidence: clip(m[0]) };
}

// ---------- follow-up ----------
const FOLLOW_RE = new RegExp(
  `\\b(follow[- ]?up|call (?:him|her|them|back)?|callback|call karna|meet(?:ing)?|demo|visit|remind(?:er)?|ping|send (?:the |a )?(?:proposal|quote|quotation|deck|brochure|details)|catch up|reconnect)\\b[^.\\n]{0,40}?\\b(${DATE_EXPR.source})(?![\\p{L}\\d])`,
  'iu'
);
const FOLLOW_BEFORE_RE = new RegExp(`\\b(${DATE_EXPR.source})\\b[^.\\n]{0,25}?\\b(follow[- ]?up|call|meet(?:ing)?|demo|visit)\\b`, 'i');
function detectFollowUp(text: string, today: Date, dayFirst: boolean): Detection | null {
  const m = text.match(FOLLOW_RE);
  const raw = m ? m[2] : text.match(FOLLOW_BEFORE_RE)?.[1];
  if (!raw) return null;
  const date = parseDateExpr(raw, today, dayFirst);
  if (!date) return null;
  return { field: 'fact.followUp', value: date, confidence: 0.8, evidence: clip(m ? m[0] : text.match(FOLLOW_BEFORE_RE)![0]) };
}

// ---------- contact details ----------
function detectContacts(text: string, country: string): Detection[] {
  const out: Detection[] = [];
  const emails = [...new Set([...text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => normalizeEmail(m[0])).filter((e): e is string => !!e))];
  if (emails.length) out.push({ field: 'emails', value: emails, confidence: 0.9, evidence: emails.join(', ') });
  const phones: string[] = [];
  for (const m of text.matchAll(/(?<![\w/.-])(\+?\d[\d\s().-]{7,}\d)(?![\w/])/g)) {
    const digits = m[1].replace(/\D/g, '');
    if (digits.length < 10 && !m[1].startsWith('+')) continue; // dates, amounts and counts are shorter
    if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(m[1].trim())) continue;
    const p = normalizePhone(m[1], country);
    if (p && !phones.includes(p.display)) phones.push(p.display);
  }
  if (phones.length) out.push({ field: 'phones', value: phones, confidence: 0.85, evidence: phones.join(', ') });
  const links = [...text.matchAll(/\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|in|co|io|ai|org|net|biz|info|co\.in|co\.uk|app|dev|tech|us|uk|ae|sg|au)(?:\/[^\s,;)]*)?/gi)]
    .filter((m) => text[m.index! - 1] !== '@' && !/@/.test(text.slice(Math.max(0, m.index! - 1), m.index! + m[0].length)));
  const sites: string[] = [];
  for (const m of links) {
    if (/linkedin\.com/i.test(m[0])) {
      const li = normalizeWebsite(m[0]);
      if (li) out.push({ field: 'linkedin', value: li, confidence: 0.9, evidence: m[0] });
      continue;
    }
    const w = normalizeWebsite(m[0]);
    if (w && !sites.includes(w)) sites.push(w);
  }
  if (sites.length) out.push({ field: 'websites', value: sites, confidence: 0.75, evidence: sites.join(', ') });
  return out;
}

// ---------- people and companies ----------
const CAP = "[A-Z][\\p{L}&.'-]*";
const COMPANY_RE = new RegExp(
  `\\b(?:from|works? (?:at|for|in)|working (?:at|for|in)|company(?:\\s+name)?\\s*(?:is|:)|representing|employed (?:at|by))\\s+(${CAP}(?:\\s+(?:${CAP}|&|and|of))*\\s*(?:${CAP}))`,
  'u'
);
const COMPANY_SUFFIX = /\b(pvt|private|ltd|limited|llp|llc|inc|corp|corporation|co|company|technologies|technology|tech|solutions|systems|labs|group|industries|enterprises|software|services|consulting|global|infotech|ventures)\b\.?$/i;
function detectCompany(text: string): Detection | null {
  const m = text.match(COMPANY_RE);
  if (!m) return null;
  let name = m[1].replace(/\s+(and|of)$/i, '').trim();
  if (name.split(/\s+/).length > 6 || /^(the|a|an|i|we|he|she|they|our|my|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i.test(name)) return null;
  name = normalizeCompany(name);
  return { field: 'company', value: name, confidence: COMPANY_SUFFIX.test(name) ? 0.8 : 0.6, evidence: m[0] };
}

const TITLE_SET = new Set(TITLE_WORDS);
const TITLE_RE = /\b(?:(?:he|she|they)\s+(?:is|are)\s+(?:the|a|an)|(?:is|as)\s+(?:the|their|our)|designation\s*(?:is|:)|title\s*(?:is|:)|role\s*(?:is|:)|works as (?:a|an|the)?)\s+([A-Za-z][A-Za-z &/-]{1,40}?)(?=\s+(?:at|in|for|from|with)\b|\s+of\s+(?!(?:procurement|purchase|purchasing|sales|marketing|operations|finance|accounts|hr|human resources|it|engineering|technology|product|business development|growth|strategy|admin|administration|legal|research|design|quality|supply chain|logistics|customer success|partnerships|alliances)\b)|[.,;\n]|$)/i;
function detectTitle(text: string): Detection | null {
  const m = text.match(TITLE_RE);
  if (!m) return null;
  const words = m[1].toLowerCase().split(/[\s/&-]+/).filter(Boolean);
  if (!words.some((w) => TITLE_SET.has(w)) || words.length > 6) return null;
  return { field: 'title', value: properCase(m[1].trim()), confidence: 0.7, evidence: m[0] };
}

const NAME_RE = /\b(?:[Nn]ame is|[Nn]amed|[Mm]et|[Mm]eeting with|[Ss]poke (?:to|with)|[Tt]alked (?:to|with)|[Cc]all with|[Tt]his is)\s+((?:Mr\.?|Ms\.?|Mrs\.?|Dr\.?)\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/;
const NOT_NAMES = /^(the|at|our|their|from|this|that|today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
function detectName(text: string): Detection | null {
  const m = text.match(NAME_RE);
  if (!m || NOT_NAMES.test(m[2])) return null;
  return { field: 'fullName', value: m[2], confidence: 0.55, evidence: m[0] };
}

// ---------- custom fields ----------
function hintsFor(d: CustomFieldDef): string[] {
  return [...new Set([...(d.autoDetectHints ?? []), d.label, camelWords(d.key)].map((h) => h.trim().toLowerCase()).filter((h) => h.length >= 3))];
}
function detectCustom(text: string, defs: CustomFieldDef[], ctx: DetectContext, dayFirst: boolean): Detection[] {
  const out: Detection[] = [];
  const lower = text.toLowerCase();
  for (const d of defs) {
    const hints = hintsFor(d);
    const hint = hints.find((h) => wordRe(h).test(lower));
    const field = 'cf.' + d.key;
    if (d.type === 'picklist' || d.type === 'multiselect') {
      const hits = (d.options ?? []).filter((o) => o.length >= 2 && wordRe(o).test(text));
      if (!hits.length) continue;
      const confidence = hint ? 0.8 : 0.55;
      out.push({ field, value: d.type === 'multiselect' ? hits : hits[0], confidence, evidence: (hint ? hint + ' … ' : '') + hits.join(', ') });
      continue;
    }
    if (!hint) continue;
    const after = new RegExp(`(?<![\\p{L}])${esc(hint)}(?![\\p{L}])\\s*(?:is|are|was|will be|:|=|-|of|on|at)?\\s*([^.;\\n]{1,80})`, 'iu').exec(text);
    const tail = after?.[1]?.trim() ?? '';
    const ev = after?.[0] ?? hint;
    switch (d.type) {
      case 'checkbox':
        if (!new RegExp(`\\b(no|not|without|nahi)\\s+(?:\\w+\\s+)?${esc(hint)}`, 'i').test(text)) out.push({ field, value: true, confidence: 0.6, evidence: hint });
        break;
      case 'number': {
        // "team size is 120" or "120 employees"
        const before = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s+${esc(hint)}(?![\\p{L}])`, 'iu').exec(text);
        const n = before ? [before[1]] : tail.match(/-?\d[\d,]*(?:\.\d+)?/);
        if (n) out.push({ field, value: Number(n[0].replace(/,/g, '')), confidence: 0.75, evidence: clip(before ? before[0] : ev) });
        break;
      }
      case 'date': {
        const dm = tail.match(DATE_EXPR);
        const v = dm && parseDateExpr(dm[0], ctx.today, dayFirst);
        if (v) out.push({ field, value: v, confidence: 0.8, evidence: clip(ev) });
        break;
      }
      case 'email': { const v = tail.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/); const e = v && normalizeEmail(v[0]); if (e) out.push({ field, value: e, confidence: 0.85, evidence: clip(ev) }); break; }
      case 'phone': { const p = normalizePhone(tail.split(/[,;]/)[0], ctx.defaultCountry); if (p) out.push({ field, value: p.display, confidence: 0.8, evidence: clip(ev) }); break; }
      case 'url': { const w = normalizeWebsite(tail.split(/\s/)[0]); if (w) out.push({ field, value: w, confidence: 0.8, evidence: clip(ev) }); break; }
      default: {
        const v = tail.split(/[,]| and /)[0].trim();
        if (v && v.length <= 60) out.push({ field, value: v, confidence: 0.65, evidence: clip(ev) });
      }
    }
  }
  return out;
}

/** Facts with no built-in field land in a custom field when one fits by key, label or hint. */
const FACT_FIELD_HINTS: Record<string, RegExp> = {
  'fact.budget': /budget|deal ?(size|value)|amount|value/i,
  'fact.timeline': /timeline|time ?frame|timing|close ?date|expected/i,
  'fact.followUp': /follow|next ?(step|action|call|contact)|callback|reminder/i
};
function routeFact(det: Detection, defs: CustomFieldDef[]): Detection {
  const re = FACT_FIELD_HINTS[det.field];
  if (!re) return det;
  const ok = (d: CustomFieldDef) => {
    if (det.field === 'fact.followUp') return d.type === 'date' || d.type === 'text';
    if (det.field === 'fact.budget') return d.type === 'text' || d.type === 'number';
    return d.type === 'text' || d.type === 'date' || d.type === 'picklist';
  };
  const def = defs.find((d) => ok(d) && [d.key, d.label, ...(d.autoDetectHints ?? [])].some((h) => re.test(h)));
  if (!def) return det;
  let value: DetectedValue = det.value;
  if (def.type === 'number') {
    const n = String(det.value).match(/\d[\d,]*(?:\.\d+)?/);
    if (!n) return det;
    const unit = String(det.value).toLowerCase();
    const mult = /crore|cr\b/.test(unit) ? 1e7 : /lakh|lac|\bl\b/.test(unit) ? 1e5 : /\bk\b|thousand/.test(unit) ? 1e3 : /million|mn|\bm\b/.test(unit) ? 1e6 : /billion|bn/.test(unit) ? 1e9 : 1;
    value = Number(n[0].replace(/,/g, '')) * mult;
  }
  if (def.type === 'picklist') {
    const opt = (def.options ?? []).find((o) => String(det.value).toLowerCase().includes(o.toLowerCase()));
    if (!opt) return det;
    value = opt;
  }
  return { ...det, field: 'cf.' + def.key, value, fact: det.field };
}

/** Find lead details in free text. One detection per field, the most confident kept; lists are merged. */
export function detectFromText(text: string, ctx: DetectContext): Detection[] {
  const t = (text ?? '').replace(/\r/g, '');
  if (!t.trim()) return [];
  const today = ctx.today ?? new Date();
  const dayFirst = !['US', 'PH', 'FM', 'BZ'].includes((ctx.defaultCountry || '').toUpperCase());
  const pl = (k: string) => ctx.picklists[k] ?? [];
  const found: (Detection | null)[] = [
    detectQuality(t, pl('leadQuality')),
    detectOpportunity(t, pl('opportunityType')),
    detectMentionedValue('status', t, pl('status'), 'status'),
    detectMentionedValue('source', t, pl('source'), 'source') ??
      (() => {
        for (const [canon, re] of SOURCE_CUES) {
          const m = t.match(re);
          const v = m && findCI(pl('source'), canon);
          if (m && v) return { field: 'source', value: v, confidence: 0.7, evidence: m[0] };
        }
        return null;
      })(),
    detectCompany(t),
    detectTitle(t),
    detectName(t),
    ...detectContacts(t, ctx.defaultCountry),
    ...[detectBudget(t), detectTimeline(t), detectFollowUp(t, today, dayFirst)].map((d) => (d ? routeFact(d, ctx.defs) : null)),
    ...detectCustom(t, ctx.defs, ctx, dayFirst)
  ];
  const byField = new Map<string, Detection>();
  for (const d of found) {
    if (!d) continue;
    const prev = byField.get(d.field);
    if (!prev) { byField.set(d.field, d); continue; }
    if (Array.isArray(prev.value) && Array.isArray(d.value)) {
      byField.set(d.field, { ...prev, value: [...new Set([...prev.value, ...d.value])], confidence: Math.max(prev.confidence, d.confidence) });
    } else if (d.confidence > prev.confidence) byField.set(d.field, d);
  }
  return [...byField.values()];
}

/** Human label for a detected field. */
export function detectionLabel(field: string, defs: CustomFieldDef[], labels: Record<string, string>): string {
  if (field.startsWith('cf.')) return defs.find((d) => d.key === field.slice(3))?.label ?? field.slice(3);
  return FACT_LABELS[field] ?? labels[field] ?? field;
}

/** Format a detected value for display. */
export function showValue(v: DetectedValue): string {
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split('-').map(Number);
    return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
  }
  return String(v);
}
