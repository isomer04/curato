import { adminService } from '../../services/admin.service';
import { userRepository } from '../../repositories/user.repository';
import { sequelize } from '../../config/database';
import { sendEmailWithRetry } from '../../utils/email-retry.util';
import { medicalRecordService } from '../../services/medical-record.service';

describe('adminService.updateUser', () => {
  const user = { id: 'u1', email: 'old@example.com' };

  beforeEach(() => {
    jest.spyOn(sequelize, 'transaction').mockImplementation(((
      run: (t: object) => Promise<unknown>
    ) => run({})) as never);
    jest.spyOn(userRepository, 'findById').mockResolvedValue(user as never);
    jest.spyOn(userRepository, 'update').mockResolvedValue(user as never);
  });

  it('stores the name and email that the admin page sends', async () => {
    jest.spyOn(userRepository, 'findByEmail').mockResolvedValue(null);
    await adminService.updateUser('u1', { firstName: 'New', email: 'new@example.com' });
    expect(userRepository.update).toHaveBeenCalledWith(
      user,
      { firstName: 'New', email: 'new@example.com' },
      expect.anything()
    );
  });

  it('refuses an email that is taken', async () => {
    jest.spyOn(userRepository, 'findByEmail').mockResolvedValue({ id: 'u2' } as never);
    await expect(adminService.updateUser('u1', { email: 'taken@example.com' })).rejects.toThrow(
      /already exists/
    );
  });
});

it('retries an email when the client reports a failure without throwing', async () => {
  jest.useFakeTimers();
  const send = jest
    .fn()
    .mockResolvedValueOnce({ success: false, error: 'busy' })
    .mockResolvedValueOnce({ success: true });
  const done = sendEmailWithRetry(send, 'test');
  await jest.runAllTimersAsync();
  await done;
  jest.useRealTimers();
  expect(send).toHaveBeenCalledTimes(2);
});

it('keeps CSV columns in place and formulas inert', () => {
  const csv = medicalRecordService.convertToCsv([
    { id: 'r1', createdAt: '2027-01-05', recordType: 'other', diagnosis: 'Flu, mild', notes: '=1+1' },
  ] as never);
  expect(csv.split('\n')[1]).toBe(`r1,2027-01-05,other,Unknown,"Flu, mild",,,"'=1+1"`);
});
