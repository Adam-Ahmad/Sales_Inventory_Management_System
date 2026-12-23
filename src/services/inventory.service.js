const crypto = require("crypto");
const { Op, col, literal } = require("sequelize");
const { withTransaction } = require("../config/db");
const {
  sequelize,
  Category,
  Supplier,
  Product,
  Purchase,
  PurchaseItem,
  StockMovement,
  User,
} = require("../models");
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

function serializeProduct(p) {
  const plain = p.toJSON ? p.toJSON() : p;
  return {
    ...plain,
    category_name: plain.category?.name || plain.category_name || null,
    supplier_name: plain.supplier?.name || plain.supplier_name || null,
  };
}

async function listCategories() {
  const [rows] = await sequelize.query(`
    SELECT c.id, c.name, c.created_at, COUNT(p.id)::int AS product_count
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id
    GROUP BY c.id
    ORDER BY c.name ASC
  `);
  return rows;
}

async function createCategory({ name }) {
  const cleanName = requireString(name, "Category name", { min: 2, max: 100 });
  const cat = await Category.create({ name: cleanName });
  return { ...cat.toJSON(), product_count: 0 };
}

async function listProducts({ q = "", category_id = null } = {}) {
  const where = {};
  if (q && String(q).trim() !== "") {
    const pattern = `%${String(q).trim()}%`;
    where[Op.or] = [
      { name: { [Op.iLike]: pattern } },
      { sku: { [Op.iLike]: pattern } },
      { "$category.name$": { [Op.iLike]: pattern } },
    ];
  }

  const parsedCatId = optionalPositiveInt(category_id, "Category ID");
  if (parsedCatId !== null) {
    where.category_id = parsedCatId;
  }

  const products = await Product.findAll({
    where,
    include: [
      { model: Category, as: "category", attributes: ["id", "name"], required: false },
      { model: Supplier, as: "supplier", attributes: ["id", "name"], required: false },
    ],
    order: [["name", "ASC"]],
  });

  return products.map(serializeProduct);
}

async function getProductById(idRaw) {
  const id = requirePositiveInt(idRaw, "Product ID");
  const product = await Product.findByPk(id, {
    include: [
      { model: Category, as: "category", attributes: ["id", "name"], required: false },
      { model: Supplier, as: "supplier", attributes: ["id", "name"], required: false },
    ],
  });
  if (!product) {
    throw AppError.notFound("Product not found");
  }
  return serializeProduct(product);
}

async function createProduct(payload, userId) {
  const sku = requireString(payload.sku, "SKU", { min: 2, max: 64 }).toUpperCase();
  const name = requireString(payload.name, "Product name", { min: 2, max: 160 });
  const categoryId = optionalPositiveInt(payload.category_id, "Category ID");
  const supplierId = optionalPositiveInt(payload.supplier_id, "Supplier ID");
  const costPrice = requireNonNegativeNumber(payload.cost_price, "Cost price");
  const sellingPrice = requireNonNegativeNumber(payload.selling_price, "Selling price");
  const stockQuantity = requireNonNegativeInt(payload.stock_quantity ?? 0, "Initial stock");
  const reorderLevel = requireNonNegativeInt(payload.reorder_level ?? 5, "Reorder level");

  return withTransaction(async (transaction) => {
    const product = await Product.create(
      {
        sku,
        name,
        category_id: categoryId,
        supplier_id: supplierId,
        cost_price: costPrice,
        selling_price: sellingPrice,
        stock_quantity: stockQuantity,
        reorder_level: reorderLevel,
      },
      { transaction },
    );

    if (stockQuantity > 0) {
      await StockMovement.create(
        {
          product_id: product.id,
          user_id: userId,
          movement_type: "adjustment",
          quantity_change: stockQuantity,
          notes: "Initial opening stock",
        },
        { transaction },
      );
    }

    return product.toJSON();
  });
}

async function updateProduct(idRaw, payload) {
  const id = requirePositiveInt(idRaw, "Product ID");
  const sku = requireString(payload.sku, "SKU", { min: 2, max: 64 }).toUpperCase();
  const name = requireString(payload.name, "Product name", { min: 2, max: 160 });
  const categoryId = optionalPositiveInt(payload.category_id, "Category ID");
  const supplierId = optionalPositiveInt(payload.supplier_id, "Supplier ID");
  const costPrice = requireNonNegativeNumber(payload.cost_price, "Cost price");
  const sellingPrice = requireNonNegativeNumber(payload.selling_price, "Selling price");
  const reorderLevel = requireNonNegativeInt(payload.reorder_level ?? 5, "Reorder level");

  const product = await Product.findByPk(id);
  if (!product) {
    throw AppError.notFound("Product not found");
  }

  await product.update({
    sku,
    name,
    category_id: categoryId,
    supplier_id: supplierId,
    cost_price: costPrice,
    selling_price: sellingPrice,
    reorder_level: reorderLevel,
  });

  return product.toJSON();
}

