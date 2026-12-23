"use strict";

const bcrypt = require("bcryptjs");

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const rounds = Number.parseInt(process.env.BCRYPT_ROUNDS || "12", 10);
    const sequelize = queryInterface.sequelize;

    await sequelize.transaction(async (transaction) => {
      const adminHash = await bcrypt.hash("Admin123!", rounds);
      const managerHash = await bcrypt.hash("Manager123!", rounds);
      const cashierHash = await bcrypt.hash("Cashier123!", rounds);

      const users = [
        ["System Admin", "admin@shop.com", adminHash, "admin"],
        ["Store Manager", "manager@shop.com", managerHash, "manager"],
        ["Front Cashier", "cashier@shop.com", cashierHash, "cashier"],
      ];

      for (const [name, email, hash, role] of users) {
        await sequelize.query(
          `INSERT INTO users (full_name, email, password_hash, role)
           VALUES (:name, :email, :hash, :role)
           ON CONFLICT (email) DO NOTHING`,
          { replacements: { name, email, hash, role }, transaction },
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
        await sequelize.query(
          "INSERT INTO categories (name) VALUES (:name) ON CONFLICT (name) DO NOTHING",
          { replacements: { name }, transaction },
        );
      }

      const suppliers = [
        ["Apex Distributors", "Sarah Johnson", "+1-555-0101", "orders@apexdist.example", "100 Commerce Way"],
        ["FreshLine Foods", "David Kim", "+1-555-0102", "supply@freshline.example", "44 Market Blvd"],
        ["Prime Office Supply", "Elena Cruz", "+1-555-0103", "sales@primeoffice.example", "820 Industrial Park"],
      ];
      for (const [name, contact, phone, email, address] of suppliers) {
        await sequelize.query(
          `INSERT INTO suppliers (name, contact_person, phone, email, address)
           VALUES (:name, :contact, :phone, :email, :address)
           ON CONFLICT (name) DO NOTHING`,
          { replacements: { name, contact, phone, email, address }, transaction },
        );
      }

      const [catRows] = await sequelize.query("SELECT id, name FROM categories", { transaction });
      const [supRows] = await sequelize.query("SELECT id, name FROM suppliers", { transaction });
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
        await sequelize.query(
          `INSERT INTO products (sku, name, category_id, supplier_id, cost_price, selling_price, stock_quantity, reorder_level)
           VALUES (:sku, :name, :catId, :supId, :cost, :price, :stock, :reorder)
           ON CONFLICT (sku) DO NOTHING`,
          {
            replacements: {
              sku,
              name,
              catId: catId(cat),
              supId: supId(sup),
              cost,
              price,
              stock,
              reorder,
            },
            transaction,
          },
        );
      }

      const [custCount] = await sequelize.query("SELECT COUNT(*)::int AS cnt FROM customers", { transaction });
      if (custCount[0].cnt === 0) {
        await sequelize.query(
          `INSERT INTO customers (name, phone, email, address) VALUES
           ('Liam Carter', '+1-555-0211', 'liam.carter@example.com', '12 Oak Street'),
           ('Maya Patel', '+1-555-0212', 'maya.patel@example.com', '48 Pine Avenue'),
           ('Noah Brooks', '+1-555-0213', 'noah.brooks@example.com', '7 Cedar Court')`,
          { transaction },
        );
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DELETE FROM users WHERE email IN ('admin@shop.com', 'manager@shop.com', 'cashier@shop.com')`,
    );
  },
};
