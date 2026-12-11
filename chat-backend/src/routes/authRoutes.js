const express = require('express');
const router = express.Router();

const { signup, login } = require('../controllers/authControllers');
const authMiddlewares = require('../middlewares/authMiddleware');

router.post('/signup', authMiddlewares, signup);
router.post('/login', login);

module.exports = router;

