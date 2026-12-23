const jwt = require("jsonwebtoken");
const config = require("../config/env");
const AppError = require("../utils/AppError");

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(AppError.unauthorized("Authentication required"));
  }

  try {
    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(AppError.unauthorized("Authentication token missing"));
    }
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = {
      id: payload.id,
      role: payload.role,
      full_name: payload.full_name,
    };
    return next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return next(AppError.unauthorized("Session expired. Please sign in again."));
    }
    return next(AppError.unauthorized("Invalid authentication token"));
  }
}

function authorize(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized("Authentication required"));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(AppError.forbidden("Insufficient permissions for this action"));
    }
    return next();
  };
}

module.exports = { authenticate, authorize };
