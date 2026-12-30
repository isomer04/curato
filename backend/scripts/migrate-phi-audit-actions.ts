/**
 * Migration: bring the phi_audit_logs.action enum column in line with PhiAction.
 * Safe to re-run — MODIFY COLUMN is idempotent if values already exist.
 *
 * The list comes from the model. A hand-written copy here once lagged behind it,
 * and running the script then removed actions that the API still records.
 *
 * Usage: npx ts-node scripts/migrate-phi-audit-actions.ts
 */
import { sequelize } from '../src/config/database';
import { PhiAction } from '../src/models/PhiAuditLog.model';

const ALL_ACTIONS = Object.values(PhiAction);

const run = async (): Promise<void> => {
  await sequelize.authenticate();
  console.log('✅ Connected.');

  const enumLiteral = ALL_ACTIONS.map(v => `'${v}'`).join(',');
  await sequelize.query(
    `ALTER TABLE phi_audit_logs MODIFY COLUMN action ENUM(${enumLiteral}) NOT NULL`
  );

  console.log('✅ action enum updated with all PHI actions.');
  await sequelize.close();
};

run().catch(err => {
  console.error('❌', err.message);
  process.exit(1);
});
