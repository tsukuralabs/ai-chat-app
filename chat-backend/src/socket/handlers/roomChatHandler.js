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





const { User, GroupMember, Message } = require("../../models/associations");
const {
  createPersonalRoomId,
  normalizeEmail,
  parsePersonalRoomId,
} = require("../../helpers/roomHelpers");

// === GROUP ROOM CODE START ===
const MAX_MESSAGE_LENGTH = 2000;
// === GROUP ROOM CODE END ===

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

  socket.on("new-msg", (payload) => {
    const { message, roomName } = payload || {};
    if (typeof roomName !== "string" || !roomName.trim()) return;
    if (typeof message !== "string" || !message.trim()) return;

    io.to(roomName.trim()).emit("new-msg", {
      roomName: roomName.trim(),
      username: socket.user.fullName || socket.user.emailId,
      message: message.trim(),
    });
  });

  // === GROUP ROOM CODE START ===
  socket.on("send-group-message", async (payload, callback) => {
    try {
      const parsedGroupId = Number(payload?.groupId);
      const trimmedMessage =
        typeof payload?.message === "string" ? payload.message.trim() : "";

      if (!Number.isInteger(parsedGroupId) || parsedGroupId <= 0) {
        return callback?.({
          success: false,
          message: "Valid groupId is required.",
        });
      }

      if (!trimmedMessage) {
        return callback?.({ success: false, message: "Message is required." });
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
  });
  // === GROUP ROOM CODE END ===
};

module.exports = createRoomChat;
