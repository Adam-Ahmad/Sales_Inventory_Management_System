const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { User } = require("../models");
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

  const user = await User.findOne({
    where: { email: normalizedEmail },
    attributes: ["id", "full_name", "email", "password_hash", "role", "is_active"],
  });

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
  const user = await User.findByPk(userId, {
    attributes: ["id", "full_name", "email", "role", "is_active", "created_at"],
  });
  if (!user || !user.is_active) {
    throw AppError.unauthorized("Session invalid or account disabled");
  }
  return user.toJSON();
}

async function listUsers() {
  const users = await User.findAll({
    attributes: ["id", "full_name", "email", "role", "is_active", "created_at"],
    order: [["id", "ASC"]],
  });
  return users.map((u) => u.toJSON());
}

async function createUser({ full_name, email, password, role }) {
  const cleanName = requireString(full_name, "Full name", { min: 2, max: 120 });
  const cleanEmail = requireEmail(email);
  const cleanPassword = requireString(password, "Password", { min: 8, max: 128 });
  const cleanRole = requireRole(role);

  const passwordHash = await bcrypt.hash(cleanPassword, config.bcryptRounds);
  const user = await User.create({
    full_name: cleanName,
    email: cleanEmail,
    password_hash: passwordHash,
    role: cleanRole,
  });

  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    is_active: user.is_active,
    created_at: user.created_at,
  };
}

async function updateUserStatus(targetIdRaw, isActiveRaw, actorUserId) {
  const targetId = requirePositiveInt(targetIdRaw, "User ID");
  if (typeof isActiveRaw !== "boolean") {
    throw AppError.badRequest("is_active must be a boolean");
  }
  if (targetId === actorUserId && !isActiveRaw) {
    throw AppError.badRequest("You cannot disable your own account");
  }

  const user = await User.findByPk(targetId);
  if (!user) {
    throw AppError.notFound("User not found");
  }

  user.is_active = isActiveRaw;
  await user.save();

  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    is_active: user.is_active,
    created_at: user.created_at,
  };
}

module.exports = {
  login,
  getProfile,
  listUsers,
  createUser,
  updateUserStatus,
};
