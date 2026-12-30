/**
 * Replays every migration against an in-memory stand-in for Sequelize's
 * QueryInterface and checks that each model column exists at the end.
 *
 * A column that is declared on a model but never migrated breaks every query on
 * that table, and unit tests with mocked repositories can't see it.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as SequelizeLib from 'sequelize';
import { sequelize } from '../../config/database';
import { initializeAssociations, PhiAction } from '../../models';

type Columns = Record<string, unknown>;

const MIGRATIONS_DIR = path.join(__dirname, '../../../migrations');

class FakeQueryInterface {
  readonly tables = new Map<string, Columns>();
  readonly sequelize = {
    // Raw SQL in the migrations only copies rows, changes a column type or
    // looks up index names. None of it adds or drops a column.
    query: jest.fn().mockResolvedValue([[], undefined]),
  };

  private table(name: string): Columns {
    const columns = this.tables.get(name);
    if (!columns) {
      throw new Error(`Migration touched unknown table "${name}"`);
    }
    return columns;
  }

  showAllTables = (): Promise<string[]> => Promise.resolve([...this.tables.keys()]);
  describeTable = (name: string): Promise<Columns> => Promise.resolve({ ...this.table(name) });
  createTable = (name: string, columns: Columns): Promise<void> => {
    this.tables.set(name, { ...columns });
    return Promise.resolve();
  };
  addColumn = (name: string, column: string, definition: unknown): Promise<void> => {
    this.table(name)[column] = definition;
    return Promise.resolve();
  };
  changeColumn = this.addColumn;
  removeColumn = (name: string, column: string): Promise<void> => {
    delete this.table(name)[column];
    return Promise.resolve();
  };
  showIndex = (): Promise<unknown[]> => Promise.resolve([]);
  addIndex = (): Promise<void> => Promise.resolve();
  removeIndex = (): Promise<void> => Promise.resolve();
}

describe('migrations', () => {
  const queryInterface = new FakeQueryInterface();

  beforeAll(async () => {
    const files = fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.js')).sort();
    for (const file of files) {
      const migration = require(path.join(MIGRATIONS_DIR, file)) as {
        up: (qi: unknown, lib: unknown) => Promise<void>;
      };
      await migration.up(queryInterface, SequelizeLib);
    }
    initializeAssociations();
  });

  it('create every column that the models use', () => {
    const missing = Object.values(sequelize.models).flatMap(model => {
      const columns = queryInterface.tables.get(model.tableName) ?? {};
      return Object.values(model.getAttributes())
        .map(attribute => attribute.field as string)
        .filter(field => !(field in columns))
        .map(field => `${model.tableName}.${field}`);
    });

    expect(missing).toEqual([]);
  });

  it('let the audit table store every PHI action that the API records', () => {
    const statements = queryInterface.sequelize.query.mock.calls.map(([sql]) => String(sql));
    const enums = statements
      .map(sql => /phi_audit_logs[\s\S]*?\baction ENUM\(([^)]*)\)/i.exec(sql)?.[1])
      .filter(Boolean);
    const allowed = [...String(enums.at(-1)).matchAll(/'([^']+)'/g)].map(match => match[1]);

    expect(allowed.sort()).toEqual(Object.values(PhiAction).sort());
  });
});