async function adjustStock(idRaw, payload, userId) {
  const productId = requirePositiveInt(idRaw, "Product ID");
  const qtyChange = requireNonZeroInt(payload.quantity_change, "Quantity change");
  const notes = optionalString(payload.notes, "Notes", { max: 300 }) || "Manual adjustment";

  return withTransaction(async (transaction) => {
    const product = await Product.findByPk(productId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!product) {
      throw AppError.notFound("Product not found");
    }

    const nextQty = Number(product.stock_quantity) + qtyChange;
    if (nextQty < 0) {
      throw AppError.badRequest(
        `Insufficient stock for "${product.name}". Current stock: ${product.stock_quantity}`,
      );
    }

    await product.update({ stock_quantity: nextQty }, { transaction });
    await StockMovement.create(
      {
        product_id: productId,
        user_id: userId,
        movement_type: "adjustment",
        quantity_change: qtyChange,
        notes,
      },
      { transaction },
    );

    return product.toJSON();
  });
}

async function getLowStockAlerts() {
  const products = await Product.findAll({
    where: {
      stock_quantity: { [Op.lte]: col("reorder_level") },
    },
    include: [
      { model: Category, as: "category", attributes: ["name"], required: false },
      { model: Supplier, as: "supplier", attributes: ["name"], required: false },
    ],
    order: [
      [literal("(stock_quantity - reorder_level)"), "ASC"],
      ["name", "ASC"],
    ],
  });
  return products.map(serializeProduct);
}

async function listMovements(queryParams = {}) {
  const { limit, offset } = parsePagination(queryParams, 100, 300);
  const where = {};
  if (queryParams.product_id) {
    where.product_id = requirePositiveInt(queryParams.product_id, "Product ID");
  }

  const rows = await StockMovement.findAll({
    where,
    include: [
      { model: Product, as: "product", attributes: ["name", "sku"] },
      { model: User, as: "user", attributes: ["full_name"], required: false },
    ],
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
    limit,
    offset,
  });

  return rows.map((m) => {
    const plain = m.toJSON();
    return {
      ...plain,
      product_name: plain.product?.name || null,
      sku: plain.product?.sku || null,
      user_name: plain.user?.full_name || null,
    };
  });
}

async function listPurchases(queryParams = {}) {
  const { limit, offset } = parsePagination(queryParams, 100, 300);
  const rows = await Purchase.findAll({
    include: [
      { model: Supplier, as: "supplier", attributes: ["name"], required: false },
      { model: User, as: "recorder", attributes: ["full_name"], required: false },
    ],
    order: [
      ["purchase_date", "DESC"],
      ["id", "DESC"],
    ],
    limit,
    offset,
  });

  return rows.map((po) => {
    const plain = po.toJSON();
    return {
      ...plain,
      supplier_name: plain.supplier?.name || null,
      user_name: plain.recorder?.full_name || null,
    };
  });
}

async function createPurchase(payload, userId) {
  const supplierId = optionalPositiveInt(payload.supplier_id, "Supplier ID");
  const notes = optionalString(payload.notes, "Notes", { max: 400 });
  const rawItems = payload.items;

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw AppError.badRequest("Purchase must include at least one item");
  }

  const items = rawItems.map((item, idx) => ({
    product_id: requirePositiveInt(item.product_id, `Item #${idx + 1} product`),
    quantity: requirePositiveInt(item.quantity, `Item #${idx + 1} quantity`),
    unit_cost: requireNonNegativeNumber(item.unit_cost, `Item #${idx + 1} unit cost`),
  }));

  return withTransaction(async (transaction) => {
    const totalCost = roundMoney(
      items.reduce((sum, item) => sum + item.quantity * item.unit_cost, 0),
    );
    const referenceNo = generatePoRef();

    const purchase = await Purchase.create(
      {
        reference_no: referenceNo,
        supplier_id: supplierId,
        user_id: userId,
        total_cost: totalCost,
        notes,
      },
      { transaction },
    );

    const ordered = [...items].sort((a, b) => a.product_id - b.product_id);
    for (const item of ordered) {
      const product = await Product.findByPk(item.product_id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!product) {
        throw AppError.notFound(`Product ID ${item.product_id} not found`);
      }

      const lineTotal = roundMoney(item.quantity * item.unit_cost);
      await PurchaseItem.create(
        {
          purchase_id: purchase.id,
          product_id: item.product_id,
          quantity: item.quantity,
          unit_cost: item.unit_cost,
          line_total: lineTotal,
        },
        { transaction },
      );

      await product.update(
        {
          stock_quantity: Number(product.stock_quantity) + item.quantity,
          cost_price: item.unit_cost,
        },
        { transaction },
      );

      await StockMovement.create(
        {
          product_id: item.product_id,
          user_id: userId,
          movement_type: "purchase",
          quantity_change: item.quantity,
          reference_id: purchase.id,
          notes: `Restock ${referenceNo}${notes ? ` - ${notes}` : ""}`,
        },
        { transaction },
      );
    }

    return purchase.toJSON();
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
