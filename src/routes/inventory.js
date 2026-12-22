const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

// --- ALL router.get / router.post / router.patch routes go here ---

module.exports = router;
// Categories
router.get("/categories", authenticate, async (req, res) => {
  const { rows } = await db.query("SELECT * FROM categories ORDER BY name ASC");
  res.json(rows);
});

// Manual stock adjustment (damage, recount, shrink)
router.post(
  "/products/:id/adjust",
  authenticate,
  authorize(["admin", "manager"]),
  async (req, res) => {
    const { quantity_change, notes } = req.body;
    const client = await db.getClient();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        "UPDATE products SET stock_quantity = stock_quantity + $1, updated_at = NOW() WHERE id = $2 RETURNING *",
        [Number(quantity_change), req.params.id],
      );
      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity_change, notes)
       VALUES ($1, $2, 'adjustment', $3, $4)`,
        [
          req.params.id,
          req.user.id,
          Number(quantity_change),
          notes || "Manual adjustment",
        ],
      );
      await client.query("COMMIT");
      res.json(rows[0]);
    } catch (err) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: err.message });
    } finally {
      client.release();
    }
  },
);

// Stock Movement Audit Log & Purchase History
router.get("/movements", authenticate, async (req, res) => {
  const { rows } = await db.query(`
    SELECT m.*, p.name AS product_name, p.sku, u.full_name AS user_name
    FROM stock_movements m
    JOIN products p ON m.product_id = p.id
    LEFT JOIN users u ON m.user_id = u.id
    ORDER BY m.created_at DESC
    LIMIT 100
  `);
  res.json(rows);
});

router.get(
  "/purchases",
  authenticate,
  authorize(["admin", "manager"]),
  async (req, res) => {
    const { rows } = await db.query(`
    SELECT po.*, s.name AS supplier_name, u.full_name AS user_name
    FROM purchases po
    LEFT JOIN suppliers s ON po.supplier_id = s.id
    LEFT JOIN users u ON po.user_id = u.id
    ORDER BY po.purchase_date DESC
  `);
    res.json(rows);
  },
);
