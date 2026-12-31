import { DoctorAvailability } from '../../models';
import { DayOfWeek } from '../../types/constants';

const build = (values: object): DoctorAvailability =>
  DoctorAvailability.build({
    doctorId: 'f3b0c442-98fc-4c14-9afb-f4c8996fb924',
    dayOfWeek: DayOfWeek.MONDAY,
    startTime: '09:00',
    endTime: '17:00',
    slotDuration: 30,
    effectiveFrom: '2027-01-04',
    ...values,
  } as never);

describe('DoctorAvailability', () => {
  it.each([
    [30, '16:30', 16],
    [45, '15:45', 10],
    [60, '16:00', 8],
  ])('offers %i-minute slots that end within working hours', (slotDuration, last, count) => {
    const slots = build({ slotDuration, startTime: '09:00:00', endTime: '17:00:00' }).getTimeSlots();
    expect(slots[0]).toBe('09:00');
    expect(slots.at(-1)).toBe(last);
    expect(slots).toHaveLength(count);
  });

  it('refuses an end before the start', async () => {
    await expect(build({ startTime: '17:00', endTime: '09:00' }).validate()).rejects.toThrow(
      'End time must be after start time'
    );
  });

  it('can validate a bulk update that does not touch the times', async () => {
    // What Model.update() validates when a new schedule replaces the old one
    const values = DoctorAvailability.build({ isActive: false, effectiveTo: '2027-01-04' } as never);
    await expect(
      values.validate({
        skip: ['doctorId', 'dayOfWeek', 'startTime', 'endTime', 'slotDuration', 'effectiveFrom'],
      })
    ).resolves.toBeDefined();
  });
});
