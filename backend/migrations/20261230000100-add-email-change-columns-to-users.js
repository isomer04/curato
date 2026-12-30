'use strict';

/**
 * The User model has had these three columns since the email-change flow was
 * added, but no migration ever created them. Every query that loads a full User
 * row (login included) failed with "Unknown column" on a database built only
 * from migrations.
 *
 * Each column is checked first, because databases that were once synced from
 * the models already have them.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('users');
    const addIfMissing = async (column, definition) => {
      if (!Object.prototype.hasOwnProperty.call(table, column)) {
        await queryInterface.addColumn('users', column, definition);
      }
    };

    await addIfMissing('email_change_pending', { type: Sequelize.STRING(255), allowNull: true });
    await addIfMissing('email_change_token_hash', { type: Sequelize.STRING(255), allowNull: true });
    await addIfMissing('email_change_expires_at', { type: Sequelize.DATE, allowNull: true });

    const indexes = await queryInterface.showIndex('users');
    if (!indexes.some(index => index.name === 'idx_users_email_change_token_hash')) {
      await queryInterface.addIndex('users', ['email_change_token_hash'], {
        name: 'idx_users_email_change_token_hash',
      });
    }
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('users', 'idx_users_email_change_token_hash');
    await queryInterface.removeColumn('users', 'email_change_expires_at');
    await queryInterface.removeColumn('users', 'email_change_token_hash');
    await queryInterface.removeColumn('users', 'email_change_pending');
  },
};
