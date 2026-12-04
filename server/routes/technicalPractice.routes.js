const express = require("express");
const authMiddleware = require("../middleware/auth.middleware");
const { createSession, getHistory, submitAnswer, completeSession } = require("../controllers/technicalPractice.controller");

const router = express.Router();
router.use(authMiddleware);
router.get("/sessions", getHistory);
router.post("/sessions", createSession);
router.post("/sessions/:sessionId/questions/:questionId/answer", submitAnswer);
router.post("/sessions/:sessionId/complete", completeSession);
module.exports = router;
