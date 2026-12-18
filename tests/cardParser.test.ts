import { describe, it, expect } from 'vitest';
import { parseCard } from '../src/parse/cardParser';
import { cardToLead } from '../src/parse/cardToLead';
import { clusterLines } from '../src/parse/cluster';
import { dHashFromGray, hamming } from '../src/utils/dhash';
import type { OcrLine } from '../src/parse/types';

let row = 0;
const L = (text: string, h = 20, x = 20, y?: number): OcrLine => ({ text, x, y: y ?? (row += 30), w: text.length * h * 0.5, h, score: 0.95 });
const card = (...ls: OcrLine[]) => { row = 0; return ls; };

describe('card parser fixtures', () => {
  it('Indian card with labels, Pvt Ltd company and address', () => {
    row = 0;
    const p = parseCard([
      L('ACME TECHNOLOGIES PVT. LTD.', 30), L('Ravi Kumar Sharma', 26), L('Senior Manager - Business Development'),
      L('M: +91 98765 43210 | T: 0124-4567890'), L('E: ravi.sharma@acmetech.in'), L('www.acmetech.in'),
      L('Plot 21, Sector 44, Gurugram, Haryana 122003, India')
    ]);
    expect(p.fullName).toBe('Ravi Kumar Sharma');
    expect(p.company).toBe('ACME TECHNOLOGIES PVT. LTD.');
    expect(p.title).toBe('Senior Manager - Business Development');
    expect(p.emails).toEqual(['ravi.sharma@acmetech.in']);
    expect(p.websites).toEqual(['https://www.acmetech.in']);
    expect(p.phones.map((x) => x.label)).toEqual(['mobile', 'work']);
    expect(p.postalCode).toBe('122003');
    expect(p.city).toBe('Gurugram');
    expect(p.state).toBe('Haryana');
    expect(p.country).toBe('India');
    const lead = cardToLead(p, 'IN');
    expect(lead.phones![0].e164).toBe('+919876543210');
    expect(lead.phones![1].type).toBe('work');
    expect(lead.company).toBe('Acme Technologies Pvt. Ltd.');
    expect(lead.firstName).toBe('Ravi');
  });

  it('US card, name in caps, company matched by domain, fax', () => {
    const p = parseCard(card(
      L('Brightline', 34), L('JANE DOE', 24), L('VP, Customer Success'),
      L('Tel (415) 555-2671 Fax (415) 555-2672'), L('jane@brightline.io'), L('500 Market Street, Suite 300'), L('San Francisco, CA 94105')
    ));
    expect(p.fullName).toBe('JANE DOE');
    expect(p.company).toBe('Brightline');
    expect(p.title).toBe('VP, Customer Success');
    expect(p.phones.map((x) => x.label)).toEqual(['work', 'fax']);
    expect(p.postalCode).toBe('94105');
    const lead = cardToLead(p, 'US');
    expect(lead.fullName).toBe('Jane Doe');
    expect(lead.phones![1].type).toBe('fax');
  });

  it('minimal card with OCR slips and gmail', () => {
    const p = parseCard(card(L('Priya Nair', 28), L('Freelance Designer'), L('priya.nair (at) gmail,com'), L('+91 99OO1 23456')));
    expect(p.fullName).toBe('Priya Nair');
    expect(p.emails).toEqual(['priya.nair@gmail.com']);
    expect(p.title).toBe('Freelance Designer');
    expect(p.company).toBeUndefined();
    expect(cardToLead(p, 'IN').phones![0].e164).toBe('+919900123456');
  });

  it('falls back to the email for the name', () => {
    const p = parseCard(card(L('Globex Corporation', 30), L('amit.verma@globex.com'), L('+44 20 7946 0958')));
    expect(p.company).toBe('Globex Corporation');
    expect(p.fullName).toBe('Amit Verma');
    expect(p.confidence.fullName).toBeLessThan(0.5);
  });

  it('linkedin and multiple numbers on one line', () => {
    const p = parseCard(card(L('Karan Mehta', 26), L('Founder & CEO'), L('Zentrix Labs'), L('98111 22233 / 98111 44455'), L('linkedin.com/in/karanmehta')));
    expect(p.linkedin).toBe('https://linkedin.com/in/karanmehta');
    expect(p.phones).toHaveLength(2);
    expect(p.company).toBe('Zentrix Labs');
  });
});

describe('multi-card clustering', () => {
  it('splits two cards side by side and one below', () => {
    const a = [L('Ravi Kumar', 20, 20, 20), L('Acme Ltd', 20, 20, 50), L('ravi@acme.com', 20, 20, 80)];
    const b = [L('Jane Doe', 20, 600, 25), L('Brightline', 20, 600, 55), L('jane@brightline.io', 20, 600, 85)];
    const c = [L('Karan Mehta', 20, 30, 500), L('Zentrix Labs', 20, 30, 530)];
    const regions = clusterLines([...b, ...c, ...a]);
    expect(regions).toHaveLength(3);
    expect(regions[0].lines.map((l) => l.text)).toContain('Ravi Kumar');
    expect(regions[1].lines.map((l) => l.text)).toContain('Jane Doe');
    expect(regions[2].lines.map((l) => l.text)).toContain('Karan Mehta');
  });
});

describe('dHash', () => {
  it('near-identical images hash close, different images far', () => {
    const g = Array.from({ length: 72 }, (_, i) => (i * 37) % 255);
    const g2 = g.map((v) => v + 3);
    const g3 = [...g].reverse();
    expect(hamming(dHashFromGray(g), dHashFromGray(g2))).toBe(0);
    expect(hamming(dHashFromGray(g), dHashFromGray(g3))).toBeGreaterThan(20);
  });
});
