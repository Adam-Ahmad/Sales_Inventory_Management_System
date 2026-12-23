const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
  sequelize.define(
    "StockMovement",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      product_id: { type: DataTypes.INTEGER, allowNull: false },
      user_id: { type: DataTypes.INTEGER, allowNull: true },
      movement_type: {
        type: DataTypes.STRING(24),
        allowNull: false,
        validate: { isIn: [["sale", "purchase", "adjustment", "return"]] },
      },
      quantity_change: { type: DataTypes.INTEGER, allowNull: false },
      reference_id: { type: DataTypes.INTEGER, allowNull: true },
      notes: { type: DataTypes.STRING(400), allowNull: true },
    },
    {
      tableName: "stock_movements",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: false,
    },
  );
