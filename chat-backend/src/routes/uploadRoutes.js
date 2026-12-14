const express = require("express");
const authMiddleware = require("../middlewares/authMiddleware");
const handleFileUploadMiddleware = require("../middlewares/handleFileUploadMiddleware");
const {
  uploadFile,
  createPresignedUploadUrl,
} = require("../controllers/uploadControllers");

const router = express.Router();

// POST /api/files/upload-url
router.post("/api/files/upload-url", authMiddleware, createPresignedUploadUrl);

// POST /upload (legacy multipart fallback)
router.post("/upload", authMiddleware, handleFileUploadMiddleware, uploadFile);

module.exports = router;
