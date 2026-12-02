const redisClient = require('../config/redis');

/**
 * Factory function that creates an Express rate-limiting middleware backed by Redis.
 * @param {number} limit - Max requests allowed within the window
 * @param {number} windowSeconds - Length of the fixed rate-limit window in seconds
 * @returns {Function} Express middleware function (req, res, next)
 */
const rateLimiter = (limit = 20, windowSeconds = 60) => {
    return async (req, res, next) => {
        try {
            const identifier = req.user ? req.user.user_id : req.ip;
            const key = `rate-limit:${identifier}`;

            // Atomically increment request count for this client in the current window
            const requests = await redisClient.incr(key);

            // Set expiration TTL only on the first request of the window
            if (requests === 1) {
                await redisClient.expire(key, windowSeconds);
            }

            // Reject requests once the quota is exceeded
            if (requests > limit) {
                return res.status(429).json({
                    error: 'Too many requests. Please try again later.',
                    retry_after_seconds: windowSeconds,
                });
            }

            // Expose current rate-limit quota on response headers
            res.setHeader('X-RateLimit-Limit', limit);
            res.setHeader('X-RateLimit-Remaining', Math.max(0, limit - requests));

            return next();
        } catch (error) {
            console.error('Rate limiter error:', error.message);
            // Fail open so Redis errors do not block valid tracking traffic
            return next();
        }
    };
};

module.exports = rateLimiter;