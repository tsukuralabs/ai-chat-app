const express = require("express");
const router = express.Router();
const userAuth = require("../middlewares/authMiddleware");
const {
    createGroup,
    getUserGroups,
    getGroupById,
    addGroupMember,
    removeGroupMember,
    getGroupMessages,
    deleteGroup,
} = require("../controllers/groupControllers");

router.use(userAuth);

router.post("/", createGroup);
router.get("/", getUserGroups);
router.get("/:groupId", getGroupById);
router.delete("/:groupId", deleteGroup);

router.post("/:groupId/members", addGroupMember);
router.delete("/:groupId/members/:userId", removeGroupMember);

router.get("/:groupId/messages", getGroupMessages);

module.exports = router;