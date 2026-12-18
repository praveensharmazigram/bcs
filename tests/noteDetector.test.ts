import { describe, it, expect } from 'vitest';
import { detectFromText, parseDateExpr, type DetectContext } from '../src/parse/noteDetector';
import { extractiveSummary } from '../src/parse/summary';

const today = new Date(2026, 11, 17); // Thu 17 Dec 2026
const ctx: DetectContext = {
  picklists: {
    leadQuality: ['Hot', 'Warm', 'Cold'],
    opportunityType: ['New Business', 'Partnership', 'Upsell', 'Renewal', 'Vendor', 'Other'],
    status: ['New', 'Contacted', 'Qualified', 'Proposal', 'Won', 'Lost'],
    source: ['Event', 'Meeting', 'Referral', 'Walk-in', 'Website', 'Other']
  },
  defs: [],
  defaultCountry: 'IN',
  today
};
const get = (text: string, field: string, c: DetectContext = ctx) => detectFromText(text, c).find((d) => d.field === field);

describe('dates', () => {
  it('reads relative and written dates', () => {
    expect(parseDateExpr('tomorrow', today)).toBe('2026-12-18');
    expect(parseDateExpr('kal', today)).toBe('2026-12-18');
    expect(parseDateExpr('next week', today)).toBe('2026-12-24');
    expect(parseDateExpr('Monday', today)).toBe('2026-12-21');
    expect(parseDateExpr('next friday', today)).toBe('2026-12-18');
    expect(parseDateExpr('in 2 weeks', today)).toBe('2026-12-31');
    expect(parseDateExpr('5th Jan', today)).toBe('2027-01-05');
    expect(parseDateExpr('Dec 20', today)).toBe('2026-12-20');
    expect(parseDateExpr('05/01/2027', today)).toBe('2027-01-05');
    expect(parseDateExpr('05/01/2027', today, false)).toBe('2027-05-01');
    expect(parseDateExpr('31/02', today)).toBeNull();
    expect(parseDateExpr('end of month', today)).toBe('2026-12-31');
  });
});

describe('note detection', () => {
  it('finds quality, opportunity, budget, timeline and follow-up', () => {
    const t = 'Met Rahul Sharma at the expo. Very interested in our CRM, looking for a solution for 50 users. Budget around ₹5 lakh, planning to buy in Q1. Follow up next Monday with a demo.';
    expect(get(t, 'leadQuality')?.value).toBe('Hot');
    expect(get(t, 'opportunityType')?.value).toBe('New Business');
    expect(get(t, 'fact.budget')?.value).toBe('₹5 lakh');
    expect(get(t, 'fact.timeline')?.value).toBe('in Q1');
    expect(get(t, 'fact.followUp')?.value).toBe('2026-12-21');
    expect(get(t, 'fullName')?.value).toBe('Rahul Sharma');
    expect(get(t, 'source')?.value).toBe('Event');
  });

  it('does not read "not interested" as interested', () => {
    expect(get('He is not interested right now, maybe next year.', 'leadQuality')?.value).toBe('Cold');
    expect(get('Quality: warm. Wants pricing.', 'leadQuality')?.confidence).toBeGreaterThan(0.9);
  });

  it('maps a renamed quality picklist by position', () => {
    const c = { ...ctx, picklists: { ...ctx.picklists, leadQuality: ['A', 'B', 'C'] } };
    expect(get('very keen, ready to buy', 'leadQuality', c)?.value).toBe('A');
  });

  it('finds contacts, company and title in a transcript', () => {
    const t = 'Her email is priya.k@acme-tech.in and mobile 98765 43210. She works at Acme Technologies Pvt Ltd. She is the Head of Procurement at Acme. Website acme-tech.in. Order of 12/12/2026.';
    expect(get(t, 'emails')?.value).toEqual(['priya.k@acme-tech.in']);
    expect(get(t, 'phones')?.value).toEqual(['+91 98765 43210']);
    expect(String(get(t, 'company')?.value)).toMatch(/^Acme Technologies/);
    expect(get(t, 'title')?.value).toBe('Head Of Procurement');
    expect(get(t, 'websites')?.value).toEqual(['https://acme-tech.in']);
  });

  it('detects partnership, renewal and Hinglish cues', () => {
    expect(get('They want to become a channel partner in Pune', 'opportunityType')?.value).toBe('Partnership');
    expect(get('Contract expires in March, wants to renew', 'opportunityType')?.value).toBe('Renewal');
    expect(get('bahut interested hai, kal call karna', 'leadQuality')?.value).toBe('Hot');
    expect(get('bahut interested hai, kal call karna', 'fact.followUp')?.value).toBe('2026-12-18');
  });

  it('fills custom fields from hints and routes facts into them', () => {
    const c: DetectContext = {
      ...ctx,
      defs: [
        { key: 'industry', label: 'Industry', type: 'picklist', options: ['Banking', 'Retail', 'Healthcare'] },
        { key: 'teamSize', label: 'Team size', type: 'number', autoDetectHints: ['employees'] },
        { key: 'nextCall', label: 'Next call', type: 'date', autoDetectHints: ['follow up'] },
        { key: 'dealValue', label: 'Deal value', type: 'number' },
        { key: 'gstRegistered', label: 'GST registered', type: 'checkbox', autoDetectHints: ['gst'] }
      ]
    };
    const t = 'Retail chain with 120 employees, GST number shared. Budget 2.5 lakh. Follow up on 5 Jan.';
    const d = detectFromText(t, c);
    const f = (k: string) => d.find((x) => x.field === k);
    expect(f('cf.industry')?.value).toBe('Retail');
    expect(f('cf.teamSize')?.value).toBe(120);
    expect(f('cf.nextCall')?.value).toBe('2027-01-05');
    expect(f('cf.dealValue')?.value).toBe(250000);
    expect(f('cf.gstRegistered')?.value).toBe(true);
  });

  it('ignores dates and small counts as phone numbers, and finds nothing in empty text', () => {
    expect(get('Meeting on 12-12-2026 with 25 people', 'phones')).toBeUndefined();
    expect(detectFromText('   ', ctx)).toEqual([]);
  });
});

describe('extractive summary', () => {
  it('keeps the key facts and the most useful sentences', () => {
    const notes = ['[LD-1_V1.webm] Hello. Very interested in the inventory module. They currently use spreadsheets and have stock issues. Nice weather today. Budget around ₹5 lakh.'];
    const dets = detectFromText(notes[0], ctx);
    const s = extractiveSummary(notes, dets);
    expect(s.split('\n')[0]).toBe('Hot lead · Budget ₹5 lakh.');
    expect(s).toContain('inventory module');
    expect(s).toContain('spreadsheets');
    expect(s).not.toContain('weather');
    expect(s).not.toContain('[LD-1');
  });
});
