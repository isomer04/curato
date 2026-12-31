'use strict';

/**
 * Two unique indexes also counted rows that are no longer in use:
 *
 * - appointments: a cancelled appointment kept its slot forever. The slot was
 *   offered again, but booking it failed on the index.
 * - doctor_availability: saving a weekly schedule twice on one day, or adding
 *   availability back after deleting it, failed on the replaced row.
 *
 * MySQL has no partial indexes. Instead, the new indexes end in an expression
 * that is NULL for rows that must not count, because NULLs never collide in a
 * unique index. Functional key parts need MySQL 8.0.13 or newer.
 *
 * The new rules are weaker than the old ones, so data that fitted the old indexes
 * always fits. A database that lost an old index can hold real duplicates. Those
 * stop the migration with a clear message, because only a person can decide which
 * booking is the right one.
 *
 * @type {import('sequelize-cli').Migration}
 */
const INDEXES = [
  {
    table: 'appointments',
    before: { name: 'uq_appt_doctor_date_start', columns: 'doctor_id, appointment_date, start_time' },
    after: {
      name: 'uq_appt_doctor_date_start_live',
      condition: "status = 'cancelled' OR deleted_at IS NOT NULL",
    },
  },
  {
    table: 'doctor_availability',
    before: {
      name: 'uq_avail_doctor_day_start_from',
      columns: 'doctor_id, day_of_week, start_time, effective_from',
    },
    after: {
      name: 'uq_avail_doctor_day_start_from_live',
      condition: 'is_active = 0 OR deleted_at IS NOT NULL',
    },
  },
];

const hasIndex = async (queryInterface, table, name) =>
  (await queryInterface.showIndex(table)).some(index => index.name === name);

const assertNoDuplicates = async (queryInterface, table, columns, condition) => {
  const [groups] = await queryInterface.sequelize.query(
    `SELECT GROUP_CONCAT(id) AS ids FROM ${table}
      WHERE NOT (${condition}) GROUP BY ${columns} HAVING COUNT(*) > 1`
  );
  if (groups.length > 0) {
    throw new Error(
      `${table} has ${groups.length} group(s) of active rows with the same ${columns}. ` +
        `Cancel or delete the extra rows, then run the migration again. ` +
        `IDs: ${groups.map(group => group.ids).join(' | ')}`
    );
  }
};

module.exports = {
  async up(queryInterface) {
    for (const { table, before, after } of INDEXES) {
      if (!(await hasIndex(queryInterface, table, after.name))) {
        await assertNoDuplicates(queryInterface, table, before.columns, after.condition);
        await queryInterface.sequelize.query(
          `CREATE UNIQUE INDEX ${after.name} ON ${table}
             (${before.columns}, (CASE WHEN ${after.condition} THEN NULL ELSE 1 END))`
        );
      }
      if (await hasIndex(queryInterface, table, before.name)) {
        await queryInterface.removeIndex(table, before.name);
      }
    }
  },

  // Fails when a cancelled slot was booked again in the meantime: the old index
  // can't hold both rows.
  async down(queryInterface) {
    for (const { table, before, after } of INDEXES) {
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX ${before.name} ON ${table} (${before.columns})`
      );
      await queryInterface.removeIndex(table, after.name);
    }
  },
};
