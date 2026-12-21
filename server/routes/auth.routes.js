const express = require("express");

const { registerUser, loginUser, getProfile } = require("../controllers/auth.controller");

const authMiddleware = require("../middleware/auth.middleware");
const createRateLimiter = require("../middleware/rateLimit");
const { startOAuth, completeOAuth, exchangeOAuthSession, getOAuthProviderStatus } = require("../controllers/oauth.controller");

const router = express.Router();
const loginLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const registrationLimit = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 10 });
const oauthStartLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 });
const oauthExchangeLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });

router.post("/register", registrationLimit, registerUser);
router.post("/login", loginLimit, loginUser);
router.get("/profile", authMiddleware, getProfile);
router.get("/oauth/providers", (req, res) => res.json(getOAuthProviderStatus()));
router.get("/google", oauthStartLimit, startOAuth("google"));
router.get("/google/callback", completeOAuth("google"));
router.get("/github", oauthStartLimit, startOAuth("github"));
router.get("/github/callback", completeOAuth("github"));
router.get("/microsoft", oauthStartLimit, startOAuth("microsoft"));
router.get("/microsoft/callback", completeOAuth("microsoft"));
router.post("/oauth/session", oauthExchangeLimit, exchangeOAuthSession);

module.exports = router;
