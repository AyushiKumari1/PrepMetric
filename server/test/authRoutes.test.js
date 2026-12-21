const test = require("node:test");
const assert = require("node:assert/strict");
const authMiddleware = require("../middleware/auth.middleware");
const authRoutes = require("../routes/auth.routes");

function routeFor(path, method) {
    return authRoutes.stack.find((layer) => layer.route?.path === path && layer.route.methods[method])?.route;
}

test("public authentication endpoints do not require an existing JWT", () => {
    for (const path of ["/login", "/register", "/oauth/session"]) {
        const route = routeFor(path, "post");
        assert.ok(route, `expected POST ${path} to be registered`);
        assert.equal(route.stack.some((layer) => layer.handle === authMiddleware), false);
    }
});

test("profile endpoint remains protected by JWT middleware", () => {
    const route = routeFor("/profile", "get");
    assert.ok(route, "expected GET /profile to be registered");
    assert.equal(route.stack.some((layer) => layer.handle === authMiddleware), true);
});

test("OAuth status, initiation, and callback endpoints are public", () => {
    for (const path of ["/oauth/providers", "/google", "/google/callback", "/github", "/github/callback", "/microsoft", "/microsoft/callback"]) {
        const route = routeFor(path, "get");
        assert.ok(route, `expected GET ${path} to be registered`);
        assert.equal(route.stack.some((layer) => layer.handle === authMiddleware), false);
    }
});
