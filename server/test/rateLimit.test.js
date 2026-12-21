const test = require("node:test");
const assert = require("node:assert/strict");
const createRateLimiter = require("../middleware/rateLimit");

test("authentication rate limits allow the configured request count and then return 429", () => {
    const limit = createRateLimiter({ windowMs: 60_000, max: 1 });
    const req = { ip: "198.51.100.20" };
    const response = () => ({
        headers: {},
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
        setHeader(name, value) { this.headers[name] = value; return this; },
    });
    let nextCalls = 0;

    const allowed = response();
    limit(req, allowed, () => { nextCalls += 1; });
    assert.equal(nextCalls, 1);

    const blocked = response();
    limit(req, blocked, () => { nextCalls += 1; });
    assert.equal(blocked.statusCode, 429);
    assert.ok(Number(blocked.headers["Retry-After"]) > 0);
    assert.equal(nextCalls, 1);
});
