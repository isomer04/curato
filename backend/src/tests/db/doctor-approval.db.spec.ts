import {
  call,
  connect,
  createDoctor,
  createPatient,
  daysFromNow,
  describeDb,
  disconnect,
  openDay,
  PASSWORD,
  REASON,
} from './helpers';
import { User } from '../../models';

describeDb('doctor approval (MySQL)', () => {
  beforeAll(connect);
  afterAll(disconnect);

  it('gives a new doctor no session until an admin approves the account', async () => {
    const email = `new-doctor-${Date.now()}@example.com`;
    const registered = await call(null, 'post', '/auth/register/doctor', {
      email,
      password: PASSWORD,
      confirmPassword: PASSWORD,
      firstName: 'New',
      lastName: 'Doctor',
      specialization: 'Cardiology',
      licenseNumber: `LIC-${Date.now()}`,
    });

    expect(registered.status).toBe(201);
    expect(registered.body.data.accessToken).toBeUndefined();
    expect(registered.headers['set-cookie']).toBeUndefined();

    await User.update({ isEmailVerified: true }, { where: { email } });
    const login = await call(null, 'post', '/auth/login', { email, password: PASSWORD });
    expect(login.status).toBe(401);
  });

  it('keeps an unapproved doctor out of the directory and out of booking', async () => {
    const date = daysFromNow(7);
    const { user } = await createPatient();
    const { doctor } = await createDoctor({ isApproved: false });
    await openDay(doctor, date);

    const list = await call(null, 'get', '/doctors?limit=100');
    expect(list.body.data.map((d: { id: string }) => d.id)).not.toContain(doctor.id);
    expect((await call(null, 'get', `/doctors/${doctor.id}`)).status).toBe(404);

    const booking = await call(user, 'post', '/appointments', {
      doctorId: doctor.id,
      appointmentDate: date,
      startTime: '10:00',
      reasonForVisit: REASON,
    });
    expect(booking.status).toBe(404);
  });
});
