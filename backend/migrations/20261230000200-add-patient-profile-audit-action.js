'use strict';

/**
 * Adds 'update_patient_profile' to phi_audit_logs.action, so that profile
 * changes can be recorded and not only profile views.
 *
 * Keep this list equal to PhiAction in src/models/PhiAuditLog.model.ts. A value
 * that is missing here makes the audit insert fail (see migrations.spec.ts).
 *
 * @type {import('sequelize-cli').Migration}
 */
const ACTIONS_BEFORE = [
  'view_medical_records',
  'export_records_csv',
  'export_records_pdf',
  'book_appointment',
  'view_appointment',
  'update_appointment',
  'cancel_appointment',
  'confirm_appointment',
  'complete_appointment',
  'view_patient_profile',
  'view_messages',
  'send_message',
  'view_insurance',
  'modify_insurance',
];

const setActions = (queryInterface, actions) =>
  queryInterface.sequelize.query(
    `ALTER TABLE phi_audit_logs MODIFY COLUMN action ENUM(${actions
      .map(action => `'${action}'`)
      .join(', ')}) NOT NULL;`
  );

module.exports = {
  async up(queryInterface) {
    await setActions(queryInterface, [...ACTIONS_BEFORE, 'update_patient_profile']);
  },

  // Fails on purpose when rows already use the new value: audit rows must not be changed.
  async down(queryInterface) {
    await setActions(queryInterface, ACTIONS_BEFORE);
  },
};
