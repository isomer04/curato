import {
  call,
  connect,
  createDoctor,
  createPatient,
  createUser,
  daysFromNow,
  describeDb,
  disconnect,
  REASON,
} from './helpers';
import { Appointment, Insurance } from '../../models';
import { UserRole } from '../../types/constants';

describeDb('access to patient data (MySQL)', () => {
  beforeAll(connect);
  afterAll(disconnect);

  const setup = async () => {
    const { user: patientUser, patient } = await createPatient();
    const treating = await createDoctor();
    const stranger = await createDoctor();
    await Appointment.create({
      patientId: patient.id,
      doctorId: treating.doctor.id,
      appointmentDate: daysFromNow(3),
      startTime: '09:00',
      endTime: '09:30',
      reasonForVisit: REASON,
    });
    const insurance = await Insurance.create({
      patientId: patient.id,
      providerName: 'Acme Health',
      policyNumber: `POL-${patient.id}`,
      subscriberName: 'Test Patient',
      subscriberRelation: 'self',
      coverageStartDate: '2026-01-01',
    });
    return { patientUser, patient, treating, stranger, insurance };
  };

  it('lets a doctor open only the patients who have an appointment with them', async () => {
    const { patient, treating, stranger, insurance } = await setup();
    const urls = [
      `/patients/${patient.id}`,
      `/insurance/${insurance.id}`,
      `/insurance/patient/${patient.id}`,
    ];

    for (const url of urls) {
      expect({ url, status: (await call(treating.user, 'get', url)).status }).toEqual({
        url,
        status: 200,
      });
      expect({ url, status: (await call(stranger.user, 'get', url)).status }).toEqual({
        url,
        status: 403,
      });
    }

    const verify = `/insurance/${insurance.id}/verify`;
    expect((await call(stranger.user, 'post', verify, { status: 'verified' })).status).toBe(403);
    expect((await call(treating.user, 'post', verify, { status: 'verified' })).status).toBe(200);
  });

  it('lets an admin open any patient, and keeps patients out of each other’s data', async () => {
    const { patient, insurance } = await setup();
    const admin = await createUser(UserRole.ADMIN);
    const { user: otherPatient } = await createPatient();

    expect((await call(admin, 'get', `/patients/${patient.id}`)).status).toBe(200);
    expect((await call(otherPatient, 'get', `/patients/${patient.id}`)).status).toBe(403);
    expect((await call(otherPatient, 'get', `/insurance/${insurance.id}`)).status).toBe(403);
    expect((await call(otherPatient, 'delete', `/insurance/${insurance.id}`)).status).toBe(403);
  });
});
