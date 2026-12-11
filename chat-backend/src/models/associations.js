const User = require("./userModels");
const Message = require("./messageModels");

User.hasMany(Message, { foreignKey: "userId", onDelete: "CASCADE" });
Message.belongsTo(User, { foreignKey: "userId" });

module.exports = {
  User,
  Message,
};
