const { Op } = require("sequelize");
const { sequelize, Customer, Supplier, Expense, User } = require("../models");
const AppError = require("../utils/AppError");
const {
  requireString,
  optionalString,
  optionalEmail,
  requirePositiveInt,
  requirePositiveNumber,
  parseIsoDate,
} = require("../utils/validators");

// ---------- CUSTOMERS ----------
async function listCustomers() {
  const [rows] = await sequelize.query(`
    SELECT c.*,
      COUNT(i.id) FILTER (WHERE i.status != 'void')::int AS order_count,
      COALESCE(SUM(i.total_amount) FILTER (WHERE i.status != 'void'), 0) AS total_spent
    FROM customers c
    LEFT JOIN invoices i ON i.customer_id = c.id
    GROUP BY c.id
    ORDER BY c.name ASC
  `);
  return rows;
}

async function createCustomer(payload) {
  const customer = await Customer.create({
    name: requireString(payload.name, "Customer name", { min: 2, max: 160 }),
    phone: optionalString(payload.phone, "Phone", { max: 40 }),
    email: optionalEmail(payload.email),
    address: optionalString(payload.address, "Address", { max: 300 }),
  });
  return customer.toJSON();
}

async function updateCustomer(idRaw, payload) {
  const id = requirePositiveInt(idRaw, "Customer ID");
  const customer = await Customer.findByPk(id);
  if (!customer) throw AppError.notFound("Customer not found");

  await customer.update({
    name: requireString(payload.name, "Customer name", { min: 2, max: 160 }),
    phone: optionalString(payload.phone, "Phone", { max: 40 }),
    email: optionalEmail(payload.email),
    address: optionalString(payload.address, "Address", { max: 300 }),
  });
  return customer.toJSON();
}

// ---------- SUPPLIERS ----------
async function listSuppliers() {
  const [rows] = await sequelize.query(`
    SELECT s.*, COUNT(p.id)::int AS product_count
    FROM suppliers s
    LEFT JOIN products p ON p.supplier_id = s.id
    GROUP BY s.id
    ORDER BY s.name ASC
  `);
  return rows;
}

async function createSupplier(payload) {
  const supplier = await Supplier.create({
    name: requireString(payload.name, "Company name", { min: 2, max: 160 }),
    contact_person: optionalString(payload.contact_person, "Contact person", { max: 120 }),
    phone: optionalString(payload.phone, "Phone", { max: 40 }),
    email: optionalEmail(payload.email),
    address: optionalString(payload.address, "Address", { max: 300 }),
  });
  return supplier.toJSON();
}

async function updateSupplier(idRaw, payload) {
  const id = requirePositiveInt(idRaw, "Supplier ID");
  const supplier = await Supplier.findByPk(id);
  if (!supplier) throw AppError.notFound("Supplier not found");

  await supplier.update({
    name: requireString(payload.name, "Company name", { min: 2, max: 160 }),
    contact_person: optionalString(payload.contact_person, "Contact person", { max: 120 }),
    phone: optionalString(payload.phone, "Phone", { max: 40 }),
    email: optionalEmail(payload.email),
    address: optionalString(payload.address, "Address", { max: 300 }),
  });
  return supplier.toJSON();
}

// ---------- EXPENSES ----------
async function listExpenses({ start, end } = {}) {
  const startDate = parseIsoDate(start, null);
  const endDate = parseIsoDate(end, null);
  const where = {};

  if (startDate && endDate) {
    where.expense_date = { [Op.between]: [startDate, endDate] };
  } else if (startDate) {
    where.expense_date = { [Op.gte]: startDate };
  } else if (endDate) {
    where.expense_date = { [Op.lte]: endDate };
  }

  const rows = await Expense.findAll({
    where,
    include: [{ model: User, as: "recorder", attributes: ["full_name"], required: false }],
    order: [
      ["expense_date", "DESC"],
      ["id", "DESC"],
    ],
  });

  return rows.map((e) => {
    const plain = e.toJSON();
    return {
      ...plain,
      recorded_by: plain.recorder?.full_name || null,
    };
  });
}

async function createExpense(payload, userId) {
  const expense = await Expense.create({
    category: requireString(payload.category, "Category", { min: 2, max: 80 }),
    description: requireString(payload.description, "Description", { min: 2, max: 300 }),
    amount: requirePositiveNumber(payload.amount, "Amount"),
    expense_date: parseIsoDate(payload.expense_date, new Date().toISOString().slice(0, 10)),
    user_id: userId,
  });
  return expense.toJSON();
}

async function deleteExpense(idRaw) {
  const id = requirePositiveInt(idRaw, "Expense ID");
  const deleted = await Expense.destroy({ where: { id } });
  if (!deleted) throw AppError.notFound("Expense not found");
  return { deleted: true, id };
}

module.exports = {
  listCustomers,
  createCustomer,
  updateCustomer,
  listSuppliers,
  createSupplier,
  updateSupplier,
  listExpenses,
  createExpense,
  deleteExpense,
};
