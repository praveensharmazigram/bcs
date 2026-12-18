// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import type { Lead } from '../../db/types';
// v0.6: import { scorePair, type DupMatch } from '../../services/dup';
import { findAllPairs, type DupMatch } from '../../services/dup';
import { mergeLeads, logDup } from '../../db/repos/leads';
import { go } from '../router';

interface Pair { a: Lead; m: DupMatch }

/** Live scan of saved leads for duplicates (runs after sync merges too) + the action log. */
export default function Duplicates() {
  const leads = useLiveQuery(() => db.leads.where('deleted').equals(0).toArray(), [], []);
  const log = useLiveQuery(() => db.dupLog.reverse().sortBy('at'), [], []);
  const [busy, setBusy] = useState(false);

  const dismissed = new Set(log.filter((x) => x.action === 'dismissed' || x.action === 'kept-both').map((x) => [x.leadIdA, x.leadIdB].sort().join('|')));
  // v0.6: const pairs: Pair[] = [];
  // v0.6: for (let i = 0; i < leads.length; i++) {
  // v0.6:   for (let j = i + 1; j < leads.length; j++) {
  // v0.6:     const m = scorePair(leads[i], leads[j]);
  // v0.6:     if (m && !dismissed.has([leads[i].leadId, leads[j].leadId].sort().join('|'))) pairs.push({ a: leads[i], m });
  // v0.6:   }
  // v0.6: }
  const pairs: Pair[] = useMemo(() => findAllPairs(leads), [leads]).filter((p) => !dismissed.has([p.a.leadId, p.m.lead.leadId].sort().join('|')));
  pairs.sort((x, y) => (x.m.type === y.m.type ? y.m.score - x.m.score : x.m.type === 'exact' ? -1 : 1));

  async function merge(p: Pair) {
    setBusy(true);
    // keep the older lead as the winner so its Lead ID stays stable
    const [w, l] = p.a.createdAt <= p.m.lead.createdAt ? [p.a, p.m.lead] : [p.m.lead, p.a];
    try { await mergeLeads(w.leadId, l.leadId); } finally { setBusy(false); }
  }

  return (
    <div className="screen">
      {/* v0.10: <button className="link" onClick={() => go('more')}>‹ More</button> */}
      <button className="link back" onClick={() => go('more')}>‹ Menu</button>
      <h1>Duplicates</h1>
      <h2>Suspected ({pairs.length})</h2>
      {pairs.map((p) => (
        <div key={p.a.id + p.m.lead.id} className="dupcard">
          <div className="duppair">
            <a href={`#/lead/${encodeURIComponent(p.a.leadId)}`}><b>{p.a.fullName || '(no name)'}</b><br /><small>{p.a.company} · {p.a.leadId}</small></a>
            <a href={`#/lead/${encodeURIComponent(p.m.lead.leadId)}`}><b>{p.m.lead.fullName || '(no name)'}</b><br /><small>{p.m.lead.company} · {p.m.lead.leadId}</small></a>
          </div>
          <div className="muted small">{p.m.reason} · {p.m.type}</div>
          <div className="actions">
            <button className="btn primary" disabled={busy} onClick={() => merge(p)}>Merge (keep older ID)</button>
            <button className="btn" disabled={busy} onClick={() => logDup(p.a.leadId, p.m.lead.leadId, p.m.type, p.m.score, 'dismissed')}>Not a duplicate</button>
          </div>
        </div>
      ))}
      {!pairs.length && <p className="muted">No suspected duplicates.</p>}
      <h2>Log</h2>
      <div className="list">
        {log.map((x) => (
          <div key={x.id} className="note small">
            <b>{x.action}</b> · {x.leadIdA} ↔ {x.leadIdB} · {x.matchType} · {x.by} · {new Date(x.at).toLocaleString()}
          </div>
        ))}
      </div>
    </div>
  );
}
