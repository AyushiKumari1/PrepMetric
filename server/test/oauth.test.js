const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const OAuthLoginTicket = require("../models/OAuthLoginTicket");
const authMiddleware = require("../middleware/auth.middleware");
const { loginUser } = require("../controllers/auth.controller");
const {
    startOAuth,
    completeOAuth,
    exchangeOAuthSession,
    getOAuthProviderStatus,
    exchangeGithubCode,
    findOrCreateProviderUser,
} = require("../controllers/oauth.controller");

const providerEnv = [
    "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI",
    "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_REDIRECT_URI",
    "MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET", "MICROSOFT_TENANT_ID", "MICROSOFT_REDIRECT_URI",
    "FRONTEND_URL", "API_URL", "JWT_SECRET",
];
const originalEnv = Object.fromEntries(providerEnv.map((key) => [key, process.env[key]]));

test.beforeEach(() => {
    process.env.FRONTEND_URL = "http://localhost:5173";
    process.env.API_URL = "http://localhost:3000";
    process.env.MICROSOFT_TENANT_ID = "common";
    process.env.JWT_SECRET = "unit-test-signing-key-not-used-outside-tests";
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GITHUB_CLIENT_ID;
    delete process.env.GITHUB_CLIENT_SECRET;
    delete process.env.MICROSOFT_CLIENT_ID;
    delete process.env.MICROSOFT_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;
    delete process.env.GITHUB_REDIRECT_URI;
    delete process.env.MICROSOFT_REDIRECT_URI;
});

test.after(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
});

function responseStub() {
    return {
        statusCode: 200,
        headers: {},
        cookies: [],
        clearedCookies: [],
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
        redirect(code, url) { this.statusCode = code; this.redirectUrl = url; return this; },
        setHeader(name, value) { this.headers[name] = value; return this; },
        cookie(name, value, options) { this.cookies.push({ name, value, options }); return this; },
        clearCookie(name) { this.clearedCookies.push(name); return this; },
    };
}

function requestStub({ origin = "http://localhost:5173", cookie = "", query = {} } = {}) {
    return {
        query,
        headers: { cookie },
        get(name) { return name.toLowerCase() === "origin" ? origin : undefined; },
    };
}

test("unconfigured providers are reported and fail safely without blocking other auth", async () => {
    const status = getOAuthProviderStatus();
    assert.equal(status.google.configured, false);
    assert.deepEqual(status.google.missing, ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]);
    assert.equal(status.github.configured, false);
    assert.equal(status.microsoft.configured, false);

    const res = responseStub();
    await startOAuth("google")({}, res);
    const redirected = new URL(res.redirectUrl);
    assert.equal(redirected.pathname, "/login");
    assert.equal(redirected.searchParams.get("oauth_error"), "provider_unconfigured");
    assert.equal(redirected.searchParams.get("provider"), "google");
});

test("provider authorization URLs use exact callbacks, per-flow state, and S256 PKCE", async () => {
    for (const provider of ["google", "github", "microsoft"]) {
        const prefix = provider.toUpperCase();
        process.env[`${prefix}_CLIENT_ID`] = `unit-test-${provider}-client-id`;
        process.env[`${prefix}_CLIENT_SECRET`] = `unit-test-${provider}-secret`;
        const res = responseStub();
        await startOAuth(provider)({}, res);

        assert.equal(res.statusCode, 302);
        const url = new URL(res.redirectUrl);
        const stateCookie = res.cookies.find((item) => item.name === `pm_${provider}_state`);
        const verifierCookie = res.cookies.find((item) => item.name === `pm_${provider}_verifier`);
        assert.ok(stateCookie?.value);
        assert.equal(url.searchParams.get("state"), stateCookie.value);
        assert.ok(verifierCookie?.value);
        assert.equal(url.searchParams.get("code_challenge_method"), "S256");
        assert.match(url.searchParams.get("code_challenge"), /^[A-Za-z0-9_-]{43}$/);

        const expectedPath = `/api/auth/${provider}/callback`;
        const redirectUri = url.searchParams.get("redirect_uri");
        assert.equal(redirectUri, `http://localhost:3000${expectedPath}`);
    }
});

