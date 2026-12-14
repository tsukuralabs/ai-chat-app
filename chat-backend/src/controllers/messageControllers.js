const { Message, User, Attachment } = require("../models/associations");
const { validateSendMsg } = require("../helpers/msgValidations");
const {
  enrichMessagesWithSignedAttachments,
} = require("../services/mediaService");

const sendMsg = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    const { message } = validateSendMsg(req.body || {});

    const trimmedMessage = typeof message === "string" ? message.trim() : "";

    if (!trimmedMessage) {
      return res.status(400).json({
        success: false,
        message: "message are required.",
      });
    }

    const newMsg = await Message.create({
      message: trimmedMessage,
      userId,
    });

    return res.status(201).json({
      success: true,
      message: "Message sent successfully.",
      data: {
        msgId: newMsg.msgId,
        message: newMsg.message,
        userId: newMsg.userId,
        createdAt: newMsg.createdAt,
      },
    });
  } catch (err) {
    console.log("sendMsg error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Server error",
      err: err.message,
    });
  }
};

const getMsg = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const offset = (page - 1) * limit;

    const messages = await Message.findAll({
      attributes: ["msgId", "message", "userId", "createdAt"],
      include: [
        {
          model: User,
          attributes: ["id", "fullName", "photoUrl"],
        },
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
      offset,
    });

      const enrichedMessages = await enrichMessagesWithSignedAttachments(messages);

      return res.status(200).json({
        success: true,
        data: enrichedMessages,
      });

    } catch (err) {
      console.log("getMsg error:", err.message);
      return res.status(500).json({
        success: false,
        message: "Server error",
        err: err.message,
      });
    }
  };

  module.exports = {
    sendMsg,
    getMsg,
  };
