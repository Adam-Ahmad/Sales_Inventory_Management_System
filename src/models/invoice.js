const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
  sequelize.define(
    "Invoice",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      invoice_number: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      customer_id: { type: DataTypes.INTEGER, allowNull: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      subtotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      discount_amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      tax_amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      total_amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      amount_paid: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      payment_method: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: "cash",
        validate: { isIn: [["cash", "card", "mobile_money", "bank_transfer"]] },
      },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "paid",
        validate: { isIn: [["paid", "partial", "unpaid", "void"]] },
      },
    },
    {
      tableName: "invoices",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: false,
    },
  );
