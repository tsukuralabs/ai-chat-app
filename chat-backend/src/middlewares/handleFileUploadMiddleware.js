const multer = require("multer");

// Store file temporarily in memory (max 10MB limit)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const handleFileUploadMiddleware = (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: false,
        error: "File size exceeds the 10 MB limit.",
        message: "File size exceeds the 10 MB limit.",
      });
    }

    return res.status(400).json({
      success: false,
      error: err.message || "Invalid file upload.",
      message: err.message || "Invalid file upload.",
    });
  });
};

module.exports = handleFileUploadMiddleware;
