const AppError = require("../utils/AppError");
const config = require("../config/env");

function mapDatabaseError(err) {
  if (!err) return null;

  // Sequelize ORM error types
  if (err.name === "SequelizeUniqueConstraintError") {
    const field = err.errors?.[0]?.path || "record";
    return AppError.conflict(`A record with this ${field} already exists`);
  }
  if (err.name === "SequelizeForeignKeyConstraintError") {
    return AppError.badRequest(
      "Referenced record does not exist or is still in use by other records",
    );
  }
  if (err.name === "SequelizeValidationError") {
    const msg = err.errors?.[0]?.message || "Validation failed";
    return AppError.badRequest(msg);
  }

  const pgCode = err.code || err.original?.code || err.parent?.code;
  if (!pgCode) return null;

  switch (pgCode) {
    case "23505": {
      const detail = err.detail || err.original?.detail || "";
      const fieldMatch = detail.match(/\(([^)]+)\)=/);
      const field = fieldMatch ? fieldMatch[1] : "record";
      return AppError.conflict(`A record with this ${field} already exists`);
    }
    case "23503":
      return AppError.badRequest(
        "Referenced record does not exist or is still in use by other records",
      );
    case "23502":
      return AppError.badRequest("Missing required database field");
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
  const mapped = err instanceof AppError ? err : mapDatabaseError(err);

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

    return res.status(mapped.statusCode).json({
      error: mapped.message,
      code: mapped.code,
      ...(mapped.details ? { details: mapped.details } : {}),
      ...(req.id ? { requestId: req.id } : {}),
    });
  }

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
