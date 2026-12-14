const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Attachment = sequelize.define(
  "Attachment",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    messageId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: "message_id",
    },
    groupId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: "group_id",
    },
    roomId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "room_id",
    },
    uploaderId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "uploader_id",
    },
    storageKey: {
      type: DataTypes.STRING(512),
      allowNull: false,
      field: "storage_key",
    },
    fileName: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "file_name",
    },
    mimeType: {
      type: DataTypes.STRING(127),
      allowNull: false,
      field: "mime_type",
    },
    fileSize: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: "file_size",
    },
    status: {
      type: DataTypes.ENUM("PENDING", "UPLOADED"),
      allowNull: false,
      defaultValue: "PENDING",
    },
  },
  {
    tableName: "attachments",
    timestamps: true,
    indexes: [
      { fields: ["message_id"] },
      { fields: ["group_id"] },
      { fields: ["uploader_id"] },
      { fields: ["room_id"] },
    ],
  },
);

module.exports = Attachment;
