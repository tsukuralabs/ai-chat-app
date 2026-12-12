const jwt = require("jsonwebtoken");

const extractBearerToken = (authHeader) => {
  if (typeof authHeader !== "string") return null;
  const match = authHeader.trim().match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
};

const authMiddleware = (req, res, next) => {
  try {
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Server authentication is not configured.",
      });
    }

    const token =
      extractBearerToken(req.headers?.authorization) ||
      (typeof req.cookies?.token === "string"
        ? req.cookies.token.trim()
        : null);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Unauthorized.",
    });
  }
};

module.exports = authMiddleware;
