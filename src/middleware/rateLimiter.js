const AppError = require("../utils/AppError");

/**
 * Lightweight, bounded in-memory sliding-window rate limiter.
 * Zero external dependencies; suitable for single-instance deployments.
 * For horizontal multi-instance scaling, back with Redis.
 */
function createRateLimiter({
  windowMs = 60_000,
  max = 100,
  message = "Too many requests. Please try again later.",
  maxBuckets = 10_000,
} = {}) {
  const buckets = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (now >= entry.resetAt) {
        buckets.delete(key);
      }
    }
  }, Math.min(windowMs, 60_000));
  if (typeof cleanup.unref === "function") cleanup.unref();

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${ip}:${req.baseUrl}`;

    let entry = buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      if (buckets.size >= maxBuckets) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      res.setHeader(
        "Retry-After",
        String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))),
      );
      return next(AppError.tooManyRequests(message));
    }
    return next();
  };
}

module.exports = { createRateLimiter };
