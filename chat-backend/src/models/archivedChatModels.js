const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const ArchivedChat = sequelize.define(
  "ArchivedChat",
  {
    msgId: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: false,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        len: [0, 2000],
      },
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    groupId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "archived_chats",
    timestamps: false,
    indexes: [
      { fields: ["createdAt"] },
      { fields: ["groupId", "createdAt"] },
    ],
  },
);

module.exports = ArchivedChat;
