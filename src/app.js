const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const config = require("./config/env");
const securityHeaders = require("./middleware/security");
const requestLogger = require("./middleware/requestLogger");
const { createRateLimiter } = require("./middleware/rateLimiter");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

function resolveFrontendDir() {
  const vueDistDir = path.join(__dirname, "../client/dist");
  if (fs.existsSync(path.join(vueDistDir, "index.html"))) {
    return vueDistDir;
  }
  return path.join(__dirname, "../public");
}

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

  // Health probe (unthrottled for Railway / orchestrators)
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

  // Serve built Vue 3 PWA assets from client/dist
  const staticDir = resolveFrontendDir();
  app.use(
    express.static(staticDir, {
      etag: true,
      maxAge: config.isProd ? "7d" : 0,
      setHeaders(res, filePath) {
        // Never cache service worker or HTML aggressively so PWA updates arrive promptly
        if (
          filePath.endsWith("sw.js") ||
          filePath.endsWith("service-worker.js") ||
          filePath.endsWith("index.html") ||
          filePath.endsWith(".webmanifest")
        ) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        }
      },
    }),
  );

  // SPA fallback for client routes / browser refreshes
  app.get("*", (req, res) => {
    res.sendFile(path.join(staticDir, "index.html"));
  });

  // Centralized error handler
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
