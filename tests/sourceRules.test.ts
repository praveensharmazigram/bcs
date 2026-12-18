// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { LeadDB } from '../src/db/schema';
import { ensureSetup, saveSettings } from '../src/services/settings';
import { emptyLead, saveLead } from '../src/db/repos/leads';
import { exportZohoCsv } from '../src/services/export';
import { ruleFor, applySourceRule, CARD_SCANNER_RULES } from '../src/services/sourceRules';

describe('Lead Source rules', () => {
  it('matches the whole name, ignoring case and spaces', () => {
    expect(CARD_SCANNER_RULES).toHaveLength(21);
    expect(ruleFor(CARD_SCANNER_RULES, '  zoho   form ')?.status).toBe('Marketing Engaged');
    expect(ruleFor(CARD_SCANNER_RULES, 'Zoho Webinar')?.quality).toBe('Dead');
    expect(ruleFor(CARD_SCANNER_RULES, 'Webinar')?.quality).toBe('Warm');
    expect(ruleFor(CARD_SCANNER_RULES, 'Unknown')).toBeUndefined();
  });
  it('fills only empty fields', () => {
    expect(applySourceRule({ source: 'Event' }, CARD_SCANNER_RULES)).toMatchObject({ leadQuality: 'Warm', status: 'Marketing Engaged' });
    expect(applySourceRule({ source: 'Event', leadQuality: 'Hot' }, CARD_SCANNER_RULES).leadQuality).toBe('Hot');
  });
  // v0.15: it('applies on save and in the Zoho file', ...) — v0.17: rules are off; they no longer change saved leads or the Zoho file
  it('v0.17: does not change saved leads or the Zoho file', async () => {
    const d = new LeadDB('rules-1');
    await ensureSetup(d);
    await saveSettings({ sourceRules: [] }, d); // v0.15: the Card Scanner table is now there from the start; clear it to test "no rules"
    const old = await saveLead({ ...emptyLead(), fullName: 'Asha Rao', company: 'Old Co', source: 'Book A Demo' }, {}, d);
    if (old.status !== 'saved') throw new Error();
    expect(old.lead.status).toBeFalsy(); // no rules yet
    await saveSettings({ sourceRules: CARD_SCANNER_RULES }, d);
    const r = await saveLead({ ...emptyLead(), fullName: 'Om Das', company: 'New Co', source: 'Lusha' }, {}, d);
    if (r.status !== 'saved') throw new Error();
    // v0.15: expect(r.lead).toMatchObject({ leadQuality: 'Cool', status: 'Nurture' });
    expect(r.lead.leadQuality).toBeFalsy();
    expect(r.lead.status).toBeFalsy();
    const text = await (await exportZohoCsv([old.lead], d)).blob.text();
    // v0.15: expect(text).toContain('Marketing Qualified'); // the older lead gets the rule in the file
    expect(text).not.toContain('Marketing Qualified');
  });
});
