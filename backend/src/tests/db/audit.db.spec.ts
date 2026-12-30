import {
  call,
  connect,
  createDoctor,
  createPatient,
  createUser,
  describeDb,
  disconnect,
} from './helpers';
import { Insurance, PhiAuditLog, User } from '../../models';
import { UserRole } from '../../types/constants';

/** Audit rows are written after the response, so wait until the expected number is there. */
const auditRows = async (actor: User, count: number): Promise<PhiAuditLog[]> => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const rows = await PhiAuditLog.findAll({ where: { actorId: actor.id } });
    if (rows.length >= count) {
      return rows;
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  return PhiAuditLog.findAll({ where: { actorId: actor.id } });
};

describeDb('PHI audit log (MySQL)', () => {
  beforeAll(connect);
  afterAll(disconnect);

  it('records every way to read or change patient and insurance data', async () => {
    const { user, patient } = await createPatient();
    const { user: stranger } = await createDoctor();
    const admin = await createUser(UserRole.ADMIN);

    const created = await call(user, 'post', '/insurance', {
      providerName: 'Acme Health',
      policyNumber: 'POL-1',
      subscriberName: 'Test Patient',
      coverageStartDate: '2026-01-01',
    });
    const insuranceId: string = created.body.data.insurance.id;
    await call(user, 'get', '/insurance');
    await call(user, 'get', '/patients/me');
    await call(user, 'put', '/patients/profile', {
      dateOfBirth: '1990-01-01T00:00:00.000Z',
      gender: 'female',
    });
    await call(user, 'delete', `/insurance/${insuranceId}`);
    expect(await Insurance.findByPk(insuranceId)).toBeNull();

    const own = await auditRows(user, 5);
    expect(own.map(row => row.action).sort()).toEqual([
      'modify_insurance',
      'modify_insurance',
      'update_patient_profile',
      'view_insurance',
      'view_patient_profile',
    ]);
    expect(own.every(row => row.patientId === patient.id && row.outcome === 'success')).toBe(true);
    expect(own.map(row => row.resourceId)).toContain(insuranceId);

    await call(stranger, 'get', `/patients/${patient.id}`);
    const [refused] = await auditRows(stranger, 1);
    expect(refused.toJSON()).toMatchObject({
      action: 'view_patient_profile',
      outcome: 'failure',
      patientId: patient.id,
      resourceId: patient.id,
    });

    await call(admin, 'get', `/insurance/patient/${patient.id}`);
    const [byAdmin] = await auditRows(admin, 1);
    expect(byAdmin.toJSON()).toMatchObject({ action: 'view_insurance', patientId: patient.id });
  });

  it('stores the entry when the client sends a very long user agent', async () => {
    const { user } = await createPatient();
    await call(user, 'get', '/medical-records/my-records').set('User-Agent', 'x'.repeat(2000));

    const [row] = await auditRows(user, 1);
    expect(row?.userAgent).toHaveLength(512);
  });
});
