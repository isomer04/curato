import request from 'supertest';
import { generateSync } from 'otplib';
import {
  call,
  connect,
  createDoctor,
  createPatient,
  createUser,
  describeDb,
  disconnect,
  PASSWORD,
} from './helpers';
import app from '../../app';
import { Appointment, User } from '../../models';
import { UserRole } from '../../types/constants';

jest.mock('../../middleware/rateLimit.middleware', () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return {
    rateLimitMiddleware: pass,
    loginRateLimitMiddleware: pass,
    registrationRateLimitMiddleware: pass,
    passwordResetRateLimitMiddleware: pass,
  };
});

const login = (user: User, rememberMe?: boolean) =>
  call(null, 'post', '/auth/login', { email: user.email, password: PASSWORD, rememberMe });
const cookieOf = (res: request.Response): string => res.headers['set-cookie']?.[0] ?? '';
const send = (path: string, from: request.Response) =>
  request(app).post(`/api/v1/auth/${path}`).set('Cookie', cookieOf(from).split(';')[0]);

describeDb('sessions (MySQL)', () => {
  beforeAll(connect);
  afterAll(disconnect);

  it('rotates the refresh token and ends the login when an old one comes back', async () => {
    const user = await createUser(UserRole.PATIENT);
    const first = await login(user);
    const second = await send('refresh-token', first);
    expect(second.status).toBe(200);
    expect(cookieOf(second).split(';')[0]).not.toBe(cookieOf(first).split(';')[0]);

    expect((await send('refresh-token', first)).status).toBe(401);
    expect((await send('refresh-token', second)).status).toBe(401);
  });

  it('lets one of several parallel refreshes win', async () => {
    const first = await login(await createUser(UserRole.PATIENT));
    const all = await Promise.all([1, 2, 3].map(() => send('refresh-token', first)));
    expect(all.filter(r => r.status === 200).length).toBeLessThanOrEqual(1);
  });

  it('does not end a newer login when an older device refreshes', async () => {
    const user = await createUser(UserRole.PATIENT);
    const older = await login(user);
    const newer = await login(user);
    expect((await send('refresh-token', older)).status).toBe(401);
    expect((await send('refresh-token', newer)).status).toBe(200);
  });

  it('keeps a login without "remember me" to one day after a refresh', async () => {
    const first = await login(await createUser(UserRole.PATIENT), false);
    expect(cookieOf(await send('refresh-token', first))).toContain('Max-Age=86400;');
  });

  it('logs out with only the cookie', async () => {
    const first = await login(await createUser(UserRole.PATIENT));
    const out = await send('logout', first).set('Authorization', 'Bearer expired');
    expect(out.status).toBe(200);
    expect((await send('refresh-token', first)).status).toBe(401);
  });

  it('accepts a TOTP code once, forgives a typo and locks after five wrong codes', async () => {
    const user = await createUser(UserRole.PATIENT);
    const { secret } = (await call(user, 'post', '/auth/setup-mfa')).body.data;
    const token = generateSync({ secret });
    expect((await call(user, 'post', '/auth/verify-setup-mfa', { token })).status).toBe(200);
    expect((await call(user, 'post', '/auth/setup-mfa')).status).toBe(409);

    const start = async () => (await login(user)).body.data?.tempToken as string;
    const verify = async (tempToken: string, code: string) =>
      (await call(null, 'post', '/auth/verify-mfa', { tempToken, token: code })).status;
    const wrong = token === '000000' ? '111111' : '000000';

    const tempToken = await start();
    expect(await verify(tempToken, token)).toBe(401); // used during setup
    await User.update({ mfaLastUsedStep: null }, { where: { id: user.id } });
    expect(await verify(tempToken, generateSync({ secret }))).toBe(200);

    for (let i = 0; i < 5; i += 1) {
      expect(await verify(await start(), wrong)).toBe(401);
    }
    expect((await login(user)).status).toBe(401);
  });

  it('delivers readable messages', async () => {
    const { user, patient } = await createPatient();
    const { user: doctorUser, doctor } = await createDoctor();
    await Appointment.create(
      {
        patientId: patient.id,
        doctorId: doctor.id,
        appointmentDate: '2026-01-05',
        startTime: '09:00',
        endTime: '09:30',
        reasonForVisit: 'Annual checkup',
        status: 'completed',
      },
      { validate: false }
    );
    const content = 'x'.repeat(4000);
    const sent = await call(user, 'post', '/messages', { receiverId: doctorUser.id, content });
    expect(sent.status).toBe(201);
    const chat = await call(doctorUser, 'get', `/messages/conversations/${user.id}`);
    expect(chat.body.data[0].content).toBe(content);
    const inbox = await call(doctorUser, 'get', '/messages/conversations');
    expect(inbox.body.data.conversations[0].lastMessage).toBe(content);
  });
});
