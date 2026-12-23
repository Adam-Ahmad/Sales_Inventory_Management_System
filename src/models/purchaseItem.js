const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
  sequelize.define(
    "PurchaseItem",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      purchase_id: { type: DataTypes.INTEGER, allowNull: false },
      product_id: { type: DataTypes.INTEGER, allowNull: false },
      quantity: { type: DataTypes.INTEGER, allowNull: false },
      unit_cost: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      line_total: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    },
    {
      tableName: "purchase_items",
      timestamps: false,
    },
  );
