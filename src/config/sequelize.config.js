const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

function buildDialectOptions() {
  const url = process.env.DATABASE_URL || "";
  if (process.env.PGSSL === "false" || process.env.PGSSL === "0") return {};
  if (process.env.PGSSL === "true" || process.env.PGSSL === "1") {
    return { ssl: { require: true, rejectUnauthorized: false } };
  }
  const isLocal =
    !url ||
    url.includes("localhost") ||
    url.includes("127.0.0.1") ||
    url.includes(".railway.internal");
  if (process.env.NODE_ENV === "production" && !isLocal) {
    return { ssl: { require: true, rejectUnauthorized: false } };
  }
  return {};
}

const shared = {
  use_env_variable: "DATABASE_URL",
  dialect: "postgres",
  dialectOptions: buildDialectOptions(),
  migrationStorageTableName: "sequelize_meta",
  seederStorage: "sequelize",
  seederStorageTableName: "sequelize_data",
};

module.exports = {
  development: {
    ...shared,
    logging: false,
  },
  test: {
    ...shared,
    logging: false,
  },
  production: {
    ...shared,
    logging: false,
    pool: {
      max: Number.parseInt(process.env.PG_POOL_MAX || "20", 10),
      min: 0,
      acquire: 30000,
      idle: Number.parseInt(process.env.PG_IDLE_TIMEOUT_MS || "30000", 10),
    },
  },
};
