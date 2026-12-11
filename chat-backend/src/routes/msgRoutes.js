const express = require('express');
const { sendMsg, getMsg } = require('../controllers/messageControllers');
const authMiddleware = require('../middlewares/authMiddleware');
const router = express.Router();

router.post('/sendMessage', authMiddleware, sendMsg);
router.post('/getMessage', authMiddleware, getMsg);

module.exports = router;
