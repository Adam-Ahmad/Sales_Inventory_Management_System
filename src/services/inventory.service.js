const crypto = require("crypto");
const db = require("../config/db");
const AppError = require("../utils/AppError");
const {
  roundMoney,
  requireString,
  optionalString,
  requirePositiveInt,
  requireNonNegativeInt,
  requireNonZeroInt,
  optionalPositiveInt,
  requireNonNegativeNumber,
  parsePagination,
} = require("../utils/validators");

function generatePoRef() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `PO-${stamp}-${suffix}`;
}

async function listCategories() {
  const { rows } = await db.query(
    `SELECT c.*, COUNT(p.id)::int AS product_count
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id
     GROUP BY c.id
     ORDER BY c.name ASC`,
  );
  return rows;
}

async function createCategory({ name }) {
  const cleanName = requireString(name, "Category name", { min: 2, max: 100 });
  const { rows } = await db.query(
    `INSERT INTO categories (name)
     VALUES ($1)
     RETURNING *`,
    [cleanName],
  );
  return rows[0];
}

async function listProducts({ q = "", category_id = null } = {}) {
  const params = [];
  const clauses = [];

  if (q && String(q).trim() !== "") {
    params.push(`%${String(q).trim()}%`);
    const idx = params.length;
    clauses.push(
      `(p.name ILIKE $${idx} OR p.sku ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`,
    );
  }

  const parsedCatId = optionalPositiveInt(category_id, "Category ID");
  if (parsedCatId !== null) {
    params.push(parsedCatId);
    clauses.push(`p.category_id = $${params.length}`);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const { rows } = await db.query(
    `SELECT
       p.*,
       c.name AS category_name,
       s.name AS supplier_name
     FROM products p
     LEFT JOIN categories c ON p.category_id = c.id
     LEFT JOIN suppliers s ON p.supplier_id = s.id
     ${whereSql}
     ORDER BY p.name ASC`,
    params,
  );
  return rows;
}

async function getProductById(idRaw) {
  const id = requirePositiveInt(idRaw, "Product ID");
  const { rows } = await db.query(
    `SELECT p.*, c.name AS category_name, s.name AS supplier_name
     FROM products p
     LEFT JOIN categories c ON p.category_id = c.id
     LEFT JOIN suppliers s ON p.supplier_id = s.id
     WHERE p.id = $1`,
    [id],
  );
  if (!rows.length) {
    throw AppError.notFound("Product not found");
  }
  return rows[0];
}

async function createProduct(payload, userId) {
  const sku = requireString(payload.sku, "SKU", { min: 2, max: 64 }).toUpperCase();
  const name = requireString(payload.name, "Product name", { min: 2, max: 160 });
  const categoryId = optionalPositiveInt(payload.category_id, "Category ID");
  const supplierId = optionalPositiveInt(payload.supplier_id, "Supplier ID");
  const costPrice = requireNonNegativeNumber(payload.cost_price, "Cost price");
  const sellingPrice = requireNonNegativeNumber(
    payload.selling_price,
    "Selling price",
  );
  const stockQuantity = requireNonNegativeInt(
    payload.stock_quantity ?? 0,
    "Initial stock",
  );
  const reorderLevel = requireNonNegativeInt(
    payload.reorder_level ?? 5,
    "Reorder level",
  );

  return db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO products (
         sku, name, category_id, supplier_id,
         cost_price, selling_price, stock_quantity, reorder_level
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        sku,
        name,
        categoryId,
        supplierId,
        costPrice,
        sellingPrice,
        stockQuantity,
        reorderLevel,
      ],
    );
    const product = rows[0];

    if (stockQuantity > 0) {
      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity_change, notes)
         VALUES ($1, $2, 'adjustment', $3, 'Initial opening stock')`,
        [product.id, userId, stockQuantity],
      );
    }

    return product;
  });
}

async function updateProduct(idRaw, payload) {
  const id = requirePositiveInt(idRaw, "Product ID");
  const sku = requireString(payload.sku, "SKU", { min: 2, max: 64 }).toUpperCase();
  const name = requireString(payload.name, "Product name", { min: 2, max: 160 });
  const categoryId = optionalPositiveInt(payload.category_id, "Category ID");
  const supplierId = optionalPositiveInt(payload.supplier_id, "Supplier ID");
  const costPrice = requireNonNegativeNumber(payload.cost_price, "Cost price");
  const sellingPrice = requireNonNegativeNumber(
    payload.selling_price,
    "Selling price",
  );
  const reorderLevel = requireNonNegativeInt(
    payload.reorder_level ?? 5,
    "Reorder level",
  );

  const { rows } = await db.query(
    `UPDATE products
     SET sku = $1,
         name = $2,
         category_id = $3,
         supplier_id = $4,
         cost_price = $5,
         selling_price = $6,
         reorder_level = $7,
         updated_at = NOW()
     WHERE id = $8
     RETURNING *`,
    [
      sku,
      name,
      categoryId,
      supplierId,
      costPrice,
      sellingPrice,
      reorderLevel,
      id,
    ],
  );
  if (!rows.length) {
    throw AppError.notFound("Product not found");
  }
  return rows[0];
}

async function adjustStock(idRaw, payload, userId) {
  const productId = requirePositiveInt(idRaw, "Product ID");
  const qtyChange = requireNonZeroInt(
    payload.quantity_change,
    "Quantity change",
  );
  const notes = optionalString(payload.notes, "Notes", { max: 300 }) || "Manual adjustment";

  return db.withTransaction(async (client) => {
    const { rows: existingRows } = await client.query(
      "SELECT id, name, stock_quantity FROM products WHERE id = $1 FOR UPDATE",
      [productId],
    );
    const existing = existingRows[0];
    if (!existing) {
      throw AppError.notFound("Product not found");
    }

    const nextQty = Number(existing.stock_quantity) + qtyChange;
    if (nextQty < 0) {
      throw AppError.badRequest(
        `Insufficient stock for "${existing.name}". Current stock: ${existing.stock_quantity}`,
      );
    }

    const { rows } = await client.query(
      `UPDATE products
       SET stock_quantity = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [nextQty, productId],
    );

    await client.query(
      `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity_change, notes)
       VALUES ($1, $2, 'adjustment', $3, $4)`,
      [productId, userId, qtyChange, notes],
    );

    return rows[0];
  });
}

