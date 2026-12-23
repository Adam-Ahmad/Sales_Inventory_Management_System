const AppError = require("../utils/AppError");
const config = require("../config/env");

function mapPostgresError(err) {
  if (!err || !err.code) return null;

  switch (err.code) {
    case "23505": {
      const fieldMatch = err.detail && err.detail.match(/\(([^)]+)\)=/);
      const field = fieldMatch ? fieldMatch[1] : "record";
      return AppError.conflict(`A record with this ${field} already exists`);
    }
    case "23503":
      return AppError.badRequest(
        "Referenced record does not exist or is still in use by other records",
      );
    case "23502":
      return AppError.badRequest(
        `Missing required field${err.column ? `: ${err.column}` : ""}`,
      );
    case "23514":
      return AppError.badRequest("Data violates a validation constraint");
    case "22P02":
      return AppError.badRequest("Invalid input syntax or ID format");
    default:
      return null;
  }
}

function notFoundHandler(req, res, next) {
  next(AppError.notFound(`API endpoint not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const mapped = err instanceof AppError ? err : mapPostgresError(err);

  if (mapped) {
    if (mapped.statusCode >= 500) {
      console.error(
        JSON.stringify({
          level: "error",
          requestId: req.id,
          method: req.method,
          path: req.originalUrl,
          statusCode: mapped.statusCode,
          message: mapped.message,
          timestamp: new Date().toISOString(),
        }),
      );
    }

    const body = {
      error: mapped.message,
      code: mapped.code,
      ...(mapped.details ? { details: mapped.details } : {}),
      ...(req.id ? { requestId: req.id } : {}),
    };
    return res.status(mapped.statusCode).json(body);
  }

  // Handle malformed JSON bodies from express.json()
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Invalid JSON payload",
      code: "INVALID_JSON",
      ...(req.id ? { requestId: req.id } : {}),
    });
  }

  console.error(
    JSON.stringify({
      level: "error",
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      message: err && err.message,
      stack: config.isProd ? undefined : err && err.stack,
      timestamp: new Date().toISOString(),
    }),
  );

  return res.status(500).json({
    error: "Internal server error",
    code: "INTERNAL_ERROR",
    ...(req.id ? { requestId: req.id } : {}),
  });
}

module.exports = { notFoundHandler, errorHandler };
