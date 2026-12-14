// const { User, GroupMember, Message } = require("../../models/associations");
// const {
//   createPersonalRoomId,
//   normalizeEmail,
//   parsePersonalRoomId,
// } = require("../../helpers/roomHelpers");

// const rejectRoomJoin = (socket, callback, message) => {
//   socket.emit("room-error", { message });
//   if (typeof callback === "function") {
//     callback({ success: false, message });
//   }
// };

// const handleJoinRoom = async (socket, roomName, callback) => {
//   try {
//     if (typeof roomName !== "string" || !roomName.trim()) {
//       return rejectRoomJoin(socket, callback, "Room name is required.");
//     }

//     const trimmedRoom = roomName.trim();

//     if (trimmedRoom.startsWith("room:")) {
//       const participants = parsePersonalRoomId(trimmedRoom);
//       if (!participants) {
//         return rejectRoomJoin(socket, callback, "Invalid personal room ID.");
//       }

//       const currentEmail = normalizeEmail(socket.user?.emailId);
//       if (!currentEmail || !participants.includes(currentEmail)) {
//         return rejectRoomJoin(
//           socket,
//           callback,
//           "Unauthorized to join this personal room.",
//         );
//       }

//       const canonicalRoomId = createPersonalRoomId(
//         participants[0],
//         participants[1],
//       );
//       if (canonicalRoomId !== trimmedRoom) {
//         return rejectRoomJoin(socket, callback, "Invalid personal room ID.");
//       }

//       const targetEmail = participants.find((email) => email !== currentEmail);
//       if (!targetEmail) {
//         return rejectRoomJoin(
//           socket,
//           callback,
//           "Cannot start a personal room with your own email.",
//         );
//       }

//       const targetUser = await User.findOne({
//         where: { emailId: targetEmail },
//         attributes: ["id"],
//       });

//       if (!targetUser) {
//         return rejectRoomJoin(
//           socket,
//           callback,
//           "No user found with that email address.",
//         );
//       }
//     }

//     await socket.join(trimmedRoom);

//     if (typeof callback === "function") {
//       callback({ success: true, roomName: trimmedRoom });
//     }
//   } catch (err) {
//     console.log("join-room error:", err.message);
//     rejectRoomJoin(socket, callback, "Unable to join room right now.");
//   }
// };

// const createRoomChat = (io, socket) => {
//   socket.on("join-room", (roomName, callback) =>
//     handleJoinRoom(socket, roomName, callback),
//   );

//   socket.on("join_room", (roomName, callback) =>
//     handleJoinRoom(socket, roomName, callback),
//   );

//   socket.on("leave-room", (roomName) => {
//     if (typeof roomName !== "string" || !roomName.trim()) return;
//     socket.leave(roomName.trim());
//   });

//   socket.on("new-msg", (payload) => {
//     const { message, roomName } = payload || {};
//     if (typeof roomName !== "string" || !roomName.trim()) return;
//     if (typeof message !== "string" || !message.trim()) return;

//     io.to(roomName.trim()).emit("new-msg", {
//       roomName: roomName.trim(),
//       username: socket.user.fullName || socket.user.emailId,
//       message: message.trim(),
//     });
//   });
// };



// module.exports = createRoomChat;





const {
  User,
  GroupMember,
  Attachment,
} = require("../../models/associations");
const {
  createPersonalRoomId,
  normalizeEmail,
  parsePersonalRoomId,
} = require("../../helpers/roomHelpers");
const {
  MAX_MESSAGE_LENGTH,
  createPresignedGetUrl,
  serializeAttachment,
  createGroupMessageWithAttachment,
} = require("../../services/mediaService");

const rejectRoomJoin = (socket, callback, message) => {
  socket.emit("room-error", { message });
  if (typeof callback === "function") {
    callback({ success: false, message });
  }
};

const handleJoinRoom = async (socket, roomName, callback) => {
  try {
    if (typeof roomName !== "string" || !roomName.trim()) {
      return rejectRoomJoin(socket, callback, "Room name is required.");
    }

    const trimmedRoom = roomName.trim();

    if (trimmedRoom.startsWith("room:")) {
      const participants = parsePersonalRoomId(trimmedRoom);
      if (!participants) {
        return rejectRoomJoin(socket, callback, "Invalid personal room ID.");
      }

      const currentEmail = normalizeEmail(socket.user?.emailId);
      if (!currentEmail || !participants.includes(currentEmail)) {
        return rejectRoomJoin(
          socket,
          callback,
          "Unauthorized to join this personal room.",
        );
      }

      const canonicalRoomId = createPersonalRoomId(
        participants[0],
        participants[1],
      );
      if (canonicalRoomId !== trimmedRoom) {
        return rejectRoomJoin(socket, callback, "Invalid personal room ID.");
      }

      const targetEmail = participants.find((email) => email !== currentEmail);
      if (!targetEmail) {
        return rejectRoomJoin(
          socket,
          callback,
          "Cannot start a personal room with your own email.",
        );
      }

      const targetUser = await User.findOne({
        where: { emailId: targetEmail },
        attributes: ["id"],
      });

      if (!targetUser) {
        return rejectRoomJoin(
          socket,
          callback,
          "No user found with that email address.",
        );
      }
      // === GROUP ROOM CODE START ===
    } else if (trimmedRoom.startsWith("group:")) {
      const groupId = Number(trimmedRoom.slice("group:".length));
      if (!Number.isInteger(groupId) || groupId <= 0) {
        return rejectRoomJoin(socket, callback, "Invalid group room ID.");
      }

      const membership = await GroupMember.findOne({
        where: { groupId, userId: socket.user.id },
        attributes: ["id"],
      });

      if (!membership) {
        return rejectRoomJoin(
          socket,
          callback,
          "You are not a member of this group.",
        );
      }
      // === GROUP ROOM CODE END ===
    }

    await socket.join(trimmedRoom);

    if (typeof callback === "function") {
      callback({ success: true, roomName: trimmedRoom });
    }
  } catch (err) {
    console.log("join-room error:", err.message);
    rejectRoomJoin(socket, callback, "Unable to join room right now.");
  }
};

