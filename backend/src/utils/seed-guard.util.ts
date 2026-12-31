/**
 * Seed scripts create accounts with public passwords, and one of them drops all
 * tables. They run freely on a local database only. Anywhere else, the person
 * who runs them must say so through an environment variable.
 */
export const LOCAL_DB_HOSTS = ['localhost', '127.0.0.1', '::1', 'db'];

export const assertSeedAllowed = (
  overrideVariable: 'ALLOW_DEMO_SEED' | 'ALLOW_DESTRUCTIVE_SEED',
  target: { nodeEnv: string; dbHost: string; dbName: string },
  environment: NodeJS.ProcessEnv = process.env
): void => {
  const isLocal = target.nodeEnv !== 'production' && LOCAL_DB_HOSTS.includes(target.dbHost);
  if (isLocal || environment[overrideVariable] === 'true') {
    return;
  }
  throw new Error(
    `Refusing to seed ${target.dbName} on ${target.dbHost} (${target.nodeEnv}). ` +
      `Set ${overrideVariable}=true only if this database holds no real data.`
  );
};
