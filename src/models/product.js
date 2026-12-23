const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
  sequelize.define(
    "Product",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      sku: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(160), allowNull: false },
      category_id: { type: DataTypes.INTEGER, allowNull: true },
      supplier_id: { type: DataTypes.INTEGER, allowNull: true },
      cost_price: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      selling_price: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      stock_quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      reorder_level: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
    },
    {
      tableName: "products",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  );
