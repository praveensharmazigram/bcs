// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.6: per-field edit clocks for leads, so two people can change different fields of the same lead while offline
 * and both changes survive when their phones sync. Stamped automatically by database hooks on every write.
 */
import type Dexie from 'dexie';
import type { Lead } from '../db/types';

/** Fields that are worked out from other fields, or identify the record; they never carry their own clock. */
export const DERIVED = new Set([
  'id', 'leadId', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'clocks', 'emailKeys', 'phoneKeys',
  'domainKey', 'nameKey', 'companyKey', 'missingFields', '__remote'
]);
/** Map-like fields whose entries are clocked one by one. */
// v0.6: export const SPLIT = new Set(['customFields']);
// v0.7: the address is clocked part by part too, so a city edit and a country edit on two phones both survive
export const SPLIT = new Set(['customFields', 'address']);

export function clockKey(path: string): string | null {
  const [top, sub] = path.split('.');
  if (DERIVED.has(top)) return null;
  return SPLIT.has(top) && sub ? `${top}.${sub}` : top;
}

/** Marker put on a record that came from another phone, so the hooks keep its clocks as they are. */
export const REMOTE = '__remote';

const json = (v: unknown) => JSON.stringify(v ?? null);
function getPath(o: unknown, path: string): unknown {
  let cur = o as Record<string, unknown> | undefined;
  for (const part of path.split('.')) { if (cur == null || typeof cur !== 'object') return undefined; cur = cur[part] as Record<string, unknown> | undefined; }
  return cur;
}

export function installClockHooks(db: Dexie) {
  const leads = db.table<Lead, string>('leads');
  leads.hook('creating', (_pk, obj) => {
    const o = obj as Lead & { [REMOTE]?: boolean };
    if (o[REMOTE]) { delete o[REMOTE]; return; }
    const t = o.updatedAt || o.createdAt || Date.now();
    const clocks: Record<string, number> = { ...(o.clocks ?? {}) };
    for (const k of Object.keys(o)) {
      if (DERIVED.has(k)) continue;
      if (SPLIT.has(k)) for (const sub of Object.keys((o as unknown as Record<string, Record<string, unknown>>)[k] ?? {})) clocks[`${k}.${sub}`] ??= t;
      else clocks[k] ??= t;
    }
    o.clocks = clocks;
  });
  leads.hook('updating', (mods, _pk, obj) => {
    const m = mods as Record<string, unknown>;
    if (m[REMOTE]) return { [REMOTE]: undefined };
    const t = (typeof m.updatedAt === 'number' ? m.updatedAt : 0) || Date.now();
    const clocks: Record<string, number> = { ...((obj as Lead).clocks ?? {}) };
    let changed = false;
    const stamp = (k: string) => { clocks[k] = Math.max(t, (clocks[k] ?? 0) + 1); changed = true; };
    // v0.6: for (const path of Object.keys(m)) { const k = clockKey(path); if (!k) continue; clocks[k] = Math.max(t, (clocks[k] ?? 0) + 1); changed = true; }
    // v0.7: the database lists every array as changed on each save (it compares them by reference), so only
    // fields whose value really changed get a new clock; otherwise an untouched field would beat a teammate's edit
    for (const path of Object.keys(m)) {
      const k = clockKey(path);
      if (!k) continue;
      const before = getPath(obj, path);
      if (json(before) === json(m[path])) continue;
      if (SPLIT.has(path)) {
        const a = (before ?? {}) as Record<string, unknown>, b = (m[path] ?? {}) as Record<string, unknown>;
        for (const sub of new Set([...Object.keys(a), ...Object.keys(b)])) if (json(a[sub]) !== json(b[sub])) stamp(`${path}.${sub}`);
      } else stamp(k);
    }
    return changed ? { clocks } : undefined;
  });
}


/**
 * Merge two copies of the same lead field by field: the newer edit of each field wins. Equal clocks are settled
 * the same way on every phone (by comparing the values), so all phones end up identical.
 */
export function mergeLead(local: Lead, remote: Lead): Lead {
  const L = local as unknown as Record<string, unknown>;
  const R = remote as unknown as Record<string, unknown>;
  const lc = local.clocks ?? {};
  const rc = remote.clocks ?? {};
  const out: Record<string, unknown> = { ...L };
  const clocks: Record<string, number> = { ...lc };
  const keys = new Set([...Object.keys(L), ...Object.keys(R)].filter((k) => !DERIVED.has(k)));
  const remoteWins = (key: string, lv: unknown, rv: unknown, parent?: string) => {
    // a field with no clock was never set on that phone (records saved before v0.6 have no clocks at all)
    const l = lc[key] ?? (parent ? lc[parent] : undefined) ?? (local.clocks ? 0 : local.updatedAt);
    const r = rc[key] ?? (parent ? rc[parent] : undefined) ?? (remote.clocks ? 0 : remote.updatedAt);
    if (r !== l) return r > l;
    return json(rv) > json(lv);
  };
  for (const k of keys) {
    if (SPLIT.has(k)) {
      const lm = (L[k] ?? {}) as Record<string, unknown>;
      const rm = (R[k] ?? {}) as Record<string, unknown>;
      const merged: Record<string, unknown> = {};
      for (const sub of new Set([...Object.keys(lm), ...Object.keys(rm)])) {
        const key = `${k}.${sub}`;
        if (json(lm[sub]) === json(rm[sub])) { if (lm[sub] !== undefined) merged[sub] = lm[sub]; clocks[key] = Math.max(lc[key] ?? 0, rc[key] ?? 0) || clocks[key]; continue; }
        if (remoteWins(key, lm[sub], rm[sub], k)) { if (rm[sub] !== undefined) merged[sub] = rm[sub]; if (rc[key] ?? rc[k]) clocks[key] = (rc[key] ?? rc[k])!; }
        else if (lm[sub] !== undefined) merged[sub] = lm[sub];
      }
      out[k] = merged;
      continue;
    }
    if (json(L[k]) === json(R[k])) { const c = Math.max(lc[k] ?? 0, rc[k] ?? 0); if (c) clocks[k] = c; continue; }
    if (remoteWins(k, L[k], R[k])) {
      out[k] = R[k];
      if (rc[k] !== undefined) clocks[k] = rc[k]; else delete clocks[k];
      if (R[k] === undefined) delete out[k];
    }
  }
  // v0.6: equal times are settled by name so both phones pick the same one
  const newer = remote.updatedAt !== local.updatedAt ? (remote.updatedAt > local.updatedAt ? remote : local) : (String(remote.updatedBy) > String(local.updatedBy) ? remote : local);
  return { ...(out as unknown as Lead), clocks, updatedAt: Math.max(local.updatedAt, remote.updatedAt), updatedBy: newer.updatedBy, createdAt: Math.min(local.createdAt, remote.createdAt) };
}
