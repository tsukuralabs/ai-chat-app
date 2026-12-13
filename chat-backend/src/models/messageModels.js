const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Message = sequelize.define("Message", {
    msgId: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
    },
    message: {
        type: DataTypes.TEXT,
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [1, 2000],
        },
    },
    groupId: {
        type: DataTypes.INTEGER,
        allowNull: true,
    },
},
{
    tableName: "message",
    timestamps: true,
    indexes: [{ fields: ["createdAt"] }],
},
);

module.exports = Message;