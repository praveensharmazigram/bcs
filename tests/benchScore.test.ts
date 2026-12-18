// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { describe, it, expect } from 'vitest';
import { scoreCard, summarize } from '../src/services/benchScore';

describe('v0.17 reading bench scorer', () => {
  const truth = [{ first_name: 'Asha', last_name: 'Rao', company: 'Acme Labs Pvt. Ltd.', phones: ['+91 98450 12345', '080-4123 4567'], emails: ['asha@acme.in'], city: 'Bangalore' }];

  it('scores loosely: case, spaces, country codes and city short forms', () => {
    const s = scoreCard(truth, { fullName: 'ASHA RAO', company: 'Acme Labs', emails: [{ value: 'Asha@acme.in' }],
      phones: [{ e164: '+919845012345', display: '+91 98450 12345', type: 'mobile' }], address: { city: 'Bengaluru' } });
    expect(s).toEqual({ name: 1, company: 0.5, emails: 1, phones: 0.5, city: 1 });
  });

  it('picks the closest person on a two-person card and averages fields', () => {
    const two = [{ first_name: 'A', last_name: 'One', emails: ['a@x.com'] }, { first_name: 'B', last_name: 'Two', emails: ['b@x.com'] }];
    const s = scoreCard(two, { fullName: 'B Two', emails: [{ value: 'b@x.com' }] });
    expect(s).toEqual({ name: 1, emails: 1 });
    expect(summarize([s, { name: 0, emails: 0 }]).overall).toBe(50);
  });
});
