// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14: the events BCS tells you about (each can be turned off in Settings > Notifications):
 *  - scans finished reading while BCS was in the background;
 *  - a teammate's changes arrived;
 *  - follow-ups due today, found in your notes ("call back on Friday");
 *  - backups (see services/backup.ts).
 */
import { db } from '../db/schema';
import { notify, onceToday } from './notify';
import { onQueueChange } from './scanQueue';
import { remoteApplied } from '../sync/engine';
import { detectContext } from './assist';
import { detectFromText } from '../parse/noteDetector';
import { stripNoteLabel } from '../parse/summary';

export interface FollowUpDue { leadId: string; date: string; text: string; name: string }

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Follow-up dates found in notes, from a day on (default today), soonest first. Relative dates count from the note's day. */
export async function followUps(fromDay = isoDay(new Date()), toDay?: string): Promise<FollowUpDue[]> {
  const ctx = await detectContext();
  const leads = new Map((await db.leads.where('deleted').equals(0).toArray()).map((l) => [l.leadId, l]));
  const out: FollowUpDue[] = [];
  for (const n of await db.notes.toArray()) {
    const l = leads.get(n.leadId);
    if (n.deleted || !l) continue;
    const text = stripNoteLabel(n.text);
    const d = detectFromText(text, { ...ctx, today: new Date(n.createdAt) }).find((x) => x.field === 'fact.followUp');
    const date = d ? String(d.value) : '';
    if (date && date >= fromDay && (!toDay || date <= toDay)) out.push({ leadId: n.leadId, date, text: d!.evidence ?? text.slice(0, 80), name: l.fullName || l.company || l.leadId });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

let started = false;
export function startAlerts() {
  if (started) return;
  started = true;
  // scans: tell once the background reading has finished, if it finished while BCS was not on screen
  let reading = 0, hiddenDuring = false;
  const count = async () => db.drafts.where('status').anyOf('queued', 'processing').count();
  onQueueChange(() => void count().then((n) => {
    if (n > 0 && document.visibilityState === 'hidden') hiddenDuring = true;
    if (reading > 0 && n === 0 && (hiddenDuring || document.visibilityState === 'hidden')) {
      void db.drafts.where('status').equals('ready').count().then((r) => notify('scans', 'Scans are ready', `${r} scan${r === 1 ? ' is' : 's are'} read and waiting in Review.`, { tag: 'scans', url: '#/review' }));
      hiddenDuring = false;
    }
    reading = n;
  }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && reading) hiddenDuring = true; });

  // teammates: one message per burst of changes
  let burst = 0, who = '', t = 0;
  remoteApplied.add((table, _rec, from) => {
    if (table !== 'leads' && table !== 'notes' && table !== 'cards' && table !== 'voice') return;
    burst++; if (from) who = from;
    window.clearTimeout(t);
    t = window.setTimeout(() => {
      void notify('team', 'Teammate update', `${burst} change${burst === 1 ? '' : 's'} arrived${who ? ' from ' + who : ''}.`, { tag: 'team', url: '#/leads' });
      burst = 0; who = '';
    }, 4000);
  });

  // follow-ups due today: checked shortly after opening and every hour, told once a day
  const check = async () => {
    const due = await followUps(isoDay(new Date()), isoDay(new Date())).catch(() => []);
    if (due.length && onceToday('followups')) {
      void notify('followup', due.length === 1 ? `Follow up with ${due[0].name} today` : `${due.length} follow-ups today`,
        due.length === 1 ? due[0].text : due.slice(0, 3).map((d) => d.name).join(', ') + (due.length > 3 ? '…' : ''),
        { tag: 'followup', url: due.length === 1 ? '#/lead/' + encodeURIComponent(due[0].leadId) : '#/reports' });
    }
  };
  window.setTimeout(() => void check(), 12000);
  window.setInterval(() => void check(), 3600000);
}
