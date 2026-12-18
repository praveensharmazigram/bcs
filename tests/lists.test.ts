// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { describe, it, expect } from 'vitest';
import { editPicklist, mergePicklist, picklistVersion, mergeFieldDef, removeField, fieldLive, fieldDefVersion } from '../src/sync/lists';
import type { CustomFieldDef } from '../src/db/types';

describe('v0.15 dropdown values removed on one phone', () => {
  const base = { key: 'leadQuality', values: ['Hot', 'Warm', 'Cold'] };

  it('reach the other phone', () => {
    const a = editPicklist(base, ['Hot', 'Warm'], 100);
    const b = mergePicklist(base, a);
    expect(b.values).toEqual(['Hot', 'Warm']);
  });

  it('end the same on both phones, whatever the order', () => {
    const a = editPicklist(base, ['Hot', 'Warm'], 100);           // phone A removes Cold
    const b = editPicklist(base, ['Hot', 'Warm', 'Cold', 'VIP'], 120); // phone B adds VIP
    const onA = mergePicklist(a, b);
    const onB = mergePicklist(b, a);
    expect(onA.values.sort()).toEqual(['Hot', 'VIP', 'Warm']);
    expect(picklistVersion(onA)).toBe(picklistVersion(onB));
  });

  it('come back when added again later', () => {
    const removed = editPicklist(base, ['Hot', 'Warm'], 100);
    const again = editPicklist(removed, ['Hot', 'Warm', 'Cold'], 200);
    expect(mergePicklist(removed, again).values).toContain('Cold');
    expect(mergePicklist(again, removed).values).toContain('Cold');
  });

  it('lists from before v0.15 still combine', () => {
    expect(mergePicklist(base, { key: 'leadQuality', values: ['Hot', 'Lukewarm'] }).values).toEqual(['Hot', 'Warm', 'Cold', 'Lukewarm']);
  });
});

describe('v0.15 custom fields removed on one phone', () => {
  const f: CustomFieldDef = { key: 'budget', label: 'Budget', type: 'text', addedAt: 50 };

  it('are removed on the other phone', () => {
    const gone = removeField(f, 100);
    const merged = mergeFieldDef(f, gone);
    expect(fieldLive(merged)).toBe(false);
    expect(fieldDefVersion(mergeFieldDef(gone, f))).toBe(fieldDefVersion(merged));
  });

  it('come back when added again after the removal', () => {
    const gone = removeField(f, 100);
    const again: CustomFieldDef = { ...f, addedAt: 200 };
    expect(fieldLive(mergeFieldDef(gone, again))).toBe(true);
    expect(fieldLive(mergeFieldDef(again, gone))).toBe(true);
  });
});
