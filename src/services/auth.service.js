const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/db");
const config = require("../config/env");
const AppError = require("../utils/AppError");
const {
  requireEmail,
  requireString,
  requirePositiveInt,
  requireRole,
} = require("../utils/validators");

async function login({ email, password }) {
  const normalizedEmail = requireEmail(email);
  const rawPassword = requireString(password, "Password", { min: 1, max: 128 });

  const { rows } = await db.query(
    `SELECT id, full_name, email, password_hash, role, is_active
     FROM users
     WHERE email = $1`,
    [normalizedEmail],
  );

  const user = rows[0];
  if (!user || !user.is_active) {
    throw AppError.unauthorized("Invalid email or password");
  }

  const valid = await bcrypt.compare(rawPassword, user.password_hash);
  if (!valid) {
    throw AppError.unauthorized("Invalid email or password");
  }

  const token = jwt.sign(
    { id: user.id, role: user.role, full_name: user.full_name },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn },
  );

  return {
    token,
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
    },
  };
}

async function getProfile(userId) {
  const { rows } = await db.query(
    `SELECT id, full_name, email, role, is_active, created_at
     FROM users
     WHERE id = $1`,
    [userId],
  );
  if (!rows.length || !rows[0].is_active) {
    throw AppError.unauthorized("Session invalid or account disabled");
  }
  return rows[0];
}

async function listUsers() {
  const { rows } = await db.query(
    `SELECT id, full_name, email, role, is_active, created_at
     FROM users
     ORDER BY id ASC`,
  );
  return rows;
}

async function createUser({ full_name, email, password, role }) {
  const cleanName = requireString(full_name, "Full name", { min: 2, max: 120 });
  const cleanEmail = requireEmail(email);
  const cleanPassword = requireString(password, "Password", { min: 8, max: 128 });
  const cleanRole = requireRole(role);

  const passwordHash = await bcrypt.hash(cleanPassword, config.bcryptRounds);
  const { rows } = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, full_name, email, role, is_active, created_at`,
    [cleanName, cleanEmail, passwordHash, cleanRole],
  );
  return rows[0];
}

async function updateUserStatus(targetIdRaw, isActiveRaw, actorUserId) {
  const targetId = requirePositiveInt(targetIdRaw, "User ID");
  if (typeof isActiveRaw !== "boolean") {
    throw AppError.badRequest("is_active must be a boolean");
  }
  if (targetId === actorUserId && !isActiveRaw) {
    throw AppError.badRequest("You cannot disable your own account");
  }

  const { rows } = await db.query(
    `UPDATE users
     SET is_active = $1
     WHERE id = $2
     RETURNING id, full_name, email, role, is_active, created_at`,
    [isActiveRaw, targetId],
  );
  if (!rows.length) {
    throw AppError.notFound("User not found");
  }
  return rows[0];
}

module.exports = {
  login,
  getProfile,
  listUsers,
  createUser,
  updateUserStatus,
};
