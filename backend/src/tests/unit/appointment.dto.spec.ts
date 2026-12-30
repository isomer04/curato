import { CreateAppointmentBodySchema, UpdateAppointmentBodySchema } from '../../dto/appointment.dto';

const inDays = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const create = (appointmentDate: string) =>
  CreateAppointmentBodySchema.safeParse({
    doctorId: 'f3b0c442-98fc-4c14-9afb-f4c8996fb924',
    appointmentDate,
    startTime: '09:00',
    reasonForVisit: 'Annual checkup',
  }).success;
const update = (appointmentDate: string) =>
  UpdateAppointmentBodySchema.safeParse({ appointmentDate }).success;

describe('appointment date validation', () => {
  it.each([
    ['today', inDays(0), true],
    ['the last day of the booking window', inDays(90), true],
    ['yesterday', inDays(-1), false],
    ['a day after the booking window', inDays(92), false],
    ['a day that does not exist', '2027-02-30', false],
    ['a date without leading zeros', '2027-1-5', false],
    ['a datetime', `${inDays(3)}T23:00:00-05:00`, false],
  ])('%s', (_name, date, accepted) => {
    expect(create(date)).toBe(accepted);
    expect(update(date)).toBe(accepted);
  });
});
