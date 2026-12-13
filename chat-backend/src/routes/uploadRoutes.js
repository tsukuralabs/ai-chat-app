const express = require("express");
const authMiddleware = require("../middlewares/authMiddleware");
const handleFileUploadMiddleware = require("../middlewares/handleFileUploadMiddleware");
const { uploadFile } = require("../controllers/uploadControllers");

const router = express.Router();

// POST /upload
router.post("/upload", authMiddleware, handleFileUploadMiddleware, uploadFile);

module.exports = router;
