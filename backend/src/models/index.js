/**
 * Model barrel — same Mongoose collections as before; convenient for scripts/tests.
 */
module.exports = {
  Tenant: require('./Tenant'),
  User: require('./User'),
  File: require('./File'),
};
