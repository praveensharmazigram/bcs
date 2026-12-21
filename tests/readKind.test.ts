// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.25: source type and reading confidence (made-up cards)
import { describe, it, expect } from 'vitest';
import { sourceTypeOf, confidenceOf } from '../src/parse/readKind';
import { parseCard } from '../src/parse/cardParser';
import type { OcrLine } from '../src/parse/types';
import type { Lead } from '../src/db/types';

const L = (text: string, y: number, score = 0.97): OcrLine => ({ text, x: 20, y, w: 300, h: 30, score } as OcrLine);
const mail = (v: string) => ({ value: v }) as Lead['emails'][number];

describe('sourceTypeOf', () => {
  it('names a badge, handwriting or a card', () => {
    expect(sourceTypeOf({ badge: true, handwritten: true })).toBe('badge');
    expect(sourceTypeOf({ handwritten: true })).toBe('handwritten');
    expect(sourceTypeOf({})).toBe('card');
  });
  it('finds a badge from the role printed on it', () => {
    expect(parseCard([L('FINTECH SUMMIT 2026', 10), L('Asha Verma', 60), L('Northwind Traders', 100), L('DELEGATE', 140)]).badge).toBe(true);
  });
});

describe('confidenceOf', () => {
  const lines = [L('Asha Verma', 10), L('asha.verma@northwind.test', 50)];
  it('is high when name and a contact read clearly and agree', () => {
    expect(confidenceOf(lines, { fullName: 'Asha Verma', emails: [mail('asha.verma@northwind.test')] })).toBe('high');
  });
  it('is high for a company card with no person printed', () => {
    expect(confidenceOf(lines, { company: 'Northwind Traders', emails: [mail('info@northwind.test')] })).toBe('high');
  });
  it('drops when one address is read two ways', () => {
    expect(confidenceOf(lines, { fullName: 'Asha Verma', emails: [mail('asha@northwind.test'), mail('asha@nortwlnd.test')] })).toBe('medium');
  });
  it('is low when the text reads poorly or nothing useful is found', () => {
    expect(confidenceOf([L('Asha Verma', 10, 0.4), L('asha@northwind.test', 50, 0.5)], { fullName: 'Asha Verma', emails: [mail('asha@northwind.test')] })).toBe('low');
    expect(confidenceOf(lines, {})).toBe('low');
  });
});
