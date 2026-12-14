const User = require("./userModels");
const Message = require("./messageModels");
const ArchivedChat = require("./archivedChatModels");
const Group = require("./groupModels");
const GroupMember = require("./groupMemberModels");
const Attachment = require("./attachmentModels");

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

// Message <-> Attachment
Message.hasMany(Attachment, {
  foreignKey: "messageId",
  as: "attachments",
  onDelete: "CASCADE",
});
Attachment.belongsTo(Message, { foreignKey: "messageId" });

// Group <-> Attachment
Group.hasMany(Attachment, {
  foreignKey: "groupId",
  as: "attachments",
  onDelete: "CASCADE",
});
Attachment.belongsTo(Group, { foreignKey: "groupId" });

// User (uploader) <-> Attachment
User.hasMany(Attachment, {
  foreignKey: "uploaderId",
  as: "uploadedAttachments",
  onDelete: "CASCADE",
});
Attachment.belongsTo(User, { foreignKey: "uploaderId", as: "uploader" });

// ArchivedChat <-> User / Group (constraints disabled to preserve archived records)
ArchivedChat.belongsTo(User, { foreignKey: "userId", constraints: false });
ArchivedChat.belongsTo(Group, { foreignKey: "groupId", constraints: false });

module.exports = {
  User,
  Message,
  ArchivedChat,
  Group,
  GroupMember,
  Attachment,
};
