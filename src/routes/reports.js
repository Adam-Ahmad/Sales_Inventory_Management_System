const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

// --- ALL router.get / router.post / router.patch routes go here ---

module.exports = router;

router.get(
  "/charts",
  authenticate,
  authorize(["admin", "manager"]),
  async (req, res) => {
    const { start = "2026-01-01", end = "2026-12-31" } = req.query;

    const [dailyTrend, expenseBreakdown] = await Promise.all([
      db.query(
        `
      SELECT
        i.created_at::date AS day,
        COALESCE(SUM(i.subtotal - i.discount_amount), 0) AS revenue,
        COALESCE(SUM((SELECT SUM(ii.quantity * ii.cost_price) FROM invoice_items ii WHERE ii.invoice_id = i.id)), 0) AS cogs
      FROM invoices i
      WHERE i.status != 'void' AND i.created_at::date BETWEEN $1 AND $2
      GROUP BY day
      ORDER BY day ASC
    `,
        [start, end],
      ),
      db.query(
        `
      SELECT category, SUM(amount) AS total
      FROM expenses
      WHERE expense_date BETWEEN $1 AND $2
      GROUP BY category
      ORDER BY total DESC
    `,
        [start, end],
      ),
    ]);

    res.json({
      daily_trend: dailyTrend.rows,
      expense_breakdown: expenseBreakdown.rows,
    });
  },
);
