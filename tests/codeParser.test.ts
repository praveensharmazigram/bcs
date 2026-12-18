import { describe, it, expect } from 'vitest';
import { parseCodePayload, leadToVCard } from '../src/parse/codeParser';

describe('QR / barcode payloads', () => {
  it('reads a vCard with folded lines and types', () => {
    const v = 'BEGIN:VCARD\r\nVERSION:3.0\r\nN:Sharma;Ravi;;Mr.;\r\nFN:Ravi Sharma\r\nORG:Acme Technologies Pvt Ltd\r\nTITLE:Head of Sales\r\nTEL;TYPE=CELL:+91 98765 43210\r\nTEL;TYPE=WORK,FAX:011-4567 8900\r\nEMAIL;TYPE=INTERNET:Ravi.Sharma@Acme.in\r\nURL:www.acme.in\r\nURL:https://www.linkedin.com/in/ravi\r\n -sharma\r\nADR;TYPE=WORK:;;12 MG Road;Gurugram;Haryana;122001;India\r\nEND:VCARD';
    const r = parseCodePayload(v, 'QRCode', 'IN');
    expect(r.kind).toBe('vcard');
    expect(r.isContact).toBe(true);
    expect(r.fields.firstName).toBe('Ravi');
    expect(r.fields.lastName).toBe('Sharma');
    expect(r.fields.company).toContain('Acme Technologies');
    expect(r.fields.emails?.[0].value).toBe('ravi.sharma@acme.in');
    expect(r.fields.phones?.[0]).toMatchObject({ e164: '+919876543210', type: 'mobile' });
    expect(r.fields.phones?.[1].type).toBe('fax');
    expect(r.fields.websites).toEqual(['https://www.acme.in']);
    expect(r.fields.linkedin).toContain('linkedin.com/in/ravi-sharma');
    expect(r.fields.address).toMatchObject({ line1: '12 MG Road', city: 'Gurugram', postalCode: '122001', country: 'India' });
  });

  it('reads MECARD and BIZCARD', () => {
    const m = parseCodePayload('MECARD:N:Doe,John;TEL:+1 415 555 0134;EMAIL:john@doe.com;ORG:Doe Inc;;', 'QRCode', 'US');
    expect(m.fields).toMatchObject({ firstName: 'John', lastName: 'Doe', company: 'Doe Inc' });
    expect(m.fields.phones?.[0].e164).toBe('+14155550134');
    const b = parseCodePayload('BIZCARD:N:Asha;X:Rao;T:CTO;C:Byte Labs;B:+91 80 4000 1234;E:asha@bytelabs.io;;', 'QRCode', 'IN');
    expect(b.fields).toMatchObject({ firstName: 'Asha', lastName: 'Rao', title: 'CTO', company: 'Byte Labs' });
    expect(b.fields.emails?.[0].value).toBe('asha@bytelabs.io');
  });

  it('handles links, email, phone, Wi-Fi and product codes', () => {
    expect(parseCodePayload('https://www.linkedin.com/in/jane-doe/').kind).toBe('linkedin');
    expect(parseCodePayload('https://example.com/about').fields.websites?.[0]).toContain('example.com');
    expect(parseCodePayload('mailto:sales@example.com?subject=hi').fields.emails?.[0].value).toBe('sales@example.com');
    expect(parseCodePayload('tel:+919811122233', 'QRCode', 'IN').fields.phones?.[0].e164).toBe('+919811122233');
    const w = parseCodePayload('WIFI:T:WPA;S:Expo Hall;P:secret123;;');
    expect(w.kind).toBe('wifi');
    expect(w.note).toBe('Wi-Fi network: Expo Hall');
    expect(JSON.stringify(w)).not.toContain('secret123');
    const p = parseCodePayload('8901234567890', 'EAN-13');
    expect(p).toMatchObject({ kind: 'product', isContact: false });
    expect(parseCodePayload('Visit stall B12').kind).toBe('text');
  });

  it('round-trips a lead through vCard', () => {
    const v = leadToVCard({ leadId: 'LD-261217-K7QX-0001', firstName: 'Ravi', lastName: 'Sharma', fullName: 'Ravi Sharma', company: 'Acme; Co', title: 'CEO',
      emails: [{ value: 'ravi@acme.in' }], phones: [{ e164: '+919876543210', display: '+91 98765 43210', type: 'mobile' }], websites: ['https://acme.in'] });
    const r = parseCodePayload(v, 'QRCode', 'IN');
    expect(r.fields).toMatchObject({ firstName: 'Ravi', lastName: 'Sharma', title: 'CEO' });
    expect(r.fields.company).toContain('Acme; Co');
    expect(r.fields.phones?.[0].e164).toBe('+919876543210');
    expect(r.note).toContain('LD-261217-K7QX-0001');
  });
});
