import { ApiError } from "../utils/ApiError.js";

const WINDOW_MS = 10_000;
const MAX_MESSAGES = 5;

const messageTimestamps = new Map();

// Periodically remove expired entries so the map does not grow forever.
const cleanupTimer = setInterval(() => {
    const now = Date.now();

    for (const [key, timestamps] of messageTimestamps) {
        const recentTimestamps = timestamps.filter(
            (timestamp) => now - timestamp < WINDOW_MS
        );

        if (recentTimestamps.length === 0) {
            messageTimestamps.delete(key);
        } else {
            messageTimestamps.set(key, recentTimestamps);
        }
    }
}, 60_000);

cleanupTimer.unref();

const chatRateLimit = (req, res, next) => {
    const userId = req.user?._id?.toString();

    if (!userId) {
        return next(new ApiError(401, "Authentication is required"));
    }

    const matchId = String(req.params.id);
    const key = `${matchId}:${userId}`;
    const now = Date.now();

    const timestamps = (messageTimestamps.get(key) || []).filter(
        (timestamp) => now - timestamp < WINDOW_MS
    );

    if (timestamps.length >= MAX_MESSAGES) {
        const retryAfterMs = timestamps[0] + WINDOW_MS - now;
        const retryAfterSeconds = Math.max(
            1,
            Math.ceil(retryAfterMs / 1000)
        );

        messageTimestamps.set(key, timestamps);
        res.set("Retry-After", String(retryAfterSeconds));

        return next(
            new ApiError(
                429,
                "Chat limit reached. Please wait before sending another message."
            )
        );
    }

    // Count each valid send attempt, even if moderation later blocks it.
    timestamps.push(now);
    messageTimestamps.set(key, timestamps);

    next();
};

export { chatRateLimit };