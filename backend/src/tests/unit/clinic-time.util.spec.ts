import type * as ClinicTime from '../../utils/clinic-time.util';

const load = (clinicTimezone: string): typeof ClinicTime => {
  let loaded!: typeof ClinicTime;
  jest.isolateModules(() => {
    jest.doMock('../../config/env', () => ({ env: { clinicTimezone } }));
    loaded = require('../../utils/clinic-time.util') as typeof ClinicTime;
  });
  return loaded;
};

// 02:30 UTC on 6 January is still the evening of 5 January in New York.
const now = new Date('2027-01-06T02:30:00.000Z');

describe('clinic time', () => {
  it('uses the calendar day at the clinic', () => {
    expect(load('America/New_York').clinicToday(now)).toBe('2027-01-05');
    expect(load('Asia/Tokyo').clinicToday(now)).toBe('2027-01-06');
    expect(load('').clinicToday(now)).toBe('2027-01-06');
  });

  it('knows which slots have started', () => {
    const { hasSlotStarted } = load('America/New_York'); // 21:30 on 5 January
    expect(hasSlotStarted('2027-01-05', 21 * 60, now)).toBe(true);
    expect(hasSlotStarted('2027-01-05', 21 * 60 + 30, now)).toBe(true);
    expect(hasSlotStarted('2027-01-05', 22 * 60, now)).toBe(false);
    expect(hasSlotStarted('2027-01-04', 22 * 60, now)).toBe(true);
    expect(hasSlotStarted('2027-01-06', 0, now)).toBe(false);
  });

  it('does not guess when no zone is set', () => {
    expect(load('').hasSlotStarted('2027-01-06', 0, now)).toBe(false);
  });

  it('refuses a zone that does not exist', () => {
    expect(() => load('America/Durham')).toThrow(RangeError);
  });
});
