// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** v0.11: live counts shown on Home, the Menu and the tab bar. */
import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { findAllPairs } from '../services/dup';

/** Lead pairs that look like duplicates and have not been dismissed (same rule as the Duplicates screen). */
export function useDupCount(): number {
  const leads = useLiveQuery(() => db.leads.where('deleted').equals(0).toArray(), [], []);
  const log = useLiveQuery(() => db.dupLog.toArray(), [], []);
  return useMemo(() => {
    const dismissed = new Set(log.filter((x) => x.action === 'dismissed' || x.action === 'kept-both').map((x) => [x.leadIdA, x.leadIdB].sort().join('|')));
    return findAllPairs(leads).filter((p) => !dismissed.has([p.a.leadId, p.m.lead.leadId].sort().join('|'))).length;
  }, [leads, log]);
}

export function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
