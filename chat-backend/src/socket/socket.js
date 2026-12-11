const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { Message, User } = require("../models/associations");

const initSocket = (server) => {
  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true,
    },
  });

  // Authenticate every socket connection
  //   io.use((socket, next) => {
  //     try {
  //       // Supports either auth.token or an HTTP-only cookie named "token"
  //       let token = socket.handshake.auth?.token;

  //       if (!token && socket.handshake.headers.cookie) {
  //         const match = socket.handshake.headers.cookie
  //           .split("; ")
  //           .find((c) => c.startsWith("token="));
  //         token = match ? match.split("=")[1] : null;
  //       }

  //       if (!token) {
  //         return next(new Error("Unauthorized"));
  //       }

  //       const decoded = jwt.verify(token, process.env.JWT_SECRET);
  //       socket.user = decoded; // expects { id, ... }
  //       next();
  //     } catch (err) {
  //       next(new Error("Unauthorized"));
  //     }
  //   });

  io.use((socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const token =
        socket.handshake.auth?.token ||
        (authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : null);

      if (!token) {
        return next(new Error("Unauthorized"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded; // expects { id, ... }
      next();
    } catch (err) {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    console.log("User connected:", socket.user.id);

    socket.on("send_message", async (payload, callback) => {
      try {
        const trimmedMessage =
          typeof payload?.message === "string" ? payload.message.trim() : "";

        if (!trimmedMessage) {
          return callback?.({
            success: false,
            message: "Message is required.",
          });
        }

        const newMsg = await Message.create({
          message: trimmedMessage,
          userId: socket.user.id,
        });

        const sender = await User.findByPk(socket.user.id, {
          attributes: ["id", "fullName", "photoUrl"],
        });

        const msgData = {
          msgId: newMsg.msgId,
          message: newMsg.message,
          userId: newMsg.userId,
          createdAt: newMsg.createdAt,
          User: sender,
        };

        // Broadcast live to all connected users
        io.emit("new_message", msgData);

        callback?.({ success: true, data: msgData });
      } catch (err) {
        console.error("socket send_message error:", err.message);
        callback?.({ success: false, message: "Server error" });
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.user.id);
    });
  });

  return io;
};

module.exports = initSocket;
