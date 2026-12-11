const express = require('express');
const { sendMsg } = require('../controllers/messageControllers');
const router = express.Router();

router.post('/sendMessage', sendMsg);

module.exports = router;
