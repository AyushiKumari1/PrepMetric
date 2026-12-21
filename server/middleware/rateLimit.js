function createRateLimiter({ windowMs, max, message = "Too many authentication attempts. Please try again shortly." }) {
    const buckets = new Map();
    let requestsSinceCleanup = 0;

    return (req, res, next) => {
        const now = Date.now();
        const key = req.ip || req.socket?.remoteAddress || "unknown";
        let bucket = buckets.get(key);

        if (!bucket || now - bucket.startedAt >= windowMs) {
            bucket = { startedAt: now, count: 0 };
            buckets.set(key, bucket);
        }

        bucket.count += 1;
        requestsSinceCleanup += 1;
        if (requestsSinceCleanup >= 256) {
            for (const [address, item] of buckets) {
                if (now - item.startedAt >= windowMs) buckets.delete(address);
            }
            if (buckets.size > 10000) buckets.delete(buckets.keys().next().value);
            requestsSinceCleanup = 0;
        }

        if (bucket.count > max) {
            res.setHeader("Retry-After", String(Math.max(1, Math.ceil((windowMs - (now - bucket.startedAt)) / 1000))));
            return res.status(429).json({ message });
        }

        return next();
    };
}

module.exports = createRateLimiter;
