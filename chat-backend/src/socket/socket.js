const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { Message, User } = require("../models/associations");

const MAX_MESSAGE_LENGTH = 2000;
const MESSAGE_COOLDOWN_MS = 300;

const initSocket = (server) => {
  
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET environment variable is required");
  }

  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true,
    },
  });

  // Authenticate & load user profile --> once on connection.
  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const token =
        socket.handshake.auth?.token ||
        (authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : null);

      if (!token) {
        return next(new Error("Unauthorized"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      // socket.user = decoded; // expects { id, ... }

      if (!decoded.id) {
        return next(new Error("Unauthorized"));
      }

      const user = await User.findByPk(decoded.id, {
        attributes: ["id", "fullName", "photoUrl"],
      });

      if (!user) {
        return next(new Error("Unauthorized"));
      }

      socket.user = user.get({ plain: true });

      next();
    } catch (err) {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    console.log("User connected:", socket.user.id);
    let lastMessageAt = 0;

    socket.on("send_message", async (payload, callback) => {
      const ack = typeof callback === "function" ? callback : () => {};

      try {
        const now = Date.now();
        if (now - lastMessageAt < MESSAGE_COOLDOWN_MS) {
          return ack({
            success: false,
            message: "You are sending messages too quickly.",
          });
        }

        const trimmedMessage =
          typeof payload?.message === "string" ? payload.message.trim() : "";

        if (!trimmedMessage) {
          return ack({
            success: false,
            message: "Message is required.",
          });
        }

        if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
          return ack({
            success: false,
            message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
          });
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

        // Send to all other connected users (sender gets it via ack)
        socket.broadcast.emit("new_message", msgData);

        ack({ success: true, data: msgData });
      } catch (err) {
        console.error("socket send_message error:", err.message);
        ack({ success: false, message: "Server error" });
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.user.id);
    });
  });

  return io;
};

module.exports = initSocket;