const createRoomChat = (io, socket) => {
  socket.on("join-room", (roomName, callback) =>
    handleJoinRoom(socket, roomName, callback),
  );

  socket.on("join_room", (roomName, callback) =>
    handleJoinRoom(socket, roomName, callback),
  );

  socket.on("leave-room", (roomName) => {
    if (typeof roomName !== "string" || !roomName.trim()) return;
    socket.leave(roomName.trim());
  });

  socket.on("new-msg", async (payload, callback) => {
    try {
      const {
        message,
        text,
        roomName,
        attachmentId,
        clientMessageId,
      } = payload || {};
      const trimmedRoom = typeof roomName === "string" ? roomName.trim() : "";
      const rawText = typeof message === "string" ? message : text;
      const trimmedMessage = typeof rawText === "string" ? rawText.trim() : "";
      const normalizedAttachmentId =
        typeof attachmentId === "string" && attachmentId.trim()
          ? attachmentId.trim()
          : null;

      if (!trimmedRoom) {
        return callback?.({ success: false, message: "Room name is required." });
      }
      if (!trimmedMessage && !normalizedAttachmentId) {
        return callback?.({
          success: false,
          message: "Message text or attachmentId is required.",
        });
      }
      if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
        return callback?.({
          success: false,
          message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
        });
      }

      let signedAttachment = null;
      if (normalizedAttachmentId) {
        if (!socket.rooms.has(trimmedRoom)) {
          return callback?.({
            success: false,
            message: "Join the personal room first.",
          });
        }

        const attachment = await Attachment.findOne({
          where: {
            id: normalizedAttachmentId,
            uploaderId: socket.user.id,
            roomId: trimmedRoom,
            status: "PENDING",
            messageId: null,
          },
        });

        if (!attachment) {
          return callback?.({
            success: false,
            message: "Attachment not found or already used.",
          });
        }

        const [updated] = await Attachment.update(
          { status: "UPLOADED" },
          {
            where: {
              id: normalizedAttachmentId,
              uploaderId: socket.user.id,
              roomId: trimmedRoom,
              status: "PENDING",
              messageId: null,
            },
          },
        );

        if (updated !== 1) {
          return callback?.({
            success: false,
            message: "Attachment could not be claimed.",
          });
        }

        attachment.status = "UPLOADED";
        const signedUrl = await createPresignedGetUrl(attachment.storageKey);
        signedAttachment = serializeAttachment(attachment, signedUrl);
      }

      const msgPayload = {
        roomName: trimmedRoom,
        userId: socket.user.id,
        fullName: socket.user.fullName,
        username: socket.user.fullName || socket.user.emailId,
        message: trimmedMessage,
        createdAt: new Date().toISOString(),
        ...(clientMessageId ? { clientMessageId } : {}),
        ...(signedAttachment
          ? {
              attachmentId: signedAttachment.id,
              mediaUrl: signedAttachment.url,
              fileUrl: signedAttachment.url,
              fileName: signedAttachment.fileName,
              fileType: signedAttachment.mimeType,
              fileSize: signedAttachment.fileSize,
              attachments: [signedAttachment],
            }
          : {}),
      };

      io.to(trimmedRoom).emit("new-msg", msgPayload);
      callback?.({ success: true, data: msgPayload });
    } catch (err) {
      console.error("new-msg error:", err.message);
      callback?.({
        success: false,
        message: err.message || "Unable to send room message.",
      });
    }
  });

  // === GROUP ROOM CODE START ===
  socket.on("send-group-message", async (payload, callback) => {
    try {
      const parsedGroupId = Number(payload?.groupId);
      if (!Number.isInteger(parsedGroupId) || parsedGroupId <= 0) {
        return callback?.({
          success: false,
          message: "Valid groupId is required.",
        });
      }

      const roomName = `group:${parsedGroupId}`;
      if (!socket.rooms.has(roomName)) {
        const membership = await GroupMember.findOne({
          where: { groupId: parsedGroupId, userId: socket.user.id },
          attributes: ["id"],
        });
        if (!membership) {
          return callback?.({
            success: false,
            message: "You are not a member of this group.",
          });
        }
        await socket.join(roomName);
      }

      const msgData = await createGroupMessageWithAttachment({
        groupId: parsedGroupId,
        rawText: payload?.message ?? payload?.text,
        attachmentId: payload?.attachmentId,
        user: socket.user,
      });

      io.to(roomName).emit("new-group-message", msgData);
      callback?.({ success: true, data: msgData });
    } catch (err) {
      console.error("send-group-message error:", err.message);
      callback?.({
        success: false,
        message: err.message || "Server error",
      });
    }
  });
  // === GROUP ROOM CODE END ===
};

module.exports = createRoomChat;
