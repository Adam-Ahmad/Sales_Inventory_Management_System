const path = require("path");
const express = require("express");
const cors = require("cors");
const config = require("./config/env");
const securityHeaders = require("./middleware/security");
const requestLogger = require("./middleware/requestLogger");
const { createRateLimiter } = require("./middleware/rateLimiter");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  // Core middleware pipeline
  app.use(securityHeaders);
  app.use(
    cors({
      origin: config.corsOrigin === "*" ? true : config.corsOrigin,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(requestLogger);

  // Health probe (unthrottled for orchestrators/monitors)
  app.use("/api/health", require("./routes/health"));

  // General API rate limiting
  const apiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: config.apiRateLimitMax,
  });
  app.use("/api", apiLimiter);

  // Domain REST API routes
  app.use("/api/auth", require("./routes/auth"));
  app.use("/api/inventory", require("./routes/inventory"));
  app.use("/api/sales", require("./routes/sales"));
  app.use("/api/records", require("./routes/records"));
  app.use("/api/reports", require("./routes/reports"));

  // Return structured 404 JSON for unknown API routes
  app.use("/api/*", notFoundHandler);

  // Serve static frontend assets
  const publicDir = path.join(__dirname, "../public");
  app.use(
    express.static(publicDir, {
      etag: true,
      maxAge: config.isProd ? "1d" : 0,
    }),
  );

  // SPA fallback for client navigation / refreshes
  app.get("*", (req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });

  // Centralized error handler
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
