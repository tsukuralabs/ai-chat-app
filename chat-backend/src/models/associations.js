// const User = require("./userModels");
// const Message = require("./messageModels");

// User.hasMany(Message, { foreignKey: "userId", onDelete: "CASCADE" });
// Message.belongsTo(User, { foreignKey: "userId" });

// module.exports = {
//   User,
//   Message,
// };

const User = require("./userModels");
const Message = require("./messageModels");
const Group = require("./groupModels");
const GroupMember = require("./groupMemberModels");

// User <-> Message
User.hasMany(Message, { foreignKey: "userId", onDelete: "CASCADE" });
Message.belongsTo(User, { foreignKey: "userId" });

// Group <-> Message
Group.hasMany(Message, { foreignKey: "groupId", onDelete: "CASCADE" });
Message.belongsTo(Group, { foreignKey: "groupId" });

// User <-> Group (Many-to-Many via GroupMember)
User.belongsToMany(Group, {
  through: GroupMember,
  foreignKey: "userId",
  otherKey: "groupId",
});
Group.belongsToMany(User, {
  through: GroupMember,
  foreignKey: "groupId",
  otherKey: "userId",
});

// Direct associations on GroupMember (needed for querying memberships & roles directly)
Group.hasMany(GroupMember, { foreignKey: "groupId", onDelete: "CASCADE" });
GroupMember.belongsTo(Group, { foreignKey: "groupId" });

User.hasMany(GroupMember, { foreignKey: "userId", onDelete: "CASCADE" });
GroupMember.belongsTo(User, { foreignKey: "userId" });

// Group creator
User.hasMany(Group, { foreignKey: "createdBy", as: "createdGroups" });
Group.belongsTo(User, { foreignKey: "createdBy", as: "creator" });

module.exports = {
  User,
  Message,
  Group,
  GroupMember,
};
