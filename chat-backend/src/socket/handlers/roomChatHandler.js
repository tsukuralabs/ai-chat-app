const { User } = require("../../models/associations");
const {
  createPersonalRoomId,
  normalizeEmail,
  parsePersonalRoomId,
} = require("../../helpers/roomHelpers");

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
};

module.exports = createRoomChat;
