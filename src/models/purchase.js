const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
  sequelize.define(
    "Purchase",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      reference_no: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      supplier_id: { type: DataTypes.INTEGER, allowNull: true },
      user_id: { type: DataTypes.INTEGER, allowNull: true },
      total_cost: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      notes: { type: DataTypes.STRING(400), allowNull: true },
      purchase_date: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      tableName: "purchases",
      timestamps: false,
    },
  );
