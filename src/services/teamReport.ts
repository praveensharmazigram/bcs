// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.22: team report. Every linked phone syncs the same leads, cards, notes and voice notes, so each phone can show
 * what everyone captured: one row per person, worked out only from what is on this phone (no server).
 */
import type { Lead, Card, VoiceNote, Note } from '../db/types';

export interface TeamRow {
  person: string;
  leads: number;
  today: number;
  top: number;        // leads with the best quality (first value of the Lead quality list)
  complete: number;   // leads with nothing missing
  cards: number;
  voice: number;
  notes: number;
  lastActive: number; // newest thing this person added or changed, 0 when nothing
}

/** the person's name as written on a record ("Asha (A1B2)" from older versions -> "Asha") */
export const personOf = (s?: string) => (s || 'unknown').replace(/\s*\(.*\)$/, '').trim() || 'unknown';

/**
 * leads: the leads in the report (already filtered by period, event and person).
 * cards, voice, notes: everything on this phone; only items on those leads added since `from` are counted.
 */
export function teamStats(leads: Lead[], extra: { cards: Card[]; voice: VoiceNote[]; notes: Note[] }, opts: { from: number; today: number; topQuality?: string }): TeamRow[] {
  const rows = new Map<string, TeamRow>();
  const row = (who?: string) => {
    const p = personOf(who);
    let r = rows.get(p);
    if (!r) { r = { person: p, leads: 0, today: 0, top: 0, complete: 0, cards: 0, voice: 0, notes: 0, lastActive: 0 }; rows.set(p, r); }
    return r;
  };
  const seen = (r: TeamRow, t: number) => { if (t > r.lastActive) r.lastActive = t; };
  const inReport = new Set(leads.map((l) => l.leadId));
  for (const l of leads) {
    const r = row(l.createdBy);
    r.leads++;
    if (l.createdAt >= opts.today) r.today++;
    if (opts.topQuality && l.leadQuality === opts.topQuality) r.top++;
    if (!l.missingFields.length) r.complete++;
    seen(r, l.createdAt);
    if (l.updatedBy && personOf(l.updatedBy) !== r.person) seen(row(l.updatedBy), l.updatedAt);
  }
  const add = (items: { leadId: string; createdAt: number; createdBy: string; deleted?: 0 | 1 }[], key: 'cards' | 'voice' | 'notes') => {
    for (const x of items) {
      if (x.deleted || !inReport.has(x.leadId) || x.createdAt < opts.from) continue;
      const r = row(x.createdBy);
      r[key]++;
      seen(r, x.createdAt);
    }
  };
  add(extra.cards, 'cards');
  add(extra.voice, 'voice');
  add(extra.notes.filter((n) => n.kind !== 'voice-transcript'), 'notes'); // a transcript is the voice note again
  return [...rows.values()].sort((a, b) => b.leads - a.leads || b.lastActive - a.lastActive || a.person.localeCompare(b.person));
}

/** rows for the report CSV */
export function teamCsvRows(rows: TeamRow[]): string[][] {
  return rows.map((r) => ['Team', r.person, `${r.leads} leads, ${r.today} today, ${r.top} top, ${r.leads ? Math.round((r.complete / r.leads) * 100) : 0}% complete, ${r.cards} cards, ${r.voice} voice, ${r.notes} notes`, String(r.leads)]);
}
