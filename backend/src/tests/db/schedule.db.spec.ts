import {
  call,
  connect,
  createDoctor,
  daysFromNow,
  describeDb,
  disconnect,
  openDay,
} from './helpers';

describeDb('doctor schedule (MySQL)', () => {
  beforeAll(connect);
  afterAll(disconnect);

  it('can be saved again and again on the same day', async () => {
    const { user } = await createDoctor();
    // Same request as DoctorService.updateSchedule in the frontend
    const save = (startTime: string) =>
      call(user, 'post', '/doctors/schedule', {
        schedule: ['monday', 'tuesday'].map(dayOfWeek => ({
          dayOfWeek,
          startTime,
          endTime: '17:00',
          slotDuration: 30,
          effectiveFrom: `${daysFromNow(0)}T00:00:00.000Z`,
        })),
      });

    for (const startTime of ['09:00', '10:00', '09:00']) {
      expect((await save(startTime)).status).toBe(200);
    }

    const { availability } = (await call(user, 'get', '/doctors/availability')).body.data;
    expect(availability).toHaveLength(2);
    expect(availability[0]).toMatchObject({ startTime: '09:00:00', effectiveFrom: daysFromNow(0) });
  });

  it('accepts a day that was deleted before', async () => {
    const { user, doctor } = await createDoctor();
    const first = await openDay(doctor, daysFromNow(7));
    expect((await call(user, 'delete', `/doctors/availability/${first.id}`)).status).toBe(200);
    await expect(openDay(doctor, daysFromNow(7))).resolves.toBeDefined();
  });
});
