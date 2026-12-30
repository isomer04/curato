import {
  call,
  connect,
  createDoctor,
  createPatient,
  daysFromNow,
  describeDb,
  disconnect,
  openDay,
  REASON,
} from './helpers';
import { Appointment, Doctor, User } from '../../models';

describeDb('booking (MySQL)', () => {
  beforeAll(connect);
  afterAll(disconnect);

  const date = daysFromNow(7);
  const book = (user: User, doctor: Doctor, startTime: string, endTime?: string) =>
    call(user, 'post', '/appointments', {
      doctorId: doctor.id,
      appointmentDate: date,
      startTime,
      endTime,
      reasonForVisit: REASON,
    });

  it('accepts every slot that it offers, including the first and the last', async () => {
    const { user } = await createPatient();
    const { doctor } = await createDoctor();
    await openDay(doctor, date, { slotDuration: 45 });

    const url = `/appointments/available-slots?doctorId=${doctor.id}&date=${date}`;
    const { slots } = (await call(user, 'get', url)).body.data as { slots: string[] };
    expect(slots[0]).toBe('09:00');
    expect(slots.at(-1)).toBe('15:45'); // 16:30 would end at 17:15

    for (const slot of slots) {
      expect({ slot, status: (await book(user, doctor, slot)).status }).toEqual({
        slot,
        status: 201,
      });
    }
    expect((await call(user, 'get', url)).body.data.slots).toEqual([]);
  });

  it('stores one of several overlapping bookings that arrive at the same moment', async () => {
    const { doctor } = await createDoctor();
    await openDay(doctor, date);
    const patients = await Promise.all([1, 2, 3, 4].map(() => createPatient()));

    const responses = await Promise.all(
      patients.map(({ user }, i) => book(user, doctor, `12:${i}0`, '13:15'))
    );

    expect(responses.map(r => r.status).sort()).toEqual([201, 409, 409, 409]);
    expect(await Appointment.count({ where: { doctorId: doctor.id } })).toBe(1);
  });

  it('frees the slot of a cancelled appointment', async () => {
    const first = await createPatient();
    const second = await createPatient();
    const { doctor } = await createDoctor();
    await openDay(doctor, date);

    for (const { user } of [first, second, first]) {
      const booked = await book(user, doctor, '10:00');
      expect(booked.status).toBe(201);
      const id: string = booked.body.data.appointment.id;
      const cancelled = await call(user, 'post', `/appointments/${id}/cancel`, {
        cancellationReason: REASON,
      });
      expect(cancelled.status).toBe(200);
    }
  });

  it('checks the new time when an appointment is moved', async () => {
    const { user } = await createPatient();
    const other = await createPatient();
    const { doctor } = await createDoctor();
    await openDay(doctor, date);
    const id: string = (await book(user, doctor, '14:00')).body.data.appointment.id;
    expect((await book(other.user, doctor, '15:00')).status).toBe(201);
    const move = async (body: object) => (await call(user, 'put', `/appointments/${id}`, body)).status;

    expect(await move({ endTime: '16:00' })).toBe(409);
    expect(await move({ startTime: '15:00' })).toBe(409);
    expect(await move({ startTime: '03:00' })).toBe(400);
    expect(await move({ status: 'completed' })).toBe(403);
    expect(await move({ startTime: '16:00' })).toBe(200);

    const moved = await Appointment.findByPk(id);
    expect(moved?.toJSON()).toMatchObject({ startTime: '16:00:00', endTime: '16:30:00', status: 'scheduled' });
  });
});
