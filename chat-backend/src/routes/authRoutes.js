const express = require('express');
const router = express.Router();

const { signup, login } = require('../controllers/authControllers');
const authMiddlewares = require('../middlewares/authMiddleware');

router.post('/signup', signup);
router.post('/login', authMiddlewares, login);

module.exports = router;

