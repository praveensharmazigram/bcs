// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: dropdown values and custom fields that are removed on one phone are now removed on linked phones too.
 * Each value (and each field) keeps the time it was last added and last removed. Phones merge by keeping the
 * latest time of each, so they always end up with the same list in any order, and a value removed and then
 * added again comes back everywhere.
 */
import type { Picklist, CustomFieldDef } from '../db/types';

type Stamps = Record<string, number>;

function maxStamps(a: Stamps = {}, b: Stamps = {}): Stamps {
  const out: Stamps = { ...a };
  for (const [k, t] of Object.entries(b)) if (!(k in out) || t > out[k]) out[k] = t;
  return out;
}

const sorted = (o: Stamps = {}) => Object.keys(o).sort().map((k) => [k, o[k]]);

/** A value stays when it was added after its last removal (values from before v0.15 have no times and stay). */
const alive = (v: string, added: Stamps = {}, removed: Stamps = {}) => !(v in removed) || (added[v] ?? 0) > removed[v];

/** Saves a new list of values typed in Settings, noting which were added and which were removed. */
export function editPicklist(old: Picklist | undefined, values: string[], now = Date.now()): Picklist {
  const before = new Set(old?.values ?? []);
  const after = new Set(values);
  const added = { ...(old?.added ?? {}) };
  const removed = { ...(old?.removed ?? {}) };
  for (const v of after) if (!before.has(v)) added[v] = now;
  for (const v of before) if (!after.has(v)) removed[v] = now;
  return { key: old?.key ?? '', ...old, values, added, removed };
}

/** Combines this phone's list with one from another phone. Local order first, new values after. */
export function mergePicklist(local: Picklist | undefined, remote: Picklist): Picklist {
  if (!local) return { ...remote, values: remote.values.filter((v) => alive(v, remote.added, remote.removed)) };
  const added = maxStamps(local.added, remote.added);
  const removed = maxStamps(local.removed, remote.removed);
  const all = [...local.values, ...remote.values.filter((v) => !local.values.includes(v))];
  // a value this phone removed is not in local.values, but may have been added again elsewhere later
  for (const v of Object.keys(added)) if (!all.includes(v)) all.push(v);
  const out: Picklist = { key: local.key, values: all.filter((v) => alive(v, added, removed)) };
  if (Object.keys(added).length) out.added = added;
  if (Object.keys(removed).length) out.removed = removed;
  return out;
}

export function picklistVersion(p: Picklist): string {
  return JSON.stringify([[...p.values].sort(), sorted(p.added), sorted(p.removed)]);
}

/** A custom field shows only when it was not removed, or was added again after it was removed. */
export const fieldLive = (f: CustomFieldDef) => !f.deletedAt || (f.addedAt ?? 0) > f.deletedAt;

/** Marks a custom field as removed (kept as a marker so linked phones remove it too). */
export function removeField(f: CustomFieldDef, now = Date.now()): CustomFieldDef {
  return { ...f, deletedAt: now };
}

/** Combines a custom field from another phone with this phone's copy. */
export function mergeFieldDef(local: CustomFieldDef | undefined, remote: CustomFieldDef): CustomFieldDef {
  if (!local) return remote;
  const newer = (remote.addedAt ?? 0) > (local.addedAt ?? 0) ? remote : local;
  const options = local.options || remote.options ? [...(local.options ?? []), ...(remote.options ?? []).filter((o) => !(local.options ?? []).includes(o))] : undefined;
  const hints = local.autoDetectHints || remote.autoDetectHints ? [...new Set([...(local.autoDetectHints ?? []), ...(remote.autoDetectHints ?? [])])] : undefined;
  const addedAt = Math.max(local.addedAt ?? 0, remote.addedAt ?? 0) || undefined;
  const deletedAt = Math.max(local.deletedAt ?? 0, remote.deletedAt ?? 0) || undefined;
  const out: CustomFieldDef = { ...newer, options, autoDetectHints: hints };
  if (addedAt) out.addedAt = addedAt; else delete out.addedAt;
  if (deletedAt) out.deletedAt = deletedAt; else delete out.deletedAt;
  return out;
}

export function fieldDefVersion(f: CustomFieldDef): string {
  return JSON.stringify([[...(f.options ?? [])].sort(), [...(f.autoDetectHints ?? [])].sort(), f.addedAt ?? 0, f.deletedAt ?? 0]);
}
