/**
 * mysql2 (since the 3.27 update) can't log in to a default MySQL 8 user without TLS unless
 * allowPublicKeyRetrieval is on. Local databases need it. Others must not have it.
 */
import path from 'node:path';

const CLI_CONFIG = path.join(__dirname, '../../../sequelize.config.cjs');

const load = (nodeEnv: string, dbHost: string) => {
  const saved = { ...process.env };
  Object.assign(process.env, {
    NODE_ENV: nodeEnv,
    DB_HOST: dbHost,
    DB_SSL_CA_PATH: '',
    JWT_SECRET: 'x'.repeat(32),
    JWT_REFRESH_SECRET: 'x'.repeat(32),
    MFA_TOKEN_SECRET: 'x'.repeat(32),
    ENCRYPTION_KEY: 'x'.repeat(32),
  });
  let options: Record<string, unknown> = {};
  let cli: Record<string, unknown> = {};
  jest.isolateModules(() => {
    const { sequelize } = require('../../config/database') as {
      sequelize: { options: { dialectOptions: Record<string, unknown> } };
    };
    options = sequelize.options.dialectOptions;
    const config = require(CLI_CONFIG) as Record<
      string,
      { dialectOptions?: Record<string, unknown> }
    >;
    cli = config[nodeEnv]?.dialectOptions ?? {};
  });
  process.env = saved;
  return { app: options, cli };
};

describe('database login without TLS', () => {
  it.each(['localhost', '127.0.0.1', 'db'])('works on the local host %s', host => {
    const { app, cli } = load('development', host);
    expect(app['allowPublicKeyRetrieval']).toBe(true);
    expect(cli['allowPublicKeyRetrieval']).toBe(true);
  });

  it.each([
    ['development', 'db.example.com'],
    ['production', 'localhost'],
    ['production', 'db.example.com'],
  ])('is not opened up in %s on %s', (nodeEnv, host) => {
    const { app, cli } = load(nodeEnv, host);
    expect(app['allowPublicKeyRetrieval']).toBeUndefined();
    expect(cli['allowPublicKeyRetrieval']).toBeUndefined();
    expect(Boolean(app['ssl'])).toBe(nodeEnv === 'production');
  });
});
