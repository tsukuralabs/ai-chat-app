const validator = require("validator");
const sequelize = require("../config/db");
const {
  Group,
  GroupMember,
  Message,
  User,
  Attachment,
} = require("../models/associations");
const {
  enrichMessagesWithSignedAttachments,
} = require("../services/mediaService");

const parseId = (val) => {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
};

const checkMember = async (groupIdParam, userId, res) => {
  const groupId = parseId(groupIdParam);
  if (!groupId) {
    res.status(400).json({ success: false, message: "Invalid groupId." });
    return null;
  }

  const membership = await GroupMember.findOne({ where: { groupId, userId } });
  if (!membership) {
    res.status(403).json({ success: false, message: "Access denied." });
    return null;
  }

  return { groupId, membership };
};

const createGroup = async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, memberIds = [] } = req.body || {};
    const trimmedName = typeof name === "string" ? name.trim() : "";

    if (!trimmedName || trimmedName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Group name is required (max 100 chars).",
      });
    }

    const uniqueMemberIds = [
      ...new Set(
        (Array.isArray(memberIds) ? memberIds : [])
          .map(parseId)
          .filter((id) => id && id !== userId),
      ),
    ];

    const group = await sequelize.transaction(async (transaction) => {
      const newGroup = await Group.create(
        { name: trimmedName, createdBy: userId },
        { transaction },
      );

      const rows = [
        { groupId: newGroup.id, userId, role: "admin" },
        ...uniqueMemberIds.map((id) => ({
          groupId: newGroup.id,
          userId: id,
          role: "member",
        })),
      ];

      await GroupMember.bulkCreate(rows, { transaction });
      return newGroup;
    });

    return res.status(201).json({
      success: true,
      data: {
        id: group.id,
        name: group.name,
        createdBy: group.createdBy,
        roomName: `group:${group.id}`,
      },
    });
  } catch (err) {
    console.error("createGroup error:", err.message);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const getUserGroups = async (req, res) => {
  try {
    const memberships = await GroupMember.findAll({
      where: { userId: req.user.id },
      attributes: ["role"],
      include: [
        {
          model: Group,
          attributes: ["id", "name", "createdBy", "createdAt"],
        },
      ],
      order: [[Group, "createdAt", "DESC"]],
    });

    const groups = memberships
      .filter((m) => m.Group)
      .map((m) => ({
        id: m.Group.id,
        name: m.Group.name,
        createdBy: m.Group.createdBy,
        role: m.role,
        roomName: `group:${m.Group.id}`,
        createdAt: m.Group.createdAt,
      }));

    return res.status(200).json({ success: true, data: groups });
  } catch (err) {
    console.error("getUserGroups error:", err.message);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const getGroupById = async (req, res) => {
  try {
    const access = await checkMember(req.params.groupId, req.user.id, res);
    if (!access) return;

    const { groupId, membership } = access;
    const [group, members] = await Promise.all([
      Group.findByPk(groupId, {
        attributes: ["id", "name", "createdBy", "createdAt"],
      }),
      GroupMember.findAll({
        where: { groupId },
        attributes: ["role", "createdAt"],
        include: [
          { model: User, attributes: ["id", "fullName", "emailId", "photoUrl"] },
        ],
      }),
    ]);

    if (!group) {
      return res.status(404).json({ success: false, message: "Group not found." });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...group.toJSON(),
        role: membership.role,
        roomName: `group:${group.id}`,
        members: members.map((m) => ({
          ...m.User.toJSON(),
          role: m.role,
        })),
      },
    });
  } catch (err) {
    console.error("getGroupById error:", err.message);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const addGroupMember = async (req, res) => {
  try {
    const access = await checkMember(req.params.groupId, req.user.id, res);
    if (!access) return;

    const { groupId, membership } = access;
    if (membership.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only admins can add members.",
      });
    }

    const { userId: rawId, emailId } = req.body || {};
    const targetId = parseId(rawId);
    const targetEmail =
      typeof emailId === "string" ? emailId.trim().toLowerCase() : "";

    if (!targetId && !validator.isEmail(targetEmail)) {
      return res.status(400).json({
        success: false,
        message: "Valid userId or emailId is required.",
      });
    }

    const result = await sequelize.transaction(async (transaction) => {
      const targetUser = await User.findOne({
        where: targetId ? { id: targetId } : { emailId: targetEmail },
        attributes: ["id", "fullName", "emailId", "photoUrl"],
        transaction,
      });

      if (!targetUser) {
        return {
          status: 404,
          body: { success: false, message: "User not found." },
        };
      }

      const exists = await GroupMember.findOne({
        where: { groupId, userId: targetUser.id },
        attributes: ["id"],
        transaction,
      });

      if (exists) {
        return {
          status: 409,
          body: { success: false, message: "User is already in this group." },
        };
      }

      await GroupMember.create(
        { groupId, userId: targetUser.id, role: "member" },
        { transaction },
      );

      return {
        status: 201,
        body: {
          success: true,
          message: "Member added.",
          data: { ...targetUser.toJSON(), role: "member" },
        },
      };
    });

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error("addGroupMember error:", err.message);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const removeGroupMember = async (req, res) => {
  try {
    const currentUserId = req.user.id;
    const access = await checkMember(req.params.groupId, currentUserId, res);
    if (!access) return;

    const { groupId, membership } = access;
    const targetUserId = parseId(req.params.userId ?? req.body?.userId);

    if (!targetUserId) {
      return res.status(400).json({ success: false, message: "Valid userId is required." });
    }

    if (targetUserId !== currentUserId && membership.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only admins can remove other members.",
      });
    }

    const deleted = await GroupMember.destroy({
      where: { groupId, userId: targetUserId },
    });

    if (!deleted) {
      return res.status(404).json({ success: false, message: "Member not found." });
    }

    return res.status(200).json({
      success: true,
      message: targetUserId === currentUserId ? "Left group." : "Member removed.",
    });
  } catch (err) {
    console.error("removeGroupMember error:", err.message);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const getGroupMessages = async (req, res) => {
  try {
    const access = await checkMember(req.params.groupId, req.user.id, res);
    if (!access) return;

    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    const messages = await Message.findAll({
      where: { groupId: access.groupId },
      attributes: ["msgId", "message", "userId", "groupId", "createdAt"],
      include: [
        { model: User, attributes: ["id", "fullName", "photoUrl"] },
        {
          model: Attachment,
          as: "attachments",
          where: { status: "UPLOADED" },
          required: false,
          attributes: [
            "id",
            "storageKey",
            "fileName",
            "mimeType",
            "fileSize",
            "status",
          ],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit,
      offset: (page - 1) * limit,
    });

    const enrichedMessages = await enrichMessagesWithSignedAttachments(messages);

    return res.status(200).json({ success: true, data: enrichedMessages });
  } catch (err) {
    console.error("getGroupMessages error:", err.message);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const deleteGroup = async (req, res) => {
  try {
    const access = await checkMember(req.params.groupId, req.user.id, res);
    if (!access) return;

    if (access.membership.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only admins can delete the group.",
      });
    }

    await Group.destroy({ where: { id: access.groupId } });

    return res.status(200).json({ success: true, message: "Group deleted." });
  } catch (err) {
    console.error("deleteGroup error:", err.message);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

module.exports = {
  createGroup,
  getUserGroups,
  getGroupById,
  addGroupMember,
  removeGroupMember,
  getGroupMessages,
  deleteGroup,
};