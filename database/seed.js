const bcrypt = require("bcryptjs");
const db = require("../src/config/db");

async function seed() {
  try {
    const hash = await bcrypt.hash("Admin123!", 12);

    // 1. Seed Users (Admin, Manager, Cashier)
    await db.query(
      `
      INSERT INTO users (full_name, email, password_hash, role) VALUES
        ('Sarah Admin', 'admin@shop.com', $1, 'admin'),
        ('David Manager', 'manager@shop.com', $1, 'manager'),
        ('Grace Cashier', 'cashier@shop.com', $1, 'cashier')
      ON CONFLICT (email) DO NOTHING;
    `,
      [hash],
    );

    // 2. Seed Categories
    await db.query(`
      INSERT INTO categories (name) VALUES
        ('Electronics'), ('Beverages'), ('Office Supplies'), ('Accessories')
      ON CONFLICT (name) DO NOTHING;
    `);

    // 3. Seed Suppliers & Customers
    await db.query(`
      INSERT INTO suppliers (name, contact_person, phone, email) VALUES
        ('Kampala Tech Distributors', 'John Okello', '+256 700 111222', 'sales@ktd.ug'),
        ('East Africa Wholesale', 'Mary Namono', '+256 772 333444', 'orders@eaw.ug')
      ON CONFLICT DO NOTHING;
    `);

    await db.query(`
      INSERT INTO customers (name, phone, email) VALUES
        ('Walk-in Customer', '-', ''),
        ('Nakawa Coffee Roasters', '+256 780 555666', 'accounts@nakawacoffee.ug')
      ON CONFLICT DO NOTHING;
    `);

    console.log("Seed completed! Default login: admin@shop.com / Admin123!");
    process.exit(0);
  } catch (err) {
    console.error("Seed error:", err);
    process.exit(1);
  }
}

seed();
