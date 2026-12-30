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
import { Appointment } from '../../models';

describeDb('date-only columns (MySQL)', () => {
  beforeAll(connect);
  afterAll(disconnect);

  it('keeps the calendar day that the patient picked, in the database and in every response', async () => {
    const date = daysFromNow(7);
    const { user, patient } = await createPatient();
    const { doctor } = await createDoctor();
    await openDay(doctor, date);

    const booked = await call(user, 'post', '/appointments', {
      doctorId: doctor.id,
      appointmentDate: date,
      startTime: '10:00',
      reasonForVisit: REASON,
    });
    expect(booked.status).toBe(201);

    const { id } = booked.body.data.appointment;
    const stored = await Appointment.findByPk(id);
    expect(stored?.appointmentDate).toBe(date);

    const fetched = await call(user, 'get', `/appointments/${id}`);
    expect(fetched.body.data.appointment.appointmentDate).toBe(date);
    expect(fetched.body.data.appointment.patient.dateOfBirth).toBe(patient.dateOfBirth);
  });
});
