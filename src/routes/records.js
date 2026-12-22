const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

// Customers
router.get("/customers", authenticate, async (req, res) => {
  const { rows } = await db.query("SELECT * FROM customers ORDER BY name ASC");
  res.json(rows);
});

router.post("/customers", authenticate, async (req, res) => {
  const { name, phone, email, address } = req.body;
  const { rows } = await db.query(
    "INSERT INTO customers (name, phone, email, address) VALUES ($1, $2, $3, $4) RETURNING *",
    [name, phone, email, address],
  );
  res.status(201).json(rows[0]);
});

// Suppliers
router.get("/suppliers", authenticate, async (req, res) => {
  const { rows } = await db.query("SELECT * FROM suppliers ORDER BY name ASC");
  res.json(rows);
});

router.post(
  "/suppliers",
  authenticate,
  authorize(["admin", "manager"]),
  async (req, res) => {
    const { name, contact_person, phone, email, address } = req.body;
    const { rows } = await db.query(
      "INSERT INTO suppliers (name, contact_person, phone, email, address) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [name, contact_person, phone, email, address],
    );
    res.status(201).json(rows[0]);
  },
);

// Expenses
router.get(
  "/expenses",
  authenticate,
  authorize(["admin", "manager"]),
  async (req, res) => {
    const { start, end } = req.query;
    const { rows } = await db.query(
      `SELECT e.*, u.full_name AS recorded_by
     FROM expenses e
     LEFT JOIN users u ON e.user_id = u.id
     WHERE ($1::date IS NULL OR e.expense_date >= $1)
       AND ($2::date IS NULL OR e.expense_date <= $2)
     ORDER BY e.expense_date DESC`,
      [start || null, end || null],
    );
    res.json(rows);
  },
);

router.post(
  "/expenses",
  authenticate,
  authorize(["admin", "manager"]),
  async (req, res) => {
    const { category, description, amount, expense_date } = req.body;
    const { rows } = await db.query(
      `INSERT INTO expenses (category, description, amount, expense_date, user_id)
     VALUES ($1, $2, $3, COALESCE($4, CURRENT_DATE), $5) RETURNING *`,
      [category, description, amount, expense_date || null, req.user.id],
    );
    res.status(201).json(rows[0]);
  },
);

module.exports = router;
