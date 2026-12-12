const jwt = require("jsonwebtoken");
const { User } = require("../../models/associations");

// Authenticate & load user profile --> once on connection.
const socketAuth = async (socket, next) => {
  try {
    const authHeader = socket.handshake.headers?.authorization;
    const token =
      socket.handshake.auth?.token ||
      (authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : null);

    if (!token) {
      return next(new Error("Unauthorized"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded.id) {
      return next(new Error("Unauthorized"));
    }

    const user = await User.findByPk(decoded.id, {
      attributes: ["id", "fullName", "emailId", "photoUrl"],
    });

    if (!user) {
      return next(new Error("Unauthorized"));
    }

    socket.user = user.get({ plain: true });

    next();
  } catch (err) {
    next(new Error("Unauthorized"));
  }
};

module.exports = socketAuth;
