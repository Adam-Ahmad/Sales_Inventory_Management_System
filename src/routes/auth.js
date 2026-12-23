const express = require("express");
const config = require("../config/env");
const asyncHandler = require("../utils/asyncHandler");
const { authenticate, authorize } = require("../middleware/auth");
const { createRateLimiter } = require("../middleware/rateLimiter");
const authService = require("../services/auth.service");

const router = express.Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: config.authRateLimitMax,
  message: "Too many login attempts. Please wait 15 minutes and try again.",
});

// POST /api/auth/login
router.post(
  "/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const result = await authService.login(req.body);
    res.json(result);
  }),
);

// GET /api/auth/me
router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await authService.getProfile(req.user.id);
    res.json(user);
  }),
);

// GET /api/auth/users (Admin only)
router.get(
  "/users",
  authenticate,
  authorize(["admin"]),
  asyncHandler(async (req, res) => {
    const users = await authService.listUsers();
    res.json(users);
  }),
);

// POST /api/auth/users (Admin only)
router.post(
  "/users",
  authenticate,
  authorize(["admin"]),
  asyncHandler(async (req, res) => {
    const user = await authService.createUser(req.body);
    res.status(201).json(user);
  }),
);

// PATCH /api/auth/users/:id/status (Admin only)
router.patch(
  "/users/:id/status",
  authenticate,
  authorize(["admin"]),
  asyncHandler(async (req, res) => {
    const user = await authService.updateUserStatus(
      req.params.id,
      req.body.is_active,
      req.user.id,
    );
    res.json(user);
  }),
);

module.exports = router;
