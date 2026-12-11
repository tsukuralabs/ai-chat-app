const express = require('express');
const { sendMsg, getMsg } = require('../controllers/messageControllers');
const router = express.Router();

router.post('/sendMessage', sendMsg);
router.post('/getMessage', getMsg);

module.exports = router;
