const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
  sequelize.define(
    "Expense",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      category: { type: DataTypes.STRING(80), allowNull: false },
      description: { type: DataTypes.STRING(300), allowNull: false },
      amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      expense_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
      user_id: { type: DataTypes.INTEGER, allowNull: true },
    },
    {
      tableName: "expenses",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: false,
    },
  );
