const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();

// --- ALL router.get / router.post / router.patch routes go here ---

module.exports = router;

// List all invoices with customer & cashier names
router.get("/invoices", authenticate, async (req, res) => {
  const { rows } = await db.query(`
    SELECT i.*, c.name AS customer_name, u.full_name AS cashier_name
    FROM invoices i
    LEFT JOIN customers c ON i.customer_id = c.id
    JOIN users u ON i.user_id = u.id
    ORDER BY i.created_at DESC
    LIMIT 200
  `);
  res.json(rows);
});

// Record additional payment on partial/unpaid invoice
router.post(
  "/invoices/:id/payment",
  authenticate,
  authorize(["admin", "manager", "cashier"]),
  async (req, res) => {
    const { amount } = req.body;
    const { rows } = await db.query(
      `UPDATE invoices
     SET amount_paid = LEAST(total_amount, amount_paid + $1),
         status = CASE
           WHEN amount_paid + $1 >= total_amount THEN 'paid'
           WHEN amount_paid + $1 > 0 THEN 'partial'
           ELSE 'unpaid'
         END
     WHERE id = $2 AND status != 'void'
     RETURNING *`,
      [Number(amount), req.params.id],
    );
    if (!rows.length)
      return res.status(404).json({ error: "Invoice not found or voided" });
    res.json(rows[0]);
  },
);

// Void an invoice & atomically return items to stock
router.post(
  "/invoices/:id/void",
  authenticate,
  authorize(["admin", "manager"]),
  async (req, res) => {
    const client = await db.getClient();
    try {
      await client.query("BEGIN");
      const { rows: invRows } = await client.query(
        "SELECT * FROM invoices WHERE id = $1 FOR UPDATE",
        [req.params.id],
      );
      const invoice = invRows[0];
      if (!invoice || invoice.status === "void") {
        throw new Error("Invoice not found or already voided");
      }

      const { rows: items } = await client.query(
        "SELECT * FROM invoice_items WHERE invoice_id = $1",
        [invoice.id],
      );

      for (const item of items) {
        await client.query(
          "UPDATE products SET stock_quantity = stock_quantity + $1, updated_at = NOW() WHERE id = $2",
          [item.quantity, item.product_id],
        );
        await client.query(
          `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity_change, reference_id, notes)
         VALUES ($1, $2, 'return', $3, $4, $5)`,
          [
            item.product_id,
            req.user.id,
            item.quantity,
            invoice.id,
            `Voided ${invoice.invoice_number}`,
          ],
        );
      }

      await client.query("UPDATE invoices SET status = 'void' WHERE id = $1", [
        invoice.id,
      ]);
      await client.query("COMMIT");
      res.json({ message: "Invoice voided and stock restored" });
    } catch (err) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: err.message });
    } finally {
      client.release();
    }
  },
);
