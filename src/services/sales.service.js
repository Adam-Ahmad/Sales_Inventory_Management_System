const crypto = require("crypto");
const db = require("../config/db");
const AppError = require("../utils/AppError");
const {
  roundMoney,
  requirePositiveInt,
  optionalPositiveInt,
  requireNonNegativeNumber,
  requirePositiveNumber,
  requirePaymentMethod,
  parsePagination,
} = require("../utils/validators");

function generateInvoiceNumber() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `INV-${stamp}-${suffix}`;
}

async function listInvoices(queryParams = {}) {
  const { limit, offset } = parsePagination(queryParams, 200, 500);
  const params = [];
  const clauses = [];

  if (queryParams.status && ["paid", "partial", "unpaid", "void"].includes(queryParams.status)) {
    params.push(queryParams.status);
    clauses.push(`i.status = $${params.length}`);
  }

  if (queryParams.q && String(queryParams.q).trim() !== "") {
    params.push(`%${String(queryParams.q).trim()}%`);
    const idx = params.length;
    clauses.push(
      `(i.invoice_number ILIKE $${idx} OR COALESCE(c.name, 'Walk-in') ILIKE $${idx} OR u.full_name ILIKE $${idx})`,
    );
  }

  params.push(limit, offset);
  const limitIdx = params.length - 1;
  const offsetIdx = params.length;
  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  const { rows } = await db.query(
    `SELECT
       i.*,
       c.name AS customer_name,
       u.full_name AS cashier_name
     FROM invoices i
     LEFT JOIN customers c ON i.customer_id = c.id
     JOIN users u ON i.user_id = u.id
     ${whereSql}
     ORDER BY i.created_at DESC, i.id DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params,
  );
  return rows;
}

async function getInvoiceById(idRaw) {
  const id = requirePositiveInt(idRaw, "Invoice ID");

  const { rows: invRows } = await db.query(
    `SELECT
       i.*,
       c.name AS customer_name,
       c.phone AS customer_phone,
       c.email AS customer_email,
       u.full_name AS cashier_name
     FROM invoices i
     LEFT JOIN customers c ON i.customer_id = c.id
     JOIN users u ON i.user_id = u.id
     WHERE i.id = $1`,
    [id],
  );

  if (!invRows.length) {
    throw AppError.notFound("Invoice not found");
  }

  const { rows: items } = await db.query(
    `SELECT
       ii.*,
       p.name AS product_name,
       p.sku
     FROM invoice_items ii
     JOIN products p ON ii.product_id = p.id
     WHERE ii.invoice_id = $1
     ORDER BY ii.id ASC`,
    [id],
  );

  return { ...invRows[0], items };
}

/**
 * ACID Checkout Transaction:
 * - Aggregates duplicate product lines cleanly
 * - Locks product rows (FOR UPDATE) in deterministic ID order to prevent deadlocks & overselling
 * - Calculates authoritative subtotal, discount, tax, total, and status server-side
 * - Writes invoice, invoice_items, stock deductions, and stock_movements atomically
 */
async function createInvoice(payload, actor) {
  const customerId = optionalPositiveInt(payload.customer_id, "Customer ID");
  const paymentMethod = requirePaymentMethod(payload.payment_method);
  const discountRequested = requireNonNegativeNumber(
    payload.discount_amount ?? 0,
    "Discount amount",
  );
  const taxRate = Number(payload.tax_rate ?? 0);
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 1) {
    throw AppError.badRequest("Tax rate must be a decimal between 0 and 1");
  }
  const amountPaidInput = requireNonNegativeNumber(
    payload.amount_paid ?? 0,
    "Amount paid",
  );

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw AppError.badRequest("Cart must contain at least one item");
  }

  // Merge duplicate product_ids to validate total requested quantity accurately
  const merged = new Map();
  for (let i = 0; i < payload.items.length; i += 1) {
    const raw = payload.items[i];
    const productId = requirePositiveInt(raw.product_id, `Item #${i + 1} product`);
    const quantity = requirePositiveInt(raw.quantity, `Item #${i + 1} quantity`);
    merged.set(productId, (merged.get(productId) || 0) + quantity);
  }

  // Deterministic lock ordering prevents deadlocks across concurrent checkouts
  const orderedIds = Array.from(merged.keys()).sort((a, b) => a - b);

  return db.withTransaction(async (client) => {
    const { rows: lockedProducts } = await client.query(
      `SELECT id, sku, name, cost_price, selling_price, stock_quantity
       FROM products
       WHERE id = ANY($1::int[])
       ORDER BY id ASC
       FOR UPDATE`,
      [orderedIds],
    );

    const productMap = new Map(lockedProducts.map((p) => [p.id, p]));
    let subtotal = 0;
    const preparedItems = [];

    for (const productId of orderedIds) {
      const product = productMap.get(productId);
      if (!product) {
        throw AppError.notFound(`Product ID ${productId} not found`);
      }

      const qty = merged.get(productId);
      if (Number(product.stock_quantity) < qty) {
        throw AppError.conflict(
          `Insufficient stock for "${product.name}". Available: ${product.stock_quantity}, requested: ${qty}`,
        );
      }

      // Use authoritative DB selling_price & cost_price for financial integrity
      const unitPrice = roundMoney(product.selling_price);
      const costPrice = roundMoney(product.cost_price);
      const lineTotal = roundMoney(qty * unitPrice);
      subtotal += lineTotal;

      preparedItems.push({
        product_id: productId,
        name: product.name,
        quantity: qty,
        unit_price: unitPrice,
        cost_price: costPrice,
        line_total: lineTotal,
      });
    }

    subtotal = roundMoney(subtotal);
    const discountAmount = roundMoney(Math.min(discountRequested, subtotal));
    const taxableBase = Math.max(0, roundMoney(subtotal - discountAmount));
    const taxAmount = roundMoney(taxableBase * taxRate);
    const totalAmount = roundMoney(taxableBase + taxAmount);
    const amountPaid = roundMoney(Math.min(amountPaidInput, totalAmount));

    let status = "unpaid";
    if (amountPaid >= totalAmount && totalAmount >= 0) {
      status = "paid";
    } else if (amountPaid > 0) {
      status = "partial";
    }

    const invoiceNumber = generateInvoiceNumber();

    const { rows: invRows } = await client.query(
      `INSERT INTO invoices (
         invoice_number, customer_id, user_id,
         subtotal, discount_amount, tax_amount, total_amount,
         amount_paid, payment_method, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        invoiceNumber,
        customerId,
        actor.id,
        subtotal,
        discountAmount,
        taxAmount,
        totalAmount,
        amountPaid,
        paymentMethod,
        status,
      ],
    );
    const invoice = invRows[0];

    for (const item of preparedItems) {
      await client.query(
        `INSERT INTO invoice_items (invoice_id, product_id, quantity, unit_price, cost_price, line_total)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          invoice.id,
          item.product_id,
          item.quantity,
          item.unit_price,
          item.cost_price,
          item.line_total,
        ],
      );

      await client.query(
        `UPDATE products
         SET stock_quantity = stock_quantity - $1, updated_at = NOW()
         WHERE id = $2`,
        [item.quantity, item.product_id],
      );

      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity_change, reference_id, notes)
         VALUES ($1, $2, 'sale', $3, $4, $5)`,
        [
          item.product_id,
          actor.id,
          -item.quantity,
          invoice.id,
          `Sold on ${invoiceNumber}`,
        ],
      );
    }

    return {
      invoice,
      change_due: roundMoney(Math.max(0, amountPaidInput - totalAmount)),
    };
  });
}

async function recordPayment(idRaw, { amount }) {
  const id = requirePositiveInt(idRaw, "Invoice ID");
  const paymentAmount = requirePositiveNumber(amount, "Payment amount");

  return db.withTransaction(async (client) => {
    const { rows: invRows } = await client.query(
      "SELECT * FROM invoices WHERE id = $1 FOR UPDATE",
      [id],
    );
    const invoice = invRows[0];
    if (!invoice) {
      throw AppError.notFound("Invoice not found");
    }
    if (invoice.status === "void") {
      throw AppError.badRequest("Cannot record payment on a voided invoice");
    }
    if (invoice.status === "paid") {
      throw AppError.badRequest("Invoice is already fully paid");
    }

    const totalAmount = Number(invoice.total_amount);
    const currentPaid = Number(invoice.amount_paid);
    const nextPaid = roundMoney(Math.min(totalAmount, currentPaid + paymentAmount));
    const nextStatus =
      nextPaid >= totalAmount ? "paid" : nextPaid > 0 ? "partial" : "unpaid";

    const { rows } = await client.query(
      `UPDATE invoices
       SET amount_paid = $1, status = $2
       WHERE id = $3
       RETURNING *`,
      [nextPaid, nextStatus, id],
    );

    return rows[0];
  });
}

async function voidInvoice(idRaw, actor) {
  const id = requirePositiveInt(idRaw, "Invoice ID");

  return db.withTransaction(async (client) => {
    const { rows: invRows } = await client.query(
      "SELECT * FROM invoices WHERE id = $1 FOR UPDATE",
      [id],
    );
    const invoice = invRows[0];
    if (!invoice) {
      throw AppError.notFound("Invoice not found");
    }
    if (invoice.status === "void") {
      throw AppError.conflict("Invoice has already been voided");
    }

    const { rows: items } = await client.query(
      "SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY product_id ASC",
      [invoice.id],
    );

    for (const item of items) {
      await client.query(
        `UPDATE products
         SET stock_quantity = stock_quantity + $1, updated_at = NOW()
         WHERE id = $2`,
        [item.quantity, item.product_id],
      );
      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity_change, reference_id, notes)
         VALUES ($1, $2, 'return', $3, $4, $5)`,
        [
          item.product_id,
          actor.id,
          item.quantity,
          invoice.id,
          `Voided ${invoice.invoice_number}`,
        ],
      );
    }

    const { rows: updatedRows } = await client.query(
      "UPDATE invoices SET status = 'void' WHERE id = $1 RETURNING *",
      [invoice.id],
    );

    return {
      message: "Invoice voided and stock restored",
      invoice: updatedRows[0],
    };
  });
}

module.exports = {
  listInvoices,
  getInvoiceById,
  createInvoice,
  recordPayment,
  voidInvoice,
};
