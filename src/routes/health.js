const express = require("express");
const db = require("../config/db");
const config = require("../config/env");

const router = express.Router();

// GET /api/health — Liveness & database readiness probe
router.get("/", async (req, res) => {
  const payload = {
    status: "ok",
    environment: config.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };

  try {
    const dbLatencyMs = await db.ping();
    return res.status(200).json({
      ...payload,
      database: { status: "up", latencyMs: dbLatencyMs },
    });
  } catch (err) {
    return res.status(503).json({
      ...payload,
      status: "degraded",
      database: { status: "down", error: "Database unreachable" },
    });
  }
});

module.exports = router;
