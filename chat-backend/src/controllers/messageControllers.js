const { Message, User } = require("../models/associations");
const { validateSendMsg } = require("../helpers/msgValidations");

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
      }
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

module.exports = {
    sendMsg
};
