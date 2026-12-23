const crypto = require("crypto");
const { Op } = require("sequelize");
const { withTransaction } = require("../config/db");
const {
  Invoice,
  InvoiceItem,
  Product,
  Customer,
  User,
  StockMovement,
} = require("../models");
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

function serializeInvoice(inv) {
  const plain = inv.toJSON ? inv.toJSON() : inv;
  return {
    ...plain,
    customer_name: plain.customer?.name || null,
    customer_phone: plain.customer?.phone || null,
    customer_email: plain.customer?.email || null,
    cashier_name: plain.cashier?.full_name || "Unknown",
    items: plain.items
      ? plain.items.map((item) => ({
          ...item,
          product_name: item.product?.name || null,
          sku: item.product?.sku || null,
        }))
      : undefined,
  };
}

async function listInvoices(queryParams = {}) {
  const { limit, offset } = parsePagination(queryParams, 200, 500);
  const where = {};

  if (queryParams.status && ["paid", "partial", "unpaid", "void"].includes(queryParams.status)) {
    where.status = queryParams.status;
  }

  if (queryParams.q && String(queryParams.q).trim() !== "") {
    const pattern = `%${String(queryParams.q).trim()}%`;
    where[Op.or] = [
      { invoice_number: { [Op.iLike]: pattern } },
      { "$customer.name$": { [Op.iLike]: pattern } },
      { "$cashier.full_name$": { [Op.iLike]: pattern } },
    ];
  }

  const rows = await Invoice.findAll({
    where,
    include: [
      { model: Customer, as: "customer", attributes: ["id", "name"], required: false },
      { model: User, as: "cashier", attributes: ["id", "full_name"] },
    ],
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
    limit,
    offset,
  });

  return rows.map(serializeInvoice);
}

async function getInvoiceById(idRaw) {
  const id = requirePositiveInt(idRaw, "Invoice ID");

  const invoice = await Invoice.findByPk(id, {
    include: [
      {
        model: Customer,
        as: "customer",
        attributes: ["id", "name", "phone", "email"],
        required: false,
      },
      { model: User, as: "cashier", attributes: ["id", "full_name"] },
      {
        model: InvoiceItem,
        as: "items",
        include: [{ model: Product, as: "product", attributes: ["id", "name", "sku"] }],
      },
    ],
    order: [[{ model: InvoiceItem, as: "items" }, "id", "ASC"]],
  });

  if (!invoice) {
    throw AppError.notFound("Invoice not found");
  }

  return serializeInvoice(invoice);
}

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
  const amountPaidInput = requireNonNegativeNumber(payload.amount_paid ?? 0, "Amount paid");

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw AppError.badRequest("Cart must contain at least one item");
  }

  // Merge duplicate product_ids for accurate stock verification
  const merged = new Map();
  for (let i = 0; i < payload.items.length; i += 1) {
    const raw = payload.items[i];
    const productId = requirePositiveInt(raw.product_id, `Item #${i + 1} product`);
    const quantity = requirePositiveInt(raw.quantity, `Item #${i + 1} quantity`);
    merged.set(productId, (merged.get(productId) || 0) + quantity);
  }

  // Sorted lock order eliminates deadlocks under concurrent checkouts
  const orderedIds = Array.from(merged.keys()).sort((a, b) => a - b);

  return withTransaction(async (transaction) => {
    const lockedProducts = await Product.findAll({
      where: { id: { [Op.in]: orderedIds } },
      order: [["id", "ASC"]],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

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

      const unitPrice = roundMoney(product.selling_price);
      const costPrice = roundMoney(product.cost_price);
      const lineTotal = roundMoney(qty * unitPrice);
      subtotal += lineTotal;

      preparedItems.push({
        product,
        product_id: productId,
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
    if (amountPaid >= totalAmount && totalAmount >= 0) status = "paid";
    else if (amountPaid > 0) status = "partial";

    const invoiceNumber = generateInvoiceNumber();

    const invoice = await Invoice.create(
      {
        invoice_number: invoiceNumber,
        customer_id: customerId,
        user_id: actor.id,
        subtotal,
        discount_amount: discountAmount,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        amount_paid: amountPaid,
        payment_method: paymentMethod,
        status,
      },
      { transaction },
    );

    for (const item of preparedItems) {
      await InvoiceItem.create(
        {
          invoice_id: invoice.id,
          product_id: item.product_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          cost_price: item.cost_price,
          line_total: item.line_total,
        },
        { transaction },
      );

      await item.product.update(
        { stock_quantity: Number(item.product.stock_quantity) - item.quantity },
        { transaction },
      );

      await StockMovement.create(
        {
          product_id: item.product_id,
          user_id: actor.id,
          movement_type: "sale",
          quantity_change: -item.quantity,
          reference_id: invoice.id,
          notes: `Sold on ${invoiceNumber}`,
        },
        { transaction },
      );
    }

    return {
      invoice: invoice.toJSON(),
      change_due: roundMoney(Math.max(0, amountPaidInput - totalAmount)),
    };
  });
}

async function recordPayment(idRaw, { amount }) {
  const id = requirePositiveInt(idRaw, "Invoice ID");
  const paymentAmount = requirePositiveNumber(amount, "Payment amount");

  return withTransaction(async (transaction) => {
    const invoice = await Invoice.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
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

    await invoice.update(
      { amount_paid: nextPaid, status: nextStatus },
      { transaction },
    );

    return invoice.toJSON();
  });
}

async function voidInvoice(idRaw, actor) {
  const id = requirePositiveInt(idRaw, "Invoice ID");

  return withTransaction(async (transaction) => {
    const invoice = await Invoice.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!invoice) {
      throw AppError.notFound("Invoice not found");
    }
    if (invoice.status === "void") {
      throw AppError.conflict("Invoice has already been voided");
    }

    const items = await InvoiceItem.findAll({
      where: { invoice_id: invoice.id },
      order: [["product_id", "ASC"]],
      transaction,
    });

    for (const item of items) {
      const product = await Product.findByPk(item.product_id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (product) {
        await product.update(
          { stock_quantity: Number(product.stock_quantity) + Number(item.quantity) },
          { transaction },
        );
      }

      await StockMovement.create(
        {
          product_id: item.product_id,
          user_id: actor.id,
          movement_type: "return",
          quantity_change: item.quantity,
          reference_id: invoice.id,
          notes: `Voided ${invoice.invoice_number}`,
        },
        { transaction },
      );
    }

    await invoice.update({ status: "void" }, { transaction });

    return {
      message: "Invoice voided and stock restored",
      invoice: invoice.toJSON(),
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
