import { assertSeedAllowed } from '../../utils/seed-guard.util';

const local = { nodeEnv: 'development', dbHost: 'localhost', dbName: 'healthcare_db' };

describe('assertSeedAllowed', () => {
  it('allows a local development database', () => {
    expect(() => assertSeedAllowed('ALLOW_DESTRUCTIVE_SEED', local, {})).not.toThrow();
  });

  it.each([
    ['production', { ...local, nodeEnv: 'production' }],
    ['a remote host', { ...local, dbHost: 'db.example.com' }],
  ])('refuses %s without the matching override', (_name, target) => {
    expect(() => assertSeedAllowed('ALLOW_DESTRUCTIVE_SEED', target, {})).toThrow(/Refusing/);
    expect(() =>
      assertSeedAllowed('ALLOW_DESTRUCTIVE_SEED', target, { ALLOW_DEMO_SEED: 'true' })
    ).toThrow(/Refusing/);
    expect(() =>
      assertSeedAllowed('ALLOW_DESTRUCTIVE_SEED', target, { ALLOW_DESTRUCTIVE_SEED: 'true' })
    ).not.toThrow();
  });
});
