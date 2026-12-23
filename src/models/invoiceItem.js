const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
  sequelize.define(
    "InvoiceItem",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      invoice_id: { type: DataTypes.INTEGER, allowNull: false },
      product_id: { type: DataTypes.INTEGER, allowNull: false },
      quantity: { type: DataTypes.INTEGER, allowNull: false },
      unit_price: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      cost_price: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      line_total: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    },
    {
      tableName: "invoice_items",
      timestamps: false,
    },
  );
