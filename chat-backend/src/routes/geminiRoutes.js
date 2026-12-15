const express = require("express");
const router = express.Router();

const {
  askGemini,
  predictTyping,
  smartReplies,
  translateChatMessage,
} = require("../controllers/geminiControllers");
const authMiddleware = require('../middlewares/authMiddleware');

router.post("/ask", authMiddleware, askGemini);
router.post("/predict-typing", authMiddleware, predictTyping);
router.post("/smart-replies", authMiddleware, smartReplies);
router.post("/translate", authMiddleware, translateChatMessage);

module.exports = router;