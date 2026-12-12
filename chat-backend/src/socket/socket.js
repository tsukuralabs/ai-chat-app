const createSocketServer = require("./index");
const socketAuth = require("./middlewares/socketAuth");
const registerMessageHandlers = require("./handlers/messageHandlers");
const createRoomChat = require("./handlers/roomChatHandler");

const initSocket = (server) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET environment variable is required");
  }

  const io = createSocketServer(server);

  io.use(socketAuth);

  io.on("connection", (socket) => {
    console.log("User connected:", socket.user.id);

    registerMessageHandlers(io, socket);
    createRoomChat(io, socket);

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.user.id);
    });
  });

  return io;
};

module.exports = initSocket;
