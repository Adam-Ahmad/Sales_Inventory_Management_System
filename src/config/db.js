const { Sequelize } = require("sequelize");
const config = require("./env");

const sequelize = new Sequelize(config.databaseUrl, {
  dialect: "postgres",
  logging: false,
  dialectOptions: config.pgSsl ? { ssl: config.pgSsl } : {},
  pool: {
    max: config.pgPoolMax,
    min: 0,
    acquire: config.pgConnTimeoutMs + 10000,
    idle: config.pgIdleTimeoutMs,
  },
  define: {
    underscored: true,
    freezeTableName: true,
  },
});

/**
 * Execute a unit of work inside a single ACID Sequelize transaction.
 * Automatically commits on resolve and rolls back on reject.
 */
async function withTransaction(callback) {
  return sequelize.transaction(callback);
}

async function ping() {
  const start = Date.now();
  await sequelize.authenticate();
  return Date.now() - start;
}

async function close() {
  await sequelize.close();
}

module.exports = {
  sequelize,
  Sequelize,
  withTransaction,
  ping,
  close,
};