test("one configured provider remains usable when another has no credentials", async () => {
    process.env.GOOGLE_CLIENT_ID = "unit-test-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "unit-test-google-secret";
    const status = getOAuthProviderStatus();
    assert.equal(status.google.configured, true);
    assert.equal(status.github.configured, false);
    assert.equal(status.microsoft.configured, false);

    const googleResponse = responseStub();
    await startOAuth("google")({}, googleResponse);
    assert.equal(googleResponse.statusCode, 302);
    assert.match(googleResponse.redirectUrl, /^https:\/\/accounts\.google\.com\//);

    const githubResponse = responseStub();
    await startOAuth("github")({}, githubResponse);
    assert.equal(new URL(githubResponse.redirectUrl).searchParams.get("oauth_error"), "provider_unconfigured");
});

test("GitHub accepts only an email marked verified by its email API", async () => {
    const originalFetch = global.fetch;
    const calls = [];
    const responses = [
        { ok: true, json: async () => ({ access_token: "unit-test-access-token" }) },
        { ok: true, json: async () => ({ id: 123, login: "student" }) },
        { ok: true, json: async () => [{ email: "student@example.test", primary: true, verified: false }] },
    ];
    global.fetch = async (url, options) => { calls.push({ url, options }); return responses.shift(); };
    try {
        await assert.rejects(
            exchangeGithubCode("authorization-code", { clientId: "id", clientSecret: "secret", redirectUri: "http://localhost/callback" }, "verifier"),
            { message: "email_required" },
        );
        assert.match(calls[2].url, /\/user\/emails$/);
        const posted = JSON.parse(calls[0].options.body);
        assert.equal(posted.code_verifier, "verifier");
    } finally {
        global.fetch = originalFetch;
    }
});

test("provider accounts are found by provider ID and matching emails are not auto-linked", async () => {
    const originalFind = User.findOne;
    const originalCreate = User.create;
    let findCount = 0;
    let createCalled = false;
    User.findOne = async () => {
        findCount += 1;
        return findCount === 1 ? null : { _id: "password-user", email: "student@example.test" };
    };
    User.create = async () => { createCalled = true; throw new Error("unexpected create"); };
    try {
        await assert.rejects(
            findOrCreateProviderUser("google", { providerId: "stable-subject", email: "Student@example.test", username: "student" }),
            { message: "account_link_required" },
        );
        assert.equal(createCalled, false);
    } finally {
        User.findOne = originalFind;
        User.create = originalCreate;
    }
});

test("Microsoft email claims are recorded as unverified unless Entra marks the domain verified", async () => {
    const originalFind = User.findOne;
    const originalCreate = User.create;
    let createPayload;
    User.findOne = async () => null;
    User.create = async (payload) => { createPayload = payload; return payload; };
    try {
        await findOrCreateProviderUser("microsoft", {
            providerId: "tenant-id:stable-object-id",
            email: "student@example.test",
            emailVerified: false,
            username: "student",
        });
        assert.equal(createPayload.authProviders[0].emailVerified, false);
    } finally {
        User.findOne = originalFind;
        User.create = originalCreate;
    }
});

test("callback rejects an invalid state before contacting a provider", async () => {
    process.env.GOOGLE_CLIENT_ID = "unit-test-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "unit-test-google-secret";
    const res = responseStub();
    await completeOAuth("google")(
        requestStub({
            cookie: "pm_google_state=expected-state; pm_google_verifier=verifier; pm_google_nonce=nonce",
            query: { state: "wrong-state", code: "not-exchanged" },
        }),
        res,
    );
    const redirected = new URL(res.redirectUrl);
    assert.equal(redirected.searchParams.get("oauth_error"), "state_mismatch");
    assert.ok(res.clearedCookies.includes("pm_google_state"));
});

test("provider-denied callbacks still require the saved state", async () => {
    process.env.GITHUB_CLIENT_ID = "unit-test-github-client-id";
    process.env.GITHUB_CLIENT_SECRET = "unit-test-github-secret";
    const res = responseStub();
    await completeOAuth("github")(
        requestStub({ cookie: "pm_github_state=expected-state", query: { error: "access_denied", state: "wrong-state" } }),
        res,
    );
    assert.equal(new URL(res.redirectUrl).searchParams.get("oauth_error"), "state_mismatch");
});

test("OAuth session exchange rejects untrusted origins before ticket lookup", async () => {
    const originalFind = OAuthLoginTicket.findOneAndDelete;
    let called = false;
    OAuthLoginTicket.findOneAndDelete = async () => { called = true; return null; };
    try {
        const res = responseStub();
        await exchangeOAuthSession(
            requestStub({ origin: "https://untrusted.example", cookie: "prepmetric_oauth_exchange=some-code" }),
            res,
        );
        assert.equal(res.statusCode, 403);
        assert.equal(called, false);
    } finally {
        OAuthLoginTicket.findOneAndDelete = originalFind;
    }
});

test("expired and unknown OAuth tickets are rejected without issuing a session", async () => {
    const originalFind = OAuthLoginTicket.findOneAndDelete;
    let querySeen;
    OAuthLoginTicket.findOneAndDelete = async (query) => { querySeen = query; return null; };
    try {
        const res = responseStub();
        await exchangeOAuthSession(
            requestStub({ cookie: "prepmetric_oauth_exchange=expired-or-unknown-code" }),
            res,
        );
        assert.equal(res.statusCode, 401);
        assert.equal(res.body.token, undefined);
        assert.ok(querySeen.expiresAt.$gt instanceof Date);
        assert.ok(querySeen.codeHash);
        assert.equal(querySeen.frontendOrigin, "http://localhost:5173");
    } finally {
        OAuthLoginTicket.findOneAndDelete = originalFind;
    }
});

test("expired and replayed OAuth tickets cannot mint a PrepMetric token", async () => {
    const originalFind = OAuthLoginTicket.findOneAndDelete;
    const originalFindUser = User.findById;
    let consumed = false;
    let querySeen;
    OAuthLoginTicket.findOneAndDelete = async (query) => {
        querySeen = query;
        if (consumed) return null;
        consumed = true;
        return { userId: "user-id", frontendOrigin: "http://localhost:5173" };
    };
    User.findById = () => ({ select: async () => ({ _id: "user-id", username: "student", email: "student@example.test" }) });
    try {
        const cookie = "prepmetric_oauth_exchange=single-use-code";
        const first = responseStub();
        await exchangeOAuthSession(requestStub({ cookie }), first);
        assert.equal(first.statusCode, 200);
        assert.equal(jwt.verify(first.body.token, process.env.JWT_SECRET).userId, "user-id");
        assert.equal(querySeen.frontendOrigin, "http://localhost:5173");
        assert.ok(querySeen.expiresAt.$gt instanceof Date);

        const replay = responseStub();
        await exchangeOAuthSession(requestStub({ cookie }), replay);
        assert.equal(replay.statusCode, 401);
        assert.equal(replay.body.token, undefined);
    } finally {
        OAuthLoginTicket.findOneAndDelete = originalFind;
        User.findById = originalFindUser;
    }
});

test("existing email/password login continues to issue the normal PrepMetric JWT", async () => {
    const originalFind = User.findOne;
    const originalCompare = bcrypt.compare;
    User.findOne = async () => ({ _id: "existing-user-id", email: "student@example.test", username: "student", password: "stored-hash" });
    bcrypt.compare = async () => true;
    try {
        const req = { body: { email: "student@example.test", password: "correct-password" } };
        const res = responseStub();
        await loginUser(req, res);
        assert.equal(res.statusCode, 200);
        assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).userId, "existing-user-id");
    } finally {
        User.findOne = originalFind;
        bcrypt.compare = originalCompare;
    }
});

