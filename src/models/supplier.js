const { DataTypes } = require("sequelize");

module.exports = (sequelize) =>
  sequelize.define(
    "Supplier",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING(160), allowNull: false, unique: true },
      contact_person: { type: DataTypes.STRING(120), allowNull: true },
      phone: { type: DataTypes.STRING(40), allowNull: true },
      email: { type: DataTypes.STRING(255), allowNull: true },
      address: { type: DataTypes.STRING(300), allowNull: true },
    },
    {
      tableName: "suppliers",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: false,
    },
  );
