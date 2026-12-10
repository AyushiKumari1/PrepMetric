const express = require("express");
const authMiddleware = require("../middleware/auth.middleware");
const { chat } = require("../controllers/assistant.controller");

const router = express.Router();
router.use(authMiddleware);
router.post("/chat", chat);
module.exports = router;
