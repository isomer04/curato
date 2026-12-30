/**
 * Helpers for the tests that need a real MySQL 8 database.
 *
 * They are skipped unless TEST_DB_HOST is set, so `npm test` still runs without
 * any infrastructure. To run them, create an empty database, apply the
 * migrations to it, and point TEST_DB_* at it (see docs/development.md).
 *
 * Import this file before anything that loads `config/env`.
 */
const testDbHost = process.env['TEST_DB_HOST'];
const testDbName = process.env['TEST_DB_NAME'] ?? 'healthcare_test';

if (testDbHost) {
  if (!testDbName.includes('test')) {
    throw new Error(`Refusing to run database tests against "${testDbName}": use a *test* database`);
  }
  process.env['DB_HOST'] = testDbHost;
  process.env['DB_PORT'] = process.env['TEST_DB_PORT'] ?? '3306';
  process.env['DB_NAME'] = testDbName;
  process.env['DB_USER'] = process.env['TEST_DB_USER'] ?? 'root';
  process.env['DB_PASSWORD'] = process.env['TEST_DB_PASSWORD'] ?? '';
}

import { randomUUID } from 'node:crypto';
import request, { Test } from 'supertest';
import app, { initializeApp } from '../../app';
import { sequelize } from '../../config/database';
import { Doctor, DoctorAvailability, Patient, User } from '../../models';
import { Gender, UserRole } from '../../types/constants';
import { generateAccessToken } from '../../utils/jwt.util';
import { getDayOfWeek } from '../../utils/date.util';

export const describeDb = testDbHost ? describe : describe.skip;

export const PASSWORD = 'StrongPass1!';
export const REASON = 'A reason that is long enough';

export const connect = async (): Promise<void> => {
  initializeApp();
  await sequelize.authenticate();
};
export const disconnect = (): Promise<void> => sequelize.close();

/** 'YYYY-MM-DD', the given number of days from now (UTC). */
export const daysFromNow = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const createUser = (role: UserRole, overrides: Partial<User> = {}): Promise<User> =>
  User.create({
    email: `${role}-${randomUUID()}@example.com`,
    password: PASSWORD,
    role,
    firstName: 'Test',
    lastName: role,
    isEmailVerified: true,
    ...overrides,
  } as never);

export const createPatient = async (): Promise<{ user: User; patient: Patient }> => {
  const user = await createUser(UserRole.PATIENT);
  const patient = await Patient.create({
    userId: user.id,
    dateOfBirth: '1990-01-01',
    gender: Gender.FEMALE,
  });
  return { user, patient };
};

export const createDoctor = async (
  overrides: Partial<Doctor> = {}
): Promise<{ user: User; doctor: Doctor }> => {
  const user = await createUser(UserRole.DOCTOR);
  const doctor = await Doctor.create({
    userId: user.id,
    specialization: 'General Practice',
    licenseNumber: `LIC-${randomUUID()}`,
    isApproved: true,
    ...overrides,
  } as never);
  return { user, doctor };
};

export const openDay = (
  doctor: Doctor,
  date: string,
  overrides: Partial<DoctorAvailability> = {}
): Promise<DoctorAvailability> =>
  DoctorAvailability.create({
    doctorId: doctor.id,
    dayOfWeek: getDayOfWeek(new Date(date)),
    startTime: '09:00',
    endTime: '17:00',
    slotDuration: 30,
    effectiveFrom: daysFromNow(0),
    ...overrides,
  } as never);

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Call the API as `user`, or anonymously when `user` is null. */
export const call = (user: User | null, method: Method, path: string, body?: object): Test => {
  const req = request(app)[method](`/api/v1${path}`);
  if (user) {
    void req.set('Authorization', `Bearer ${generateAccessToken(user.id, user.email, user.role)}`);
  }
  return body ? req.send(body) : req;
};
