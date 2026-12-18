// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: Lead Source -> Quality and Lead Status, as in Card Scanner. The CRM derives them from how the lead
 * arrived, so they follow Lead Source. The table lives in Settings (no org values in code); the Card Scanner
 * table is only a preset the owner can load. Values typed on the lead always win: a rule fills empty fields only.
 */
import type { Lead, SourceRule } from '../db/types';
import PRESET from '../data/cardScannerSourceRules.json';

export const CARD_SCANNER_RULES: SourceRule[] = PRESET;

// Whole name, case and spacing ignored: "zoho  form" = "ZOHO Form", but "Webinar" is not "Zoho Webinar".
const key = (s?: string) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export function ruleFor(rules: SourceRule[] | undefined, source?: string): SourceRule | undefined {
  const k = key(source);
  return k ? (rules ?? []).find((r) => key(r.source) === k) : undefined;
}

/** Fill empty Quality / Lead Status from the rule for the lead's source. Returns the same object when nothing applies. */
export function applySourceRule<T extends Partial<Lead>>(lead: T, rules: SourceRule[] | undefined): T {
  const r = ruleFor(rules, lead.source);
  if (!r) return lead;
  const out = { ...lead };
  if (!out.leadQuality && r.quality) out.leadQuality = r.quality;
  if (!out.status && r.status) out.status = r.status;
  return out;
}
