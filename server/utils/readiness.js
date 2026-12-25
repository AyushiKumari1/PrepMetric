function getDatabaseReadiness(readyState) {
    if (readyState === 1) {
        return { statusCode: 200, body: { status: "ready", checks: { database: "connected" } } };
    }

    return { statusCode: 503, body: { status: "not_ready", checks: { database: "unavailable" } } };
}

module.exports = { getDatabaseReadiness };
