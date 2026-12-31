import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { connect, createPatient, daysFromNow, describeDb, disconnect, REASON } from './helpers';
import { Appointment, Doctor, Patient, User } from '../../models';

const BACKEND_DIR = path.join(__dirname, '../../..');

const runScript = (name: string): void => {
  execFileSync('npx', ['ts-node', '--transpile-only', `scripts/${name}.ts`], {
    cwd: BACKEND_DIR,
    stdio: 'pipe',
    env: { ...process.env, NODE_ENV: 'development' },
  });
};

describeDb('demo-seed:reset (MySQL)', () => {
  beforeAll(connect);
  afterAll(disconnect);

  const demoDoctor = async (): Promise<Doctor> => {
    const user = await User.findOne({ where: { email: 'demo.dr.sarah@infinitesevens.com' } });
    return (await Doctor.findOne({ where: { userId: user!.id } }))!;
  };
  const book = async (patientId: string): Promise<Appointment> =>
    Appointment.create({
      patientId,
      doctorId: (await demoDoctor()).id,
      appointmentDate: daysFromNow(40),
      startTime: '09:00',
      endTime: '09:30',
      reasonForVisit: REASON,
    });

  it('clears visits of the demo button accounts, and stops on those of real users', async () => {
    runScript('demo-seed-reset');
    runScript('seed-demo-accounts');
    const buttonUser = await User.findOne({ where: { email: 'patient@test.com' } });
    const buttonPatient = await Patient.findOne({ where: { userId: buttonUser!.id } });
    const demoVisit = await book(buttonPatient!.id);

    runScript('demo-seed-reset');
    expect(await Appointment.findByPk(demoVisit.id, { paranoid: false })).toBeNull();
    expect(await Patient.findByPk(buttonPatient!.id)).not.toBeNull();

    const { patient } = await createPatient();
    const realVisit = await book(patient.id);
    expect(() => runScript('demo-seed-reset')).toThrow(/1 visit\(s\)/);
    expect(await Appointment.findByPk(realVisit.id)).not.toBeNull();
    await realVisit.destroy({ force: true });
  }, 120_000);
});
