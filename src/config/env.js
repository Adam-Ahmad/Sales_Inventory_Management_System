const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

function parseOrigins(value) {
  if (!value || value.trim() === "*") return "*";
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function resolveSsl(databaseUrl, nodeEnv) {
  if (process.env.PGSSL === "false" || process.env.PGSSL === "0") {
    return false;
  }
  if (process.env.PGSSL === "true" || process.env.PGSSL === "1") {
    return { require: true, rejectUnauthorized: false };
  }
  // Automatically enable SSL for remote managed Postgres (e.g. Railway public URL) in production
  const isLocal =
    !databaseUrl ||
    databaseUrl.includes("localhost") ||
    databaseUrl.includes("127.0.0.1") ||
    databaseUrl.includes(".railway.internal");
  if (nodeEnv === "production" && !isLocal) {
    return { require: true, rejectUnauthorized: false };
  }
  return false;
}

function loadConfig() {
  const nodeEnv = process.env.NODE_ENV || "development";
  const isProd = nodeEnv === "production";
  const databaseUrl = process.env.DATABASE_URL;
  const jwtSecret = process.env.JWT_SECRET;

  const missing = [];
  if (!databaseUrl) missing.push("DATABASE_URL");
  if (!jwtSecret) missing.push("JWT_SECRET");

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. See .env.example.`,
    );
  }

  if (isProd && jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters in production.");
  }

  const port = Number.parseInt(process.env.PORT || "4000", 10);
  if (Number.isNaN(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${process.env.PORT}`);
  }

  return Object.freeze({
    nodeEnv,
    isProd,
    port,
    databaseUrl,
    pgSsl: resolveSsl(databaseUrl, nodeEnv),
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
    corsOrigin: parseOrigins(process.env.CORS_ORIGIN),
    pgPoolMax: Number.parseInt(process.env.PG_POOL_MAX || "20", 10),
    pgIdleTimeoutMs: Number.parseInt(process.env.PG_IDLE_TIMEOUT_MS || "30000", 10),
    pgConnTimeoutMs: Number.parseInt(process.env.PG_CONN_TIMEOUT_MS || "5000", 10),
    bcryptRounds: Number.parseInt(process.env.BCRYPT_ROUNDS || "12", 10),
    authRateLimitMax: Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX || "20", 10),
    apiRateLimitMax: Number.parseInt(process.env.API_RATE_LIMIT_MAX || "300", 10),
  });
}

module.exports = loadConfig();
