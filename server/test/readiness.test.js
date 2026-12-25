const test = require("node:test");
const assert = require("node:assert/strict");
const { getDatabaseReadiness } = require("../utils/readiness");

test("database readiness is true only for an established Mongoose connection", () => {
    assert.deepEqual(getDatabaseReadiness(1), {
        statusCode: 200,
        body: { status: "ready", checks: { database: "connected" } }
    });

    for (const readyState of [0, 2, 3]) {
        assert.deepEqual(getDatabaseReadiness(readyState), {
            statusCode: 503,
            body: { status: "not_ready", checks: { database: "unavailable" } }
        });
    }
});
