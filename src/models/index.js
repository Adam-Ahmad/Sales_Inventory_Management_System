const { sequelize, Sequelize } = require("../config/db");

const User = require("./user")(sequelize);
const Category = require("./category")(sequelize);
const Supplier = require("./supplier")(sequelize);
const Customer = require("./customer")(sequelize);
const Product = require("./product")(sequelize);
const Invoice = require("./invoice")(sequelize);
const InvoiceItem = require("./invoiceItem")(sequelize);
const Purchase = require("./purchase")(sequelize);
const PurchaseItem = require("./purchaseItem")(sequelize);
const StockMovement = require("./stockMovement")(sequelize);
const Expense = require("./expense")(sequelize);

// Associations
Category.hasMany(Product, { foreignKey: "category_id", as: "products" });
Product.belongsTo(Category, { foreignKey: "category_id", as: "category" });

Supplier.hasMany(Product, { foreignKey: "supplier_id", as: "products" });
Product.belongsTo(Supplier, { foreignKey: "supplier_id", as: "supplier" });

Customer.hasMany(Invoice, { foreignKey: "customer_id", as: "invoices" });
Invoice.belongsTo(Customer, { foreignKey: "customer_id", as: "customer" });

User.hasMany(Invoice, { foreignKey: "user_id", as: "invoices" });
Invoice.belongsTo(User, { foreignKey: "user_id", as: "cashier" });

Invoice.hasMany(InvoiceItem, { foreignKey: "invoice_id", as: "items" });
InvoiceItem.belongsTo(Invoice, { foreignKey: "invoice_id", as: "invoice" });

Product.hasMany(InvoiceItem, { foreignKey: "product_id", as: "invoice_items" });
InvoiceItem.belongsTo(Product, { foreignKey: "product_id", as: "product" });

Supplier.hasMany(Purchase, { foreignKey: "supplier_id", as: "purchases" });
Purchase.belongsTo(Supplier, { foreignKey: "supplier_id", as: "supplier" });

User.hasMany(Purchase, { foreignKey: "user_id", as: "purchases" });
Purchase.belongsTo(User, { foreignKey: "user_id", as: "recorder" });

Purchase.hasMany(PurchaseItem, { foreignKey: "purchase_id", as: "items" });
PurchaseItem.belongsTo(Purchase, { foreignKey: "purchase_id", as: "purchase" });

Product.hasMany(PurchaseItem, { foreignKey: "product_id", as: "purchase_items" });
PurchaseItem.belongsTo(Product, { foreignKey: "product_id", as: "product" });

Product.hasMany(StockMovement, { foreignKey: "product_id", as: "movements" });
StockMovement.belongsTo(Product, { foreignKey: "product_id", as: "product" });

User.hasMany(StockMovement, { foreignKey: "user_id", as: "stock_movements" });
StockMovement.belongsTo(User, { foreignKey: "user_id", as: "user" });

User.hasMany(Expense, { foreignKey: "user_id", as: "expenses" });
Expense.belongsTo(User, { foreignKey: "user_id", as: "recorder" });

module.exports = {
  sequelize,
  Sequelize,
  User,
  Category,
  Supplier,
  Customer,
  Product,
  Invoice,
  InvoiceItem,
  Purchase,
  PurchaseItem,
  StockMovement,
  Expense,
};
