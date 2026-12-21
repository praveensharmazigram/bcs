// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.21: reading rules added from the bench misses (made-up cards, same shapes as the real ones)
import { describe, it, expect } from 'vitest';
import { parseCard } from '../src/parse/cardParser';
import { cardToLead } from '../src/parse/cardToLead';
import type { OcrLine } from '../src/parse/types';

let row = 0;
const L = (text: string, h = 20): OcrLine => ({ text, x: 20, y: (row += 30), w: text.length * h * 0.5, h, score: 0.95 });
const card = (...texts: (string | [string, number])[]) => { row = 0; return texts.map((t) => (Array.isArray(t) ? L(t[0], t[1]) : L(t))); };

describe('reading rules v0.21', () => {
  it('titles joined by a hyphen or & are titles', () => {
    expect(parseCard(card(['Ravi Menon', 30], 'Vice President-IT', 'Kerala Microloans Ltd.', 'ravi.m@keralamicro.com')).title).toBe('Vice President-IT');
    expect(parseCard(card(['Neha Joshi', 30], 'CPO&CO-FOUNDER', 'neha@quickloan.ai')).title).toBe('CPO&CO-FOUNDER');
  });

  it('a bracket line after the title joins it; a title only in brackets loses them', () => {
    expect(parseCard(card(['Amit Rao', 30], 'General Manager', '(IT-Special Projects)', 'amit@example.co.in')).title).toBe('General Manager (IT-Special Projects)');
    expect(parseCard(card(['Amit Rao', 30], '(Managing Partner)', 'amit@gmail.com')).title).toBe('Managing Partner');
  });

  it('a logo read with a slip is matched to the domain', () => {
    expect(parseCard(card(['AVDILE', 60], 'Jupiter Block, Prestige Tech Park', 'Bengaluru 560103', 'info@andile.in')).company).toBe('Andile');
  });

  it('a company whose initials are the domain beats the logo text', () => {
    const p = parseCard(card(['OSBI', 80], 'STATE BANKOF INDIA', ['Anil Gupta', 30], 'General Manager', 'anil.g@sbi.co.in'));
    expect(p.company).toBe('STATE BANKOF INDIA');
  });

  it('a company name at the front of an address line is split off', () => {
    const p = parseCard(card('raj.k@northbank.in', 'NORTH BANK Limited, Tower 2, 3rd Floor, Link Road', 'Andheri (East), Mumbai-400069'));
    expect(p.company).toBe('NORTH BANK Limited');
  });

  it('on an event badge the event website does not give the company', () => {
    const p = parseCard(card(['GLOBAL', 32], 'TECH', 'EXPO', ['Suresh Patil', 38], 'KumarRaoFinancialservices', 'Delegate', 'www.globaltechexpo.com'));
    expect(p.company).toBe('Kumar Rao Financial services');
    expect(p.fullName).toBe('Suresh Patil');
  });

  it('a line naming a known city is the address, not the name', () => {
    const f = cardToLead(parseCard(card(['ZEVRA', 80], 'Whitefield Bengaluru', 'Karnataka, India', 'info@zevra.in')), 'IN');
    expect(f.fullName).toBeUndefined();
    expect(f.address?.city).toBe('Bengaluru');
  });

  it('country from the phone code when the card names none', () => {
    const f = cardToLead(parseCard(card(['Mei Tan', 30], 'Principal Consultant', '+65 9123 4567', 'mei@lionadvisory.com')), 'IN');
    expect(f.address?.country).toBe('Singapore');
    expect(f.checks?.some((c) => c.includes('phone code'))).toBe(true);
  });
});

// v0.30: an email whose @ was not read
import { parseCard as parseCard30 } from '../src/parse/cardParser';
import { describe as describe30, it as it30, expect as expect30 } from 'vitest';
describe30('lost @ in an email', () => {
  const L = (text: string, y: number) => ({ text, x: 10, y, w: 300, h: 24, score: 0.9 });
  it30('puts the @ back when the line ends with the card\'s own domain', () => {
    const p = parseCard30([L('Asha Verma', 10), L('asha.vermanorthwindtraders.com', 50), L('www.northwindtraders.com', 90)] as never);
    expect30(p.emails).toContain('asha.verma@northwindtraders.com');
    expect30(p.websites.join(' ')).not.toContain('asha');
  });
  it30('leaves a real sub-site alone', () => {
    const p = parseCard30([L('Asha Verma', 10), L('careers.northwindtraders.com', 50), L('asha@northwindtraders.com', 90)] as never);
    expect30(p.emails).toEqual(['asha@northwindtraders.com']);
    expect30(p.websites.join(' ')).toContain('careers.northwindtraders.com');
  });
});

// v0.31: surname on its own line, and the company line that is exactly the domain name
describe30('name and company from the email', () => {
  const L = (text: string, y: number) => ({ text, x: 10, y, w: 300, h: 24, score: 0.9 });
  it30('adds a surname spelled in the mailbox', () => {
    const p = parseCard30([L('ASHA VERMA', 10), L('NAIK', 40), L('Sales Manager', 70), L('avnaik@northwindtraders.com', 100)] as never);
    expect30(p.fullName).toBe('ASHA VERMA NAIK');
  });
  it30('adds a surname given as an initial (first.n@)', () => {
    const p = parseCard30([L('ASHA VERMA', 10), L('Sales Manager', 40), L('asha.n@northwindtraders.com', 70), L('NAIK', 200)] as never);
    expect30(p.fullName).toBe('ASHA VERMA NAIK');
  });
  it30('does not add the brand as a surname', () => {
    const p = parseCard30([L('Asha Verma', 10), L('Northwind', 40), L('asha@northwind.com', 70)] as never);
    expect30(p.fullName).toBe('Asha Verma');
  });
  it30('prefers the company line that is exactly the domain name', () => {
    const p = parseCard30([L('NorthwindTm Traders Private Limited', 10), L('Asha Verma', 60), L('Northwind Traders Private Limited', 90), L('asha@northwind.com', 120)] as never);
    expect30(p.company).toBe('Northwind Traders Private Limited');
  });
});

// v0.37: the company or brand line is never taken as the person's name
describe30('company is not the person', () => {
  const L = (text: string, y: number, h = 24) => ({ text, x: 10, y, w: 300, h, score: 0.9 });
  it30('a big brand line matching the domain is not a name', () => {
    const p = parseCard30([L('NORTHWIND TRADERS', 10, 60), L('info@northwind.com', 80), L('+91 98200 12345', 110)] as never);
    expect30(p.fullName).toBeUndefined();
    expect30(p.company).toBe('NORTHWIND TRADERS');
  });
  it30('the person still wins when a brand line is also there', () => {
    const p = parseCard30([L('NORTHWIND TRADERS', 10, 60), L('Asha Verma', 80), L('Sales Manager', 110), L('asha@northwind.com', 140)] as never);
    expect30(p.fullName).toBe('Asha Verma');
    expect30(p.company).toBe('NORTHWIND TRADERS');
  });
});
