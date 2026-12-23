const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const db = require("../src/config/db");
const config = require("../src/config/env");

async function runSchema() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");
  await db.query(sql);
}

async function seed() {
  console.log("Applying schema...");
  await runSchema();

  console.log("Seeding starter data...");
  await db.withTransaction(async (client) => {
    const adminHash = await bcrypt.hash("Admin123!", config.bcryptRounds);
    const managerHash = await bcrypt.hash("Manager123!", config.bcryptRounds);
    const cashierHash = await bcrypt.hash("Cashier123!", config.bcryptRounds);

    const users = [
      ["System Admin", "admin@shop.com", adminHash, "admin"],
      ["Store Manager", "manager@shop.com", managerHash, "manager"],
      ["Front Cashier", "cashier@shop.com", cashierHash, "cashier"],
    ];

    for (const [name, email, hash, role] of users) {
      await client.query(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO NOTHING`,
        [name, email, hash, role],
      );
    }

    const categories = [
      "Electronics",
      "Beverages",
      "Snacks",
      "Stationery",
      "Household",
    ];
    for (const name of categories) {
      await client.query(
        "INSERT INTO categories (name) VALUES ($1) ON CONFLICT (name) DO NOTHING",
        [name],
      );
    }

    const suppliers = [
      ["Apex Distributors", "Sarah Johnson", "+1-555-0101", "orders@apexdist.example", "100 Commerce Way"],
      ["FreshLine Foods", "David Kim", "+1-555-0102", "supply@freshline.example", "44 Market Blvd"],
      ["Prime Office Supply", "Elena Cruz", "+1-555-0103", "sales@primeoffice.example", "820 Industrial Park"],
    ];
    for (const [name, contact, phone, email, address] of suppliers) {
      await client.query(
        `INSERT INTO suppliers (name, contact_person, phone, email, address)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (name) DO NOTHING`,
        [name, contact, phone, email, address],
      );
    }

    const { rows: catRows } = await client.query("SELECT id, name FROM categories");
    const { rows: supRows } = await client.query("SELECT id, name FROM suppliers");
    const catId = (n) => catRows.find((c) => c.name === n)?.id || null;
    const supId = (n) => supRows.find((s) => s.name === n)?.id || null;

    const products = [
      ["SKU-1001", "Wireless Optical Mouse", "Electronics", "Apex Distributors", 8.5, 19.99, 32, 8],
      ["SKU-1002", "USB-C Fast Charger 45W", "Electronics", "Apex Distributors", 11.0, 29.99, 4, 8],
      ["SKU-1003", "Bluetooth Earbuds Lite", "Electronics", "Apex Distributors", 18.0, 44.99, 14, 5],
      ["SKU-2001", "Cold Brew Coffee 330ml", "Beverages", "FreshLine Foods", 1.2, 3.5, 65, 15],
      ["SKU-2002", "Sparkling Water 500ml", "Beverages", "FreshLine Foods", 0.55, 1.75, 48, 12],
      ["SKU-2003", "Organic Green Tea Box", "Beverages", "FreshLine Foods", 2.4, 5.99, 3, 10],
      ["SKU-3001", "Sea Salt Kettle Chips", "Snacks", "FreshLine Foods", 1.1, 2.99, 28, 10],
      ["SKU-3002", "Dark Chocolate Bar 70%", "Snacks", "FreshLine Foods", 1.6, 4.25, 22, 8],
      ["SKU-4001", "Hardcover Grid Notebook", "Stationery", "Prime Office Supply", 3.2, 8.99, 19, 6],
      ["SKU-4002", "Fine Gel Pen Pack (6x)", "Stationery", "Prime Office Supply", 2.5, 6.49, 2, 6],
      ["SKU-5001", "Microfiber Cleaning Cloths", "Household", "Prime Office Supply", 2.1, 6.99, 40, 10],
      ["SKU-5002", "Citrus Dish Soap 750ml", "Household", "FreshLine Foods", 1.9, 4.99, 18, 6],
    ];

    for (const [sku, name, cat, sup, cost, price, stock, reorder] of products) {
      await client.query(
        `INSERT INTO products (sku, name, category_id, supplier_id, cost_price, selling_price, stock_quantity, reorder_level)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (sku) DO NOTHING`,
        [sku, name, catId(cat), supId(sup), cost, price, stock, reorder],
      );
    }

    const { rows: existingCustomers } = await client.query("SELECT COUNT(*)::int AS cnt FROM customers");
    if (existingCustomers[0].cnt === 0) {
      await client.query(
        `INSERT INTO customers (name, phone, email, address) VALUES
         ('Liam Carter', '+1-555-0211', 'liam.carter@example.com', '12 Oak Street'),
         ('Maya Patel', '+1-555-0212', 'maya.patel@example.com', '48 Pine Avenue'),
         ('Noah Brooks', '+1-555-0213', 'noah.brooks@example.com', '7 Cedar Court')`,
      );
    }
  });

  console.log("Seed completed successfully.");
  console.log("Demo accounts:");
  console.log("  Admin:   admin@shop.com / Admin123!");
  console.log("  Manager: manager@shop.com / Manager123!");
  console.log("  Cashier: cashier@shop.com / Cashier123!");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
