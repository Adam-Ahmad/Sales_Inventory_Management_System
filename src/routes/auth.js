const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const { rows } = await db.query(
      "SELECT * FROM users WHERE email = $1 AND is_active = TRUE",
      [email.toLowerCase()],
    );
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role, full_name: user.full_name },
      process.env.JWT_SECRET,
      { expiresIn: "12h" },
    );

    res.json({
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Login failed" });
  }
});

// GET /api/auth/me
router.get("/me", authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      "SELECT id, full_name, email, role, is_active FROM users WHERE id = $1",
      [req.user.id],
    );
    if (!rows.length || !rows[0].is_active) {
      return res
        .status(401)
        .json({ error: "Session invalid or account disabled" });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: "Failed to verify session" });
  }
});

// GET /api/auth/users (Admin only)
router.get("/users", authenticate, authorize(["admin"]), async (req, res) => {
  try {
    const { rows } = await db.query(
      "SELECT id, full_name, email, role, is_active, created_at FROM users ORDER BY id ASC",
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to load users" });
  }
});

// POST /api/auth/users (Admin only)
router.post("/users", authenticate, authorize(["admin"]), async (req, res) => {
  const { full_name, email, password, role } = req.body;
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const { rows } = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, role, is_active, created_at`,
      [full_name, email.toLowerCase(), passwordHash, role],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.detail || "Could not create user" });
  }
});

// PATCH /api/auth/users/:id/status (Admin only)
router.patch(
  "/users/:id/status",
  authenticate,
  authorize(["admin"]),
  async (req, res) => {
    const { is_active } = req.body;
    try {
      const { rows } = await db.query(
        "UPDATE users SET is_active = $1 WHERE id = $2 RETURNING id, full_name, email, role, is_active",
        [Boolean(is_active), req.params.id],
      );
      if (!rows.length)
        return res.status(404).json({ error: "User not found" });
      res.json(rows[0]);
    } catch (err) {
      res.status(500).json({ error: "Failed to update user status" });
    }
  },
);

module.exports = router;
