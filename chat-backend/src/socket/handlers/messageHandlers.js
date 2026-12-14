const { Message, GroupMember } = require("../../models/associations");
const {
  MAX_MESSAGE_LENGTH,
  createGroupMessageWithAttachment,
} = require("../../services/mediaService");

const MESSAGE_COOLDOWN_MS = 300;

const registerMessageHandlers = (io, socket) => {
  let lastMessageAt = 0;

    socket.on("send_message", async (payload, callback) => {
      try {
        const now = Date.now();
        if (now - lastMessageAt < MESSAGE_COOLDOWN_MS) {
            const errPayload = {
              status: 429,
              success: false,
              message: "You are sending messages too quickly.",
            };
            socket.emit("message_error", errPayload);
            callback?.(errPayload);
          return;
        }

        // Support group chat messages (including attachmentId) via send_message
        if (payload?.groupId !== undefined && payload?.groupId !== null) {
          const parsedGroupId = Number(payload.groupId);
          if (!Number.isInteger(parsedGroupId) || parsedGroupId <= 0) {
            const errPayload = {
              status: 400,
              success: false,
              message: "Valid groupId is required.",
            };
            socket.emit("message_error", errPayload);
            callback?.(errPayload);
            return;
          }

          const roomName = `group:${parsedGroupId}`;
          if (!socket.rooms.has(roomName)) {
            const membership = await GroupMember.findOne({
              where: { groupId: parsedGroupId, userId: socket.user.id },
              attributes: ["id"],
            });
            if (!membership) {
              const errPayload = {
                status: 403,
                success: false,
                message: "You are not a member of this group.",
              };
              socket.emit("message_error", errPayload);
              callback?.(errPayload);
              return;
            }
            await socket.join(roomName);
          }

          lastMessageAt = now;

          const msgData = await createGroupMessageWithAttachment({
            groupId: parsedGroupId,
            rawText: payload?.text ?? payload?.message,
            attachmentId: payload?.attachmentId,
            user: socket.user,
          });

          io.to(roomName).emit("new-group-message", msgData);
          callback?.({ success: true, data: msgData });
          return;
        }

        const rawText = payload?.message ?? payload?.text;
        const trimmedMessage = typeof rawText === "string" ? rawText.trim() : "";

        if (!trimmedMessage) {
            const errPayload = {
              status: 400,
              success: false,
              message: "Message is required.",
        };
        socket.emit("message_error", errPayload);
        callback?.(errPayload);
        return;
      }

      if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
          const errPayload = {
            status: 400,
            success: false,
            message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
      };
      socket.emit("message_error", errPayload);
      callback?.(errPayload);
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
    callback?.({ success: true, data: msgData });
  } catch (err) {
    console.error("socket send_message error:", err.message);
      const errPayload = {
        status: err.status || 500,
        success: false,
    message: err.message || "Server error",
      };
  socket.emit("message_error", errPayload);
  callback?.(errPayload);
}
  });
};

module.exports = registerMessageHandlers;
