// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { describe, it, expect } from 'vitest';
import { tidyAddress, verifyStateCountry, countryIso, cityFromAddress, geoEntryFor } from '../src/services/geo';
import { cardToLead } from '../src/parse/cardToLead';
import { qrChecks } from '../src/services/scanQueue';
import type { ParsedCard } from '../src/parse/types';

const card = (p: Partial<ParsedCard>): ParsedCard => ({ emails: [], phones: [], websites: [], confidence: {}, unused: [], rawText: '', ...p });

describe('geo (Card Scanner rules)', () => {
  it('knows countries by alias and checks states', () => {
    expect(geoEntryFor('UAE')?.entry.display).toBe('United Arab Emirates');
    expect(verifyStateCountry('India', 'Maharashtra')).toBe('');
    expect(verifyStateCountry('India', 'Texas')).toMatch(/not recognised/);
    expect(verifyStateCountry('Narnia', '')).toMatch(/not found/);
    expect(countryIso('India')).toBe('IN');
    expect(countryIso('USA')).toBe('US');
  });
  it('moves a postcode out of State and finds the state in the address', () => {
    const t = tidyAddress({ line1: 'Plot 4, Andheri East, Mumbai, Maharashtra 400069', state: '400069', country: 'india' });
    expect(t.address?.state).toBe('Maharashtra');
    expect(t.address?.postalCode).toBe('400069');
    expect(t.address?.country).toBe('India');
    expect(t.notes.join(' ')).toMatch(/postal code/);
  });
  it('works out the city and the country from the state', () => {
    expect(cityFromAddress('12 MG Road, Indiranagar, Bengaluru, Karnataka', geoEntryFor('India')?.entry)).toBe('Bengaluru');
    const t = tidyAddress({ line1: 'x', state: 'Maharashtra' });
    expect(t.address?.country).toBe('India');
  });
});

describe('phones use the card country', () => {
  it('adds the code from the card country, not Settings', () => {
    const l = cardToLead(card({ phones: [{ raw: '0412 345 678' }], addressLine: 'Sydney NSW 2000, Australia', country: 'Australia' }), 'IN');
    expect(l.phones?.[0].e164).toBe('+61412345678');
    expect(l.checks?.join(' ')).toMatch(/country code added .* card country/);
  });
  it('fixes a code printed without the plus', () => {
    const l = cardToLead(card({ phones: [{ raw: 'Tel.: 91-22-61285900' }], country: 'India', addressLine: 'Mumbai, India' }), 'IN');
    expect(l.phones?.[0].e164).toBe('+912261285900');
  });
});

describe('QR vs card', () => {
  it('says what the QR filled and where it differs', () => {
    const n = qrChecks({ company: 'Acme Ltd', emails: [{ value: 'a@acme.com' }] }, { company: 'Acme Limited', emails: [] });
    expect(n[0]).toMatch(/from the QR code: Email/);
    expect(n[1]).toMatch(/QR company differs/);
  });
});
