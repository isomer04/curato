import { toLocalDateString } from './local-date';

describe('toLocalDateString', () => {
  it('returns the local calendar day, also just after and just before midnight', () => {
    expect(toLocalDateString(new Date(2027, 0, 5, 0, 1))).toBe('2027-01-05');
    expect(toLocalDateString(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
});
