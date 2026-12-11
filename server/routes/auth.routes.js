const express = require("express");

const { registerUser, loginUser, getProfile } = require("../controllers/auth.controller");

const authMiddleware = require("../middleware/auth.middleware");
const { startOAuth, completeOAuth, exchangeOAuthSession, getOAuthProviderStatus } = require("../controllers/oauth.controller");

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/profile", authMiddleware, getProfile);
router.get("/oauth/providers", (req, res) => res.json(getOAuthProviderStatus()));
router.get("/google", startOAuth("google"));
router.get("/google/callback", completeOAuth("google"));
router.get("/github", startOAuth("github"));
router.get("/github/callback", completeOAuth("github"));
router.get("/microsoft", startOAuth("microsoft"));
router.get("/microsoft/callback", completeOAuth("microsoft"));
router.post("/oauth/session", exchangeOAuthSession);

module.exports = router;
