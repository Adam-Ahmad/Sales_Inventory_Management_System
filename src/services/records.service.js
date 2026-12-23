const db = require("../config/db");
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
  const { rows } = await db.query(
    `SELECT c.*,
       COUNT(i.id) FILTER (WHERE i.status != 'void')::int AS order_count,
       COALESCE(SUM(i.total_amount) FILTER (WHERE i.status != 'void'), 0) AS total_spent
     FROM customers c
     LEFT JOIN invoices i ON i.customer_id = c.id
     GROUP BY c.id
     ORDER BY c.name ASC`,
  );
  return rows;
}

async function createCustomer(payload) {
  const name = requireString(payload.name, "Customer name", { min: 2, max: 160 });
  const phone = optionalString(payload.phone, "Phone", { max: 40 });
  const email = optionalEmail(payload.email);
  const address = optionalString(payload.address, "Address", { max: 300 });

  const { rows } = await db.query(
    `INSERT INTO customers (name, phone, email, address)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [name, phone, email, address],
  );
  return rows[0];
}

async function updateCustomer(idRaw, payload) {
  const id = requirePositiveInt(idRaw, "Customer ID");
  const name = requireString(payload.name, "Customer name", { min: 2, max: 160 });
  const phone = optionalString(payload.phone, "Phone", { max: 40 });
  const email = optionalEmail(payload.email);
  const address = optionalString(payload.address, "Address", { max: 300 });

  const { rows } = await db.query(
    `UPDATE customers
     SET name = $1, phone = $2, email = $3, address = $4
     WHERE id = $5
     RETURNING *`,
    [name, phone, email, address, id],
  );
  if (!rows.length) throw AppError.notFound("Customer not found");
  return rows[0];
}

// ---------- SUPPLIERS ----------
async function listSuppliers() {
  const { rows } = await db.query(
    `SELECT s.*, COUNT(p.id)::int AS product_count
     FROM suppliers s
     LEFT JOIN products p ON p.supplier_id = s.id
     GROUP BY s.id
     ORDER BY s.name ASC`,
  );
  return rows;
}

async function createSupplier(payload) {
  const name = requireString(payload.name, "Company name", { min: 2, max: 160 });
  const contactPerson = optionalString(payload.contact_person, "Contact person", {
    max: 120,
  });
  const phone = optionalString(payload.phone, "Phone", { max: 40 });
  const email = optionalEmail(payload.email);
  const address = optionalString(payload.address, "Address", { max: 300 });

  const { rows } = await db.query(
    `INSERT INTO suppliers (name, contact_person, phone, email, address)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name, contactPerson, phone, email, address],
  );
  return rows[0];
}

async function updateSupplier(idRaw, payload) {
  const id = requirePositiveInt(idRaw, "Supplier ID");
  const name = requireString(payload.name, "Company name", { min: 2, max: 160 });
  const contactPerson = optionalString(payload.contact_person, "Contact person", {
    max: 120,
  });
  const phone = optionalString(payload.phone, "Phone", { max: 40 });
  const email = optionalEmail(payload.email);
  const address = optionalString(payload.address, "Address", { max: 300 });

  const { rows } = await db.query(
    `UPDATE suppliers
     SET name = $1, contact_person = $2, phone = $3, email = $4, address = $5
     WHERE id = $6
     RETURNING *`,
    [name, contactPerson, phone, email, address, id],
  );
  if (!rows.length) throw AppError.notFound("Supplier not found");
  return rows[0];
}

// ---------- EXPENSES ----------
async function listExpenses({ start, end } = {}) {
  const startDate = parseIsoDate(start, null);
  const endDate = parseIsoDate(end, null);

  const { rows } = await db.query(
    `SELECT e.*, u.full_name AS recorded_by
     FROM expenses e
     LEFT JOIN users u ON e.user_id = u.id
     WHERE ($1::date IS NULL OR e.expense_date >= $1)
       AND ($2::date IS NULL OR e.expense_date <= $2)
     ORDER BY e.expense_date DESC, e.id DESC`,
    [startDate, endDate],
  );
  return rows;
}

async function createExpense(payload, userId) {
  const category = requireString(payload.category, "Category", { min: 2, max: 80 });
  const description = requireString(payload.description, "Description", {
    min: 2,
    max: 300,
  });
  const amount = requirePositiveNumber(payload.amount, "Amount");
  const expenseDate = parseIsoDate(payload.expense_date, null);

  const { rows } = await db.query(
    `INSERT INTO expenses (category, description, amount, expense_date, user_id)
     VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5)
     RETURNING *`,
    [category, description, amount, expenseDate, userId],
  );
  return rows[0];
}

async function deleteExpense(idRaw) {
  const id = requirePositiveInt(idRaw, "Expense ID");
  const { rows } = await db.query(
    "DELETE FROM expenses WHERE id = $1 RETURNING id",
    [id],
  );
  if (!rows.length) throw AppError.notFound("Expense not found");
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
