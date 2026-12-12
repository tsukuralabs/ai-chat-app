const express = require("express");
const { verifyUserByEmail } = require("../controllers/userControllers");
const authMiddleware = require("../middlewares/authMiddleware");

const router = express.Router();

router.post("/verifyUser", authMiddleware, verifyUserByEmail);
router.get("/verifyUser", authMiddleware, verifyUserByEmail);

module.exports = router;
