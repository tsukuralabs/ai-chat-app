const { Message } = require("../../models/associations");

const MAX_MESSAGE_LENGTH = 2000;
const MESSAGE_COOLDOWN_MS = 300;

const registerMessageHandlers = (io, socket) => {
  let lastMessageAt = 0;

  socket.on("send_message", async (payload) => {
    try {
      const now = Date.now();
      if (now - lastMessageAt < MESSAGE_COOLDOWN_MS) {
        socket.emit("message_error", {
          status: 429,
          success: false,
          message: "You are sending messages too quickly.",
        });
        return;
      }

      const trimmedMessage =
        typeof payload?.message === "string" ? payload.message.trim() : "";

      if (!trimmedMessage) {
        socket.emit("message_error", {
          status: 400,
          success: false,
          message: "Message is required.",
        });
        return;
      }

      if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
        socket.emit("message_error", {
          status: 400,
          success: false,
          message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
        });
        return;
      }

      lastMessageAt = now;

      const newMsg = await Message.create({
        message: trimmedMessage,
        userId: socket.user.id,
      });

      const msgData = {
        msgId: newMsg.msgId,
        message: newMsg.message,
        userId: newMsg.userId,
        createdAt: newMsg.createdAt,
        User: socket.user,
      };

      io.emit("new_message", msgData);
    } catch (err) {
      console.error("socket send_message error:", err.message);
      socket.emit("message_error", {
        status: 500,
        success: false,
        message: "Server error",
      });
    }
  });

  // === GROUP ROOM CODE START ===
  socket.on(
    "send-group-message",
    async ({ groupId, message } = {}, callback) => {
      try {
        const parsedGroupId = Number(groupId);
        const trimmedMessage =
          typeof message === "string" ? message.trim() : "";

        if (
          !Number.isInteger(parsedGroupId) ||
          parsedGroupId <= 0 ||
          !trimmedMessage
        ) {
          return callback?.({
            success: false,
            message: "Valid groupId and message are required.",
          });
        }

        if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
          return callback?.({
            success: false,
            message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
          });
        }

        const roomName = `group:${parsedGroupId}`;
        if (!socket.rooms.has(roomName)) {
          return callback?.({
            success: false,
            message: "Join the group room first.",
          });
        }

        const newMsg = await Message.create({
          message: trimmedMessage,
          userId: socket.user.id,
          groupId: parsedGroupId,
        });

        const msgData = {
          msgId: newMsg.msgId,
          groupId: parsedGroupId,
          message: newMsg.message,
          userId: newMsg.userId,
          createdAt: newMsg.createdAt,
          User: socket.user,
        };

        io.to(roomName).emit("new-group-message", msgData);
        callback?.({ success: true, data: msgData });
      } catch (err) {
        console.error("send-group-message error:", err.message);
        callback?.({ success: false, message: "Server error" });
      }
    },
  );
  // === GROUP ROOM CODE END ===
};

module.exports = registerMessageHandlers;