test("incorrect password is rejected without issuing a JWT", async () => {
    const originalFind = User.findOne;
    const originalCompare = bcrypt.compare;
    User.findOne = async () => ({ _id: "existing-user-id", email: "student@example.test", password: "stored-hash" });
    bcrypt.compare = async () => false;
    try {
        const res = responseStub();
        await loginUser({ body: { email: "student@example.test", password: "wrong-password" } }, res);
        assert.equal(res.statusCode, 401);
        assert.equal(res.body.token, undefined);
    } finally {
        User.findOne = originalFind;
        bcrypt.compare = originalCompare;
    }
});

test("protected routes continue to accept the existing JWT and reject unauthenticated requests", () => {
    const token = jwt.sign({ userId: "existing-user-id" }, process.env.JWT_SECRET, { expiresIn: "1m" });
    let reachedRoute = false;
    const okRes = responseStub();
    authMiddleware({ headers: { authorization: `Bearer ${token}` } }, okRes, () => { reachedRoute = true; });
    assert.equal(reachedRoute, true);

    const deniedRes = responseStub();
    authMiddleware({ headers: {} }, deniedRes, () => { throw new Error("should not reach route"); });
    assert.equal(deniedRes.statusCode, 401);

    for (const token of ["not-a-jwt", jwt.sign({ userId: "existing-user-id" }, process.env.JWT_SECRET, { expiresIn: -1 })]) {
        const invalidRes = responseStub();
        authMiddleware({ headers: { authorization: `Bearer ${token}` } }, invalidRes, () => { throw new Error("should not reach route"); });
        assert.equal(invalidRes.statusCode, 401);
        assert.equal(invalidRes.body.message, "Invalid or expired token");
    }
});
