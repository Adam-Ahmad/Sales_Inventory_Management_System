const crypto = require("crypto");

function requestLogger(req, res, next) {
  const incomingId = req.headers["x-request-id"];
  req.id =
    typeof incomingId === "string" && incomingId.length > 0 && incomingId.length <= 64
      ? incomingId
      : crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);

  const start = process.hrtime.bigint();
  res.on("finish", () => {
    if (!req.originalUrl.startsWith("/api")) return;
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(
      JSON.stringify({
        level: res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
        event: "http_request",
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
        userId: req.user ? req.user.id : null,
        timestamp: new Date().toISOString(),
      }),
    );
  });

  next();
}

module.exports = requestLogger;
