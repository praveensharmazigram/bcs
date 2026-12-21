// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.24: several people on one photo (made-up cards)
import { describe, it, expect } from 'vitest';
import { splitPeople, fillShared } from '../src/parse/people';
import type { OcrLine } from '../src/parse/types';

const L = (text: string, x: number, y: number, w = 300, h = 30): OcrLine => ({ text, x, y, w, h, score: 0.95 } as OcrLine);

describe('splitPeople', () => {
  it('cuts two cards side by side into two people', () => {
    const lines = [
      L('Asha Verma', 20, 20), L('Sales Manager', 20, 60), L('asha.verma@northwind.test', 20, 100),
      L('Ravi Menon', 600, 20), L('Product Head', 600, 60), L('ravi@bluepeak.test', 600, 100)
    ];
    const parts = splitPeople(lines);
    expect(parts).toHaveLength(2);
    expect(parts[0].map((l) => l.text)).toContain('Asha Verma');
    expect(parts[1].map((l) => l.text)).toContain('Ravi Menon');
  });

  it('cuts one card naming two people one under the other', () => {
    const lines = [
      L('Northwind Traders', 20, 10), L('Asha Verma', 20, 60), L('asha@northwind.test', 20, 100),
      L('Ravi Menon', 20, 220), L('ravi@northwind.test', 20, 260)
    ];
    const parts = splitPeople(lines);
    expect(parts).toHaveLength(2);
    expect(parts[1].map((l) => l.text)).toEqual(['Ravi Menon', 'ravi@northwind.test']);
  });

  it('keeps one person whole', () => {
    const lines = [L('Asha Verma', 20, 20), L('asha@northwind.test', 20, 60), L('info@northwind.test', 20, 100)];
    expect(splitPeople(lines)).toEqual([lines]);
  });

  it('keeps one person with two addresses whole', () => {
    const lines = [L('Asha Verma', 20, 20), L('asha@northwind.test', 20, 60), L('asha@bluepeak.test', 400, 60)];
    expect(splitPeople(lines)).toHaveLength(1);
  });
});

describe('fillShared', () => {
  it('fills company and website for a person of the same company only', () => {
    const whole = { company: 'Northwind Traders', websites: [{ value: 'northwind.test' }], emails: [{ value: 'asha@northwind.test' }, { value: 'ravi@northwind.test' }] } as never;
    const same = fillShared({ emails: [{ value: 'ravi@northwind.test' }] } as never, whole);
    expect(same.company).toBe('Northwind Traders');
    const other = fillShared({ emails: [{ value: 'kim@other.test' }] } as never, whole);
    expect(other.company).toBeUndefined();
  });
});
