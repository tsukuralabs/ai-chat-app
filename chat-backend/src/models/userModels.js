const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const User = sequelize.define('User', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    fullName: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    emailId: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: {
            isEmail: true,
        },
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    phoneNumber: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    photoUrl: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: 'https://example.com',
        validate: {
            isUrl: {
                msg: 'Must be a valid URL'
            }
        }
    }
},
{
    tableName: "users",
    timestamps: true,
},
);

module.exports = User;