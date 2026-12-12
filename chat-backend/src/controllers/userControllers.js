const validator = require("validator");
const User = require("../models/userModels");
const { createPersonalRoomId, normalizeEmail } = require("../helpers/roomHelpers");

/**
 * Verifies that a target email belongs to an existing user in the database
 * before the client joins a personal chat room.
 */
const verifyUserByEmail = async (req, res) => {
  try {
    const currentUserId = req.user?.id;
    if (!currentUserId) {
      return res.status(401).json({
        success: false,
        exists: false,
        message: "Unauthorized.",
      });
    }

    const rawEmail =
      req.body?.emailId ??
      req.body?.email ??
      req.query?.emailId ??
      req.query?.email;

    if (typeof rawEmail !== "string" || !rawEmail.trim()) {
      return res.status(400).json({
        success: false,
        exists: false,
        message: "Email is required.",
      });
    }

    const targetEmail = normalizeEmail(rawEmail);
    if (!validator.isEmail(targetEmail)) {
      return res.status(400).json({
        success: false,
        exists: false,
        message: "Please enter a valid email address.",
      });
    }

    const [currentUser, targetUser] = await Promise.all([
      User.findByPk(currentUserId, {
        attributes: ["id", "emailId"],
      }),
      User.findOne({
        where: { emailId: targetEmail },
        attributes: ["id", "fullName", "emailId", "photoUrl"],
      }),
    ]);

    if (!currentUser) {
      return res.status(401).json({
        success: false,
        exists: false,
        message: "Unauthorized.",
      });
    }

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        exists: false,
        message: "No user found with that email address.",
      });
    }

    if (targetUser.id === currentUser.id) {
      return res.status(400).json({
        success: false,
        exists: true,
        message: "Cannot start a personal room with your own email.",
      });
    }

    const roomId = createPersonalRoomId(currentUser.emailId, targetUser.emailId);

    return res.status(200).json({
      success: true,
      exists: true,
      message: "User verified.",
      roomId,
      user: {
        id: targetUser.id,
        fullName: targetUser.fullName,
        emailId: targetUser.emailId,
        photoUrl: targetUser.photoUrl,
      },
    });
  } catch (err) {
    console.log("verifyUserByEmail error:", err.message);
    return res.status(500).json({
      success: false,
      exists: false,
      message: "Internal server error while verifying user.",
    });
  }
};

module.exports = {
  verifyUserByEmail,
};
