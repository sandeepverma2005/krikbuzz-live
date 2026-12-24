import { createClient } from "redis";

let publisher = null;
let subscriber = null;
let connectionPromise = null;

const RENEW_LEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("pexpire", KEYS[1], ARGV[2])
end
return 0
`;

const RELEASE_LEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
end
return 0
`;

const closeClient = async (client) => {
    if (!client) return;

    try {
        if (client.isOpen) {
            await client.quit();
        }
    } catch {
        try {
            client.disconnect();
        } catch {
            // The client may already be closed.
        }
    }
};

export const isRedisReady = () =>
    Boolean(publisher?.isReady && subscriber?.isReady);

export const connectRedis = async () => {
    const url = process.env.REDIS_URL?.trim();

    if (!url) {
        console.warn(
            "[redis] REDIS_URL is not set; using single-instance mode."
        );
        return false;
    }

    if (isRedisReady()) return true;
    if (connectionPromise) return connectionPromise;

    connectionPromise = (async () => {
        const nextPublisher = createClient({ url });
        const nextSubscriber = nextPublisher.duplicate();

        nextPublisher.on("error", (error) => {
            console.error("[redis:publisher] Client error:", error.message);
        });

        nextSubscriber.on("error", (error) => {
            console.error("[redis:subscriber] Client error:", error.message);
        });

        publisher = nextPublisher;
        subscriber = nextSubscriber;

        try {
            await Promise.all([
                nextPublisher.connect(),
                nextSubscriber.connect(),
            ]);

            console.log("[redis] Publisher and subscriber connected.");
            return true;
        } catch (error) {
            await Promise.all([
                closeClient(nextSubscriber),
                closeClient(nextPublisher),
            ]);

            if (publisher === nextPublisher) publisher = null;
            if (subscriber === nextSubscriber) subscriber = null;

            throw new Error(`Could not connect to Redis: ${error.message}`);
        }
    })();

    try {
        return await connectionPromise;
    } finally {
        connectionPromise = null;
    }
};

export const publishRedisMessage = async (channel, message) => {
    if (!publisher?.isReady) return false;

    await publisher.publish(channel, message);
    return true;
};

export const subscribeRedisChannel = async (channel, onMessage) => {
    if (!subscriber?.isReady) {
        throw new Error("Redis subscriber is not ready.");
    }

    return subscriber.subscribe(channel, (message, receivedChannel) => {
        Promise.resolve(onMessage(message, receivedChannel)).catch((error) => {
            console.error("[redis:subscriber] Message handler error:", error.message);
        });
    });
};

function validateLeaseArguments(key, token, ttlMs) {
    if (
        typeof key !== "string" ||
        !key ||
        typeof token !== "string" ||
        !token ||
        !Number.isSafeInteger(ttlMs) ||
        ttlMs <= 0
    ) {
        throw new TypeError("A valid lease key, token and TTL are required.");
    }
}

export async function acquireRedisLease(key, token, ttlMs) {
    validateLeaseArguments(key, token, ttlMs);

    if (!publisher?.isReady) return false;

    const result = await publisher.set(key, token, {
        NX: true,
        PX: ttlMs,
    });

    return result === "OK";
}

export async function renewRedisLease(key, token, ttlMs) {
    validateLeaseArguments(key, token, ttlMs);

    if (!publisher?.isReady) return false;

    const result = await publisher.eval(RENEW_LEASE_SCRIPT, {
        keys: [key],
        arguments: [token, String(ttlMs)],
    });

    return Number(result) === 1;
}

export async function releaseRedisLease(key, token) {
    if (
        typeof key !== "string" ||
        !key ||
        typeof token !== "string" ||
        !token
    ) {
        throw new TypeError("A valid lease key and token are required.");
    }

    if (!publisher?.isReady) return false;

    const result = await publisher.eval(RELEASE_LEASE_SCRIPT, {
        keys: [key],
        arguments: [token],
    });

    return Number(result) === 1;
}

export const closeRedis = async () => {
    const clients = [subscriber, publisher];

    subscriber = null;
    publisher = null;

    await Promise.all(clients.map(closeClient));
};