async function getLowStockAlerts() {
  const { rows } = await db.query(
    `SELECT
       p.id, p.sku, p.name, p.stock_quantity, p.reorder_level, p.cost_price,
       p.supplier_id,
       c.name AS category_name,
       s.name AS supplier_name
     FROM products p
     LEFT JOIN categories c ON p.category_id = c.id
     LEFT JOIN suppliers s ON p.supplier_id = s.id
     WHERE p.stock_quantity <= p.reorder_level
     ORDER BY (p.stock_quantity - p.reorder_level) ASC, p.name ASC`,
  );
  return rows;
}

async function listMovements(queryParams = {}) {
  const { limit, offset } = parsePagination(queryParams, 100, 300);
  const params = [limit, offset];
  let whereSql = "";

  if (queryParams.product_id) {
    const productId = requirePositiveInt(queryParams.product_id, "Product ID");
    params.push(productId);
    whereSql = `WHERE m.product_id = $${params.length}`;
  }

  const { rows } = await db.query(
    `SELECT
       m.*,
       p.name AS product_name,
       p.sku,
       u.full_name AS user_name
     FROM stock_movements m
     JOIN products p ON m.product_id = p.id
     LEFT JOIN users u ON m.user_id = u.id
     ${whereSql}
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $1 OFFSET $2`,
    params,
  );
  return rows;
}

async function listPurchases(queryParams = {}) {
  const { limit, offset } = parsePagination(queryParams, 100, 300);
  const { rows } = await db.query(
    `SELECT
       po.*,
       s.name AS supplier_name,
       u.full_name AS user_name
     FROM purchases po
     LEFT JOIN suppliers s ON po.supplier_id = s.id
     LEFT JOIN users u ON po.user_id = u.id
     ORDER BY po.purchase_date DESC, po.id DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return rows;
}

async function createPurchase(payload, userId) {
  const supplierId = optionalPositiveInt(payload.supplier_id, "Supplier ID");
  const notes = optionalString(payload.notes, "Notes", { max: 400 });
  const rawItems = payload.items;

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw AppError.badRequest("Purchase must include at least one item");
  }

  // Normalize & validate line items
  const items = rawItems.map((item, idx) => ({
    product_id: requirePositiveInt(item.product_id, `Item #${idx + 1} product`),
    quantity: requirePositiveInt(item.quantity, `Item #${idx + 1} quantity`),
    unit_cost: requireNonNegativeNumber(
      item.unit_cost,
      `Item #${idx + 1} unit cost`,
    ),
  }));

  return db.withTransaction(async (client) => {
    let totalCost = 0;
    const referenceNo = generatePoRef();

    for (const item of items) {
      totalCost += item.quantity * item.unit_cost;
    }
    totalCost = roundMoney(totalCost);

    const { rows: poRows } = await client.query(
      `INSERT INTO purchases (reference_no, supplier_id, user_id, total_cost, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [referenceNo, supplierId, userId, totalCost, notes],
    );
    const purchase = poRows[0];

    for (const item of items) {
      const { rows: prodRows } = await client.query(
        "SELECT id, name, stock_quantity FROM products WHERE id = $1 FOR UPDATE",
        [item.product_id],
      );
      if (!prodRows.length) {
        throw AppError.notFound(`Product ID ${item.product_id} not found`);
      }

      const lineTotal = roundMoney(item.quantity * item.unit_cost);

      await client.query(
        `INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost, line_total)
         VALUES ($1, $2, $3, $4, $5)`,
        [purchase.id, item.product_id, item.quantity, item.unit_cost, lineTotal],
      );

      await client.query(
        `UPDATE products
         SET stock_quantity = stock_quantity + $1,
             cost_price = $2,
             updated_at = NOW()
         WHERE id = $3`,
        [item.quantity, item.unit_cost, item.product_id],
      );

      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity_change, reference_id, notes)
         VALUES ($1, $2, 'purchase', $3, $4, $5)`,
        [
          item.product_id,
          userId,
          item.quantity,
          purchase.id,
          `Restock ${referenceNo}${notes ? ` - ${notes}` : ""}`,
        ],
      );
    }

    return purchase;
  });
}

module.exports = {
  listCategories,
  createCategory,
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  adjustStock,
  getLowStockAlerts,
  listMovements,
  listPurchases,
  createPurchase,
};
