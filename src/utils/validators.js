const AppError = require("./AppError");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_ROLES = new Set(["admin", "manager", "cashier"]);
const ALLOWED_PAYMENT_METHODS = new Set([
  "cash",
  "card",
  "mobile_money",
  "bank_transfer",
]);

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function requireString(value, field, { min = 1, max = 255 } = {}) {
  if (typeof value !== "string") {
    throw AppError.badRequest(`${field} must be a valid string`);
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw AppError.badRequest(`${field} is required`);
  }
  if (trimmed.length > max) {
    throw AppError.badRequest(`${field} must be at most ${max} characters`);
  }
  return trimmed;
}

function optionalString(value, field, { max = 500 } = {}) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const trimmed = String(value).trim();
  if (trimmed.length > max) {
    throw AppError.badRequest(`${field} must be at most ${max} characters`);
  }
  return trimmed;
}

function requireEmail(value, field = "Email") {
  const email = requireString(value, field, { min: 5, max: 255 }).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    throw AppError.badRequest(`${field} must be a valid email address`);
  }
  return email;
}

function optionalEmail(value, field = "Email") {
  const str = optionalString(value, field, { max: 255 });
  if (!str) return null;
  const email = str.toLowerCase();
  if (!EMAIL_RE.test(email)) {
    throw AppError.badRequest(`${field} must be a valid email address`);
  }
  return email;
}

function requirePositiveInt(value, field) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw AppError.badRequest(`${field} must be a positive integer`);
  }
  return num;
}

function requireNonNegativeInt(value, field) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw AppError.badRequest(`${field} must be a non-negative integer`);
  }
  return num;
}

function requireNonZeroInt(value, field) {
  const num = Number(value);
  if (!Number.isInteger(num) || num === 0) {
    throw AppError.badRequest(`${field} must be a non-zero integer`);
  }
  return num;
}

function optionalPositiveInt(value, field) {
  if (value === undefined || value === null || value === "") return null;
  return requirePositiveInt(value, field);
}

function requireNonNegativeNumber(value, field) {
  if (value === undefined || value === null || value === "") {
    throw AppError.badRequest(`${field} is required`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw AppError.badRequest(`${field} must be a non-negative number`);
  }
  return roundMoney(num);
}

function requirePositiveNumber(value, field) {
  const num = requireNonNegativeNumber(value, field);
  if (num <= 0) {
    throw AppError.badRequest(`${field} must be greater than zero`);
  }
  return num;
}

function requireRole(value) {
  const role = requireString(value, "Role").toLowerCase();
  if (!ALLOWED_ROLES.has(role)) {
    throw AppError.badRequest(
      `Role must be one of: ${Array.from(ALLOWED_ROLES).join(", ")}`,
    );
  }
  return role;
}

function requirePaymentMethod(value) {
  const method = (value ? String(value) : "cash").trim().toLowerCase();
  if (!ALLOWED_PAYMENT_METHODS.has(method)) {
    throw AppError.badRequest(
      `Payment method must be one of: ${Array.from(ALLOWED_PAYMENT_METHODS).join(", ")}`,
    );
  }
  return method;
}

function parseIsoDate(value, fallback = null) {
  if (!value || String(value).trim() === "") return fallback;
  const str = String(value).trim();
  if (!ISO_DATE_RE.test(str)) {
    throw AppError.badRequest(`Invalid date format "${str}". Expected YYYY-MM-DD`);
  }
  const parsed = new Date(`${str}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw AppError.badRequest(`Invalid calendar date "${str}"`);
  }
  return str;
}

function getDefaultDateRange() {
  const now = new Date();
  const yearStart = `${now.getFullYear()}-01-01`;
  const today = now.toISOString().slice(0, 10);
  return { start: yearStart, end: today };
}

function parsePagination(query, defaultLimit = 100, maxLimit = 500) {
  const limitRaw = query.limit ? Number.parseInt(query.limit, 10) : defaultLimit;
  const offsetRaw = query.offset ? Number.parseInt(query.offset, 10) : 0;
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(limitRaw, 1), maxLimit)
    : defaultLimit;
  const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
  return { limit, offset };
}

module.exports = {
  ALLOWED_ROLES,
  ALLOWED_PAYMENT_METHODS,
  roundMoney,
  requireString,
  optionalString,
  requireEmail,
  optionalEmail,
  requirePositiveInt,
  requireNonNegativeInt,
  requireNonZeroInt,
  optionalPositiveInt,
  requireNonNegativeNumber,
  requirePositiveNumber,
  requireRole,
  requirePaymentMethod,
  parseIsoDate,
  getDefaultDateRange,
  parsePagination,
};
