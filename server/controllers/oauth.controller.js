const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const { ConfidentialClientApplication, CryptoProvider } = require("@azure/msal-node");
const User = require("../models/User");
const OAuthLoginTicket = require("../models/OAuthLoginTicket");

const providers = ["google", "github", "microsoft"];
const cookieSameSite = ["lax", "strict", "none"].includes((process.env.OAUTH_COOKIE_SAME_SITE || "").toLowerCase())
    ? process.env.OAUTH_COOKIE_SAME_SITE.toLowerCase()
    : (process.env.NODE_ENV === "production" ? "none" : "lax");
const oauthCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: cookieSameSite,
    path: "/api/auth",
};

function allowedFrontendOrigins() {
    return (process.env.FRONTEND_URL || "http://localhost:5173")
        .split(",")
        .map((origin) => origin.trim().replace(/\/$/, ""))
        .filter(Boolean);
}

function frontendUrl() {
    return allowedFrontendOrigins()[0] || "http://localhost:5173";
}

function apiUrl() {
    return (process.env.API_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");
}

function redirectError(res, provider, code) {
    const redirect = new URL(`${frontendUrl()}/login`);
    redirect.searchParams.set("oauth_error", code);
    if (providers.includes(provider)) redirect.searchParams.set("provider", provider);
    return res.redirect(302, redirect.toString());
}

function providerConfig(provider) {
    if (provider === "google") {
        return {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            redirectUri: process.env.GOOGLE_REDIRECT_URI || `${apiUrl()}/api/auth/google/callback`,
        };
    }
    if (provider === "github") {
        return {
            clientId: process.env.GITHUB_CLIENT_ID,
            clientSecret: process.env.GITHUB_CLIENT_SECRET,
            redirectUri: process.env.GITHUB_REDIRECT_URI || `${apiUrl()}/api/auth/github/callback`,
        };
    }
    const tenant = process.env.MICROSOFT_TENANT_ID || "common";
    if (!/^(common|organizations|consumers|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(tenant)) return null;
    return {
        clientId: process.env.MICROSOFT_CLIENT_ID,
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
        redirectUri: process.env.MICROSOFT_REDIRECT_URI || `${apiUrl()}/api/auth/microsoft/callback`,
        tenant,
    };
}

function getOAuthProviderStatus() {
    return Object.fromEntries(providers.map((provider) => {
        const config = providerConfig(provider);
        const missing = !config ? ["MICROSOFT_TENANT_ID"] : [];
        if (!config?.clientId) missing.push(`${provider.toUpperCase()}_CLIENT_ID`);
        if (!config?.clientSecret) missing.push(`${provider.toUpperCase()}_CLIENT_SECRET`);
        return [provider, {
            configured: missing.length === 0,
            missing,
            redirectUri: config?.redirectUri || null,
        }];
    }));
}

function randomValue() {
    return crypto.randomBytes(32).toString("base64url");
}

function constantTimeMatch(expected, received) {
    if (!expected || !received) return false;
    const left = Buffer.from(expected);
    const right = Buffer.from(received);
    return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function cookieValue(req, name) {
    const cookies = req.headers.cookie || "";
    const prefix = `${name}=`;
    const item = cookies.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
    if (!item) return null;
    try {
        return decodeURIComponent(item.slice(prefix.length));
    } catch {
        return null;
    }
}

function saveFlowCookies(res, provider, values) {
    for (const [key, value] of Object.entries(values)) {
        res.cookie(`pm_${provider}_${key}`, value, { ...oauthCookieOptions, maxAge: 10 * 60 * 1000 });
    }
}

function clearFlowCookies(res, provider) {
    for (const key of ["state", "verifier", "nonce"]) {
        res.clearCookie(`pm_${provider}_${key}`, oauthCookieOptions);
    }
}

function createPkcePair() {
    const verifier = randomValue();
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    return { verifier, challenge };
}

function googleClient(config) {
    return new OAuth2Client(config.clientId, config.clientSecret, config.redirectUri);
}

function microsoftClient(config) {
    return new ConfidentialClientApplication({
        auth: {
            clientId: config.clientId,
            clientSecret: config.clientSecret,
            authority: `https://login.microsoftonline.com/${config.tenant}`,
        },
        system: {
            loggerOptions: {
                loggerCallback() {},
                piiLoggingEnabled: false,
                logLevel: 0,
            },
        },
    });
}

function startOAuth(provider) {
    return async (req, res) => {
        const config = providerConfig(provider);
        if (!config?.clientId || !config.clientSecret) return redirectError(res, provider, "provider_unconfigured");

        const state = randomValue();
        const nonce = randomValue();
        try {
            const pkce = provider === "microsoft" ? await new CryptoProvider().generatePkceCodes() : createPkcePair();
            const verifier = pkce.verifier;
            const challenge = pkce.challenge;
            saveFlowCookies(res, provider, { state, nonce, verifier });

            let authorizationUrl;
            if (provider === "google") {
                authorizationUrl = googleClient(config).generateAuthUrl({
                    response_type: "code",
                    scope: ["openid", "email", "profile"],
                    state,
                    nonce,
                    code_challenge: challenge,
                    code_challenge_method: "S256",
                    prompt: "select_account",
                });
            } else if (provider === "github") {
                const url = new URL("https://github.com/login/oauth/authorize");
                url.search = new URLSearchParams({
                    client_id: config.clientId,
                    redirect_uri: config.redirectUri,
                    scope: "read:user user:email",
                    state,
                    code_challenge: challenge,
                    code_challenge_method: "S256",
                }).toString();
                authorizationUrl = url.toString();
            } else {
                authorizationUrl = await microsoftClient(config).getAuthCodeUrl({
                    scopes: ["openid", "profile", "email"],
                    redirectUri: config.redirectUri,
                    state,
                    nonce,
                    codeChallenge: pkce.challenge,
                    codeChallengeMethod: "S256",
                    prompt: "select_account",
                });
            }
            return res.redirect(302, authorizationUrl);
        } catch (error) {
            clearFlowCookies(res, provider);
            console.error(`${provider} sign-in setup failed:`, error.message);
            return redirectError(res, provider, "oauth_unavailable");
        }
    };
}

async function exchangeGithubCode(code, config, verifier) {
    const response = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
            client_id: config.clientId,
            client_secret: config.clientSecret,
            code,
            redirect_uri: config.redirectUri,
            code_verifier: verifier,
        }),
        signal: AbortSignal.timeout(12000),
    });
    const tokenData = await response.json();
    if (!response.ok || !tokenData.access_token) throw new Error("github_code_exchange_failed");

    const headers = { Authorization: `Bearer ${tokenData.access_token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "PrepMetric" };
    const [profileResponse, emailsResponse] = await Promise.all([
        fetch("https://api.github.com/user", { headers, signal: AbortSignal.timeout(12000) }),
        fetch("https://api.github.com/user/emails", { headers, signal: AbortSignal.timeout(12000) }),
    ]);
    if (!profileResponse.ok || !emailsResponse.ok) throw new Error("github_profile_unavailable");
    const profile = await profileResponse.json();
    const emails = await emailsResponse.json();
    const emailRecord = Array.isArray(emails) ? (emails.find((entry) => entry.primary && entry.verified) || emails.find((entry) => entry.verified)) : null;
    if (!profile?.id) throw new Error("github_profile_unavailable");
    if (!emailRecord?.email) throw new Error("email_required");
    return { providerId: String(profile.id), email: emailRecord.email, emailVerified: true, username: profile.name || profile.login || emailRecord.email.split("@")[0] };
}

async function exchangeProviderIdentity(provider, code, config, verifier, nonce) {
    if (provider === "google") {
        const client = googleClient(config);
        const { tokens } = await client.getToken({ code, codeVerifier: verifier });
        if (!tokens.id_token) throw new Error("identity_token_missing");
        const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.clientId });
        const claims = ticket.getPayload();
        if (!claims || !constantTimeMatch(nonce, claims.nonce) || claims.email_verified !== true || !claims.sub || !claims.email) {
            throw new Error("identity_verification_failed");
        }
        return { providerId: String(claims.sub), email: claims.email, emailVerified: true, username: claims.name || claims.given_name || claims.email.split("@")[0] };
    }

    if (provider === "github") return exchangeGithubCode(code, config, verifier);

    const tokenResult = await microsoftClient(config).acquireTokenByCode({
        code,
        scopes: ["openid", "profile", "email"],
        redirectUri: config.redirectUri,
        codeVerifier: verifier,
        nonce,
    });
    const claims = tokenResult?.idTokenClaims;
    const providerId = claims?.oid || claims?.sub;
    // MSAL validates the token against Entra metadata; also bind this response to
    // the nonce saved for this browser flow. Do not use preferred_username as an
    // email fallback: it is a sign-in name and may be mutable or non-email data.
    const email = claims?.email;
    if (!email || !email.includes("@")) throw new Error("email_required");
    if (!claims?.tid || !providerId || !constantTimeMatch(nonce, claims?.nonce)) {
        throw new Error("identity_verification_failed");
    }
    // Microsoft documents that `email` is mutable and not guaranteed correct.
    // Preserve the claim for contact/display only and record verification
    // explicitly; never use it to link an existing PrepMetric account.
    return { providerId: `${claims.tid}:${providerId}`, email, emailVerified: claims.xms_edov === true, username: claims.name || claims.preferred_username || email.split("@")[0] };
}

async function findOrCreateProviderUser(provider, identity) {
    const existingIdentity = await User.findOne({ authProviders: { $elemMatch: { provider, providerId: identity.providerId } } });
    if (existingIdentity) return existingIdentity;

    const email = identity.email.trim().toLowerCase();
    const existingEmail = await User.findOne({ email });
    if (existingEmail) throw new Error("account_link_required");

    try {
        return await User.create({
            username: String(identity.username || email.split("@")[0]).trim() || email.split("@")[0],
            email,
            authProviders: [{ provider, providerId: identity.providerId, emailVerified: identity.emailVerified === true }],
        });
    } catch (error) {
        if (error.code === 11000) {
            const racedIdentity = await User.findOne({ authProviders: { $elemMatch: { provider, providerId: identity.providerId } } });
            if (racedIdentity) return racedIdentity;
            throw new Error("account_link_required");
        }
        throw error;
    }
}

async function finishLogin(provider, identity, res) {
    const user = await findOrCreateProviderUser(provider, identity);
    const ticketCode = randomValue();
    await OAuthLoginTicket.create({
        codeHash: crypto.createHash("sha256").update(ticketCode).digest("hex"),
        userId: user._id,
        frontendOrigin: frontendUrl(),
        expiresAt: new Date(Date.now() + 90 * 1000),
    });
    res.cookie("prepmetric_oauth_exchange", ticketCode, { ...oauthCookieOptions, maxAge: 90 * 1000 });
    res.setHeader("Cache-Control", "no-store");
    return res.redirect(302, `${frontendUrl()}/login?oauth=success`);
}

function completeOAuth(provider) {
    return async (req, res) => {
        const stateCookie = cookieValue(req, `pm_${provider}_state`);
        const verifier = cookieValue(req, `pm_${provider}_verifier`);
        const nonce = cookieValue(req, `pm_${provider}_nonce`);
        const config = providerConfig(provider);
        clearFlowCookies(res, provider);
        try {
            if (!config?.clientId || !config.clientSecret) throw new Error("provider_unconfigured");
            if (!constantTimeMatch(stateCookie, req.query.state)) throw new Error("state_mismatch");
            if (req.query.error) throw new Error(req.query.error === "access_denied" ? "sign_in_cancelled" : "oauth_failed");
            if (typeof req.query.code !== "string" || !verifier || (provider !== "github" && !nonce)) throw new Error("oauth_failed");
            const identity = await exchangeProviderIdentity(provider, req.query.code, config, verifier, nonce);
            return await finishLogin(provider, identity, res);
        } catch (error) {
            const knownErrors = ["email_required", "account_link_required", "sign_in_cancelled", "provider_unconfigured", "state_mismatch"];
            const safeCode = knownErrors.includes(error.message) ? error.message : "oauth_failed";
            console.error(`${provider} sign-in failed:`, safeCode);
            return redirectError(res, provider, safeCode);
        }
    };
}

async function exchangeOAuthSession(req, res) {
    const allowedOrigins = allowedFrontendOrigins();
    if (!allowedOrigins.includes(req.get("origin"))) {
        return res.status(403).json({ message: "This sign-in request is not allowed." });
    }
    const code = cookieValue(req, "prepmetric_oauth_exchange");
    res.clearCookie("prepmetric_oauth_exchange", oauthCookieOptions);
    if (!code) return res.status(401).json({ message: "The sign-in session expired. Please try again." });

    try {
        const codeHash = crypto.createHash("sha256").update(code).digest("hex");
        const ticket = await OAuthLoginTicket.findOneAndDelete({
            codeHash,
            frontendOrigin: req.get("origin"),
            expiresAt: { $gt: new Date() },
        });
        if (!ticket) return res.status(401).json({ message: "The sign-in session expired. Please try again." });
        const user = await User.findById(ticket.userId).select("username email");
        if (!user) return res.status(401).json({ message: "This account is no longer available." });

        const token = jwt.sign({ userId: user._id, email: user.email }, process.env.JWT_SECRET, { expiresIn: "1d" });
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).json({ token, user: { username: user.username, email: user.email } });
    } catch (error) {
        console.error("OAuth session exchange failed:", error.message);
        return res.status(500).json({ message: "Unable to complete sign-in. Please try again." });
    }
}

module.exports = {
    startOAuth,
    completeOAuth,
    exchangeOAuthSession,
    getOAuthProviderStatus,
    exchangeGithubCode,
    findOrCreateProviderUser,
};
