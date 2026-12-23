const { Pool } = require("pg");
const config = require("./env");

const pool = new Pool({
  connectionString: config.databaseUrl,
  max: config.pgPoolMax,
  idleTimeoutMillis: config.pgIdleTimeoutMs,
  connectionTimeoutMillis: config.pgConnTimeoutMs,
});

pool.on("error", (err) => {
  console.error(
    JSON.stringify({
      level: "error",
      event: "pg_pool_error",
      message: err.message,
      timestamp: new Date().toISOString(),
    }),
  );
});

async function query(text, params) {
  return pool.query(text, params);
}

async function getClient() {
  return pool.connect();
}

/**
 * Execute a unit of work inside a single ACID PostgreSQL transaction.
 * Automatically commits on success, rolls back on error, and always releases the client.
 */
async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackErr) {
      console.error("Transaction rollback error:", rollbackErr.message);
    }
    throw err;
  } finally {
    client.release();
  }
}

async function ping() {
  const start = Date.now();
  await pool.query("SELECT 1");
  return Date.now() - start;
}

async function close() {
  await pool.end();
}

module.exports = {
  pool,
  query,
  getClient,
  withTransaction,
  ping,
  close,
};
